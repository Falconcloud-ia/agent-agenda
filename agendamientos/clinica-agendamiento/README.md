# Clínica Dental Sonrisa — Demo de Automatización de Agendamientos

Demo interactivo que muestra cómo una clínica dental puede automatizar su proceso de agendamiento de citas usando inteligencia artificial, WhatsApp, agente de voz y Google Calendar. Desarrollado como herramienta de presentación para clientes del servicio de automatización.

---

## Contexto

**Clínica Dental Sonrisa** es una clínica ficticia ubicada en Chillán, Chile. Como muchas clínicas de tamaño mediano en el país, gestiona su agenda en planillas Excel que la recepcionista actualiza manualmente, recibe solicitudes de citas por teléfono, y pierde tiempo y pacientes por no responder fuera del horario laboral.

Este demo simula la transformación digital de ese proceso: el mismo flujo de trabajo de la clínica, pero automatizado con IA. Los datos son realistas (45 pacientes, 10 servicios, 250 citas históricas, precios de mercado chileno) para que el cliente pueda verse reflejado en la demo.

### El problema que resuelve

| Sin automatización | Con automatización |
|---|---|
| Recepcionista atiende llamadas manualmente | Agente de voz IA disponible 24/7 |
| WhatsApp respondido en horario laboral | Bot responde en segundos, cualquier hora |
| Agenda en Excel, sin visibilidad en tiempo real | Dashboard con KPIs y calendario integrado |
| Confirmaciones por llamada o sin confirmar | Email automático + recordatorio 24h antes |
| No-shows sin gestión | Seguimiento automático y registro histórico |

---

## Tecnologías del stack

```
Frontend demo    →  React 18 + Vite
Automatización   →  n8n (flujos de trabajo)
Calendario       →  Google Calendar API
Mensajería       →  WhatsApp Cloud API (Meta)
Voz IA           →  ElevenLabs + Whisper (transcripción)
IA conversacional→  Claude (Anthropic)
```

> El demo es **100% frontend** — no requiere backend para correr. La integración con Google Calendar es opcional y se activa con credenciales en `.env`.

---

## Arranque rápido

```bash
cd agendamientos/clinica-agendamiento
npm install
npm run dev
# → http://localhost:5173
```

No necesitas configurar nada más para ver el demo completo. Para conectar con Google Calendar real, sigue [docs/SETUP-GOOGLE-API.md](docs/SETUP-GOOGLE-API.md).

---

## Alcances del demo

El demo incluye cuatro vistas navegables desde la barra superior.

### 1. Dashboard `📊`

Vista operativa del día, equivalente a lo que vería la recepcionista cada mañana.

- **KPI cards**: citas del día, pendientes de confirmar, no-shows, ingreso proyectado próximos 7 días — cada uno con variación porcentual vs. mes anterior
- **Agenda de hoy**: lista de las 8 citas del día (18 de marzo 2026) con hora, paciente, servicio, profesional y estado
- **Filtros en tiempo real**: por profesional (Muñoz / Carrasco / Soto) y por estado (confirmada / pendiente / atendida / no asistió)
- **Resumen mensual**: citas realizadas, ingreso acumulado y ocupación proyectada del mes en curso
- **Estado de canales**: WhatsApp Bot, Agente de Voz IA, Google Calendar, Email — con datos del último mes

### 2. Calendario `📅`

Vista de agenda visual, equivalente a lo que hoy existe solo en papel o Excel.

- **Vista semanal**: grid de 6 días (lunes a sábado) con bloques de color por profesional, posicionados exactamente por hora de inicio y duración del servicio
- **Vista diaria**: tres columnas paralelas (Box 1, Box 2, Box 3) con la agenda completa de cada profesional, desde las 9:00 a las 18:00
- **Resolución de solapamientos**: cuando dos profesionales tienen cita simultánea, los bloques se muestran lado a lado automáticamente
- **Panel de detalle**: clic en cualquier cita → slide-in con datos completos del paciente (RUT, previsión, teléfono, email), servicio, valor, canal de agendamiento y notas
- **Navegación**: flechas para semanas anteriores/posteriores, botón "Hoy"
- **Filtro por profesional**: muestra solo el box que te interesa
- **Integración Google Calendar** (con `.env`): botón "Conectar", OAuth2 popup, sincronización de eventos reales, exportación del día al calendario

### 3. Demo WhatsApp `💬`

Simulación interactiva de un agendamiento completo por WhatsApp.

- **Chat animado**: reproduce la conversación entre un paciente y el bot paso a paso, con timing realista y burbuja de "escribiendo..."
- **Paciente**: Francisca Morales solicita limpieza dental con la Dra. Muñoz
- **Bot**: responde con opciones de horario, solicita RUT, confirma la cita con todos los detalles
- **Flujo n8n en tiempo real**: panel derecho muestra los nodos del workflow activándose progresivamente (WhatsApp Trigger → AI Agent → Google Calendar → Email Confirmation → Google Sheets)
- **Preview de Google Calendar**: cuando el agendamiento se confirma, aparece el evento creado con todos los datos
- **Botón de integración real**: "Crear cita real en Google Calendar" — si las credenciales están configuradas, crea el evento en tu cuenta; si no, simula el éxito con feedback claro

