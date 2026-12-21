import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { requestPasswordReset } from '../services/authService'

export default function ForgotPassword() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setError('')
    setLoading(true)

    try {
      await requestPasswordReset(email.trim())
      setMessage(t('auth.resetRequestSuccess'))
    } catch {
      setError(t('auth.resetRequestFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <header className="brand">
        <img className="brand-logo-image" src="/nr-nexus-logo.png" alt="NR Nexus logo" />
        <div>
          <h1>NR Nexus</h1>
          <p>Chat. Share. Trade together.</p>
        </div>
      </header>

      <section className="login-card">
        <div className="card-heading">
          <h2>{t('auth.forgotTitle')}</h2>
          <p>{t('auth.forgotDescription')}</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="recovery-email">{t('auth.email')}</label>
          <input
            id="recovery-email"
            type="email"
            autoComplete="email"
            placeholder={t('auth.emailPlaceholder')}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-message" role="status">{message}</p>}

          <button type="submit" disabled={loading}>
            {loading ? t('auth.pleaseWait') : t('auth.sendResetLink')}
          </button>
        </form>

        <div className="form-links">
          <Link to="/login">{t('auth.backToLogin')}</Link>
        </div>
      </section>

      <footer className="login-footer">
        © {new Date().getFullYear()} NR Nexus
      </footer>
    </main>
  )
}
