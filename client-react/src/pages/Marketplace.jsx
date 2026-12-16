
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import api from '../api'
import ResponsiveNavigation from '../components/ResponsiveNavigation'
import VerifiedSellerBadge from '../components/VerifiedSellerBadge'
import './Marketplace.css'

const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN || 'https://marketandchat.onrender.com').replace(/\/$/, '')

const categoryValues = ['all', 'electronics', 'vehicles', 'property', 'fashion', 'home', 'other']

function formatPrice(price, currency = 'RWF') {
  const amount = new Intl.NumberFormat('en-RW', {
    maximumFractionDigits: 0,
  }).format(Number(price) || 0)

  return `${amount} ${currency || 'RWF'}`
}

function Marketplace() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [favoriteIds, setFavoriteIds] = useState([])
  const [favoriteBusy, setFavoriteBusy] = useState({})

  useEffect(() => {
    let cancelled = false

    async function loadProducts() {
      try {
        const response = await api.get('/products')
        if (!cancelled) {
          setProducts(response.data.products || [])
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
            t('marketplace.loadFailed')
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadProducts()
    return () => {
      cancelled = true
    }
  }, [t])

  useEffect(() => {
    if (!localStorage.getItem('token')) return

    let cancelled = false

    async function loadFavoriteIds() {
      try {
        const response = await api.get('/favorites')
        if (!cancelled) {
          setFavoriteIds(
            (response.data.favorites || [])
              .map((favorite) => favorite.product?._id)
              .filter(Boolean)
          )
        }
      } catch (err) {
        console.error('Could not load favorite IDs:', err)
      }
    }

    loadFavoriteIds()
    return () => {
      cancelled = true
    }
  }, [])

  async function toggleFavorite(productId) {
    if (!localStorage.getItem('token')) {
      window.alert(t('marketplace.signInFavorite'))
      navigate('/')
      return
    }

    if (favoriteBusy[productId]) return

    const wasFavorite = favoriteIds.includes(productId)

    setFavoriteBusy((current) => ({ ...current, [productId]: true }))
    setFavoriteIds((current) =>
      wasFavorite
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    )

    try {
      if (wasFavorite) {
        await api.delete(`/favorites/${encodeURIComponent(productId)}`)
      } else {
        await api.post(`/favorites/${encodeURIComponent(productId)}`)
      }
    } catch (err) {
      setFavoriteIds((current) =>
        wasFavorite
          ? [...new Set([...current, productId])]
          : current.filter((id) => id !== productId)
      )
      window.alert(
        err.response?.data?.message ||
        t('marketplace.favoriteFailed')
      )
    } finally {
      setFavoriteBusy((current) => {
        const next = { ...current }
        delete next[productId]
        return next
      })
    }
  }

  const filteredProducts = products.filter((product) => {
    const query = search.trim().toLowerCase()
    const matchesSearch =
      !query ||
      [product.title, product.description, product.location, product.category]
        .some((value) => String(value || '').toLowerCase().includes(query))

    const matchesCategory =
      category === 'all' || product.category?.toLowerCase() === category

    return matchesSearch && matchesCategory
  })

  return (
    <main className="marketplace-page">
      <ResponsiveNavigation activePath="/marketplace" />

      <section className="market-hero">
        <p className="market-eyebrow">{t('marketplace.eyebrow')}</p>
        <h1>{t('marketplace.title')}</h1>
        <p>{t('marketplace.description')}</p>

        <div className="market-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            aria-label={t('marketplace.searchLabel')}
            placeholder={t('marketplace.searchPlaceholder')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </section>

      <section className="market-content">
        <div className="market-section-heading">
          <div>
            <h2>{t('marketplace.explore')}</h2>
            <p>{t('marketplace.findSomething')}</p>
          </div>

          <label className="category-filter">
            <span>{t('marketplace.category')}</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categoryValues.map((value) => (
                <option key={value} value={value}>
                  {t(`marketplace.categoryNames.${value}`)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading && <p className="market-status">{t('marketplace.loading')}</p>}

        {!loading && error && (
          <div className="market-error" role="alert">
            <p>{error}</p>
            <button onClick={() => window.location.reload()}>{t('marketplace.tryAgain')}</button>
          </div>
        )}

        {!loading && !error && filteredProducts.length === 0 && (
          <div className="market-empty">
            <h3>{t('marketplace.noProducts')}</h3>
            <p>{t('marketplace.emptyDescription')}</p>
          </div>
        )}

        {!loading && !error && filteredProducts.length > 0 && (
          <>
            <p className="product-count">
              {filteredProducts.length} {filteredProducts.length === 1 ? t('marketplace.product') : t('marketplace.products')}
            </p>

            <div className="product-grid">
              {filteredProducts.map((product) => {
                const imagePath = product.images?.[0]
                const imageUrl = imagePath
                  ? (/^https?:\/\//i.test(imagePath)
                      ? imagePath
                      : `${API_ORIGIN}${imagePath.startsWith('/') ? '' : '/'}${imagePath}`)
                  : ''

                return (
                  <article className="product-card" key={product._id}>
                    <a
                      className="product-image"
                     href={`/product/${encodeURIComponent(product._id)}`}
                    >
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={product.title}
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none'
                          }}
                        />
                      ) : (
                        <span className="product-placeholder">{t('marketplace.noImage')}</span>
                      )}

                      {product.isPromoted && (
                        <span className="promoted-badge">{t('marketplace.promoted')}</span>
                      )}

                      {product.video && (
                        <span className="video-badge">{t('marketplace.video')}</span>
                      )}
                    </a>

                    <button
                      type="button"
                      className={`favorite-button ${favoriteIds.includes(product._id) ? 'is-favorite' : ''}`}
                      aria-label={favoriteIds.includes(product._id) ? t('marketplace.removeFavorite') : t('marketplace.addFavorite')}
                      aria-pressed={favoriteIds.includes(product._id)}
                      disabled={Boolean(favoriteBusy[product._id])}
                      onClick={() => toggleFavorite(product._id)}
                    >
                      {favoriteIds.includes(product._id) ? '♥' : '♡'}
                    </button>

                    <div className="product-info">
                      <p className="product-category">
                        {t(`marketplace.categoryNames.${String(product.category || 'other').toLowerCase()}`, { defaultValue: String(product.category || t('marketplace.categoryNames.other')).replace(/_/g, ' ') })}
                      </p>
                      <h3>
                        <a href={`/product/${encodeURIComponent(product._id)}`}>
                          {product.title}
                        </a>
                      </h3>
                      <p className="product-description">
                        {product.description}
                      </p>
                      <strong className="product-price">
                        {formatPrice(product.price, product.currency || 'RWF')}
                      </strong>
                      <div
                        className="marketplace-review-summary"
                        aria-label={
                          product.reviewCount > 0
                            ? t('marketplace.reviewSummary', { rating: product.averageRating, count: product.reviewCount })
                            : t('marketplace.noReviews')
                        }
                      >
                        {product.reviewCount > 0 ? (
                          <>
                            <span className="marketplace-review-stars" aria-hidden="true">
                              {'★'.repeat(Math.round(product.averageRating || 0))}
                              {'☆'.repeat(5 - Math.round(product.averageRating || 0))}
                            </span>
                            <span className="marketplace-review-average">
                              {Number(product.averageRating || 0).toFixed(1)}
                            </span>
                            <span className="marketplace-review-count">
                              ({product.reviewCount} {product.reviewCount === 1 ? t('marketplace.review') : t('marketplace.reviews')})
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="marketplace-review-stars" aria-hidden="true">☆☆☆☆☆</span>
                            <span className="marketplace-review-count">No reviews yet</span>
                          </>
                        )}
                      </div>
                      <div className="product-meta">
                        <span>📍 {product.location || t('marketplace.locationMissing')}</span>
                        <span>{product.stock > 0 ? t('marketplace.inStock') : t('marketplace.outOfStock')}</span>
                      </div>
                      <p className="seller-name">
                        {t('marketplace.seller')}: {product.seller
                          ? `${product.seller.firstName || ''} ${product.seller.lastName || ''}`.trim()
                          : t('marketplace.seller')}
                        <VerifiedSellerBadge
                          verified={product.seller?.isVerifiedSeller === true}
                        />
                      </p>
                      {(product.seller?._id || product.seller?.id) && (
                        <a
                          className="seller-store-card-link"
                          href={`/store/${product.seller._id || product.seller.id}`}
                        >
                          {t('marketplace.viewStore')} →
                        </a>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}
      </section>

      <footer className="market-footer">
        © {new Date().getFullYear()} NR Nexus · Chat. Share. Trade together.
      </footer>
    </main>
  )
}

export default Marketplace
