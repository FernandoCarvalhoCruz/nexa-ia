import { useEffect, useMemo, useState } from 'react'
import { useJobAlerts } from '../hooks/useJobAlerts'

// Job Radar — vagas do dia.
// • LinkedIn, Indeed, Gupy, Glassdoor, Catho e InfoJobs não têm API pública de
//   vagas: o Nexa monta a busca já filtrada e abre direto no site. A candidatura
//   acontece lá (Easy Apply do LinkedIn, etc.) e você marca aqui como "Applied".
// • A Remotive tem API aberta: essas vagas aparecem aqui dentro, com link para
//   aplicar (a Remotive pede crédito como fonte — por isso o selo em cada vaga).
// • Vagas e candidaturas ficam salvas neste navegador.

const DAILY_GOAL = 10
const STORE_KEY = 'nexa.jobs.v1'
const SEARCH_KEY = 'nexa.jobs.search.v2' // { country, byCountry: { AU: {terms, location, remote} } }

// País → sites de vagas, local padrão e regiões aceitas no feed remoto
const COUNTRIES = {
  AU: {
    name: 'Australia',
    flag: '🇦🇺',
    location: 'Sydney NSW',
    linkedinLocation: 'Sydney, New South Wales, Australia',
    terms: 'React Developer, Python Developer, IT Support',
    remoteWord: 'remote',
    indeed: 'au.indeed.com',
    remoteRegions: /worldwide|anywhere|apac|asia.?pacific|australia|oceania|new zealand/,
    boards: ['linkedin', 'linkedin_easy', 'seek', 'indeed', 'jora', 'glassdoor_au']
  },
  NZ: {
    name: 'New Zealand',
    flag: '🇳🇿',
    location: 'Auckland',
    linkedinLocation: 'Auckland, New Zealand',
    terms: 'React Developer, Python Developer, IT Support',
    remoteWord: 'remote',
    indeed: 'nz.indeed.com',
    remoteRegions: /worldwide|anywhere|apac|asia.?pacific|new zealand|oceania|australia/,
    boards: ['linkedin', 'linkedin_easy', 'seek_nz', 'indeed']
  },
  BR: {
    name: 'Brasil',
    flag: '🇧🇷',
    location: 'Brasil',
    linkedinLocation: 'Brasil',
    terms: 'Desenvolvedor React, Python, Suporte Técnico',
    remoteWord: 'remoto',
    indeed: 'br.indeed.com',
    remoteRegions: /worldwide|anywhere|latam|americas|brazil|brasil|south america/,
    boards: ['linkedin', 'linkedin_easy', 'indeed', 'gupy', 'glassdoor_br', 'catho', 'infojobs']
  },
  UK: {
    name: 'United Kingdom',
    flag: '🇬🇧',
    location: 'London',
    linkedinLocation: 'London, England, United Kingdom',
    terms: 'React Developer, Python Developer, IT Support',
    remoteWord: 'remote',
    indeed: 'uk.indeed.com',
    remoteRegions: /worldwide|anywhere|europe|emea|uk|united kingdom/,
    boards: ['linkedin', 'linkedin_easy', 'indeed']
  },
  US: {
    name: 'United States',
    flag: '🇺🇸',
    location: 'United States',
    linkedinLocation: 'United States',
    terms: 'React Developer, Python Developer, IT Support',
    remoteWord: 'remote',
    indeed: 'www.indeed.com',
    remoteRegions: /worldwide|anywhere|usa|united states|americas|north america/,
    boards: ['linkedin', 'linkedin_easy', 'indeed']
  },
  CA: {
    name: 'Canada',
    flag: '🇨🇦',
    location: 'Canada',
    linkedinLocation: 'Canada',
    terms: 'React Developer, Python Developer, IT Support',
    remoteWord: 'remote',
    indeed: 'ca.indeed.com',
    remoteRegions: /worldwide|anywhere|canada|americas|north america/,
    boards: ['linkedin', 'linkedin_easy', 'indeed']
  }
}

const defaultsFor = (code) => ({
  terms: COUNTRIES[code].terms,
  location: COUNTRIES[code].location,
  remote: false
})

// Na Austrália/NZ o LinkedIn entende melhor "Sydney, New South Wales, Australia"
const linkedinLoc = (c, location) => (location === c.location ? c.linkedinLocation : location)
const withRemote = (c, term, remote) => (remote ? `${term} ${c.remoteWord}` : term)

