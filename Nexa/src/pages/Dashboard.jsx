import { useState } from 'react'
import NewsCarousel from '../components/NewsCarousel'
import { useCurrency } from '../hooks/useCurrency'
import { usePortfolio } from '../hooks/usePortfolio'
import { useGmail } from '../hooks/useGmail'
import { useGoogleCalendar } from '../hooks/useGoogleCalendar'
import { formatLongDate, getGreeting, useNow } from '../hooks/useNow'
import { CalendarConnect } from './CalendarPage'
import { GmailConnect } from './InboxPulse'

function inboxBrief(gmail) {
  const base = { title: 'Inbox', icon: 'bi-envelope-paper', tone: 'pink', page: 'inbox' }
  if (gmail.status === 'loading') return { ...base, text: 'Reading your inbox…', time: 'now' }
  if (!gmail.data)
    return { ...base, text: 'Connect Gmail and Nexa will flag the emails that need you.', time: '' }
  const { important, reply } = gmail.data
  const top = reply[0] || important[0]
  let text = important.length
    ? `${important.length} important email${important.length > 1 ? 's' : ''}` +
      (reply.length ? `, ${reply.length} waiting for your reply` : '') +
      '.'
    : 'Nothing urgent in your inbox. Enjoy the quiet.'
  if (top) text += ` Top: “${top.subject}” from ${top.from}.`
  return { ...base, text, time: 'last 3 days' }
}

const briefing = [
  {
    title: 'Welcome to Nexa',
    icon: 'bi-stars',
    tone: 'blue',
    text: 'Connect your accounts to see your updates.',
    time: ''
  }
]

function Sparkline({ data }) {
  const values = data.map((d) => d.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * 100
    const y = max === min ? 25 : 46 - ((v - min) / (max - min)) * 42
    return `${x.toFixed(1)} ${y.toFixed(1)}`
  })
  const line = `M${pts.join(' L')}`

  return (
    <svg className='sparkline' viewBox='0 0 100 50' preserveAspectRatio='none'>
      <defs>
        <linearGradient id='sparkFill' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0%' stopColor='#22c55e' stopOpacity='0.35' />
          <stop offset='100%' stopColor='#22c55e' stopOpacity='0' />
        </linearGradient>
      </defs>
      <path d={`${line} L100 50 L0 50 Z`} fill='url(#sparkFill)' />
      <path
        d={line}
        fill='none'
        stroke='#22c55e'
        strokeWidth='2'
        vectorEffect='non-scaling-stroke'
      />
    </svg>
  )
}

function ProgressRing({ value }) {
  const radius = 26
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - value / 100)
  return (
    <div className='ring'>
      <svg viewBox='0 0 64 64'>
        <circle cx='32' cy='32' r={radius} className='ring_track' />
        <circle
          cx='32'
          cy='32'
          r={radius}
          className='ring_value'
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span>{value}%</span>
    </div>
  )
}

