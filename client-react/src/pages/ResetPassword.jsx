import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { resetPassword } from '../services/authService'

export default function ResetPassword() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setError('')

    if (!token) {
      setError(t('auth.resetInvalidToken'))
      return
    }

    if (password !== confirmation) {
      setError(t('auth.passwordsDoNotMatch'))
      return
    }

    if (password.length < 6) {
      setError(t('auth.passwordTooShort'))
      return
    }

    setLoading(true)

    try {
      await resetPassword({
        token,
        newPassword: password,
        confirmPassword: confirmation,
      })
      setMessage(t('auth.resetSuccess'))
      setPassword('')
      setConfirmation('')
    } catch {
      setError(t('auth.resetFailed'))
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
          <h2>{t('auth.resetTitle')}</h2>
          <p>{t('auth.resetDescription')}</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="new-password">{t('auth.newPassword')}</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            placeholder={t('auth.newPasswordPlaceholder')}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={6}
            required
          />

          <label htmlFor="confirm-password">{t('auth.confirmPassword')}</label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            placeholder={t('auth.confirmPasswordPlaceholder')}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            minLength={6}
            required
          />

          {!token && (
            <p className="error-message" role="alert">
              {t('auth.resetInvalidToken')}
            </p>
          )}
          {token && error && (
            <p className="error-message" role="alert">{error}</p>
          )}
          {message && <p className="success-message" role="status">{message}</p>}

          <button type="submit" disabled={loading || !token || Boolean(message)}>
            {loading ? t('auth.pleaseWait') : t('auth.resetPasswordButton')}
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
