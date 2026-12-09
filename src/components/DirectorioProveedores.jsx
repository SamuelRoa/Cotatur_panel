import { useState, useEffect, useRef } from 'react'
import { prestadoresService } from '../services/prestadores'
import { geoService } from '../services/geo'
import { CategoryIcon } from './Icons.jsx'
import { useFeedback } from './feedbackContext.js'
import { generarReportePdf, traerTodo, usuarioActual } from '../lib/reportes.js'
import BtnReporte from './BtnReporte.jsx'
import { getApiError } from '../lib/errors'

export default function DirectorioProveedores({ regionId = null, regionName = 'Visión Nacional' }) {
  const { toast } = useFeedback()
  const loadErrorRef = useRef(false)
  const [exportando, setExportando] = useState(false)

  // Reporte PDF con identidad institucional: prestadores según filtros activos
  const handleReporte = async () => {
    if (exportando) return
    setExportando(true)
    toast.info('Se está generando el reporte de prestadores. La descarga comenzará en unos segundos.', {
      title: 'Descarga en curso',
    })
    try {
      const params = {}
      const rId = filterRegion || regionId
      if (rId) params.regionId = rId
      if (search) params.search = search
      if (filterCat !== 'Todas') params.tipo = filterCat
      const lista = await traerTodo(prestadoresService.getAll, 'prestadores', params)
      const porEstatus = (s) => lista.filter((p) => String(p.status || '').toLowerCase() === s).length
      await generarReportePdf({
        titulo: 'Reporte de Prestadores de Servicios Turísticos',
        subtitulo: 'Directorio de comercios y servicios turísticos registrados ante la corporación.',
        region: regionName,
        usuario: usuarioActual(),
        resumen: [
          { etiqueta: 'Total de prestadores', valor: lista.length },
          { etiqueta: 'Validados', valor: porEstatus('validado') },
          { etiqueta: 'Pendientes', valor: porEstatus('pendiente') },
          { etiqueta: 'Rechazados', valor: porEstatus('rechazado') },
        ],
        secciones: [{
          titulo: `Listado de prestadores (${lista.length})`,
          columnas: [
            { titulo: 'Prestador', ancho: 2.4 },
            { titulo: 'RIF', ancho: 1.4 },
            { titulo: 'Tipo de servicio', ancho: 1.6 },
            { titulo: 'Estado', ancho: 1.2 },
            { titulo: 'Teléfono', ancho: 1.2 },
            { titulo: 'Estatus', ancho: 1 },
          ],
          filas: lista.map((p) => [
            p.name,
            p.rif || '—',
            tipos.find((t) => t.TIPR_CODV === p.category)?.TIPR_NOM || p.categoryLabel || p.category || '—',
            p.estado || p.municipality || '—',
            p.phone || '—',
            String(p.status || 'pendiente').toUpperCase(),
          ]),
        }],
        notas: [
          'El estatus VALIDADO indica que el prestador posee Registro Turístico Nacional (RTN) verificado.',
          'Documento de uso interno; no distribuir fuera de la corporación.',
        ],
        firmas: ['Elaborado por', 'Revisado por', 'Aprobado por'],
        nombreArchivo: `Reporte-Prestadores-${new Date().toISOString().slice(0, 10)}.pdf`,
      })
      toast.success('El reporte de prestadores se generó y descargó correctamente.', { title: 'Reporte listo' })
    } catch (err) {
      toast.error(getApiError(err, 'No se pudo generar el reporte PDF. Intenta de nuevo.'), {
        title: 'Descarga fallida',
      })
    } finally {
      setExportando(false)
    }
  }
  const [providers, setProviders] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterCat, setFilterCat] = useState('Todas')
  const [filterRegion, setFilterRegion] = useState(regionId || '')
  const [detail, setDetail] = useState(null)
  const [regions, setRegions] = useState([])
  const [tipos, setTipos] = useState([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)

  useEffect(() => {
    geoService.getRegiones().then((res) => {
      setRegions(res.data || res || [])
    }).catch(() => {})
  }, [])

  // Catálogo de tipos para el filtro (mismo catálogo que el wizard).
  useEffect(() => {
    prestadoresService.getTipos().then((lista) => {
      if (Array.isArray(lista)) setTipos(lista)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    const params = { page, limit: 10 }
    const rId = filterRegion || regionId
    if (rId) params.regionId = rId
    if (search) params.search = search
    if (filterCat !== 'Todas') params.tipo = filterCat
    prestadoresService.getAll(params)
      .then((res) => {
        const data = res.prestadores || []
        // Lista vacía = sin resultados reales. Nunca se pintan datos ficticios.
        setProviders(data)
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
        setProviders([])
        setTotalItems(0)
        setTotalPages(1)
        setLoading(false)
      })
  }, [regionId, filterRegion, page, search, filterCat])

  const getRegionName = (rId) => regions.find(r => r.REGI_COD === rId)?.REGI_NOM || ''

  if (loading) {
    return <div className="module-container"><div className="module-empty">Cargando prestadores…</div></div>
  }

  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h3 className="module-title">Directorio de Prestadores de Servicios Turísticos</h3>
          <p className="module-subtitle">Comercios registrados - Contexto: {regionName}.</p>
        </div>
        <div className="module-header-actions">
          <BtnReporte onClick={handleReporte} cargando={exportando} />
          <input type="text" className="module-search" placeholder="Buscar por nombre o RIF..." value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} />
          <select className="module-filter-select" value={filterCat} onChange={e => { setFilterCat(e.target.value); setPage(1) }}>
            <option value="Todas">Todos los tipos</option>
            {tipos.map(t => (
              <option key={t.TIPR_CODV} value={t.TIPR_CODV}>{t.TIPR_NOM}</option>
            ))}
          </select>
          <select className="module-filter-select" value={filterRegion} onChange={e => { setFilterRegion(e.target.value); setPage(1) }}>
            <option value="">Todas las regiones</option>
            {regions.map(r => <option key={r.REGI_COD} value={r.REGI_COD}>{r.REGI_NOM}</option>)}
          </select>
        </div>
      </div>

      {providers.length === 0 ? (
        <div className="module-empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="40" height="40" aria-hidden="true" style={{ opacity: 0.35, marginBottom: 8 }}>
            <path d="M3 21h18M5 21V7l7-4 7 4v14" />
            <path d="M9 21v-6h6v6" />
          </svg>
          <p style={{ margin: 0, fontWeight: 600 }}>No se encontraron prestadores</p>
          <p style={{ margin: '4px 0 0', fontSize: 13 }}>Prueba ajustando los filtros de búsqueda.</p>
        </div>
      ) : (<>
        <div className="providers-grid">
          {providers.map(p => (
                <div key={p.id} className="card-modern" onClick={() => setDetail(p)}>
                  <div className="card-header">
                    <div className="card-tags">
                      <span className={`tag-status-${p.status}`}>{p.status === 'validado' ? 'APROBADO' : p.status?.toUpperCase() || 'PENDIENTE'}</span>
                    </div>
                    {p.regionId && <span className="card-region-badge">{getRegionName(p.regionId)}</span>}
                  </div>
                  <div className="card-provider-icon">
                    <CategoryIcon category={p.category} size={24} />
                  </div>
                  <h4 className="card-title">{p.name}</h4>
                  <div className="card-meta">
                    <span className="card-meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><path d="M1 4h22M1 10h22M1 16h22" /></svg>
                      {p.rif || '—'}
                    </span>
                    <span className="card-meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
                      {p.phone || '—'}
                    </span>
                    <span className="card-meta-item">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                      {p.estado || '—'}
                    </span>
                  </div>
            </div>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="table-pagination-footer">
            <span className="pagination-info">Página {page} de {totalPages} ({totalItems} prestadores)</span>
            <div className="pagination-controls">
              <button className="btn-page-arrow" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} title="Anterior"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg></button>
              {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => i + 1).map(p => (
                <button key={p} className={`btn-page-num ${p === page ? 'active' : ''}`} onClick={() => setPage(p)}>{p}</button>
              ))}
              <button className="btn-page-arrow" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} title="Siguiente"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg></button>
            </div>
          </div>
        )}
      </>)}

      {detail && (
        <div className="modal-overlay" onClick={() => setDetail(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{detail.name}</h3>
              <button className="modal-close-btn" onClick={() => setDetail(null)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="modal-details-card">
                <div className="detail-row"><span className="detail-label">Tipo:</span><span className="detail-value">{tipos.find(t => t.TIPR_CODV === detail.category)?.TIPR_NOM || detail.category}</span></div>
                <div className="detail-row"><span className="detail-label">RIF:</span><span className="detail-value" style={{ fontFamily: 'monospace' }}>{detail.rif}</span></div>
                <div className="detail-row"><span className="detail-label">Teléfono:</span><span className="detail-value">{detail.phone}</span></div>
                <div className="detail-row"><span className="detail-label">Email:</span><span className="detail-value">{detail.email}</span></div>
                <div className="detail-row"><span className="detail-label">Dirección:</span><span className="detail-value">{detail.address}</span></div>
                {detail.descripcion && <div className="detail-row"><span className="detail-label">Descripción:</span><span className="detail-value">{detail.descripcion}</span></div>}
                <div className="detail-row"><span className="detail-label">Estado:</span><span className="detail-value">{detail.estado || '—'}</span></div>
                <div className="detail-row"><span className="detail-label">Región:</span><span className="detail-value">{getRegionName(detail.regionId)}</span></div>
                <div className="detail-row"><span className="detail-label">Status:</span><span className="detail-value"><span className={`badge-status ${detail.status}`}>{detail.status === 'validado' ? 'APROBADO' : detail.status?.toUpperCase() || 'PENDIENTE'}</span></span></div>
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