const BOARDS = [
  {
    id: 'linkedin',
    name: 'LinkedIn',
    icon: 'bi-linkedin',
    url: ({ c, term, location, remote }) =>
      `https://www.linkedin.com/jobs/search/?${new URLSearchParams({
        keywords: term,
        location: linkedinLoc(c, location),
        f_TPR: 'r86400',
        sortBy: 'DD',
        ...(remote ? { f_WT: '2' } : {})
      })}`,
    hint: 'Last 24h · newest first'
  },
  {
    id: 'linkedin_easy',
    name: 'LinkedIn Easy Apply',
    icon: 'bi-lightning-charge',
    url: ({ c, term, location, remote }) =>
      `https://www.linkedin.com/jobs/search/?${new URLSearchParams({
        keywords: term,
        location: linkedinLoc(c, location),
        f_TPR: 'r86400',
        f_AL: 'true',
        sortBy: 'DD',
        ...(remote ? { f_WT: '2' } : {})
      })}`,
    hint: 'Apply in 1 click on LinkedIn'
  },
  {
    id: 'seek',
    name: 'Seek',
    icon: 'bi-binoculars',
    url: ({ c, term, location, remote }) =>
      `https://www.seek.com.au/jobs?${new URLSearchParams({
        keywords: withRemote(c, term, remote),
        where: location,
        daterange: '1',
        sortmode: 'ListedDate'
      })}`,
    hint: "Australia's #1 job board"
  },
  {
    id: 'seek_nz',
    name: 'Seek NZ',
    icon: 'bi-binoculars',
    url: ({ c, term, location, remote }) =>
      `https://www.seek.co.nz/jobs?${new URLSearchParams({
        keywords: withRemote(c, term, remote),
        where: location,
        daterange: '1',
        sortmode: 'ListedDate'
      })}`,
    hint: "New Zealand's #1 job board"
  },
  {
    id: 'indeed',
    name: 'Indeed',
    icon: 'bi-search',
    url: ({ c, term, location, remote }) =>
      `https://${c.indeed}/jobs?${new URLSearchParams({
        q: withRemote(c, term, remote),
        l: remote ? '' : location,
        fromage: '1',
        sort: 'date'
      })}`,
    hint: 'Last 24h'
  },
  {
    id: 'jora',
    name: 'Jora',
    icon: 'bi-grid',
    url: ({ c, term, location, remote }) =>
      `https://au.jora.com/j?${new URLSearchParams({
        q: withRemote(c, term, remote),
        l: location,
        sp: 'recent',
        a: '24h'
      })}`,
    hint: 'Jobs from many sites'
  },
  {
    id: 'glassdoor_au',
    name: 'Glassdoor',
    icon: 'bi-door-open',
    url: ({ c, term, remote }) =>
      `https://www.glassdoor.com.au/Job/jobs.htm?${new URLSearchParams({
        'sc.keyword': withRemote(c, term, remote)
      })}`,
    hint: 'With company reviews'
  },
  {
    id: 'gupy',
    name: 'Gupy',
    icon: 'bi-building',
    url: ({ term, remote }) =>
      `https://portal.gupy.io/job-search/term=${encodeURIComponent(term)}${remote ? '&workplaceTypes[]=remote' : ''}`,
    hint: 'Brazilian companies'
  },
  {
    id: 'glassdoor_br',
    name: 'Glassdoor',
    icon: 'bi-door-open',
    url: ({ term, remote }) =>
      `https://www.glassdoor.com.br/Vaga/index.htm?${new URLSearchParams({
        'sc.keyword': remote ? `${term} remoto` : term
      })}`,
    hint: 'With company reviews'
  },
  {
    id: 'catho',
    name: 'Catho',
    icon: 'bi-briefcase',
    url: ({ term, remote }) =>
      `https://www.catho.com.br/vagas/?${new URLSearchParams({ q: remote ? `${term} home office` : term })}`,
    hint: ''
  },
  {
    id: 'infojobs',
    name: 'InfoJobs',
    icon: 'bi-info-circle',
    url: ({ term, remote }) =>
      `https://www.infojobs.com.br/empregos.aspx?${new URLSearchParams({
        palabra: remote ? `${term} home office` : term
      })}`,
    hint: ''
  }
]

function plain(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignora */
  }
}

const today = () => new Date().toISOString().slice(0, 10)

function timeAgo(iso) {
  const h = Math.round((Date.now() - new Date(iso)) / 3600000)
  if (h < 1) return 'just now'
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'Yesterday' : `${d}d ago`
}

