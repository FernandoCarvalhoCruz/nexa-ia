import { useEffect, useMemo, useState } from 'react'
import { CATEGORY_COLORS, MONTHS } from '../data/investments'
import { useCurrency } from './useCurrency'
import { canPriceHistorically, histKey, useHistoricalPrices } from './useHistoricalPrices'
import { useInvestmentSheet } from './useInvestmentSheet'

// Preço do BTC em reais (CoinGecko), com cache de 10 min no navegador.
const BTC_KEY = 'nexa.btc.brl'
const BTC_TTL = 10 * 60 * 1000
const BTC_FALLBACK = 355000

const EXTRA_COLORS = ['#ec4899', '#06b6d4', '#a3e635', '#f43f5e', '#64748b']

// Rótulos curtos para os gráficos de colunas
const SHORT_NAMES = {
  'Dólar americano': 'Dólar'
}
const shortName = (raw) => {
  if (SHORT_NAMES[raw]) return SHORT_NAMES[raw]
  const name = raw.replace(/^fundo de investimento\s+/i, 'Fundo ')
  return name.length > 14 ? `${name.slice(0, 13)}…` : name
}

function readBtc() {
  try {
    return JSON.parse(localStorage.getItem(BTC_KEY))
  } catch {
    return null
  }
}

function useBtcPrice() {
  const [btc, setBtc] = useState(readBtc)

  useEffect(() => {
    if (btc && Date.now() - btc.fetchedAt < BTC_TTL) return
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then((data) => {
        const next = { brl: data.bitcoin.brl, fetchedAt: Date.now() }
        try {
          localStorage.setItem(BTC_KEY, JSON.stringify(next))
        } catch {
          /* ignora */
        }
        setBtc(next)
      })
      .catch(() => {
        /* mantém cache/fallback */
      })
  }, [btc])

  return { price: btc?.brl ?? BTC_FALLBACK, live: Boolean(btc) }
}

const periodKey = (y, m) => y * 12 + (m - 1)
const dateKey = (iso) => {
  const [y, m] = iso.split('-').map(Number)
  return periodKey(y, m)
}

// Custo (quanto foi pago, em reais) de uma linha da planilha.
// Regras, nesta ordem:
//   1. Preço médio + Cotação informada (ações/ETFs): custo = valor × preço médio ÷ cotação
//   2. Valor da operação (BRL): custo = valor pago (proporcional se parte já saiu)
//   3. Data da operação em moeda/cripto: custo = quantidade × preço daquele dia
//   4. Coluna antiga "Valor investido (R$)"
function costOf(h, valueBRL, hist) {
  if (h.avgPrice > 0 && h.quote > 0) {
    return { cost: (valueBRL * h.avgPrice) / h.quote, method: 'avg' }
  }
  if (h.opValue > 0) {
    const share = h.origQty > 0 ? Math.min(1, h.balance / h.origQty) : 1
    return { cost: h.opValue * share, method: 'operation' }
  }
  if (h.opDate && canPriceHistorically(h.unit)) {
    const then = hist[histKey(h.unit, h.opDate)]
    if (then == null) return { cost: null, method: 'pending' }
    return { cost: (h.origQty > 0 ? h.origQty : h.balance) * then, method: 'date' }
  }
  if (h.invested > 0) return { cost: h.invested, method: 'invested' }
  return { cost: null, method: null }
}