### 4. Demo Voz IA `📞`

Simulación de una llamada telefónica atendida por el agente de voz.

- **Interfaz de llamada**: pantalla de teléfono con estado (marcando / activo / finalizado), timer de duración y visualizador de onda de audio animado
- **Caso**: un padre llama para agendar una urgencia dental para su hijo Tomás Espinoza, 12 años
- **Transcripción en tiempo real**: texto de cada turno (IA / Paciente) aparece progresivamente con avatares diferenciados
- **Log de acciones del sistema**: panel lateral registra las acciones que ejecuta n8n durante la llamada (consultar agenda, crear evento, enviar email, actualizar ficha)

---

## Datos del demo

Todos los datos son ficticios pero realistas para el mercado chileno.

| Dataset | Registros | Descripción |
|---|---|---|
| `pacientes.json` | 45 pacientes | RUTs formato chileno, mix Fonasa/Isapre, 60% recurrentes |
| `servicios.json` | 10 servicios | Precios de mercado CLP, duración real por procedimiento |
| `profesionales.json` | 3 profesionales | Horarios semanales, especialidades, servicios por box |
| `historial-citas.json` | 250 citas | 60 días atrás + 14 días adelante, distribución realista |
| `metricas.json` | KPIs | Feb vs Ene 2026, variaciones, proyección marzo |
| `dummy-calendar.ics` | ~40 eventos | Importable a Google Calendar para demo con datos reales |

**Distribución del historial de citas:**
- Estados pasados: 75% completada · 12% no-show · 8% cancelada · 5% reprogramada
- Estados futuros: 60% confirmada · 35% pendiente · 5% cancelada
- Canales: 50% teléfono · 30% presencial · 15% WhatsApp · 5% web
- Más citas lunes y miércoles, menos sábado — igual que una clínica real

---

## Posibilidades del demo

### Como herramienta de venta

El demo está diseñado para mostrar valor antes de cerrar un contrato. Casos de uso:

- **Presentación en reunión**: pantalla compartida, recorrer las 4 vistas mientras el cliente reconoce su propio flujo de trabajo
- **Demo en el sitio del cliente**: conectar con Google Calendar real del cliente en 5 minutos (ver `docs/SETUP-GOOGLE-API.md`) y mostrar sus propias citas en el calendario
- **Demo autónomo**: dejar el link corriendo en una tablet en la sala de espera de la clínica

### Personalización rápida para un cliente específico

Cambiar el nombre de la clínica, dirección, profesionales y servicios requiere editar solo dos archivos:

```
src/data/profesionales.json  →  nombres, especialidades, horarios
src/data/servicios.json      →  servicios, precios, duraciones
src/config/clinic.js         →  nombre, dirección, teléfono, horario
```

Los datos de historial y métricas se regeneran ejecutando:
```bash
node generate-historial.mjs   # (el script no está en el repo; se puede recrear)
```

### Extensiones posibles del sistema real

El demo ilustra la punta del iceberg. El sistema de automatización completo puede incluir:

| Módulo | Descripción |
|---|---|
| **Recordatorios automáticos** | WhatsApp 24h antes, con opción de confirmar o cancelar en el chat |
| **Gestión de no-shows** | Detección automática y reactivación del slot para otro paciente |
| **Encuesta post-cita** | Google Form enviado por WhatsApp al terminar la atención |
| **Ficha de paciente** | Google Sheets como base de datos ligera, actualizada automáticamente |
| **Reportes semanales** | Email automático al dueño con KPIs de la semana |
| **Canal web** | Widget de agendamiento embebible en cualquier sitio WordPress/Wix |
| **Integración con sistema clínico** | Conexión con Dental Office, Dentisoft u otros via API o scraping |

---

## Estructura del proyecto

```
src/
├── App.jsx                      # Componente raíz + tabs + Dashboard + demos
├── CalendarView.jsx             # Vista semanal/diaria con integración GCal
├── main.jsx                     # Entry point React
│
├── config/
│   ├── clinic.js                # Configuración centralizada de la clínica
│   └── google.js                # Credenciales y config de Google Calendar API
│
├── data/                        # Datos del demo (simula planillas Excel)
│   ├── pacientes.json
│   ├── servicios.json
│   ├── profesionales.json
│   ├── historial-citas.json
│   └── metricas.json
│
├── services/
│   ├── dataService.js           # API sobre los JSON locales
│   ├── googleCalendar.js        # Integración con Google Calendar API
│   └── integrationManager.js   # Estado y health checks de integraciones
│
└── public/
    └── dummy-calendar.ics       # Eventos importables a Google Calendar

docs/
└── SETUP-GOOGLE-API.md          # Guía de configuración de Google Calendar
```

---

## Variables de entorno

Copia `.env.example` a `.env` para activar la integración real con Google Calendar. Sin este archivo, la app corre completamente en modo demo local.

```env
VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
VITE_GOOGLE_API_KEY=xxxx
VITE_GOOGLE_CALENDAR_ID=primary
VITE_DATA_MODE=hybrid
```

Ver [docs/SETUP-GOOGLE-API.md](docs/SETUP-GOOGLE-API.md) para instrucciones detalladas.

---

*Demo de automatización · Powered by n8n + Google Calendar + WhatsApp Cloud API + ElevenLabs*
