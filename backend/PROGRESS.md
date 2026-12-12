# Progres backend BRANDSCOPE

**Următorul pas în implementare:** etapa 14 (extra, doar dacă rămâne timp). Etapa 10 (TikTok live) așteaptă P8. Gemini live e verificat (analiză video și ciorne). **De făcut de tine: filmează video-ul de rezervă (`docs/demo.md`).**

## Etape
- [x] 1. Fundația
- [x] 2. Modele MongoDB
- [x] 3. Autentificare și contact
- [x] 4. Seed și formule
- [x] 5. Campanii și influencer
- [~] 6. Upload și analiză AI. Fluxul local este complet și verificat. Gemini live rămâne de verificat.
- [x] 7. Aprobare, mesaje, postare
- [x] 8. Cifre, nota, raport
- [x] 9. PDF și istoric
- [ ] 10. TikTok live
- [x] 11. Festival și Live (cu simulator; ESP32 real = P9, opțional)
- [x] 12. Căutare și recomandări
- [x] 13. Repetiție de demo (test `demoRehearsal.test.ts`, ghid `docs/demo.md`; video-ul de rezervă e la tine)
- [ ] 14. Extra

## Acțiunile mele (opriri)
- [~] P1 Node, Docker, Git: Docker și Git merg. Node e v22.23.1, nu v24 (deocamdată merge totul și pe 22).
- [x] P2 MongoDB: `docker compose up -d` pornește `brandscope-mongo` (imaginea `mongo:latest`, deja pe calculator). Redis rulează din profilul `jobs`. Compass: neverificat.
- [x] P3 Secrete: generate local în `backend/.env` (nu e în Git).
- [ ] P4 SMTP (opțional): sărit deocamdată; linkul de verificare apare în consola serverului.
- [x] P5 FFmpeg și ffprobe 8.1.3, verificate pe MP4 și MOV
- [x] P6 Gemini live (planul gratuit). Video: `gemini-3.8-flash` (v1: lipsește FINAL15; v2: codul la secunda 3, corect), ~20–60 s în fundal. Texte: `gemini-3.5-flash`, ~5 s. AI-ul pornește când există cheia, independent de `DATA_MODE`.
- [~] P7 V1 și V2 sintetice sunt generate cu `npm run demo:videos` în `backend/storage/demo/mock/`. Clipurile de prezentare sunt încă în așteptare.
- [ ] P8 TikTok Sandbox și adresă https (fă-ți din timp contul de developer TikTok)
- [ ] P9 ESP32 (opțional). Backendul e gata: `POST /api/sensors/:id/counts` cu `X-Sensor-Key`; până atunci `npm run simulate`.

## Unde am rămas
Etapele 1–5, 7–9 și 11–13 sunt gata. În etapa 6 merge fluxul demo de upload și analiză.
- Etapa 7 adaugă trimiterea, accesul sponsorului la clip și checklist, aprobarea, solicitarea modificărilor și înregistrarea postării.
  Un clip cu analiza indisponibilă poate fi trimis pentru verificare manuală.
- Ciornele Gemini sunt editabile și au șablon local. Mesajele se trimit prin rută separată, către influencerii alocați campaniei.
  Trimiterea se poate reîncerca cu același `requestId` și același conținut.
- Uploadurile MP4/MOV sunt validate cu ffprobe, versionate pe campanie, influencer și platformă și procesate cu BullMQ.
  Detaliul, video-ul și cadrele sunt accesibile prin sesiunea influencerului alocat.
- Workerul redimensionează cu FFmpeg. Rezultatul final este validat după brief și durata clipului. Analiza pentru clipurile sintetice are sursa `MOCK`.
  În modul live, un rezultat valid pentru clipurile demo poate fi salvat după SHA-256 și brief și folosit la un eșec ulterior al Gemini.
- Etapa 5 adaugă dashboardul sponsorului, crearea și consultarea campaniilor, selectarea influencerilor și festivalurilor și actualizarea CPM.
  Influencerul are dashboardul propriu, campaniile alocate și profil editabil, inclusiv lista conturilor conectate. Contractul este în `docs/api.md`.
