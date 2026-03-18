# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Interactive demo application for a dental clinic appointment scheduling automation system. Showcases AI-powered scheduling via WhatsApp and voice channels, integrated with n8n, Google Calendar, and email. Entirely frontend — no backend required.

## Commands

All commands run from the project root:

```bash
npm install       # Install dependencies
npm run dev       # Start Vite dev server with HMR (port 5173)
npm run build     # Production build to /dist directory
npm run preview   # Preview the production build locally
```

## Architecture

Single-file React app (`src/App.jsx`) with four components rendered in a tab-based layout:

- **`Dashboard`** — KPI metrics (appointments today, pending, no-shows, projected revenue) + today's appointment list + active channels status + navigation buttons
- **`WhatsAppDemo`** — Simulated WhatsApp chat flow with patient/bot dialogue, animated n8n workflow node visualization showing real-time activation, and Google Calendar preview displaying the booked appointment
- **`VoiceDemo`** — Simulated phone call interface with live transcription display, animated waveform, call timer, and system action log showing n8n workflow steps
- **`StatusBadge`** — Reusable status indicator component (confirmed/pending/completed/no-show) used throughout appointments

## Key Design Decisions

- **Single-file monolith**: All code in `src/App.jsx` keeps the demo simple and easy to follow for understanding the end-to-end flow
- **Inline CSS-in-JS**: No external styling framework; all styles defined as inline objects for portability
- **Hardcoded demo data**: Clinic info, professionals, services, and appointment lists are generated and hardcoded, enabling offline demos
- **Tab-based navigation**: App state uses a single `view` variable to switch between dashboard, WhatsApp, and voice demos
- **Animated state progression**: Both WhatsApp and voice demos use `step` counters and `useEffect` hooks to simulate real-time workflow progression

## Important Implementation Details

- **Demo data generation** (`generateAppointments`): Creates realistic appointment distribution across multiple days with varying statuses. Uses `TODAY = new Date(2026, 2, 17)` as the reference date.
- **WhatsApp flow** (`WSP_FLOW` array): Defines the exact sequence of patient/bot messages with timing delays to simulate realistic conversation pacing
- **Voice flow** (`VOICE_TRANSCRIPT` array): Defines speaker turns (AI/patient) with delays for the simulated phone call
- **Calendar event state**: In `WhatsAppDemo`, `calendarEvent` state is set when the bot sends a "system" message, triggering the calendar preview
- **Call time tracking** (`VoiceDemo`): `callTime` increments by 1 second while `callStatus === "active"` to display elapsed call duration
- **n8n node visualization**: Both demos show node activation based on message count milestones, creating the illusion of real-time workflow execution

## Styling Conventions

- Color palette: `#2C2A26` (dark text), `#E8E5E0` (borders), `#F5F3F0` (background), accent colors per professional
- Responsive grid layouts using CSS Grid with `gridTemplateColumns`
- Animations: `fadeIn`, `slideUp`, `pulse`, `pulseRing`, `waveBar` defined in global `<style>` tag
- Whitespace and typography: DM Sans font family, deliberate padding/margins, subtle borders create hierarchy

## Common Development Patterns

- **State management**: React hooks (`useState`, `useEffect`, `useRef`) for all interactivity
- **Event handling**: Inline onClick handlers and onMouseEnter/Leave for UI feedback
- **Time formatting**: `fmtTime()` helper converts seconds to MM:SS format for call duration
- **Date formatting**: DAYS and MONTHS arrays for locale-aware date display
- **Component props**: Only `onNavigate`, `onBack` are passed between components; most state is local
