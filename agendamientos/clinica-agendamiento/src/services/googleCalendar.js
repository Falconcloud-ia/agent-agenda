/**
 * googleCalendar.js
 * Servicio de integración con Google Calendar API.
 *
 * Usa Google Identity Services (GIS) para OAuth2 y GAPI para llamadas REST.
 * No requiere backend — todo corre en el browser.
 */

import { GOOGLE_CONFIG, isGoogleConfigured, PROF_GCAL_COLOR } from "../config/google.js";

// ─── Estado interno ──────────────────────────────────────────────────────────
let _gapiReady   = false;
let _gisReady    = false;
let _tokenClient = null;
let _accessToken = null;

// ─── Utilidades de carga de scripts ─────────────────────────────────────────

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload  = resolve;
    s.onerror = () => reject(new Error(`No se pudo cargar: ${src}`));
    document.head.appendChild(s);
  });
}

// ─── Inicialización ──────────────────────────────────────────────────────────

/**
 * Carga GAPI + GIS y los inicializa.
 * Llamar antes de cualquier operación de Calendar.
 * @throws Error si las credenciales no están configuradas en .env
 */
export async function initGoogleCalendar() {
  if (!isGoogleConfigured()) {
    throw new Error(
      "Google Calendar no configurado. " +
      "Crea un archivo .env con VITE_GOOGLE_CLIENT_ID y VITE_GOOGLE_API_KEY."
    );
  }

  // Cargar scripts en paralelo
  await Promise.all([
    loadScript("https://apis.google.com/js/api.js"),
    loadScript("https://accounts.google.com/gsi/client"),
  ]);

  // Inicializar GAPI client
  await new Promise((resolve) => window.gapi.load("client", resolve));
  await window.gapi.client.init({
    apiKey:         GOOGLE_CONFIG.apiKey,
    discoveryDocs:  [GOOGLE_CONFIG.discoveryDoc],
  });
  _gapiReady = true;

  // Inicializar GIS token client (sin prompt inicial)
  _tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CONFIG.clientId,
    scope:     GOOGLE_CONFIG.scopes,
    callback:  () => {}, // se sobreescribe por request
  });
  _gisReady = true;
}

// ─── Autenticación ───────────────────────────────────────────────────────────

/**
 * Solicita token de acceso vía popup de Google.
 * @param {boolean} forceConsent - fuerza pantalla de consent (útil para demo)
 * @returns {Promise<string>} access token
 */
export function signIn(forceConsent = false) {
  return new Promise((resolve, reject) => {
    if (!_tokenClient) {
      reject(new Error("Google no inicializado. Llama a initGoogleCalendar() primero."));
      return;
    }
    _tokenClient.callback = (resp) => {
      if (resp.error) { reject(new Error(`OAuth error: ${resp.error}`)); return; }
      _accessToken = resp.access_token;
      resolve(_accessToken);
    };
    _tokenClient.requestAccessToken({ prompt: forceConsent ? "consent" : "" });
  });
}

/** Revoca el token y desconecta la sesión */
export function signOut() {
  if (_accessToken) {
    window.google.accounts.oauth2.revoke(_accessToken);
    _accessToken = null;
  }
}

/** Verdadero si hay sesión activa con token válido */
export function isSignedIn() {
  return Boolean(_accessToken);
}

// ─── Funciones de Calendar API ───────────────────────────────────────────────

/**
 * Lista eventos de Google Calendar en un rango de fechas.
 * @param {Date|string} timeMin
 * @param {Date|string} timeMax
 * @param {string}      calendarId
 */
export async function listEvents(
  timeMin,
  timeMax,
  calendarId = GOOGLE_CONFIG.calendarId
) {
  _requireAuth();
  const response = await window.gapi.client.calendar.events.list({
    calendarId,
    timeMin:     timeMin instanceof Date ? timeMin.toISOString() : timeMin,
    timeMax:     timeMax instanceof Date ? timeMax.toISOString() : timeMax,
    singleEvents: true,
    orderBy:     "startTime",
    maxResults:  250,
  });
  return response.result.items || [];
}

/**
 * Crea un evento en Google Calendar.
 * @param {Object} eventData - formato nativo de Google Calendar
 * @param {string} calendarId
 */
export async function createEvent(
  eventData,
  calendarId = GOOGLE_CONFIG.calendarId
) {
  _requireAuth();
  const response = await window.gapi.client.calendar.events.insert({
    calendarId,
    resource: eventData,
  });
  return response.result;
}

/**
 * Actualiza un evento existente.
 */
export async function updateEvent(
  eventId,
  eventData,
  calendarId = GOOGLE_CONFIG.calendarId
) {
  _requireAuth();
  const response = await window.gapi.client.calendar.events.update({
    calendarId,
    eventId,
    resource: eventData,
  });
  return response.result;
}