- Etapa 4: `src/core/utils/metrics.ts` (nota 0–10, engagement, comparația cu reclamele, efectul asupra traficului, profit, formatări),
  `src/core/utils/dates.ts` (ora României, inclusiv schimbarea orei), `npm run seed` (`src/db/seeds/`, `scripts/seed.ts`).
  Conturile de test sunt în `docs/api.md`.
- Etapa 8 adaugă linkuri scurte cu clickuri, snapshot-uri de exemplu și rapoarte înghețate la 24 h, 7 zile sau la cererea sponsorului.
  Nota folosește formula ponderată existentă, cu redistribuirea componentelor indisponibile. Narațiunea are șablon local și verificare a numerelor pentru Gemini.
- Etapa 9: `GET /api/sponsor/history`, `GET /api/sponsor/reports/:id/pdf`, pagina de print `/api/print/reports/:id?token=` (token JWT de 5 minute).
  PDF cu `playwright-core` (fără descărcare de browser); Chromium găsit automat (`src/integrations/pdf/browser.ts`). PDF-ul se generează o dată și se refolosește.
  Pagina de print e în backend (`src/modules/reports/reportPrint.ts`), pentru că frontendul nu are încă `/print/reports/:id`. Se poate muta în frontend cu `PDF_PRINT_URL`.
- Etapa 11: senzori (`src/modules/sensors/`), timp real (`src/realtime/socket.ts`, socket.io), hartă și serii de trafic (`src/modules/live/live.service.ts`),
  rutele festivalului (`src/modules/festival/`), raportul de stand generat pe loc (`standReport.service.ts`, pagina de print `renderStandReportHtml`),
  vânzări din PDF (`src/modules/sales-data/`, `unpdf`, format strict, FAILED în loc de cifre ghicite) și `npm run simulate` (`scripts/simulate-traffic.ts`).
- Etapa 12: `src/modules/search/` (căutare cu filtre, istoricul colaborărilor cu brandul, recomandări alese de cod + explicație Gemini cu șablon),
  invitația de recolaborare în `ai/messageDraft.service.ts`. Seed-ul are acum 8 influenceri (4 fără campanii, pentru căutare și recomandări).
- Etapa 13: `tests/integration/demoRehearsal.test.ts` (bază goală → seed → login real → v1 → modificări → v2 → aprobare → postare → raport + PDF
  → festival: postarea, live, raport de stand → căutare, recomandări, reinvitație) și `docs/demo.md` (pregătire, scenariu, plan B).
- Urmează extra (14), doar dacă rămâne timp; TikTok live (10) când e gata P8.

## Verificat / neverificat
Verificat (rulat):
- `npm run typecheck`, `npm run build` și `npm test` trec. Sunt 124 de teste în 21 de fișiere (inclusiv testele noi de auth ale celeilalte sesiuni), cu MongoDB, Redis, FFmpeg și Chromium reale.
- Etapa 13 pe serverul real, cu o bază nouă și goală (`brandscope-repetitie`, ștearsă după): db:indexes → seed → login Iulia, Cartofiseria, festival → v1 (cod ✕) → trimis → modificări cerute
  → v2 (cod ✓ la 3,5 s) → aprobat → postat → raport READY → PDF 200 → simulator → dashboard festival (8 sponsori, 4 influenceri, 8 postări, 8 standuri online).
  Refuzuri: influencer pe raportul sponsorului 403, festival pe PDF-ul sponsorului 403.
- Etapa 12 pe serverul real: căutare (toți, `niche=food&minFollowers=40000`, `platform=INSTAGRAM&minRating=0`), recomandări pentru o campanie Cartofiseria,
  campanie nouă cu Iulia → ciornă de recolaborare cu nota din campania anterioară. Refuzuri: campania altui brand 404, influencer 403, fără sesiune 401, `minRating=20` 400 (mesaj în română).
