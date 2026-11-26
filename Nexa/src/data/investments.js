// Dados FICTÍCIOS de exemplo, no mesmo formato da aba "Patrimônio" da planilha
// "Investimentos". Só são usados até a primeira sincronização com o Google.
//
// `balance` é a quantidade na unidade da coluna "Moeda / unidade":
//   BRL  -> reais
//   USD  -> dólares (convertido com a cotação do dia)
//   USDC -> stablecoin pareada 1:1 com o dólar (tratada como USD)
//   BTC  -> bitcoins (convertido com o preço do BTC em reais)
//
// Sem histórico dos meses anteriores: o ano inteiro é considerado com o
// mesmo patrimônio e sem aportes (aba "Aportes" ainda vazia).

// ID da planilha "Investimentos" no Google Planilhas (sincronizada pelo Nexa).
// Vem do .env.local (VITE_INVESTMENT_SHEET_ID) — nunca coloque o ID aqui.
export const SHEET_ID = import.meta.env.VITE_INVESTMENT_SHEET_ID || ''

export const SNAPSHOT = { year: 2026, month: 11 }

// Sem dados financeiros pessoais ou transações de exemplo.
export const holdings = []

export const CATEGORY_COLORS = {
  Cripto: '#f97316',
  'Renda fixa': '#8b5cf6',
  Ações: '#22c55e',
  'Bolsa / S&P 500': '#3b82f6',
  Reserva: '#14b8a6',
  Dólar: '#eab308'
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Últimos 12 meses terminando no mês do snapshot (ex.: Dec/25 … Nov/26)
export function last12Months() {
  const out = []
  for (let i = 11; i >= 0; i--) {
    const d = new Date(SNAPSHOT.year, SNAPSHOT.month - 1 - i, 1)
    out.push(`${MONTHS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`)
  }
  return out
}
