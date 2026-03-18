/**
 * Generador de historial-citas.json
 * Ejecutar: node generate-historial.mjs
 * Produce: src/data/historial-citas.json
 */
import { writeFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const TODAY = new Date("2026-03-18T00:00:00");
const START  = new Date("2026-01-17T00:00:00");
const END    = new Date("2026-04-01T00:00:00");

// Profesional → servicios que puede atender (con duración en minutos)
const PROF_SERVICES = {
  "prof-1": [
    { id: "srv-01", dur: 30, price: 25000 },
    { id: "srv-02", dur: 60, price: 120000 },
    { id: "srv-05", dur: 30, price: 35000 },
    { id: "srv-07", dur: 30, price: 30000 },
    { id: "srv-08", dur: 40, price: 45000 },
    { id: "srv-10", dur: 15, price: 20000 },
  ],
  "prof-2": [
    { id: "srv-03", dur: 20, price: 15000 },
    { id: "srv-10", dur: 15, price: 20000 },
  ],
  "prof-3": [
    { id: "srv-04", dur: 90, price: 180000 },
    { id: "srv-06", dur: 45, price: 60000 },
    { id: "srv-09", dur: 60, price: 250000 },
    { id: "srv-10", dur: 15, price: 20000 },
  ],
};

// Profesional → trabaja sábado?
const WORKS_SAT = { "prof-1": true, "prof-2": false, "prof-3": true };

// Canales (distribución: 50% tel, 30% pres, 15% wsp, 5% web)
const CANALES = ["telefono","telefono","telefono","telefono","telefono",
                 "presencial","presencial","presencial",
                 "whatsapp","whatsapp",
                 "web"];

// Pagos (para completadas: 40% ef, 30% db, 20% cr, 10% tr)
const PAGOS_COMP = ["efectivo","efectivo","efectivo","efectivo",
                    "debito","debito","debito",
                    "credito","credito",
                    "transferencia"];

// Notas ocasionales
const NOTAS_POOL = [
  "Llegó 10 min tarde", "Reagendó desde semana anterior", "Primera visita",
  "Pago pendiente siguiente visita", "Paciente muy ansioso, requirió anestesia adicional",
  "Solicita boleta a nombre de empresa", "Viene acompañado de familiar",
  "Control post-operatorio sin complicaciones", null, null, null, null, null, null, null
];

let seed = 42;
function rng() { seed = (seed * 1664525 + 1013904223) & 0xffffffff; return (seed >>> 0) / 0xffffffff; }
function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }
function rInt(min, max) { return min + Math.floor(rng() * (max - min + 1)); }

function addMin(timeStr, mins) {
  const [h, m] = timeStr.split(":").map(Number);
  const total = h * 60 + m + mins;
  return `${String(Math.floor(total / 60)).padStart(2,"0")}:${String(total % 60).padStart(2,"0")}`;
}

function toISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function isWeekend(d) { return d.getDay() === 0; } // solo domingo bloqueado
function isSaturday(d) { return d.getDay() === 6; }

// Genera slots libres para un día/profesional dado el schedule actual
function getFreeSlots(dateStr, profId, booked) {
  const isSat = new Date(dateStr + "T12:00:00").getDay() === 6;
  if (isSat && !WORKS_SAT[profId]) return [];

  // Slots disponibles: cada 30 min de 09:00 a 17:30 (lun-vie) o 09:00 a 12:00 (sáb)
  const slots = [];
  const endH = isSat ? 12 : 17;
  const endM = isSat ? 30 : 30;
  for (let h = 9; h <= endH; h++) {
    for (let m of [0, 30]) {
      if (h === endH && m > endM) break;
      if (h === endH && endM === 0 && m >= endM) break;
      slots.push(`${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`);
    }
  }

  // Filtra slots ocupados
  const key = `${dateStr}|${profId}`;
  const ocupado = booked[key] || [];
  return slots.filter(s => !ocupado.some(o => {
    const [sh, sm] = s.split(":").map(Number);
    const [oh, om] = o.inicio.split(":").map(Number);
    const [fh, fm] = o.fin.split(":").map(Number);
    const sMin = sh * 60 + sm;
    const oMin = oh * 60 + om;
    const fMin = fh * 60 + fm;
    return sMin >= oMin && sMin < fMin;
  }));
}

