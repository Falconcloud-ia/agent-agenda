# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project Overview

Interactive demo app for a dental clinic appointment scheduling automation system. Showcases AI-powered scheduling via WhatsApp and voice channels, integrated with n8n, Google Calendar, and email. **100% frontend — no backend required.**

Target audience: dental clinics in Chile (Clínica Dental Sonrisa, Chillán). Used as a sales tool to demonstrate automation value before signing a contract.

## Commands

All commands run from the project root (`agendamientos/clinica-agendamiento/`):

```bash
npm install       # Install dependencies
npm run dev       # Start Vite dev server with HMR → http://localhost:5173
npm run build     # Production build to /dist
npm run preview   # Preview production build
```

## Full Project Structure

```
src/
├── App.jsx                      # Root component: tabs, Dashboard, WhatsApp demo, Voice demo
├── CalendarView.jsx             # Standalone weekly/daily calendar with Google Calendar integration
├── main.jsx                     # React entry point
│
├── config/
│   ├── clinic.js                # Centralized clinic config (name, address, schedule, slots)
│   └── google.js                # Google Calendar API credentials from VITE_* env vars
│
├── data/                        # Demo datasets (simulate Excel spreadsheets)
│   ├── pacientes.json           # 45 Chilean patients (RUT, Fonasa/Isapre, clinical notes)
│   ├── servicios.json           # 10 dental services with real CLP prices and durations
│   ├── profesionales.json       # 3 professionals with weekly schedules and service assignments
│   ├── historial-citas.json     # 250 appointments: 60 days back + 14 days forward
│   └── metricas.json            # KPIs: Feb vs Jan 2026, variations, March projection
│
├── services/
│   ├── dataService.js           # API layer over local JSON files
│   ├── googleCalendar.js        # Google Calendar API integration (GAPI + GIS OAuth2)
│   └── integrationManager.js   # Connection state, health checks, sync log, fallback logic
│
└── public/
    └── dummy-calendar.ics       # ~40 importable events for Google Calendar demo

docs/
└── SETUP-GOOGLE-API.md          # Step-by-step Google Calendar API setup guide
```

## Architecture

### Navigation
Five tabs in the top bar, controlled by a single `view` state in `App()`:
- `dashboard` → `<Dashboard>`
- `calendar` → `<CalendarView>` (separate file)
- `agendar` → `<WhatsAppBooking>` (interactive booking flow)
- `whatsapp` → `<WhatsAppDemo>`
- `voice` → `<VoiceDemo>`

### Data flow
```
src/data/*.json
      ↓
src/services/dataService.js   (getCitas, getCitasHoy, getMetricas, getProfesionales…)
      ↓
Components (Dashboard, CalendarView)
      ↑
src/services/googleCalendar.js  (overlay of real GCal events when authenticated)
```

