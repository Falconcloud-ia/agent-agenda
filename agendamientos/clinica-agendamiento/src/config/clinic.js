/**
 * clinic.js
 * Configuración centralizada de la clínica.
 * Fuente única de verdad para nombre, dirección, horarios y slots.
 * Importar en cualquier módulo que necesite datos de la clínica.
 */

export const CLINIC_CONFIG = {
  nombre:    "Clínica Dental Sonrisa",
  direccion: "Av. O'Higgins 520, Chillán",
  telefono:  "+56 42 221 3456",
  email:     "contacto@sonrisaclinica.cl",
  web:       "www.sonrisaclinica.cl",
  timezone:  "America/Santiago",

  horario: {
    lunes:     { apertura: "09:00", cierre: "18:00" },
    martes:    { apertura: "09:00", cierre: "18:00" },
    miercoles: { apertura: "09:00", cierre: "18:00" },
    jueves:    { apertura: "09:00", cierre: "18:00" },
    viernes:   { apertura: "09:00", cierre: "18:00" },
    sabado:    { apertura: "09:00", cierre: "13:00" },
    domingo:   null,
  },

  /** Duración mínima de un slot en minutos */
  slotDuration: 30,

  /** Días de la semana que trabaja (0=Dom, 1=Lun … 6=Sáb) */
  diasLaborales: [1, 2, 3, 4, 5, 6],

  /** Número de boxes disponibles */
  boxes: 3,

  /** Fecha de referencia del demo (sobreescribir en producción con new Date()) */
  fechaDemo: "2026-03-18",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Devuelve el horario de un día dado el número de día de JS (0–6) */
const DIAS_KEYS = ["domingo","lunes","martes","miercoles","jueves","viernes","sabado"];

export function getHorarioDia(diaSemana) {
  return CLINIC_CONFIG.horario[DIAS_KEYS[diaSemana]] || null;
}

/** Verdadero si la clínica trabaja ese día */
export function esDiaLaboral(diaSemana) {
  return CLINIC_CONFIG.diasLaborales.includes(diaSemana);
}

/**
 * Genera los slots de tiempo disponibles para un día.
 * @param {number} diaSemana  0=Dom … 6=Sáb
 * @returns {string[]}        Array de strings "HH:MM"
 */
export function getSlotsDelDia(diaSemana) {
  const horario = getHorarioDia(diaSemana);
  if (!horario) return [];

  const slots = [];
  const [startH, startM] = horario.apertura.split(":").map(Number);
  const [endH,   endM]   = horario.cierre.split(":").map(Number);
  const endMin = endH * 60 + endM;

  let cur = startH * 60 + startM;
  while (cur < endMin) {
    slots.push(`${String(Math.floor(cur / 60)).padStart(2,"0")}:${String(cur % 60).padStart(2,"0")}`);
    cur += CLINIC_CONFIG.slotDuration;
  }
  return slots;
}
