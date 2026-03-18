# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Interactive demo application for a dental clinic appointment scheduling automation system. It showcases AI-powered scheduling via WhatsApp and voice channels, integrated with n8n, Google Calendar, and email. Entirely frontend — no backend required.

## Commands

All commands run from `agendamientos/clinica-agendamiento/`:

```bash
npm install       # Install dependencies
npm run dev       # Start Vite dev server with HMR
npm run build     # Production build to /dist
npm run preview   # Preview production build
```

## Architecture

Single-file React app (`src/App.jsx`) exporting four components rendered in a tab-based layout:

- **`Dashboard`** — KPI metrics cards + today's appointment list + active channels status
- **`WhatsAppDemo`** — Simulated WhatsApp chat flow with n8n workflow node visualization and Google Calendar preview
- **`VoiceDemo`** — Simulated phone call with live transcription, waveform animation, and system action logs
- **`StatusBadge`** — Reusable status indicator (confirmed/pending/completed/no-show)

All styling is inline CSS-in-JS (no external CSS framework). Demo data (clinic name, professionals, services, appointments) is hardcoded in `App.jsx`.

The `clinica-dental-demo.jsx` file at the `agendamientos/` root is a reference copy of the app component — not imported anywhere.
