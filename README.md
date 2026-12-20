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
- [Mobile Companion App (`mobile/`)](#mobile-companion-app-mobile)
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
  - The signature pad uses dark ink on white. Wall cards, spotlights and posters follow the selected wall style and color overrides.
- **Zero-Login Session Persistence & Capability Security**:
  - No user accounts required. Every session generates an unambiguous 8-character **Session ID**, shareable public Kiosk & Showcase QR codes, and a separate **private Admin URL/QR** secured by a cryptographically random token (stored as a SHA-256 hash and verified with `crypto.timingSafeEqual`).
  - **All branding & settings have ready-to-go defaults** — launch a complete pledge wall in one click or customize every detail.
- **Comprehensive Export Suite**:
  - Download **CSV**, **Excel (`.xlsx`)**, **Excel with embedded PNG signatures**, a **complete ZIP archive** (spreadsheets + metadata JSON + individual `SVG` and `PNG` signatures), or **Light/Dark Wall Posters** in **Vector SVG**, **4K PNG**, and **multi-page PDF**.
- **Mobile Companion App (`mobile/`)**:
  - Native iOS and Android Expo React Native companion delivering full **Organizer Launcher** and **Admin Console** parity—launch sessions, moderate incoming pledges over real-time foreground Admin SSE, edit live wall settings, rotate keys, export deliverables & **Access Card PNGs** via native Share/Save sheets, and restore JSON backups.
  - Connects to `https://app.jczr.dev/wallwishes` by default or any self-hosted **WallWishes v0.5.0+** server, with Dashboard Password Bearer auth, passwordless Admin QR / `wallwishes://` deep-link pairing, OS Keychain/Keystore storage, and read-only offline caching.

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
  S["Big Screen Wall<br/>/s/[id]/showcase"] <-->|"EventSource SSE<br/>live updates"| BUS["SSE Event Bus<br/>PG LISTEN/NOTIFY"]
  A["Admin Console<br/>/s/[id]/admin?token=..."] -->|"x-admin-token / stream cookie<br/>moderate & configure"| API
  M["Mobile Companion (mobile/)<br/>iOS & Android · Expo"] <-->|"Bearer + x-admin-token<br/>REST & Admin SSE"| API
  API --> DB[("PostgreSQL<br/>node-postgres")]
  API --> BUS
  API --> EXP["Export Engine<br/>CSV · XLSX · ZIP · SVG · 4K PNG · PDF · Access Card"]
```

| Layer | Library / Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | Next.js 16 (App Router, `standalone`) + React 19 + TypeScript | SSR pages, API routes, SSE streaming, subpath `basePath` |
| **Mobile App** | Expo / React Native + TypeScript (`mobile/`) | Native Organizer Launcher & Admin Console, QR pairing, SecureStore credentials, offline cache, native Share/Save exports |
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

The included [Dockerfile](Dockerfile) and [Compose example](docker-compose.example.yml) copy `.next/standalone`, `.next/static`, `public`, and `assets/fonts` (Roboto and Noto fonts for server-side PNG/PDF generation) into a slim `node:22-slim` image.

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
| `WALLWISHES_MOBILE_SESSION_SECONDS` | Runtime | `604800` (7 days) | Lifetime in seconds for mobile Bearer tokens issued by `POST /api/dashboard/auth` (`client: "mobile"`). |
| `POSTGRES_DB` | Compose | `wallwishes` | Database initialized when the volume is first created. |
| `PORT` | Runtime | `3000` | HTTP port listened on by Next.js server. |
| `HOSTNAME` | Runtime | `0.0.0.0` (in Docker) | Bind interface (`0.0.0.0` required for container networking). |
| `WALLWISHES_HOST` | Compose | `events.example.com` | Hostname used in Traefik router rule. |
| `TRAEFIK_CERTRESOLVER` | Compose | `letsencrypt` | Traefik TLS certresolver name. |

Set the passwords in `.env` and enter your password on the dashboard sign-in screen over HTTPS. Use the organizer password for the launcher or the super-admin password for the launcher and **Sessions** tab. If both are blank, the launcher and session creation are disabled. The kiosk and showcase stay public, and each session’s Admin Console uses its own token.

After changing either password in a Compose deployment, apply it with `docker compose up -d --force-recreate wallwishes`. Use **Sign out** on the dashboard to switch between organizer and super-admin access.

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
- **Guided Setup Wizard + Live Preview**: Start with **Mode** (illustration or written review), then step through **Event** (starting template, title, prompt, logo), **Look & Style** (style gallery, accent color, light/dark, grid/collage), **Guests & Safety**, and **Review** while watching the live **Wall / Kiosk Preview** update at every step — or click **Quick Launch** to create immediately with ready-to-go defaults (`Community Pledge Wall`, Royal Indigo `#4A3B8C`, Light Mode, `Organization / Role` enabled).
- In **Look & Style**, set board, card, text and accent colors or reset each to Auto. A custom card color temporarily disables floating entries in Classic.
- In **Guests & Safety**, open **Kiosk branding** to customize the form, colors, heading, welcome text, submit button, logo and background image. The mobile app checks server support before saving custom branding. Use a v0.6.4 or newer server for these settings.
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

Enter `WALLWISHES_SUPER_ADMIN_PASSWORD` on the dashboard sign-in screen to open the **Sessions** tab. Sign out first if you are signed in as an organizer.

The **Sessions** tab lists active and archived sessions with pledge counts. It can archive or unarchive any session. **Export backup** downloads a JSON file with the session settings and all pledges, including hidden ones and their contact details. Keep these files private. **Load backup** creates a new active session with fresh links and an admin token.

### 4. Live Moderation & Wall Settings

Open `/s/[sessionId]/admin?token=<adminToken>` (or scan the Private Admin QR).

- **Pledges & Moderation Tab**:
  - View live KPI counts (Total, Live on Wall, Hidden, Wall Grid dimensions).
  - Search by name, organization, email, or note, and filter by **All / Live / Hidden**.
  - Flip the **Live on Wall** switch to hide/unhide a drawing on the big screen immediately (even mid-spotlight).
  - Click **✨** to replay any pledge's **Spotlight** on the big screen, **⬇** to download that pledge's black-on-white SVG, or **🗑** to delete.
- **Wall Settings Tab**:
  - To permanently delete an event and all its submissions, choose **Delete Session** and type the displayed Session ID. On the web dashboard, confirming removal from **Recent Sessions** clears the local shortcut and its saved key only. The event stays on the server.
  - Use **Archive Session** to close the kiosk to new pledges, or **Unarchive Session** to reopen it. The showcase stays available.
  - **Showcase Wall Style** defaults to **Classic**. Choose **Corkboard** (pinned notes), **Pegboard** (kraft tags on brass hooks), **Guestbook** (cream stationery with wax seals), **Plaques** (wooden wishing plaques on silk cords), **Gala** (midnight velvet with gold foil ink), or **Blueprint** (cyanotype drafting grid with white ink). Each themed style includes matching showcase animations and SVG, PNG, and PDF poster exports, and works with both Grid and Collage layouts independently of light/dark mode. Switching back to Classic restores your floating ink preference.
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

## Mobile Companion App (`mobile/`)

The `mobile/` Expo React Native app brings full **Organizer Launcher** and **Admin Console** parity to iOS and Android so event operators can launch, moderate, configure, and export Pledge Walls away from a desk.

### Features & Parity
- **Organizer Launcher & Sessions**: Create new walls, customize branding/logos/showcase backgrounds (images are automatically compressed to `< 1.8 MB` before upload), and resume or manage existing sessions.
- **Live Admin Moderation**: Real-time **Admin SSE** stream while the app is foregrounded, automatic resync when returning from background, Pre-Moderation queue approval/rejection, wall visibility toggles, spotlight replay, live **Wall Settings** updates, and a read-only offline cache with a **Reconnecting** banner during network drops.
- **Native Exports & Backup Restore**: Export CSV, Excel, Excel with embedded PNGs, ZIP archives, Wall Posters, individual signatures, JSON backups, and **Session Access Card PNGs** through native OS Share/Save sheets. Super-admins can also archive/unarchive walls, rotate Organizer Keys, and import JSON backups (up to `25 MB`) using the system Document Picker.

### Hosted & Self-Hosted Server Setup
- **Default Hosted Server**: Connects to `https://app.jczr.dev/wallwishes` out of the box.
- **Custom Self-Hosted URL**: Tap the custom server URL option below the sign-in screen to connect to your own **WallWishes v0.5.0+** server. Supports both root domains (e.g. `https://pledge.yourdomain.com`) and subpath deployments (e.g. `https://events.yourdomain.com/wallwishes`), validated via `GET /api/health` capability discovery.
  > [!NOTE]
  > Use `https://` with an OS-trusted TLS certificate for remote or public events. Reserve `http://` for private or LAN testing only.
- **Two Sign-In Paths & Credential Hygiene**:
  1. **Dashboard Password**: Sign in for a Bearer token (`WALLWISHES_MOBILE_SESSION_SECONDS`, default `604800`s / 7 days). `super-admin` lists all server walls and unlocks archive, Organizer Key rotation, and backup export/import; `organizer` manages locally created or saved walls.
  2. **Passwordless Admin Pairing**: Scan a Session's Private Admin QR code using the in-app scanner, open a `wallwishes://` deep link, or enter a **Session ID** and **Organizer Key** manually.
  - Tokens and Organizer Keys are isolated per server instance in OS Keychain/Keystore via SecureStore. **Sign out** clears credentials and local cache for that instance; **Forget** removes a single wall's stored entry.

### Local Development, Testing & EAS Builds

```bash
cd mobile
npm install
npm start          # Start Expo dev server
npm test           # Run mobile test suite
npm run typecheck  # Run TypeScript check
```

Expo EAS Build defines two primary build profiles:
- **`preview`**: Builds an installable **Android APK** and an **internal iOS / TestFlight** build for staging and event teams.
- **`production`**: Builds release binaries for Google Play and App Store distribution.

Prebuilt Android APKs are also attached automatically to `v*` GitHub Releases as `wallwishes-<tag>-android.apk` (the release workflow retains the 3 most recent release APKs to stay within free storage limits).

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
├── assets/fonts/              # Bundled Roboto and Noto fonts for resvg PNG/PDF rendering
├── docs/media/                # README screenshots and animated GIFs
├── mobile/                    # Expo React Native Mobile Companion App (iOS & Android)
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
- **Black-on-White Vector Signatures**: [SignaturePad.tsx](src/components/SignaturePad.tsx) maps pointer/stylus coalesced events to an `800×320` coordinate space via `perfect-freehand`. On submit, [signature.ts](src/lib/signature.ts) validates every SVG path command against a strict numeric/command allowlist (`SAFE_SVG_PATH_REGEX`), computes a tightly fitted `viewBox`, and preserves the original strokes for individual downloads and themed wall rendering.
- **Offline-Safe Raster Exports**: `@resvg/resvg-js` uses bundled Roboto fonts and loads [Noto Sans CJK SC](https://github.com/notofonts/noto-cjk/tree/main/Sans/OTF/SimplifiedChinese), [Noto Sans Arabic](https://github.com/google/fonts/tree/main/ofl/notosansarabic), and [Noto Emoji](https://github.com/google/fonts/tree/main/ofl/notoemoji) when the text needs them. Keep the fonts and their license files in `assets/fonts/` for offline PNG, PDF, and Excel rendering. System fonts are disabled when bundled fonts are available.
- **Capability Token Auth**: Session creation returns a random 32-char hex `adminToken` once and stores only `sha256(adminToken)` in PostgreSQL. Admin endpoints accept `x-admin-token` headers (or `?token=` for direct browser downloads) and verify via `crypto.timingSafeEqual`.
- **Mobile Companion Auth & Admin SSE**: `POST /api/dashboard/auth` with `client: "mobile"` issues a Bearer token (lifetime set by `WALLWISHES_MOBILE_SESSION_SECONDS`) accepted via `Authorization: Bearer <token>` on dashboard routes, and `GET /api/sessions/[id]/events?scope=admin` accepts header authentication (`x-admin-token` or super-admin `Authorization: Bearer`) alongside web stream cookies.

### REST & SSE API Reference

All **Dashboard** and **Super-Admin** endpoints accept either the web HttpOnly session cookie or `Authorization: Bearer <token>` (issued for mobile clients). **Admin** endpoints accept the `x-admin-token` header (or `?token=` on direct download routes) as well as `super-admin` dashboard credentials.

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | PostgreSQL connectivity check and mobile capability discovery (`{ ok, database, ... }`) |
| `GET /api/dashboard/auth` | Public / Dashboard | Check dashboard auth status and active role (cookie or `Authorization: Bearer <token>`) |
| `POST /api/dashboard/auth` | Public | Sign in with dashboard password; sets cookie for web or returns a Bearer token when `{ client: "mobile" }` is passed |
| `DELETE /api/dashboard/auth` | Public | Sign out and clear the web dashboard cookie |
| `GET /api/dashboard/sessions` | Super-Admin | List all active and archived sessions with pledge counts (cookie or Bearer) |
| `PATCH /api/dashboard/sessions` | Super-Admin | Archive or unarchive a session (`{ sessionId, archived }`) |
| `POST /api/dashboard/sessions` | Super-Admin | Import a JSON session backup (up to 25 MB) into a new active session |
| `GET /api/dashboard/sessions/[id]/backup` | Super-Admin | Export full session settings and pledges as a private JSON backup |
| `POST /api/dashboard/sessions/[id]/rotate-token` | Super-Admin | Rotate a session's Organizer Key and return fresh admin credentials |
| `POST /api/sessions` | Dashboard | Create a session (all body fields optional with defaults); returns `{ session, adminToken }` |
| `GET /api/sessions/[id]` | Public / Admin | Fetch public session config & `{ total, visible, hidden }` pledge counts (or full admin config with `?scope=admin` + Admin auth) |
| `PATCH /api/sessions/[id]` | Admin | Update branding, theme, grid, timing, or fields; emits `session:updated` SSE |
| `DELETE /api/sessions/[id]` | Admin | Permanently delete the session and its submissions. Requires `x-wallwishes-confirm-session` matching the session ID |
| `POST /api/sessions/[id]/verify-admin` | Admin | Validate Organizer Key via header or JSON body (sets web admin stream cookie) |
| `GET /api/sessions/[id]/pledges` | Public / Admin | List visible pledges (pass `?includeHidden=1` with Admin auth for all) |
| `POST /api/sessions/[id]/pledges` | Public | Submit pledge + signature SVG paths; emits `pledge:created` SSE |
| `PATCH /api/sessions/[id]/pledges/[pid]` | Admin | Toggle `is_hidden`, moderation status, or edit name/org; emits `pledge:updated` SSE |
| `DELETE /api/sessions/[id]/pledges/[pid]` | Admin | Delete pledge; emits `pledge:deleted` SSE |
| `POST /api/sessions/[id]/pledges/[pid]/spotlight` | Admin | Trigger Spotlight Hero replay on Showcase; emits `pledge:spotlight` SSE |
| `GET /api/sessions/[id]/pledges/[pid]/signature` | Public* | Download single black-on-white signature (`?format=svg\|png`); requires Admin auth if hidden |
| `GET /api/sessions/[id]/events` | Public / Admin | Live Server-Sent Events stream (`connected`, `pledge:*`, `session:updated`); pass `?scope=admin` authenticated via stream cookie, `x-admin-token` header, or `super-admin` Bearer/cookie |
| `GET /api/sessions/[id]/export` | Admin | Export `format=csv\|xlsx\|xlsx-images\|zip\|poster-svg\|poster-png\|poster-pdf\|access-card` (`&theme=light\|dark`) |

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
