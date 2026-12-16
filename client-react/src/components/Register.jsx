import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { registerUser } from '../services/authService'

export default function Register({ onLogin, onClose }) {
  const { t } = useTranslation()
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    referralCode: new URLSearchParams(window.location.search).get('ref') || '',
  })

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (form.password !== form.confirmPassword) {
      setError(t('register.passwordMismatch'))
      return
    }

    if (form.password.length < 6) {
      setError(t('register.passwordLength'))
      return
    }

    setLoading(true)

    try {
      await registerUser({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        referralCode: form.referralCode.trim().toUpperCase(),
      })

      setMessage(t('register.success'))
      setForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
        referralCode: '',
      })
    } catch (err) {
      setError(
        err.response?.data?.message ||
        t('register.failed')
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className={onClose ? "login-page auth-overlay-page" : "login-page"}>
      {onClose && (
        <button
          type="button"
          className="auth-overlay-close"
          onClick={onClose}
          aria-label={t("auth.closeSignUp")}
        >
          ×
        </button>
      )}
      <header className="brand">
        <img src="/nr-nexus-logo.png" alt="NR Nexus logo" style={{ width: 58, height: 58, objectFit: "contain" }} />
        <div>
          <h1>NR Nexus</h1>
          <p>Chat. Share. Trade together.</p>
        </div>
      </header>

      <section className="login-card">
        <div className="card-heading">
          <h2>{t("register.title")}</h2>
          <p>{t("register.description")}</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="firstName">{t("register.firstName")}</label>
          <input id="firstName" name="firstName" autoComplete="given-name"
            value={form.firstName} onChange={handleChange} required />

          <label htmlFor="lastName">{t("register.lastName")}</label>
          <input id="lastName" name="lastName" autoComplete="family-name"
            value={form.lastName} onChange={handleChange} required />

          <label htmlFor="email">{t("register.email")}</label>
          <input id="email" name="email" type="email" autoComplete="email"
            value={form.email} onChange={handleChange} required />

          <label htmlFor="phone">{t("register.phone")}</label>
          <input id="phone" name="phone" type="tel" autoComplete="tel"
            value={form.phone} onChange={handleChange} required />

          <label htmlFor="referralCode">{t("register.referralCode")}</label>
          <input
            id="referralCode"
            name="referralCode"
            autoComplete="off"
            placeholder={t("register.referralPlaceholder")}
            value={form.referralCode}
            onChange={handleChange}
          />

          <label htmlFor="password">{t("register.password")}</label>
          <input id="password" name="password" type="password"
            autoComplete="new-password" value={form.password}
            onChange={handleChange} required minLength={6} />

          <label htmlFor="confirmPassword">{t("register.confirmPassword")}</label>
          <input id="confirmPassword" name="confirmPassword" type="password"
            autoComplete="new-password" value={form.confirmPassword}
            onChange={handleChange} required minLength={6} />

          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-message" role="status">{message}</p>}

          <button type="submit" disabled={loading}>
            {loading ? t('register.creating') : t('register.signUp')}
          </button>
        </form>

        <p className="register-prompt">
          {t('auth.alreadyHaveAccount')}{' '}
          <button className="text-button" type="button" onClick={onLogin}>
            {t("auth.signIn")}
          </button>
        </p>
      </section>

      <footer className="login-footer">
        © {new Date().getFullYear()} NR Nexus
      </footer>
    </main>
  )
}
