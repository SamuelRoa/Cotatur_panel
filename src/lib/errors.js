/**
 * Capa de mensajes de error comprensibles para el panel.
 *
 * Regla: nunca se muestra al usuario código, JSON, textos internos de axios
 * ni errores de JavaScript en crudo. Todo error se traduce a una frase en
 * español, clara y accionable.
 */

/** Mensaje amigable por código de estado HTTP. */
const STATUS_TEXT = {
  400: 'La solicitud no es válida. Revisa los datos e intenta de nuevo.',
  401: 'Tu sesión expiró o las credenciales no son válidas. Inicia sesión de nuevo.',
  403: 'No tienes permisos para realizar esta acción.',
  404: 'El recurso solicitado no existe o fue eliminado.',
  409: 'El registro ya existe o está en conflicto con otro.',
  413: 'El archivo enviado es demasiado grande.',
  415: 'El tipo de archivo no es admitido.',
  422: 'Los datos enviados no son válidos. Revisa los campos e intenta de nuevo.',
  429: 'Demasiadas solicitudes seguidas. Espera unos segundos e intenta de nuevo.',
  500: 'El servidor tuvo un problema interno. Intenta de nuevo en unos minutos.',
  502: 'El servidor no está disponible en este momento. Intenta en unos minutos.',
  503: 'El servicio está temporalmente fuera de línea. Intenta en unos minutos.',
  504: 'El servidor tardó demasiado en responder. Intenta de nuevo.',
};

/** Texto genérico cuando nada anterior aplica. */
export const GENERIC_ERROR = 'No se pudo completar la operación. Intenta de nuevo.';

/**
 * Detecta cadenas que parecen código, JSON o un error técnico de JavaScript.
 * Si lo es, no debe mostrarse tal cual al usuario.
 */
export function looksTechnical(text) {
  if (typeof text !== 'string') return true;
  const t = text.trim();
  if (!t) return true;
  if (t === '[object Object]') return true;
  // JSON o HTML en crudo.
  if (/^[[{]/.test(t) || /^<!doctype|^<html/i.test(t)) return true;
  // Textos internos de axios / red.
  if (/request failed with status code/i.test(t)) return true;
  if (/network error|err_network|econnaborted|etimedout|failed to fetch/i.test(t)) return true;
  if (/\bcors\b/i.test(t)) return true;
  // Errores de JavaScript en crudo.
  if (/cannot read propert|is not a function|is not defined|undefined is not/i.test(t)) return true;
  if (/\bat .*\.js:\d+/i.test(t)) return true;
  // Detalles internos de base de datos / Prisma.
  if (/prisma|invalid.*input|raw query|column .* does not exist/i.test(t)) return true;
  return false;
}

/**
 * Extrae el mejor mensaje posible de un error (backend, HTTP, red o JS).
 * @param {unknown} err
 * @param {string} fallback Texto a usar cuando no hay nada utilizable.
 * @returns {string}
 */
export function getApiError(err, fallback = GENERIC_ERROR) {
  if (err == null) return fallback;

  // Mensaje ya traducido por el interceptor de api.js.
  const msg = typeof err === 'string' ? err : err.message;
  if (typeof msg === 'string' && msg.trim() && !looksTechnical(msg)) return msg.trim();

  const response = typeof err === 'object' && err ? err.response : null;
  const data = response && typeof response === 'object' ? response.data : null;
  const status = response && typeof response === 'object' ? response.status : undefined;

  // Mensaje explícito del backend (solo si es texto y no parece técnico).
  const backend = data && typeof data === 'object' ? data.message : undefined;
  if (typeof backend === 'string' && backend.trim() && !looksTechnical(backend)) {
    return backend.trim();
  }

  // Validación (422): { errors: [{ campo, mensaje }] }
  const fieldError = firstValidationError(data && typeof data === 'object' ? data.errors : undefined);
  if (fieldError) return fieldError;

  if (status && STATUS_TEXT[status]) return STATUS_TEXT[status];
  return fallback;
}

/** Primera falla de validación legible, si la hay. */
function firstValidationError(errors) {
  if (!errors) return '';
  if (Array.isArray(errors)) {
    const first = errors.find((e) => e && (e.mensaje || e.message));
    if (!first) return '';
    const field = first.campo ? `«${first.campo}»: ` : '';
    return `${field}${first.mensaje || first.message}`;
  }
  if (typeof errors === 'object') {
    const firstKey = Object.keys(errors)[0];
    if (!firstKey) return '';
    const value = Array.isArray(errors[firstKey]) ? errors[firstKey][0] : errors[firstKey];
    if (typeof value === 'string' && value.trim()) return `«${firstKey}»: ${value}`;
  }
  return '';
}
