# Wayfare

Wayfare is a MERN + AI multi-leg trip planner that builds door-to-door route chains across multiple transport modes (`train`, `metro`, `bus`, `cab`, `auto`, `walk`, `flight`, `self-drive`).

## Monorepo Structure

```text
WayFare/
├── client/          # React + Vite + TypeScript + Tailwind CSS
├── server/          # Node.js + Express + TypeScript + Mongoose + Zod
├── eslint.config.mjs
├── .prettierrc
├── .gitignore
└── package.json     # Root workspace scripts
```

## Prerequisites

- **Node.js** >= 20
- **MongoDB** (local MongoDB instance or MongoDB Atlas connection URI)

> **Windows PowerShell note:** If `npm` is blocked by execution policy (`npm.ps1 cannot be loaded`), run `npm.cmd` instead of `npm`.

## Setup

1. **Install dependencies** from the repository root:

   ```bash
   npm install
   ```

2. **Configure environment variables** by copying each `.env.example` to `.env`:

   ```bash
   # PowerShell
   Copy-Item server/.env.example server/.env
   Copy-Item client/.env.example client/.env
   ```

   Update `server/.env` with your `MONGODB_URI` (defaults to `mongodb://localhost:27017/wayfare`).

## Running Both Apps

- **Run server and client together** from the root:

  ```bash
  npm run dev
  ```

- **Or run them in separate terminals:**

  ```bash
  # Terminal 1 — Express API (http://localhost:5000)
  npm run dev:server

  # Terminal 2 — React + Vite UI (http://localhost:5173)
  npm run dev:client
  ```

- **Verify the API health check:** Visit `http://localhost:5000/health` in your browser or run:

  ```bash
  curl http://localhost:5000/health
  ```

## Scripts

| Command                | Description                                         |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | Start both `/server` and `/client` concurrently     |
| `npm run typecheck`    | Run TypeScript type checking across both workspaces |
| `npm run lint`         | Run ESLint across the monorepo                      |
| `npm run format`       | Format code with Prettier                           |
| `npm run format:check` | Check formatting without modifying files            |
| `npm run test`         | Run server unit & integration tests                 |
| `npm run build`        | Build both server and client for production         |