/**
 * Elimina un evento.
 */
export async function deleteEvent(
  eventId,
  calendarId = GOOGLE_CONFIG.calendarId
) {
  _requireAuth();
  await window.gapi.client.calendar.events.delete({
    calendarId,
    eventId,
  });
}

// ─── Conversión de formatos ───────────────────────────────────────────────────

/**
 * Convierte una cita de la app al formato nativo de Google Calendar.
 * @param {{ cita, paciente, servicio, profesional }} params
 */
export function citaToGCalEvent({ cita, paciente, servicio, profesional }) {
  const descripcion = [
    `🦷 Servicio: ${servicio.nombre}`,
    `⏱  Duración: ${servicio.duracion_min} min`,
    `👩‍⚕️ Profesional: ${profesional.nombre} — ${profesional.especialidad}`,
    `   Box ${profesional.box}`,
    ``,
    `👤 Paciente: ${paciente.nombre} ${paciente.apellido}`,
    `   RUT: ${paciente.rut}`,
    `   Tel: ${paciente.telefono}`,
    `   Previsión: ${paciente.prevision}${paciente.isapre_nombre ? ` (${paciente.isapre_nombre})` : ""}`,
    ``,
    `📱 Canal de agendamiento: ${cita.canal_agendamiento}`,
    `💰 Valor: $${servicio.precio_clp.toLocaleString("es-CL")} CLP`,
    ``,
    `─── Agendado desde Clínica Dental Sonrisa ───`,
  ].join("\n");

  return {
    summary:  `${servicio.nombre} — ${paciente.nombre} ${paciente.apellido}`,
    description: descripcion,
    location: "Av. O'Higgins 520, Chillán, Chile",
    colorId:  PROF_GCAL_COLOR[cita.profesional_id] || "1",
    start: {
      dateTime: `${cita.fecha}T${cita.hora_inicio}:00`,
      timeZone: GOOGLE_CONFIG.timezone,
    },
    end: {
      dateTime: `${cita.fecha}T${cita.hora_fin}:00`,
      timeZone: GOOGLE_CONFIG.timezone,
    },
    attendees: [
      { email: profesional.email, displayName: profesional.nombre },
      ...(paciente.email
        ? [{ email: paciente.email, displayName: `${paciente.nombre} ${paciente.apellido}` }]
        : []),
    ],
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email",  minutes: 1440 }, // 24 h antes
        { method: "popup",  minutes:   60 }, // 1 h antes
      ],
    },
    extendedProperties: {
      private: {
        appCitaId:      cita.id,
        pacienteId:     cita.paciente_id,
        profesionalId:  cita.profesional_id,
        servicioId:     cita.servicio_id,
        clinica:        "Clínica Dental Sonrisa",
        version:        "1.0",
      },
    },
  };
}

/**
 * Convierte un evento de Google Calendar al formato simplificado de la app.
 */
export function gCalEventToAppFormat(event) {
  const props = event.extendedProperties?.private || {};
  const start = event.start?.dateTime || event.start?.date;
  const end   = event.end?.dateTime   || event.end?.date;

  return {
    id:                   `gcal-${event.id}`,
    gcalId:               event.id,
    gcalLink:             event.htmlLink,
    summary:              event.summary || "(sin título)",
    description:          event.description || "",
    fecha:                start?.slice(0, 10),
    hora_inicio:          start?.slice(11, 16),
    hora_fin:             end?.slice(11, 16),
    estado:               "confirmada",
    canal_agendamiento:   "google_calendar",
    isFromGCal:           true,
    appCitaId:            props.appCitaId || null,
    paciente_id:          props.pacienteId || null,
    profesional_id:       props.profesionalId || null,
    servicio_id:          props.servicioId || null,
    // Color de display
    displayColor:         GCAL_COLOR_MAP[event.colorId] || "#4A90D9",
  };
}

// ─── Privados ────────────────────────────────────────────────────────────────

function _requireAuth() {
  if (!_accessToken) {
    throw new Error("No autenticado. Llama a signIn() primero.");
  }
  // Inyectar token en la cabecera de GAPI
  window.gapi.client.setToken({ access_token: _accessToken });
}

// Colores de Google Calendar (colorId → hex)
const GCAL_COLOR_MAP = {
  "1":  "#7986CB", // Lavender
  "2":  "#33B679", // Sage
  "3":  "#8E24AA", // Grape
  "4":  "#E67C73", // Flamingo
  "5":  "#F6BF26", // Banana
  "6":  "#F4511E", // Tangerine
  "7":  "#039BE5", // Peacock
  "8":  "#616161", // Graphite
  "9":  "#3F51B5", // Blueberry
  "10": "#0B8043", // Basil
  "11": "#D50000", // Tomato
};
