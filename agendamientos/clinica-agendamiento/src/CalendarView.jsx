/**
 * CalendarView.jsx
 * Vista de calendario semanal/diaria con integración opcional a Google Calendar.
 * Datos primarios: historial-citas.json vía dataService.
 * Overlay: eventos reales de Google Calendar (cuando está conectado).
 */

import { useState, useEffect, useCallback } from "react";
import { getCitas, getProfesionales } from "./services/dataService.js";
import {
  initGoogleCalendar,
  signIn,
  signOut,
  isSignedIn,
  listEvents,
  createEvent,
  citaToGCalEvent,
  gCalEventToAppFormat,
} from "./services/googleCalendar.js";
import { isGoogleConfigured } from "./config/google.js";

// ─── Constantes de layout ────────────────────────────────────────────────────
const HOUR_H    = 64;   // px por hora
const START_H   = 9;
const END_H     = 18;
const TOTAL_H   = (END_H - START_H) * HOUR_H; // 576px
const DAYS_ES   = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const MONTHS_ES = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function timeToMin(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(":").map(Number);
  return (h - START_H) * 60 + m;
}

function getEventTop(hora_inicio)    { return (timeToMin(hora_inicio) / 60) * HOUR_H; }
function getEventHeight(durMin = 30) { return Math.max((durMin / 60) * HOUR_H - 3, 18); }

/** Devuelve el lunes de la semana de la fecha dada */
function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth()    === b.getMonth()    &&
         a.getDate()     === b.getDate();
}

function fmtDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

/** Resuelve solapamientos: devuelve eventos con {_col, _cols} para posicionarlos lado a lado */
function resolveOverlaps(events) {
  const sorted = [...events].sort((a, b) => a.hora_inicio?.localeCompare(b.hora_inicio));
  const result = [];

  // Acumular grupos de solapamiento
  let activeGroup = [];
  let groupEnd = 0;

  for (const evt of sorted) {
    const start = timeToMin(evt.hora_inicio);
    const dur   = evt.servicio?.duracion_min || evt._durMin || 30;
    const end   = start + dur;

    if (start >= groupEnd) {
      // Nuevo grupo — asignar columnas al grupo anterior
      if (activeGroup.length) assignCols(activeGroup, result);
      activeGroup = [{ ...evt, _start: start, _end: end }];
      groupEnd = end;
    } else {
      activeGroup.push({ ...evt, _start: start, _end: end });
      groupEnd = Math.max(groupEnd, end);
    }
  }
  if (activeGroup.length) assignCols(activeGroup, result);

  return result;
}

function assignCols(group, result) {
  const cols = group.length;
  group.forEach((evt, i) => {
    result.push({ ...evt, _col: i, _cols: cols });
  });
}

// ─── Componente principal ────────────────────────────────────────────────────

