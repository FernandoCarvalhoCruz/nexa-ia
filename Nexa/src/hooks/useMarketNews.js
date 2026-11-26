import { useEffect, useState } from 'react'

// Notícias de mercado via Google News RSS (através do proxy /api/news do Vite).
export const NEWS_TOPICS = [
  { id: 'brasil', label: 'Brasil', tone: 'green', query: 'economia Brasil OR Ibovespa OR Selic OR dólar when:2d' },
  { id: 'bitcoin', label: 'Bitcoin', tone: 'orange', query: 'Bitcoin OR criptomoedas when:2d' },
  { id: 'global', label: 'Global', tone: 'blue', query: 'economia mundial OR Wall Street OR Fed OR mercados globais when:2d' }
]

const PER_TOPIC = 5
const REFRESH_MS = 15 * 60 * 1000

function parseRss(xml, topic) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  return [...doc.querySelectorAll('item')].slice(0, PER_TOPIC).map((item) => {
    const source = item.querySelector('source')?.textContent?.trim() || ''
    let title = item.querySelector('title')?.textContent?.trim() || ''
    // O Google News coloca " - Fonte" no fim do título.
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3))
    }
    return {
      id: item.querySelector('guid')?.textContent || item.querySelector('link')?.textContent,
      title,
      source,
      link: item.querySelector('link')?.textContent,
      date: new Date(item.querySelector('pubDate')?.textContent),
      topic
    }
  })
}

async function fetchTopic(topic) {
  const params = new URLSearchParams({ q: topic.query, hl: 'pt-BR', gl: 'BR', ceid: 'BR:pt-419' })
  const res = await fetch(`/api/news?${params}`)
  if (!res.ok) throw new Error(`news ${res.status}`)
  return parseRss(await res.text(), topic)
}

// Intercala os tópicos: Brasil, Bitcoin, Global, Brasil, Bitcoin, ...
function interleave(lists) {
  const out = []
  const max = Math.max(0, ...lists.map((l) => l.length))
  for (let i = 0; i < max; i++) {
    for (const l of lists) if (l[i]) out.push(l[i])
  }
  return out
}

export function useMarketNews() {
  const [news, setNews] = useState([])
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    let cancelled = false

    async function load() {
      const results = await Promise.allSettled(NEWS_TOPICS.map(fetchTopic))
      if (cancelled) return
      const lists = results.map((r) => (r.status === 'fulfilled' ? r.value : []))
      const merged = interleave(lists)
      setNews(merged)
      setStatus(merged.length ? 'ready' : 'error')
    }

    load()
    const id = setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [])

  return { news, status }
}

export function timeAgo(date) {
  const diff = Math.max(0, Date.now() - date.getTime())
  const min = Math.round(diff / 60000)
  if (min < 60) return `${min}min ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}
