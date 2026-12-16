import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import api from '../api'
import './NexusTV.css'

const categories = [
  { value: 'all', label: 'All videos' },
  { value: 'movies', label: 'Movies' },
  { value: 'education', label: 'Education' },
  { value: 'music', label: 'Music' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'documentary', label: 'Documentary' },
  { value: 'sports', label: 'Sports' },
  { value: 'news', label: 'News' },
  { value: 'other', label: 'Other' },
]

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function uploadCloudinaryChunk({ url, formData, start, end, total, uploadId, onProgress, t }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()

    xhr.open('POST', url)
    xhr.setRequestHeader('X-Unique-Upload-Id', uploadId)
    xhr.setRequestHeader('Content-Range', `bytes ${start}-${end - 1}/${total}`)

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded)
      }
    })

    xhr.onload = () => {
      let response

      try {
        response = JSON.parse(xhr.responseText)
      } catch {
        reject(new Error(t('nexusTV.upload.unreadableResponse')))
        return
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(
          response.error?.message ||
          t('nexusTV.upload.httpFailed', { status: xhr.status })
        ))
        return
      }

      resolve(response)
    }

    xhr.onerror = () => reject(new Error(
      t('nexusTV.upload.networkError')
    ))

    xhr.onabort = () => reject(new Error(t('nexusTV.upload.cancelled')))

    xhr.send(formData)
  })
}