- Etapa 11 pe serverul real (MongoDB local, seed de demo): `npm run simulate` (cu `--once` și o rulare continuă: minutele retrimise apar ca dubluri, tick-ul la minut merge).
  Login festival → dashboard (8 sponsori, 4 influenceri, profit, trafic), heatmap (8 standuri online), serie la 15 min, sponsori, influenceri cu trafic înainte/după.
  Raport de stand → PDF 200 (`raport-stand-cartofiseria-manual-….pdf`, verificat vizual); upload PDF de vânzări → PROCESSED, fișier fals → 400.
  Socket.io: fără token → UNAUTHORIZED; festivalul și brandul (după `stand:join`) primesc `traffic:update`, apoi `heatmap:update`.
  Refuzuri: coleg fără statistici 403, sponsor pe rută de festival 403, fără sesiune 401, PATCH cont de coleg 403, cheie de senzor greșită 401, stand străin 404.
- Etapa 9 pe serverul real cu datele de demo: login Cartofiseria → istoric (2 rapoarte) → PDF 200 în ~1 s, a doua oară din cache în 10 ms; PDF pentru raportul Cartofiseria cerut de Limonada Răcoare → 404, fără login → 401. PDF-ul (2 pagini) verificat vizual: diacritice, „Date de exemplu”, salvări „indisponibil”, grafic, avertismentul de trafic.
- Serverul pe portul 4018 a trecut fluxul upload, aprobare, postare și rapoarte în MongoDB temporar. Cu o postare demo datată cu opt zile în urmă, am verificat generarea automată la termenele de 24 h și 7 zile, raportul manual, cadrul, controlul accesului și păstrarea cifrelor după modificarea CPM-ului și un click nou.
- Serverul pe portul 4017 a trecut scenariul v1 → cere modificări → v2 → aprobare → postare în MongoDB temporar. Testul a verificat și media sponsorului, ciornele, inboxul, retrimiterea idempotentă, 404 pentru un brand străin și 409 pentru postare prematură.
- Indexul parțial pentru o singură versiune în verificare sau aprobată pe loc este activ pe MongoDB local.
- Serverul pe portul 4016 a acceptat ambele versiuni prin HTTP. V1 a semnalat codul lipsă, iar v2 a întors codul și cadrul JPEG. Redarea Range a dat 206.
  Verificate și dublurile concurente, MP4 invalid, durata peste trei minute, limita de 200 MiB (413), redimensionarea la 720p, locul nealocat, accesul străin și răspunsul pentru un clip propriu în modul demo.
- Serverul a pornit pe portul 4015 cu un seed într-o bază temporară. Toate rutele noi au răspuns prin HTTP cu 200 sau 201.
  Am verificat și cereri refuzate cu 401 fără sesiune, 403 cu tip de cont greșit și 404 cu acces la campania altui brand.
- `npm run seed` pe baza reală, de două ori: a doua rulare a șters exact ce crease prima, fără dubluri.
  Login real cu `iulia@demo...` și `festival@demo...` → 200, parolă greșită → 401.
- Etapele anterioare: auth complet cu curl, health 200/503, 404, 400, `db:indexes`, `create-festival`.

Neverificat: fluxul complet upload → coadă → analiză Gemini prin serverul pornit, narațiunea rapoartelor cu Gemini, salvarea unui rezultat Gemini pentru clipurile finale, Compass.
Frontend: linkul de verificare duce la `CLIENT_URL/verify-email?token=...`; pagina trebuie să trimită tokenul la `POST /api/auth/verify-email`.

