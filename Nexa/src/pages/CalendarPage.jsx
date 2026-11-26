import { useState } from 'react'
import GoogleSetupModal from '../components/GoogleSetupModal'
import { useGoogleCalendar } from '../hooks/useGoogleCalendar'

function dayLabel(date) {
  const today = new Date()
  const tomorrow = new Date()
  tomorrow.setDate(today.getDate() + 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow'
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}

export function CalendarConnect({
  status,
  error,
  connect,
  configured,
  clientId,
  clientIdFromEnv,
  setClientId,
  compact = false
}) {
  const [setupOpen, setSetupOpen] = useState(false)

  function handleClick() {
    if (configured) connect()
    else setSetupOpen(true)
  }

  function handleSave(id) {
    setClientId(id)
    setSetupOpen(false)
    connect(id)
  }

  return (
    <div className='connect'>
      <p className={`muted ${compact ? 'small' : ''}`}>
        {configured
          ? 'Sign in with Google to see your events.'
          : 'Link your Google Calendar to see your next events here.'}
      </p>
      {status === 'error' && <p className='error_text'>{error}</p>}
      <button className='btn_google' onClick={handleClick}>
        <i className='bi bi-google'></i> Connect Google Calendar
      </button>
      {configured && !clientIdFromEnv && (
        <button className='link_btn' onClick={() => setSetupOpen(true)}>
          Change Client ID
        </button>
      )}
      {setupOpen && (
        <GoogleSetupModal
          initialId={clientId}
          onSave={handleSave}
          onClose={() => setSetupOpen(false)}
        />
      )}
    </div>
  )
}

export default function CalendarPage() {
  const cal = useGoogleCalendar({ maxResults: 25 })

  const groups = cal.events.reduce((acc, ev) => {
    const key = ev.start.toDateString()
    ;(acc[key] ||= { label: dayLabel(ev.start), items: [] }).items.push(ev)
    return acc
  }, {})

  return (
    <>
      <header className='page_head'>
        <div>
          <h1>Calendar</h1>
          <p className='muted'>Your upcoming events from Google Calendar.</p>
        </div>
        {cal.connected && (
          <button className='btn_ghost' onClick={cal.disconnect}>
            <i className='bi bi-box-arrow-right'></i> Disconnect
          </button>
        )}
      </header>

      <section className='panel'>
        {!cal.connected && <CalendarConnect {...cal} />}
        {cal.status === 'loading' && <p className='muted'>Loading events…</p>}
        {cal.status === 'ready' && cal.events.length === 0 && (
          <p className='muted'>No upcoming events.</p>
        )}

        {Object.entries(groups).map(([key, g]) => (
          <div className='day_group' key={key}>
            <h3>{g.label}</h3>
            <ul className='events'>
              {g.items.map((ev) => (
                <li key={ev.id}>
                  <span className='ev_dot' style={{ background: ev.color }}></span>
                  <div>
                    <a href={ev.link} target='_blank' rel='noreferrer'>
                      {ev.name}
                    </a>
                    <p className='muted'>{ev.time}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </>
  )
}
