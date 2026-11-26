import { useEffect, useMemo, useState } from 'react'

// Preço de 1 unidade em reais numa data passada:
//   BTC            -> CoinGecko (/coins/bitcoin/history)
//   USD/USDC/USDT  -> Banco Central Europeu (api.frankfurter.dev), dólar
//   AUD            -> Banco Central Europeu
// Preços históricos não mudam, então ficam guardados no navegador para sempre.

const CACHE_KEY = 'nexa.hist.prices'

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}
  } catch {
    return {}
  }
}

function writeCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    /* ignora */
  }
}

const FX_BASE = { USD: 'USD', USDC: 'USD', USDT: 'USD', AUD: 'AUD' }

export const canPriceHistorically = (unit) => unit === 'BTC' || unit in FX_BASE

export const histKey = (unit, date) => `${FX_BASE[unit] || unit}@${date}`

async function fetchPrice(unit, date) {
  if (unit === 'BTC') {
    const [y, m, d] = date.split('-')
    const r = await fetch(
      `https://api.coingecko.com/api/v3/coins/bitcoin/history?date=${d}-${m}-${y}&localization=false`
    )
    if (!r.ok) throw new Error(`coingecko ${r.status}`)
    const data = await r.json()
    const brl = data?.market_data?.current_price?.brl
    if (!brl) throw new Error('no price')
    return brl
  }
  const base = FX_BASE[unit]
  const r = await fetch(`https://api.frankfurter.dev/v1/${date}?base=${base}&symbols=BRL`)
  if (!r.ok) throw new Error(`frankfurter ${r.status}`)
  const data = await r.json()
  return data.rates.BRL
}

// requests: [{ unit, date }]  ->  { "USD@2026-11-03": 5.4934, … }
export function useHistoricalPrices(requests) {
  const [cache, setCache] = useState(readCache)
  const [failed, setFailed] = useState({})

  const missing = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    const seen = new Set()
    return requests.filter(({ unit, date }) => {
      const k = histKey(unit, date)
      if (
        !date ||
        date > today ||
        !canPriceHistorically(unit) ||
        seen.has(k) ||
        k in cache ||
        k in failed
      ) {
        return false
      }
      seen.add(k)
      return true
    })
  }, [requests, cache, failed])

  useEffect(() => {
    if (!missing.length) return
    let cancelled = false
    ;(async () => {
      const found = {}
      const errors = {}
      // Em sequência para não estourar o limite da API gratuita
      for (const { unit, date } of missing) {
        const k = histKey(unit, date)
        try {
          found[k] = await fetchPrice(unit, date)
        } catch {
          errors[k] = true // tenta de novo quando a página recarregar
        }
      }
      if (cancelled) return
      if (Object.keys(found).length) {
        setCache((c) => {
          const next = { ...c, ...found }
          writeCache(next)
          return next
        })
      }
      if (Object.keys(errors).length) setFailed((f) => ({ ...f, ...errors }))
    })()
    return () => {
      cancelled = true
    }
  }, [missing])

  return { prices: cache, loading: missing.length > 0 }
}
