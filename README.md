# BrandScope

BrandScope arată ce a primit un brand pentru banii dați pe o sponsorizare de festival. Leagă trei lucruri care de obicei stau separat: **clipurile influencerilor**, **oamenii de la stand** și **banii**.

- Un AI urmărește fiecare clip și verifică dacă brandul apare cum scrie în contract.
- Un senzor ESP32 numără traficul la stand, minut cu minut.
- Brandul primește un raport cu notă, dovezi și cifre: cât a costat, cât a adus și dacă merită să mai lucreze cu acel influencer.

Interfață în română și engleză · rulează local fără nicio cheie externă (mod demo) · **[Prezentarea](https://canva.link/brandscope)**

## Problema

Brandurile plătesc pe un stand și pe câțiva influenceri, iar la reînnoire cineva întreabă: **„Ce am primit, de fapt, pe banii ăștia?”**

- Brandul primește, după săptămâni, câteva capturi de ecran și „a mers bine”.
- Clipurile, traficul de la stand și vânzările stau în locuri diferite.
- Agențiile lipesc manual rapoarte cu cifre pe care nu le poate verifica nimeni.
- Un influencer bun nu are cum să dovedească asta.

## Soluția

1. **Contract clar de la început.** Brandul creează campania: produs, onorariu, ținta de vizualizări, termen și cerințe („arată codul BEACH20”, „spune numele brandului”). Influencerul o acceptă sau o refuză.
2. **Clipul e verificat înainte de postare.** Gemini răspunde pentru fiecare cerință cu secunda exactă și un cadru ca dovadă (Claude preia analiza dacă Gemini lipsește sau pică). Brandul aprobă, cere modificări sau **editează clipul cu AI**: scrie ce vrea schimbat, Claude (Opus 5.5) face planul de editare, FFmpeg îl aplică, iar la aprobare influencerul primește versiunea editată, gata de postat.
3. **Postarea e urmărită.** Vizualizări, engagement, click-uri pe linkul scurt al influencerului, folosiri ale codului de reducere și traficul de la stand înainte și după clip.
4. **Raportul vine singur** la 24 de ore și la 7 zile, sau la cerere: notă 0–10, comparație cu costul aceleiași vizibilități în reclame, dovezile AI, graficul, concluzia și PDF-ul.
5. **Decizia următoare e ușoară.** Raportul colaborării spune dacă merită o nouă campanie cu același influencer și recomandă pe cine altcineva să încerci.

```
                  BRAND                                              INFLUENCER
   creează campania (contract) ─── invitație pe email ───►  acceptă / refuză
                                                                    │
                                                          urcă clipul (MP4/MOV)
                                                                    │
                                              AI: verifică fiecare cerință, cu secunda și cadrul
                                                                    │
   aprobă / cere modificări ◄──────────── trimite la brand ─────────┘
            │
            └──────────────────────────────────────────►  postează și pune linkul
                                                                    │
   ESP32 la stand  ─┐                                               ▼
   vânzări (PDF)   ─┼──►  rapoarte la 24 h · 7 zile · la cerere  ──►  PDF
   link + cod      ─┘                    │
                                         ▼
                 raportul colaborării ──► verdict ──► recomandări de influenceri
                                         │
                                         ▼
                          nota influencerului se actualizează singură
```

## Ce primește fiecare

| Cont | În aplicație |
|---|---|
| **Brand** | Dashboard (buget, campanii active, scor mediu, influenceri) · campanii scrise ca un contract, cu publicare și anulare · review de clipuri asistat de AI · raport pe fiecare postare, cu PDF · raportul colaborării, cu verdict și recomandări · la festival: standul, locul în clasament, costul pe vizitator, ROI și ce a adus fiecare ambasador |
| **Influencer** | Invitații cu contractul la vedere · verificare AI înainte de trimitere · dashboard cu câștiguri, nota, cel mai bun clip, termene și campanii · linkul scurt personal · rapoartele clipurilor sale · la festival: câștigul, traficul adus și locul între ambasadori |
| **Festival** | Dashboard cu branduri, influenceri, profit, graficul traficului de la standuri și efectul postărilor · campaniile din festival, filtrate pe brand |
| **Admin BrandScope** | Creează festivaluri și retrimite linkul de activare |

Conturile de festival le creează doar echipa BrandScope. Influencerii și brandurile își fac singuri cont.

### Live-ul festivalului

Organizatorul, brandurile, ambasadorii și adminii BrandScope văd același ecran, care se reîmprospătează singur la 15 secunde:

- **harta de căldură** a standurilor (cercuri mai mari și mai aprinse unde e aglomerat), cu standul tău marcat;
- oamenii de la standuri acum, în ultima oră și în 24 de ore, ora de vârf și câți senzori sunt online;
- **clasamentul standurilor**;
- graficul traficului din ultimele 6 ore, cu o linie la fiecare postare a unui ambasador;
- efectul fiecărei postări, de exemplu „180 → 420 oameni pe oră”, la stand și pe tot festivalul.

Backend-ul trimite aceleași date și prin Socket.IO, pentru clienți care vor actualizări instantanee.

## Nota BrandScope

Fiecare clip primește o notă de la 0 la 10, calculată în cod (nu de AI):

| Componentă | Pondere | Ce măsoară |
|---|---|---|
| Brief respectat | 25% | câte cerințe din contract apar în clip |
| Vizualizări față de țintă | 25% | vizualizări ÷ ținta din contract |
| Engagement | 20% | (aprecieri + comentarii + distribuiri + salvări) ÷ vizualizări, față de 8% |
| Cost față de reclame | 20% | vizualizări ÷ afișările cumpărate cu aceiași bani la CPM-ul brandului |
| Sentiment | 10% | procentul de comentarii pozitive |

O componentă lipsă **nu se inventează**: ponderea ei se împarte între celelalte, iar raportul spune ce lipsește. Nota influencerului e media notelor clipurilor lui, fiecare clip contând o singură dată, cu raportul cel mai complet.

## Onestitate, din construcție

- **Fiecare cifră are o sursă:** `REAL`, `MANUAL`, `MOCK`, `ESP32` sau `SIMULATOR`. Ce nu e real apare etichetat.
- **Ce lipsește apare ca „indisponibil”**, niciodată ca zero.
- **Textul AI e verificat:** concluziile care folosesc un număr inexistent în date sunt respinse.
- **Traficul e o estimare**, iar un clip e un posibil factor, nu o cauză dovedită.
- **Confidențialitate:** senzorul trimite doar numere pe minut. Adresele telefoanelor rămân pe placă, iar serverul refuză orice câmp în plus.

## Senzorul ESP32

Placa stă lângă stand, ascultă Bluetooth pasiv, numără telefoanele unice din fiecare minut și trimite numărul la server:

```
telefoanele din jur ──BLE──► ESP32 la stand ──WiFi, o dată pe minut──►
   POST /api/sensors/<standId>/counts
   X-Sensor-Key: <cheia standului>
   {"counts":[{"minute":"2026-12-13T19:05:00Z","count":12}]}
```

- Codul plăcii: [`esp32/brandscope_sensor/brandscope_sensor.ino`](esp32/brandscope_sensor/brandscope_sensor.ino). Completezi WiFi-ul, ID-ul standului și cheia.
- Fără internet, ține până la 120 de minute în coadă și le trimite la reconectare. Minutele duplicate sunt ignorate.
- Precizia se reglează per stand (`calibration`), după o numărătoare manuală.
- Fără placă, `npm run simulate` trimite trafic prin același API.

## Arhitectura

```
 ┌──────────────┐   HTTPS + cookie   ┌───────────────────────────────┐      ┌──────────────┐
 │  Frontend    │ ─────────────────► │  API  (Express 5, TypeScript) │ ───► │  MongoDB     │
 │  React 19    │                    │  validare Zod, rate limiting  │      └──────────────┘
 └──────────────┘                    │                               │      ┌──────────────┐
                                     │  BullMQ ──► analiză video     │ ───► │  Redis       │
 ┌──────────────┐  POST /sensors     │         ──► rapoarte, PDF     │      └──────────────┘
 │  ESP32       │ ─────────────────► │ Socket.IO · Gemini · Claude · FFmpeg │
 └──────────────┘                    │  Playwright · email           │
                                     └───────────────────────────────┘
```

| Strat | Tehnologie |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, Axios, Recharts, GSAP + ScrollTrigger, Lenis |
| Backend | Node.js 22, Express 5, TypeScript, Zod, Pino, Helmet, Socket.IO |
| Date și cozi | MongoDB (Mongoose), BullMQ + Redis |
| AI | Google Gemini (analiză video, ciorne de feedback, concluzii, recomandări) și Claude Opus 5.5 (editare video la cererea brandului; rezervă pentru analiză și texte), cu variante locale de rezervă |
| Video și PDF | FFmpeg / ffprobe, Playwright (Chromium) |
| Email | SMTP local sau Gmail API pe HTTPS |
| Teste | Vitest + Supertest pe MongoDB real, peste 140 de teste, inclusiv o repetiție completă a demo-ului |
| Hardware | ESP32 (BLE), plus simulator |

```
brandscope/
├── frontend/src/
│   ├── app/              rutele și pagina de după autentificare
│   ├── features/         landing, auth, influencer, sponsor, festival, live, admin, campaigns, dashboard
│   ├── shared/           componente, layout, i18n, utilitare
│   └── styles/           culori, fonturi, stiluri globale
├── backend/
│   ├── src/modules/      un folder pe domeniu: auth, campaigns, submissions, reports, live, ...
│   ├── src/integrations/ Gemini, Claude, FFmpeg, PDF, email, TikTok, YouTube, stocare
│   ├── src/jobs/         cozile și procesatoarele
│   ├── src/realtime/     Socket.IO
│   ├── scripts/          seed, simulator, conturi de admin și de festival
│   └── tests/            teste unitare și de integrare
├── esp32/                codul senzorului
└── docs/                 API, modelul de date, demo, deploy
```

### Interfața

- **Aceeași structură pentru toate conturile:** bara din stânga (profil, secțiuni, data, limba, ieșirea), schelete de încărcare cu dimensiunile paginii reale și liste care derulează în chenarul lor.
- **Design:** negru cu granulație fină, text alb-cald și un singur accent lime (`#74ff41`). Fonturi: Chela One, Syne, Montserrat, Libre Baskerville (contractul).
- **Animații:** intro, scene la scroll (GSAP) și scroll lin (Lenis). Respectă `prefers-reduced-motion`.
- **Limbi:** comutator RO / EN. Textele din baza de date sau scrise de AI rămân în limba lor.
- **Responsive:** meniu hamburger și dashboard fără bară laterală pe ecrane mici.

## Rulează local

Ai nevoie de Node.js 22+, Docker și FFmpeg. Chromium e necesar doar pentru PDF-uri.

```bash
# 1. MongoDB + Redis
docker compose --profile jobs up -d

# 2. Backend → http://localhost:4000/api
cd backend
cp .env.example .env        # completează JWT_SECRET și TOKEN_ENCRYPTION_KEY (comanda e în fișier)
npm install
npm run seed                # conturi și date demo
npm run dev

# 3. Frontend (alt terminal) → http://localhost:5173
cd frontend
npm install
npm run dev
```

Fără chei externe, `DATA_MODE=mock` folosește cifre simulate, AI-ul cade pe texte locale, iar linkurile din emailuri apar în consola serverului.

| Unde | Comandă | Ce face |
|---|---|---|
| `backend` | `npm test` | toate testele (cu MongoDB pornit) |
| `backend` | `npm run typecheck` · `npm run build` | verificarea tipurilor · build |
| `backend` | `npm run simulate` | simulează senzorii tuturor standurilor |
| `backend` | `npm run simulate -- --boost cartofiseria` | triplează traficul unui stand, ca după o postare |
| `backend` | `npm run create-admin -- --email tu@email.ro` | creează primul admin BrandScope |
| `backend` | `npm run create-festival -- --email x@y.ro --name "Festival"` | creează un festival |
| `backend` | `npm run emails:preview` | randează toate emailurile în `storage/tmp/email-previews/`, fără să le trimită |
| `frontend` | `npm run build` · `npm run lint` | build · lint |

### Variabile de mediu

Toate sunt în `backend/.env.example`. Frontend-ul nu are variabile.

| Variabilă | Rol |
|---|---|
| `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY` | **obligatorii**: sesiunile și criptarea tokenurilor |
| `DATA_MODE` | `mock` (implicit) sau `live` |
| `MONGO_URI`, `REDIS_URL` | baza de date și cozile |
| `CLIENT_URL` | adresa frontend-ului (CORS și linkurile din emailuri) |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TEXT_MODEL` | pornesc analiza video și textele AI |
| `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `CLAUDE_EFFORT` | pornesc editarea video cu AI (implicit `claude-opus-5-5`, efort `medium`); rezervă pentru analiză și texte |
| `SMTP_*` sau `GMAIL_*` | trimiterea emailurilor |
| `PLAYWRIGHT_CHROMIUM_PATH` | Chromium pentru PDF-uri, dacă nu e găsit automat |
| `TIKTOK_*`, `YOUTUBE_API_KEY` | datele reale de pe platforme |
| `PASSWORD_BREACH_CHECK` | verifică parolele noi în Have I Been Pwned |

## Deploy

- **Frontend:** Vercel. `vercel.json` trimite `/api` și `/r` la backend-ul de pe Railway.
- **Backend:** Docker, pornit permanent (joburi în fundal, PDF-uri, Socket.IO), cu MongoDB Atlas și Redis.
- **Alternativă:** Render, cu `render.yaml`. Pașii sunt în [`docs/deploy-render.md`](docs/deploy-render.md).

## Securitate

- Sesiuni JWT în cookie `httpOnly`, cu revocare.
- Parole cu bcrypt și reguli de complexitate, confirmare de email, resetare cu token de o singură folosire.
- Validare Zod la fiecare cerere, `helmet`, CORS restrâns, limite de cereri.
- Fiecare rută verifică tipul contului și apartenența.
- Clipurile și PDF-urile sunt private, servite doar după verificarea accesului.
- Fiecare stand are propria cheie de senzor.

## Demo

După `npm run seed`:

| Rol | Email | Parolă |
|---|---|---|
| Festival („Beach, Please!”) | `festival@demo.brandscope.ro` | `BEACH-DEMO-2026` |
| Brand (Cartofiseria) | `cartofiseria@demo.brandscope.ro` | `demo1234` |
| Influencer (Iulia SCS) | `iulia@demo.brandscope.ro` | `demo1234` |

1. **Brandul** deschide campania „Weekendul final la Cartofiseria” și contractul cu Iulia.
2. **Iulia** urcă clipul, iar AI-ul arată cerințele găsite, cu secunda și cadrul.
3. **Brandul** aprobă. **Iulia** pune linkul: „Am postat”.
4. **Brandul** generează raportul: notă, grafic, comparația cu reclamele, click-uri, vânzări cu cod, concluzie.
5. **Raportul colaborării** dă verdictul și recomandă alți influenceri.
6. **Live:** cu `npm run simulate -- --boost cartofiseria` pornit, standul crește pe hartă și în clasament, iar postarea Iuliei apare pe grafic.

Scenariul complet: [`docs/demo.md`](docs/demo.md).

## API, pe scurt

Răspunsurile au forma `{ "data": ... }` sau `{ "error": { "code", "message", "details" } }`. Lista completă: [`docs/api.md`](docs/api.md).

| Zonă | Prefix | Exemple |
|---|---|---|
| Autentificare | `/api/auth` | `signup`, `verify-email`, `login`, `forgot-password`, `reset-password`, `activate` |
| Brand | `/api/sponsor` | campanii, invitații, review, rapoarte, PDF, colaborări, recomandări, căutare |
| Influencer | `/api/influencer` | invitații, urcare clip, „Am postat”, rapoarte |
| Festival | `/api/festival` | dashboard, standuri și chei de senzor, colegi, sponsori, influenceri |
| Live | `/api/live` | harta, traficul, efectul postărilor |
| Admin | `/api/admin` | creare și listare de festivaluri |
| Senzori | `/api/sensors` | `POST /:standId/counts` cu `X-Sensor-Key` |
| Timp real | Socket.IO | `live:join` → `traffic:update`, `heatmap:update`, `post:new` |

## Ce e real și ce e simulat

| Funcționează real | Simulat, până la acces sau hardware |
|---|---|
| Conturi, emailuri, sesiuni | Cifrele postărilor de pe TikTok / Instagram: fiecare postare primește un scenariu de performanță care evoluează în timp. Contul de developer TikTok e în curs de aprobare. |
| Campanii, contracte, invitații, termene | Traficul la standuri, cât nu sunt plăci într-un festival real |
| Analiza video cu Gemini și editarea cu Claude (cu chei) | Vânzările din fișierele demo |
| Rapoarte, note, PDF-uri, recomandări | |
| Ecranul live, harta și codul senzorului | |

## Unde mergem

- Date reale de pe platforme: TikTok Display API și Instagram Graph.
- Senzori în teren: calibrare ghidată și alertă când un stand iese offline.
- Vânzări direct din casa de marcat, în loc de PDF.
- Nota BrandScope ca CV public al influencerului.

**Modelul de business propus:** festivalul plătește o licență pe ediție (senzori și rapoarte pentru toți sponsorii), iar brandurile care lucrează cu influenceri și în afara festivalurilor plătesc pe campanie.

---

[Prezentarea](https://canva.link/brandscope) · [API](docs/api.md) · [Modelul de date](docs/data-model.md) · [Demo](docs/demo.md) · [Deploy](docs/deploy-render.md)
