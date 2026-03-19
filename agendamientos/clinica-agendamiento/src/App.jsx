import { useState, useEffect, useRef } from "react";
import { getCitasHoy, getCitas, getMetricas, getProfesionales, getServicios } from "./services/dataService.js";
import CalendarView from "./CalendarView.jsx";
import { initGoogleCalendar, signIn, isSignedIn, createEvent, citaToGCalEvent } from "./services/googleCalendar.js";
import { isGoogleConfigured } from "./config/google.js";

const CLINIC = {
  name: "Clínica Dental Sonrisa",
  address: "Av. O'Higgins 520, Chillán",
  phone: "+56 42 221 3456",
  hours: "Lun-Vie 9:00 - 18:00 | Sáb 9:00 - 13:00",
  professionals: [
    { id: 1, name: "Dra. Catalina Muñoz", specialty: "Odontología General", color: "#4A90D9" },
    { id: 2, name: "Dr. Felipe Carrasco", specialty: "Ortodoncia", color: "#E8734A" },
    { id: 3, name: "Dra. Valentina Soto", specialty: "Endodoncia", color: "#6BBF59" },
  ],
  services: [
    { name: "Limpieza dental", duration: 30, price: 25000 },
    { name: "Blanqueamiento", duration: 60, price: 120000 },
    { name: "Control ortodoncia", duration: 20, price: 15000 },
    { name: "Endodoncia", duration: 90, price: 180000 },
    { name: "Extracción simple", duration: 30, price: 35000 },
    { name: "Urgencia dental", duration: 30, price: 30000 },
  ],
};

const TODAY = new Date("2026-03-18T00:00:00");
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];


const WSP_FLOW = [
  { from: "patient", text: "Hola, quiero pedir una hora para limpieza dental", delay: 0 },
  { from: "bot", text: "¡Hola! 😊 Soy el asistente virtual de Clínica Dental Sonrisa. Con gusto te ayudo a agendar tu limpieza dental.\n\n¿Con qué profesional prefieres atenderte?\n\n1️⃣ Dra. Catalina Muñoz\n2️⃣ Dr. Felipe Carrasco\n3️⃣ Dra. Valentina Soto\n\nO escribe *cualquiera* si no tienes preferencia.", delay: 1200 },
  { from: "patient", text: "Con la Dra. Muñoz", delay: 2000 },
  { from: "bot", text: "Perfecto, Dra. Catalina Muñoz 👩‍⚕️\n\nEstos son los horarios disponibles más próximos:\n\n📅 *Miércoles 18 de Marzo*\n• 10:00 hrs\n• 15:30 hrs\n\n📅 *Jueves 19 de Marzo*\n• 09:00 hrs\n• 11:30 hrs\n• 16:00 hrs\n\n¿Cuál prefieres?", delay: 1500 },
  { from: "patient", text: "El jueves a las 11:30", delay: 2500 },
  { from: "bot", text: "Excelente elección ✅\n\nPara confirmar tu cita necesito:\n\n• Tu nombre completo\n• Tu RUT", delay: 1200 },
  { from: "patient", text: "Francisca Morales, 18.456.789-2", delay: 2000 },
  { from: "bot", text: "¡Listo, Francisca! Tu cita ha sido agendada:\n\n🦷 *Limpieza dental*\n👩‍⚕️ Dra. Catalina Muñoz\n📅 Jueves 19 de Marzo\n🕐 11:30 hrs\n📍 Av. O'Higgins 520, Chillán\n\n💰 Valor: $25.000\n\nTe enviaremos un recordatorio 24 hrs antes. Si necesitas reagendar, escribe *cambiar cita*.\n\n¡Te esperamos! 😊", delay: 1800 },
  { from: "system", text: "✅ Evento creado en Google Calendar\n📧 Email de confirmación enviado\n📋 Ficha paciente actualizada", delay: 800 },
];

const VOICE_TRANSCRIPT = [
  { speaker: "ai", text: "Clínica Dental Sonrisa, buenas tardes. Habla con Sofía, su asistente virtual. ¿En qué puedo ayudarle?", delay: 0 },
  { speaker: "patient", text: "Hola, necesito agendar una hora para mi hijo, tiene dolor de muelas.", delay: 2000 },
  { speaker: "ai", text: "Entiendo, lamento que su hijo tenga dolor. Para una urgencia dental le puedo ofrecer hora hoy. ¿Cuál es el nombre de su hijo y su edad?", delay: 1500 },
  { speaker: "patient", text: "Tomás Espinoza, tiene 12 años.", delay: 2000 },
  { speaker: "ai", text: "Perfecto. Para Tomás tengo disponible hoy a las 4 de la tarde con la Doctora Catalina Muñoz, o mañana a las 9 de la mañana con la Doctora Valentina Soto. ¿Cuál le acomoda más?", delay: 1800 },
  { speaker: "patient", text: "Hoy a las 4 por favor.", delay: 1500 },
  { speaker: "ai", text: "Listo. Le agendo a Tomás Espinoza hoy a las 4 de la tarde con la Doctora Muñoz. Son 30 mil pesos la consulta de urgencia. ¿Me confirma un correo para enviarle los datos?", delay: 2000 },
  { speaker: "patient", text: "Si, es tespinoza@gmail.com", delay: 1500 },
  { speaker: "ai", text: "Perfecto. Ya le envié la confirmación al correo. Recuerde traer los documentos de Tomás. Que se mejore pronto. ¡Hasta luego!", delay: 1500 },
];

const StatusBadge = ({ status }) => {
  const map = {
    confirmed:   { bg: "#E8F5E9", color: "#2E7D32", label: "Confirmada" },
    pending:     { bg: "#FFF3E0", color: "#E65100", label: "Pendiente" },
    completed:   { bg: "#E3F2FD", color: "#1565C0", label: "Atendida" },
    "no-show":   { bg: "#FFEBEE", color: "#C62828", label: "No asistió" },
    cancelled:   { bg: "#F3E5F5", color: "#6A1B9A", label: "Cancelada" },
    rescheduled: { bg: "#FFF8E1", color: "#F57F17", label: "Reagendada" },
  };
  const s = map[status] || { bg: "#F5F3F0", color: "#8A8680", label: status };
  return (
    <span style={{ background: s.bg, color: s.color, padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, letterSpacing: 0.3 }}>
      {s.label}
    </span>
  );
};

