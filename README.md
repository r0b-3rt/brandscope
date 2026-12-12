# BrandScope

### Dovada că sponsorizarea a funcționat.

> La 19:00, standul Cartofiseria avea **145 de oameni pe oră**.
> La 19:02, Iulia (185.000 de urmăritori) postează un TikTok din fața standului.
> La 19:40, standul are **400 de oameni pe oră**, iar brandul vede asta **live**, pe harta festivalului, cu clipul lângă cifră.
>
> Asta e BrandScope.

BrandScope leagă cele trei lucruri pe care industria festivalurilor nu le-a legat niciodată: **clipurile influencerilor**, **oamenii de la stand** și **banii**. Un AI urmărește fiecare clip și verifică dacă brandul apare cum scrie în contract. Un senzor ESP32 de 30 de lei numără traficul la stand, minut cu minut. La final, fiecare brand primește un raport cu notă, dovezi și cifre: cât a costat, cât a adus și dacă merită să mai lucreze cu acel influencer.

**[Prezentarea](https://canva.link/brandscope)** · interfață în română și engleză · rulează complet fără nicio cheie externă (mod demo)

---

## Cuprins

- [Problema](#problema)
- [Soluția](#soluția)
- [Momentul „wow”: live-ul festivalului](#momentul-wow-live-ul-festivalului)
- [Ce primește fiecare](#ce-primește-fiecare)
- [Fluxul complet](#fluxul-complet)
- [Nota BrandScope](#nota-brandscope)
- [Onestitate, din construcție](#onestitate-din-construcție)
- [Senzorul ESP32](#senzorul-esp32)
- [Arhitectura](#arhitectura)
- [Rulează local](#rulează-local)
- [Conturi demo și scenariul de prezentare](#conturi-demo-și-scenariul-de-prezentare)
- [API, pe scurt](#api-pe-scurt)
- [Ce e real și ce e simulat](#ce-e-real-și-ce-e-simulat)
- [Unde mergem](#unde-mergem)

---

## Problema

Festivalurile vând sponsorizări. Brandurile plătesc zeci de mii de lei pe un stand și pe câțiva influenceri. Apoi, la reînnoire, cineva pune întrebarea care contează:

> **„Ce am primit, de fapt, pe banii ăștia?”**

Și nimeni nu are un răspuns serios:

- **Brandul** primește, după săptămâni, câteva capturi de ecran și „a mers bine”.
- **Clipurile, traficul de la stand și vânzările** stau în locuri diferite și nu se întâlnesc niciodată.
- **Agențiile** pierd zile întregi lipind rapoarte în PowerPoint, cu cifre pe care nu le poate verifica nimeni.
- **Influencerii** buni nu au cum să dovedească că sunt buni. Cei slabi nu au de ce să se teamă.

Rezultatul: bani alocați după feeling, influenceri aleși după numărul de urmăritori și sponsorizări care nu se reînnoiesc pentru că nimeni nu poate arăta că au funcționat.

## Soluția

BrandScope transformă o sponsorizare dintr-o promisiune într-un **contract verificabil**.

1. **Contractul e clar de la început.** Brandul creează campania (produs, onorariu, ținta de vizualizări, termen, cerințe de tipul „arată codul BEACH20”, „spune numele brandului”). Influencerul o acceptă sau o refuză, cu aceleași câmpuri pe ambele părți.
2. **AI-ul verifică fiecare clip înainte să fie postat.** Gemini urmărește videoul și răspunde, pentru fiecare cerință, cu **secunda exactă și un cadru ca dovadă**: „✓ codul apare la 0:03”. Brandul aprobă sau cere modificări, cu feedback scris de AI dacă vrea.
3. **Postarea e urmărită.** Vizualizări, engagement, click-uri pe linkul scurt personal al influencerului, folosiri ale codului de reducere și **traficul de la stand înainte și după clip**.
4. **Raportul vine singur.** La 24 de ore și la 7 zile după postare (sau oricând, la un click): notă 0–10, comparație cu cât ar fi costat aceeași vizibilitate în reclame plătite, dovezile AI, graficul, concluzia și PDF-ul.
5. **Decizia următoare e ușoară.** Raportul colaborării adună toate clipurile unui influencer și spune direct: *„Merită o nouă colaborare”* sau *„Mai bine alt influencer”*, apoi **recomandă pe cine să încerci data viitoare**.

## Momentul „wow”: live-ul festivalului

În timpul festivalului, toți cei implicați (organizatorul, brandurile cu stand și ambasadorii) văd **același ecran live**:

- **harta de căldură** a festivalului: unde sunt oamenii acum, stand cu stand;
- traficul din ultimele 15 minute și din ultima oră, totalul pe 24 de ore, **ora de vârf**;
- **clasamentul standurilor**;
- **postările ambasadorilor, în momentul în care apar**, fiecare cu efectul ei: *„înainte: 180 de oameni/oră la stand, după: 420/oră (+133%)”*, la stand și pe tot festivalul.

Totul vine în timp real, prin Socket.IO: senzorul trimite un minut, iar harta se mișcă pe ecranele tuturor.

Apoi, fiecare își vede partea lui:

| | Vede |
|---|---|
| **Brandul** | standul lui (vizitatori, locul în clasament, cât din festival a trecut pe la el, **cost pe vizitator**), banii (taxa standului + onorariile influencerilor), vânzările cu codul campaniei, ROI, ambasadorii ordonați după traficul adus |
| **Ambasadorul** | postările lui și ce a adus fiecare, cea mai bună postare, câștigul din festival, **locul lui în clasamentul ambasadorilor** |
| **Festivalul** | toate standurile, brandurile, influencerii, profitul (taxe − costuri), rapoarte de stand pentru fiecare sponsor |

## Ce primește fiecare

### Brandul
- Campanii cu contract clar: buget, CPM, cerințe, influenceri invitați, termen de răspuns de 72 de ore.
- **Review asistat de AI**: checklist cu secundă și cadru, aprobare sau cerere de modificări, feedback scris cu AI.
- **Rapoarte pe fiecare clip** (24 h, 7 zile, la cerere) și **raportul întregii colaborări** cu un influencer, cu verdict.
- **Recomandări de influenceri**, alese de cod după nișă, notă, platformă, istoric și reach, cu explicația scrisă de AI.
- Căutare de influenceri cu filtre, istoricul colaborărilor, PDF pentru fiecare raport.
- La festival: standul, traficul, banii și ce a adus fiecare ambasador.

### Influencerul (ambasadorul)
- Invitații cu contractul la vedere: accepți sau refuzi, cu motiv.
- **Verificare AI înainte de trimitere**: afli în 30 de secunde dacă ți-a scăpat codul de reducere, nu după ce brandul se supără.
- **Nota BrandScope**: media clipurilor tale, vizibilă brandurilor, care urcă odată cu rezultatele. Un influencer bun are, în sfârșit, o dovadă.
- Linkul scurt personal, câștigurile pe 30 de zile, calendarul termenelor, rapoartele complete ale clipurilor tale.
- La festival: ce trafic ai adus și pe ce loc ești între ambasadori.

### Festivalul
- **Contul îl creează doar echipa BrandScope**; adminul festivalului își alege singur parola și își adaugă colegii (cu sau fără acces la cifre).
- **Standurile**: le creează pentru branduri, cu poziția pe hartă și taxa, și primește cheia pentru senzorul ESP32 al fiecărui stand.
- Harta live, traficul pe stand, sponsorii, influencerii (trafic înainte/după fiecare postare), profitul și rapoartele de stand.

## Fluxul complet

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
                 raportul colaborării ──► verdict ──► recomandări de alți influenceri
                                         │
                                         ▼
                          nota influencerului se actualizează singură
```

## Nota BrandScope

Fiecare clip primește o notă **0–10**, calculată în cod (nu de AI), din cinci componente:

| Componentă | Pondere | Ce măsoară |
|---|---|---|
| Brief respectat | 25% | câte cerințe din contract au fost găsite în clip |
| Vizualizări față de țintă | 25% | vizualizări ÷ ținta din contract |
| Engagement | 20% | (aprecieri + comentarii + distribuiri + salvări) ÷ vizualizări, față de 8% |
| Cost față de reclame | 20% | vizualizări ÷ câte afișări ar fi cumpărat aceiași bani la CPM-ul brandului |
| Sentiment | 10% | procentul de comentarii pozitive |

O componentă lipsă **nu se inventează**: ponderea ei se împarte între celelalte, iar raportul spune explicit ce lipsește.

**Nota influencerului** = media notelor clipurilor lui. Fiecare clip contează **o singură dată**, cu raportul lui cel mai complet (7 zile > 24 de ore > acum), ca un raport cerut la un minut după postare să nu strice nimic.

## Onestitate, din construcție

Un produs care vinde *dovezi* nu are voie să inventeze cifre.

- **Fiecare cifră are o sursă**: `REAL`, `MANUAL`, `MOCK`, `ESP32`, `SIMULATOR`. Tot ce nu e real apare etichetat „simulare” / „date de exemplu”.
- **Ce lipsește apare ca „indisponibil”**, niciodată ca zero sau ca estimare ascunsă.
- **Textul AI e verificat**: concluziile și recomandările scrise de Gemini sunt respinse dacă folosesc un număr care nu există în datele calculate de cod. AI-ul formulează; codul decide.
- **Traficul e prezentat ca estimare** (telefoanele își schimbă adresa Bluetooth), iar un clip e „un posibil factor”, nu o cauză dovedită.
- **Confidențialitate**: senzorul trimite doar numere pe minut. Adresele telefoanelor rămân pe placă, iar serverul refuză orice câmp în plus (un `mac` trimis din greșeală = cerere respinsă).

## Senzorul ESP32

Un ESP32 lângă stand ascultă Bluetooth-ul (pasiv, nu întreabă telefoanele nimic), numără **telefoanele unice din fiecare minut** și trimite numărul la server:

```
telefoanele din jur ──BLE──► ESP32 la stand ──WiFi / hotspot, o dată pe minut──►
   POST /api/sensors/<standId>/counts
   X-Sensor-Key: <cheia standului>
   {"counts":[{"minute":"2026-12-13T19:05:00Z","count":12}]}
                                                    │
                                                    ▼
          harta live · traficul pe stand · efectul fiecărei postări · rapoarte
```

- Codul plăcii: [`esp32/brandscope_sensor/brandscope_sensor.ino`](esp32/brandscope_sensor/brandscope_sensor.ino). Completezi WiFi-ul, ID-ul standului și cheia.
- Fără internet, placa ține până la 120 de minute în coadă și le trimite la reconectare; serverul ignoră minutele duplicate.
- Precizia se reglează per stand (`calibration`), după o numărătoare manuală.
- Fără placă: `npm run simulate` trimite trafic realist prin exact același API.

## Arhitectura

```
 ┌──────────────┐   HTTPS + cookie   ┌──────────────────────────────┐      ┌──────────────┐
 │  Frontend    │ ─────────────────► │  API  (Express 5, TypeScript) │ ───► │  MongoDB     │
 │  React 19    │ ◄── Socket.IO ──── │  validare Zod, rate limiting  │      │  (Atlas)     │
 └──────────────┘                    │                                │      └──────────────┘
        ▲                            │  BullMQ ──► analiză video      │      ┌──────────────┐
        │                            │          ──► rapoarte, PDF     │ ───► │  Redis       │
 ┌──────────────┐  POST /sensors     │                                │      └──────────────┘
 │  ESP32       │ ─────────────────► │  Gemini · FFmpeg · Playwright  │
 └──────────────┘                    │  Gmail API · TikTok · YouTube  │
                                     └──────────────────────────────┘
```

| Strat | Tehnologie |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, GSAP, Lenis, Recharts |
| Backend | Node.js 22, Express 5, TypeScript, Zod, Pino, Helmet, rate limiting stocat în MongoDB |
| Bază de date | MongoDB (Mongoose), local în Docker sau MongoDB Atlas |
| Cozi | BullMQ + Redis (analiza clipurilor, generarea rapoartelor) |
| AI | Google Gemini: analiză video, ciorne de feedback, concluziile rapoartelor, explicația recomandărilor; fallback local pentru toate |
| Video | FFmpeg / ffprobe: validare, redimensionare, cadrele-dovadă |
| PDF | Playwright (Chromium headless) |
| Timp real | Socket.IO: trafic, hartă, postări noi |
| Hardware | ESP32 (BLE), plus simulator |
| Autentificare | JWT în cookie httpOnly, bcrypt, confirmare email, resetare parolă, revocarea sesiunilor, reguli de parolă (opțional Have I Been Pwned) |
| Email | SMTP local, Gmail API pe HTTPS în producție |
| Teste | Vitest + Supertest pe MongoDB real: **142 de teste**, inclusiv o repetiție completă a demo-ului |
| Găzduire | Frontend pe Vercel, backend în Docker pe Railway, MongoDB Atlas |

```
brandscope/
├── frontend/              aplicația React (landing, autentificare, dashboard-uri, workspace-ul campaniei)
├── backend/
│   ├── src/modules/       câte un folder pe domeniu: auth, admin, campaigns, submissions, reports,
│   │                      search, simulation, live, festival, sensors, sales-data, tracking, ...
│   ├── src/integrations/  Gemini, FFmpeg, PDF, email, TikTok, YouTube, stocare
│   ├── src/jobs/          cozile și procesatoarele BullMQ
│   ├── src/realtime/      Socket.IO
│   ├── scripts/           seed, simulator de trafic, create-admin, create-festival
│   └── tests/             teste unitare și de integrare
├── esp32/                 codul senzorului
├── docs/                  API, modelul de date, scenariul de demo, deploy
└── docker-compose.yml     MongoDB și Redis pentru dezvoltare
```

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

# 3. Frontend → http://localhost:5173
cd ../frontend
npm install
npm run dev
```

**Fără nicio cheie externă, totul merge.** `DATA_MODE=mock` (implicit) folosește cifre simulate, iar AI-ul cade pe texte generate local. Cu `GEMINI_API_KEY` pornește analiza video reală. Fără email configurat, linkurile de confirmare apar în consola serverului.

| Unde | Comandă | Ce face |
|---|---|---|
| `backend` | `npm test` | toate testele (cu MongoDB pornit) |
| `backend` | `npm run typecheck` · `npm run build` | verificarea tipurilor · build de producție |
| `backend` | `npm run simulate` | simulează senzorii tuturor standurilor |
| `backend` | `npm run simulate -- --boost cartofiseria` | triplează traficul unui stand, ca după o postare |
| `backend` | `npm run create-admin -- --email tu@email.ro` | primul admin BrandScope (singura cale) |
| `backend` | `npm run create-festival -- --email x@y.ro --name "Festival"` | festival nou din terminal |
| `frontend` | `npm run build` · `npm run lint` | build · lint |

## Conturi demo și scenariul de prezentare

După `npm run seed`:

| Rol | Email | Parolă |
|---|---|---|
| Festival („Beach, Please!”) | `festival@demo.brandscope.ro` | `BEACH-DEMO-2026` |
| Brand (Cartofiseria) | `cartofiseria@demo.brandscope.ro` | `demo1234` |
| Influencer (Iulia SCS) | `iulia@demo.brandscope.ro` | `demo1234` |

**Demo-ul în 3 minute:**

1. **Brandul** deschide campania „Weekendul final la Cartofiseria” și contractul cu Iulia.
2. **Iulia** urcă clipul. În câteva secunde, AI-ul arată: „✓ numele Cartofiseria la 0:01, ✓ standul la 0:02, ✓ codul FINAL15 la 0:03”, cu cadrele-dovadă.
3. **Brandul** aprobă. **Iulia** pune linkul: „Am postat”.
4. **Brandul** apasă „Generează raport” → „La 7 zile”: nota, graficul vizualizărilor, comparația cu reclamele, click-uri, vânzări cu cod, concluzia.
5. **Raportul colaborării**: „Merită o nouă colaborare”, plus trei influenceri recomandați pentru campania următoare.
6. **Live-ul festivalului**: harta se mișcă (`npm run simulate -- --boost cartofiseria`), postarea apare pe grafic, iar traficul de la stand sare.

Scenariul complet, cu soluții pentru ce poate merge prost: [`docs/demo.md`](docs/demo.md).

## API, pe scurt

Toate răspunsurile au forma `{ "data": ... }` sau `{ "error": { "code", "message", "details" } }`. Lista completă: [`docs/api.md`](docs/api.md).

| Zonă | Prefix | Exemple |
|---|---|---|
| Autentificare | `/api/auth` | `signup`, `verify-email`, `login`, `forgot-password`, `reset-password`, `activate` |
| Brand | `/api/sponsor` | campanii, invitații, review clipuri, rapoarte (`horizon: NOW / 24H / 7D`), PDF, colaborări, recomandări, căutare, festivaluri |
| Influencer | `/api/influencer` | invitații, urcare clip, „Am postat”, rapoarte, colaborare, festivaluri |
| Festival | `/api/festival` | dashboard, standuri și chei ESP32, colegi, sponsori, influenceri, rapoarte de stand |
| Live (comun) | `/api/live` | festivalurile mele, harta, traficul cu postările marcate, efectul postărilor |
| Admin BrandScope | `/api/admin` | creare festival, listă, retrimiterea linkului de activare |
| Senzori | `/api/sensors` | `POST /:standId/counts` cu `X-Sensor-Key` |
| Timp real | Socket.IO | `live:join` → `traffic:update`, `heatmap:update`, `post:new` |

## Ce e real și ce e simulat

Preferăm să spunem exact unde suntem:

| Funcționează real | Simulat (până la acces / hardware) |
|---|---|
| Conturi, email (Gmail API), sesiuni, parole | Cifrele postărilor de pe TikTok/Instagram: fiecare postare primește un **scenariu de performanță** din baza de date („A explodat”, „Pe țintă”, „Pornire lentă, crește”, „Controversat”...), care evoluează realist în timp. Contul de developer TikTok e în curs de aprobare. |
| Campanii, contracte, invitații, termene | Traficul de la standuri, cât nu avem plăci la un festival real (simulatorul folosește același API ca ESP32-ul) |
| Analiza video cu Gemini, cu secunde și cadre reale | Vânzările din fișierele demo |
| Rapoarte, note, PDF-uri, recomandări | |
| Live, hartă, efectul postărilor, senzorul ESP32 (API + cod placă) | |

Când contul TikTok e aprobat și plăcile sunt la standuri, schimbăm `DATA_MODE=live` și **aceleași ecrane** se umplu cu date reale. Nu se rescrie nimic.

## Unde mergem

- **Date reale de pe platforme**: TikTok Display API și Instagram Graph, cu reîmprospătare automată.
- **Senzori în teren**: calibrare ghidată, alertă când un stand iese offline.
- **Vânzări direct din casa de marcat**, în loc de PDF.
- **Piața de ambasadori**: nota BrandScope ca CV public al influencerului, iar brandurile găsesc creatori după rezultate dovedite, nu după urmăritori.

**Modelul de business pe care îl propunem**: festivalul plătește o licență pe ediție (include senzorii și rapoartele pentru toți sponsorii lui), iar brandurile care lucrează cu influenceri și în afara festivalurilor plătesc pe campanie. Festivalul are un argument nou la vânzarea sponsorizărilor: *„la noi primiți dovada”*.

---

**BrandScope**: pentru că „a mers bine” nu e o cifră.

[Prezentarea](https://canva.link/brandscope) · [API](docs/api.md) · [Modelul de date](docs/data-model.md) · [Demo](docs/demo.md) · [Deploy](docs/deploy-render.md)
