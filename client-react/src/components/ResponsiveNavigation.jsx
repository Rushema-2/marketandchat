import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import NotificationBell from './NotificationBell'
import './ResponsiveNavigation.css'

const primaryLinks = [
  { key: 'marketplace', href: '/marketplace' },
  { key: 'services', href: '/services' },
  { key: 'tv', href: '/tv' },
  { key: 'messages', href: '/messages' },
]

const menuLinks = [
  { key: 'favorites', href: '/favorites' },
  { key: 'orders', href: '/my-orders' },
  { key: 'referrals', href: '/referrals' },
  { key: 'products', href: '/my-products' },
  { key: 'profile', href: '/profile' },
  { key: 'dashboard', href: '/seller-dashboard' },
]

const languages = [
  { code: 'en', label: '🇬🇧 English' },
  { code: 'rw', label: '🇷🇼 Kinyarwanda' },
  { code: 'fr', label: '🇫🇷 Français' },
]

export default function ResponsiveNavigation({ activePath = '' }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { logout: clearSession } = useAuth()

  const currentLanguage = languages.some(
    (language) => language.code === i18n.resolvedLanguage,
  )
    ? i18n.resolvedLanguage
    : 'en'

  function handleLanguageChange(event) {
    i18n.changeLanguage(event.target.value)
  }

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

      <nav className="nr-primary-links" aria-label={t('nav.mainNavigation')}>
        {primaryLinks.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className={activePath === link.href ? 'active' : ''}
            aria-current={activePath === link.href ? 'page' : undefined}
          >
            {t(`nav.${link.key}`)}
          </a>
        ))}
      </nav>

      <div className="nr-overflow">
        <button
          type="button"
          className="nr-overflow-trigger"
          aria-label={t('nav.moreOptions')}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">⋮</span>
        </button>

        {menuOpen && (
          <div className="nr-overflow-menu">
            <div className="nr-language-control">
              <label htmlFor="nr-language-select">{t('language')}</label>
              <select
                id="nr-language-select"
                value={currentLanguage}
                onChange={handleLanguageChange}
              >
                {languages.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="nr-menu-notifications">
              <NotificationBell />
              <span>{t('nav.notifications')}</span>
            </div>

            {menuLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={activePath === link.href ? 'active' : ''}
                onClick={() => setMenuOpen(false)}
              >
                {t(`nav.${link.key}`)}
              </a>
            ))}

            <button type="button" className="nr-menu-logout" onClick={logout}>
              {t('nav.signOut')}
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
