import { useEffect, useState } from 'react'
import { ALERT_QUERY, htmlFromMessage, parseAlertHtml } from '../lib/jobAlerts'
import { GMAIL_SCOPE, googleFetch, useGoogleAuth } from '../lib/googleAuth'

const API = 'https://gmail.googleapis.com/gmail/v1/users/me'

function timeAgo(date) {
  const h = Math.round((Date.now() - date) / 3600000)
  if (h < 1) return 'just now'
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'Yesterday' : `${d}d ago`
}

// Vagas vindas dos e-mails de alerta do LinkedIn / Indeed / Gupy no Gmail
export function useJobAlerts() {
  const auth = useGoogleAuth()
  const granted = auth.scope.split(' ').includes(GMAIL_SCOPE)
  const [result, setResult] = useState({ token: null, jobs: [], emails: 0, error: null })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!auth.token || !granted) return
    let cancelled = false
    ;(async () => {
      const list = await googleFetch(
        `${API}/messages?${new URLSearchParams({ q: ALERT_QUERY, maxResults: '20' })}`
      )
      const ids = (list.messages || []).map((m) => m.id)
      const seen = new Map()
      for (let i = 0; i < ids.length; i += 5) {
        const msgs = await Promise.all(
          ids.slice(i, i + 5).map((id) => googleFetch(`${API}/messages/${id}?format=full`))
        )
        for (const msg of msgs) {
          const received = new Date(Number(msg.internalDate))
          for (const job of parseAlertHtml(htmlFromMessage(msg), received)) {
            // A mesma vaga pode vir em vários alertas: fica a mais recente
            const prev = seen.get(job.id)
            if (!prev || prev.received < received) seen.set(job.id, job)
          }
        }
      }
      const jobs = [...seen.values()]
        .sort((a, b) => b.received - a.received)
        .map((j) => ({
          id: j.id,
          title: j.title,
          company: j.company || j.source,
          location: j.location,
          mode: /remot|home office/i.test(`${j.title} ${j.location}`) ? 'Remote' : '',
          level: '',
          salary: null,
          source: j.source,
          country: j.country,
          posted: `alert ${timeAgo(j.received)}`,
          url: j.url,
          tags: [],
          match: null
        }))
      if (!cancelled) setResult({ token: auth.token, jobs, emails: ids.length, error: null })
    })().catch((e) => {
      if (cancelled || e.message === 'expired') return
      setResult({ token: auth.token, jobs: [], emails: 0, error: e.message })
    })
    return () => {
      cancelled = true
    }
  }, [auth.token, granted, reload])

  const current = result.token === auth.token ? result : null
  let status
  if (!auth.connected || !granted) status = 'needs-gmail'
  else if (!current) status = 'loading'
  else status = current.error ? 'error' : 'ready'

  return {
    status,
    jobs: current?.jobs || [],
    emails: current?.emails || 0,
    error: current?.error,
    refresh: () => setReload((n) => n + 1)
  }
}
