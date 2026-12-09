import { useState, useEffect, useRef } from 'react'
import { contenidoService } from '../services/contenido'
import { useFeedback } from './feedbackContext.js'
import { getApiError } from '../lib/errors'

const typeLabels = { noticia: 'Noticia', comunicado: 'Comunicado', ficha: 'Ficha de Destino' }

export default function CentroDifusion({ regionId = null, regionName = 'Visión Nacional' }) {
  const { toast, confirm } = useFeedback()
  const loadErrorRef = useRef(false)
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null)
  const [filterType, setFilterType] = useState('todas')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ titulo: '', contenido: '', tipo: 'noticia', published: true })
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)

  useEffect(() => {
    setLoading(true)
    const params = { page, limit: 10 }
    if (search) params.search = search
    if (filterType !== 'todas') params.type = filterType
    contenidoService.getInstitucional(params)
      .then((res) => {
        // Lista vacía = sin resultados reales. Nunca se pintan datos ficticios.
        const data = res.contenidos || []
        setPosts(data)
        setTotalItems(res.meta?.total ?? data.length)
        setTotalPages(Math.max(1, Math.ceil((res.meta?.total ?? data.length) / 10)))
        loadErrorRef.current = false
        setLoading(false)
      })
      .catch(() => {
        if (!loadErrorRef.current) {
          loadErrorRef.current = true
          toast.error('No se pudo cargar la información desde el servidor. Verifica tu conexión e intenta de nuevo.', { title: 'Error de conexión' })
        }
        setPosts([])
        setTotalItems(0)
        setTotalPages(1)
        setLoading(false)
      })
  }, [page, search, filterType])

  const openForm = (post = null) => {
    if (post) {
      setEditing(post.id)
      setForm({ titulo: post.titulo, contenido: post.descripcion || '', tipo: post.tipo || 'noticia', published: true })
    } else {
      setEditing(null)
      setForm({ titulo: '', contenido: '', tipo: 'noticia', published: true })
    }
    setShowForm(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.titulo.trim() || !form.contenido.trim()) {
      toast.warning('El título y el contenido de la publicación son obligatorios.')
      return
    }
    try {
      const payload = { titulo: form.titulo, descripcion: form.contenido, tipo: form.tipo }
      if (editing) {
        await contenidoService.updateInstitucional(editing, payload)
      } else {
        await contenidoService.createInstitucional(payload)
      }
      toast.success(
        editing
          ? `La publicación «${form.titulo}» fue actualizada correctamente.`
          : `La publicación «${form.titulo}» fue creada correctamente.`,
        { title: editing ? 'Publicación actualizada' : 'Publicación creada' },
      )
      const res = await contenidoService.getInstitucional()
      setPosts(res.contenidos || [])
      setShowForm(false)
      setEditing(null)
    } catch (err) {
      toast.error(getApiError(err, 'No se pudo guardar la publicación. Intenta de nuevo.'))
    }
  }

  const handleDelete = async (post) => {
    const ok = await confirm({
      title: 'Eliminar publicación',
      message: `¿Seguro que deseas enviar a la papelera la publicación «${post.titulo}»? Un administrador podrá restaurarla.`,
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await contenidoService.deleteInstitucional(post.id)
      setPosts(prev => prev.filter(p => p.id !== post.id))
      toast.success(`La publicación «${post.titulo}» fue enviada a la papelera.`, { title: 'Publicación eliminada' })
    } catch (err) {
      toast.error(getApiError(err, 'No se pudo eliminar la publicación. Intenta de nuevo.'))
    }
  }

  if (loading) {
    return <div className="module-container"><div className="module-empty">Cargando contenido…</div></div>
  }

  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h3 className="module-title">Centro de Difusión</h3>
          <p className="module-subtitle">Contenido institucional y fichas públicas - Contexto: {regionName}.</p>
        </div>
        <div className="module-header-actions">
          <input type="text" className="module-search" placeholder="Buscar contenido..." value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} />
          <select className="module-filter-select" value={filterType} onChange={e => { setFilterType(e.target.value); setPage(1) }}>
            <option value="todas">Todo</option>
            <option value="noticia">Noticias</option>
            <option value="comunicado">Comunicados</option>
            <option value="ficha">Fichas de Destino</option>
          </select>
          <button className="btn-module-primary" onClick={() => openForm()}>+ Nueva Publicación</button>
        </div>
      </div>

      <div className="post-list">
        {posts.length === 0 ? (
          <div className="module-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="40" height="40" aria-hidden="true" style={{ opacity: 0.35, marginBottom: 8 }}>
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
            <p style={{ margin: 0, fontWeight: 600 }}>No se encontraron publicaciones</p>
            <p style={{ margin: '4px 0 0', fontSize: 13 }}>Prueba ajustando los filtros de búsqueda.</p>
          </div>
        ) : (
          posts.map(p => (
            <div key={p.id} className="post-card" onClick={() => setDetail(p)}>
              <div className="post-card-left">
                <span className={`post-type-badge ${p.tipo}`}>{typeLabels[p.tipo] || p.tipo}</span>
                <div className="post-card-info">
                  <h4 className="post-card-title">{p.titulo}</h4>
                  <p className="post-card-excerpt">{(p.descripcion || '').slice(0, 120)}...</p>
                  <span className="post-card-date">{p.fecha ? new Date(p.fecha).toLocaleDateString('es-ES') : ''}</span>
                </div>
              </div>
              <div className="post-card-actions">
                <button className="btn-icon-sm" onClick={(e) => { e.stopPropagation(); openForm(p) }} title="Editar">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                </button>
                <button className="btn-icon-sm btn-icon-danger" onClick={(e) => { e.stopPropagation(); handleDelete(p) }} title="Eliminar">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="table-pagination-footer">
          <span className="pagination-info">Página {page} de {totalPages} ({totalItems} registros)</span>
          <div className="pagination-controls">
            <button className="btn-page-arrow" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} title="Anterior"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg></button>
            {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => i + 1).map(p => (
              <button key={p} className={`btn-page-num ${p === page ? 'active' : ''}`} onClick={() => setPage(p)}>{p}</button>
            ))}
            <button className="btn-page-arrow" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} title="Siguiente"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg></button>
          </div>
        </div>
      )}

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-content modal-form-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editing ? 'Editar Publicación' : 'Nueva Publicación'}</h3>
              <button className="modal-close-btn" onClick={() => setShowForm(false)}>&times;</button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-modal-group flex-1">
                    <label>Título *</label>
                    <input type="text" className="form-modal-input" value={form.titulo} onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))} required />
                  </div>
                  <div className="form-modal-group" style={{ minWidth: '140px' }}>
                    <label>Tipo</label>
                    <select className="form-modal-select" value={form.tipo} onChange={e => setForm(p => ({ ...p, tipo: e.target.value }))}>
                      <option value="noticia">Noticia</option>
                      <option value="comunicado">Comunicado</option>
                      <option value="ficha">Ficha de Destino</option>
                    </select>
                  </div>
                </div>
                <div className="form-modal-group">
                  <label>Contenido *</label>
                  <textarea className="form-modal-textarea" rows="5" value={form.contenido} onChange={e => setForm(p => ({ ...p, contenido: e.target.value }))} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="submit" className="btn-modal-action approve">{editing ? 'Actualizar' : 'Guardar'}</button>
                <button type="button" className="btn-modal-action cancel" onClick={() => setShowForm(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div className="modal-overlay" onClick={() => setDetail(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{detail.titulo}</h3>
              <button className="modal-close-btn" onClick={() => setDetail(null)}>&times;</button>
            </div>
            <div className="modal-body">
              <p><span className={`post-type-badge ${detail.tipo}`}>{typeLabels[detail.tipo] || detail.tipo}</span></p>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{detail.descripcion}</p>
              <div className="modal-details-card" style={{ marginTop: '16px' }}>
                <div className="detail-row"><span className="detail-label">Fecha:</span><span className="detail-value">{detail.fecha ? new Date(detail.fecha).toLocaleDateString('es-ES') : ''}</span></div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="modal-action-btn" onClick={() => setDetail(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