// Calcula o patrimônio em reais (moeda base) a partir da planilha.
export function usePortfolio() {
  const { inReais } = useCurrency()
  const btc = useBtcPrice()
  const sheet = useInvestmentSheet()

  const histRequests = useMemo(
    () => sheet.records.filter((r) => r.opDate).map((r) => ({ unit: r.unit, date: r.opDate })),
    [sheet.records]
  )
  const hist = useHistoricalPrices(histRequests)

  const computed = useMemo(() => {
    // Preço de hoje de 1 unidade em reais
    const priceBRL = {
      BRL: 1,
      USD: inReais.USD,
      USDC: inReais.USD, // stablecoins pareadas 1:1 com o dólar
      USDT: inReais.USD,
      AUD: inReais.AUD,
      BTC: btc.price
    }
    const colorFor = (() => {
      const extra = {}
      let i = 0
      return (cat) =>
        CATEGORY_COLORS[cat] || (extra[cat] ||= EXTRA_COLORS[i++ % EXTRA_COLORS.length])
    })()

    const valueOf = (h) => h.balance * (priceBRL[h.unit] ?? 0)

    // Agrupa por período (Ano/Mês) — o mais recente é o patrimônio atual
    const periods = {}
    for (const r of sheet.records) {
      ;(periods[periodKey(r.year, r.month)] ||= []).push(r)
    }
    const keys = Object.keys(periods).map(Number).sort((a, b) => a - b)
    const latestKey = keys[keys.length - 1]
    const latestYear = Math.floor(latestKey / 12)
    const latestMonth = (latestKey % 12) + 1
    const current = periods[latestKey] || []

    // ---- linhas (lotes) com custo e resultado ----
    const lots = current.map((h) => {
      const valueBRL = valueOf(h)
      const { cost, method } = costOf(h, valueBRL, hist.prices)
      const hasCost = cost != null && cost > 0
      const gain = hasCost ? valueBRL - cost : null
      const thenPrice = h.opDate ? hist.prices[histKey(h.unit, h.opDate)] : null
      const qty = h.origQty > 0 ? h.origQty : h.balance
      return {
        ...h,
        short: shortName(h.asset),
        price: priceBRL[h.unit],
        priced: priceBRL[h.unit] != null,
        valueBRL,
        cost: hasCost ? cost : null,
        costMethod: method,
        hasCost,
        gain,
        gainPct: hasCost ? (gain / cost) * 100 : null,
        // Preço pago por unidade e preço de mercado no dia da operação
        paidUnit: h.opValue > 0 && qty > 0 ? h.opValue / qty : h.avgPrice || null,
        marketThen: thenPrice ?? null,
        color: colorFor(h.category)
      }
    })

    // ---- posições (soma dos lotes do mesmo ativo) ----
    const posMap = {}
    for (const l of lots) {
      const k = `${l.asset}|${l.unit}`
      const p = (posMap[k] ||= {
        asset: l.asset,
        short: l.short,
        category: l.category,
        unit: l.unit,
        color: l.color,
        price: l.price,
        priced: l.priced,
        balance: 0,
        valueBRL: 0,
        cost: 0,
        costValue: 0, // valor atual só dos lotes com custo
        lots: 0,
        lotsWithCost: 0,
        avgPrice: l.avgPrice,
        quote: l.quote
      })
      p.balance += l.balance
      p.valueBRL += l.valueBRL
      p.lots += 1
      if (l.hasCost) {
        p.cost += l.cost
        p.costValue += l.valueBRL
        p.lotsWithCost += 1
      }
    }
    const rows = Object.values(posMap)
      .map((p) => {
        const hasCost = p.lotsWithCost > 0
        const gain = hasCost ? p.costValue - p.cost : null
        return {
          ...p,
          hasCost,
          partialCost: hasCost && p.lotsWithCost < p.lots,
          gain,
          gainPct: hasCost ? (gain / p.cost) * 100 : null
        }
      })
      .sort((a, b) => b.valueBRL - a.valueBRL)

    const total = rows.reduce((s, r) => s + r.valueBRL, 0)

    // ---- resultado geral ----
    const withCost = lots.filter((l) => l.hasCost)
    const investedTotal = withCost.reduce((s, l) => s + l.cost, 0)
    const gainTotal = withCost.reduce((s, l) => s + l.gain, 0)
    const assetsWithCost = rows.filter((r) => r.hasCost).length
    const result = withCost.length
      ? {
          invested: investedTotal,
          gain: gainTotal,
          pct: (gainTotal / investedTotal) * 100,
          count: assetsWithCost,
          of: rows.length
        }
      : null
    const investedVsCurrent = rows
      .filter((r) => r.hasCost)
      .map((r) => ({ name: r.short, full: r.asset, invested: r.cost, current: r.costValue }))

    // Operações datadas, da mais recente para a mais antiga
    const operations = lots
      .filter((l) => l.opDate)
      .sort((a, b) => (a.opDate < b.opDate ? 1 : -1))

    // ---- gráficos ----
    const byCategoryMap = rows.reduce((acc, r) => {
      acc[r.category] = (acc[r.category] || 0) + r.valueBRL
      return acc
    }, {})
    const byCategory = Object.entries(byCategoryMap)
      .map(([name, value]) => ({ name, value, color: colorFor(name) }))
      .sort((a, b) => b.value - a.value)

    const byAsset = rows.map((r) => ({ name: r.short, full: r.asset, value: r.valueBRL, color: r.color }))

    // Evolução: 12 meses até o período mais recente. Uma linha com "Data da
    // operação" só conta a partir do mês da operação; linhas sem data contam
    // o ano todo. Valores com os preços de hoje.
    const evolution = []
    for (let i = 11; i >= 0; i--) {
      const k = latestKey - i
      const base = [...keys].reverse().find((x) => x <= k) ?? keys[0]
      const value = (periods[base] || [])
        .filter((h) => !h.opDate || dateKey(h.opDate) <= k)
        .reduce((s, h) => s + valueOf(h), 0)
      evolution.push({
        month: `${MONTHS[((k % 12) + 12) % 12]}/${String(Math.floor(k / 12)).slice(2)}`,
        value
      })
    }
    const prev = evolution[evolution.length - 2]?.value || 0
    const monthChangePct = prev ? ((total - prev) / prev) * 100 : 0

    // Dinheiro que entrou no mês mais recente (operações datadas nesse mês)
    const addedThisMonth = lots
      .filter((l) => l.opDate && dateKey(l.opDate) === latestKey)
      .reduce((s, l) => s + (l.hasCost ? l.cost : l.valueBRL), 0)

    const yearContrib = sheet.contributions?.[latestYear] || Array(12).fill(0)
    const monthlyContributions = yearContrib.map((v, m) => ({ month: MONTHS[m], value: v }))
    const contributions = yearContrib.reduce((s, v) => s + v, 0)

    return {
      rows,
      lots,
      operations,
      total,
      byCategory,
      byAsset,
      evolution,
      monthChangePct,
      addedThisMonth,
      contributions,
      monthlyContributions,
      result,
      investedVsCurrent,
      period: { year: latestYear, month: latestMonth },
      unpriced: rows.filter((r) => !r.priced).map((r) => r.unit)
    }
  }, [inReais, btc.price, sheet.records, sheet.contributions, hist.prices])

  return {
    ...computed,
    btcPrice: btc.price,
    btcLive: btc.live,
    histLoading: hist.loading,
    sheet
  }
}
