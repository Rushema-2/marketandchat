import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../api'
import './ServiceDetails.css'

export default function ServiceDetails() {
  const { id } = useParams()
  const [service, setService] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadService() {
      setLoading(true)
      setError('')

      try {
        const { data } = await api.get(`/services/${id}`)
        if (!cancelled) setService(data.service || null)
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Could not load this listing.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadService()
    return () => {
      cancelled = true
    }
  }, [id])

  const ownerName = service?.owner
    ? [service.owner.firstName, service.owner.lastName].filter(Boolean).join(' ')
    : ''

  const price = service?.price != null
    ? Number(service.price).toLocaleString()
    : null

  const salary = service?.salary != null
    ? Number(service.salary).toLocaleString()
    : null

  const skills = Array.isArray(service?.skills)
    ? service.skills
    : typeof service?.skills === 'string'
      ? service.skills.split(',').map((skill) => skill.trim()).filter(Boolean)
      : []

  return (
    <main className="service-details-page">
      <header className="service-details-header">
        <Link className="service-details-brand" to="/marketplace">
          <img src="/nr-nexus-logo.png" alt="NR Nexus logo" />
          <span>
            <strong>NR Nexus</strong>
            <small>Chat. Share. Trade together.</small>
          </span>
        </Link>

        <nav className="service-details-nav">
          <Link to="/services">Explore services</Link>
          <Link className="service-details-back" to="/marketplace">
            Back to Marketplace
          </Link>
        </nav>
      </header>

      <div className="service-details-content">
        <div className="service-details-breadcrumb">
          <Link to="/services">Services & Jobs</Link>
          <span>/</span>
          <span>Listing details</span>
        </div>

        {loading ? (
          <div className="service-details-message">
            <span className="service-details-loader" />
            <p>Loading service details...</p>
          </div>
        ) : error || !service ? (
          <div className="service-details-message" role="alert">
            <span className="service-details-message-icon">!</span>
            <h2>Listing unavailable</h2>
            <p>{error || 'This listing could not be found.'}</p>
            <Link className="service-details-primary-button" to="/services">
              Browse services
            </Link>
          </div>
        ) : (
          <>
            <section className="service-details-hero">
              <div>
                <span className="service-details-category">
                  {service.category || 'Other'}
                </span>
                <p className="service-details-type">
                  {(service.type || 'listing').replace(/-/g, ' ')}
                </p>
                <h1>{service.title}</h1>
                <p className="service-details-location">
                  <span aria-hidden="true">📍</span>
                  {service.location || 'Location not specified'}
                </p>
              </div>
              <div className="service-details-hero-mark" aria-hidden="true">
                <span>NR</span>
                <small>NEXUS</small>
              </div>
            </section>

            <div className="service-details-layout">
              <div className="service-details-main">
                <section className="service-details-stats">
                  {(price !== null || salary !== null) && (
                    <article className="service-stat-card">
                      <span className="service-stat-icon">💰</span>
                      <div>
                        <small>{salary !== null ? 'Salary' : 'Price'}</small>
                        <strong>{salary ?? price} RWF</strong>
                      </div>
                    </article>
                  )}

                  {service.experience != null && service.experience !== '' && (
                    <article className="service-stat-card">
                      <span className="service-stat-icon">✦</span>
                      <div>
                        <small>Experience</small>
                        <strong>{service.experience}</strong>
                      </div>
                    </article>
                  )}

                  <article className="service-stat-card">
                    <span className="service-stat-icon">📍</span>
                    <div>
                      <small>Location</small>
                      <strong>{service.location || 'Not specified'}</strong>
                    </div>
                  </article>
                </section>

                <section className="service-details-panel">
                  <div className="service-details-section-heading">
                    <span className="service-details-heading-icon">▤</span>
                    <div>
                      <h2>About this listing</h2>
                      <p>Learn more about this opportunity</p>
                    </div>
                  </div>
                  <p className="service-details-description">
                    {service.description || 'No description provided.'}
                  </p>
                </section>

                <section className="service-details-panel">
                  <div className="service-details-section-heading">
                    <span className="service-details-heading-icon">✧</span>
                    <div>
                      <h2>Skills and requirements</h2>
                      <p>Skills related to this listing</p>
                    </div>
                  </div>

                  {skills.length > 0 ? (
                    <div className="service-details-skills">
                      {skills.map((skill, index) => (
                        <span key={`${skill}-${index}`}>{skill}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="service-details-muted">
                      No specific skills or requirements listed.
                    </p>
                  )}
                </section>
              </div>

              <aside className="service-details-sidebar">
                <section className="service-details-owner-card">
                  <div className="service-owner-top">
                    <span className="service-owner-avatar">
                      {(ownerName || 'N').charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <small>LISTING OWNER</small>
                      <h2>{ownerName || 'NR Nexus member'}</h2>
                    </div>
                  </div>

                  <div className="service-owner-divider" />

                  {service.owner?.phone && (
                    <div className="service-owner-contact">
                      <span>☎</span>
                      <div>
                        <small>Phone number</small>
                        <strong>{service.owner.phone}</strong>
                      </div>
                    </div>
                  )}

                  <p className="service-owner-note">
                    Interested in this listing? Contact the owner directly
                    through NR Nexus.
                  </p>

                  {service.owner?._id ? (
                    <Link
                      className="service-details-primary-button"
                      to={`/messages?seller=${service.owner._id}`}
                    >
                      Contact listing owner
                      <span aria-hidden="true">→</span>
                    </Link>
                  ) : (
                    <p className="service-details-muted">
                      Owner contact is currently unavailable.
                    </p>
                  )}
                </section>

                <div className="service-details-trust-note">
                  <span>✓</span>
                  <p>Connect, discover and grow together with NR Nexus.</p>
                </div>
              </aside>
            </div>
          </>
        )}
      </div>

      <footer className="service-details-footer">
        <span>© {new Date().getFullYear()} NR Nexus</span>
        <span>Chat. Share. Trade together.</span>
      </footer>
    </main>
  )
}
