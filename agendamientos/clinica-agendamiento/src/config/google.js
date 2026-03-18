/**
 * Configuración de Google Calendar API
 * Variables de entorno: VITE_* (Vite usa import.meta.env, no process.env)
 */
export const GOOGLE_CONFIG = {
  clientId:     import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
  apiKey:       import.meta.env.VITE_GOOGLE_API_KEY   || "",
  scopes:       "https://www.googleapis.com/auth/calendar",
  discoveryDoc: "https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest",
  calendarId:   import.meta.env.VITE_GOOGLE_CALENDAR_ID   || "primary",
  timezone:     import.meta.env.VITE_CLINIC_TIMEZONE       || "America/Santiago",
};

/** Verdadero cuando las credenciales están configuradas en .env */
export const isGoogleConfigured = () =>
  Boolean(GOOGLE_CONFIG.clientId && GOOGLE_CONFIG.apiKey);

/** Mapa de profesional → colorId de Google Calendar */
export const PROF_GCAL_COLOR = {
  "prof-1": "9",   // Blueberry (azul)
  "prof-2": "6",   // Tangerine (naranja)
  "prof-3": "10",  // Basil (verde)
};
