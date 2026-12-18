# Wayfare — Multi-Leg Trip Planner (Project Context)

## Product Idea
A user enters a starting place and pins an exact destination on Google Maps (e.g., "IIT Bombay, Powai, Mumbai"). Wayfare chains multiple transport legs (train, metro, bus, cab, auto, walk, flight, self-drive) so every route ends at the exact pinned destination. Users can switch any leg's mode and see total time and approx. fare update live.

## Tech Stack
- **Client:** React 19, Vite, TypeScript, Tailwind CSS, React Router, Google Maps JS + Places Autocomplete (`client/`)
- **Server:** Node.js, Express, TypeScript, Mongoose, Zod, JWT (`httpOnly` cookies + refresh), bcryptjs, Helmet, express-rate-limit, ioredis (`server/`)
- **Testing:** Vitest + Supertest (`server/tests/`)
- **Planned:** Anthropic API (AI layer), Docker, GitHub Actions

## Design Tokens & Theme
- Font: `Inter`
- Primary theme: clean white (`#FFFFFF`) + light mint-green (`#F4FAF7`, `#EAF6F0`, `#DCEFEA`, `#BFE3D5`) with primary teal `#0F766E` (`#148A72` accent), dark trip planner panel `#1B1F23`, amber badge `#FDE9C8` / `#7A3E06`.
- Mode chips: train `#DCEFEA`/`#0B544F`, metro `#E3E8FB`/`#2B3A8C`, cab `#FDE9C8`/`#7A3E06`, bus `#F7DDE6`/`#8A1F4A`, walk `#EDEDED`/`#333333`.
- Radii & touch: `16px` cards (`rounded-card`), `10px` inputs (`rounded-input`), `44px` minimum touch target (`min-h-touch`).

## Rules
- Work one step at a time; do not build ahead of the current prompt.
- Keep backend modular: `routes -> controllers -> services -> models`, validated with Zod, with global `errorHandler`.
- No hardcoded secrets; use `.env` and keep `.env.example` updated.
- All fares are approximate only and always labelled `approx.` (never book tickets).
- Write Vitest tests for core logic.
- **Windows PowerShell note:** Use `npm.cmd` instead of `npm` (`npm.ps1` is restricted).
- Verify after every step: `npm.cmd run format:check`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run build`.

## Current Progress
- **Done (Steps 1–7):** Monorepo setup, Mongoose/Zod models + seed script, JWT cookie auth + Login/Register/ProtectedRoute, Google Maps leg endpoint + Autocomplete + draggable pin, Dijkstra multi-leg route engine (`/api/routes/search`, `/api/routes/recalculate`), main planner UI, corridor places (`GET /api/places/along-route` with Explore toggle off by default).
- **Remaining:**
  - Step 8: Trips & Saved Places CRUD API + wire `Save trip`, `My trips`, and `Saved places` to MongoDB.
  - Step 9: Anthropic AI layer (natural-language search + plain-English route explanation).
  - Step 10: Docker (`Dockerfile`, `docker-compose.yml`) + GitHub Actions CI.