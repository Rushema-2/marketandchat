import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import api from '../api'
import './Profile.css'

const emptyProfile = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
}

const defaultEmailPreferences = {
  marketplace: false,
  nexusTV: false,
  services: false,
}

export default function Profile() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { logout: clearSession } = useAuth()
  const [profile, setProfile] = useState(emptyProfile)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [emailPreferences, setEmailPreferences] = useState(defaultEmailPreferences)
  const [emailPreferencesLoading, setEmailPreferencesLoading] = useState(true)
  const [emailPreferencesSaving, setEmailPreferencesSaving] = useState(false)
  const [emailPreferencesError, setEmailPreferencesError] = useState('')
  const [emailPreferencesNotice, setEmailPreferencesNotice] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadProfile() {
      if (!localStorage.getItem('token')) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }

      try {
        const { data } = await api.get('/users/profile')
        if (!cancelled) {
          setProfile({
            firstName: data.user?.firstName || '',
            lastName: data.user?.lastName || '',
            email: data.user?.email || '',
            phone: data.user?.phone || '',
          })
        }
      } catch (err) {
        if (!cancelled) {
          if (err.response?.status === 401 || err.response?.status === 403) {
            clearSession()
            navigate('/login', { replace: true })
            return
          }
          setError(err.response?.data?.message || t('profile.loadFailed'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadProfile()
    return () => {
      cancelled = true
    }
  }, [clearSession, navigate, t])

  useEffect(() => {
    let cancelled = false

    async function loadEmailPreferences() {
      try {
        const { data } = await api.get('/users/email-notifications')
        if (!cancelled) {
          setEmailPreferences({
            marketplace: data.preferences?.marketplace === true,
            nexusTV: data.preferences?.nexusTV === true,
            services: data.preferences?.services === true,
          })
        }
      } catch (err) {
        if (!cancelled) {
          setEmailPreferencesError(
            err.response?.data?.message || t('profile.loadPreferencesFailed')
          )
        }
      } finally {
        if (!cancelled) setEmailPreferencesLoading(false)
      }
    }

    loadEmailPreferences()
    return () => {
      cancelled = true
    }
  }, [t])

  function changeEmailPreference(name, checked) {
    setEmailPreferences((previous) => ({
      ...previous,
      [name]: checked,
    }))
    setEmailPreferencesError('')
    setEmailPreferencesNotice('')
  }

  async function saveEmailPreferences(event) {
    event.preventDefault()
    setEmailPreferencesSaving(true)
    setEmailPreferencesError('')
    setEmailPreferencesNotice('')

    try {
      const { data } = await api.put('/users/email-notifications', {
        preferences: emailPreferences,
      })

      setEmailPreferences({
        marketplace: data.preferences?.marketplace === true,
        nexusTV: data.preferences?.nexusTV === true,
        services: data.preferences?.services === true,
      })
      setEmailPreferencesNotice(
        data.message || t('profile.preferencesSaved')
      )
    } catch (err) {
      setEmailPreferencesError(
        err.response?.data?.message || t('profile.savePreferencesFailed')
      )
    } finally {
      setEmailPreferencesSaving(false)
    }
  }

  function changeField(event) {
    const { name, value } = event.target
    setProfile((previous) => ({ ...previous, [name]: value }))
    setError('')
    setNotice('')
  }

  async function saveProfile(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')

    try {
      const { data } = await api.put('/users/profile', profile)
      const updated = {
        firstName: data.user?.firstName || profile.firstName,
        lastName: data.user?.lastName || profile.lastName,
        email: data.user?.email || profile.email,
        phone: data.user?.phone || profile.phone,
      }

      setProfile(updated)

      const storedUser = localStorage.getItem('user')
      if (storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser)
          localStorage.setItem('user', JSON.stringify({
            ...parsedUser,
            ...updated,
          }))
        } catch {
          // The profile update succeeded; an outdated local user cache is non-critical.
        }
      }

      setNotice(data.message || t('profile.saved'))
    } catch (err) {
      setError(err.response?.data?.message || t('profile.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="profile-page">
      <header className="profile-header">
        <Link className="profile-brand" to="/marketplace">
          <img src="/nr-nexus-logo.png" alt="NR Nexus logo" />
          <span>
            <strong>NR Nexus</strong>
            <small>Chat. Share. Trade together.</small>
          </span>
        </Link>

        <nav className="profile-nav" aria-label={t("profile.title")}>
          <Link to="/marketplace">{t("nav.marketplace")}</Link>
          <Link className="profile-nav-active" to="/profile">{t("profile.title")}</Link>
        </nav>
      </header>

      <section className="profile-content">
        <div className="profile-heading">
          <p className="profile-eyebrow">{t("profile.eyebrow")}</p>
          <h1>{t("profile.title")}</h1>
          <p>{t("profile.description")}</p>
        </div>

        <section className="profile-card">
          <div className="profile-card-heading">
            <div className="profile-brand-mark">
              <img src="/nr-nexus-logo.png" alt="" />
            </div>
            <div>
              <h2>{t("profile.personalInfo")}</h2>
              <p>{t("profile.keepDetails")}</p>
            </div>
          </div>

          {loading ? (
            <p className="profile-message">{t("profile.loading")}</p>
          ) : (
            <>
              {error && <p className="profile-error" role="alert">{error}</p>}
              {notice && <p className="profile-success" role="status">{notice}</p>}

              <form className="profile-form" onSubmit={saveProfile}>
                <div className="profile-form-grid">
                  <label>
                    {t("profile.firstName")}
                    <input
                      name="firstName"
                      value={profile.firstName}
                      onChange={changeField}
                      autoComplete="given-name"
                      maxLength={80}
                      required
                    />
                  </label>

                  <label>
                    {t("profile.lastName")}
                    <input
                      name="lastName"
                      value={profile.lastName}
                      onChange={changeField}
                      autoComplete="family-name"
                      maxLength={80}
                      required
                    />
                  </label>

                  <label>
                    {t("profile.email")}
                    <input
                      name="email"
                      type="email"
                      value={profile.email}
                      onChange={changeField}
                      autoComplete="email"
                      required
                    />
                  </label>

                  <label>
                    {t("profile.phone")}
                    <input
                      name="phone"
                      type="tel"
                      value={profile.phone}
                      onChange={changeField}
                      autoComplete="tel"
                      required
                    />
                  </label>
                </div>

                <div className="profile-form-actions">
                  <Link className="profile-back-button" to="/marketplace">
                    {t("profile.back")}
                  </Link>
                  <button type="submit" disabled={saving}>
                    {saving ? t('profile.saving') : t('profile.save')}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>

        <section className="profile-card email-preferences-card">
          <div className="profile-card-heading">
            <div className="profile-brand-mark" aria-hidden="true">
              <span className="email-preferences-icon">✉</span>
            </div>
            <div>
              <h2>{t("profile.emailNotifications")}</h2>
              <p>{t("profile.emailDescription")}</p>
            </div>
          </div>

          {emailPreferencesError && (
            <p className="profile-error" role="alert">{emailPreferencesError}</p>
          )}
          {emailPreferencesNotice && (
            <p className="profile-success" role="status">{emailPreferencesNotice}</p>
          )}

          {emailPreferencesLoading ? (
            <p className="profile-message">{t("profile.loadingEmail")}</p>
          ) : (
            <form onSubmit={saveEmailPreferences} className="email-preferences-form">
              <label className="email-preference-option">
                <span>
                  <strong>{t("profile.marketplaceUpdates")}</strong>
                  <small>{t("profile.marketplaceDescription")}</small>
                </span>
                <input
                  type="checkbox"
                  checked={emailPreferences.marketplace}
                  onChange={(event) =>
                    changeEmailPreference('marketplace', event.target.checked)
                  }
                />
              </label>

              <label className="email-preference-option">
                <span>
                  <strong>{t("profile.tvVideos")}</strong>
                  <small>{t("profile.tvDescription")}</small>
                </span>
                <input
                  type="checkbox"
                  checked={emailPreferences.nexusTV}
                  onChange={(event) =>
                    changeEmailPreference('nexusTV', event.target.checked)
                  }
                />
              </label>

              <label className="email-preference-option">
                <span>
                  <strong>{t("profile.servicesJobs")}</strong>
                  <small>{t("profile.servicesDescription")}</small>
                </span>
                <input
                  type="checkbox"
                  checked={emailPreferences.services}
                  onChange={(event) =>
                    changeEmailPreference('services', event.target.checked)
                  }
                />
              </label>

              <div className="profile-form-actions">
                <span className="email-preferences-hint">
                  {t("profile.changeSettings")}
                </span>
                <button type="submit" disabled={emailPreferencesSaving}>
                  {emailPreferencesSaving ? t('profile.saving') : t('profile.savePreferences')}
                </button>
              </div>
            </form>
          )}
        </section>


      </section>
    </main>
  )
}
