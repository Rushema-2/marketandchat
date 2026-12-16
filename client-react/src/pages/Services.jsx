import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api'
import './Services.css'

const categories = [
  'Construction',
  'Carpentry',
  'Plumbing',
  'Electricity',
  'Technology',
  'Tailoring',
  'Beauty',
  'Mechanics',
  'Transport',
  'Cleaning',
  'Home care',
  'Agriculture',
  'Education',
  'Cooking',
  'Other',
]

const emptyForm = {
  type: 'service',
  title: '',
  description: '',
  category: '',
  location: '',
  phone: '',
  price: '',
  salary: '',
  experience: '',
  skills: '',
}

function Services() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { logout: clearSession } = useAuth()
  const tabs = [
    { value: 'all', label: t('services.tabs.all') },
    { value: 'job', label: t('services.tabs.job') },
    { value: 'service', label: t('services.tabs.service') },
    { value: 'professional', label: t('services.tabs.professional') },
    { value: 'mine', label: t('services.tabs.mine') },
  ]
  const categoryLabel = (item) => t(`services.categories.${item === 'Home care' ? 'homeCare' : item.toLowerCase()}`)
  const [activeTab, setActiveTab] = useState('all')
  const [services, setServices] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 9, totalPages: 0 })
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [category, setCategory] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [notice, setNotice] = useState('')
  const [currentImages, setCurrentImages] = useState([])
  const [selectedImages, setSelectedImages] = useState([])
  const [statusUpdatingId, setStatusUpdatingId] = useState(null)

  const loadServices = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = { page: currentPage, limit: 9 }

      if (activeTab !== 'all' && activeTab !== 'mine') {
        params.type = activeTab
      }

      if (activeTab === 'mine') {
        const response = await api.get('/services/mine', {
          params: { page: currentPage, limit: 9 },
        })
        const pageInfo = response.data.pagination || { total: 0, page: currentPage, limit: 9, totalPages: 0 }
        setPagination(pageInfo)
        if (pageInfo.totalPages > 0 && currentPage > pageInfo.totalPages) {
          setCurrentPage(pageInfo.totalPages)
          return
        }
        if (pageInfo.totalPages === 0 && currentPage !== 1) {
          setCurrentPage(1)
          return
        }
        setServices(response.data.services || [])
        return
      }

      if (search.trim()) params.search = search.trim()
      if (location.trim()) params.location = location.trim()
      if (category) params.category = category

      const response = await api.get('/services', { params })
      const pageInfo = response.data.pagination || { total: 0, page: currentPage, limit: 9, totalPages: 0 }
      setPagination(pageInfo)
      if (pageInfo.totalPages > 0 && currentPage > pageInfo.totalPages) {
        setCurrentPage(pageInfo.totalPages)
        return
      }
      if (pageInfo.totalPages === 0 && currentPage !== 1) {
        setCurrentPage(1)
        return
      }
      setServices(response.data.services || [])
    } catch (err) {
      setError(
        err.response?.data?.message ||
        t('services.loadFailed')
      )
    } finally {
      setLoading(false)
    }
  }, [activeTab, search, location, category, currentPage, t])

  useEffect(() => {
    let active = true

    Promise.resolve().then(() => {
      if (active) loadServices()
    })

    return () => {
      active = false
    }
  }, [loadServices])

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleImageSelection(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''

    if (!files.length) return

    const remaining = 6 - currentImages.length - selectedImages.length

    if (remaining <= 0) {
      setError(t('services.maximumPhotos'))
      return
    }

    const validFiles = files.filter((file) => {
      if (!file.type.startsWith('image/')) {
        setError(t('services.notImage', { name: file.name }))
        return false
      }

      if (file.size > 10 * 1024 * 1024) {
        setError(t('services.imageTooLarge', { name: file.name }))
        return false
      }

      return true
    })

    if (validFiles.length > remaining) {
      setError(t('services.tooManyPhotos', { remaining }))
    } else {
      setError('')
    }

    const acceptedFiles = validFiles.slice(0, remaining)

    const previews = await Promise.all(
      acceptedFiles.map((file) => new Promise((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve({ file, preview: reader.result })
        reader.onerror = () => resolve(null)
        reader.readAsDataURL(file)
      }))
    )

    setSelectedImages((current) => [
      ...current,
      ...previews.filter(Boolean),
    ])
  }

  function removeSelectedImage(index) {
    setSelectedImages((current) =>
      current.filter((_, imageIndex) => imageIndex !== index)
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')

    const isEditing = Boolean(editingId)
    const successMessage = isEditing
      ? t('services.updated')
      : t('services.published')

    try {
      const payload = {
        ...form,
        price: form.price === '' ? null : Number(form.price),
        salary: form.salary === '' ? null : Number(form.salary),
        skills: form.skills
          .split(',')
          .map((skill) => skill.trim())
          .filter(Boolean),
      }

      let serviceId = editingId

      if (isEditing) {
        const response = await api.put(`/services/${editingId}`, payload)
        serviceId = response.data.service?._id || editingId
      } else {
        const response = await api.post('/services', payload)
        serviceId = response.data.service?._id
      }

      let finalNotice = successMessage

      if (selectedImages.length > 0) {
        try {
          const imageData = new FormData()

          selectedImages.forEach(({ file }) => {
            imageData.append('images', file)
          })

          await api.post(`/services/${serviceId}/images`, imageData)
        } catch (imageError) {
          finalNotice += ` ${t('services.photoUploadFailed', { error: imageError.response?.data?.message || imageError.message })}`
        }
      }

      setNotice(finalNotice)
      setForm(emptyForm)
      setEditingId(null)
      setCurrentImages([])
      setSelectedImages([])
      setShowForm(false)
      setActiveTab('mine')
      setCurrentPage(1)

      try {
        const mineResponse = await api.get('/services/mine', {
          params: { page: 1, limit: 9 },
        })
        setServices(mineResponse.data.services || [])
        setPagination(mineResponse.data.pagination || { total: 0, page: 1, limit: 9, totalPages: 0 })
      } catch {
        setError(t('services.refreshFailed'))
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        (isEditing
          ? t('services.updateFailed')
          : t('services.publishFailed'))
      )
    } finally {
      setSubmitting(false)
    }
  }

  function startEdit(item) {
    setEditingId(item._id)
    setCurrentImages(Array.isArray(item.images) ? item.images : [])
    setSelectedImages([])
    setForm({
      type: item.type || 'service',
      title: item.title || '',
      description: item.description || '',
      category: item.category || '',
      location: item.location || '',
      phone: item.phone || item.owner?.phone || '',
      price: item.price == null ? '' : String(item.price),
      salary: item.salary == null ? '' : String(item.salary),
      experience: item.experience || '',
      skills: Array.isArray(item.skills) ? item.skills.join(', ') : '',
    })
    setShowForm(true)
    setNotice('')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setCurrentImages([])
    setSelectedImages([])
    setForm(emptyForm)
    setShowForm(false)
    setError('')
  }

  async function changeListingStatus(id, status) {
    setStatusUpdatingId(id)
    setError('')
    setNotice('')

    try {
      const response = await api.put(`/services/${id}`, { status })
      const updatedService = response.data.service

      setServices((current) =>
        current.map((item) =>
          item._id === id
            ? { ...item, status: updatedService?.status || status }
            : item
        )
      )

      setNotice(t('services.statusUpdated'))
    } catch (err) {
      setError(
        err.response?.data?.message ||
        t('services.statusFailed')
      )
    } finally {
      setStatusUpdatingId(null)
    }
  }

  async function deleteListing(id) {
    const confirmed = window.confirm(
      t('services.confirmDelete')
    )

    if (!confirmed) return

    try {
      await api.delete(`/services/${id}`)
      setNotice(t('services.deleted'))
      await loadServices()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        t('services.deleteFailed')
      )
    }
  }

  function logout() {
    clearSession()
    navigate('/login', { replace: true })
  }

  function getOwnerName(owner) {
    if (!owner) return t('services.provider')
    return [owner.firstName, owner.lastName].filter(Boolean).join(' ') ||
      t('services.provider')
  }

  function getTypeLabel(type) {
    if (type === 'job') return t('services.typeJob')
    if (type === 'professional') return t('services.typeProfessional')
    return t('services.typeService')
  }

  return (
    <main className="services-page">
      <header className="services-header">
        <Link to="/marketplace" className="services-brand">
          <span className="services-brand-icon">N</span>
          <span>
            <strong>NR Nexus</strong>
            <small>Chat. Share. Trade together.</small>
          </span>
        </Link>

        <nav className="services-nav">
          <Link to="/marketplace">{t('services.header.marketplace')}</Link>
          <Link to="/messages">{t('services.header.messages')}</Link>
          <Link to="/favorites">{t('services.header.favorites')}</Link>
          <Link to="/my-orders">{t('services.header.orders')}</Link>
          <Link className="services-nav-active" to="/services">{t('nav.services')}</Link>
        </nav>

        <details className="nr-language-menu services-language-menu">
          <summary aria-label={t('language')}>
            <span>{t('language')}</span>
            <span className="nr-language-menu-dots" aria-hidden="true">⋮</span>
          </summary>
          <div className="nr-language-menu-options" role="group" aria-label={t('language')}>
            {[
              { code: 'en', label: 'English' },
              { code: 'rw', label: 'Kinyarwanda' },
              { code: 'fr', label: 'Français' },
            ].map((language) => (
              <button
                key={language.code}
                type="button"
                className={(i18n.resolvedLanguage || i18n.language) === language.code ? 'active' : ''}
                aria-pressed={(i18n.resolvedLanguage || i18n.language) === language.code}
                onClick={(event) => {
                  i18n.changeLanguage(language.code)
                  event.currentTarget.closest('details').open = false
                }}
              >
                {language.label}
                {(i18n.resolvedLanguage || i18n.language) === language.code && (
                  <span aria-hidden="true">✓</span>
                )}
              </button>
            ))}
          </div>
        </details>
        <button className="services-logout" onClick={logout}>
          {t('services.header.signOut')}
        </button>
      </header>

      <section className="services-hero">
        <p className="services-eyebrow">{t('services.eyebrow')}</p>
        <h1>{t('services.heroTitle')}</h1>
        <p>
          {t('services.heroDescription')}
        </p>

        <button
          className="services-primary-button"
          onClick={() => {
            if (showForm && editingId) {
              cancelEdit()
            } else {
              setShowForm((current) => !current)
            }
          }}
        >
          {showForm ? t('services.closeForm') : t('services.post')}
        </button>
      </section>

      <section className="services-content">
        {notice && (
          <div className="services-notice" role="status">
            {notice}
          </div>
        )}

        {error && (
          <div className="services-error" role="alert">
            {error}
          </div>
        )}

        {showForm && (
          <form className="services-form" onSubmit={handleSubmit}>
            <div className="services-form-heading">
              <div>
                <h2>{editingId ? t('services.editTitle') : t('services.createTitle')}</h2>
                <p>
                  {editingId
                    ? t('services.editDescription')
                    : t('services.createDescription')}
                </p>
              </div>
            </div>

            <div className="services-form-grid">
              <label>
                {t('services.listingType')}
                <select
                  name="type"
                  value={form.type}
                  onChange={updateForm}
                  required
                >
                  <option value="service">{t('services.offerService')}</option>
                  <option value="job">{t('services.postJob')}</option>
                  <option value="professional">{t('services.professionalProfile')}</option>
                </select>
              </label>

              <label>
                {t('services.title')}
                <input
                  name="title"
                  value={form.title}
                  onChange={updateForm}
                  placeholder={t('services.titlePlaceholder')}
                  maxLength={120}
                  required
                />
              </label>

              <label>
                {t('services.category')}
                <select
                  name="category"
                  value={form.category}
                  onChange={updateForm}
                  required
                >
                  <option value="">{t('services.chooseCategory')}</option>
                  {categories.map((item) => (
                    <option key={item} value={item.toLowerCase()}>{categoryLabel(item)}</option>
                  ))}
                </select>
              </label>

              <label>
                {t('services.location')}
                <input
                  name="location"
                  value={form.location}
                  onChange={updateForm}
                  placeholder={t('services.locationPlaceholder')}
                  maxLength={120}
                  required
                />
              </label>

              <label>
                {t('services.phone')}
                <input
                  name="phone"
                  value={form.phone}
                  onChange={updateForm}
                  placeholder={t('services.phonePlaceholder')}
                />
              </label>

              {form.type === 'job' ? (
                <label>
                  {t('services.salary')}
                  <input
                    name="salary"
                    type="number"
                    min="0"
                    value={form.salary}
                    onChange={updateForm}
                    placeholder={t('services.expectedSalary')}
                  />
                </label>
              ) : (
                <label>
                  {t('services.price')}
                  <input
                    name="price"
                    type="number"
                    min="0"
                    value={form.price}
                    onChange={updateForm}
                    placeholder={t('services.servicePrice')}
                  />
                </label>
              )}

              <label>
                {t('services.experience')}
                <input
                  name="experience"
                  value={form.experience}
                  onChange={updateForm}
                  placeholder={t('services.experiencePlaceholder')}
                />
              </label>

              <label>
                {t('services.skills')}
                <input
                  name="skills"
                  value={form.skills}
                  onChange={updateForm}
                  placeholder={t('services.skillsPlaceholder')}
                />
              </label>
            </div>

            <label className="services-description-label">
              {t('services.description')}
              <textarea
                name="description"
                value={form.description}
                onChange={updateForm}
                placeholder={t('services.descriptionPlaceholder')}
                rows={5}
                maxLength={3000}
                required
              />
            </label>

            <div className="service-photo-upload">
              <label htmlFor="service-photos">
                {t('services.photos')}
              </label>
              <input
                id="service-photos"
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageSelection}
                disabled={currentImages.length + selectedImages.length >= 6}
              />
              <small>
                {t('services.photosSelected', { count: currentImages.length + selectedImages.length })}
              </small>

              {currentImages.length > 0 && (
                <div className="service-photo-preview">
                  {currentImages.map((image, index) => (
                    <div className="service-photo-preview-item" key={`existing-${index}`}>
                      <img src={image} alt={`Existing service photo ${index + 1}`} />
                      <span>{t('services.saved')}</span>
                    </div>
                  ))}
                </div>
              )}

              {selectedImages.length > 0 && (
                <div className="service-photo-preview">
                  {selectedImages.map((image, index) => (
                    <div className="service-photo-preview-item" key={`selected-${index}`}>
                      <img src={image.preview} alt={`Selected photo ${index + 1}`} />
                      <button
                        type="button"
                        onClick={() => removeSelectedImage(index)}
                        disabled={submitting}
                        aria-label={`Remove selected photo ${index + 1}`}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="services-form-actions">
              <button
                className="services-primary-button"
                type="submit"
                disabled={submitting}
              >
                {submitting
                  ? (editingId ? t('services.saving') : t('services.publishing'))
                  : (editingId ? t('services.saveChanges') : t('services.publishListing'))}
              </button>

              {editingId && (
                <button
                  className="services-secondary-button"
                  type="button"
                  onClick={cancelEdit}
                  disabled={submitting}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        )}

        <div className="services-section-heading">
          <div>
            <p className="services-eyebrow">{t('services.exploreEyebrow')}</p>
            <h2>{t('services.jobsServices')}</h2>
          </div>
          <span>{pagination.total} {t('services.listingsCount')}</span>
        </div>

        <div className="services-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              className={activeTab === tab.value ? 'active' : ''}
              onClick={() => {
                setCurrentPage(1)
                setActiveTab(tab.value)
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab !== 'mine' && (
          <div className="services-filters">
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setCurrentPage(1)
                setSearch(event.target.value)
              }}
              placeholder={t('services.searchPlaceholder')}
              aria-label={t('services.searchLabel')}
            />

            <input
              type="search"
              value={location}
              onChange={(event) => {
                setCurrentPage(1)
                setLocation(event.target.value)
              }}
              placeholder={t('services.locationFilter')}
              aria-label={t('services.locationLabel')}
            />

            <select
              value={category}
              onChange={(event) => {
                setCurrentPage(1)
                setCategory(event.target.value)
              }}
              aria-label={t('services.categoryFilter')}
            >
              <option value="">{t('services.allCategories')}</option>
              {categories.map((item) => (
                <option key={item} value={item.toLowerCase()}>{categoryLabel(item)}</option>
              ))}
            </select>
          </div>
        )}

        {loading ? (
          <div className="services-empty">{t('services.loading')}</div>
        ) : services.length === 0 ? (
          <div className="services-empty">
            <span className="services-empty-icon">⌕</span>
            <h3>{t('services.noListings')}</h3>
            <p>
              {activeTab === 'mine'
                ? t('services.mineEmpty')
                : t('services.searchEmpty')}
            </p>
            <button
              className="services-secondary-button"
              onClick={() => setShowForm(true)}
            >
              {t('services.createListing')}
            </button>
          </div>
        ) : (
          <div className="services-grid">
            {services.map((item) => (
              <article className="service-card" key={item._id}>
                <div className="service-card-top">
                  <span className={`service-type service-type-${item.type}`}>
                    {getTypeLabel(item.type)}
                  </span>
                  <span className="service-date">
                    {item.createdAt
                      ? new Date(item.createdAt).toLocaleDateString()
                      : ''}
                  </span>
                </div>

                <span className={`service-status service-status-${item.status || 'active'}`}>
                  {item.status === 'closed'
                    ? t('services.closed')
                    : item.status === 'hidden'
                      ? t('services.hidden')
                      : t('services.active')}
                </span>

                {Array.isArray(item.images) && item.images.length > 0 && (
                  <div className="service-card-images">
                    {item.images.map((image, index) => (
                      <img
                        key={`${item._id}-photo-${index}`}
                        src={image}
                        alt={`${item.title} photo ${index + 1}`}
                        loading="lazy"
                      />
                    ))}
                  </div>
                )}

                <h3>{item.title}</h3>
                <p className="service-category">{item.category}</p>
                <p className="service-description">{item.description}</p>

                {item.skills?.length > 0 && (
                  <div className="service-skills">
                    {item.skills.map((skill, index) => (
                      <span key={`${skill}-${index}`}>{skill}</span>
                    ))}
                  </div>
                )}

                <div className="service-details">
                  <span>📍 {item.location}</span>
                  {item.type === 'job' && item.salary != null && (
                    <strong>{t('services.salaryLabel')} {Number(item.salary).toLocaleString()} RWF</strong>
                  )}
                  {item.type !== 'job' && item.price != null && (
                    <strong>{Number(item.price).toLocaleString()} RWF</strong>
                  )}
                  {item.experience && <span>{t('services.experience')}: {item.experience}</span>}
                </div>

                <div className="service-owner">
                  <span>{getOwnerName(item.owner)}</span>
                  {item.owner?.phone && <small>{item.owner.phone}</small>}
                </div>

                <div className="service-card-actions">
                  <Link
                    to={`/services/${item._id}`}
                    className="service-contact-button service-details-button"
                  >
                    {t('services.viewDetails')}
                  </Link>

                  {item.owner?._id && (
                    <Link
                      to={`/messages?seller=${item.owner._id}`}
                      className="service-contact-button"
                    >
                      {t('services.contact')}
                    </Link>
                  )}

                  {activeTab === 'mine' && (
                    <>
                      <label className="service-status-control">
                        <span>{t('services.listingStatus')}</span>
                        <select
                          value={item.status || 'active'}
                          disabled={statusUpdatingId === item._id}
                          onChange={(event) =>
                            changeListingStatus(item._id, event.target.value)
                          }
                          aria-label={`Change status for ${item.title}`}
                        >
                          <option value="active">Active</option>
                          <option value="closed">Closed</option>
                          <option value="hidden">Hidden</option>
                        </select>
                      </label>

                      <button
                        className="service-edit-button"
                        onClick={() => startEdit(item)}
                      >
                        Edit
                      </button>
                      <button
                        className="service-delete-button"
                        onClick={() => deleteListing(item._id)}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && pagination.total > 0 && (
          <div className="services-pagination">
            <span className="services-pagination-info">
              Showing {Math.min(pagination.total, (pagination.page - 1) * pagination.limit + 1)}–{Math.min(pagination.total, pagination.page * pagination.limit)} of {pagination.total} {t('services.listingsCount')}
            </span>
            {pagination.totalPages > 1 && (
              <div className="services-pagination-controls">
                <button type="button" disabled={currentPage <= 1 || loading}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>
                  {t('services.previous')}
                </button>
                <span>{t('services.page', { page: pagination.page, total: pagination.totalPages })}</span>
                <button type="button" disabled={currentPage >= pagination.totalPages || loading}
                  onClick={() => setCurrentPage((page) => Math.min(pagination.totalPages, page + 1))}>
                  {t('services.next')}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  )
}

export default Services
