import { useEffect, useState } from 'react'
import logo from './assets/logo.png'
import ia from './assets/Ia.png'
import { useSkills } from './hooks/useSkills'
import CalendarPage from './pages/CalendarPage'
import ComingSoon from './pages/ComingSoon'
import Dashboard from './pages/Dashboard'
import Development from './pages/Development'
import InboxPulse from './pages/InboxPulse'
import Investments from './pages/Investments'
import JobRadar from './pages/JobRadar'
import './App.css'

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: 'bi-house-door' },
  { id: 'investments', label: 'Investments', icon: 'bi-bar-chart-line' },
  { id: 'development', label: 'Development', icon: 'bi-robot' },
  { id: 'growth', label: 'Growth', icon: 'bi-bullseye' },
  { id: 'calendar', label: 'Calendar', icon: 'bi-calendar-week' },
  { id: 'tasks', label: 'Tasks', icon: 'bi-check-circle' },
  { id: 'inbox', label: 'Inbox Pulse', icon: 'bi-envelope-paper' },
  { id: 'jobs', label: 'Job Radar', icon: 'bi-briefcase' }
]

// Nome exibido na saudação — vem do .env.local (VITE_USER_NAME)
const USER = import.meta.env.VITE_USER_NAME || 'User'

function App() {
  const [selectedItem, setSelectedItem] = useState('dashboard')
  const [message, setMessage] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const skillsApi = useSkills()

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  function navigate(id) {
    setSelectedItem(id)
    setMenuOpen(false)
    window.scrollTo({ top: 0 })
  }

  function handleSend(e) {
    e.preventDefault()
    if (!message.trim()) return
    setMessage('')
  }

  function renderPage() {
    switch (selectedItem) {
      case 'dashboard':
        return <Dashboard user={USER} skills={skillsApi.skills} onNavigate={navigate} />
      case 'investments':
        return <Investments />
      case 'development':
        return <Development {...skillsApi} />
      case 'calendar':
        return <CalendarPage />
      case 'inbox':
        return <InboxPulse />
      case 'jobs':
        return <JobRadar skills={skillsApi.skills} />
      default: {
        const item = menuItems.find((m) => m.id === selectedItem)
        return <ComingSoon title={item.label} icon={item.icon} />
      }
    }
  }

  return (
    <section className='Home_Page'>
      {/* ---------- Sidebar ---------- */}
      <div
        className={`nav_overlay ${menuOpen ? 'show' : ''}`}
        onClick={() => setMenuOpen(false)}
      ></div>

      <aside className={`Nav ${menuOpen ? 'open' : ''}`}>
        <div className='logo'>
          <img src={logo} alt='Logo Nexa' />
          Nexa
          <button
            className='menu_close'
            onClick={() => setMenuOpen(false)}
            aria-label='Close menu'
          >
            <i className='bi bi-x-lg'></i>
          </button>
        </div>

        <nav className='nav_bar_left'>
          <ul className='nav_selections'>
            {menuItems.map((item) => (
              <li
                key={item.id}
                className={selectedItem === item.id ? 'active' : ''}
                onClick={() => navigate(item.id)}
              >
                <i className={`bi ${item.icon}`}></i>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          <button className='ia_input'>
            <img className='logo_ia' src={ia} alt='' />
            <div className='ask_nexa'>
              <h2>Ask Nexa</h2>
              <p>Your personal AI assistant</p>
            </div>
            <i className='bi bi-chevron-right'></i>
          </button>
        </nav>

        <button className='settings'>
          <i className='bi bi-gear'></i>
          <span>Settings</span>
        </button>
        {/* Sair (só existe no Cloudflare; no `npm run dev` não há login) */}
        {import.meta.env.PROD && (
          <form method='post' action='/logout'>
            <button className='settings' type='submit'>
              <i className='bi bi-box-arrow-right'></i>
              <span>Sign out</span>
            </button>
          </form>
        )}
      </aside>

      {/* ---------- Main ---------- */}
      <div className='Home'>
        <header className='nav_bar_top'>
          <button
            className='menu_toggle'
            onClick={() => setMenuOpen(true)}
            aria-label='Open menu'
            aria-expanded={menuOpen}
          >
            <i className='bi bi-list'></i>
          </button>
          <div className='mobile_logo'>
            <img src={logo} alt='' />
            Nexa
          </div>
          <ul>
            {menuItems.map((item) => (
              <li
                key={item.id}
                className={selectedItem === item.id ? 'active' : ''}
                onClick={() => navigate(item.id)}
              >
                <i className={`bi ${item.icon}`}></i>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          <div className='top_actions'>
            <label className='search'>
              <i className='bi bi-search'></i>
              <input type='text' placeholder='Search anything...' />
              <kbd>⌘ K</kbd>
            </label>
            <button className='bell'>
              <i className='bi bi-bell'></i>
              <span className='dot'></span>
            </button>
            <div className='avatar'>{USER[0]}</div>
          </div>
        </header>

        <main className='main_section'>
          {renderPage()}

          <form className='ask_bar' onSubmit={handleSend}>
            <i className='bi bi-stars'></i>
            <input
              type='text'
              placeholder='Ask Nexa anything...'
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <button type='submit' aria-label='Send'>
              <i className='bi bi-send-fill'></i>
            </button>
          </form>
        </main>
      </div>
    </section>
  )
}

export default App
