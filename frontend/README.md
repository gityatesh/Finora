# Finora Frontend

React + TypeScript + Tailwind CSS frontend for **Finora** (academic credit & risk decision-support prototype).

## Prerequisites

- **Node.js** 18+ and **npm**
- **Finora Docker backend** running on `http://localhost:8000` (API base: `http://localhost:8000/api/v1`)

Start the backend services from the repository root if they are not already running:

```bash
docker compose up -d
```

## Running the Frontend Locally

1. Install dependencies:

   ```bash
   cd frontend
   npm install
   ```

2. Start the Vite development server on port `3000`:

   ```bash
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) in your browser.

> **Note:** The Vite server is configured with `port: 3000` and `strictPort: true` in `vite.config.ts` so it matches the backend CORS allowlist (`http://localhost:3000`).

## Production Build

```bash
npm run build
```

Runs `tsc -b` followed by `vite build` and outputs the production bundle to `dist/`.

## Seeded Demo Accounts

The `/login` page includes one-click demo credential pills for all 6 seeded accounts:

- **Customer:** `customer@finora.dev` / `Customer@123`
- **Analyst:** `analyst@finora.dev` / `Analyst@123`
- **Analyst 2:** `analyst2@finora.dev` / `Analyst@123`
- **Manager:** `manager@finora.dev` / `Manager@123`
- **Manager 2:** `manager2@finora.dev` / `Manager@123`
- **Admin:** `admin@finora.dev` / `Admin@123`