// Plan de citas por día (aproximado)
// Lunes/Miércoles: 6-8 | Martes/Jueves/Viernes: 4-5 | Sábado: 3-4 | Hoy: 8
function appsForDay(d) {
  const dow = d.getDay();
  const isToday = toISODate(d) === "2026-03-18";
  if (isToday) return 8;
  if (dow === 1 || dow === 3) return rInt(5, 7); // Lun/Mié
  if (dow === 6) return rInt(2, 3);              // Sáb
  return rInt(3, 5);                             // Mar/Jue/Vie
}

// Estado según fecha
function getEstado(dateStr) {
  const d = new Date(dateStr + "T12:00:00");
  if (d < TODAY) {
    const r = rng();
    if (r < 0.75) return "completada";
    if (r < 0.87) return "no-show";
    if (r < 0.95) return "cancelada";
    return "reprogramada";
  } else {
    const r = rng();
    if (r < 0.60) return "confirmada";
    if (r < 0.95) return "pendiente";
    return "cancelada";
  }
}

// Genera todas las citas
const citas = [];
const booked = {}; // key: "fecha|profId" → [{inicio, fin}]
let citaNum = 1;
let pacNum = 1;

const profs = ["prof-1", "prof-2", "prof-3"];

// Iterar por días
const cur = new Date(START);
while (cur <= END && citas.length < 250) {
  if (isWeekend(cur)) { cur.setDate(cur.getDate() + 1); continue; }

  const dateStr = toISODate(cur);
  const target = appsForDay(cur);

  // Mezclar profesionales aleatoriamente para este día
  const shuffledProfs = [...profs].sort(() => rng() - 0.5);

  let added = 0;
  for (let attempt = 0; attempt < 30 && added < target && citas.length < 250; attempt++) {
    const profId = shuffledProfs[attempt % shuffledProfs.length];
    const services = PROF_SERVICES[profId];
    const svc = pick(services);
    const freeSlots = getFreeSlots(dateStr, profId, booked);
    if (freeSlots.length === 0) continue;

    const slot = pick(freeSlots);
    const fin = addMin(slot, svc.dur);

    // Verificar que fin no supere horario
    const [fh, fm] = fin.split(":").map(Number);
    const maxH = isSaturday(cur) ? 13 : 18;
    if (fh > maxH || (fh === maxH && fm > 0)) continue;

    const key = `${dateStr}|${profId}`;
    if (!booked[key]) booked[key] = [];
    booked[key].push({ inicio: slot, fin });

    const estado = getEstado(dateStr);
    const canal = pick(CANALES);
    const isPast = new Date(dateStr + "T12:00:00") < TODAY;

    let valor_cobrado, forma_pago;
    if (estado === "completada") {
      valor_cobrado = svc.price;
      forma_pago = pick(PAGOS_COMP);
    } else if (estado === "no-show" || estado === "cancelada") {
      valor_cobrado = 0;
      forma_pago = "pendiente";
    } else {
      valor_cobrado = svc.price;
      forma_pago = "pendiente";
    }

    const pacId = `pac-${String((pacNum % 45) + 1).padStart(2,"0")}`;
    pacNum++;

    citas.push({
      id: `cita-${String(citaNum).padStart(3,"0")}`,
      paciente_id: pacId,
      profesional_id: profId,
      servicio_id: svc.id,
      fecha: dateStr,
      hora_inicio: slot,
      hora_fin: fin,
      estado,
      canal_agendamiento: canal,
      valor_cobrado,
      forma_pago,
      notas: rng() < 0.12 ? pick(NOTAS_POOL.filter(Boolean)) : null,
    });

    citaNum++;
    added++;
  }

  cur.setDate(cur.getDate() + 1);
}

console.log(`Generadas ${citas.length} citas`);
writeFileSync(
  path.join(__dirname, "src/data/historial-citas.json"),
  JSON.stringify(citas, null, 2),
  "utf8"
);
console.log("✅ src/data/historial-citas.json creado");
