/**
 * integrationManager.js
 * Gestor central de integraciones externas.
 *
 * Responsabilidades:
 * - Rastrear el estado de conexión de cada servicio
 * - Health checks periódicos y bajo demanda
 * - Fallback automático a datos locales (JSON) si una API falla
 * - Log de eventos de sincronización
 */

import { isGoogleConfigured } from "../config/google.js";
import {
  initGoogleCalendar,
  isSignedIn,
  listEvents,
} from "./googleCalendar.js";

// ─── Tipos de servicio ────────────────────────────────────────────────────────

export const SERVICE_IDS = {
  GOOGLE_CALENDAR: "google_calendar",
  WHATSAPP:        "whatsapp",
  EMAIL:           "email",
};

/** Estados posibles de un servicio */
export const SERVICE_STATUS = {
  UNCONFIGURED: "unconfigured", // Sin credenciales en .env
  IDLE:         "idle",         // Configurado pero sin autenticar
  CONNECTING:   "connecting",   // En proceso de conexión
  CONNECTED:    "connected",    // Conectado y operativo
  ERROR:        "error",        // Fallo de conexión
  DEGRADED:     "degraded",     // Conectado pero con errores parciales
};

// ─── Estado interno (singleton) ──────────────────────────────────────────────

const _state = {
  [SERVICE_IDS.GOOGLE_CALENDAR]: {
    id:          SERVICE_IDS.GOOGLE_CALENDAR,
    label:       "Google Calendar",
    icon:        "📅",
    status:      SERVICE_STATUS.UNCONFIGURED,
    lastCheck:   null,
    lastSync:    null,
    error:       null,
    metadata:    {},
  },
  [SERVICE_IDS.WHATSAPP]: {
    id:          SERVICE_IDS.WHATSAPP,
    label:       "WhatsApp Bot",
    icon:        "💬",
    status:      SERVICE_STATUS.IDLE,  // Siempre "activo" en demo (flujo simulado)
    lastCheck:   null,
    lastSync:    null,
    error:       null,
    metadata:    { mode: "demo" },
  },
  [SERVICE_IDS.EMAIL]: {
    id:          SERVICE_IDS.EMAIL,
    label:       "Email Confirmaciones",
    icon:        "📧",
    status:      SERVICE_STATUS.IDLE,  // Simulado en demo
    lastCheck:   null,
    lastSync:    null,
    error:       null,
    metadata:    { mode: "demo" },
  },
};

/** Log de sincronización (últimas 100 entradas) */
const _syncLog = [];
const MAX_LOG = 100;

/** Listeners para cambios de estado */
const _listeners = new Set();

// ─── Inicialización ───────────────────────────────────────────────────────────

/**
 * Inicializa todos los servicios configurados.
 * Llamar una vez al montar la app.
 */
export async function initAll() {
  _log("system", "init", "info", "Iniciando gestión de integraciones");

  // Google Calendar
  if (isGoogleConfigured()) {
    _setState(SERVICE_IDS.GOOGLE_CALENDAR, SERVICE_STATUS.IDLE, null);
    try {
      await initGoogleCalendar();
      _setState(
        SERVICE_IDS.GOOGLE_CALENDAR,
        isSignedIn() ? SERVICE_STATUS.CONNECTED : SERVICE_STATUS.IDLE,
        null,
        { initialized: true }
      );
      _log(SERVICE_IDS.GOOGLE_CALENDAR, "init", "success", "Librería inicializada");
    } catch (err) {
      _setState(SERVICE_IDS.GOOGLE_CALENDAR, SERVICE_STATUS.ERROR, err.message);
      _log(SERVICE_IDS.GOOGLE_CALENDAR, "init", "error", err.message);
    }
  } else {
    _setState(SERVICE_IDS.GOOGLE_CALENDAR, SERVICE_STATUS.UNCONFIGURED, null,
      { hint: "Configura VITE_GOOGLE_CLIENT_ID y VITE_GOOGLE_API_KEY en .env" });
    _log(SERVICE_IDS.GOOGLE_CALENDAR, "init", "warning", "Sin credenciales configuradas");
  }

  // WhatsApp y Email son siempre "demo" en esta versión
  _setState(SERVICE_IDS.WHATSAPP, SERVICE_STATUS.IDLE, null, { mode: "demo" });
  _setState(SERVICE_IDS.EMAIL,    SERVICE_STATUS.IDLE, null, { mode: "demo" });

  _log("system", "init", "success", "Inicialización completada");
}

// ─── Health Checks ────────────────────────────────────────────────────────────

/**
 * Verifica el estado de un servicio específico.
 * @param {string} serviceId
 * @returns {Promise<{ ok: boolean, latencyMs?: number, error?: string }>}
 */
export async function healthCheck(serviceId) {
  const start = Date.now();
  _setState(serviceId, SERVICE_STATUS.CONNECTING, null);
  _log(serviceId, "health_check", "info", "Iniciando verificación");

  try {
    const result = await _runHealthCheck(serviceId);
    const latency = Date.now() - start;
    _state[serviceId].lastCheck = new Date().toISOString();
    _setState(serviceId, SERVICE_STATUS.CONNECTED, null, { latencyMs: latency, ...result });
    _log(serviceId, "health_check", "success", `OK (${latency}ms)`);
    return { ok: true, latencyMs: latency };
  } catch (err) {
    _state[serviceId].lastCheck = new Date().toISOString();
    _setState(serviceId, SERVICE_STATUS.ERROR, err.message);
    _log(serviceId, "health_check", "error", err.message);
    return { ok: false, error: err.message };
  }
}

/**
 * Verifica todos los servicios en paralelo.
 * @returns {Promise<Record<string, { ok: boolean }>>}
 */
