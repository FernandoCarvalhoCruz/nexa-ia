import { useEffect, useMemo, useRef, useState } from 'react'
import { useGmail } from '../hooks/useGmail'
import { useGoogleCalendar } from '../hooks/useGoogleCalendar'
import { useNow } from '../hooks/useNow'
import { safeUrl } from '../lib/safeUrl'

// Sino de notificações com dados reais:
// • e-mails esperando sua resposta e e-mails importantes não lidos (Gmail)
// • eventos da agenda nas próximas 24 horas
// A bolinha vermelha só aparece quando há algo que você ainda não viu.

const SEEN_KEY = 'nexa.notifications.seen'
const DAY = 24 * 3600 * 1000

function readSeen() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY)) || [])
  } catch {
    return new Set()
  }
}

function writeSeen(ids) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-200)))
  } catch {
    /* ignora */
  }
}

export default function Notifications({ onNavigate }) {
  const gmail = useGmail()
  const cal = useGoogleCalendar({ maxResults: 10 })
  const now = useNow(60000)
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(readSeen)
  const box = useRef(null)

  const items = useMemo(() => {
    const out = []
    const data = gmail.data
    if (data) {
      for (const m of data.reply.slice(0, 5)) {
        out.push({
          id: `mail-${m.id}`,
          icon: 'bi-reply',
          tone: 'orange',
          title: `Reply to ${m.from}`,
          text: m.subject,
          time: m.time,
          link: m.link
        })
      }
      for (const m of data.important.filter((x) => x.unread && !x.needsReply).slice(0, 3)) {
        out.push({
          id: `mail-${m.id}`,
          icon: 'bi-envelope-exclamation',
          tone: 'pink',
          title: `Important: ${m.from}`,
          text: m.subject,
          time: m.time,
          link: m.link
        })
      }
    }
    const t = now.getTime()
    for (const ev of cal.events.filter((e) => e.start - t < DAY && e.start - t > -3600 * 1000)) {
      out.push({
        id: `event-${ev.id}-${ev.start.getTime()}`,
        icon: 'bi-calendar-event',
        tone: 'blue',
        title: ev.name,
        text: ev.allDay ? 'Today · all day' : `Starts at ${ev.time}`,
        time: '',
        link: ev.link
      })
    }
    return out
  }, [gmail.data, cal.events, now])

  const unseen = items.filter((i) => !seen.has(i.id)).length
  const needsConnect = !gmail.connected || gmail.status === 'needs-permission'

  // Ao abrir, marca tudo como visto
  function toggle() {
    if (!open && items.length) {
      const next = new Set(seen)
      items.forEach((i) => next.add(i.id))
      writeSeen(next)
      setSeen(next)
    }
    setOpen((o) => !o)
  }

  // Fecha com clique fora ou Esc
  useEffect(() => {
    if (!open) return
    const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className='notif' ref={box}>
      <button
        className='bell'
        onClick={toggle}
        aria-label={unseen ? `Notifications (${unseen} new)` : 'Notifications'}
        aria-expanded={open}
      >
        <i className='bi bi-bell'></i>
        {unseen > 0 && <span className='dot'></span>}
      </button>

      {open && (
        <div className='notif_panel' role='dialog' aria-label='Notifications'>
          <header>
            <strong>Notifications</strong>
            {items.length > 0 && <span className='muted small'>{items.length}</span>}
          </header>

          {needsConnect && (
            <button
              className='notif_item'
              onClick={() => {
                setOpen(false)
                onNavigate('inbox')
              }}
            >
              <i className='bi bi-google blue'></i>
              <span>
                <strong>Connect Google</strong>
                <small className='muted'>To get email and calendar alerts here.</small>
              </span>
            </button>
          )}

          {!needsConnect && gmail.status === 'loading' && <p className='muted small notif_empty'>Loading…</p>}

          {!needsConnect && gmail.status !== 'loading' && items.length === 0 && (
            <p className='muted small notif_empty'>
              <i className='bi bi-check2-circle green'></i> You're all caught up.
            </p>
          )}

          <ul>
            {items.map((i) => {
              const href = safeUrl(i.link)
              return (
                <li key={i.id}>
                  <a className='notif_item' href={href || undefined} target='_blank' rel='noreferrer'>
                    <i className={`bi ${i.icon} ${i.tone}`}></i>
                    <span>
                      <strong>{i.title}</strong>
                      <small className='muted'>
                        {i.text}
                        {i.time ? ` · ${i.time}` : ''}
                      </small>
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>

          <button
            className='notif_footer'
            onClick={() => {
              setOpen(false)
              onNavigate('inbox')
            }}
          >
            Open Inbox Pulse <i className='bi bi-arrow-right'></i>
          </button>
        </div>
      )}
    </div>
  )
}