## Decizii
- Baza de date MongoDB (Mongoose), AI Gemini, PDF cu Playwright.
- Pachete minime: instalăm doar ce cere etapa curentă (rețeaua spre npm e lentă). Scoase din `package.json` vechi: Anthropic SDK, puppeteer, pdf-parse, pdfkit, axios, morgan, mqtt, csv-parse, uuid, eslint/prettier. Se adaugă la etapa lor: multer, bcryptjs, jsonwebtoken, express-rate-limit (3), bullmq + Redis (6), @google/genai (6), playwright (9), unpdf (11), socket.io (11).
- Redis este necesar pentru upload și analiză. Serverul pornește workerul BullMQ dacă `REDIS_URL` este configurat. Uploadurile în așteptare se păstrează în MongoDB.
- TypeScript 5 (nu 6), importuri relative cu `.js`, fără alias `@/`.
- `docker-compose.yml` e în rădăcina repo-ului (cum scrie în INSTALARE.md).
- Câmpuri adăugate față de tabelul din specificație, cerute de alte secțiuni: `campaigns.discountCode/targetUrl` (sponsorul dă codul, `/r/:code`), `submissions.analysis` structurat (+ `framePath`, `source`), `reports.submissionId/brandId/festivalId/error`, `salesUploads.error`.
- Standurile sunt în modulul `live` (`live/stands.model.ts`).
- Festival: codul de acces ține loc de parolă (același login, email + cod), bcrypt în `passwordHash`.
- Contul blocat răspunde 423 `ACCOUNT_LOCKED`. Emailul dublat la sign-up răspunde 409 (mai clar pentru demo; dezvăluie că emailul există).
- Fără tranzacții (MongoDB local nu e replica set): la sign-up, dacă un pas pică, se șterge manual ce s-a creat.
- Seed: șterge și recreează doar datele conturilor `@demo.brandscope.ro`. Ora de referință: momentul rulării (București).
  Postarea Limonada Răcoare e acum 8 zile (nu 7), ca să aibă mereu raport 7D indiferent de ora rulării.
  PDF-urile de vânzări de exemplu sunt generate fără pachet (`src/db/seeds/simplePdf.ts`), doar ASCII.
- `submissions.slotNumber` identifică locul clipului în platforma livrabilului. Documentele vechi folosesc locul 1.
  Indexul unic pe `(campaignId, creatorId, platform, version)` rămâne valabil. Uploadul numerotează versiunile în cadrul platformei, inclusiv când sunt mai multe locuri.
- Dashboardul influencerului adună un onorariu după ce toate clipurile livrabilului au fost postate. Cel mai bun clip se alege după vizualizări.
- Seed-ul generează rapoarte în structura etapei 8. Rapoartele existente își păstrează cifrele salvate și pot fi consultate prin aceeași rută.
- Live: heatmap = ultimele 15 minute; „online” = senzorul a trimis ceva în ultimele 5 minute (vezi `live.service.ts`). Dacă un stand are și ESP32, și simulator, se folosește ESP32.
  Simulatorul trimite prin HTTP (nu direct în bază), ca serverul să emită pe socket.io. Scara implicită 10 (`--scale 1` = ritmul din seed).
- Raportul de stand se generează sincron (doar agregări), fără coadă. Festivalul vede și rapoartele de campanie din festivalul lui, fără clipuri și cadre.
- Vânzările din PDF au `source: MANUAL`; ale seed-ului rămân `MOCK`. Un raport care amestecă ambele e marcat „Date de exemplu”.
- Teste: o singură bază pe rulare (`brandscope-test-run-<timestamp>`, din `tests/globalSetup.ts`), golită între fișiere, iar fișierele rulează pe rând (~40 s). Cu o bază nouă pe fișier,
  MongoDB din docker (limită 1024 de fișiere deschise) cădea cu „Too many open files”. `tests/globalSetup.ts` șterge bazele de test vechi.
  Recomandat (în afara backendului): `ulimits: nofile: 64000` pentru serviciul mongo din `docker-compose.yml`.
- Mesajele implicite zod sunt în română (`z.config(z.locales.ro())` în `core/middleware/validate.ts`).
- Demo: cifrele mock cresc de la momentul postării; la demo, „Am postat” cu ora de ieri, ca raportul generat imediat să aibă cifre.
- Seed: 8 influenceri, nu 4 cât scrie în specificație. Cei 4 în plus nu au campanii, doar ca să aibă ce arăta căutarea și recomandările; festivalul tot 4 influenceri vede.
- Recomandări: punctajul e calculat de cod și se vede în `reasons`; Gemini doar formulează `why`. Influencerii fără notă nu primesc puncte pentru notă.
- PDF: `playwright-core` în loc de `playwright` (browserul nu se descarcă; rețeaua e lentă). Pe acest calculator folosește `/usr/bin/chromium-browser`. Pe alt calculator: `npx playwright install chromium` sau `PLAYWRIGHT_CHROMIUM_PATH`.
- Șablonul de email e citit din `src/templates`; la `npm run build` trebuie copiat în `dist` (de rezolvat dacă facem build de producție).
