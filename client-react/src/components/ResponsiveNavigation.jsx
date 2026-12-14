import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import NotificationBell from './NotificationBell'
import './ResponsiveNavigation.css'

const primaryLinks = [
  { label: 'Marketplace', href: '/marketplace' },
  { label: 'Services', href: '/services' },
  { label: 'NEXUS TV', href: '/tv' },
  { label: 'Messages', href: '/messages' },
]

const menuLinks = [
  { label: 'Favorites', href: '/favorites' },
  { label: 'My orders', href: '/my-orders' },
  { label: 'Referrals & Rewards', href: '/referrals' },
  { label: 'My products', href: '/my-products' },
  { label: 'My Profile', href: '/profile' },
  { label: 'Seller Dashboard', href: '/seller-dashboard' },
]

export default function ResponsiveNavigation({ activePath = '' }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()
  const { logout: clearSession } = useAuth()

  function logout() {
    clearSession()
    setMenuOpen(false)
    navigate('/', { replace: true })
  }

  return (
    <header className="nr-navigation">
      <a className="nr-navigation-brand" href="/marketplace">
        <img src="/nr-nexus-logo.png" alt="NR Nexus logo" />
        <span>
          <strong>NR Nexus</strong>
          <small>Chat. Share. Trade together.</small>
        </span>
      </a>

      <nav className="nr-primary-links" aria-label="Main navigation">
        {primaryLinks.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className={activePath === link.href ? 'active' : ''}
            aria-current={activePath === link.href ? 'page' : undefined}
          >
            {link.label}
          </a>
        ))}
      </nav>

      <div className="nr-overflow">
        <button
          type="button"
          className="nr-overflow-trigger"
          aria-label="More navigation options"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">⋮</span>
        </button>

        {menuOpen && (
          <div className="nr-overflow-menu">
            <div className="nr-menu-notifications">
              <NotificationBell />
              <span>Notifications</span>
            </div>

            {menuLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={activePath === link.href ? 'active' : ''}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </a>
            ))}

            <button type="button" className="nr-menu-logout" onClick={logout}>
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
