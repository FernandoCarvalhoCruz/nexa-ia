import { useEffect, useState } from 'react'

// Vagas do Adzuna (agregador oficial: junta vagas de vários sites do país).
// A chamada passa pelo proxy /api/adzuna do Vite, que adiciona a chave.

// No `npm run dev` o Vite diz se há chave; no Cloudflare a chave é segredo do
// servidor, então o app sempre tenta e mostra o erro se não estiver configurada.
/* global __ADZUNA_CONFIGURED__ */
export const ADZUNA_CONFIGURED =
  import.meta.env.PROD || (typeof __ADZUNA_CONFIGURED__ !== 'undefined' && __ADZUNA_CONFIGURED__)

const ADZUNA_COUNTRY = { AU: 'au', NZ: 'nz', BR: 'br', UK: 'gb', US: 'us', CA: 'ca' }
const CURRENCY = { AU: 'AUD', NZ: 'NZD', BR: 'BRL', UK: 'GBP', US: 'USD', CA: 'CAD' }

function stripTags(s) {
  return (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

function timeAgo(iso) {
  const h = Math.round((Date.now() - new Date(iso)) / 3600000)
  if (h < 1) return 'just now'
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'Yesterday' : `${d}d ago`
}

function salary(job, country) {
  const { salary_min: min, salary_max: max } = job
  if (!min && !max) return null
  const fmt = (n) =>
    new Intl.NumberFormat('en', {
      style: 'currency',
      currency: CURRENCY[country] || 'USD',
      notation: 'compact',
      maximumFractionDigits: 0
    }).format(n)
  const range = min && max && Math.round(min) !== Math.round(max) ? `${fmt(min)} – ${fmt(max)}` : fmt(min || max)
  return job.salary_is_predicted === '1' ? `~${range} (estimate)` : range
}

// Cache das respostas (6h) — o plano de teste do Adzuna tem poucas buscas
const CACHE_KEY = 'nexa.adzuna.cache'
const CACHE_MS = 6 * 3600 * 1000

function readCache(url) {
  try {
    const hit = JSON.parse(localStorage.getItem(CACHE_KEY))?.[url]
    return hit && Date.now() - hit.at < CACHE_MS ? hit.data : null
  } catch {
    return null
  }
}

function writeCache(url, data) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}
    for (const k of Object.keys(all)) if (Date.now() - all[k].at > CACHE_MS) delete all[k]
    all[url] = { at: Date.now(), data }
    localStorage.setItem(CACHE_KEY, JSON.stringify(all))
  } catch {
    /* ignora (cota cheia, modo privado) */
  }
}

// Uma busca por URL de cada vez (o React em modo dev roda o efeito 2x, e
// cada chamada gasta cota do Adzuna)
const pending = new Map()
function inflight(url, run) {
  if (!pending.has(url)) {
    pending.set(
      url,
      run().finally(() => pending.delete(url))
    )
  }
  return pending.get(url)
}

export function useAdzuna({ country, term, location, remote, skillNames, page = 1, focus = null }) {
  const key = [country, term, location, remote, page, Boolean(focus)].join('|')
  const [state, setState] = useState({ key: null, jobs: [], count: 0, error: null })

  useEffect(() => {
    if (!ADZUNA_CONFIGURED) return
    let cancelled = false
    const params = new URLSearchParams({
      results_per_page: '50',
      sort_by: 'date',
      max_days_old: '14',
      'content-type': 'application/json'
    })
    const what = [term, remote ? 'remote' : ''].filter(Boolean).join(' ')
    if (what) params.set('what', what)
    if (location && !remote) params.set('where', location)
    if (focus) {
      // Só vagas de TI, de nível júnior/graduate/estágio
      params.set('category', 'it-jobs')
      params.set('what_or', focus.query)
    }
    const url = `/api/adzuna/${ADZUNA_COUNTRY[country]}/search/${page}?${params}`
    const cached = readCache(url)

    ;(cached
      ? Promise.resolve(cached)
      : inflight(url, () => fetch(url).then(async (r) => {
          if (r.status === 401) throw new Error('Your session ended — reload the page to sign in again')
          if (r.status === 503) throw new Error('Adzuna is not configured on the server yet')
          const body = r.status === 502 ? await r.json().catch(() => ({})) : {}
          if (r.status === 403 || body.error === 'upstream_refused')
            throw new Error(
              'Adzuna refused the request — the trial searches may be used up, or the key is wrong'
            )
          if (!r.ok) throw new Error(`Adzuna responded ${r.status}`)
          const data = await r.json()
          writeCache(url, data)
          return data
        }))
    )
      .then((data) => {
        if (cancelled) return
        const profile = skillNames.split('|').filter(Boolean)
        const words = term.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
        const jobs = (data.results || []).map((j) => {
          const title = stripTags(j.title)
          const hay = `${title} ${stripTags(j.description)}`.toLowerCase()
          const hits = profile.filter((p) => hay.includes(p)).length
          const titleHit = words.some((w) => title.toLowerCase().includes(w))
          return {
            id: `adzuna-${j.id}`,
            title,
            company: j.company?.display_name || 'Company not listed',
            location: j.location?.display_name || '',
            mode: /remote|work from home|wfh/i.test(hay) ? 'Remote' : '',
            level: j.contract_time ? j.contract_time.replace('_', ' ') : '',
            salary: salary(j, country),
            source: 'Adzuna',
            posted: timeAgo(j.created),
            url: j.redirect_url,
            tags: [j.category?.label].filter((t) => t && !/unknown/i.test(t)),
            match: Math.min(98, 50 + (titleHit ? 20 : 0) + hits * 8)
          }
        })
        const shown = focus ? jobs.filter(focus.match) : jobs
        setState({ key, jobs: shown, count: data.count || 0, hidden: jobs.length - shown.length, error: null })
      })
      .catch((e) => !cancelled && setState({ key, jobs: [], count: 0, error: e.message }))
    return () => {
      cancelled = true
    }
  }, [key, country, term, location, remote, page, skillNames, focus]) // focus deve ser constante

  const current = state.key === key ? state : null
  return {
    configured: ADZUNA_CONFIGURED,
    loading: ADZUNA_CONFIGURED && !current,
    jobs: current?.jobs || [],
    count: current?.count || 0,
    hidden: current?.hidden || 0,
    error: current?.error
  }
}
