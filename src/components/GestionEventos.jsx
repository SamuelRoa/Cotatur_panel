import { useState, useEffect, useRef } from 'react'
import { eventosService } from '../services/eventos'
import { destinosService } from '../services/destinos'
import { geoService } from '../services/geo'
import { useFeedback } from './feedbackContext.js'
import { generarReportePdf, traerTodo, usuarioActual } from '../lib/reportes.js'
import { getApiError } from '../lib/errors'
import BtnReporte from './BtnReporte.jsx'

const eventTypes = ['Cultural', 'Feria', 'Gastronómico', 'Deportivo', 'Religioso', 'Musical']
const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

function getMonthEvents(events, monthIndex) {
  return events.filter(e => {
    const d = new Date(e.date)
    return d.getMonth() === monthIndex
  })
}

export default function GestionEventos({ regionId = null, regionName = 'Visión Nacional' }) {
  const { toast, confirm } = useFeedback()
  const loadErrorRef = useRef(false)
  const [exportando, setExportando] = useState(false)

  // Reporte PDF con identidad institucional: calendario de eventos completo
  const handleReporte = async () => {
    if (exportando) return
    setExportando(true)
    toast.info('Se está generando el reporte de eventos. La descarga comenzará en unos segundos.', {
      title: 'Descarga en curso',
    })
    try {
      const rId = filterRegion || regionId
      const lista = await traerTodo(eventosService.getAll, 'eventos', rId ? { regionId: rId } : {})
      const hoy = new Date().toISOString().slice(0, 10)
      const proximos = lista.filter((e) => e.date && e.date.slice(0, 10) >= hoy).length
      await generarReportePdf({
        titulo: 'Reporte de Eventos Turísticos',
        subtitulo: 'Calendario institucional de ferias, festividades y actividades programadas.',
        region: regionName,
        usuario: usuarioActual(),
        resumen: [
          { etiqueta: 'Total de eventos', valor: lista.length },
          { etiqueta: 'Próximos', valor: proximos },
          { etiqueta: 'Realizados', valor: lista.length - proximos },
          { etiqueta: 'Tipos', valor: new Set(lista.map((e) => e.eventType).filter(Boolean)).size },
        ],
        secciones: [{
          titulo: `Listado de eventos (${lista.length})`,
          columnas: [
            { titulo: 'Evento', ancho: 2.4 },
            { titulo: 'Tipo', ancho: 1.2 },
            { titulo: 'Fecha', ancho: 1.2 },
            { titulo: 'Destino', ancho: 2 },
            { titulo: 'Estado', ancho: 1.2 },
          ],
          filas: lista
            .slice()
            .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
            .map((e) => [
              e.title,
              e.eventType || '—',
              e.date ? new Date(e.date).toLocaleDateString('es-VE') : '—',
              e.destinoName || '—',
              e.estado || '—',
            ]),
        }],
        notas: [
          'Las fechas corresponden a la fecha de inicio (EVEN_FI) del evento.',
          'Documento de uso interno; no distribuir fuera de la corporación.',
        ],
        firmas: ['Elaborado por', 'Revisado por', 'Aprobado por'],
        nombreArchivo: `Reporte-Eventos-${new Date().toISOString().slice(0, 10)}.pdf`,
      })
      toast.success('El reporte de eventos se generó y descargó correctamente.', { title: 'Reporte listo' })
    } catch (err) {
      toast.error(getApiError(err, 'No se pudo generar el reporte PDF. Intenta de nuevo.'), {
        title: 'Descarga fallida',
      })
    } finally {
      setExportando(false)
    }
  }
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth())
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null)
  const [filterRegion, setFilterRegion] = useState(regionId || '')
  const [form, setForm] = useState({ title: '', description: '', date: '', regionId: '', destinoId: '', eventType: 'Cultural', status: 'activo' })
  const [geoError, setGeoError] = useState('')
  const [tablePage, setTablePage] = useState(1)
  const [tableTotalPages, setTableTotalPages] = useState(1)
  const [tableTotalItems, setTableTotalItems] = useState(0)
  const [tableEvents, setTableEvents] = useState([])

  const [regions, setRegions] = useState([])
  const [destinosList, setDestinosList] = useState([])

  useEffect(() => {
    geoService.getRegiones().then((res) => {
      setRegions(res.data || res || [])
    }).catch(() => {})
  }, [])

  useEffect(() => {
    const params = { limit: 100 }
    if (form.regionId) params.regionId = form.regionId
    destinosService.getAll(params)
      .then((res) => setDestinosList(res.destinos || []))
      .catch(() => setDestinosList([]))
  }, [form.regionId])

  useEffect(() => {
    const params = {}
    const rId = filterRegion || regionId
    if (rId) params.regionId = rId
    eventosService.getAll(params).then((res) => {
      // Lista vacía = sin resultados reales. Nunca se pintan datos ficticios.
      setEvents(res.eventos || [])
      loadErrorRef.current = false
      setLoading(false)
    }).catch(() => {
      if (!loadErrorRef.current) {
        loadErrorRef.current = true
        toast.error('No se pudo cargar la información desde el servidor. Verifica tu conexión e intenta de nuevo.', { title: 'Error de conexión' })
      }
      setEvents([])
      setLoading(false)
    })
    const tableParams = { page: tablePage, limit: 10 }
    if (rId) tableParams.regionId = rId
    eventosService.getAll(tableParams).then((res) => {
      const data = res.eventos || []
      setTableEvents(data)
      setTableTotalItems(res.meta?.total ?? data.length)
      setTableTotalPages(Math.max(1, Math.ceil((res.meta?.total ?? data.length) / 10)))
      loadErrorRef.current = false
    }).catch(() => {
      setTableEvents([])
      setTableTotalItems(0)
      setTableTotalPages(1)
    })
  }, [regionId, filterRegion, tablePage])

  const openForm = (ev = null) => {
    if (ev) {
      setEditing(ev.id)
      setForm({
        title: ev.title,
        description: ev.description || '',
        date: ev.date ? ev.date.slice(0, 10) : '',
        regionId: ev.regionId || '',
        destinoId: ev.destinoId || '',
        eventType: ev.eventType || 'Cultural',
        status: 'activo',
      })
    } else {
      setEditing(null)
      setForm({ title: '', description: '', date: '', regionId: '', destinoId: '', eventType: 'Cultural', status: 'activo' })
    }
    setShowForm(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setGeoError('')
    if (!form.title.trim() || !form.date) {
      const message = 'El título y la fecha del evento son obligatorios.'
      setGeoError(message)
      toast.warning(message)
      return
    }
    const destId = parseInt(form.destinoId)
    if (!destId) {
      const message = 'Seleccione el destino donde se realizará el evento.'
      setGeoError(message)
      toast.warning(message)
      return
    }
    try {
      const payload = {
        nombre: form.title,
        descripcion: form.description,
        fechaInicio: form.date,
        tipoEventoId: eventTypes.indexOf(form.eventType) + 1,
        destinoId: destId,
      }
      if (editing) {
        await eventosService.update(editing, payload)
      } else {
        await eventosService.create(payload)
      }
      toast.success(
        editing
          ? `El evento «${form.title}» fue actualizado correctamente.`
          : `El evento «${form.title}» fue creado correctamente.`,
        { title: editing ? 'Evento actualizado' : 'Evento creado' },
      )
      const params = {}
      const rId = filterRegion || regionId
      if (rId) params.regionId = rId
      const res = await eventosService.getAll(params)
      setEvents(res.eventos || [])
      setShowForm(false)
      setEditing(null)
      setGeoError('')
    } catch (err) {
      const message = getApiError(err, 'No se pudo guardar el evento. Intenta de nuevo.')
      setGeoError(message)
      toast.error(message)
    }
  }

  const handleDelete = async (evento) => {
    const ok = await confirm({
      title: 'Eliminar evento',
      message: `¿Seguro que deseas enviar a la papelera el evento «${evento.title}»? Un administrador podrá restaurarlo.`,
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await eventosService.delete(evento.id)
      setEvents(prev => prev.filter(ev => ev.id !== evento.id))
      toast.success(`El evento «${evento.title}» fue enviado a la papelera.`, { title: 'Evento eliminado' })
    } catch (err) {
      toast.error(getApiError(err, 'No se pudo eliminar el evento. Intenta de nuevo.'))
    }
  }

  const monthEvents = getMonthEvents(events, currentMonth)

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1) }
    else { setCurrentMonth(m => m - 1) }
  }

  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1) }
    else { setCurrentMonth(m => m + 1) }
  }

  const getRegionName = (rId) => regions.find(r => r.REGI_COD === rId)?.REGI_NOM || ''

  if (loading) {
    return <div className="module-container"><div className="module-empty">Cargando eventos…</div></div>
  }

  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h3 className="module-title">Gestión de Eventos</h3>
          <p className="module-subtitle">Calendario y planificación de eventos - Contexto: {regionName}.</p>
        </div>
        <div className="module-header-actions">
          <BtnReporte onClick={handleReporte} cargando={exportando} />
          <select className="module-filter-select" value={filterRegion} onChange={e => setFilterRegion(e.target.value)}>
            <option value="">Todas las regiones</option>
            {regions.map(r => <option key={r.REGI_COD} value={r.REGI_COD}>{r.REGI_NOM}</option>)}
          </select>
          <button className="btn-module-primary" onClick={() => openForm()}>+ Nuevo Evento</button>
        </div>
      </div>

      <div className="event-calendar-header">
        <button className="btn-month-nav" onClick={prevMonth}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <h3 className="calendar-month-label">{months[currentMonth]} {currentYear}</h3>
        <button className="btn-month-nav" onClick={nextMonth}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18"><polyline points="9 18 15 12 9 6" /></svg>
        </button>
      </div>

      <div className="event-cards-list">
        {monthEvents.length === 0 ? (
          <div className="module-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="40" height="40" aria-hidden="true" style={{ opacity: 0.35, marginBottom: 8 }}>
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <p style={{ margin: 0, fontWeight: 600 }}>No hay eventos programados</p>
            <p style={{ margin: '4px 0 0', fontSize: 13 }}>Crea uno nuevo o cambia el período consultado.</p>
          </div>
        ) : (
          monthEvents.map(ev => (
            <div key={ev.id} className="card-modern card-event" onClick={() => setDetail(ev)}>
              <div className="event-card-date">
                <span className="event-card-day">{new Date(ev.date).getDate()}</span>
                <span className="event-card-month">{months[new Date(ev.date).getMonth()].slice(0, 3)}</span>
              </div>
              <div className="card-event-body">
                <div className="card-tags">
                  <span className="tag-type">{ev.eventType}</span>
                  {ev.regionId && <span className="card-region-badge">{getRegionName(ev.regionId)}</span>}
                </div>
                <h4 className="card-title">{ev.title}</h4>
                <p className="card-desc">{ev.description}</p>
                <div className="card-meta">
                  <span className="card-meta-item">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" /><line x1="9" y1="3" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="21" /></svg>
                    {ev.destinoName}
                  </span>
                  {ev.estado && (
                    <span className="card-meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                      {ev.estado}
                    </span>
                  )}
                </div>
              </div>
              <div className="card-actions card-actions-vert">
                <button className="btn-icon-sm" onClick={(e) => { e.stopPropagation(); openForm(ev) }} title="Editar">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                </button>
                <button className="btn-icon-sm btn-icon-danger" onClick={(e) => { e.stopPropagation(); handleDelete(ev) }} title="Eliminar">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="all-events-section">
        <h4 className="providers-category-title">Todos los Eventos</h4>
        <div className="table-responsive">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th className="table-th">Título</th>
                <th className="table-th">Fecha</th>
                <th className="table-th">Destino</th>
                <th className="table-th">Estado</th>
                <th className="table-th">Tipo</th>
              </tr>
            </thead>
            <tbody>
              {tableEvents.length === 0 && (
                <tr>
                  <td className="table-td" colSpan={5} style={{ textAlign: 'center', padding: '30px 0', color: 'var(--color-text-light)' }}>
                    Sin resultados: no hay eventos que coincidan con los filtros actuales.
                  </td>
                </tr>
              )}
              {tableEvents.map(ev => (
                <tr key={ev.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(ev)}>
                  <td className="table-td">{ev.title}</td>
                  <td className="table-td">{new Date(ev.date).toLocaleDateString('es-ES')}</td>
                  <td className="table-td">{ev.destinoName}</td>
                  <td className="table-td">{ev.estado || '—'}</td>
                  <td className="table-td">{ev.eventType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tableTotalPages > 1 && (
          <div className="table-pagination-footer">
            <span className="pagination-info">Página {tablePage} de {tableTotalPages} ({tableTotalItems} eventos)</span>
            <div className="pagination-controls">
              <button className="btn-page-arrow" disabled={tablePage <= 1} onClick={() => setTablePage(p => Math.max(1, p - 1))} title="Anterior"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg></button>
              {Array.from({ length: Math.min(tableTotalPages, 10) }, (_, i) => i + 1).map(p => (
                <button key={p} className={`btn-page-num ${p === tablePage ? 'active' : ''}`} onClick={() => setTablePage(p)}>{p}</button>
              ))}
              <button className="btn-page-arrow" disabled={tablePage >= tableTotalPages} onClick={() => setTablePage(p => Math.min(tableTotalPages, p + 1))} title="Siguiente"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg></button>
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editing ? 'Editar Evento' : 'Nuevo Evento'}</h3>
              <button className="modal-close-btn" onClick={() => setShowForm(false)}>&times;</button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-modal-group">
                  <label>Título del Evento *</label>
                  <input type="text" className="form-modal-input" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} required />
                </div>
                <div className="form-modal-group">
                  <label>Descripción</label>
                  <textarea className="form-modal-textarea" rows="2" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
                </div>
                <div className="form-row">
                  <div className="form-modal-group flex-1">
                    <label>Fecha *</label>
                    <input type="date" className="form-modal-input" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} required />
                  </div>
                  <div className="form-modal-group flex-1">
                    <label>Tipo de Evento</label>
                    <select className="form-modal-select" value={form.eventType} onChange={e => setForm(p => ({ ...p, eventType: e.target.value }))}>
                      {eventTypes.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-section-title">Ubicación</div>
                <div className="form-row">
                  <div className="form-modal-group flex-1">
                    <label>Región (filtro de destinos)</label>
                    <select className="form-modal-select" value={form.regionId} onChange={e => setForm(p => ({ ...p, regionId: e.target.value, destinoId: '' }))}>
                      <option value="">Todas las regiones</option>
                      {regions.map(r => <option key={r.REGI_COD} value={r.REGI_COD}>{r.REGI_NOM}</option>)}
                    </select>
                  </div>
                  <div className="form-modal-group flex-1">
                    <label>Destino <span className="required-star">*</span></label>
                    <select className="form-modal-select" value={form.destinoId} onChange={e => setForm(p => ({ ...p, destinoId: e.target.value }))}>
                      <option value="">Seleccione...</option>
                      {destinosList.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
                {geoError && <p style={{ color: 'var(--color-error)', fontSize: 12, marginTop: 8 }}>{geoError}</p>}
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
              <h3 className="modal-title">{detail.title}</h3>
              <button className="modal-close-btn" onClick={() => setDetail(null)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="modal-details-card">
                <div className="detail-row"><span className="detail-label">Descripción:</span><span className="detail-value">{detail.description}</span></div>
                <div className="detail-row"><span className="detail-label">Fecha:</span><span className="detail-value">{new Date(detail.date).toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span></div>
                <div className="detail-row"><span className="detail-label">Destino:</span><span className="detail-value">{detail.destinoName}</span></div>
                <div className="detail-row"><span className="detail-label">Región:</span><span className="detail-value">{getRegionName(detail.regionId)}</span></div>
                <div className="detail-row"><span className="detail-label">Estado:</span><span className="detail-value">{detail.estado || '—'}</span></div>
                <div className="detail-row"><span className="detail-label">Tipo:</span><span className="detail-value">{detail.eventType}</span></div>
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
