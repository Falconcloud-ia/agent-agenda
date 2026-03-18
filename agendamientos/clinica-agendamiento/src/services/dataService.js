/**
 * dataService.js
 * Simula una capa de API sobre los datos Excel de la clínica.
 * Todos los datos vienen de los JSON en src/data/ (equivalente a planillas Excel).
 */

import pacientesData from "../data/pacientes.json";
import serviciosData from "../data/servicios.json";
import profesionalesData from "../data/profesionales.json";
import historialData from "../data/historial-citas.json";
import metricasData from "../data/metricas.json";

// Fecha de referencia del demo
const TODAY_STR = "2026-03-18";
const TODAY = new Date(TODAY_STR + "T00:00:00");

// Índices para lookups O(1)
const pacientesMap = Object.fromEntries(pacientesData.map(p => [p.id, p]));
const serviciosMap = Object.fromEntries(serviciosData.map(s => [s.id, s]));
const profesionalesMap = Object.fromEntries(profesionalesData.map(p => [p.id, p]));

/**
 * Enriquece una cita con los objetos completos de paciente, servicio y profesional.
 */
function enrichCita(cita) {
  const paciente = pacientesMap[cita.paciente_id] || null;
  const servicio = serviciosMap[cita.servicio_id] || null;
  const profesional = profesionalesMap[cita.profesional_id] || null;
  return {
    ...cita,
    paciente,
    servicio,
    profesional,
    // Compatibilidad con el formato que usaba el Dashboard anterior
    patient: paciente ? `${paciente.nombre} ${paciente.apellido}` : "—",
    service: servicio ? { name: servicio.nombre, duration: servicio.duracion_min, price: servicio.precio_clp } : null,
    professional: profesional ? { id: profesional.id, name: profesional.nombre, specialty: profesional.especialidad, color: profesional.color_hex } : null,
    date: new Date(`${cita.fecha}T${cita.hora_inicio}:00`),
    // Normaliza estados al formato previo del componente StatusBadge
    status: normalizeStatus(cita.estado),
  };
}

/** Mapea estados en español al formato del StatusBadge */
function normalizeStatus(estado) {
  const map = {
    completada: "completed",
    confirmada: "confirmed",
    pendiente: "pending",
    "no-show": "no-show",
    cancelada: "cancelled",
    reprogramada: "rescheduled",
  };
  return map[estado] || estado;
}

// ─── Funciones públicas ──────────────────────────────────────────────────────

/** Devuelve todos los pacientes */
export function getPacientes() {
  return pacientesData;
}

/** Devuelve todos los servicios */
export function getServicios() {
  return serviciosData;
}

/** Devuelve todos los profesionales */
export function getProfesionales() {
  return profesionalesData;
}

/** Devuelve las métricas KPI */
export function getMetricas() {
  return metricasData;
}

/**
 * Devuelve citas filtradas y enriquecidas.
 * @param {Object} filters
 * @param {string}  [filters.profesionalId]  - ID del profesional, ej: "prof-1"
 * @param {string}  [filters.estado]         - Estado normalizado: "completed"|"confirmed"|"pending"|"no-show"|"cancelled"
 * @param {Date}    [filters.desde]          - Fecha inicio (inclusive)
 * @param {Date}    [filters.hasta]          - Fecha fin (inclusive)
 */
export function getCitas(filters = {}) {
  let result = historialData.map(enrichCita);

  if (filters.profesionalId) {
    result = result.filter(c => c.profesional_id === filters.profesionalId);
  }
  if (filters.estado) {
    result = result.filter(c => c.status === filters.estado);
  }
  if (filters.desde) {
    result = result.filter(c => c.date >= filters.desde);
  }
  if (filters.hasta) {
    const hastaFin = new Date(filters.hasta);
    hastaFin.setHours(23, 59, 59, 999);
    result = result.filter(c => c.date <= hastaFin);
  }

  return result.sort((a, b) => a.date - b.date);
}

/** Devuelve las citas de hoy (2026-03-18) */
export function getCitasHoy(profesionalId = null) {
  return getCitas({
    desde: TODAY,
    hasta: TODAY,
    ...(profesionalId ? { profesionalId } : {}),
  });
}

/** Devuelve las citas de los próximos N días (incluyendo hoy) */
export function getCitasProximas(dias = 7, profesionalId = null) {
  const hasta = new Date(TODAY);
  hasta.setDate(hasta.getDate() + dias - 1);
  return getCitas({
    desde: TODAY,
    hasta,
    ...(profesionalId ? { profesionalId } : {}),
  });
}

/** Devuelve un paciente por ID */
export function getPacienteById(id) {
  return pacientesMap[id] || null;
}

/** Devuelve un servicio por ID */
export function getServicioById(id) {
  return serviciosMap[id] || null;
}

/** Devuelve un profesional por ID */
export function getProfesionalById(id) {
  return profesionalesMap[id] || null;
}

/**
 * Calcula KPIs en tiempo real desde el historial de citas.
 * Útil para el Dashboard que muestra datos "en vivo".
 */
export function getKPIsHoy() {
  const citasHoy = getCitasHoy();
  const confirmadas = citasHoy.filter(c => c.status === "confirmed").length;
  const pendientes = citasHoy.filter(c => c.status === "pending").length;
  const completadas = citasHoy.filter(c => c.status === "completed").length;
  const noShows = citasHoy.filter(c => c.status === "no-show").length;

  const proximas = getCitasProximas(7);
  const ingresoProyectado = proximas
    .filter(c => c.status !== "no-show" && c.status !== "cancelled")
    .reduce((sum, c) => sum + (c.servicio?.precio_clp || 0), 0);

  return { citasHoy, confirmadas, pendientes, completadas, noShows, ingresoProyectado };
}
