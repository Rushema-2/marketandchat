import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { getCurrentUser } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function verifySession() {
      const token = localStorage.getItem('token')

      if (!token) {
        if (active) {
          setUser(null)
          setLoading(false)
        }
        return
      }

      try {
        const data = await getCurrentUser()

        if (active) {
          setUser(data.user || null)

          if (data.user) {
            localStorage.setItem('user', JSON.stringify(data.user))
          }
        }
      } catch {
        localStorage.removeItem('token')
        localStorage.removeItem('user')

        if (active) {
          setUser(null)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    verifySession()

    return () => {
      active = false
    }
  }, [])

  const setSession = useCallback((token, userData) => {
    localStorage.setItem('token', token)

    if (userData) {
      localStorage.setItem('user', JSON.stringify(userData))
      setUser(userData)
    } else {
      setUser(null)
    }

    setLoading(false)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, setSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
