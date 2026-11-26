import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { SHEET_ID, holdings as SNAPSHOT_HOLDINGS, SNAPSHOT } from '../data/investments'
import { SCOPES, googleFetch, onGoogleSessionEnd, useGoogleAuth } from '../lib/googleAuth'

// Lê a planilha "Investimentos" do Google Planilhas:
//   aba "Patrimônio inicial": Ano | Mês | Categoria | Ativo | Moeda / unidade | Saldo
//                             | Preço médio (BRL) | Cotação informada (BRL)   <- ações/ETFs
//                             | Data da operação | Operação | Valor da operação (BRL)
//                             | Quantidade original                         <- compras datadas
//                             (todas opcionais; "Mês" serve só para agrupar o período)
//   aba "Aportes":            Ano | Categoria | Janeiro … Dezembro (linhas "Total" ignoradas)
// Os dados financeiros ficam apenas em memória e são limpos ao encerrar o login.

const SHEETS_SCOPE = SCOPES[1]
const CACHE_KEY = 'nexa.sheet.investments'
const PATRIMONIO = 'Patrimônio inicial'
const APORTES = 'Aportes'

const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
]

const norm = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

function toNumber(v) {
  if (typeof v === 'number') return v
  if (v == null || v === '') return NaN
  // "R$ 1.234,56" / "100,500000" / "1000.75"
  let s = String(v).replace(/[^\d,.-]/g, '')
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  return parseFloat(s)
}

// Datas vêm como número de série do Sheets (dias desde 30/12/1899)
// ou como texto "dd/mm/aaaa". Retorna "aaaa-mm-dd" ou null.
function toIsoDate(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000)
    return d.toISOString().slice(0, 10)
  }
  const m = String(v).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const iso = String(v).trim().match(/^\d{4}-\d{2}-\d{2}/)
  return iso ? iso[0] : null
}

function parsePatrimonio(values = []) {
  const [header = [], ...rows] = values
  const h = header.map(norm)
  const col = (pred) => h.findIndex(pred)
  const iYear = col((x) => x === 'ano')
  const iMonth = col((x) => x === 'mes')
  const iCat = col((x) => x.startsWith('categoria'))
  const iAsset = col((x) => x.startsWith('ativo'))
  const iUnit = col((x) => x.startsWith('moeda') || x.startsWith('unidade'))
  const iBal = col((x) => x.startsWith('saldo'))
  // Opcionais
  const iInv = col(
    (x) =>
      x.startsWith('valor investido') ||
      x.startsWith('investido') ||
      x.startsWith('valor pago') ||
      x.startsWith('custo')
  )
  const iAvg = col((x) => x.startsWith('preco medio'))
  const iQuote = col((x) => x.startsWith('cotacao informada') || x.startsWith('cotacao atual'))
  const iDate = col((x) => x.startsWith('data da operacao') || x === 'data')
  const iOp = col((x) => x === 'operacao' || x === 'tipo de operacao')
  const iOpVal = col((x) => x.startsWith('valor da operacao'))
  const iOrigQty = col((x) => x.startsWith('quantidade original'))
  const num = (r, i) => {
    if (i < 0) return null
    const v = toNumber(r[i])
    return Number.isFinite(v) ? v : null
  }
  if ([iYear, iMonth, iAsset, iUnit, iBal].some((i) => i < 0)) {
    throw new Error(
      `A aba "${PATRIMONIO}" precisa das colunas Ano, Mês, Ativo, Moeda / unidade e Saldo.`
    )
  }
  return rows
    .map((r) => ({
      year: Number(r[iYear]),
      month: Number(r[iMonth]),
      category: String(r[iCat] ?? '').trim() || 'Outros',
      asset: String(r[iAsset] ?? '').trim(),
      unit: String(r[iUnit] ?? '').trim().toUpperCase(),
      balance: toNumber(r[iBal]),
      invested: num(r, iInv),
      avgPrice: num(r, iAvg),
      quote: num(r, iQuote),
      opDate: iDate >= 0 ? toIsoDate(r[iDate]) : null,
      operation: iOp >= 0 ? String(r[iOp] ?? '').trim() || null : null,
      opValue: num(r, iOpVal),
      origQty: num(r, iOrigQty)
    }))
    .filter((r) => r.asset && r.year && r.month && Number.isFinite(r.balance))
}

