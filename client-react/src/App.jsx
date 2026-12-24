
import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { captureMarketingAttribution } from './services/marketingAttribution'
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import { loginUser, googleLoginUser } from './services/authService'
import { GoogleLogin } from '@react-oauth/google'
import { Capacitor } from '@capacitor/core'
import { SocialLogin } from '@capgo/capacitor-social-login'
import NRChatWidget from './components/NRChatWidget'

let nativeGoogleInitializationPromise = null

const Register = lazy(() => import('./components/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Marketplace = lazy(() => import('./pages/Marketplace'))
const Services = lazy(() => import('./pages/Services'))
const ServiceDetails = lazy(() => import('./pages/ServiceDetails'))
const NexusTV = lazy(() => import('./pages/NexusTV'))
const WatchVideo = lazy(() => import('./pages/WatchVideo'))
const Favorites = lazy(() => import('./pages/Favorites'))
const ProductDetails = lazy(() => import('./pages/ProductDetails'))
const SellerStore = lazy(() => import('./pages/SellerStore'))
const Messages = lazy(() => import('./pages/Messages'))
const MyOrders = lazy(() => import('./pages/MyOrders'))
const MyProducts = lazy(() => import('./pages/MyProducts'))
const Profile = lazy(() => import('./pages/Profile'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Referrals = lazy(() => import('./pages/Referrals'))
const SellerDashboard = lazy(() => import('./pages/SellerDashboard'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
import './App.css'

function LoginPage({ initialPage, onClose }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { setSession } = useAuth()

  function completeLogin(data) {
    setSession(data.token, data.user)

    const from = location.state?.from
    const destination = from
      ? `${from.pathname || '/'}${from.search || ''}${from.hash || ''}`
      : data.user?.role === 'admin' ? '/admin' : '/marketplace'

    if (onClose) onClose()
    navigate(destination, { replace: true })
  }

  const [page, setPage] = useState(
    initialPage || (() => {
      const params = new URLSearchParams(window.location.search)
      return params.get('ref') || params.get('mode') === 'register'
        ? 'register'
        : 'login'
    })
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [googlePhone, setGooglePhone] = useState('')
  const [googleReferralCode, setGoogleReferralCode] = useState(() =>
    new URLSearchParams(window.location.search).get('ref') || ''
  )
  const [pendingGoogleCredential, setPendingGoogleCredential] = useState('')
  const [nativeGoogleReady, setNativeGoogleReady] = useState(false)
  const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

  useEffect(() => {
    if (!isNativeAndroid) return undefined

    let active = true
    const webClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

    if (!nativeGoogleInitializationPromise) {
      nativeGoogleInitializationPromise = webClientId
        ? SocialLogin.initialize({
            google: {
              webClientId,
              mode: 'online',
            },
          })
        : Promise.reject(
            new Error('Google sign-in is not configured for this app.')
          )
    }

    nativeGoogleInitializationPromise
      .then(() => {
        if (active) setNativeGoogleReady(true)
      })
      .catch((err) => {
        nativeGoogleInitializationPromise = null
        if (active) {
          setError(err.message || 'Could not initialize Google sign-in.')
        }
      })

    return () => { active = false }
  }, [isNativeAndroid])

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const data = await loginUser({
        email: email.trim(),
        password,
      })

      if (!data.token) {
        setError('The server did not provide a login token.')
        return
      }

      completeLogin(data)
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Login failed. Please check your details and try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function finishGoogleLogin(data) {
    if (data.phoneRequired) {
      setPendingGoogleCredential(data.credential || '')
      setError('')
      setGooglePhone('')
      return false
    }

    if (!data.token) {
      setError('The server did not provide a login token.')
      return false
    }

    completeLogin(data)
    return true
  }

  async function submitGoogleCredential(credential) {
    if (!credential) {
      setError('Google sign-in did not return a credential. Please try again.')
      return
    }

    const data = await googleLoginUser({ credential })

    if (data.phoneRequired) {
      setPendingGoogleCredential(credential)
      setError('')
      return
    }

    await finishGoogleLogin(data)
  }

  async function handleGoogleSuccess(response) {
    setError('')
    setGoogleLoading(true)

    try {
      await submitGoogleCredential(response?.credential)
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Google sign-in failed. Please try again.'
      )
    } finally {
      setGoogleLoading(false)
    }
  }

  async function handleNativeGoogleLogin() {
    if (!nativeGoogleReady || googleLoading) return

    setError('')
    setGoogleLoading(true)

    try {
      const { result } = await SocialLogin.login({
        provider: 'google',
        options: {
          style: 'standard',
        },
      })

      await submitGoogleCredential(result?.idToken)
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Google sign-in failed. Please try again.'
      )
    } finally {
      setGoogleLoading(false)
    }
  }

  async function handleGooglePhoneSubmit(event) {
    event.preventDefault()
    if (!pendingGoogleCredential) {
      setError('Please select Continue with Google again.')
      return
    }

    setError('')
    setGoogleLoading(true)
    try {
      const data = await googleLoginUser({
        credential: pendingGoogleCredential,
        phone: googlePhone.trim(),
        referralCode: googleReferralCode.trim().toUpperCase(),
      })

      if (data.phoneRequired) {
        setError('Please enter your phone number to continue.')
        return
      }

      setPendingGoogleCredential('')
      setGoogleReferralCode('')
      await finishGoogleLogin(data)
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not complete Google sign-in. Please try again.'
      )
    } finally {
      setGoogleLoading(false)
    }
  }

  if (page === 'register') {
    return (
      <Register
        onClose={onClose}
        onLogin={() => {
          setPage('login')
          setError('')
        }}
      />
    )
  }

  return (
    <main className={onClose ? "login-page auth-overlay-page" : "login-page"}>
      {onClose && (
        <button
          type="button"
          className="auth-overlay-close"
          onClick={onClose}
          aria-label={t("auth.closeSignIn")}
        >
          ×
        </button>
      )}
      <header className="brand">
        <img className="brand-logo-image" src="/nr-nexus-logo.png" alt="NR Nexus logo" />
        <div>
          <h1>NR Nexus</h1>
          <p>Chat. Share. Trade together.</p>
        </div>
      </header>

      <section className="login-card">
        <div className="card-heading">
          <h2>{t("auth.welcome")}</h2>
          <p>{t("auth.signInDescription")}</p>
        </div>

        <form onSubmit={handleLogin}>
          <label htmlFor="email">{t("auth.email")}</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t("auth.emailPlaceholder")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label htmlFor="password">{t("auth.password")}</label>
          <div className="password-input-wrapper">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder={t("auth.passwordPlaceholder")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8" />
                  <path d="M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 7 9 7a14.8 14.8 0 01-3.1 3.8M6.2 6.2C3.9 7.8 2 12 2 12s3.5 7 10 7a10.5 10.5 0 004-.8" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>

          <div className="form-links">
            <Link to="/forgot-password">{t("auth.forgotPassword")}</Link>
          </div>

          {error && <p className="error-message" role="alert">{error}</p>}

          <button type="submit" disabled={loading}>
            {loading ? t("auth.signingIn") : t("auth.signIn")}
          </button>
        </form>

        <div className="google-login-divider"><span>{t("auth.or")}</span></div>

        {pendingGoogleCredential ? (
          <form onSubmit={handleGooglePhoneSubmit} className="google-phone-form">
            <p className="google-phone-heading">
              {t("auth.completeGoogle")}
            </p>
            <label htmlFor="google-phone">{t("auth.phone")}</label>
            <input
              id="google-phone"
              type="tel"
              autoComplete="tel"
              placeholder={t("auth.phonePlaceholder")}
              value={googlePhone}
              onChange={(event) => setGooglePhone(event.target.value)}
              required
            />
            <label htmlFor="google-referral-code">
              {t("auth.referralCode")}
            </label>
            <input
              id="google-referral-code"
              type="text"
              autoComplete="off"
              placeholder={t("auth.referralPlaceholder")}
              value={googleReferralCode}
              onChange={(event) => setGoogleReferralCode(event.target.value)}
            />
            <button type="submit" disabled={googleLoading}>
              {googleLoading ? t("auth.pleaseWait") : t("auth.continue")}
            </button>
            <button
              type="button"
              className="google-cancel-button"
              onClick={() => {
                setPendingGoogleCredential('')
                setGooglePhone('')
                setGoogleReferralCode('')
                setError('')
              }}
            >
              {t("auth.cancel")}
            </button>
          </form>
        ) : (
          <div className="google-login-button">
            {isNativeAndroid ? (
              <button
                type="button"
                className="native-google-button"
                onClick={handleNativeGoogleLogin}
                disabled={!nativeGoogleReady || googleLoading}
              >
                {googleLoading
                  ? t("auth.googleLoading")
                  : nativeGoogleReady
                    ? "Continue with Google"
                    : t("auth.pleaseWait")}
              </button>
            ) : (
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => setError(t('auth.googleCancelled'))}
                text="continue_with"
                shape="rectangular"
                width="100%"
              />
            )}
            {googleLoading && (
              <p className="google-loading-message">{t("auth.googleLoading")}</p>
            )}
          </div>
        )}

        <p className="register-prompt">
          {t('auth.noAccount')}{' '}
          <button
            className="text-button"
            type="button"
            onClick={() => setPage('register')}
          >
            {t("auth.signUp")}
          </button>
        </p>
      </section>

      <footer className="login-footer">
        © {new Date().getFullYear()} NR Nexus
      </footer>
    </main>
  )
}


function HomeDashboard({ onAuth }) {
  const { t } = useTranslation()
  const [installPrompt, setInstallPrompt] = useState(null)

  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt)

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
    }
  }, [])

  async function handleInstallApp() {
    if (!installPrompt) return

    try {
      await installPrompt.prompt()
      await installPrompt.userChoice
    } finally {
      setInstallPrompt(null)
    }
  }

  const features = [
    {
      icon: "🛍️",
      title: t("home.features.marketplace.title"),
      description: t("home.features.marketplace.description"),
      action: t("home.features.marketplace.action"),
    },
    {
      icon: "💬",
      title: t("home.features.chat.title"),
      description: t("home.features.chat.description"),
      action: t("home.features.chat.action"),
    },
    {
      icon: "🎬",
      title: t("home.features.tv.title"),
      description: t("home.features.tv.description"),
      action: t("home.features.tv.action"),
    },
    {
      icon: "🧰",
      title: t("home.features.services.title"),
      description: t("home.features.services.description"),
      action: t("home.features.services.action"),
    },
  ]

  return (
    <main className="nexus-home">
      <header className="nexus-home-header">
        <a className="nexus-home-brand" href="/" aria-label="NR Nexus Home">
          <img src="/nr-nexus-logo.png" alt="NR Nexus" />
          <span>
            <strong>NR Nexus</strong>
            <small>Chat. Share. Trade together.</small>
          </span>
        </a>

        <nav className="nexus-home-nav" aria-label={t("nav.mainNavigation")}>
          <a href="#features">{t("home.discover")}</a>
          <a href="#about">{t("home.about")}</a>
        </nav>

        <div className="nexus-home-header-actions">
          <button
            type="button"
            className="nexus-button nexus-button-ghost"
            onClick={() => onAuth("login")}
          >
            {t("home.signIn")}
          </button>
          <button
            type="button"
            className="nexus-button nexus-button-primary nexus-header-signup"
            onClick={() => onAuth("register")}
          >
            {t("home.signUp")} <span aria-hidden="true">→</span>
          </button>
        </div>
      </header>

      <section className="nexus-hero" id="about">
        <div className="nexus-hero-copy">
          <div className="nexus-eyebrow">
            <span className="nexus-live-dot" />
            {t("home.eyebrow")}
          </div>

          <h1>
            {t("home.heroTitle")}
            <span> {t("home.heroHighlight")}</span>
          </h1>

          <p className="nexus-hero-description">
            {t("home.heroDescription")}
          </p>

          <div className="nexus-hero-actions">
            <button
              type="button"
              className="nexus-button nexus-button-primary nexus-hero-cta"
              onClick={() => onAuth("register")}
            >
              {t("home.createAccount")} <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="nexus-button nexus-button-outline"
              onClick={() => onAuth("login")}
            >
              {t("home.signInToNexus")}
            </button>
          </div>

          <div className="nexus-hero-note">
            <span aria-hidden="true">✓</span>
            {t("home.joinCommunity")}
          </div>
        </div>

        <div className="nexus-hero-visual" aria-label={t("home.previewLabel")}>
          <div className="nexus-orbit nexus-orbit-one" />
          <div className="nexus-orbit nexus-orbit-two" />

          <div className="nexus-preview-card">
            <div className="nexus-preview-top">
              <div className="nexus-preview-brand">
                <img src="/nr-nexus-logo.png" alt="" />
                <span>NR Nexus</span>
              </div>
              <span className="nexus-preview-status">{t("home.community")}</span>
            </div>

            <div className="nexus-preview-heading">
              <span>{t("home.nextConnection")}</span>
              <strong>{t("home.possibilities")}</strong>
            </div>

            <div className="nexus-preview-tiles">
              <div className="nexus-preview-tile nexus-tile-market">
                <span>🛍️</span>
                <strong>{t("home.features.marketplace.title")}</strong>
                <small>{t("home.discoverTrade")}</small>
              </div>
              <div className="nexus-preview-tile nexus-tile-chat">
                <span>💬</span>
                <strong>{t("home.connect")}</strong>
                <small>{t("home.chatTogether")}</small>
              </div>
              <div className="nexus-preview-tile nexus-tile-video">
                <span>🎬</span>
                <strong>Nexus TV</strong>
                <small>{t("home.watchShare")}</small>
              </div>
              <div className="nexus-preview-tile nexus-tile-services">
                <span>✨</span>
                <strong>{t("home.features.services.title")}</strong>
                <small>{t("home.exploreMore")}</small>
              </div>
            </div>

            <div className="nexus-preview-bottom">
              <span className="nexus-preview-avatar">N</span>
              <span>
                <strong>Welcome to NR Nexus</strong>
                <small>Chat. Share. Trade together.</small>
              </span>
              <span className="nexus-preview-arrow">↗</span>
            </div>
          </div>

          <div className="nexus-floating-chip nexus-chip-top">
            <span>✦</span> {t("home.discoverMore")}
          </div>
          <div className="nexus-floating-chip nexus-chip-bottom">
            <span>●</span> {t("home.connectTogether")}
          </div>
        </div>
      </section>

      <section className="nexus-install-section" aria-labelledby="nexus-install-title">
        <div className="nexus-install-card">
          <div className="nexus-install-copy">
            <span className="nexus-section-kicker">{t("home.installEyebrow")}</span>
            <h2 id="nexus-install-title">{t("home.installTitle")}</h2>
            <p>{t("home.installDescription")}</p>
            <p className="nexus-install-help">{t("home.installHelp")}</p>
          </div>

          <div className="nexus-install-actions">
            {installPrompt && (
              <button
                type="button"
                className="nexus-button nexus-button-primary nexus-install-button"
                onClick={handleInstallApp}
              >
                {t("home.installButton")} <span aria-hidden="true">↓</span>
              </button>
            )}

            <a
              className="nexus-button nexus-button-outline nexus-install-button"
              href="/downloads/NR-Nexus.apk"
              download="NR-Nexus.apk"
            >
              {t("home.downloadApk")} <span aria-hidden="true">↓</span>
            </a>

            <small className="nexus-install-note">{t("home.apkNote")}</small>
          </div>
        </div>
      </section>

      <section className="nexus-features" id="features">
        <div className="nexus-section-heading">
          <div>
            <span className="nexus-section-kicker">{t("home.exploreNexus")}</span>
            <h2>{t("home.everythingConnected")}</h2>
            <p>{t("home.featuresDescription")}</p>
          </div>
          <button
            type="button"
            className="nexus-text-link"
            onClick={() => onAuth("register")}
          >
            {t("home.getStarted")} <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="nexus-feature-grid">
          {features.map((feature) => (
            <button
              type="button"
              className="nexus-feature-card"
              key={feature.title}
              onClick={() => onAuth("register")}
            >
              <span className="nexus-feature-icon">{feature.icon}</span>
              <strong>{feature.title}</strong>
              <span className="nexus-feature-description">
                {feature.description}
              </span>
              <span className="nexus-feature-action">
                {feature.action} <span aria-hidden="true">↗</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="nexus-bottom-cta">
        <div>
          <span className="nexus-section-kicker">{t("home.communityStarts")}</span>
          <h2>{t("home.ready")}</h2>
          <p>{t("home.startExploring")}</p>
        </div>
        <button
          type="button"
          className="nexus-button nexus-button-light"
          onClick={() => onAuth("register")}
        >
          {t("home.join")} <span aria-hidden="true">→</span>
        </button>
      </section>

      <footer className="nexus-home-footer">
        <div className="nexus-footer-main">
          <div className="nexus-footer-intro">
            <a className="nexus-footer-brand" href="/" aria-label={t("home.aboutNexus")}>
              <img src="/nr-nexus-logo.png" alt="" />
              <span>
                <strong>NR Nexus</strong>
                <small>Chat. Share. Trade together.</small>
              </span>
            </a>
            <p>
              {t("home.heroDescription")}
            </p>
          </div>

          <div className="nexus-footer-links">
            <strong>{t("home.explore")}</strong>
            <a href="#about">{t("home.aboutNexus")}</a>
            <a href="#features">{t("home.ourFeatures")}</a>
            <a href="#features">{t("home.marketplaceServicesTV")}</a>
          </div>

          <div className="nexus-footer-links">
            <strong>{t("home.yourAccount")}</strong>
            <button type="button" onClick={() => onAuth("login")}>{t("home.signIn")}</button>
            <button type="button" onClick={() => onAuth("register")}>{t("home.createAccountLink")}</button>
          </div>
        </div>

        <div className="nexus-footer-bottom">
          <span>© {new Date().getFullYear()} NR Nexus. {t("home.allRights")}</span>
          <span>{t("home.footerTagline")}</span>
        </div>
      </footer>
    </main>
  )
}

function App() {
  const [authMode, setAuthMode] = useState("")

  useEffect(() => {
    captureMarketingAttribution()
  }, [])

  return (
    <BrowserRouter>
      <AuthProvider>
      <Suspense
        fallback={
          <main role="status" aria-live="polite">
            Loading page...
          </main>
        }
      >
        <Routes>
          <Route path="/" element={<HomeDashboard onAuth={setAuthMode} />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<LoginPage initialPage="register" />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/marketplace" element={<ProtectedRoute><Marketplace /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/services/:id" element={<ProtectedRoute><ServiceDetails /></ProtectedRoute>} />
          <Route path="/services" element={<ProtectedRoute><Services /></ProtectedRoute>} />
          <Route path="/tv" element={<ProtectedRoute><NexusTV /></ProtectedRoute>} />
          <Route path="/tv/:id" element={<ProtectedRoute><WatchVideo /></ProtectedRoute>} />
          <Route path="/favorites" element={<ProtectedRoute><Favorites /></ProtectedRoute>} />
          <Route path="/product/:id" element={<ProtectedRoute><ProductDetails /></ProtectedRoute>} />
          <Route path="/store/:sellerId" element={<ProtectedRoute><SellerStore /></ProtectedRoute>} />
          <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
          <Route path="/referrals" element={<ProtectedRoute><Referrals /></ProtectedRoute>} />
          <Route path="/my-orders" element={<ProtectedRoute><MyOrders /></ProtectedRoute>} />
          <Route path="/my-products" element={<ProtectedRoute><MyProducts /></ProtectedRoute>} />
          <Route path="/seller-dashboard" element={<ProtectedRoute><SellerDashboard /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {authMode && (
        <LoginPage
          key={authMode}
          initialPage={authMode}
          onClose={() => setAuthMode("")}
        />
      )}
      <NRChatWidget />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App


