# BrandScope

**Proof that the sponsorship worked.**

BrandScope is an AI platform for festivals and the agencies that sell sponsorships. It finds every appearance of a brand in influencer clips, ties it to real data from the festival booth (foot traffic, sales, tracked links) and delivers a report with evidence to each brand within 24 hours.

> Available in Romanian and English (RO / EN toggle on every page).

---

## The problem

Festivals sell sponsorships and brands pay for them, but nobody can answer the one question that matters when it is time to renew: **"What did we actually get for our money?"**

- Brands get screenshots and vague numbers, weeks later.
- Influencer clips, booth traffic and sales live in different places and are never connected.
- Agencies spend days assembling reports by hand, and the numbers cannot be checked.

## What BrandScope does

1. **Detects the brand in every clip.** An AI model (Gemini) watches the influencer's video, checks it against the campaign brief (logo, product, spoken mention, discount code on screen) and returns a checklist with the exact second and a frame as proof.
2. **Links clips to real data.** Booth traffic (WiFi/BLE counts from an ESP32 sensor), sales uploaded as PDFs, tracked short links and discount codes are put next to each post. The report shows what changed *after* each clip went live.
3. **Delivers the report in 24 hours.** Each brand gets an interactive report with a 0–10 score, a comparison with what the same reach would have cost as ads (CPM), the evidence frames, and a downloadable PDF. Reports are generated automatically at 24 hours and 7 days after posting, or on demand.

### Honesty by design

- A number that is not available is shown as **unavailable**, never invented. The score redistributes the weight of missing components instead of guessing.
- Every figure carries a source (`REAL`, `MOCK`, `MANUAL`, `ESP32`, `SIMULATOR`), and reports mixing demo data are labelled "sample data".
- Foot traffic is presented as an **estimate** from WiFi/BLE signals, not an exact head count, and a clip is a possible contributor, not a proven cause. Sensor payloads carry no device identifiers (a stray `mac` field is rejected).
- AI text is checked against the numbers computed by code. Recommendations are scored by code; the AI only phrases the explanation.

## Three account types

| Account | What they do |
|---|---|
| **Influencer** | Sees assigned campaigns and requirements, uploads a clip, gets an instant AI checklist, sends it for review, marks it as posted, follows earnings and scores. |
| **Brand** | Creates campaigns, invites influencers, reviews clips with the AI checklist as evidence, approves or requests changes, reads reports and downloads PDFs, searches influencers and gets recommendations. |
| **Festival** | Created by the BrandScope team. Sees the live booth heatmap, traffic per stand, brands, influencers (traffic before/after each post), profit, and booth reports. |

## The flow