function streakFrom(tracked) {
  const days = new Set(
    Object.values(tracked)
      .filter((t) => t.status === 'applied' && t.appliedOn)
      .map((t) => t.appliedOn)
  )
  let streak = 0
  const d = new Date()
  if (!days.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1) // hoje ainda conta
  while (days.has(d.toISOString().slice(0, 10))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  return streak
}

// Vagas remotas da Remotive (API pública, CORS liberado)
function useRemotive(term, skillNames, country) {
  const key = `${country}|${term}`
  const [state, setState] = useState({ key: null, jobs: [], error: null })

  useEffect(() => {
    if (!term) return
    let cancelled = false
    const words = plain(term).split(/\s+/).filter((w) => w.length > 2)
    fetch(`https://remotive.com/api/remote-jobs?${new URLSearchParams({ search: term, limit: '40' })}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Remotive respondeu ${r.status}`)
        return r.json()
      })
      .then((data) => {
        if (cancelled) return
        const profile = skillNames.split('|').filter(Boolean)
        const jobs = (data.jobs || [])
          .filter((j) => {
            const hay = plain(`${j.title} ${(j.tags || []).join(' ')}`)
            const where = plain(j.candidate_required_location)
            const reachable = COUNTRIES[country].remoteRegions.test(where)
            return reachable && (words.length === 0 || words.some((w) => hay.includes(w)))
          })
          .map((j) => {
            const hay = plain(`${j.title} ${(j.tags || []).join(' ')}`)
            const hits = profile.filter((p) => hay.includes(p)).length
            const titleHit = words.some((w) => plain(j.title).includes(w))
            return {
              id: `remotive-${j.id}`,
              title: j.title,
              company: j.company_name.trim(),
              logo: j.company_logo,
              location: j.candidate_required_location,
              mode: 'Remote',
              level: j.job_type?.replace('_', ' ') || '',
              salary: j.salary || null,
              source: 'Remotive',
              posted: timeAgo(j.publication_date),
              url: j.url,
              tags: (j.tags || []).slice(0, 4),
              match: Math.min(98, 55 + (titleHit ? 20 : 0) + hits * 8)
            }
          })
          .sort((a, b) => b.match - a.match)
          .slice(0, 12)
        setState({ key, jobs, error: null })
      })
      .catch((e) => !cancelled && setState({ key, jobs: [], error: e.message }))
    return () => {
      cancelled = true
    }
  }, [term, skillNames, country, key])

  const current = state.key === key ? state : null
  return { loading: !current, jobs: current?.jobs || [], error: current?.error }
}