export default function Dashboard({ user, skills, onNavigate }) {
  const now = useNow()
  const { format: formatMoney } = useCurrency()
  const portfolio = usePortfolio()
  const cal = useGoogleCalendar({ maxResults: 3 })
  const gmail = useGmail()
  const [briefingPage, setBriefingPage] = useState(0)
  const briefs = [inboxBrief(gmail), ...briefing]
  const topMails = gmail.data?.important.slice(0, 3) || []

  const tasksTotal = 0
  const tasksDone = 0
  const homeSkills = skills.filter((s) => s.showOnHome).slice(0, 4)

  return (
    <>
      {/* Hero */}
      <section className='hero'>
        <div className='hero_bg'></div>
        <div className='hero_photo'></div>
        <div className='hero_text'>
          <h1>
            {getGreeting(now)}, {user}. <span className='wave'>👋</span>
          </h1>
          <p className='hero_date'>{formatLongDate(now)}</p>
          <p className='hero_sub'>Here's what matters today.</p>
        </div>
        <blockquote className='hero_quote'>
          “Discipline today,
          <br />
          freedom tomorrow.”
          <cite>– Nexa</cite>
        </blockquote>
      </section>

      {/* Cards */}
      <section className='cards'>
        <article className='card'>
          <header className='card_head'>
            <i className='bi bi-graph-up-arrow green'></i>
            <h3>Investments</h3>
          </header>
          <div className='card_body invest'>
            <div>
              <p className='big'>{formatMoney(portfolio.total)}</p>
              {portfolio.result ? (
                <p className={portfolio.result.gain >= 0 ? 'up' : 'up down'}>
                  <i
                    className={`bi ${portfolio.result.gain >= 0 ? 'bi-caret-up-fill' : 'bi-caret-down-fill'}`}
                  ></i>{' '}
                  {portfolio.result.gain >= 0 ? '+' : '−'}
                  {Math.abs(portfolio.result.pct).toFixed(1)}% total result
                </p>
              ) : (
                <p className='up flat'>No cost info yet</p>
              )}
            </div>
            <Sparkline data={portfolio.evolution} />
          </div>
          <button className='card_link' onClick={() => onNavigate('investments')}>
            View portfolio <i className='bi bi-arrow-right'></i>
          </button>
        </article>

        <article className='card'>
          <header className='card_head'>
            <i className='bi bi-check-circle-fill purple'></i>
            <h3>Today</h3>
          </header>
          <div className='card_body today'>
            <div>
              <p className='big'>
                {tasksTotal} <small>tasks</small>
              </p>
              <p className='muted'>
                <i className='bi bi-check-circle green'></i> {tasksDone} completed
              </p>
            </div>
            <ProgressRing value={tasksTotal ? Math.round((tasksDone / tasksTotal) * 100) : 0} />
          </div>
          <button className='card_link' onClick={() => onNavigate('tasks')}>
            View tasks <i className='bi bi-arrow-right'></i>
          </button>
        </article>

        <article className='card'>
          <header className='card_head'>
            <i className='bi bi-cpu blue'></i>
            <h3>Development</h3>
          </header>
          <div className='card_body skills'>
            {homeSkills.length === 0 && <p className='muted small'>No skills on the dashboard.</p>}
            {homeSkills.map((skill) => (
              <div className='skill' key={skill.id}>
                <span>{skill.name}</span>
                <div className='bar'>
                  <div style={{ width: `${skill.value}%` }}></div>
                </div>
                <span className='pct'>{skill.value}%</span>
              </div>
            ))}
          </div>
          <button className='card_link' onClick={() => onNavigate('development')}>
            View progress <i className='bi bi-arrow-right'></i>
          </button>
        </article>

        <article className='card'>
          <header className='card_head'>
            <i className='bi bi-calendar3 blue'></i>
            <h3>Next</h3>
          </header>
          <div className='card_body'>
            {!cal.connected && <CalendarConnect {...cal} compact />}
            {cal.status === 'loading' && <p className='muted small'>Loading…</p>}
            {cal.status === 'ready' && cal.events.length === 0 && (
              <p className='muted small'>Nothing scheduled.</p>
            )}
            <ul className='events'>
              {cal.events.map((ev) => (
                <li key={ev.id}>
                  <span className='ev_dot' style={{ background: ev.color }}></span>
                  <div>
                    <p>{ev.name}</p>
                    <p className='muted'>{ev.time}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <button className='card_link' onClick={() => onNavigate('calendar')}>
            View calendar <i className='bi bi-arrow-right'></i>
          </button>
        </article>
      </section>

      {/* Important emails */}
      <section className='panel inbox_home'>
        <header className='inbox_home_head'>
          <i className='bi bi-envelope-exclamation pink'></i>
          <h3>Important emails</h3>
          {gmail.data && (
            <span className='muted small'>
              {gmail.data.important.length} flagged · {gmail.data.unread} unread
            </span>
          )}
        </header>
        {gmail.status === 'loading' && <p className='muted small'>Reading your inbox…</p>}
        {!gmail.data && gmail.status !== 'loading' && <GmailConnect gmail={gmail} compact />}
        {gmail.data && topMails.length === 0 && (
          <p className='muted small'>Nothing important in the last 3 days.</p>
        )}
        <ul className='mail_list'>
          {topMails.map((m) => (
            <li key={m.id} className='mail'>
              <div className='mail_row'>
                <span className={`prio ${m.priority}`} title={`${m.priority} priority`}></span>
                <span className='mail_avatar'>{m.from[0]?.toUpperCase()}</span>
                <div className='mail_main'>
                  <div className='mail_top'>
                    <strong>{m.from}</strong>
                    {m.needsReply && <span className='chip orange'>Reply</span>}
                    <span className='muted small mail_time'>{m.time}</span>
                  </div>
                  <p className='mail_subject'>{m.subject}</p>
                </div>
                <a className='btn_ghost' href={m.link} target='_blank' rel='noreferrer'>
                  <i className='bi bi-box-arrow-up-right'></i> Open
                </a>
              </div>
            </li>
          ))}
        </ul>
        <button className='card_link' onClick={() => onNavigate('inbox')}>
          View Inbox Pulse <i className='bi bi-arrow-right'></i>
        </button>
      </section>

      {/* Market news carousel */}
      <NewsCarousel />

      {/* Briefing */}
      <section className='briefing'>
        <header className='briefing_head'>
          <i className='bi bi-stars sparkle'></i>
          <div>
            <h2>Nexa Briefing</h2>
            <p className='muted'>Here's your daily summary, {user}.</p>
          </div>
          <div className='briefing_nav'>
            <button
              onClick={() => setBriefingPage((p) => Math.max(0, p - 1))}
              aria-label='Previous'
            >
              <i className='bi bi-chevron-left'></i>
            </button>
            <button
              onClick={() => setBriefingPage((p) => Math.min(briefs.length - 1, p + 1))}
              aria-label='Next'
            >
              <i className='bi bi-chevron-right'></i>
            </button>
          </div>
        </header>

        <div className='briefing_list'>
          {briefs.map((item, i) => (
            <article
              className={`brief ${i === briefingPage ? 'focused' : ''}`}
              key={item.title}
              onClick={item.page ? () => onNavigate(item.page) : undefined}
              style={item.page ? { cursor: 'pointer' } : undefined}
            >
              <header>
                <span className={`brief_icon ${item.tone}`}>
                  <i className={`bi ${item.icon}`}></i>
                </span>
                <h4>{item.title}</h4>
              </header>
              <p>{item.text}</p>
              <small>{item.time}</small>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