function NexusTV() {
  const { t, i18n } = useTranslation()
  const [videos, setVideos] = useState([])
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ totalPages: 1, total: 0 })
  const [myVideos, setMyVideos] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [uploadCategory, setUploadCategory] = useState('entertainment')
  const [allowDownload, setAllowDownload] = useState(false)
  const [videoFile, setVideoFile] = useState(null)
  const [showUpload, setShowUpload] = useState(false)
  const searchRef = useRef(search)

  useEffect(() => {
    searchRef.current = search
  }, [search])

  const loadVideos = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const endpoint = myVideos ? '/videos/mine' : '/videos'
      const response = await api.get(endpoint, {
        params: {
          page,
          limit: 12,
          ...(myVideos || category === 'all' ? {} : { category }),
          ...(searchRef.current.trim() ? { search: searchRef.current.trim() } : {}),
        },
      })
      setVideos(response.data.videos || [])
      setPagination(response.data.pagination || { totalPages: 1, total: 0 })
    } catch (err) {
      setError(err.response?.data?.message || t('nexusTV.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [page, category, myVideos, t])

  useEffect(() => {
    let active = true

    Promise.resolve().then(() => {
      if (active) {
        loadVideos()
      }
    })

    return () => {
      active = false
    }
  }, [loadVideos])

  async function handleSearch(event) {
    event.preventDefault()
    setPage(1)
    await loadVideos()
  }

  async function handleUpload(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setUploadProgress(0)

    if (!localStorage.getItem('token')) {
      setError(t('nexusTV.upload.signInRequired'))
      return
    }

    if (!videoFile) {
      setError(t('nexusTV.upload.selectFile'))
      return
    }

    if (!title.trim()) {
      setError(t('nexusTV.upload.enterTitle'))
      return
    }

    setUploading(true)

    try {
      // Request a short-lived signature for this user's Cloudinary folder.
      const signatureResponse = await api.post('/videos/upload/sign')
      const upload = signatureResponse.data.upload

      if (!upload?.cloudName || !upload?.apiKey || !upload?.signature) {
        throw new Error(t('nexusTV.upload.incompleteCredentials'))
      }

      if (videoFile.size <= 0 || videoFile.size > upload.maxVideoBytes) {
        throw new Error(
          t('nexusTV.upload.fileLimit', { fileSize: formatFileSize(videoFile.size), limit: formatFileSize(upload.maxVideoBytes) })
        )
      }

      const chunkSize = Number(upload.chunkSize)

      if (!Number.isSafeInteger(chunkSize) || chunkSize < 5 * 1024 * 1024) {
        throw new Error(t('nexusTV.upload.invalidChunkSize'))
      }

      const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(upload.cloudName)}/video/upload`
      const totalChunks = Math.ceil(videoFile.size / chunkSize)
      let completedBytes = 0
      let finalCloudinaryResponse = null

      for (let index = 0; index < totalChunks; index += 1) {
        const start = index * chunkSize
        const end = Math.min(start + chunkSize, videoFile.size)
        const chunk = videoFile.slice(start, end)

        const formData = new FormData()
        formData.append('file', chunk, videoFile.name)
        formData.append('api_key', upload.apiKey)
        formData.append('timestamp', String(upload.timestamp))
        formData.append('public_id', upload.publicId)
        formData.append('signature', upload.signature)

        setMessage(t('nexusTV.upload.chunkProgress', { current: index + 1, total: totalChunks }))

        const cloudinaryResponse = await uploadCloudinaryChunk({
          url: uploadUrl,
          formData,
          start,
          end,
          total: videoFile.size,
          uploadId: upload.uploadId,
          t,
          onProgress: (loaded) => {
            const overallProgress = Math.min(
              99,
              Math.round(((completedBytes + loaded) / videoFile.size) * 100)
            )
            setUploadProgress(overallProgress)
          },
        })

        completedBytes += chunk.size
        finalCloudinaryResponse = cloudinaryResponse
        setUploadProgress(Math.min(
          99,
          Math.round((completedBytes / videoFile.size) * 100)
        ))
      }

      if (
        finalCloudinaryResponse?.public_id !== upload.publicId ||
        finalCloudinaryResponse?.resource_type !== 'video' ||
        !finalCloudinaryResponse?.secure_url ||
        Number(finalCloudinaryResponse?.bytes) !== videoFile.size
      ) {
        throw new Error(t('nexusTV.upload.incompleteUpload'))
      }

      setMessage(t('nexusTV.upload.publishing'))

      await api.post('/videos/upload/finalize', {
        publicId: upload.publicId,
        expectedBytes: videoFile.size,
        title: title.trim(),
        description,
        category: uploadCategory,
        allowDownload,
      })

      setUploadProgress(100)
      setMessage(t('nexusTV.upload.success'))
      setTitle('')
      setDescription('')
      setVideoFile(null)
      setAllowDownload(false)
      setShowUpload(false)
      setMyVideos(false)
      setCategory('all')
      setSearch('')
      setPage(1)
      await loadVideos()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        t('nexusTV.upload.failed')
      )
    } finally {
      setUploading(false)
    }
  }

  async function toggleVideoDownloads(video) {
    setError('')
    setMessage('')

    try {
      const response = await api.put(`/videos/${video._id}`, {
        allowDownload: !video.allowDownload,
      })

      const updatedVideo = response.data.video

      setVideos((current) =>
        current.map((item) =>
          item._id === updatedVideo._id ? updatedVideo : item
        )
      )

      setMessage(
        updatedVideo.allowDownload
          ? t('nexusTV.downloads.enabledMessage')
          : t('nexusTV.downloads.disabledMessage')
      )
    } catch (err) {
      setError(
        err.response?.data?.message ||
        t('nexusTV.downloads.updateFailed')
      )
    }
  }

  return (
    <main className="nexus-tv-page">
      <header className="tv-header">
        <Link to="/marketplace" className="tv-brand">NR Nexus</Link>
        <nav>
          <Link to="/marketplace">{t('nexusTV.nav.marketplace')}</Link>
          <Link to="/services">{t('nexusTV.nav.services')}</Link>
          <Link to="/messages">{t('nexusTV.nav.messages')}</Link>
          <details className="nr-language-menu tv-language-menu">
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
        </nav>
      </header>

      <section className="tv-hero">
        <p className="tv-eyebrow">{t('nexusTV.eyebrow')}</p>
        <h1>NEXUS TV</h1>
        <p>{t('nexusTV.heroDescription')}</p>
        <button type="button" onClick={() => setShowUpload(!showUpload)}>
          {showUpload ? t('nexusTV.closeUpload') : `+ ${t('nexusTV.uploadVideo')}`}
        </button>
      </section>

      <section className="tv-content">
        {showUpload && (
          <form className="tv-upload-form" onSubmit={handleUpload}>
            <h2>{t('nexusTV.upload.heading')}</h2>
            <label>
              {t('nexusTV.upload.titleLabel')}
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} required />
            </label>
            <label>
              {t('nexusTV.upload.descriptionLabel')}
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} rows={4} />
            </label>
            <label>
              {t('nexusTV.upload.categoryLabel')}
              <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
                {categories.filter((item) => item.value !== 'all').map((item) => (
                  <option key={item.value} value={item.value}>{t(`nexusTV.categories.${item.value}`)}</option>
                ))}
              </select>
            </label>
            <label>
              {t('nexusTV.upload.fileLabel')}
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/x-msvideo"
                onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                required
              />
            </label>
            {videoFile && (
              <p className="tv-selected-file">
                {t('nexusTV.upload.selectedFile')}: {videoFile.name} ({formatFileSize(videoFile.size)})
              </p>
            )}
            {uploading && (
              <div className="tv-upload-progress" aria-live="polite">
                <div className="tv-upload-progress-heading">
                  <span>{t('nexusTV.upload.progress')}</span>
                  <strong>{uploadProgress}%</strong>
                </div>
                <progress value={uploadProgress} max="100">
                  {uploadProgress}%
                </progress>
              </div>
            )}
            <label className="tv-download-check">
              <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} />
              {t('nexusTV.upload.allowDownloads')}
            </label>
            <p className="tv-upload-note">{t('nexusTV.upload.permissionNote')}</p>
            <button type="submit" disabled={uploading}>
              {uploading ? `${t('nexusTV.upload.uploading')}… ${uploadProgress}%` : t('nexusTV.upload.publish')}
            </button>
          </form>
        )}

        {message && <p className="tv-success" role="status">{message}</p>}
        {error && <p className="tv-error" role="alert">{error}</p>}

        <div className="tv-toolbar">
          <div className="tv-tabs">
            <button className={!myVideos ? 'selected' : ''} onClick={() => { setMyVideos(false); setPage(1) }}>{t('nexusTV.explore')}</button>
            <button className={myVideos ? 'selected' : ''} onClick={() => { setMyVideos(true); setPage(1) }}>{t('nexusTV.myVideos')}</button>
          </div>
          <form className="tv-search" onSubmit={handleSearch}>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('nexusTV.searchPlaceholder')} />
            <button type="submit">{t('nexusTV.search')}</button>
          </form>
        </div>

        {!myVideos && (
          <div className="tv-categories">
            {categories.map((item) => (
              <button
                key={item.value}
                className={category === item.value ? 'selected' : ''}
                onClick={() => { setCategory(item.value); setPage(1) }}
              >
                {t(`nexusTV.categories.${item.value}`)}
              </button>
            ))}
          </div>
        )}

        <div className="tv-section-title">
          <h2>{myVideos ? t('nexusTV.myVideos') : t('nexusTV.exploreVideos')}</h2>
          <span>{t('nexusTV.videoCount', { count: pagination.total || 0 })}</span>
        </div>

        {loading ? (
          <p className="tv-empty">{t('nexusTV.loading')}</p>
        ) : videos.length === 0 ? (
          <p className="tv-empty">{t('nexusTV.noVideos')}</p>
        ) : (
          <div className="tv-grid">
            {videos.map((video) => (
              <article className="tv-card" key={video._id}>
                <Link to={`/tv/${video._id}`} className="tv-card-media">
                  {video.thumbnailUrl ? (
                    <img src={video.thumbnailUrl} alt={video.title} />
                  ) : (
                    <video src={video.videoUrl} preload="metadata" muted />
                  )}
                  <span className="tv-play-mark">▶</span>
                </Link>
                <div className="tv-card-info">
                  <span className="tv-card-category">{video.category}</span>
                  <h3><Link to={`/tv/${video._id}`}>{video.title}</Link></h3>
                  <p>{video.owner?.firstName || ''} {video.owner?.lastName || ''}</p>
                  <small>{t('nexusTV.views', { count: video.views || 0 })} · {new Date(video.createdAt).toLocaleDateString(i18n.resolvedLanguage || i18n.language)}</small>
                  {myVideos && (
                    <>
                      <span className={`tv-status ${video.status}`}>{t(`nexusTV.status.${video.status}`, { defaultValue: video.status })}</span>
                      <p className="tv-download-permission">
                         {t('nexusTV.downloads.label')}: {video.allowDownload ? t('nexusTV.downloads.enabled') : t('nexusTV.downloads.disabled')}
                      </p>
                      <button
                        type="button"
                        className="tv-download-toggle"
                        onClick={() => toggleVideoDownloads(video)}
                      >
                        {video.allowDownload ? t('nexusTV.downloads.disable') : t('nexusTV.downloads.enable')}
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="tv-pagination">
            <button disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{t('nexusTV.previous')}</button>
            <span>{t('nexusTV.page', { current: page, total: pagination.totalPages })}</span>
            <button disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>{t('nexusTV.next')}</button>
          </div>
        )}
      </section>
    </main>
  )
}

export default NexusTV
