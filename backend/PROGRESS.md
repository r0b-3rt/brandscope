# Progres backend BRANDSCOPE

**Următorul pas în implementare:** etapa 9 (PDF și istoric). Validarea Gemini live din etapa 6 rămâne deschisă.

## Etape
- [x] 1. Fundația
- [x] 2. Modele MongoDB
- [x] 3. Autentificare și contact
- [x] 4. Seed și formule
- [x] 5. Campanii și influencer
- [~] 6. Upload și analiză AI. Fluxul local este complet și verificat. Gemini live rămâne de verificat.
- [x] 7. Aprobare, mesaje, postare
- [x] 8. Cifre, nota, raport
- [ ] 9. PDF și istoric
- [ ] 10. TikTok live
- [ ] 11. Festival și Live
- [ ] 12. Căutare și recomandări
- [ ] 13. Repetiție de demo
- [ ] 14. Extra

## Acțiunile mele (opriri)
- [~] P1 Node, Docker, Git: Docker și Git merg. Node e v22.23.1, nu v24 (deocamdată merge totul și pe 22).
- [x] P2 MongoDB: `docker compose up -d` pornește `brandscope-mongo` (imaginea `mongo:latest`, deja pe calculator). Redis rulează din profilul `jobs`. Compass: neverificat.
- [x] P3 Secrete: generate local în `backend/.env` (nu e în Git).
- [ ] P4 SMTP (opțional): sărit deocamdată; linkul de verificare apare în consola serverului.
- [x] P5 FFmpeg și ffprobe 8.1.3, verificate pe MP4 și MOV
- [ ] P6 Gemini live. Clientul și validarea sunt implementate, cu teste simulate. Backendul local nu are cheia și modelul configurate.
- [~] P7 V1 și V2 sintetice sunt generate cu `npm run demo:videos` în `backend/storage/demo/mock/`. Clipurile de prezentare sunt încă în așteptare.
- [ ] P8 TikTok Sandbox și adresă https (fă-ți din timp contul de developer TikTok)
- [ ] P9 ESP32 (opțional)

## Unde am rămas
Etapele 1–5, 7 și 8 sunt gata. În etapa 6 merge fluxul demo de upload și analiză.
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
- Urmează PDF-ul și istoricul.

## Verificat / neverificat
Verificat (rulat):
- `npm run typecheck`, `npm run build` și `npm test` trec. Sunt 85 de teste în 16 fișiere, inclusiv workerul cu MongoDB, Redis și FFmpeg reale.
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

Neverificat: apelurile Gemini live pentru analiză, ciorne și narațiunea rapoartelor și salvarea unui rezultat Gemini pentru clipurile finale, Compass și trimiterea reală de email (fără SMTP).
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
- Șablonul de email e citit din `src/templates`; la `npm run build` trebuie copiat în `dist` (de rezolvat dacă facem build de producție).