function Dashboard({ onNavigate }) {
  const [filtroProf, setFiltroProf] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState(null);

  const profesionales = getProfesionales();
  const metricas = getMetricas();

  // Citas de hoy, opcionalmente filtradas
  const allTodayApps = getCitasHoy();
  const todayApps = allTodayApps.filter(a =>
    (!filtroProf   || a.profesional_id === filtroProf) &&
    (!filtroEstado || a.status === filtroEstado)
  );

  const confirmed  = allTodayApps.filter(a => a.status === "confirmed").length;
  const pending    = allTodayApps.filter(a => a.status === "pending").length;
  const noShows    = allTodayApps.filter(a => a.status === "no-show").length;

  // Ingreso proyectado: próximos 7 días desde historial
  const proximas = getCitas({ desde: TODAY, hasta: (() => { const d = new Date(TODAY); d.setDate(d.getDate() + 6); return d; })() });
  const ingresoProyectado = proximas
    .filter(a => a.status !== "no-show" && a.status !== "cancelled")
    .reduce((s, a) => s + (a.servicio?.precio_clp || 0), 0);

  const { variacion, mes_actual } = metricas;

  const kpiCards = [
    {
      label: "Citas hoy",
      value: allTodayApps.length,
      sub: `${confirmed} confirmadas · ${pending} pendientes`,
      icon: "📅",
      accent: "#4A90D9",
      badge: mes_actual.citas_hasta_hoy + " en el mes",
    },
    {
      label: "Pendientes hoy",
      value: pending,
      sub: "Requieren confirmación",
      icon: "⏳",
      accent: "#E8734A",
      badge: null,
    },
    {
      label: "No-shows (hoy)",
      value: noShows,
      sub: noShows > 0 ? `≈ $${(noShows * 28000).toLocaleString("es-CL")} perdidos` : "Sin ausencias hoy",
      icon: "❌",
      accent: "#C62828",
      badge: `Tasa mes: ${(metricas.ultimo_mes.tasa_no_show * 100).toFixed(1)}% · ${variacion.no_shows} vs feb`,
    },
    {
      label: "Ingreso proyectado",
      value: `$${Math.round(ingresoProyectado / 1000)}k`,
      sub: "Próximos 7 días",
      icon: "💰",
      accent: "#6BBF59",
      badge: `${variacion.ingresos} vs mes anterior`,
    },
  ];

  const estadoOpts = [
    { value: null,        label: "Todos" },
    { value: "confirmed", label: "Confirmadas" },
    { value: "pending",   label: "Pendientes" },
    { value: "completed", label: "Atendidas" },
    { value: "no-show",   label: "No asistió" },
  ];

  return (
    <div>
      {/* KPI cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 28 }}>
        {kpiCards.map((card, i) => (
          <div key={i} style={{
            background: "#fff", borderRadius: 14, padding: "20px 18px", border: "1px solid #E8E5E0",
            position: "relative", overflow: "hidden"
          }}>
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: card.accent }} />
            <div style={{ fontSize: 13, color: "#8A8680", marginBottom: 6, fontWeight: 500 }}>{card.icon} {card.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#2C2A26", letterSpacing: -1 }}>{card.value}</div>
            <div style={{ fontSize: 11, color: "#A8A49E", marginTop: 4 }}>{card.sub}</div>
            {card.badge && (
              <div style={{ marginTop: 8, fontSize: 10, color: card.accent, fontWeight: 600,
                background: card.accent + "15", borderRadius: 6, padding: "2px 7px", display: "inline-block" }}>
                {card.badge}
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 20 }}>
        {/* Agenda de hoy con filtros */}
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "1px solid #E8E5E0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontWeight: 700, fontSize: 15, color: "#2C2A26" }}>
                Agenda de hoy — {DAYS[TODAY.getDay()]} {TODAY.getDate()} {MONTHS[TODAY.getMonth()]}
              </span>
              <span style={{ fontSize: 12, color: "#A8A49E" }}>{todayApps.length} citas</span>
            </div>
            {/* Filtros */}
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {/* Filtro profesional — select */}
              <select
                value={filtroProf || ""}
                onChange={e => setFiltroProf(e.target.value || null)}
                style={{
                  padding: "5px 10px", borderRadius: 8, border: "1px solid",
                  borderColor: filtroProf ? "#4A90D9" : "#E8E5E0",
                  background: filtroProf ? "#EEF5FD" : "#fff",
                  color: filtroProf ? "#1565C0" : "#6B6860",
                  fontSize: 11, fontWeight: 600, cursor: "pointer",
                  outline: "none", appearance: "none",
                  paddingRight: 24,
                  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%238A8680'/%3E%3C/svg%3E")`,
                  backgroundRepeat: "no-repeat",
                  backgroundPosition: "right 8px center",
                }}>
                <option value="">Todos los profesionales</option>
                {profesionales.map(p => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>

              {/* Separador */}
              <div style={{ width: 1, height: 20, background: "#E8E5E0" }} />

              {/* Filtro estado — botones (pocos, fijos) */}
              {estadoOpts.map(opt => (
                <button key={String(opt.value)} onClick={() => setFiltroEstado(opt.value)} style={{
                  padding: "4px 10px", borderRadius: 8, border: "1px solid",
                  borderColor: filtroEstado === opt.value ? "#2C2A26" : "#E8E5E0",
                  background: filtroEstado === opt.value ? "#2C2A26" : "#fff",
                  color: filtroEstado === opt.value ? "#fff" : "#6B6860",
                  fontSize: 11, fontWeight: 600, cursor: "pointer"
                }}>{opt.label}</button>
              ))}
            </div>
          </div>

          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {todayApps.length === 0 ? (
              <div style={{ padding: "32px 20px", textAlign: "center", color: "#A8A49E", fontSize: 13 }}>
                Sin citas con los filtros seleccionados
              </div>
            ) : todayApps.map((app, i) => (
              <div key={app.id} style={{
                padding: "12px 20px", borderBottom: "1px solid #F3F1EE",
                display: "grid", gridTemplateColumns: "70px 1fr 155px 100px", alignItems: "center", gap: 12,
                transition: "background 0.15s", cursor: "default"
              }}
              onMouseEnter={e => e.currentTarget.style.background = "#FAFAF8"}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                <span style={{ fontSize: 14, fontWeight: 600, color: "#2C2A26", fontVariantNumeric: "tabular-nums" }}>
                  {app.hora_inicio}
                </span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#2C2A26" }}>
                    {app.paciente ? `${app.paciente.nombre} ${app.paciente.apellido}` : "—"}
                  </div>
                  <div style={{ fontSize: 11, color: "#A8A49E" }}>
                    {app.servicio?.nombre} · {app.servicio?.duracion_min} min
                    {app.canal_agendamiento === "whatsapp" && <span style={{ marginLeft: 6, color: "#25D366", fontWeight: 600 }}>· WA</span>}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: app.profesional?.color }} />
                  <span style={{ fontSize: 11, color: "#6B6860" }}>
                    {app.profesional?.nombre.split(" ").slice(0, 2).join(" ")}
                  </span>
                </div>
                <div style={{ textAlign: "right" }}><StatusBadge status={app.status} /></div>
              </div>
            ))}
          </div>
        </div>

        {/* Panel derecho */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Canales activos */}
          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 20 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#2C2A26", marginBottom: 14 }}>Canales activos</div>
            {[
              { name: "WhatsApp Bot", status: "online", msgs: `${metricas.ultimo_mes.citas_por_canal.whatsapp} conv. último mes`, icon: "💬" },
              { name: "Agente de Voz IA", status: "online", msgs: "Integrado con n8n + ElevenLabs", icon: "📞" },
              { name: "Google Calendar", status: "synced", msgs: "Sincronizado en tiempo real", icon: "📅" },
              { name: "Email confirmación", status: "online", msgs: `${metricas.ultimo_mes.total_citas} emails último mes`, icon: "📧" },
            ].map((ch, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: i < 3 ? "1px solid #F3F1EE" : "none" }}>
                <span style={{ fontSize: 18 }}>{ch.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#2C2A26" }}>{ch.name}</div>
                  <div style={{ fontSize: 10, color: "#A8A49E" }}>{ch.msgs}</div>
                </div>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: ch.status === "synced" ? "#4A90D9" : "#4CAF50" }} />
              </div>
            ))}
          </div>

          {/* Resumen mensual rápido */}
          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 20 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#2C2A26", marginBottom: 12 }}>
              Resumen — {metricas.mes_actual.periodo}
            </div>
            {[
              { label: "Citas realizadas", value: metricas.mes_actual.completadas_hasta_hoy, total: metricas.mes_actual.citas_hasta_hoy, color: "#4A90D9" },
              { label: "Ingreso acumulado", value: `$${(metricas.mes_actual.ingreso_hasta_hoy / 1000000).toFixed(1)}M`, total: null, color: "#6BBF59" },
              { label: "Ocup. proyectada", value: `${(metricas.mes_actual.proyeccion_fin_mes.tasa_ocupacion * 100).toFixed(0)}%`, total: null, color: "#E8734A" },
            ].map((row, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: i < 2 ? "1px solid #F3F1EE" : "none" }}>
                <span style={{ fontSize: 11, color: "#8A8680" }}>{row.label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: row.color }}>
                  {row.value}{row.total ? <span style={{ fontSize: 10, color: "#A8A49E", fontWeight: 400 }}> / {row.total}</span> : ""}
                </span>
              </div>
            ))}
          </div>

          <div style={{
            background: "linear-gradient(135deg, #1A3A2A 0%, #2C5A40 100%)", borderRadius: 14, padding: 20, color: "#fff", cursor: "pointer",
            transition: "transform 0.2s, box-shadow 0.2s"
          }}
          onClick={() => onNavigate("whatsapp")}
          onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,0.15)"; }}
          onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.boxShadow = "none"; }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>💬</div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Ver Demo WhatsApp</div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>Simula una conversación real de agendamiento</div>
          </div>

          <div style={{
            background: "linear-gradient(135deg, #2A1A3A 0%, #4A2C6A 100%)", borderRadius: 14, padding: 20, color: "#fff", cursor: "pointer",
            transition: "transform 0.2s, box-shadow 0.2s"
          }}
          onClick={() => onNavigate("voice")}
          onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,0.15)"; }}
          onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.boxShadow = "none"; }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>📞</div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Ver Demo Voz IA</div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>Simula una llamada con agente de voz</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function WhatsAppDemo({ onBack }) {
  const [messages, setMessages] = useState([]);
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [calendarEvent, setCalendarEvent] = useState(null);
  const [gcalState, setGcalState] = useState("idle"); // idle|loading|success|error
  const [gcalResult, setGcalResult] = useState(null);
  const chatRef = useRef(null);

  const startDemo = () => {
    setMessages([]);
    setStep(0);
    setRunning(true);
    setCalendarEvent(null);
    setGcalState("idle");
    setGcalResult(null);
  };

  // Datos de la cita simulada en el demo WhatsApp
  const DEMO_BOOKING = {
    cita: { id: "demo-wsp-001", fecha: "2026-03-19", hora_inicio: "11:30", hora_fin: "12:00",
            profesional_id: "prof-1", servicio_id: "srv-01", canal_agendamiento: "whatsapp" },
    paciente: { nombre: "Francisca", apellido: "Morales Henríquez", rut: "18.456.789-2",
                telefono: "+56978901234", email: "fmorales@gmail.com", prevision: "Fonasa", isapre_nombre: null },
    servicio: { nombre: "Limpieza dental", duracion_min: 30, precio_clp: 25000, categoria: "Preventivo" },
    profesional: { nombre: "Dra. Catalina Muñoz", especialidad: "Odontología General",
                   box: 1, email: "c.munoz@clinicasonrisa.cl" },
  };

  const handleCreateGCalEvent = async () => {
    setGcalState("loading");
    try {
      if (isGoogleConfigured()) {
        await initGoogleCalendar();
        if (!isSignedIn()) await signIn();
        const eventData = citaToGCalEvent(DEMO_BOOKING);
        const result = await createEvent(eventData);
        setGcalResult(result.htmlLink || null);
        setGcalState("success");
      } else {
        // Sin credenciales: simular éxito para la demo
        await new Promise(r => setTimeout(r, 1200));
        setGcalState("demo");
      }
    } catch (e) {
      setGcalState("error");
    }
  };

  useEffect(() => {
    if (!running || step >= WSP_FLOW.length) {
      if (step >= WSP_FLOW.length) setRunning(false);
      return;
    }
    const timer = setTimeout(() => {
      const msg = WSP_FLOW[step];
      setMessages(prev => [...prev, { ...msg, time: new Date() }]);
      if (msg.from === "system") {
        setCalendarEvent({
          title: "Limpieza dental - Francisca Morales",
          date: "Jue 19 Mar 2026",
          time: "11:30",
          prof: "Dra. Catalina Muñoz"
        });
      }
      setStep(s => s + 1);
    }, step === 0 ? 500 : WSP_FLOW[step].delay);
    return () => clearTimeout(timer);
  }, [running, step]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "380px 1fr", gap: 20, height: "calc(100vh - 180px)", minHeight: 500 }}>
      {/* WhatsApp Phone */}
      <div style={{ background: "#111B21", borderRadius: 24, overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 12px 40px rgba(0,0,0,0.2)" }}>
        {/* Header */}
        <div style={{ background: "#1F2C34", padding: "14px 16px", display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={onBack} style={{ background: "none", border: "none", color: "#8696A0", cursor: "pointer", fontSize: 18, padding: 0 }}>←</button>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#6BBF59", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>🦷</div>
          <div style={{ flex: 1 }}>
            <div style={{ color: "#E9EDEF", fontSize: 14, fontWeight: 600 }}>Clínica Dental Sonrisa</div>
            <div style={{ color: "#8696A0", fontSize: 11 }}>en línea</div>
          </div>
          <span style={{ color: "#8696A0", fontSize: 11, background: "#2A3942", padding: "2px 8px", borderRadius: 10 }}>DEMO</span>
        </div>

        {/* Chat area */}
        <div ref={chatRef} style={{
          flex: 1, overflowY: "auto", padding: "16px 12px",
          backgroundImage: "url('data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"400\" height=\"400\"><rect fill=\"%23080F14\" width=\"400\" height=\"400\"/><circle cx=\"20\" cy=\"20\" r=\"1\" fill=\"%231A2530\" opacity=\"0.5\"/><circle cx=\"60\" cy=\"45\" r=\"0.8\" fill=\"%231A2530\" opacity=\"0.3\"/></svg>')",
          display: "flex", flexDirection: "column", gap: 6
        }}>
          {messages.map((msg, i) => {
            if (msg.from === "system") {
              return (
                <div key={i} style={{
                  alignSelf: "center", background: "#1D2B36", borderRadius: 8,
                  padding: "6px 14px", fontSize: 11, color: "#8696A0", maxWidth: 280, textAlign: "center",
                  animation: "fadeIn 0.3s ease"
                }}>
                  {msg.text}
                </div>
              );
            }
            const isPatient = msg.from === "patient";
            return (
              <div key={i} style={{
                alignSelf: isPatient ? "flex-end" : "flex-start",
                maxWidth: "85%", animation: "slideUp 0.3s ease"
              }}>
                <div style={{
                  background: isPatient ? "#005C4B" : "#1F2C34",
                  color: "#E9EDEF", borderRadius: isPatient ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
                  padding: "8px 12px", fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-line"
                }}>
                  {msg.text}
                  <div style={{ fontSize: 10, color: "#8696A0", textAlign: "right", marginTop: 4 }}>
                    {new Date().getHours()}:{new Date().getMinutes().toString().padStart(2, "0")}
                    {isPatient && " ✓✓"}
                  </div>
                </div>
              </div>
            );
          })}
          {running && step < WSP_FLOW.length && WSP_FLOW[step].from === "bot" && (
            <div style={{ alignSelf: "flex-start", background: "#1F2C34", borderRadius: 12, padding: "10px 16px" }}>
              <div style={{ display: "flex", gap: 4 }}>
                {[0, 1, 2].map(d => (
                  <div key={d} style={{
                    width: 6, height: 6, borderRadius: "50%", background: "#8696A0",
                    animation: `pulse 1s infinite ${d * 0.15}s`
                  }} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Input bar */}
        <div style={{ background: "#1F2C34", padding: "10px 12px", display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, background: "#2A3942", borderRadius: 20, padding: "8px 16px", color: "#8696A0", fontSize: 13 }}>
            Escribe un mensaje...
          </div>
          {!running && (
            <button onClick={startDemo} style={{
              background: "#00A884", border: "none", borderRadius: "50%", width: 38, height: 38,
              display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff", fontSize: 14, fontWeight: 700
            }}>▶</button>
          )}
        </div>
      </div>

      {/* Right panel: n8n flow + calendar */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#2C2A26", marginBottom: 14 }}>⚡ Flujo n8n — Tiempo real</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { node: "WhatsApp Trigger", desc: "Recibe mensaje del paciente", active: messages.length >= 1 },
              { node: "AI Agent (Claude)", desc: "Interpreta intención y extrae datos", active: messages.length >= 2 },
              { node: "Google Calendar", desc: "Consulta disponibilidad", active: messages.length >= 4 },
              { node: "Calendar Create", desc: "Crea evento con datos del paciente", active: messages.length >= 7 },
              { node: "Email Confirmation", desc: "Envía confirmación HTML", active: calendarEvent !== null },
              { node: "Google Sheets", desc: "Actualiza ficha paciente", active: calendarEvent !== null },
            ].map((node, i) => (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10,
                background: node.active ? "#F0FAF0" : "#FAFAF8", border: `1px solid ${node.active ? "#B8E6B8" : "#E8E5E0"}`,
                transition: "all 0.4s ease"
              }}>
                <div style={{
                  width: 10, height: 10, borderRadius: "50%",
                  background: node.active ? "#4CAF50" : "#D0CCC6",
                  boxShadow: node.active ? "0 0 8px rgba(76,175,80,0.4)" : "none",
                  transition: "all 0.4s ease"
                }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: node.active ? "#2E7D32" : "#8A8680" }}>{node.node}</div>
                  <div style={{ fontSize: 10, color: node.active ? "#6BBF59" : "#B0ACA6" }}>{node.desc}</div>
                </div>
                {node.active && <span style={{ fontSize: 10, color: "#4CAF50", fontWeight: 600 }}>✓</span>}
                {i < 5 && (
                  <div style={{ position: "absolute", left: "50%", bottom: -4, color: "#D0CCC6", fontSize: 10 }}></div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Google Calendar preview */}
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 20, flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#2C2A26", marginBottom: 14 }}>📅 Google Calendar</div>
          {calendarEvent ? (
            <div style={{ animation: "fadeIn 0.5s ease" }}>
              <div style={{ background: "#E8F5E9", border: "1px solid #C8E6C9", borderRadius: 10, padding: 16 }}>
                <div style={{ fontSize: 11, color: "#4CAF50", fontWeight: 600, marginBottom: 6 }}>✅ EVENTO SIMULADO CREADO</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#2C2A26", marginBottom: 8 }}>{calendarEvent.title}</div>
                <div style={{ fontSize: 12, color: "#6B6860", lineHeight: 1.8 }}>
                  📅 {calendarEvent.date}<br />
                  🕐 {calendarEvent.time} hrs (30 min)<br />
                  👩‍⚕️ {calendarEvent.prof}<br />
                  📍 Av. O'Higgins 520, Chillán
                </div>
              </div>

              {/* Botón de creación real en GCal */}
              <div style={{ marginTop: 12 }}>
                {gcalState === "idle" && (
                  <button onClick={handleCreateGCalEvent} style={{
                    width: "100%", padding: "10px 12px", borderRadius: 10,
                    background: "#4A90D9", color: "#fff", border: "none",
                    fontSize: 12, fontWeight: 600, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                    transition: "background 0.2s",
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = "#357ABD"}
                  onMouseLeave={e => e.currentTarget.style.background = "#4A90D9"}>
                    🗓 Crear cita real en Google Calendar
                  </button>
                )}
                {gcalState === "loading" && (
                  <div style={{ textAlign: "center", fontSize: 12, color: "#6B6860", padding: "8px 0" }}>
                    <span style={{ animation: "pulse 1s infinite" }}>⟳</span> Conectando con Google...
                  </div>
                )}
                {(gcalState === "success" || gcalState === "demo") && (
                  <div style={{ background: "#E8F5E9", borderRadius: 8, padding: "10px 12px",
                    fontSize: 12, color: "#2E7D32", fontWeight: 600, textAlign: "center" }}>
                    ✅ {gcalState === "demo" ? "Evento creado en demo (configura .env para cuenta real)" : "Cita creada en tu Google Calendar"}
                    {gcalResult && (
                      <a href={gcalResult} target="_blank" rel="noreferrer"
                        style={{ display: "block", fontSize: 11, color: "#1565C0", marginTop: 4 }}>
                        Ver en Google Calendar →
                      </a>
                    )}
                  </div>
                )}
                {gcalState === "error" && (
                  <div style={{ background: "#FFEBEE", borderRadius: 8, padding: "8px 12px",
                    fontSize: 11, color: "#C62828", textAlign: "center" }}>
                    ❌ Error al conectar con Google Calendar.<br />
                    <span style={{ opacity: 0.7 }}>Verifica las credenciales en .env</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ color: "#B0ACA6", fontSize: 13, textAlign: "center", padding: 30 }}>
              Esperando agendamiento...<br />
              <span style={{ fontSize: 11 }}>Inicia el demo para ver la sincronización</span>
            </div>
          )}

          {!running && messages.length === 0 && (
            <button onClick={startDemo} style={{
              marginTop: 16, width: "100%", padding: "12px", background: "#2C2A26", color: "#fff",
              border: "none", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer",
              transition: "background 0.2s"
            }}
            onMouseEnter={e => e.currentTarget.style.background = "#4A4840"}
            onMouseLeave={e => e.currentTarget.style.background = "#2C2A26"}>
              ▶ Iniciar Demo WhatsApp
            </button>
          )}
          {!running && messages.length > 0 && (
            <button onClick={startDemo} style={{
              marginTop: 16, width: "100%", padding: "12px", background: "#E8E5E0", color: "#2C2A26",
              border: "none", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer"
            }}>
              ↻ Repetir Demo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function VoiceDemo({ onBack }) {
  const [lines, setLines] = useState([]);
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [callTime, setCallTime] = useState(0);
  const [callStatus, setCallStatus] = useState("idle");
  const chatRef = useRef(null);

  const startCall = () => {
    setLines([]);
    setStep(0);
    setRunning(true);
    setCallTime(0);
    setCallStatus("connecting");
    setTimeout(() => setCallStatus("active"), 1500);
  };

  useEffect(() => {
    if (callStatus !== "active") return;
    const t = setInterval(() => setCallTime(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [callStatus]);

  useEffect(() => {
    if (!running || step >= VOICE_TRANSCRIPT.length || callStatus !== "active") return;
    const timer = setTimeout(() => {
      setLines(prev => [...prev, VOICE_TRANSCRIPT[step]]);
      setStep(s => s + 1);
      if (step === VOICE_TRANSCRIPT.length - 1) {
        setTimeout(() => { setCallStatus("ended"); setRunning(false); }, 2000);
      }
    }, step === 0 ? 1000 : VOICE_TRANSCRIPT[step].delay);
    return () => clearTimeout(timer);
  }, [running, step, callStatus]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [lines]);

  const fmtTime = s => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: 20, height: "calc(100vh - 180px)", minHeight: 500 }}>
      {/* Phone call UI */}
      <div style={{
        background: "linear-gradient(180deg, #1A0A2E 0%, #2D1458 50%, #1A0A2E 100%)",
        borderRadius: 24, overflow: "hidden", display: "flex", flexDirection: "column", alignItems: "center",
        padding: "40px 24px", boxShadow: "0 12px 40px rgba(0,0,0,0.3)", position: "relative"
      }}>
        {/* Pulsing circle when active */}
        {callStatus === "active" && (
          <div style={{
            position: "absolute", top: 80, width: 140, height: 140, borderRadius: "50%",
            border: "2px solid rgba(139,92,246,0.3)", animation: "pulseRing 2s infinite"
          }} />
        )}

        <div style={{
          width: 100, height: 100, borderRadius: "50%",
          background: callStatus === "active" ? "linear-gradient(135deg, #8B5CF6, #EC4899)" : "#3A2060",
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, marginBottom: 20,
          transition: "all 0.5s ease",
          boxShadow: callStatus === "active" ? "0 0 40px rgba(139,92,246,0.4)" : "none"
        }}>
          🦷
        </div>

        <div style={{ color: "#E9EDEF", fontSize: 18, fontWeight: 700, marginBottom: 4, textAlign: "center" }}>Clínica Dental Sonrisa</div>
        <div style={{ color: "#8696A0", fontSize: 13, marginBottom: 24 }}>+56 42 221 3456</div>

        <div style={{
          color: callStatus === "active" ? "#8B5CF6" : callStatus === "ended" ? "#EF4444" : "#8696A0",
          fontSize: 14, fontWeight: 600, marginBottom: 8, transition: "color 0.3s"
        }}>
          {callStatus === "idle" ? "Listo para llamar" :
           callStatus === "connecting" ? "Conectando..." :
           callStatus === "active" ? `En llamada · ${fmtTime(callTime)}` :
           `Llamada finalizada · ${fmtTime(callTime)}`}
        </div>

        {/* Waveform when active */}
        {callStatus === "active" && (
          <div style={{ display: "flex", gap: 3, alignItems: "center", height: 40, marginBottom: 20 }}>
            {Array.from({ length: 20 }, (_, i) => (
              <div key={i} style={{
                width: 3, borderRadius: 2, background: "linear-gradient(180deg, #8B5CF6, #EC4899)",
                animation: `waveBar 0.8s infinite ${i * 0.05}s alternate`,
                height: `${8 + Math.random() * 24}px`
              }} />
            ))}
          </div>
        )}

        <div style={{ flex: 1 }} />

        {callStatus === "idle" || callStatus === "ended" ? (
          <button onClick={startCall} style={{
            width: 64, height: 64, borderRadius: "50%", border: "none",
            background: "linear-gradient(135deg, #22C55E, #16A34A)", color: "#fff",
            fontSize: 24, cursor: "pointer", boxShadow: "0 4px 20px rgba(34,197,94,0.4)",
            transition: "transform 0.2s"
          }}
          onMouseEnter={e => e.currentTarget.style.transform = "scale(1.1)"}
          onMouseLeave={e => e.currentTarget.style.transform = "scale(1)"}>
            📞
          </button>
        ) : (
          <div style={{
            width: 64, height: 64, borderRadius: "50%",
            background: "rgba(139,92,246,0.2)", border: "2px solid rgba(139,92,246,0.4)",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20
          }}>
            🎤
          </div>
        )}
        <div style={{ color: "#8696A0", fontSize: 11, marginTop: 12 }}>
          {callStatus === "idle" || callStatus === "ended" ? "Toca para llamar" : "Agente IA activo"}
        </div>
      </div>

      {/* Right panel: transcript + flow */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid #E8E5E0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: "#2C2A26" }}>🎙️ Transcripción en tiempo real</span>
            <span style={{ fontSize: 11, color: "#A8A49E", background: "#F5F3F0", padding: "3px 10px", borderRadius: 10 }}>ElevenLabs + n8n</span>
          </div>
          <div ref={chatRef} style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
            {lines.length === 0 && callStatus === "idle" && (
              <div style={{ color: "#B0ACA6", fontSize: 13, textAlign: "center", padding: 40 }}>
                Presiona el botón verde para iniciar la llamada simulada
              </div>
            )}
            {callStatus === "connecting" && (
              <div style={{ color: "#8B5CF6", fontSize: 13, textAlign: "center", padding: 20, animation: "fadeIn 0.5s" }}>
                📡 Conectando con agente de voz IA...
              </div>
            )}
            {lines.map((line, i) => (
              <div key={i} style={{
                display: "flex", gap: 10, animation: "slideUp 0.3s ease",
                flexDirection: line.speaker === "patient" ? "row-reverse" : "row"
              }}>
                <div style={{
                  width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
                  background: line.speaker === "ai" ? "linear-gradient(135deg, #8B5CF6, #EC4899)" : "#E8E5E0",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14
                }}>
                  {line.speaker === "ai" ? "🤖" : "👤"}
                </div>
                <div style={{
                  background: line.speaker === "ai" ? "#F8F5FF" : "#F5F3F0",
                  border: `1px solid ${line.speaker === "ai" ? "#E8DFFF" : "#E8E5E0"}`,
                  borderRadius: 12, padding: "10px 14px", maxWidth: "75%"
                }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: line.speaker === "ai" ? "#7C3AED" : "#8A8680", marginBottom: 4 }}>
                    {line.speaker === "ai" ? "Sofía (IA)" : "Paciente"}
                  </div>
                  <div style={{ fontSize: 13, color: "#2C2A26", lineHeight: 1.5 }}>{line.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* n8n actions log */}
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: "#2C2A26", marginBottom: 10 }}>⚡ Acciones del sistema</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {[
              { label: "Webhook recibido", active: lines.length >= 1 },
              { label: "Intent: urgencia dental", active: lines.length >= 2 },
              { label: "Calendar: check slots", active: lines.length >= 3 },
              { label: "Slots ofrecidos", active: lines.length >= 5 },
              { label: "Calendar: crear evento", active: lines.length >= 7 },
              { label: "Email enviado", active: lines.length >= 9 },
            ].map((a, i) => (
              <span key={i} style={{
                padding: "4px 10px", borderRadius: 8, fontSize: 11, fontWeight: 500,
                background: a.active ? "#F0FAF0" : "#F5F3F0",
                color: a.active ? "#2E7D32" : "#B0ACA6",
                border: `1px solid ${a.active ? "#C8E6C9" : "#E8E5E0"}`,
                transition: "all 0.4s ease"
              }}>
                {a.active ? "✓ " : ""}{a.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helpers de disponibilidad ───────────────────────────────────────────────

const DIAS_ES = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const DIAS_SHORT = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const MESES_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

function getDiaClave(date) {
  const map = ["domingo","lunes","martes","miercoles","jueves","viernes","sabado"];
  return map[date.getDay()];
}

function getSlotsFecha(fecha, profesional, duracion, citasExistentes) {
  const diaClave = getDiaClave(fecha);
  const horario = profesional.horario_semanal?.[diaClave];
  if (!horario) return [];

  const [hIni, mIni] = horario.inicio.split(":").map(Number);
  const [hFin, mFin] = horario.fin.split(":").map(Number);
  const inicioMin = hIni * 60 + mIni;
  const finMin = hFin * 60 + mFin;

  const fechaStr = fecha.toISOString().split("T")[0];
  const ocupados = citasExistentes
    .filter(c => c.profesional_id === profesional.id && c.fecha === fechaStr)
    .map(c => {
      const [hS, mS] = c.hora_inicio.split(":").map(Number);
      const [hE, mE] = c.hora_fin.split(":").map(Number);
      return { ini: hS * 60 + mS, fin: hE * 60 + mE };
    });

  const slots = [];
  for (let t = inicioMin; t + duracion <= finMin; t += 30) {
    const libre = !ocupados.some(o => t < o.fin && t + duracion > o.ini);
    if (libre) {
      const h = Math.floor(t / 60).toString().padStart(2, "0");
      const m = (t % 60).toString().padStart(2, "0");
      slots.push(`${h}:${m}`);
    }
  }
  return slots;
}

function getProximasFechasDisponibles(profesional, duracion, citasExistentes, desde, cantidad = 5) {
  const fechas = [];
  const cursor = new Date(desde);
  cursor.setDate(cursor.getDate() + 1); // desde mañana
  let intentos = 0;
  while (fechas.length < cantidad && intentos < 30) {
    intentos++;
    const diaClave = getDiaClave(cursor);
    const horario = profesional.horario_semanal?.[diaClave];
    if (horario) {
      const slots = getSlotsFecha(new Date(cursor), profesional, duracion, citasExistentes);
      if (slots.length > 0) {
        fechas.push({ fecha: new Date(cursor), slots });
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return fechas;
}

// ─── WhatsAppBooking ──────────────────────────────────────────────────────────

function WhatsAppBooking({ onBack }) {
  const [messages, setMessages] = useState([]);
  const [step, setStep] = useState("welcome"); // welcome|service|professional|date|time|name|confirm|done
  const [booking, setBooking] = useState({
    servicio: null, profesional: null, fecha: null, hora: null, nombre: "", rut: ""
  });
  const [inputVal, setInputVal] = useState("");
  const [botTyping, setBotTyping] = useState(false);
  const [fechasDisp, setFechasDisp] = useState([]);
  const [gcalState, setGcalState] = useState("idle");
  const [gcalResult, setGcalResult] = useState(null);
  const chatRef = useRef(null);
  const inputRef = useRef(null);

  const servicios = getServicios();
  const profesionales = getProfesionales();
  const citasExistentes = getCitas();

  const addMsg = (from, text, extra = {}) =>
    setMessages(prev => [...prev, { from, text, time: new Date(), ...extra }]);

  const botSay = (text, delay = 900) => {
    setBotTyping(true);
    setTimeout(() => {
      setBotTyping(false);
      addMsg("bot", text);
    }, delay);
  };

  // Iniciar conversación
  useEffect(() => {
    setTimeout(() => {
      addMsg("bot", `¡Hola! 😊 Soy el asistente virtual de *Clínica Dental Sonrisa*.\n\nEstoy aquí para ayudarte a agendar tu hora de forma rápida y sencilla.\n\n¿Qué tipo de atención necesitas?`);
      setStep("service");
    }, 600);
  }, []);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages, botTyping]);

  const handleSelectService = (srv) => {
    addMsg("patient", srv.nombre);
    const profsCompatibles = profesionales.filter(p => p.servicios_ids.includes(srv.id));
    setBooking(b => ({ ...b, servicio: srv }));
    setBotTyping(true);
    setTimeout(() => {
      setBotTyping(false);
      if (profsCompatibles.length === 1) {
        // Solo un profesional disponible → saltamos ese paso
        const prof = profsCompatibles[0];
        setBooking(b => ({ ...b, profesional: prof }));
        const fechas = getProximasFechasDisponibles(prof, srv.duracion_min, citasExistentes, TODAY);
        setFechasDisp(fechas);
        addMsg("bot", `Perfecto 🦷 Para *${srv.nombre}* atenderá *${prof.nombre}*.\n\nEstos son los próximos días disponibles:`);
        setStep("date");
      } else {
        addMsg("bot", `Perfecto 🦷 ¿Con qué profesional prefieres atenderte?`);
        setStep("professional");
      }
    }, 900);
  };

  const handleSelectProfessional = (prof) => {
    addMsg("patient", prof.nombre);
    setBooking(b => ({ ...b, profesional: prof }));
    const fechas = getProximasFechasDisponibles(prof, booking.servicio.duracion_min, citasExistentes, TODAY);
    setFechasDisp(fechas);
    botSay(`Excelente 👩‍⚕️ Estos son los próximos días disponibles con *${prof.nombre}*:`);
    setStep("date");
  };

  const handleSelectDate = (item) => {
    const label = `${DIAS_SHORT[item.fecha.getDay()]} ${item.fecha.getDate()} de ${MESES_ES[item.fecha.getMonth()]}`;
    addMsg("patient", label);
    setBooking(b => ({ ...b, fecha: item.fecha, slots: item.slots }));
    botSay(`¡Bien! ¿A qué hora prefieres el *${label.toLowerCase()}*?`);
    setStep("time");
  };

  const handleSelectTime = (hora) => {
    addMsg("patient", `${hora} hrs`);
    setBooking(b => ({ ...b, hora }));
    botSay(`Casi listo ✅\n\nPara confirmar tu cita necesito:\n• Tu *nombre completo*\n• Tu *RUT*\n\nEscríbelos así: _María González, 12.345.678-9_`);
    setStep("name");
  };

  const handleSendName = () => {
    const val = inputVal.trim();
    if (!val) return;
    addMsg("patient", val);
    setInputVal("");

    // Parsear nombre y rut
    const parts = val.split(",").map(s => s.trim());
    const nombre = parts[0] || val;
    const rut = parts[1] || "—";
    setBooking(b => ({ ...b, nombre, rut }));

    setBotTyping(true);
    setTimeout(() => {
      setBotTyping(false);
      addMsg("bot", `Gracias, ${nombre.split(" ")[0]} 😊\n\n¿A qué correo te enviamos la confirmación?`);
      setStep("email");
    }, 1100);
  };

  const handleSendEmail = () => {
    const val = inputVal.trim();
    if (!val) return;
    addMsg("patient", val);
    setInputVal("");
    setBooking(b => ({ ...b, email: val }));

    const { servicio, profesional, fecha, hora, nombre } = booking;
    const fechaLabel = `${DIAS_ES[fecha.getDay()].charAt(0).toUpperCase() + DIAS_ES[fecha.getDay()].slice(1)} ${fecha.getDate()} de ${MESES_ES[fecha.getMonth()]}`;

    setBotTyping(true);
    setTimeout(() => {
      setBotTyping(false);
      addMsg("bot",
        `¡Listo, ${nombre.split(" ")[0]}! 🎉 Confirma tu cita:\n\n` +
        `🦷 *${servicio.nombre}*\n` +
        `👩‍⚕️ ${profesional.nombre}\n` +
        `📅 ${fechaLabel}\n` +
        `🕐 ${hora} hrs (${servicio.duracion_min} min)\n` +
        `📍 Av. O'Higgins 520, Chillán\n` +
        `💰 $${servicio.precio_clp.toLocaleString("es-CL")}\n` +
        `📧 ${val}\n\n` +
        `¿Confirmamos?`
      );
      setStep("confirm");
    }, 1000);
  };

  const handleConfirm = async () => {
    addMsg("patient", "Sí, confirmar");
    setBotTyping(true);
    setTimeout(() => {
      setBotTyping(false);
      addMsg("bot",
        `✅ ¡Tu cita ha sido agendada!\n\n` +
        `Te enviaremos un recordatorio 24 hrs antes. Si necesitas reagendar, escribe *cambiar cita*.\n\n` +
        `¡Te esperamos! 😊`
      );
      addMsg("system", `✅ Evento creado en Google Calendar\n📧 Confirmación enviada a ${booking.email}\n📋 Ficha paciente actualizada`);
      setStep("done");
    }, 1200);
  };

  const handleCancel = () => {
    addMsg("patient", "No, cancelar");
    botSay("Sin problema 😊 Si necesitas agendar, escríbeme cuando quieras.");
    setStep("cancelled");
  };

  const handleGCalEvent = async () => {
    setGcalState("loading");
    try {
      if (isGoogleConfigured()) {
        await initGoogleCalendar();
        if (!isSignedIn()) await signIn();
        const { servicio, profesional, fecha, hora } = booking;
        const [hh, mm] = hora.split(":").map(Number);
        const fechaStr = fecha.toISOString().split("T")[0];
        const endMin = hh * 60 + mm + servicio.duracion_min;
        const endH = Math.floor(endMin / 60).toString().padStart(2,"0");
        const endM = (endMin % 60).toString().padStart(2,"0");
        const eventData = {
          summary: `${servicio.nombre} - ${booking.nombre}`,
          description: `Profesional: ${profesional.nombre}\nRUT: ${booking.rut}\nCanal: WhatsApp`,
          location: "Av. O'Higgins 520, Chillán",
          start: { dateTime: `${fechaStr}T${hora}:00`, timeZone: "America/Santiago" },
          end:   { dateTime: `${fechaStr}T${endH}:${endM}:00`, timeZone: "America/Santiago" },
        };
        const result = await createEvent(eventData);
        setGcalResult(result.htmlLink || null);
        setGcalState("success");
      } else {
        await new Promise(r => setTimeout(r, 1000));
        setGcalState("demo");
      }
    } catch {
      setGcalState("error");
    }
  };

  const profsCompatibles = booking.servicio
    ? profesionales.filter(p => p.servicios_ids.includes(booking.servicio.id))
    : [];

  const btnStyle = (color = "#25D366") => ({
    padding: "8px 14px", borderRadius: 20, border: `1.5px solid ${color}`,
    background: "transparent", color, fontSize: 12, fontWeight: 600,
    cursor: "pointer", transition: "all 0.15s", whiteSpace: "nowrap"
  });

  return (
    <div style={{ display: "grid", gridTemplateColumns: "400px 1fr", gap: 20, height: "calc(100vh - 180px)", minHeight: 520 }}>
      {/* WhatsApp Phone */}
      <div style={{ background: "#111B21", borderRadius: 24, overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 12px 40px rgba(0,0,0,0.2)" }}>
        {/* Header */}
        <div style={{ background: "#1F2C34", padding: "14px 16px", display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={onBack} style={{ background: "none", border: "none", color: "#8696A0", cursor: "pointer", fontSize: 18, padding: 0 }}>←</button>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#6BBF59", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>🦷</div>
          <div style={{ flex: 1 }}>
            <div style={{ color: "#E9EDEF", fontSize: 14, fontWeight: 600 }}>Clínica Dental Sonrisa</div>
            <div style={{ color: "#8696A0", fontSize: 11 }}>en línea · agendamiento interactivo</div>
          </div>
          <span style={{ color: "#25D366", fontSize: 10, background: "rgba(37,211,102,0.15)", padding: "2px 8px", borderRadius: 10, fontWeight: 700 }}>ACTIVO</span>
        </div>

        {/* Chat */}
        <div ref={chatRef} style={{
          flex: 1, overflowY: "auto", padding: "16px 12px",
          background: "#0B141A",
          display: "flex", flexDirection: "column", gap: 8
        }}>
          {messages.map((msg, i) => {
            if (msg.from === "system") return (
              <div key={i} style={{
                alignSelf: "center", background: "#1D2B36", borderRadius: 8,
                padding: "6px 14px", fontSize: 11, color: "#8696A0", maxWidth: 300, textAlign: "center",
                animation: "fadeIn 0.3s ease", whiteSpace: "pre-line"
              }}>{msg.text}</div>
            );
            const isPatient = msg.from === "patient";
            return (
              <div key={i} style={{ alignSelf: isPatient ? "flex-end" : "flex-start", maxWidth: "88%", animation: "slideUp 0.3s ease" }}>
                <div style={{
                  background: isPatient ? "#005C4B" : "#1F2C34",
                  color: "#E9EDEF", borderRadius: isPatient ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
                  padding: "9px 13px", fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-line"
                }}>
                  <span dangerouslySetInnerHTML={{ __html: msg.text.replace(/\*(.*?)\*/g, "<strong>$1</strong>").replace(/_(.*?)_/g, "<em>$1</em>") }} />
                  <div style={{ fontSize: 10, color: "#8696A0", textAlign: "right", marginTop: 4 }}>
                    {msg.time.getHours()}:{msg.time.getMinutes().toString().padStart(2,"0")}
                    {isPatient && " ✓✓"}
                  </div>
                </div>
              </div>
            );
          })}

          {botTyping && (
            <div style={{ alignSelf: "flex-start", background: "#1F2C34", borderRadius: 12, padding: "10px 16px" }}>
              <div style={{ display: "flex", gap: 4 }}>
                {[0,1,2].map(d => <div key={d} style={{ width: 6, height: 6, borderRadius: "50%", background: "#8696A0", animation: `pulse 1s infinite ${d*0.15}s` }} />)}
              </div>
            </div>
          )}

          {/* Opciones rápidas según el paso */}
          {!botTyping && step === "service" && (
            <div style={{ alignSelf: "flex-start", animation: "slideUp 0.4s ease" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxWidth: 340 }}>
                {servicios.map(srv => (
                  <button key={srv.id} style={btnStyle()} onClick={() => handleSelectService(srv)}>
                    {srv.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!botTyping && step === "professional" && profsCompatibles.length > 1 && (
            <div style={{ alignSelf: "flex-start", animation: "slideUp 0.4s ease" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {profsCompatibles.map(prof => (
                  <button key={prof.id} style={{ ...btnStyle(prof.color_hex), display: "flex", alignItems: "center", gap: 8 }}
                    onClick={() => handleSelectProfessional(prof)}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: prof.color_hex }} />
                    {prof.nombre} · {prof.especialidad}
                  </button>
                ))}
                <button style={btnStyle("#8696A0")} onClick={() => handleSelectProfessional(profsCompatibles[Math.floor(Math.random() * profsCompatibles.length)])}>
                  Cualquiera disponible
                </button>
              </div>
            </div>
          )}

          {!botTyping && step === "date" && fechasDisp.length > 0 && (
            <div style={{ alignSelf: "flex-start", animation: "slideUp 0.4s ease" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {fechasDisp.map((item, i) => {
                  const d = item.fecha;
                  const label = `${DIAS_SHORT[d.getDay()]} ${d.getDate()} ${MESES_ES[d.getMonth()]} · ${item.slots.length} horarios`;
                  return (
                    <button key={i} style={btnStyle("#4A90D9")} onClick={() => handleSelectDate(item)}>
                      📅 {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!botTyping && step === "time" && booking.slots && (
            <div style={{ alignSelf: "flex-start", animation: "slideUp 0.4s ease" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxWidth: 340 }}>
                {booking.slots.map(h => (
                  <button key={h} style={btnStyle("#E8734A")} onClick={() => handleSelectTime(h)}>
                    🕐 {h} hrs
                  </button>
                ))}
              </div>
            </div>
          )}

          {!botTyping && step === "confirm" && (
            <div style={{ alignSelf: "flex-start", animation: "slideUp 0.4s ease" }}>
              <div style={{ display: "flex", gap: 8 }}>
                <button style={{ ...btnStyle("#25D366"), background: "rgba(37,211,102,0.1)" }} onClick={handleConfirm}>
                  ✅ Sí, confirmar
                </button>
                <button style={btnStyle("#EF4444")} onClick={handleCancel}>
                  ✗ Cancelar
                </button>
              </div>
            </div>
          )}

          {!botTyping && step === "done" && (
            <div style={{ alignSelf: "flex-end", animation: "slideUp 0.4s ease" }}>
              {gcalState === "idle" && (
                <button style={{ ...btnStyle("#4A90D9"), background: "rgba(74,144,217,0.1)" }} onClick={handleGCalEvent}>
                  🗓 Agregar a Google Calendar
                </button>
              )}
              {gcalState === "loading" && <span style={{ color: "#8696A0", fontSize: 11 }}>Conectando...</span>}
              {(gcalState === "success" || gcalState === "demo") && (
                <div style={{ background: "#1D2B36", borderRadius: 10, padding: "8px 12px", fontSize: 11, color: "#25D366" }}>
                  ✅ {gcalState === "demo" ? "Creado en modo demo" : "Creado en Google Calendar"}
                  {gcalResult && <a href={gcalResult} target="_blank" rel="noreferrer" style={{ display: "block", color: "#4A90D9", marginTop: 4 }}>Ver evento →</a>}
                </div>
              )}
              {gcalState === "error" && <span style={{ color: "#EF4444", fontSize: 11 }}>Error al conectar con Google</span>}
            </div>
          )}
        </div>

        {/* Input */}
        <div style={{ background: "#1F2C34", padding: "10px 12px", display: "flex", alignItems: "center", gap: 8 }}>
          <input
            ref={inputRef}
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
            onKeyDown={e => {
              if (e.key !== "Enter") return;
              if (step === "name") handleSendName();
              if (step === "email") handleSendEmail();
            }}
            placeholder={
              step === "name"  ? "Ej: María González, 12.345.678-9" :
              step === "email" ? "Ej: maria@gmail.com" :
              "Usa los botones de arriba..."
            }
            disabled={step !== "name" && step !== "email"}
            style={{
              flex: 1, background: "#2A3942", border: "none", borderRadius: 20,
              padding: "8px 16px",
              color: (step === "name" || step === "email") ? "#E9EDEF" : "#8696A0",
              fontSize: 13, outline: "none"
            }}
          />
          {(step === "name" || step === "email") && (
            <button onClick={step === "name" ? handleSendName : handleSendEmail} style={{
              background: "#25D366", border: "none", borderRadius: "50%", width: 36, height: 36,
              display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
              color: "#fff", fontSize: 14
            }}>→</button>
          )}
        </div>
      </div>

      {/* Panel derecho: resumen + info */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Estado del flujo */}
        <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#2C2A26", marginBottom: 14 }}>📋 Flujo de agendamiento</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { key: "service",      label: "Servicio",      icon: "🦷", value: booking.servicio?.nombre },
              { key: "professional", label: "Profesional",   icon: "👩‍⚕️", value: booking.profesional?.nombre },
              { key: "date",         label: "Fecha",         icon: "📅", value: booking.fecha ? `${DIAS_SHORT[booking.fecha.getDay()]} ${booking.fecha.getDate()} ${MESES_ES[booking.fecha.getMonth()]}` : null },
              { key: "time",         label: "Hora",          icon: "🕐", value: booking.hora ? `${booking.hora} hrs` : null },
              { key: "name",         label: "Paciente",      icon: "👤", value: booking.nombre || null },
              { key: "email",        label: "Correo",        icon: "📧", value: booking.email || null },
              { key: "done",         label: "Confirmación",  icon: "✅", value: step === "done" ? "Agendada" : null },
            ].map((row, i) => {
              const isActive = step === row.key;
              const isDone = row.value !== null && row.value !== undefined;
              return (
                <div key={i} style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10,
                  background: isDone ? "#F0FAF0" : isActive ? "#FFF8E1" : "#FAFAF8",
                  border: `1px solid ${isDone ? "#C8E6C9" : isActive ? "#FFE082" : "#E8E5E0"}`,
                  transition: "all 0.4s"
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                    background: isDone ? "#E8F5E9" : isActive ? "#FFF3CD" : "#F5F3F0",
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14
                  }}>{row.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: isDone ? "#2E7D32" : "#8A8680", fontWeight: 600 }}>{row.label}</div>
                    <div style={{ fontSize: 13, color: isDone ? "#2C2A26" : "#B0ACA6", fontWeight: isDone ? 600 : 400 }}>
                      {row.value || (isActive ? "Esperando selección..." : "—")}
                    </div>
                  </div>
                  {isDone && <span style={{ fontSize: 12, color: "#4CAF50" }}>✓</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Resumen detallado cuando está listo */}
        {(step === "confirm" || step === "done") && booking.servicio && (
          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E8E5E0", padding: 20, animation: "fadeIn 0.4s" }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#2C2A26", marginBottom: 12 }}>
              {step === "done" ? "✅ Cita confirmada" : "🔍 Resumen previo"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[
                { label: "Servicio", value: booking.servicio.nombre },
                { label: "Duración", value: `${booking.servicio.duracion_min} minutos` },
                { label: "Valor", value: `$${booking.servicio.precio_clp.toLocaleString("es-CL")}` },
                { label: "Profesional", value: booking.profesional?.nombre },
                { label: "Fecha", value: booking.fecha ? `${DIAS_SHORT[booking.fecha.getDay()]} ${booking.fecha.getDate()} de ${MESES_ES[booking.fecha.getMonth()]}` : "—" },
                { label: "Hora", value: booking.hora ? `${booking.hora} hrs` : "—" },
                { label: "Paciente", value: booking.nombre || "—" },
                { label: "RUT", value: booking.rut || "—" },
                { label: "Correo", value: booking.email || "—" },
                { label: "Dirección", value: "Av. O'Higgins 520, Chillán" },
              ].map((row, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: i < 8 ? "1px solid #F3F1EE" : "none" }}>
                  <span style={{ fontSize: 12, color: "#8A8680" }}>{row.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#2C2A26" }}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Info sobre el proceso */}
        {step === "welcome" || step === "service" ? (
          <div style={{ background: "linear-gradient(135deg, #1A3A2A 0%, #2C5A40 100%)", borderRadius: 14, padding: 20, color: "#fff" }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>💬 Agendamiento real vía WhatsApp</div>
            <div style={{ fontSize: 12, opacity: 0.85, lineHeight: 1.7 }}>
              Este es el flujo real que viven tus pacientes. El bot responde las 24/7, consulta disponibilidad en tiempo real y crea el evento en Google Calendar automáticamente.
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState("dashboard");

  return (
    <div style={{
      minHeight: "100vh",
      background: "#F5F3F0",
      fontFamily: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif"
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-thumb { background: #D0CCC6; border-radius: 10px; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
        @keyframes pulseRing { 0% { transform: scale(0.9); opacity: 0.5; } 100% { transform: scale(1.3); opacity: 0; } }
        @keyframes waveBar { from { height: 4px; } to { height: 28px; } }
      `}</style>

      {/* Header */}
      <div style={{
        background: "#fff", borderBottom: "1px solid #E8E5E0",
        padding: "14px 32px", display: "flex", alignItems: "center", justifyContent: "space-between"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: "#2C2A26", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 16 }}>🦷</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#2C2A26", letterSpacing: -0.3 }}>{CLINIC.name}</div>
            <div style={{ fontSize: 11, color: "#A8A49E" }}>{CLINIC.address} · {CLINIC.hours}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {[
            { id: "dashboard", label: "Dashboard",  icon: "📊" },
            { id: "calendar",  label: "Calendario",  icon: "📅" },
            { id: "agendar",   label: "Agendar",     icon: "✚" },
            { id: "whatsapp",  label: "WhatsApp",    icon: "💬" },
            { id: "voice",     label: "Voz IA",      icon: "📞" },
          ].map(tab => (
            <button key={tab.id} onClick={() => setView(tab.id)} style={{
              padding: "8px 16px", borderRadius: 10, border: "1px solid",
              borderColor: view === tab.id ? "#2C2A26" : "#E8E5E0",
              background: view === tab.id ? "#2C2A26" : "#fff",
              color: view === tab.id ? "#fff" : "#6B6860",
              fontSize: 12, fontWeight: 600, cursor: "pointer",
              transition: "all 0.2s", display: "flex", alignItems: "center", gap: 6
            }}>
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: "24px 32px", maxWidth: view === "calendar" ? 1400 : 1200, margin: "0 auto" }}>
        {view === "dashboard" && <Dashboard onNavigate={setView} />}
        {view === "calendar"  && <CalendarView onBack={() => setView("dashboard")} />}
        {view === "agendar"   && <WhatsAppBooking onBack={() => setView("dashboard")} />}
        {view === "whatsapp"  && <WhatsAppDemo onBack={() => setView("dashboard")} />}
        {view === "voice"     && <VoiceDemo    onBack={() => setView("dashboard")} />}
      </div>

      {/* Footer */}
      <div style={{
        textAlign: "center", padding: "16px", color: "#B0ACA6", fontSize: 11,
        borderTop: "1px solid #E8E5E0", background: "#fff"
      }}>
        Demo de automatización · Powered by n8n + Google Calendar + WhatsApp Cloud API + ElevenLabs
      </div>
    </div>
  );
}