export default function CalendarView({ onBack }) {
  const TODAY = new Date("2026-03-18T00:00:00");

  const [weekStart,      setWeekStart]      = useState(() => getMonday(TODAY));
  const [viewMode,       setViewMode]       = useState("week"); // "week" | "day"
  const [selectedDay,    setSelectedDay]    = useState(TODAY);
  const [selectedEvent,  setSelectedEvent]  = useState(null);
  const [filterProf,     setFilterProf]     = useState(null);

  // Google Calendar state
  const [gcalState,      setGcalState]      = useState("idle"); // idle|loading|connected|error|unconfigured
  const [gcalError,      setGcalError]      = useState(null);
  const [gcalEvents,     setGcalEvents]     = useState([]);
  const [syncStatus,     setSyncStatus]     = useState(null); // null | "syncing" | "done" | "error"
  const [exportStatus,   setExportStatus]   = useState(null);

  const profesionales = getProfesionales();

  // Días de la semana (Lun-Sáb = 6 días)
  const weekDays = [...Array(6)].map((_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  // Citas de la semana desde dataService
  const weekCitas = getCitas({
    desde: weekDays[0],
    hasta: weekDays[weekDays.length - 1],
    ...(filterProf ? { profesionalId: filterProf } : {}),
  });

  // Citas del día seleccionado (vista diaria)
  const dayCitas = getCitas({
    desde: selectedDay,
    hasta: selectedDay,
    ...(filterProf ? { profesionalId: filterProf } : {}),
  });

  // Mezcla citas locales + GCal (sin duplicados por appCitaId)
  function mergeWithGCal(localCitas) {
    if (!gcalEvents.length) return localCitas;
    const localIds = new Set(localCitas.map(c => c.id));
    const extras   = gcalEvents.filter(e => !e.appCitaId || !localIds.has(e.appCitaId));
    return [...localCitas, ...extras];
  }

  // ─── Inicialización GCal al montar: conectar automáticamente ───────────
  useEffect(() => {
    if (!isGoogleConfigured()) {
      setGcalState("unconfigured");
      return;
    }
    initGoogleCalendar()
      .then(async () => {
        setGcalState("loading");
        if (!isSignedIn()) await signIn();
        setGcalState("connected");
      })
      .catch((e) => { setGcalState("error"); setGcalError(e.message); });
  }, []);

  // ─── Google Calendar: Conectar ───────────────────────────────────────────
  const handleConnect = useCallback(async () => {
    try {
      setGcalState("loading");
      if (!isSignedIn()) await signIn();
      setGcalState("connected");
      await handleSync();
    } catch (e) {
      setGcalState("error");
      setGcalError(e.message);
    }
  }, [weekDays]);

  // ─── Google Calendar: Sincronizar ────────────────────────────────────────
  const handleSync = useCallback(async () => {
    setSyncStatus("syncing");
    try {
      const desde = new Date(weekDays[0]);
      const hasta = new Date(weekDays[weekDays.length - 1]);
      hasta.setHours(23, 59, 59);
      const events = await listEvents(desde, hasta);
      setGcalEvents(events.map(gCalEventToAppFormat));
      setSyncStatus("done");
      setTimeout(() => setSyncStatus(null), 2500);
    } catch (e) {
      setSyncStatus("error");
      setGcalError(e.message);
    }
  }, [weekDays]);

  // Resincronizar al cambiar semana si está conectado
  useEffect(() => {
    if (gcalState === "connected") handleSync();
  }, [weekStart]);

  // ─── Exportar citas del día a GCal ───────────────────────────────────────
  const handleExportDay = useCallback(async () => {
    if (gcalState !== "connected") { await handleConnect(); return; }
    setExportStatus("exporting");
    let count = 0;
    try {
      for (const cita of dayCitas.filter(c => c.status !== "cancelled")) {
        if (!cita.paciente || !cita.servicio || !cita.profesional) continue;
        const eventData = citaToGCalEvent({
          cita,
          paciente:    cita.paciente,
          servicio:    cita.servicio,
          profesional: cita.profesional,
        });
        await createEvent(eventData);
        count++;
      }
      setExportStatus(`done:${count}`);
      setTimeout(() => setExportStatus(null), 4000);
    } catch (e) {
      setExportStatus("error");
      setGcalError(e.message);
    }
  }, [gcalState, dayCitas]);

  // ─── Horas en el eje Y ───────────────────────────────────────────────────
  const timeSlots = [];
  for (let h = START_H; h < END_H; h++) {
    timeSlots.push(`${String(h).padStart(2,"0")}:00`);
    timeSlots.push(`${String(h).padStart(2,"0")}:30`);
  }

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <button onClick={onBack} style={btnStyle("#fff", "#E8E5E0", "#6B6860")}>← Volver</button>

        {/* Navegación semana */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button onClick={() => setWeekStart(d => { const n=new Date(d); n.setDate(n.getDate()-7); return n; })} style={btnStyle("#fff","#E8E5E0","#2C2A26")}>‹</button>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#2C2A26", minWidth: 170, textAlign: "center" }}>
            {DAYS_ES[weekDays[0].getDay()]} {weekDays[0].getDate()} — {DAYS_ES[weekDays[5].getDay()]} {weekDays[5].getDate()} {MONTHS_ES[weekDays[5].getMonth()]} {weekDays[5].getFullYear()}
          </span>
          <button onClick={() => setWeekStart(d => { const n=new Date(d); n.setDate(n.getDate()+7); return n; })} style={btnStyle("#fff","#E8E5E0","#2C2A26")}>›</button>
          <button onClick={() => setWeekStart(getMonday(TODAY))} style={{ ...btnStyle("#F5F3F0","#E8E5E0","#2C2A26"), fontSize: 11 }}>Hoy</button>
        </div>

        {/* Vista */}
        <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", border: "1px solid #E8E5E0" }}>
          {[["week","Semana"],["day","Día"]].map(([v,l]) => (
            <button key={v} onClick={() => setViewMode(v)} style={{
              padding: "6px 14px", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600,
              background: viewMode === v ? "#2C2A26" : "#fff",
              color: viewMode === v ? "#fff" : "#6B6860",
            }}>{l}</button>
          ))}
        </div>

        {/* Filtro profesional */}
        <div style={{ display: "flex", gap: 4 }}>
          <button onClick={() => setFilterProf(null)} style={btnStyle(!filterProf?"#2C2A26":"#fff", !filterProf?"#2C2A26":"#E8E5E0", !filterProf?"#fff":"#6B6860")}>
            Todos
          </button>
          {profesionales.map(p => (
            <button key={p.id} onClick={() => setFilterProf(filterProf===p.id?null:p.id)} style={{
              ...btnStyle(filterProf===p.id?p.color_hex+"25":"#fff", filterProf===p.id?p.color_hex:"#E8E5E0", filterProf===p.id?p.color_hex:"#6B6860"),
              borderWidth: filterProf===p.id?2:1,
            }}>
              {p.nombre.split(" ")[1]}
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {/* Google Calendar controls */}
        <GCalControls
          state={gcalState}
          syncStatus={syncStatus}
          exportStatus={exportStatus}
          gcalError={gcalError}
          onConnect={handleConnect}
          onSync={handleSync}
          onExport={handleExportDay}
          onDisconnect={() => { signOut(); setGcalState("idle"); setGcalEvents([]); }}
        />
      </div>

      {/* Cuerpo */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr" + (selectedEvent ? " 300px" : ""), gap: 16 }}>
        {viewMode === "week"
          ? <WeekView
              weekDays={weekDays}
              allCitas={mergeWithGCal(weekCitas)}
              profesionales={profesionales}
              timeSlots={timeSlots}
              selectedDay={selectedDay}
              today={TODAY}
              onSelectEvent={setSelectedEvent}
              onSelectDay={(d) => { setSelectedDay(d); setViewMode("day"); }}
            />
          : <DayView
              day={selectedDay}
              allCitas={mergeWithGCal(dayCitas)}
              profesionales={profesionales}
              timeSlots={timeSlots}
              today={TODAY}
              onSelectEvent={setSelectedEvent}
            />
        }

        {selectedEvent && (
          <EventDetail
            event={selectedEvent}
            profesionales={profesionales}
            onClose={() => setSelectedEvent(null)}
          />
        )}
      </div>
    </div>
  );
}

// ─── Sub-componente: WeekView ─────────────────────────────────────────────────

function WeekView({ weekDays, allCitas, profesionales, timeSlots, today, onSelectEvent, onSelectDay }) {
  const profMap = Object.fromEntries(profesionales.map(p => [p.id, p]));

  const citasByDay = {};
  for (const day of weekDays) {
    const key = fmtDate(day);
    citasByDay[key] = resolveOverlaps(
      allCitas.filter(c => c.fecha === key)
    );
  }

  const isToday = (d) => isSameDay(d, today);

  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", overflow: "hidden" }}>
      {/* Day headers */}
      <div style={{ display: "grid", gridTemplateColumns: "50px repeat(6, 1fr)", borderBottom: "2px solid #E8E5E0" }}>
        <div />
        {weekDays.map((d, i) => {
          const isTod = isToday(d);
          const isSun = d.getDay() === 0;
          return (
            <div key={i}
              onClick={() => onSelectDay(d)}
              style={{
                padding: "10px 8px", textAlign: "center", borderLeft: "1px solid #E8E5E0",
                cursor: "pointer", transition: "background 0.15s",
                background: isTod ? "#2C2A2608" : "transparent",
              }}
              onMouseEnter={e => e.currentTarget.style.background = "#F5F3F0"}
              onMouseLeave={e => e.currentTarget.style.background = isTod ? "#2C2A2608" : "transparent"}>
              <div style={{ fontSize: 10, color: isTod ? "#4A90D9" : "#A8A49E", fontWeight: 600, textTransform: "uppercase" }}>
                {DAYS_ES[d.getDay()]}
              </div>
              <div style={{
                fontSize: 18, fontWeight: 700, marginTop: 2,
                color: isTod ? "#fff" : isSun ? "#C62828" : "#2C2A26",
                background: isTod ? "#4A90D9" : "transparent",
                borderRadius: "50%", width: 32, height: 32,
                display: "flex", alignItems: "center", justifyContent: "center",
                margin: "2px auto 0",
              }}>
                {d.getDate()}
              </div>
              <div style={{ fontSize: 10, color: "#A8A49E", marginTop: 2 }}>
                {(citasByDay[fmtDate(d)] || []).length} citas
              </div>
            </div>
          );
        })}
      </div>

      {/* Time grid */}
      <div style={{ overflowY: "auto", maxHeight: "calc(100vh - 280px)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "50px repeat(6, 1fr)" }}>
          {/* Time labels column */}
          <div style={{ position: "relative", height: TOTAL_H }}>
            {timeSlots.filter((_,i) => i%2===0).map((t, i) => (
              <div key={t} style={{
                position: "absolute", top: i * HOUR_H - 8,
                fontSize: 10, color: "#A8A49E", fontWeight: 500,
                width: 48, textAlign: "right", paddingRight: 6,
              }}>{t}</div>
            ))}
          </div>

          {/* Day columns */}
          {weekDays.map((day, di) => {
            const key = fmtDate(day);
            const dayEvents = citasByDay[key] || [];
            const isTod = isToday(day);

            return (
              <div key={di} style={{
                position: "relative", height: TOTAL_H,
                borderLeft: "1px solid #E8E5E0",
                background: isTod ? "#FAFBFF" : "transparent",
              }}>
                {/* Hour lines */}
                {timeSlots.map((t, i) => (
                  <div key={t} style={{
                    position: "absolute", top: (i / 2) * HOUR_H,
                    width: "100%", height: 1,
                    background: i % 2 === 0 ? "#E8E5E0" : "#F3F1EE",
                  }} />
                ))}

                {/* Events */}
                {dayEvents.map((evt) => {
                  const prof = profMap[evt.profesional_id];
                  const color = evt.isFromGCal ? evt.displayColor : (prof?.color_hex || "#4A90D9");
                  const dur = evt.servicio?.duracion_min || evt._durMin || 30;
                  const cols = evt._cols || 1;
                  const col  = evt._col  || 0;
                  const w = (1 / cols) * 100;
                  const l = (col / cols) * 100;

                  return (
                    <div
                      key={evt.id}
                      onClick={(e) => { e.stopPropagation(); onSelectEvent(evt); }}
                      title={`${evt.hora_inicio} — ${evt.paciente?.nombre || evt.summary || "Evento"}\n${evt.servicio?.nombre || ""}`}
                      style={{
                        position: "absolute",
                        top:    getEventTop(evt.hora_inicio),
                        height: getEventHeight(dur),
                        left:   `calc(${l}% + 2px)`,
                        width:  `calc(${w}% - 4px)`,
                        background: color + "22",
                        borderLeft: `3px solid ${color}`,
                        borderRadius: 4,
                        padding: "2px 4px",
                        cursor: "pointer",
                        overflow: "hidden",
                        transition: "filter 0.15s",
                        zIndex: 1,
                      }}
                      onMouseEnter={e => e.currentTarget.style.filter = "brightness(0.93)"}
                      onMouseLeave={e => e.currentTarget.style.filter = "none"}>
                      <div style={{ fontSize: 10, fontWeight: 700, color, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {evt.hora_inicio} {evt.paciente ? `${evt.paciente.nombre}` : evt.summary || ""}
                      </div>
                      {dur >= 30 && (
                        <div style={{ fontSize: 9, color: "#6B6860", lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {evt.servicio?.nombre || ""}
                          {evt.isFromGCal && " 🗓"}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Sub-componente: DayView ─────────────────────────────────────────────────

function DayView({ day, allCitas, profesionales, timeSlots, today, onSelectEvent }) {
  const isToday = isSameDay(day, today);

  const citasByProf = {};
  for (const prof of profesionales) {
    citasByProf[prof.id] = resolveOverlaps(
      allCitas.filter(c => c.profesional_id === prof.id)
    );
  }

  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", overflow: "hidden" }}>
      {/* Header del día */}
      <div style={{ padding: "12px 16px", borderBottom: "2px solid #E8E5E0", display: "flex", alignItems: "center", gap: 12 }}>
        <div>
          <div style={{ fontSize: 13, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase" }}>
            {DAYS_ES[day.getDay()]}
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: isToday ? "#4A90D9" : "#2C2A26", lineHeight: 1 }}>
            {day.getDate()} {MONTHS_ES[day.getMonth()]} {day.getFullYear()}
            {isToday && <span style={{ fontSize: 12, color: "#4A90D9", marginLeft: 8 }}>Hoy</span>}
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          {profesionales.map(p => (
            <div key={p.id} style={{ fontSize: 11, color: "#6B6860" }}>
              <span style={{ color: p.color_hex, fontWeight: 700 }}>●</span> {citasByProf[p.id]?.length || 0}
            </div>
          ))}
        </div>
      </div>

      <div style={{ overflowY: "auto", maxHeight: "calc(100vh - 280px)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "50px repeat(3, 1fr)" }}>
          {/* Professional headers */}
          <div style={{ gridColumn: "1", gridRow: "1" }} />
          {profesionales.map((prof, i) => (
            <div key={prof.id} style={{
              gridColumn: i + 2, gridRow: 1,
              padding: "10px 12px", borderLeft: "1px solid #E8E5E0",
              borderBottom: "1px solid #E8E5E0",
              background: prof.color_hex + "0A",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: prof.color_hex }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#2C2A26" }}>{prof.nombre}</div>
                  <div style={{ fontSize: 10, color: "#A8A49E" }}>{prof.especialidad} · Box {prof.box}</div>
                </div>
              </div>
            </div>
          ))}

          {/* Time + grids */}
          <div style={{ position: "relative", height: TOTAL_H, gridColumn: 1, gridRow: 2 }}>
            {timeSlots.filter((_,i) => i%2===0).map((t, i) => (
              <div key={t} style={{
                position: "absolute", top: i * HOUR_H - 8,
                fontSize: 10, color: "#A8A49E", fontWeight: 500,
                width: 48, textAlign: "right", paddingRight: 6,
              }}>{t}</div>
            ))}
          </div>

          {profesionales.map((prof, pi) => {
            const profEvents = citasByProf[prof.id] || [];
            return (
              <div key={prof.id} style={{
                position: "relative", height: TOTAL_H,
                borderLeft: "1px solid #E8E5E0", gridColumn: pi + 2, gridRow: 2,
              }}>
                {/* Grid lines */}
                {timeSlots.map((t, i) => (
                  <div key={t} style={{
                    position: "absolute", top: (i / 2) * HOUR_H,
                    width: "100%", height: 1,
                    background: i % 2 === 0 ? "#E8E5E0" : "#F3F1EE",
                  }} />
                ))}

                {/* Events */}
                {profEvents.map((evt) => {
                  const dur   = evt.servicio?.duracion_min || 30;
                  const color = prof.color_hex;
                  const cols  = evt._cols || 1;
                  const col   = evt._col  || 0;
                  const w = (1 / cols) * 100;
                  const l = (col / cols) * 100;

                  return (
                    <div
                      key={evt.id}
                      onClick={(e) => { e.stopPropagation(); onSelectEvent(evt); }}
                      style={{
                        position: "absolute",
                        top:    getEventTop(evt.hora_inicio),
                        height: getEventHeight(dur),
                        left:   `calc(${l}% + 3px)`,
                        width:  `calc(${w}% - 6px)`,
                        background: color + "18",
                        border: `1px solid ${color}40`,
                        borderLeft: `4px solid ${color}`,
                        borderRadius: 5,
                        padding: "4px 7px",
                        cursor: "pointer",
                        overflow: "hidden",
                        transition: "box-shadow 0.15s",
                        zIndex: 1,
                      }}
                      onMouseEnter={e => e.currentTarget.style.boxShadow = `0 2px 8px ${color}40`}
                      onMouseLeave={e => e.currentTarget.style.boxShadow = "none"}>
                      <div style={{ fontSize: 11, fontWeight: 700, color, lineHeight: 1.3 }}>
                        {evt.hora_inicio}–{evt.hora_fin}
                      </div>
                      {dur >= 20 && (
                        <div style={{ fontSize: 12, fontWeight: 600, color: "#2C2A26", lineHeight: 1.3, marginTop: 1 }}>
                          {evt.paciente ? `${evt.paciente.nombre} ${evt.paciente.apellido.split(" ")[0]}` : evt.summary || "—"}
                        </div>
                      )}
                      {dur >= 30 && (
                        <div style={{ fontSize: 10, color: "#6B6860", lineHeight: 1.2, marginTop: 1 }}>
                          {evt.servicio?.nombre || ""}
                          {evt.isFromGCal && " 🗓"}
                        </div>
                      )}
                      {dur >= 45 && evt.paciente && (
                        <div style={{ fontSize: 10, color: "#A8A49E", marginTop: 2 }}>
                          {evt.paciente.telefono}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Sub-componente: EventDetail ─────────────────────────────────────────────

function EventDetail({ event, profesionales, onClose }) {
  const prof = profesionales.find(p => p.id === event.profesional_id);
  const color = prof?.color_hex || "#4A90D9";

  const statusMap = {
    confirmed:   { bg: "#E8F5E9", color: "#2E7D32", label: "Confirmada" },
    pending:     { bg: "#FFF3E0", color: "#E65100", label: "Pendiente" },
    completed:   { bg: "#E3F2FD", color: "#1565C0", label: "Atendida" },
    "no-show":   { bg: "#FFEBEE", color: "#C62828", label: "No asistió" },
    cancelled:   { bg: "#F3E5F5", color: "#6A1B9A", label: "Cancelada" },
    rescheduled: { bg: "#FFF8E1", color: "#F57F17", label: "Reagendada" },
    confirmada:  { bg: "#E8F5E9", color: "#2E7D32", label: "Confirmada" },
  };
  const st = statusMap[event.status] || { bg: "#F5F3F0", color: "#8A8680", label: event.status };

  return (
    <div style={{
      background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0",
      overflow: "hidden", animation: "slideUp 0.2s ease",
    }}>
      <div style={{ background: color, padding: "16px 18px", position: "relative" }}>
        <button onClick={onClose} style={{
          position: "absolute", top: 10, right: 12,
          background: "rgba(255,255,255,0.2)", border: "none", borderRadius: 6,
          color: "#fff", cursor: "pointer", padding: "2px 8px", fontSize: 16,
        }}>×</button>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.8)", marginBottom: 2 }}>
          {event.fecha} · {event.hora_inicio}–{event.hora_fin}
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, color: "#fff" }}>
          {event.servicio?.nombre || event.summary || "Evento de Google Calendar"}
        </div>
      </div>

      <div style={{ padding: 16 }}>
        {/* Estado */}
        <span style={{ background: st.bg, color: st.color, padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600 }}>
          {st.label}
        </span>

        {/* Paciente */}
        {event.paciente && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 10, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Paciente</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#2C2A26" }}>
              {event.paciente.nombre} {event.paciente.apellido}
            </div>
            <div style={{ fontSize: 11, color: "#6B6860", marginTop: 2 }}>{event.paciente.rut}</div>
            <div style={{ fontSize: 11, color: "#6B6860" }}>{event.paciente.telefono}</div>
            <div style={{ fontSize: 11, color: "#6B6860" }}>{event.paciente.email}</div>
            <div style={{ fontSize: 11, color: "#6B6860", marginTop: 3 }}>
              {event.paciente.prevision}
              {event.paciente.isapre_nombre && ` · ${event.paciente.isapre_nombre}`}
            </div>
          </div>
        )}

        {/* Profesional */}
        {prof && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #F3F1EE" }}>
            <div style={{ fontSize: 10, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Profesional</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: color, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#2C2A26" }}>{prof.nombre}</div>
                <div style={{ fontSize: 11, color: "#A8A49E" }}>{prof.especialidad} · Box {prof.box}</div>
              </div>
            </div>
          </div>
        )}

        {/* Servicio + valor */}
        {event.servicio && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #F3F1EE" }}>
            <div style={{ fontSize: 10, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Servicio</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#2C2A26" }}>{event.servicio.nombre}</div>
            <div style={{ fontSize: 11, color: "#6B6860" }}>{event.servicio.duracion_min} min · {event.servicio.categoria}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#6BBF59", marginTop: 6 }}>
              ${event.servicio.precio_clp.toLocaleString("es-CL")}
            </div>
          </div>
        )}

        {/* Canal + pago */}
        {(event.canal_agendamiento || event.forma_pago) && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #F3F1EE", display: "flex", gap: 20 }}>
            {event.canal_agendamiento && (
              <div>
                <div style={{ fontSize: 10, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase" }}>Canal</div>
                <div style={{ fontSize: 12, color: "#2C2A26", marginTop: 2, fontWeight: 500 }}>{event.canal_agendamiento}</div>
              </div>
            )}
            {event.forma_pago && event.forma_pago !== "pendiente" && (
              <div>
                <div style={{ fontSize: 10, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase" }}>Pago</div>
                <div style={{ fontSize: 12, color: "#2C2A26", marginTop: 2, fontWeight: 500 }}>{event.forma_pago}</div>
              </div>
            )}
          </div>
        )}

        {/* Notas */}
        {event.notas && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #F3F1EE" }}>
            <div style={{ fontSize: 10, color: "#A8A49E", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Notas</div>
            <div style={{ fontSize: 12, color: "#6B6860", fontStyle: "italic" }}>{event.notas}</div>
          </div>
        )}

        {/* GCal indicator */}
        {event.isFromGCal && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #F3F1EE" }}>
            <a href={event.gcalLink} target="_blank" rel="noreferrer"
              style={{ fontSize: 11, color: "#4A90D9", textDecoration: "none", fontWeight: 600 }}>
              🗓 Ver en Google Calendar →
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Sub-componente: GCalControls ────────────────────────────────────────────

function GCalControls({ state, syncStatus, exportStatus, gcalError, onConnect, onSync, onExport, onDisconnect }) {
  if (state === "unconfigured") {
    return (
      <div style={{ fontSize: 11, color: "#A8A49E", background: "#FFF8E1", borderRadius: 8, padding: "6px 12px", border: "1px solid #FFE082" }}>
        ⚙️ Google Calendar no configurado — agrega <code style={{ fontSize: 10 }}>VITE_GOOGLE_*</code> en <code style={{ fontSize: 10 }}>.env</code>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div style={{ fontSize: 11, color: "#C62828", background: "#FFEBEE", borderRadius: 8, padding: "6px 12px", border: "1px solid #EF9A9A" }}>
        ❌ {gcalError || "Error de Google Calendar"}
      </div>
    );
  }

  if (state === "connected") {
    const isSyncing  = syncStatus === "syncing";
    const isDone     = syncStatus?.startsWith("done");
    const isExporting = exportStatus === "exporting";
    const exportDone  = exportStatus?.startsWith("done:");

    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 11, color: "#2E7D32", fontWeight: 600 }}>
          ✅ Google Calendar conectado
        </div>
        <button onClick={onSync} disabled={isSyncing} style={{
          ...btnStyle("#E3F2FD", "#1565C020", "#1565C0"),
          opacity: isSyncing ? 0.6 : 1,
        }}>
          {isSyncing ? "⟳ Sincronizando..." : isDone ? "✓ Sincronizado" : "↻ Sincronizar"}
        </button>
        <button onClick={onExport} disabled={isExporting} style={{
          ...btnStyle("#E8F5E9", "#2E7D3220", "#2E7D32"),
          opacity: isExporting ? 0.6 : 1,
        }}>
          {isExporting ? "Exportando..." : exportDone ? `✓ ${exportStatus.split(":")[1]} exportadas` : "↑ Exportar día"}
        </button>
        <button onClick={onDisconnect} style={btnStyle("#FFEBEE","#C6282820","#C62828")}>
          Desconectar
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={onConnect}
      disabled={state === "loading"}
      style={{
        ...btnStyle("#fff", "#4A90D9", "#4A90D9"),
        background: state === "loading" ? "#F5F3F0" : "#fff",
        display: "flex", alignItems: "center", gap: 6,
      }}>
      <span style={{ fontSize: 14 }}>🗓</span>
      {state === "loading" ? "Conectando..." : "Conectar Google Calendar"}
    </button>
  );
}

// ─── Estilos ─────────────────────────────────────────────────────────────────

function btnStyle(bg, borderColor, color) {
  return {
    padding: "6px 12px", borderRadius: 8, border: `1px solid ${borderColor}`,
    background: bg, color, fontSize: 12, fontWeight: 600, cursor: "pointer",
    transition: "all 0.15s",
  };
}