function parseAportes(values = []) {
  const [header = [], ...rows] = values
  const h = header.map(norm)
  const iYear = h.indexOf('ano')
  const iCat = h.findIndex((x) => x.startsWith('categoria'))
  const monthCols = MONTH_NAMES.map((m) => h.indexOf(m))
  if (iYear < 0 || monthCols.every((i) => i < 0)) return {}

  // { 2026: [jan, fev, …, dez] } em reais
  const out = {}
  for (const r of rows) {
    const year = Number(r[iYear])
    if (!year || norm(r[iCat]) === 'total') continue
    out[year] ||= Array(12).fill(0)
    monthCols.forEach((ci, m) => {
      const v = ci >= 0 ? toNumber(r[ci]) : NaN
      if (Number.isFinite(v)) out[year][m] += v
    })
  }
  return out
}

// ---- store compartilhado ----

// Remove o cache persistente criado por versões anteriores.
function removeLegacyCache() {
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    /* armazenamento indisponível */
  }
}

const fallback = {
  records: SNAPSHOT_HOLDINGS.map((h) => ({ ...h, year: SNAPSHOT.year, month: SNAPSHOT.month })),
  contributions: {},
  syncedAt: null
}

removeLegacyCache()
let state = { data: fallback, fromSheet: false, loading: false, error: null }
const listeners = new Set()
const setState = (patch) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

let inflight = null
let lastToken = null
let sessionVersion = 0

onGoogleSessionEnd(() => {
  sessionVersion += 1
  lastToken = null
  inflight = null
  removeLegacyCache()
  setState({ data: fallback, fromSheet: false, loading: false, error: null })
})

async function syncSheet() {
  if (inflight) return inflight
  if (!SHEET_ID) {
    setState({ loading: false, error: 'Defina VITE_INVESTMENT_SHEET_ID no .env.local.' })
    return Promise.resolve()
  }
  setState({ loading: true, error: null })
  const requestVersion = sessionVersion
  const ranges = [`'${PATRIMONIO}'!A1:Z2000`, `'${APORTES}'!A1:Z2000`]
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&')
  inflight = googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE`
  )
    .then((res) => {
      if (requestVersion !== sessionVersion) return
      const [patr, aport] = res.valueRanges || []
      const records = parsePatrimonio(patr?.values)
      if (!records.length) throw new Error(`A aba "${PATRIMONIO}" está vazia.`)
      const data = { records, contributions: parseAportes(aport?.values), syncedAt: Date.now() }
      setState({ data, fromSheet: true, loading: false })
    })
    .catch((e) => {
      if (requestVersion !== sessionVersion) return
      setState({ loading: false, error: e.message === 'expired' ? null : e.message })
    })
    .finally(() => {
      if (requestVersion === sessionVersion) inflight = null
    })
  return inflight
}

export function useInvestmentSheet() {
  const snap = useSyncExternalStore(subscribe, () => state)
  const auth = useGoogleAuth()
  const canRead = auth.connected && auth.scope.split(' ').includes(SHEETS_SCOPE)

  // Sincroniza sempre que um login novo (com permissão de planilhas) aparece
  useEffect(() => {
    if (canRead && auth.token !== lastToken) {
      lastToken = auth.token
      syncSheet()
    }
  }, [canRead, auth.token])

  const refresh = useCallback(() => {
    if (canRead) syncSheet()
    else auth.connect()
  }, [canRead, auth])

  let status
  if (snap.loading) status = 'syncing'
  else if (snap.error) status = 'error'
  else if (!auth.configured) status = 'not-configured'
  else if (!auth.connected) status = snap.fromSheet ? 'cached' : 'disconnected'
  else if (!canRead) status = 'needs-permission'
  else status = 'synced'

  return {
    ...snap.data,
    fromSheet: snap.fromSheet,
    status,
    error: snap.error,
    refresh,
    sheetUrl: SHEET_ID ? `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit` : null
  }
}