```
Influencer uploads clip ──► AI checks it against the brief ──► sends for review
        ▲                                                              │
        │ requests changes                                             ▼
        └──────────────────────────── Brand reviews ── approves ──► posted
                                                                       │
  ESP32 booth sensors ─┐                                               ▼
  Sales PDFs ──────────┼──────────────►  Report (24 h / 7 d / on demand) ──► PDF
  Tracked links/codes ─┘
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, GSAP + ScrollTrigger, Lenis smooth scroll, Recharts, Axios |
| Backend | Node.js 22, Express 5, TypeScript, Zod validation, Pino logging, Helmet, rate limiting |
| Database | MongoDB (Mongoose) |
| Background jobs | BullMQ + Redis (video analysis, report generation) |
| AI | Google Gemini (`@google/genai`) for video analysis, message drafts and report narration, with deterministic local fallbacks |
| Video | FFmpeg / ffprobe (validation, resizing, frame extraction) |
| Reports | Playwright (headless Chromium) renders the report page to PDF |
| Real time | Socket.IO (live booth traffic and heatmap) |
| Hardware | ESP32 sensors posting per-minute counts over HTTP (plus a simulator) |
| Auth | JWT in an httpOnly cookie, bcrypt, email verification, password reset, session revocation |
| Tests | Vitest + Supertest against a real MongoDB |
| Deploy | Vercel services config (`vercel.json`), Docker Compose for local MongoDB/Redis |

## Repository layout

```
brandscope/
├── frontend/            React app (landing page, auth, dashboards, campaign workspace)
│   └── src/
│       ├── app/             App routes and the signed-in page switch
│       ├── features/        One folder per section
│       │   ├── landing/     intro, hero, what-we-do, how-it-works, contact
│       │   ├── auth/        Sign up, login, password reset, session
│       │   ├── dashboard/   Widgets shared by the dashboards (table, calendar, chart)
│       │   ├── influencer/  Influencer pages and API
│       │   ├── sponsor/     Brand pages and API
│       │   └── campaigns/   Campaign workspace, reports, collaboration, contract
│       ├── shared/          components, layout, lib, i18n (RO/EN)
│       └── styles/          Global CSS (Tailwind)
├── backend/             Express API
│   ├── src/
│   │   ├── modules/     One folder per domain: auth, campaigns, submissions, reports,
│   │   │                search, sensors, live, festival, sales-data, messages, ai, ...
│   │   ├── integrations/ Gemini, FFmpeg, PDF, TikTok, YouTube, Instagram, email, storage
│   │   ├── jobs/        BullMQ queues, workers and processors
│   │   ├── realtime/    Socket.IO
│   │   ├── core/        Config, middleware, shared utilities (metrics, dates)
│   │   ├── db/          Connection and demo seed data
│   │   └── templates/   Email and report templates
│   ├── scripts/         seed, traffic simulator, festival account creation, demo videos
│   ├── storage/         Private files (videos, PDFs), git-ignored
│   └── tests/           Unit and integration tests
├── docs/                API reference, data model, demo script, development log
├── docker-compose.yml   MongoDB (and Redis with `--profile jobs`)
└── vercel.json          Frontend + backend deployment
```

## Run it locally

Requirements: Node.js 22+, Docker, FFmpeg. Chromium is only needed for PDF reports (`PLAYWRIGHT_CHROMIUM_PATH`).

```bash
# 1. Databases
docker compose --profile jobs up -d        # MongoDB + Redis

# 2. Backend (http://localhost:4000)
cd backend
cp .env.example .env                        # then fill JWT_SECRET and TOKEN_ENCRYPTION_KEY
npm install
npm run seed                                # demo accounts and data
npm run dev

# 3. Frontend (http://localhost:5173)
cd ../frontend
npm install
npm run dev
```

The API works with no external keys: `DATA_MODE=mock` (default) uses sample metrics, and the AI features fall back to local templates. Set `GEMINI_API_KEY` to enable live video analysis. Without SMTP settings, verification and reset links are printed in the server console.

### Demo accounts (after `npm run seed`)

| Role | Email | Password |
|---|---|---|
| Festival | `festival@demo.brandscope.ro` | `BEACH-DEMO-2026` |
| Brand | `cartofiseria@demo.brandscope.ro` | `demo1234` |
| Influencer | `iulia@demo.brandscope.ro` | `demo1234` |

For the live booth map, run the sensor simulator in another terminal: `npm run simulate` (in `backend/`).
The full demo script, in presentation order, is in [`docs/demo.md`](docs/demo.md).

### Useful commands

| Where | Command | What it does |
|---|---|---|
| `backend` | `npm test` | Unit and integration tests (including a full end-to-end demo rehearsal) |
| `backend` | `npm run typecheck` / `npm run build` | Type check / production build |
| `backend` | `npm run simulate -- --boost cartofiseria` | Triples traffic at one booth, as after a post |
| `backend` | `npm run create-festival` | Creates a festival account (festival accounts are never self-service) |
| `frontend` | `npm run build` | Type check and production build |
| `frontend` | `npm run lint` | Oxlint |

## Documentation

- [`docs/api.md`](docs/api.md): every endpoint, request and response, error format
- [`docs/data-model.md`](docs/data-model.md): MongoDB collections, indexes and rules
- [`docs/demo.md`](docs/demo.md): rehearsed demo scenario and troubleshooting
- [`docs/progress.md`](docs/progress.md): development log, decisions and what is verified

## Status

Working end to end in demo mode: accounts and email verification, campaigns, clip upload with AI analysis, review and approval, posting, reports and PDFs, search and recommendations, festival live map and booth reports, RO/EN interface.

Not finished yet: live TikTok metric collection (sandbox access pending), real ESP32 hardware in the field (the API is ready, a simulator stands in), and the brand and festival dashboards beyond the current pages.

---

**LINK PREZENTARE:** https://canva.link/brandscope
