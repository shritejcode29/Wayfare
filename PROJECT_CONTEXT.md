# Wayfare — Multi-Leg Trip Planner (Project Context)

## Product Idea

A user enters a starting place and pins an exact destination on an OpenStreetMap-based map (e.g., "IIT Bombay, Powai, Mumbai"). Wayfare chains multiple transport legs (train, metro, bus, cab, auto, walk, flight, self-drive) so every route ends at the exact pinned destination. Users can switch any leg's mode and see total time and approx. fare update live.

## Tech Stack

- **Client:** React 19, Vite, TypeScript, Tailwind CSS, React Router, Leaflet + React-Leaflet (`client/`)
- **Server:** Node.js, Express, TypeScript, Mongoose, Zod, JWT (`httpOnly` cookies + refresh), Helmet, Winston/Morgan, express-rate-limit, ioredis (`server/`)
- **Maps and place data:** OpenStreetMap tiles via Leaflet; Photon place search; Nominatim reverse lookup; OpenRouteService walking/driving and access legs; Overpass route-corridor places and transit-stop fallback; locally maintained, administrator-imported timetable data. All provider requests are proxied and cached by the API. There are no Google Maps or Google Places dependencies.
- **Testing:** Jest + Supertest for the server; Vitest + React Testing Library for the client; Playwright E2E
- **Deployment:** Docker Compose, Vercel client, Render/AWS API, MongoDB Atlas

## Design Tokens & Theme

- Fonts: `Cabin Bold` for the Wayfare wordmark, `Work Sans` for body and route details, and `Fredoka` for optional display accents.
- Primary theme: warm parchment (`#FAF7F0`), moss green (`#4D7C0F`), deep moss text (`#1A2E05`), cream highlights (`#F3E8D2`), trail-stone borders (`#E7E5E4`), and terracotta CTA accent (`#C2410C`).
- Mode chips: train `#DCEFEA`/`#0B544F`, metro `#E3E8FB`/`#2B3A8C`, cab `#FDE9C8`/`#7A3E06`, bus `#F7DDE6`/`#8A1F4A`, walk `#EDEDED`/`#333333`.
- Radii & touch: `16px` cards (`rounded-card`), `10px` inputs (`rounded-input`), `44px` minimum touch target (`min-h-touch`).

## Rules

- Work one step at a time; do not build ahead of the current prompt.
- Keep backend modular: `routes -> controllers -> services -> models`, validated with Zod, with global `errorHandler`.
- No hardcoded secrets; use `.env` and keep `.env.example` updated.
- All fares are approximate only and always labelled `approx.`. Show only verified schedules by default. `SHOW_UNVERIFIED_TIMETABLES=true` may expose unverified service data only in development, clearly marked; never allow it in production. Never invent timetable data or show seat availability.
- Write focused server, component, and E2E tests for core behavior.
- **Windows PowerShell note:** Use `npm.cmd` instead of `npm` (`npm.ps1` is restricted).
- Verify after every step: `npm.cmd run format:check`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run build`.

## Current Progress

- **Done (Steps 1–10):** Monorepo setup, MongoDB/Zod models, JWT auth, OpenStreetMap-based map selection and geocoding, Dijkstra route search and recalculation, corridor places, authenticated trip/saved-place CRUD, itinerary days and public read-only sharing, server-side Anthropic tool planning and route explanations, Redis TTL caching, API rate limits, Helmet and Mongo operator sanitization, structured logging, Jest/Supertest and React Testing Library tests, Playwright search/switch/save flow, Docker Compose, GitHub Actions CI, and deployment documentation.
- **Timetable layer:** Station and Service schemas, validated admin-only timetable import, verified scheduled departures by default, development-only unverified departures behind `SHOW_UNVERIFIED_TIMETABLES`, estimated fallback, official booking links, and departure-time UI. `data/timetables/maharashtra-from-pune-timetable.json` is unverified starter data; do not mark any service verified without checking official operator sources.
