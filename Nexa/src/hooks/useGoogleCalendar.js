import { useEffect, useState } from 'react'
import { googleFetch, useGoogleAuth } from '../lib/googleAuth'

// Google Agenda (somente leitura), usando o login Google compartilhado.
export { isValidClientId } from '../lib/googleAuth'

const EVENT_COLORS = ['#22c55e', '#3b82f6', '#8b5cf6', '#f97316', '#ec4899']

function toEvent(item, i) {
  const allDay = Boolean(item.start?.date)
  const start = new Date(item.start?.dateTime || `${item.start?.date}T00:00:00`)
  return {
    id: item.id,
    name: item.summary || '(sem título)',
    start,
    allDay,
    time: allDay
      ? 'All day'
      : start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    link: item.htmlLink,
    color: EVENT_COLORS[i % EVENT_COLORS.length]
  }
}

export function useGoogleCalendar({ maxResults = 10 } = {}) {
  const auth = useGoogleAuth()
  const [result, setResult] = useState({ token: null, events: [], error: null })

  useEffect(() => {
    if (!auth.token) return
    let cancelled = false
    const params = new URLSearchParams({
      timeMin: new Date().toISOString(),
      maxResults: String(maxResults),
      singleEvents: 'true',
      orderBy: 'startTime'
    })
    googleFetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`)
      .then((data) => {
        if (!cancelled) setResult({ token: auth.token, events: (data.items || []).map(toEvent), error: null })
      })
      .catch((e) => {
        if (cancelled || e.message === 'expired') return
        setResult({ token: auth.token, events: [], error: e.message })
      })
    return () => {
      cancelled = true
    }
  }, [auth.token, maxResults])

  // Estado derivado: só vale o resultado do token atual
  const current = result.token === auth.token ? result : null
  let status
  if (!auth.configured) status = 'not-configured'
  else if (!auth.connected) status = auth.error ? 'error' : 'idle'
  else if (!current) status = 'loading'
  else status = current.error ? 'error' : 'ready'

  return {
    ...auth,
    events: current?.events || [],
    status,
    error: current?.error || auth.error
  }
}
