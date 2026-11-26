/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState } from 'react'

// O real (BRL) é a moeda base: os valores da carteira são guardados em reais
// e convertidos para USD/AUD com a cotação do dia do Banco Central Europeu
// (api.frankfurter.dev). A tela de investimentos abre sempre em USD.
export const BASE = 'BRL'
export const DEFAULT_VIEW = 'USD'

export const CURRENCIES = [
  { code: 'BRL', label: 'Real', locale: 'pt-BR', flag: '🇧🇷' },
  { code: 'USD', label: 'Dollar', locale: 'en-US', flag: '🇺🇸' },
  // en-US para aparecer "A$" e não confundir com o dólar americano
  { code: 'AUD', label: 'Australian Dollar', locale: 'en-US', flag: '🇦🇺' }
]

const RATES_KEY = 'nexa.rates.brl'
const RATES_TTL = 6 * 60 * 60 * 1000

// Quanto vale 1 real em cada moeda. Usadas só se a API estiver fora do ar
// e não houver cache.
const FALLBACK_RATES = { BRL: 1, USD: 0.1667, AUD: 0.252 }

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignora */
  }
}

const CurrencyContext = createContext(null)

export function CurrencyProvider({ children }) {
  const [currency, setCurrency] = useState(DEFAULT_VIEW)
  const [rates, setRates] = useState(() => readJson(RATES_KEY))

  useEffect(() => {
    if (rates && Date.now() - rates.fetchedAt < RATES_TTL) return
    const symbols = CURRENCIES.map((c) => c.code).filter((c) => c !== BASE)
    fetch(`https://api.frankfurter.dev/v1/latest?base=${BASE}&symbols=${symbols.join(',')}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then((data) => {
        const next = { values: { [BASE]: 1, ...data.rates }, date: data.date, fetchedAt: Date.now() }
        writeJson(RATES_KEY, next)
        setRates(next)
      })
      .catch(() => {
        /* mantém cache/fallback */
      })
  }, [rates])

  const value = useMemo(() => {
    const table = rates?.values || FALLBACK_RATES
    const info = CURRENCIES.find((c) => c.code === currency)
    const rate = table[currency] ?? 1

    // brl -> moeda selecionada
    const convert = (brl) => brl * rate

    const format = (brl, opts = {}) =>
      convert(brl).toLocaleString(info.locale, {
        style: 'currency',
        currency,
        ...opts
      })

    // Para eixos de gráfico: "R$ 156 mil", "$25K", "A$38K"
    const formatShort = (brl) => {
      const v = convert(brl)
      if (v === 0) return format(0, { maximumFractionDigits: 0 })
      return new Intl.NumberFormat(info.locale, {
        style: 'currency',
        currency,
        notation: 'compact',
        maximumFractionDigits: 1
      }).format(v)
    }

    // Quanto 1 unidade de cada moeda vale em reais (ex.: USD -> 5,99)
    const inReais = Object.fromEntries(
      CURRENCIES.filter((c) => c.code !== BASE).map((c) => [c.code, 1 / table[c.code]])
    )

    return {
      currency,
      setCurrency,
      rate,
      inReais,
      rateDate: rates?.date || null,
      live: Boolean(rates),
      convert,
      format,
      formatShort
    }
  }, [currency, rates])

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error('useCurrency must be used inside <CurrencyProvider>')
  return ctx
}

export function CurrencySwitcher() {
  const { currency, setCurrency } = useCurrency()
  return (
    <div className='currency_switch' role='group' aria-label='Currency'>
      {CURRENCIES.map((c) => (
        <button
          key={c.code}
          type='button'
          className={currency === c.code ? 'active' : ''}
          onClick={() => setCurrency(c.code)}
          title={c.label}
        >
          {c.code}
        </button>
      ))}
    </div>
  )
}
