import { useEffect, useRef, useState } from 'react'
import { NEWS_TOPICS, timeAgo, useMarketNews } from '../hooks/useMarketNews'
import { safeUrl } from '../lib/safeUrl'

const AUTO_MS = 6000

export default function NewsCarousel() {
  const { news, status } = useMarketNews()
  const [filter, setFilter] = useState('all')
  const [paused, setPaused] = useState(false)
  const trackRef = useRef(null)

  const items = filter === 'all' ? news : news.filter((n) => n.topic.id === filter)

  function scrollByCard(dir) {
    const track = trackRef.current
    if (!track) return
    const card = track.querySelector('.news_card')
    const step = card ? card.offsetWidth + 16 : track.clientWidth
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4
    if (dir > 0 && atEnd) {
      track.scrollTo({ left: 0, behavior: 'smooth' })
    } else {
      track.scrollBy({ left: dir * step, behavior: 'smooth' })
    }
  }

  useEffect(() => {
    if (paused || items.length === 0) return
    const id = setInterval(() => scrollByCard(1), AUTO_MS)
    return () => clearInterval(id)
  }, [paused, items.length])

  useEffect(() => {
    trackRef.current?.scrollTo({ left: 0 })
  }, [filter])

  return (
    <section
      className='news'
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <header className='news_head'>
        <i className='bi bi-globe-americas news_icon'></i>
        <div>
          <h2>Market News</h2>
          <p className='muted'>Global economy, Bitcoin and Brasil — live.</p>
        </div>

        <div className='news_filters'>
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
            All
          </button>
          {NEWS_TOPICS.map((t) => (
            <button
              key={t.id}
              className={filter === t.id ? 'active' : ''}
              onClick={() => setFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className='briefing_nav'>
          <button onClick={() => scrollByCard(-1)} aria-label='Previous'>
            <i className='bi bi-chevron-left'></i>
          </button>
          <button onClick={() => scrollByCard(1)} aria-label='Next'>
            <i className='bi bi-chevron-right'></i>
          </button>
        </div>
      </header>

      {status === 'loading' && <p className='muted news_state'>Loading latest news…</p>}
      {status === 'error' && (
        <p className='muted news_state'>
          Couldn't load news right now. Check your internet connection and reload.
        </p>
      )}

      {items.length > 0 && (
        <div className='news_track' ref={trackRef}>
          {items.map((n) => (
            <a
              className='news_card'
              key={`${n.topic.id}-${n.id}`}
              href={safeUrl(n.link) || undefined}
              target='_blank'
              rel='noreferrer'
            >
              <span className={`news_tag ${n.topic.tone}`}>{n.topic.label}</span>
              <h4>{n.title}</h4>
              <footer>
                <span>{n.source}</span>
                <span>{timeAgo(n.date)}</span>
              </footer>
            </a>
          ))}
        </div>
      )}
    </section>
  )
}