export async function healthCheckAll() {
  _log("system", "health_check_all", "info", "Verificando todos los servicios");
  const results = await Promise.allSettled(
    Object.keys(_state).map(id => healthCheck(id).then(r => [id, r]))
  );
  return Object.fromEntries(
    results
      .filter(r => r.status === "fulfilled")
      .map(r => r.value)
  );
}

// ─── Sincronización ───────────────────────────────────────────────────────────

/**
 * Sincroniza el calendario de Google para un rango de fechas.
 * @param {Date} desde
 * @param {Date} hasta
 * @returns {Promise<{ events: any[], fromCache: boolean }>}
 */
export async function syncCalendar(desde, hasta) {
  const svcId = SERVICE_IDS.GOOGLE_CALENDAR;

  if (_state[svcId].status === SERVICE_STATUS.UNCONFIGURED) {
    _log(svcId, "sync", "warning", "Sin credenciales — usando datos locales");
    return { events: [], fromCache: true };
  }

  if (!isSignedIn()) {
    _log(svcId, "sync", "warning", "No autenticado — usando datos locales");
    return { events: [], fromCache: true };
  }

  _log(svcId, "sync", "info", `Sincronizando ${desde.toLocaleDateString("es-CL")} → ${hasta.toLocaleDateString("es-CL")}`);
  try {
    const events = await listEvents(desde, hasta);
    _state[svcId].lastSync = new Date().toISOString();
    _setState(svcId, SERVICE_STATUS.CONNECTED, null, { lastSyncCount: events.length });
    _log(svcId, "sync", "success", `${events.length} eventos sincronizados`);
    return { events, fromCache: false };
  } catch (err) {
    _setState(svcId, SERVICE_STATUS.DEGRADED, err.message);
    _log(svcId, "sync", "error", `Falló sincronización: ${err.message} — usando datos locales`);
    return { events: [], fromCache: true };
  }
}

// ─── Fallback a datos locales ─────────────────────────────────────────────────

/**
 * Devuelve datos de fallback según el servicio que falló.
 * Importa dinámicamente los JSON de src/data/ para no crear circular deps.
 * @param {string} serviceId
 * @returns {Promise<any>}
 */
export async function getLocalFallback(serviceId) {
  _log(serviceId, "fallback", "info", "Cargando datos locales como fallback");
  switch (serviceId) {
    case SERVICE_IDS.GOOGLE_CALENDAR: {
      const { default: historial } = await import("../data/historial-citas.json");
      _log(serviceId, "fallback", "success", `${historial.length} citas desde historial local`);
      return historial;
    }
    default:
      _log(serviceId, "fallback", "warning", "Sin fallback definido para este servicio");
      return null;
  }
}

// ─── Getters públicos ─────────────────────────────────────────────────────────

/** Devuelve el estado actual de todos los servicios */
export function getAllStatus() {
  return Object.values(_state).map(s => ({ ...s }));
}

/** Devuelve el estado de un servicio específico */
export function getStatus(serviceId) {
  return _state[serviceId] ? { ..._state[serviceId] } : null;
}

/** Devuelve las últimas N entradas del log de sincronización */
export function getSyncLog(limit = 50) {
  return _syncLog.slice(-limit).reverse();
}

/** Verdadero si todos los servicios configurados están operativos */
export function isFullyOperational() {
  return Object.values(_state).every(s =>
    s.status === SERVICE_STATUS.CONNECTED ||
    s.status === SERVICE_STATUS.IDLE      ||
    s.status === SERVICE_STATUS.UNCONFIGURED
  );
}

// ─── Suscripción a cambios ────────────────────────────────────────────────────

/**
 * Registra un callback que se llama cuando cambia el estado de cualquier servicio.
 * @param {Function} listener  (services: ServiceState[]) => void
 * @returns {Function}         Función para desuscribirse
 */
export function subscribe(listener) {
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}

// ─── Privados ─────────────────────────────────────────────────────────────────

function _setState(serviceId, status, error = null, metadataUpdate = {}) {
  if (!_state[serviceId]) return;
  _state[serviceId] = {
    ..._state[serviceId],
    status,
    error,
    metadata: { ..._state[serviceId].metadata, ...metadataUpdate },
  };
  _notify();
}

function _notify() {
  const snapshot = getAllStatus();
  _listeners.forEach(fn => fn(snapshot));
}

function _log(serviceId, action, level, message) {
  const entry = {
    timestamp: new Date().toISOString(),
    service:   serviceId,
    action,
    level,    // "info" | "success" | "warning" | "error"
    message,
  };
  _syncLog.push(entry);
  if (_syncLog.length > MAX_LOG) _syncLog.shift();

  // Console output en desarrollo
  if (import.meta.env.DEV) {
    const prefix = { info: "ℹ️", success: "✅", warning: "⚠️", error: "❌" }[level] || "•";
    console.log(`[IntegrationManager] ${prefix} [${serviceId}] ${action}: ${message}`);
  }
}

async function _runHealthCheck(serviceId) {
  switch (serviceId) {
    case SERVICE_IDS.GOOGLE_CALENDAR: {
      if (!isGoogleConfigured()) throw new Error("Sin credenciales");
      if (!isSignedIn())          throw new Error("No autenticado");
      // Hacer una llamada mínima al API para verificar conectividad
      const now  = new Date();
      const soon = new Date(now.getTime() + 3600000);
      await listEvents(now, soon);
      return { verified: true };
    }
    case SERVICE_IDS.WHATSAPP:
      // Demo: siempre OK
      return { mode: "demo", verified: true };
    case SERVICE_IDS.EMAIL:
      // Demo: siempre OK
      return { mode: "demo", verified: true };
    default:
      throw new Error(`Servicio desconocido: ${serviceId}`);
  }
}