### Components in App.jsx
- **`Dashboard`** — KPI cards (today's appointments, pending, no-shows, projected revenue with month-over-month variation) + today's appointment list with `<select>` filter by professional and button filters by status + active channels panel + monthly summary + navigation cards to demos
- **`WhatsAppBooking`** — Fully interactive appointment booking flow via WhatsApp-style chat. State machine steps: `welcome → service → professional → date → time → name → email → confirm → done`. Calculates real availability from `historial-citas.json` (excludes occupied slots per professional). Right panel shows live step tracker and booking summary. GCal button at the end.
- **`WhatsAppDemo`** — Animated WhatsApp chat (WSP_FLOW array) + n8n workflow node visualization + Google Calendar preview + "Crear cita real en Google Calendar" button (real OAuth if `.env` configured, demo mode if not)
- **`VoiceDemo`** — Phone call UI with waveform animation + real-time transcription (VOICE_TRANSCRIPT array) + system actions log
- **`StatusBadge`** — Reusable status chip: `confirmed | pending | completed | no-show | cancelled | rescheduled`

Helper functions in `App.jsx` (above components):
- `getDiaClave(date)` — returns Spanish weekday key matching `profesionales.json` schedule keys (e.g. `"miercoles"`)
- `getSlotsFecha(fecha, profesional, duracion, citasExistentes)` — returns available 30-min slots for a given date, excluding booked appointments
- `getProximasFechasDisponibles(profesional, duracion, citasExistentes, desde, cantidad)` — returns next N dates with available slots starting from `desde + 1 day`

### CalendarView.jsx (standalone)
- Week view: 6-column grid (Mon–Sat), events positioned absolutely by time, overlap resolution (side-by-side columns)
- Day view: 3 professional columns (Box 1/2/3), full 09:00–18:00 time grid
- Event detail panel: slide-in on click with full patient/service/payment data
- Google Calendar: **auto-connects on mount** (OAuth popup fires immediately if credentials configured), then syncs the visible week. Manual Sync and Export day buttons remain available.

## Key Design Decisions

- **Inline CSS-in-JS**: No external CSS framework. All styles as inline JS objects. Do not introduce CSS files or Tailwind.
- **Data from JSON files**: All demo data lives in `src/data/`. The `dataService.js` is the single access point — components never import JSON directly.
- **Demo date**: `TODAY = new Date("2026-03-18T00:00:00")` hardcoded as the demo reference date.
- **Google Calendar is optional**: The app runs fully offline without `.env`. Integration activates only when `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY` are present.
- **No state management library**: React hooks only (`useState`, `useEffect`, `useRef`). No Redux, Zustand, or Context.
- **Environment variables**: Vite project → prefix is `VITE_*` and accessed via `import.meta.env.VITE_*`. Never use `process.env` or `REACT_APP_*`.

## Data IDs Convention

| Entity | Format | Example |
|---|---|---|
| Paciente | `pac-01` … `pac-45` | `pac-12` |
| Servicio | `srv-01` … `srv-10` | `srv-04` |
| Profesional | `prof-1` … `prof-3` | `prof-2` |
| Cita | `cita-001` … `cita-250` | `cita-073` |

Professional → service assignments:
- `prof-1` (Dra. Muñoz, General): `srv-01 02 05 07 08 10`
- `prof-2` (Dr. Carrasco, Ortodoncia): `srv-03 10`
- `prof-3` (Dra. Soto, Endodoncia): `srv-04 06 09 10`

## Status Normalization

`dataService.js` maps Spanish estados → English keys used by `StatusBadge`:

| JSON (`estado`) | Normalized (`status`) |
|---|---|
| `completada` | `completed` |
| `confirmada` | `confirmed` |
| `pendiente` | `pending` |
| `no-show` | `no-show` |
| `cancelada` | `cancelled` |
| `reprogramada` | `rescheduled` |

## Styling Conventions

- **Color palette**: `#2C2A26` dark text · `#E8E5E0` borders · `#F5F3F0` background · `#A8A49E` muted text
- **Professional colors**: Muñoz `#4A90D9` · Carrasco `#E8734A` · Soto `#6BBF59`
- **Typography**: DM Sans (Google Fonts), weights 400/500/600/700
- **Animations**: `fadeIn`, `slideUp`, `pulse`, `pulseRing`, `waveBar` — defined in the global `<style>` tag inside `App()`
- **Border radius**: 14px for cards, 10px for inner panels, 8px for buttons/inputs

## Common Patterns

```jsx
// Professional filter select (scalable, avoids layout breaking with more professionals)
<select value={filtroProf || ""} onChange={e => setFiltroProf(e.target.value || null)}>
  <option value="">Todos los profesionales</option>
  {profesionales.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
</select>

// Status badge
<StatusBadge status={cita.status} />   // uses normalized English key

// Enrich a cita (dataService already does this, don't re-fetch)
cita.paciente    // full paciente object
cita.servicio    // full servicio object
cita.profesional // full profesional object
cita.date        // JS Date object (fecha + hora_inicio)
cita.status      // normalized English key
```

## Google Calendar Integration

Requires `.env` with `VITE_GOOGLE_CLIENT_ID` + `VITE_GOOGLE_API_KEY`. See `docs/SETUP-GOOGLE-API.md`.

OAuth2 uses Google Identity Services (GIS) popup flow — no redirect, no backend. Token stored in module-level variable in `googleCalendar.js` (not localStorage). App must be running on `http://localhost:5173` (authorized origin in Google Cloud Console).

**Auto-connect behavior**: `CalendarView` calls `initGoogleCalendar()` + `signIn()` automatically on mount. The OAuth popup fires immediately when the tab is opened (if credentials are configured). No manual "Connect" click required.

Key functions:
- `initGoogleCalendar()` — loads GAPI + GIS scripts, initializes client
- `signIn()` — triggers OAuth popup, returns access token
- `citaToGCalEvent({ cita, paciente, servicio, profesional })` — converts app format to GCal event
- `gCalEventToAppFormat(event)` — converts GCal event to app-compatible format