export default function JobRadar({ skills = [] }) {
  const [prefs, setPrefs] = useState(() => {
    const p = readJson(SEARCH_KEY, {})
    return { country: COUNTRIES[p.country] ? p.country : 'AU', byCountry: p.byCountry || {} }
  })
  const country = prefs.country
  const c = COUNTRIES[country]
  const search = { ...defaultsFor(country), ...prefs.byCountry[country] }
  const [draft, setDraft] = useState(search)

  function setSearch(next) {
    setPrefs((p) => ({ ...p, byCountry: { ...p.byCountry, [p.country]: next } }))
  }

  function changeCountry(code) {
    const next = { ...defaultsFor(code), ...prefs.byCountry[code] }
    setPrefs((p) => ({ ...p, country: code }))
    setDraft(next)
    setActiveTerm(0)
  }
  const [tracked, setTracked] = useState(() => readJson(STORE_KEY, {})) // id -> { job, status, appliedOn }
  const [activeTerm, setActiveTerm] = useState(0)
  const [tab, setTab] = useState('alerts')
  const alerts = useJobAlerts()
  const [paste, setPaste] = useState({ url: '', title: '', company: '' })

  const terms = useMemo(
    () =>
      search.terms
        .split(/[,·;|]/)
        .map((t) => t.trim())
        .filter(Boolean),
    [search.terms]
  )
  const term = terms[Math.min(activeTerm, terms.length - 1)] || ''
  const feed = useRemotive(term, skills.map((s) => plain(s.name)).join('|'), country)

  useEffect(() => writeJson(STORE_KEY, tracked), [tracked])
  useEffect(() => writeJson(SEARCH_KEY, prefs), [prefs])

  // Alertas: mostra os do país escolhido (LinkedIn não diz o país no link)
  const alertJobs = alerts.jobs.filter((j) => !j.country || j.country === country)
  const alertsOther = alerts.jobs.length - alertJobs.length
  const boards = c.boards.map((id) => BOARDS.find((b) => b.id === id))
  const boardArgs = { c, term, location: search.location, remote: search.remote }

  const all = Object.values(tracked)
  const appliedToday = all.filter((t) => t.status === 'applied' && t.appliedOn === today()).length
  const saved = all.filter((t) => t.status === 'saved').length
  const appliedTotal = all.filter((t) => t.status === 'applied').length
  const streak = streakFrom(tracked)
  const pct = Math.min(100, Math.round((appliedToday / DAILY_GOAL) * 100))
  const radius = 26
  const circ = 2 * Math.PI * radius

  function setStatus(job, status) {
    setTracked((prev) => {
      const cur = prev[job.id]
      if (cur?.status === status) {
        const next = { ...prev }
        delete next[job.id]
        return next
      }
      return {
        ...prev,
        [job.id]: { job, status, appliedOn: status === 'applied' ? today() : null }
      }
    })
  }

  function apply(job) {
    window.open(job.url, '_blank', 'noopener')
    if (tracked[job.id]?.status !== 'applied') setStatus(job, 'applied')
  }

  function runSearch(e) {
    e.preventDefault()
    setSearch(draft)
    setActiveTerm(0)
  }

  function addPasted(e) {
    e.preventDefault()
    let host
    try {
      host = new URL(paste.url).hostname.replace(/^www\./, '')
    } catch {
      return
    }
    const source =
      BOARDS.find((p) => host.includes(p.id.split('_')[0]))?.name.replace(/ Easy Apply| NZ/, '') || host
    const job = {
      id: `link-${paste.url}`,
      title: paste.title.trim() || 'Job opening',
      company: paste.company.trim() || source,
      location: '',
      mode: '',
      level: '',
      salary: null,
      source,
      posted: 'added ' + new Date().toLocaleDateString('pt-BR'),
      url: paste.url.trim(),
      tags: [],
      match: null
    }
    setTracked((prev) => ({ ...prev, [job.id]: { job, status: 'saved', appliedOn: null } }))
    setPaste({ url: '', title: '', company: '' })
    setTab('tracked')
  }

  const trackedList = all.sort((a, b) => (a.status === b.status ? 0 : a.status === 'saved' ? -1 : 1))
  const list =
    tab === 'alerts' ? alertJobs : tab === 'feed' ? feed.jobs : trackedList.map((t) => t.job)
  const linkedinAlertUrl = BOARDS[0].url(boardArgs)

  return (
    <>
      <header className='page_head'>
        <div>
          <h1>Job Radar</h1>
          <p className='muted'>Search every job board at once — pick, apply, keep the streak.</p>
        </div>
      </header>

      <section className='radar_top'>
        <article className='panel goal'>
          <div className='ring big_ring'>
            <svg viewBox='0 0 64 64'>
              <circle cx='32' cy='32' r={radius} className='ring_track' />
              <circle
                cx='32'
                cy='32'
                r={radius}
                className='ring_value blue_ring'
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - pct / 100)}
              />
            </svg>
            <span>
              {appliedToday}/{DAILY_GOAL}
            </span>
          </div>
          <div>
            <h3>Today's goal</h3>
            <p className='muted small'>Apply to {DAILY_GOAL} jobs a day</p>
            <p className='streak'>
              <i className='bi bi-fire'></i> {streak}-day streak
            </p>
          </div>
        </article>

        {[
          { label: 'In the feed', value: feed.jobs.length, icon: 'bi-radar', tone: 'blue' },
          { label: 'Saved', value: saved, icon: 'bi-bookmark', tone: 'purple' },
          { label: 'Applied (total)', value: appliedTotal, icon: 'bi-send-check', tone: 'green' },
          { label: 'Applied today', value: appliedToday, icon: 'bi-calendar-check', tone: 'orange' }
        ].map((s) => (
          <div className='stat' key={s.label}>
            <p className='muted'>
              <i className={`bi ${s.icon} ${s.tone}`}></i> {s.label}
            </p>
            <p className='big'>{s.value}</p>
          </div>
        ))}
      </section>

      <form className='panel radar_filters' onSubmit={runSearch}>
        <label className='search filter_field country_field'>
          <i className='bi bi-globe2'></i>
          <select value={country} onChange={(e) => changeCountry(e.target.value)} aria-label='Country'>
            {Object.entries(COUNTRIES).map(([code, info]) => (
              <option key={code} value={code}>
                {info.name}
              </option>
            ))}
          </select>
        </label>
        <label className='search filter_field'>
          <i className='bi bi-search'></i>
          <input
            type='text'
            value={draft.terms}
            onChange={(e) => setDraft({ ...draft, terms: e.target.value })}
            placeholder='Roles, separated by commas'
            aria-label='Roles'
          />
        </label>
        <label className='search filter_field small_field'>
          <i className='bi bi-geo-alt'></i>
          <input
            type='text'
            value={draft.location}
            onChange={(e) => setDraft({ ...draft, location: e.target.value })}
            aria-label='Location'
          />
        </label>
        <label className='toggle'>
          <input
            type='checkbox'
            checked={draft.remote}
            onChange={(e) => setDraft({ ...draft, remote: e.target.checked })}
          />
          Remote only
        </label>
        <button className='btn_primary' type='submit'>
          <i className='bi bi-radar'></i> Search
        </button>
      </form>

      <section className='panel platforms'>
        <header className='platforms_head'>
          <div>
            <h3>Search on the job boards</h3>
            <p className='muted small'>
              Opens the search already filtered (newest first). Apply there, then mark it as applied
              here.
            </p>
          </div>
          {terms.length > 1 && (
            <div className='currency_switch'>
              {terms.map((t, i) => (
                <button
                  type='button'
                  key={t}
                  className={t === term ? 'active' : ''}
                  onClick={() => setActiveTerm(i)}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </header>
        <div className='platform_grid'>
          {boards.map((p) => (
            <a
              key={p.id}
              className='platform'
              href={p.url(boardArgs)}
              target='_blank'
              rel='noreferrer'
            >
              <i className={`bi ${p.icon}`}></i>
              <span>
                <strong>{p.name}</strong>
                {p.hint && <small className='muted'>{p.hint}</small>}
              </span>
              <i className='bi bi-box-arrow-up-right muted'></i>
            </a>
          ))}
        </div>

        <form className='paste_job' onSubmit={addPasted}>
          <p className='muted small'>
            <i className='bi bi-link-45deg'></i> Found a job on LinkedIn or elsewhere? Paste the link
            to track it here.
          </p>
          <div className='paste_fields'>
            <input
              className='field'
              type='url'
              required
              placeholder='https://www.linkedin.com/jobs/view/…'
              value={paste.url}
              onChange={(e) => setPaste({ ...paste, url: e.target.value })}
            />
            <input
              className='field'
              placeholder='Job title'
              value={paste.title}
              onChange={(e) => setPaste({ ...paste, title: e.target.value })}
            />
            <input
              className='field'
              placeholder='Company'
              value={paste.company}
              onChange={(e) => setPaste({ ...paste, company: e.target.value })}
            />
            <button className='btn_ghost' type='submit'>
              <i className='bi bi-plus-lg'></i> Track
            </button>
          </div>
        </form>
      </section>

      <div className='currency_switch job_tabs'>
        <button className={tab === 'alerts' ? 'active' : ''} onClick={() => setTab('alerts')}>
          <i className='bi bi-envelope'></i> From your alerts ({alertJobs.length})
        </button>
        <button className={tab === 'feed' ? 'active' : ''} onClick={() => setTab('feed')}>
          Remote feed · {term || '—'}
        </button>
        <button className={tab === 'tracked' ? 'active' : ''} onClick={() => setTab('tracked')}>
          My applications ({all.length})
        </button>
      </div>

      {tab === 'alerts' && (
        <section className='panel alerts_info'>
          {alerts.status === 'needs-gmail' && (
            <p className='muted small'>
              <i className='bi bi-info-circle'></i> Connect Gmail (Inbox Pulse) so Nexa can read
              your job alert emails.
            </p>
          )}
          {alerts.status === 'loading' && <p className='muted small'>Reading job alerts in Gmail…</p>}
          {alerts.status === 'error' && <p className='error_text'>{alerts.error}</p>}
          {alerts.status === 'ready' && (
            <div className='alerts_row'>
              <p className='muted small'>
                <i className='bi bi-envelope-check green'></i> {alerts.emails} alert email
                {alerts.emails === 1 ? '' : 's'} in the last 14 days · {alertJobs.length} job
                {alertJobs.length === 1 ? '' : 's'} in {c.name}
                {alertsOther > 0 && (
                  <>
                    {' '}
                    · {alertsOther} from other countries hidden (switch country to see them)
                  </>
                )}
              </p>
              <button className='btn_ghost' onClick={alerts.refresh}>
                <i className='bi bi-arrow-clockwise'></i> Refresh
              </button>
            </div>
          )}
          {alerts.status === 'ready' && alertJobs.length === 0 && (
            <div className='alerts_help'>
              <h4>Turn on job alerts for {c.name} so they show up here</h4>
              <ol className='steps'>
                <li>
                  Open your{' '}
                  <a href={linkedinAlertUrl} target='_blank' rel='noreferrer'>
                    LinkedIn search for “{term}”
                  </a>
                  .
                </li>
                <li>
                  Click <strong>Set alert</strong> (“Criar alerta de vaga”) at the top of the results,
                  and choose to receive it by <strong>email</strong>, daily.
                </li>
                <li>
                  Repeat for each role.{' '}
                  {country === 'AU' || country === 'NZ'
                    ? 'On Seek, click “Save this search” and turn on email alerts — they show up here too, and so do Indeed alerts.'
                    : country === 'BR'
                      ? 'Indeed and Gupy alerts work the same way.'
                      : 'Indeed alerts work the same way.'}
                </li>
                <li>When the first alert email arrives, the jobs appear in this tab.</li>
              </ol>
            </div>
          )}
        </section>
      )}

      <section className='jobs'>
        {tab === 'feed' && feed.loading && <p className='muted'>Looking for remote jobs…</p>}
        {tab === 'feed' && feed.error && <p className='error_text'>{feed.error}</p>}
        {tab === 'feed' && !feed.loading && !feed.error && list.length === 0 && (
          <p className='muted'>
            No remote jobs open to {c.name} for “{term}” right now. Try the job boards above.
          </p>
        )}
        {tab === 'tracked' && list.length === 0 && (
          <p className='muted'>Nothing tracked yet. Save or apply to a job and it shows up here.</p>
        )}
        {list.map((j) => {
          const st = tracked[j.id]?.status
          return (
            <article className={`job ${st || ''}`} key={j.id}>
              <header>
                <span className='job_logo'>{j.company[0]}</span>
                <div>
                  <h4>{j.title}</h4>
                  <p className='muted small'>
                    {j.company}
                    {j.location ? ` · ${j.location}` : ''}
                  </p>
                </div>
                {j.match != null && (
                  <span className='match' title='Match with your skills'>
                    {j.match}%
                  </span>
                )}
              </header>

              {(j.mode || j.level || j.salary) && (
                <div className='job_meta'>
                  {j.mode && (
                    <span>
                      <i className='bi bi-laptop'></i> {j.mode}
                    </span>
                  )}
                  {j.level && (
                    <span>
                      <i className='bi bi-bar-chart-steps'></i> {j.level}
                    </span>
                  )}
                  {j.salary && (
                    <span>
                      <i className='bi bi-cash'></i> {j.salary}
                    </span>
                  )}
                </div>
              )}

              {j.tags.length > 0 && (
                <div className='chips'>
                  {j.tags.map((t) => (
                    <span className='chip muted' key={t}>
                      {t.trim()}
                    </span>
                  ))}
                </div>
              )}

              <footer>
                <span className='muted small'>
                  <i className={`bi ${j.source === 'LinkedIn' ? 'bi-linkedin' : 'bi-globe2'}`}></i>{' '}
                  via {j.source} · {j.posted}
                </span>
                <div className='job_actions'>
                  <button
                    className={`icon_btn ${st === 'saved' ? 'on' : ''}`}
                    title='Save'
                    onClick={() => setStatus(j, 'saved')}
                  >
                    <i className={`bi ${st === 'saved' ? 'bi-bookmark-fill' : 'bi-bookmark'}`}></i>
                  </button>
                  {st === 'applied' ? (
                    <button
                      className='btn_ghost applied_btn'
                      title='Click to undo'
                      onClick={() => setStatus(j, 'applied')}
                    >
                      <i className='bi bi-check2'></i> Applied
                    </button>
                  ) : (
                    <button className='btn_primary' onClick={() => apply(j)} title={`Opens on ${j.source}`}>
                      Apply <i className='bi bi-box-arrow-up-right'></i>
                    </button>
                  )}
                </div>
              </footer>
            </article>
          )
        })}
      </section>
    </>
  )
}
