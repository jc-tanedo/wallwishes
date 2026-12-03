<div align="center">

# ✨ WallWishes — Interactive Pledge Wall

**A self-hosted digital pledge wall suite built for live events, conferences, and exhibitions.**  
Collect vector handwritten signatures at touchscreen kiosks, spotlight them live on a big screen wall, and export print-ready keepsakes & spreadsheets — with zero login required.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)
![Material 3 Expressive](https://img.shields.io/badge/Design-Material%203%20Expressive-6750A4?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/Storage-PostgreSQL-4169E1?style=flat-square&logo=postgresql)
![Docker + Traefik](https://img.shields.io/badge/Deploy-Docker%20%2B%20Traefik-2496ED?style=flat-square&logo=docker)

<br />

<img src="docs/media/showcase-light.png" alt="WallWishes Big Screen Showcase Wall" width="900" />

</div>

---

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [Interactive Feature Showcase](#interactive-feature-showcase)
- [Architecture & Tech Stack](#architecture--tech-stack)
- [Installation & Deployment](#installation--deployment)
  - [Prerequisites](#prerequisites)
  - [Option A: Local / Bare-Metal Node.js](#option-a-local--bare-metal-nodejs)
  - [Option B: Docker & Docker Compose (Root Domain)](#option-b-docker--docker-compose-root-domain)
  - [Option C: Dedicated Server Behind Traefik (Domain Subpath)](#option-c-dedicated-server-behind-traefik-domain-subpath)
  - [Environment Variables & Backups](#environment-variables--backups)
- [Operator Guide (Running an Event)](#operator-guide-running-an-event)
  - [1. Create & Save a Session](#1-create--save-a-session)
  - [2. Set Up the Pledge Kiosk](#2-set-up-the-pledge-kiosk)
  - [3. Launch the Big Screen Showcase](#3-launch-the-big-screen-showcase)
  - [4. Live Moderation & Wall Settings](#4-live-moderation--wall-settings)
  - [5. Export Records & Wall Posters](#5-export-records--wall-posters)
  - [6. Resume Any Saved Session](#6-resume-any-saved-session)
- [Development Guide](#development-guide)
  - [Commands & Project Layout](#commands--project-layout)
  - [Engineering & Design Notes](#engineering--design-notes)
  - [REST & SSE API Reference](#rest--sse-api-reference)
- [Troubleshooting](#troubleshooting)

---

## Overview & Key Features

- **Dual-Screen Event Architecture**:
  - **Pledge Kiosk (`/s/[sessionId]/pledge`)**: Touch- and stylus-optimized intake with calligraphic vector capture (`perfect-freehand`), pen thickness selector, Undo/Clear, animated post-submit confirmation, guest SVG download, and configurable auto-reset countdown.
  - **Big Screen Showcase (`/s/[sessionId]/showcase`)**: Full-viewport branded header + configurable `N × M` (default `5 × 3`) vector signature grid, automatic pagination, and real-time FIFO **Spotlight Hero** reveals upon submission.
- **Material 3 Expressive & Light/Dark Themes**:
  - Powered by `m3-expressive-react` with runtime dynamic color palettes generated from any hex seed color (presets or custom color picker) and full Light / Dark mode support across every screen and exported poster.
  - Signatures are **always captured, displayed, and exported in crisp black ink (`#111827`) on pure white (`#FFFFFF`)** so handwriting remains sharp and legible on every screen and dark-mode wall.
- **Zero-Login Session Persistence & Capability Security**:
  - No user accounts required. Every session generates an unambiguous 8-character **Session ID**, shareable public Kiosk & Showcase QR codes, and a separate **private Admin URL/QR** secured by a cryptographically random token (stored as a SHA-256 hash and verified with `crypto.timingSafeEqual`).
  - **All branding & settings have ready-to-go defaults** — launch a complete pledge wall in one click or customize every detail.
- **Comprehensive Export Suite**:
  - Download **CSV**, **Excel (`.xlsx`)**, **Excel with embedded PNG signatures**, a **complete ZIP archive** (spreadsheets + metadata JSON + individual `SVG` and `PNG` signatures), or **Light/Dark Wall Posters** in **Vector SVG**, **4K PNG**, and **multi-page PDF**.

---

## Interactive Feature Showcase

### Live Kiosk Signing & Confirmation Flow

Guests enter their details, draw smoothly on the white vector signature pad with finger, stylus, or mouse, and receive an animated playback confirmation before the kiosk auto-resets for the next attendee.

<div align="center">
  <img src="docs/media/demo-pledge-signing.gif" alt="Live Kiosk signing and post-submit confirmation animation" width="840" />
</div>

### Real-Time Big Screen Spotlight Reveal

Immediately after submission, the server pushes `pledge:created` over Server-Sent Events (SSE). The Big Screen jumps to the target page, springs open a center **Spotlight Hero** card, animates the signature strokes, and settles the card into the grid.

<div align="center">
  <img src="docs/media/demo-showcase-spotlight.gif" alt="Real-time SSE Spotlight Hero reveal on the Big Screen Showcase" width="840" />
</div>

### Light & Dark Mode Across Screens

Every screen adapts dynamically to your chosen **Material 3 Expressive** seed color and theme mode while framing signatures in high-contrast black-on-white cards:

<table>
  <tr>
    <th align="center">Session Launcher — Light Mode</th>
    <th align="center">Session Launcher — Dark Mode</th>
  </tr>
  <tr>
    <td><img src="docs/media/home-light.png" alt="Session Launcher in Light Mode" width="100%" /></td>
    <td><img src="docs/media/home-dark.png" alt="Session Launcher in Dark Mode" width="100%" /></td>
  </tr>
  <tr>
    <th align="center">Big Screen Wall — Light Mode</th>
    <th align="center">Big Screen Wall — Dark Mode</th>
  </tr>
  <tr>
    <td><img src="docs/media/showcase-light.png" alt="Big Screen Showcase in Light Mode" width="100%" /></td>
    <td><img src="docs/media/showcase-dark.png" alt="Big Screen Showcase in Dark Mode" width="100%" /></td>
  </tr>
</table>

---

## Architecture & Tech Stack

```mermaid
flowchart LR
  K["Pledge Kiosk<br/>/s/[id]/pledge"] -->|"POST pledge<br/>vector paths"| API["Next.js 16 App Router<br/>API & SSR Routes"]
  S["Big Screen Wall<br/>/s/[id]/showcase"] <-->|"EventSource SSE<br/>live updates"| BUS["In-Process<br/>SSE Event Bus"]
  A["Admin Console<br/>/s/[id]/admin?token=..."] -->|"x-admin-token<br/>moderate & configure"| API
  API --> DB[("PostgreSQL<br/>node-postgres")]
  API --> BUS
  API --> EXP["Export Engine<br/>CSV · XLSX · ZIP · SVG · 4K PNG · PDF"]
```

| Layer | Library / Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | Next.js 16 (App Router, `standalone`) + React 19 + TypeScript | SSR pages, API routes, SSE streaming, subpath `basePath` |
| **Design System** | `m3-expressive-react` + Tailwind CSS v4 + `motion` | Dynamic M3 Expressive tokens, spring physics, light/dark modes |
| **Typography** | `@fontsource/plus-jakarta-sans` + `roboto-fontface` + `@expo-google-fonts/roboto` | Offline-safe browser fonts + bundled `.ttf` fonts for raster exports |
| **Database** | PostgreSQL via `pg` | Pooled connections and persistent storage |
| **Signatures** | `perfect-freehand` | Velocity/pressure-sensitive calligraphic vector SVG paths |
| **Real-Time** | Server-Sent Events (`ReadableStream` + 15s heartbeats) | Live showcase spotlights, moderation, and config sync |
| **Admin & QR** | `@tanstack/react-table` v8 + `qrcode` | Searchable/filterable moderation table + QR PNG & card generation |
| **Exports** | `exceljs` + `@resvg/resvg-js` + `jszip` + `pdf-lib` | Spreadsheets with embedded PNGs, ZIP archives, 4K PNG & PDF posters |
| **Validation** | `zod` | Schema validation for sessions, logos, fields, and SVG paths |

---

## Installation & Deployment

### Prerequisites

- **For bare-metal Node.js**: **Node.js >= 22.13**, `npm`, and a PostgreSQL database.
- **For containerized hosting**: **Docker** and **Docker Compose** (v2).

---

### Option A: Local / Bare-Metal Node.js

```bash
# 1. Clone and enter the repository
git clone <your-repo-url> wallwishes
cd wallwishes

# 2. Install dependencies
npm install

# 3. Configure an existing PostgreSQL database
cp .env.example .env
# Set DATABASE_URL and WALLWISHES_DASHBOARD_PASSWORD in .env.
# Set NEXT_PUBLIC_BASE_PATH to an empty value for local URLs.

# 4a. Run in development mode
npm run dev
# App opens at http://localhost:3000

# 4b. Or build & run in production mode
npm run build
cp -r .next/static .next/standalone/.next/static
cp -r assets .next/standalone/assets
cp -r public .next/standalone/public
PORT=3000 HOSTNAME=0.0.0.0 node --env-file=.env .next/standalone/server.js
```

---

### Option B: Docker & Docker Compose (Root Domain)

Create your local Compose and environment files on a fresh checkout. If you already have a customized `docker-compose.yml`, keep it and review the example for updates.

```bash
cp docker-compose.example.yml docker-compose.yml
cp .env.example .env
```

Set `POSTGRES_PASSWORD` and `WALLWISHES_DASHBOARD_PASSWORD` in `.env` before starting either Docker Compose deployment.

> [!IMPORTANT]
> **`NEXT_PUBLIC_BASE_PATH` is baked into Next.js routing and client assets at image build time.**
> Existing installations should update the build argument and router rule in their local `docker-compose.yml` from the example. Rebuild the image with `docker compose up -d --build` whenever changing the base path, using the desired value as shown in the commands.

To host WallWishes at the root of a domain (`https://pledge.yourdomain.com`):

```bash
NEXT_PUBLIC_BASE_PATH="" WALLWISHES_HOST=pledge.yourdomain.com docker compose up -d --build
```

An explicitly empty `NEXT_PUBLIC_BASE_PATH` serves `/` and all child paths on the dedicated host. Leaving it unset defaults to `/wallwishes`.

PostgreSQL stores data in the Compose-managed `postgres-data` volume.

---

### Option C: Dedicated Server Behind Traefik (Domain Subpath)

WallWishes is built to run cleanly under a subpath such as `https://events.yourdomain.com/wallwishes` behind **Traefik**.

1. **Preserve the prefix in Traefik (recommended)**
   - Build with `NEXT_PUBLIC_BASE_PATH=/wallwishes`.
   - The Compose example matches requests on `events.yourdomain.com` with the literal `/wallwishes` prefix.
   - **Do not** add a `StripPrefix` middleware — Next.js expects the `/wallwishes` prefix when `basePath` is set.

2. **Keep SSE streams open through Traefik**
   - Do **not** attach response-buffering middlewares to the WallWishes router.
   - Ensure your Traefik `websecure` entrypoint's `respondingTimeouts.readTimeout` is high enough or `0` (unlimited) so long-lived SSE connections (`/api/sessions/[id]/events`) stay open cleanly. (The server also sends `: ping` heartbeats every 15 seconds and clients auto-reconnect.)

3. **Launch with Docker Compose**:

```bash
# Edit docker-compose.yml if you need to attach your external Traefik Docker network:
#   networks:
#     - traefik

WALLWISHES_HOST=events.yourdomain.com \
NEXT_PUBLIC_BASE_PATH=/wallwishes \
TRAEFIK_CERTRESOLVER=letsencrypt \
docker compose up -d --build
```

The included [Dockerfile](Dockerfile) and [Compose example](docker-compose.example.yml) copy `.next/standalone`, `.next/static`, `public`, and `assets/fonts` (Roboto TTFs for server-side PNG/PDF generation) into a slim `node:22-slim` image.

---

### Environment Variables & Backups

| Variable | Scope | Default | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_BASE_PATH` | Build time | `""` | Subpath prefix (e.g. `/wallwishes`). Leave empty for root domain. |
| `DATABASE_URL` | Runtime | — | PostgreSQL connection URL for deployments outside Compose. |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Runtime | — | Connection settings used by Compose or by standalone deployments without a URL. |
| `POSTGRES_USER` | Compose | `wallwishes` | PostgreSQL login initialized when the volume is first created. |
| `POSTGRES_PASSWORD` | Compose | Required | Password for the PostgreSQL login. |
| `WALLWISHES_DASHBOARD_PASSWORD` | Runtime | Unset | Organizer password for opening the launcher and creating sessions. |
| `WALLWISHES_SUPER_ADMIN_PASSWORD` | Runtime | Unset | Optional, distinct password that also unlocks the **Sessions** tab for listing, archiving, unarchiving, backing up, and restoring sessions. |
| `POSTGRES_DB` | Compose | `wallwishes` | Database initialized when the volume is first created. |
| `PORT` | Runtime | `3000` | HTTP port listened on by Next.js server. |
| `HOSTNAME` | Runtime | `0.0.0.0` (in Docker) | Bind interface (`0.0.0.0` required for container networking). |
| `WALLWISHES_HOST` | Compose | `events.example.com` | Hostname used in Traefik router rule. |
| `TRAEFIK_CERTRESOLVER` | Compose | `letsencrypt` | Traefik TLS certresolver name. |

Set the passwords in `.env` and sign in over HTTPS with the username `wallwishes`. Use the organizer password for the launcher or the super-admin password for the launcher and **Sessions** tab. If both are blank, the launcher and session creation are disabled. The kiosk and showcase stay public, and each session’s Admin Console uses its own token.

After changing either password in a Compose deployment, apply it with `docker compose up -d --force-recreate wallwishes`. If your browser has cached the organizer login, use a private window to sign in as super admin.

Back up PostgreSQL with `pg_dump`.

### Import an existing SQLite database

Stop the SQLite-backed app before the import so it cannot accept writes during the cutover. Keep a backup of the SQLite database and any accompanying WAL files. The importer reads the source in place and requires an empty PostgreSQL target.

With Compose, run these commands from the project directory. Replace `./data` with the directory containing your SQLite database if you used a custom data directory.

```bash
docker compose stop wallwishes
docker compose build wallwishes
docker compose run --rm -v "./data:/legacy:ro" wallwishes \
  node scripts/migrate-sqlite.mjs /legacy/wallwishes.sqlite
docker compose up -d
```

For a standalone installation, set the target database connection in `.env` and run `node --env-file=.env scripts/migrate-sqlite.mjs ./data/wallwishes.sqlite` before starting the new app.

The import preserves existing session links, admin tokens, signatures, and pledge order. Check the reported counts and verify an existing session before retiring the SQLite backup.

---

## Operator Guide (Running an Event)

### 1. Create & Save a Session

Open the **Session Launcher** (`/`):
- **One-Click Launch**: Every field has sensible defaults (`Community Pledge Wall`, Royal Indigo `#4A3B8C`, Light Mode, `Organization / Role` enabled). Click **Create Pledge Wall** immediately or customize your Event Title, Host/Subtitle, Pledge Statement, PNG/JPEG/WebP Logo, Seed Color, Default Theme, and Optional Intake Fields.
- **Save Your Session**: Immediately upon creation, the **Session Ready** modal gives you:
  - A short 8-character **Session ID** (e.g. `wzftx4tk`).
  - **Public Kiosk QR**, **Public Big Screen Showcase QR**, and a **Private Admin Console QR** (contains your secret Admin key).
  - **Save Access Card (PNG)** to download a single printable reference sheet containing your Session ID and all three QR codes.

<div align="center">
  <img src="docs/media/session-access-qr.png" alt="Session Access Modal with Session ID, 3 QR codes, and Save Access Card button" width="840" />
</div>

---

### 2. Set Up the Pledge Kiosk

Open `/s/[sessionId]/pledge` on one or more tablets, touch kiosks, or share the Kiosk QR for BYOD mobile signing:
1. Guests fill in **Full Name** plus any optional fields enabled for the session.
2. Guests sign inside the crisp white **Signature Pad** using **Fine**, **Medium**, or **Bold** ink, with **Undo** and **Clear** controls.
3. Clicking **Submit Pledge** saves the vector signature, streams it to the Big Screen Showcase, and opens a confirmation card where the attendee can optionally download their personal **SVG signature** before the kiosk auto-resets (`kiosk_reset_seconds`).
4. Use the top-right icons to open the **BYOD Mobile QR**, launch the **Big Screen**, toggle **Fullscreen**, or switch **Light / Dark mode**.

<div align="center">
  <img src="docs/media/kiosk-pledge.png" alt="Pledge Intake Kiosk with custom branding and vector signature pad" width="840" />
</div>

---

### 3. Launch the Big Screen Showcase

Open `/s/[sessionId]/showcase` on the venue projector, LED wall, or large monitor and press the fullscreen button in the floating bottom HUD.

- **Auto-Hiding Floating HUD** (move mouse or tap anywhere to reveal, auto-hides after ~3.2s):
  - **Prev / Play-Pause / Next**: Navigate grid pages or pause auto-cycling.
  - **Sparkles (Replay Spotlight)**: Re-trigger the latest pledge's Spotlight Hero entrance.
  - **QR Toggle**: Show/hide a corner **Scan to Pledge** QR card so audience members can sign from their seats.
  - **Theme & Fullscreen**: Switch Light/Dark mode or toggle browser fullscreen.
- **Connection Indicator**: The live pill in the header shows a green dot while the SSE stream is connected (and automatically reconnects + resyncs if Wi-Fi drops).

<div align="center">
  <img src="docs/media/showcase-dark.png" alt="Big Screen Showcase in Dark Mode showing black-on-white signature cards" width="840" />
</div>

---

### Super-admin session management

Sign in to the launcher as `wallwishes` using `WALLWISHES_SUPER_ADMIN_PASSWORD` to open the **Sessions** tab. If your browser already uses the organizer password, open a private window to sign in separately.

The **Sessions** tab lists active and archived sessions with pledge counts. It can archive or unarchive any session. **Export backup** downloads a JSON file with the session settings and all pledges, including hidden ones and their contact details. Keep these files private. **Load backup** creates a new active session with fresh links and an admin token.

### 4. Live Moderation & Wall Settings

Open `/s/[sessionId]/admin?token=<adminToken>` (or scan the Private Admin QR).

- **Pledges & Moderation Tab**:
  - View live KPI counts (Total, Live on Wall, Hidden, Wall Grid dimensions).
  - Search by name, organization, email, or note, and filter by **All / Live / Hidden**.
  - Flip the **Live on Wall** switch to hide/unhide a drawing on the big screen immediately (even mid-spotlight).
  - Click **✨** to replay any pledge's **Spotlight** on the big screen, **⬇** to download that pledge's black-on-white SVG, or **🗑** to delete.
- **Wall Settings Tab**:
  - Use **Archive Session** to close the kiosk to new pledges, or **Unarchive Session** to reopen it. The showcase stays available.
  - **Show pledge names** controls whether names appear in the showcase grid and spotlight. Names are shown by default.
  - Edit Title, Subtitle, Pledge Statement, Logo, M3 Seed Color, Default Theme, Wall Grid (a maximum of `2–8` columns and `1–6` rows), Page Cycle Interval, Spotlight Duration, Kiosk Auto-Reset Delay, and Intake Fields (Enabled, Required, Custom Labels). Saving pushes updates live to all connected Kiosk and Showcase screens. The showcase starts at two columns, adds columns as pledges fill the grid, and starts a new page once the maximum is reached.

<div align="center">
  <img src="docs/media/admin-pledges.png" alt="Admin Console Pledges and Moderation table" width="840" />
</div>

---

### 5. Export Records & Wall Posters

Switch to the **Exports & Wall Poster** tab in the Admin Console to download event deliverables anytime:

<div align="center">
  <img src="docs/media/admin-exports.png" alt="Admin Console Exports and Wall Poster panel" width="840" />
</div>

| Export Option | Format | Contents |
| :--- | :--- | :--- |
| **CSV Spreadsheet** | `.csv` | UTF-8 BOM spreadsheet with all pledger fields, status, timestamps, file paths, and inline SVG markup |
| **Excel Table Only** | `.xlsx` | Styled header workbook (`Pledges` + `Session Info` tabs) |
| **Excel + Embedded Signatures** | `.xlsx` | Full workbook with rendered black-on-white PNG signature images embedded directly into each row |
| **Complete Archive Bundle** | `.zip` | `pledges.csv` + `pledges-with-signatures.xlsx` + `session-info.json` + individual `signatures/svg/*.svg` and `signatures/png/*.png` |
| **Wall Poster Snapshot** | `.svg` · `.png` · `.pdf` | Branded Light or Dark poster grid of visible pledges (Vector SVG, 3840px 4K PNG, or paginated 16:9 PDF) |

---

### 6. Resume Any Saved Session

From the Home Launcher (`/`):
- Paste a saved **Session ID** (e.g. `cve3862g`) or **any saved Kiosk / Showcase / Admin URL** into **Save & Resume Session** and click **Load Session**.
- If you paste the private Admin URL (`.../admin?token=...`), your Admin key is extracted automatically. If you navigate to `/s/[id]/admin` without a token, an **Admin Console Locked** screen prompts you to paste either the secret token or full saved Admin URL.

---

## Development Guide

### Commands & Project Layout

```bash
npm run dev        # Start Next.js Turbopack dev server
npm run typecheck  # Run TypeScript check (tsc --noEmit)
npm run build      # Build production standalone output
npm run start      # Start Next.js production server

# Verify subpath production build locally
NEXT_PUBLIC_BASE_PATH=/wallwishes npm run build
```

```text
├── assets/fonts/              # Bundled Roboto Regular/Medium/Bold .ttf files for resvg PNG/PDF rendering
├── docs/media/                # README screenshots and animated GIFs
├── public/                    # Static public assets
├── src/
│   ├── app/
│   │   ├── globals.css        # Tailwind v4 + CSS @layer ordering for m3-expressive-react
│   │   ├── layout.tsx         # Root font imports + AppThemeProvider
│   │   ├── page.tsx           # Session Launcher & Resume workspace
│   │   ├── s/[sessionId]/
│   │   │   ├── pledge/        # Touch Pledge Kiosk page
│   │   │   ├── showcase/      # Big Screen Showcase wall + Spotlight queue
│   │   │   └── admin/         # Token-gated Admin Console (Table, Exports, Share QR, Settings)
│   │   └── api/               # App Router REST & SSE endpoints (force-dynamic, nodejs runtime)
│   ├── components/            # M3 ThemeProvider, SignaturePad, AnimatedSignature, QrCodeCard, Dialogs
│   └── lib/
│       ├── api-helpers.ts     # Admin token extraction & verification guard
│       ├── db.ts              # PostgreSQL pool and typed CRUD helpers
│       ├── events.ts          # In-memory SSE pub/sub bus keyed by sessionId
│       ├── exports.ts         # CSV, ExcelJS, JSZip, Wall Poster SVG/4K PNG/PDF generators
│       ├── recent-sessions.ts # Browser localStorage recent session store
│       ├── signature.ts       # SVG path sanitization, fitted viewBox, standalone black-on-white SVG
│       ├── types.ts           # Shared TypeScript interfaces & Zod schemas
│       └── url.ts             # Subpath-safe withBasePath(), buildPublicUrl(), parseSessionInput()
├── Dockerfile                 # Multi-stage node:22-slim standalone image
└── docker-compose.example.yml # Compose template with Traefik subpath labels
```

### Engineering & Design Notes

- **Subpath-Safe URLs**: Client fetches, `EventSource` URLs, download links, and shareable QR links always pass through `withBasePath()` / `buildPublicUrl()` in [src/lib/url.ts](src/lib/url.ts) so deployments work identically at `/` or `/wallwishes`.
- **Tailwind v4 + `m3-expressive-react` CSS Layering**: [src/app/globals.css](src/app/globals.css) declares `@layer theme, base, m3, components, utilities;` and imports `m3-expressive-react/styles.css` into `layer(m3)`. This prevents Tailwind preflight resets from breaking M3 components while allowing Tailwind utility classes (`rounded-[28px]`, flex/grid helpers) to compose cleanly.
- **Black-on-White Vector Signatures**: [SignaturePad.tsx](src/components/SignaturePad.tsx) maps pointer/stylus coalesced events to an `800×320` coordinate space via `perfect-freehand`. On submit, [signature.ts](src/lib/signature.ts) validates every SVG path command against a strict numeric/command allowlist (`SAFE_SVG_PATH_REGEX`), computes a tightly fitted `viewBox`, and renders `#111827` ink on `#FFFFFF` white across UI cards and exports.
- **Offline-Safe Raster Exports**: `@resvg/resvg-js` loads the bundled Roboto `.ttf` files from `assets/fonts/` (`loadSystemFonts: false` when bundled fonts are found), so 4K PNG posters, PDF pages, and embedded Excel signature PNGs render reliably inside minimal Linux/Docker containers with no system font dependencies.
- **Capability Token Auth**: Session creation returns a random 32-char hex `adminToken` once and stores only `sha256(adminToken)` in PostgreSQL. Admin endpoints accept `x-admin-token` headers (or `?token=` for direct browser downloads) and verify via `crypto.timingSafeEqual`.

### REST & SSE API Reference

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | PostgreSQL connectivity check (`{ ok: true, database: "postgres" }`) |
| `POST /api/sessions` | Public | Create a session (all body fields optional with defaults); returns `{ session, adminToken }` |
| `GET /api/sessions/[id]` | Public | Fetch public session config & `{ total, visible, hidden }` pledge counts |
| `PATCH /api/sessions/[id]` | Admin | Update branding, theme, grid, timing, or fields; emits `session:updated` SSE |
| `DELETE /api/sessions/[id]` | Admin | Permanently delete session and cascading pledges |
| `POST /api/sessions/[id]/verify-admin` | Admin | Validate token via header or JSON body |
| `GET /api/sessions/[id]/pledges` | Public / Admin | List visible pledges (pass `?includeHidden=1` with Admin token for all) |
| `POST /api/sessions/[id]/pledges` | Public | Submit pledge + signature SVG paths; emits `pledge:created` SSE |
| `PATCH /api/sessions/[id]/pledges/[pid]` | Admin | Toggle `is_hidden` or edit name/org; emits `pledge:updated` SSE |
| `DELETE /api/sessions/[id]/pledges/[pid]` | Admin | Delete pledge; emits `pledge:deleted` SSE |
| `POST /api/sessions/[id]/pledges/[pid]/spotlight` | Admin | Trigger Spotlight Hero replay on Showcase; emits `pledge:spotlight` SSE |
| `GET /api/sessions/[id]/pledges/[pid]/signature` | Public* | Download single black-on-white signature (`?format=svg\|png`); requires Admin token if hidden |
| `GET /api/sessions/[id]/events` | Public | Live Server-Sent Events stream (`connected`, `pledge:*`, `session:updated`) |
| `GET /api/sessions/[id]/export` | Admin | Export `format=csv\|xlsx\|xlsx-images\|zip\|poster-svg\|poster-png\|poster-pdf` (`&theme=light\|dark`) |

---

## Troubleshooting

- **404 on JS/CSS assets or SSE behind Traefik subpath**:
  Confirm the Docker image was built with `--build-arg NEXT_PUBLIC_BASE_PATH=/your-subpath` AND that your Traefik router does **not** strip that prefix.
- **Big Screen Showcase shows amber "reconnecting" dot**:
  Verify Traefik (or any upstream proxy/CDN) has response buffering disabled and allows long-lived HTTP connections (`respondingTimeouts.readTimeout: 0` or `> 60s`).
- **PostgreSQL authentication error inside Docker**:
  Check that the Compose credentials match the existing database volume. The PostgreSQL image applies its initialization credentials when it creates the database.
- **Tablet kiosk accidental scrolling while signing**:
  [SignaturePad.tsx](src/components/SignaturePad.tsx) sets `touch-action: none` and pointer capture on the drawing box; for unattended event kiosks, enable fullscreen mode via the top-right fullscreen icon or browser kiosk mode (`--kiosk`).
