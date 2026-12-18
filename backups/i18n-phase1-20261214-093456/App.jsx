
import { lazy, Suspense, useEffect, useState } from 'react'
import { captureMarketingAttribution } from './services/marketingAttribution'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import { loginUser, googleLoginUser } from './services/authService'
import { GoogleLogin } from '@react-oauth/google'
import NRChatWidget from './components/NRChatWidget'

const Register = lazy(() => import('./components/Register'))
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
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [googlePhone, setGooglePhone] = useState('')
  const [googleReferralCode, setGoogleReferralCode] = useState(() =>
    new URLSearchParams(window.location.search).get('ref') || ''
  )
  const [pendingGoogleCredential, setPendingGoogleCredential] = useState('')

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

  async function handleGoogleSuccess(response) {
    if (!response?.credential) {
      setError('Google sign-in did not return a credential. Please try again.')
      return
    }

    setError('')
    setGoogleLoading(true)
    try {
      const data = await googleLoginUser({ credential: response.credential })
      if (data.phoneRequired) {
        setPendingGoogleCredential(response.credential)
        setError('')
        return
      }
      await finishGoogleLogin(data)
    } catch (err) {
      setError(
        err.response?.data?.message ||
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
          aria-label="Close sign in"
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
          <h2>Welcome back!</h2>
          <p>Sign in to your account to continue.</p>
        </div>

        <form onSubmit={handleLogin}>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <div className="form-links">
            <a href="/forgot-password.html">Forgot password?</a>
          </div>

          {error && <p className="error-message" role="alert">{error}</p>}

          <button type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="google-login-divider"><span>OR</span></div>

        {pendingGoogleCredential ? (
          <form onSubmit={handleGooglePhoneSubmit} className="google-phone-form">
            <p className="google-phone-heading">
              Complete your account with a phone number
            </p>
            <label htmlFor="google-phone">Phone number</label>
            <input
              id="google-phone"
              type="tel"
              autoComplete="tel"
              placeholder="Enter your phone number"
              value={googlePhone}
              onChange={(event) => setGooglePhone(event.target.value)}
              required
            />
            <label htmlFor="google-referral-code">
              Referral code (optional)
            </label>
            <input
              id="google-referral-code"
              type="text"
              autoComplete="off"
              placeholder="Enter a friend's referral code"
              value={googleReferralCode}
              onChange={(event) => setGoogleReferralCode(event.target.value)}
            />
            <button type="submit" disabled={googleLoading}>
              {googleLoading ? 'Please wait...' : 'Continue'}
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
              Cancel
            </button>
          </form>
        ) : (
          <div className="google-login-button">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => setError('Google sign-in was cancelled or failed.')}
              text="continue_with"
              shape="rectangular"
              width="100%"
            />
            {googleLoading && (
              <p className="google-loading-message">Signing in with Google...</p>
            )}
          </div>
        )}

        <p className="register-prompt">
          Don't have an account?{' '}
          <button
            className="text-button"
            type="button"
            onClick={() => setPage('register')}
          >
            Sign up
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
  const features = [
    {
      icon: "🛍️",
      title: "Marketplace",
      description: "Discover products, connect with sellers and find what you need.",
      action: "Explore marketplace",
    },
    {
      icon: "💬",
      title: "Chat & Connect",
      description: "Connect with people and communicate directly with your community.",
      action: "Start connecting",
    },
    {
      icon: "🎬",
      title: "Nexus TV",
      description: "Discover and watch videos shared by the NR Nexus community.",
      action: "Explore Nexus TV",
    },
    {
      icon: "🧰",
      title: "Services",
      description: "Find useful services and connect with service providers.",
      action: "Discover services",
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

        <nav className="nexus-home-nav" aria-label="Main navigation">
          <a href="#features">Discover</a>
          <a href="#about">About</a>
        </nav>

        <div className="nexus-home-header-actions">
          <button
            type="button"
            className="nexus-button nexus-button-ghost"
            onClick={() => onAuth("login")}
          >
            Sign In
          </button>
          <button
            type="button"
            className="nexus-button nexus-button-primary nexus-header-signup"
            onClick={() => onAuth("register")}
          >
            Sign Up <span aria-hidden="true">→</span>
          </button>
        </div>
      </header>

      <section className="nexus-hero" id="about">
        <div className="nexus-hero-copy">
          <div className="nexus-eyebrow">
            <span className="nexus-live-dot" />
            YOUR WORLD. ONE PLATFORM.
          </div>

          <h1>
            Connect. Discover.
            <span> Grow together.</span>
          </h1>

          <p className="nexus-hero-description">
            Welcome to NR Nexus — a place to discover products, connect with
            people, explore services and share experiences, all in one community.
          </p>

          <div className="nexus-hero-actions">
            <button
              type="button"
              className="nexus-button nexus-button-primary nexus-hero-cta"
              onClick={() => onAuth("register")}
            >
              Create your free account <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="nexus-button nexus-button-outline"
              onClick={() => onAuth("login")}
            >
              Sign in to NR Nexus
            </button>
          </div>

          <div className="nexus-hero-note">
            <span aria-hidden="true">✓</span>
            Join NR Nexus and become part of the community.
          </div>
        </div>

        <div className="nexus-hero-visual" aria-label="NR Nexus platform preview">
          <div className="nexus-orbit nexus-orbit-one" />
          <div className="nexus-orbit nexus-orbit-two" />

          <div className="nexus-preview-card">
            <div className="nexus-preview-top">
              <div className="nexus-preview-brand">
                <img src="/nr-nexus-logo.png" alt="" />
                <span>NR Nexus</span>
              </div>
              <span className="nexus-preview-status">COMMUNITY</span>
            </div>

            <div className="nexus-preview-heading">
              <span>Your next connection starts here.</span>
              <strong>One platform. More possibilities.</strong>
            </div>

            <div className="nexus-preview-tiles">
              <div className="nexus-preview-tile nexus-tile-market">
                <span>🛍️</span>
                <strong>Marketplace</strong>
                <small>Discover & trade</small>
              </div>
              <div className="nexus-preview-tile nexus-tile-chat">
                <span>💬</span>
                <strong>Connect</strong>
                <small>Chat together</small>
              </div>
              <div className="nexus-preview-tile nexus-tile-video">
                <span>🎬</span>
                <strong>Nexus TV</strong>
                <small>Watch & share</small>
              </div>
              <div className="nexus-preview-tile nexus-tile-services">
                <span>✨</span>
                <strong>Services</strong>
                <small>Explore more</small>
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
            <span>✦</span> Discover more
          </div>
          <div className="nexus-floating-chip nexus-chip-bottom">
            <span>●</span> Connect together
          </div>
        </div>
      </section>

      <section className="nexus-features" id="features">
        <div className="nexus-section-heading">
          <div>
            <span className="nexus-section-kicker">EXPLORE NR NEXUS</span>
            <h2>Everything connected.</h2>
            <p>Discover the tools and experiences waiting for you.</p>
          </div>
          <button
            type="button"
            className="nexus-text-link"
            onClick={() => onAuth("register")}
          >
            Get started <span aria-hidden="true">→</span>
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
          <span className="nexus-section-kicker">YOUR COMMUNITY STARTS HERE</span>
          <h2>Ready to be part of NR Nexus?</h2>
          <p>Create your account and start exploring the platform.</p>
        </div>
        <button
          type="button"
          className="nexus-button nexus-button-light"
          onClick={() => onAuth("register")}
        >
          Join NR Nexus <span aria-hidden="true">→</span>
        </button>
      </section>

      <footer className="nexus-home-footer">
        <div className="nexus-footer-main">
          <div className="nexus-footer-intro">
            <a className="nexus-footer-brand" href="/" aria-label="NR Nexus home">
              <img src="/nr-nexus-logo.png" alt="" />
              <span>
                <strong>NR Nexus</strong>
                <small>Chat. Share. Trade together.</small>
              </span>
            </a>
            <p>
              One community to discover products, connect with people, explore
              services and share what matters.
            </p>
          </div>

          <div className="nexus-footer-links">
            <strong>Explore</strong>
            <a href="#about">About NR Nexus</a>
            <a href="#features">Our features</a>
            <a href="#features">Marketplace · Services · TV</a>
          </div>

          <div className="nexus-footer-links">
            <strong>Your account</strong>
            <button type="button" onClick={() => onAuth("login")}>Sign in</button>
            <button type="button" onClick={() => onAuth("register")}>Create an account</button>
          </div>
        </div>

        <div className="nexus-footer-bottom">
          <span>© {new Date().getFullYear()} NR Nexus. All rights reserved.</span>
          <span>Connect. Discover. Grow together.</span>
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
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/services/:id" element={<ServiceDetails />} />
          <Route path="/services" element={<Services />} />
          <Route path="/tv" element={<NexusTV />} />
          <Route path="/tv/:id" element={<WatchVideo />} />
          <Route path="/favorites" element={<ProtectedRoute><Favorites /></ProtectedRoute>} />
          <Route path="/product/:id" element={<ProductDetails />} />
          <Route path="/store/:sellerId" element={<SellerStore />} />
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


