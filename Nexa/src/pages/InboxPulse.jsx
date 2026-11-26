import { useState } from 'react'
import GoogleSetupModal from '../components/GoogleSetupModal'
import { useGmail } from '../hooks/useGmail'

// Inbox Pulse — panorama do e-mail. Conectado ao Gmail (somente leitura);
// sem login, mostra dados de exemplo.

const sample = {
  total: 0,
  unread: 0,
  noise: 0,
  summary: 'Connect Gmail to see your inbox summary.',
  byTag: {},
  important: [],
  fyi: []
}

const TAG_TONE = { Work: 'blue', Jobs: 'orange', Finance: 'green', Security: 'pink', Personal: 'purple' }

export function GmailConnect({ gmail, compact = false }) {
  const [setupOpen, setSetupOpen] = useState(false)
  const label = gmail.status === 'needs-permission' ? 'Allow Gmail access' : 'Connect Gmail'

  return (
    <div className='connect'>
      {!compact && (
        <p className='muted'>
          {gmail.status === 'needs-permission'
            ? 'You are signed in to Google, but Nexa still needs permission to read your inbox.'
            : 'Sign in with Google and Nexa will read your inbox (read-only) and surface what matters.'}
        </p>
      )}
      {gmail.status === 'error' && <p className='error_text'>{gmail.error}</p>}
      <button
        className='btn_google'
        onClick={() => (gmail.configured ? gmail.connect() : setSetupOpen(true))}
      >
        <i className='bi bi-google'></i> {label}
      </button>
      {setupOpen && (
        <GoogleSetupModal
          initialId={gmail.clientId}
          onSave={(id) => {
            gmail.setClientId(id)
            setSetupOpen(false)
            gmail.connect(id)
          }}
          onClose={() => setSetupOpen(false)}
        />
      )}
    </div>
  )
}

export default function InboxPulse() {
  const gmail = useGmail()
  const live = gmail.status === 'ready' && gmail.data
  const view = live ? gmail.data : sample
  const [showAll, setShowAll] = useState(false)

  const important = showAll ? view.important : view.important.slice(0, 8)
  const stats = [
    { label: 'Unread in inbox', value: view.unread, icon: 'bi-envelope', tone: 'blue' },
    {
      label: 'Need a reply',
      value: view.important.filter((m) => m.needsReply).length,
      icon: 'bi-reply',
      tone: 'orange'
    },
    { label: 'Important', value: view.important.length, icon: 'bi-star', tone: 'purple' },
    { label: 'Skippable', value: view.noise, icon: 'bi-newspaper', tone: 'green' }
  ]

  return (
    <>
      <header className='page_head'>
        <div>
          <h1>Inbox Pulse</h1>
          <p className='muted'>Your email at a glance — only what matters, already sorted.</p>
        </div>
        <div className='page_actions'>
          {live ? (
            <>
              <span className='badge'>
                <i className='bi bi-check-circle green'></i> Gmail · last 3 days
              </span>
              <button className='btn_ghost' onClick={gmail.refresh}>
                <i className='bi bi-arrow-clockwise'></i> Refresh
              </button>
            </>
          ) : (
            <span className='badge'>
              {gmail.status === 'loading' ? 'Reading your inbox…' : 'Preview · sample data'}
            </span>
          )}
        </div>
      </header>

      {!live && gmail.status !== 'loading' && (
        <section className='panel'>
          <GmailConnect gmail={gmail} />
        </section>
      )}

      <section className='stats'>
        {stats.map((s) => (
          <div className='stat' key={s.label}>
            <p className='muted'>
              <i className={`bi ${s.icon} ${s.tone}`}></i> {s.label}
            </p>
            <p className='big'>{s.value}</p>
          </div>
        ))}
      </section>

      <section className='chart_grid'>
        <article className='panel chart_wide pulse_summary'>
          <header className='panel_head'>
            <i className='bi bi-stars sparkle'></i>
            <div>
              <h3>Today's panorama</h3>
              <p className='muted small'>
                Last 3 days · {view.total} email{view.total === 1 ? '' : 's'} in your inbox
              </p>
            </div>
          </header>
          <p className='summary_text'>{view.summary}</p>
          <div className='chips'>
            {Object.entries(view.byTag).map(([name, count]) => (
              <span className={`chip ${TAG_TONE[name] || 'muted'}`} key={name}>
                {name} <strong>{count}</strong>
              </span>
            ))}
          </div>
        </article>

        <article className='panel chart_wide'>
          <h3>Worth your attention</h3>
          <p className='muted'>Sorted by importance · open it in Gmail to reply</p>
          {view.important.length === 0 && (
            <p className='muted small'>Nothing important in the last 3 days. Enjoy the quiet.</p>
          )}
          <ul className='mail_list'>
            {important.map((m) => (
              <li key={m.id} className='mail'>
                <div className='mail_row'>
                  <span className={`prio ${m.priority}`} title={`${m.priority} priority`}></span>
                  <span className='mail_avatar'>{m.from[0]?.toUpperCase()}</span>
                  <div className='mail_main'>
                    <div className='mail_top'>
                      <strong>{m.from}</strong>
                      {m.tag && <span className={`chip ${TAG_TONE[m.tag] || 'muted'}`}>{m.tag}</span>}
                      {m.needsReply && <span className='chip orange'>Reply</span>}
                      <span className='muted small mail_time'>{m.time}</span>
                    </div>
                    <p className='mail_subject'>{m.subject}</p>
                    <p className='muted small'>{m.snippet}</p>
                    {m.reasons?.length > 0 && (
                      <p className='muted small why'>
                        <i className='bi bi-info-circle'></i> Why: {m.reasons.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
                <div className='mail_actions'>
                  {m.link ? (
                    <a className='btn_ghost' href={m.link} target='_blank' rel='noreferrer'>
                      <i className='bi bi-box-arrow-up-right'></i>{' '}
                      {m.needsReply ? 'Reply in Gmail' : 'Open in Gmail'}
                    </a>
                  ) : (
                    <button className='btn_ghost' disabled title='Available after connecting Gmail'>
                      <i className='bi bi-box-arrow-up-right'></i> Open
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {view.important.length > 8 && (
            <button className='link_btn' onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show less' : `Show all ${view.important.length}`}
            </button>
          )}
        </article>

        <article className='panel chart_wide'>
          <h3>Worth knowing</h3>
          <p className='muted'>Bills, jobs and security alerts · no reply needed</p>
          {view.fyi.length === 0 && <p className='muted small'>Nothing here.</p>}
          <ul className='highlights'>
            {view.fyi.slice(0, 6).map((h) => (
              <li key={h.id}>
                <i className={`bi ${h.icon}`}></i>
                {h.link ? (
                  <a href={h.link} target='_blank' rel='noreferrer'>
                    {h.subject}
                  </a>
                ) : (
                  <span>{h.subject}</span>
                )}
                <span className='chip muted'>{h.tag}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>
    </>
  )
}
