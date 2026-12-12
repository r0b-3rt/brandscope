# Progres backend BRANDSCOPE

**Următorul pas:** etapa 5 (campanii pentru sponsor și paginile de influencer)

## Etape
- [x] 1. Fundația
- [x] 2. Modele MongoDB
- [x] 3. Autentificare și contact
- [x] 4. Seed și formule
- [ ] 5. Campanii și influencer
- [ ] 6. Upload și analiză AI
- [ ] 7. Aprobare, mesaje, postare
- [ ] 8. Cifre, nota, raport
- [ ] 9. PDF și istoric
- [ ] 10. TikTok live
- [ ] 11. Festival și Live
- [ ] 12. Căutare și recomandări
- [ ] 13. Repetiție de demo
- [ ] 14. Extra

## Acțiunile mele (opriri)
- [~] P1 Node, Docker, Git: Docker și Git merg. Node e v22.23.1, nu v24 (deocamdată merge totul și pe 22).
- [x] P2 MongoDB: `docker compose up -d` pornește `brandscope-mongo` (imaginea `mongo:latest`, deja pe calculator). Redis amânat (vezi Decizii). Compass: neverificat.
- [x] P3 Secrete: generate local în `backend/.env` (nu e în Git).
- [ ] P4 SMTP (opțional): sărit deocamdată; linkul de verificare apare în consola serverului.
- [ ] P5 FFmpeg: instalat (8.1.3), de verificat `ffprobe` la etapa 6
- [ ] P6 Cheie Gemini
- [ ] P7 Video-urile v1 și v2
- [ ] P8 TikTok Sandbox și adresă https (fă-ți din timp contul de developer TikTok)
- [ ] P9 ESP32 (opțional)

## Unde am rămas
Etapele 1–4 sunt gata.
- Etapa 4: `src/core/utils/metrics.ts` (nota 0–10, engagement, comparația cu reclamele, efectul asupra traficului, profit, formatări),
  `src/core/utils/dates.ts` (ora României, inclusiv schimbarea orei), `npm run seed` (`src/db/seeds/`, `scripts/seed.ts`).
  Conturile de test sunt în `docs/api.md`.
- Încă goale (se completează la etapa lor): campaigns, reports etc. (controller/service/routes), integrations, jobs, realtime.

## Verificat / neverificat
Verificat (rulat):
- `npm run typecheck`, `npm test`: 68 de teste (10 fișiere), rulate de 3 ori la rând fără erori. Testele de seed rulează pe o bază temporară și un folder temporar.
- `npm run seed` pe baza reală, de două ori: a doua rulare a șters exact ce crease prima, fără dubluri.
  Login real cu `iulia@demo...` și `festival@demo...` → 200, parolă greșită → 401.
- Etapele anterioare: auth complet cu curl, health 200/503, 404, 400, `db:indexes`, `create-festival`.

Neverificat: Redis, Compass, trimiterea reală de email (fără SMTP), orice API extern.
Frontend: linkul de verificare duce la `CLIENT_URL/verify-email?token=...`; pagina trebuie să trimită tokenul la `POST /api/auth/verify-email`.

## Decizii
- Baza de date MongoDB (Mongoose), AI Gemini, PDF cu Playwright.
- Pachete minime: instalăm doar ce cere etapa curentă (rețeaua spre npm e lentă). Scoase din `package.json` vechi: Anthropic SDK, puppeteer, pdf-parse, pdfkit, axios, morgan, mqtt, csv-parse, uuid, eslint/prettier. Se adaugă la etapa lor: multer, bcryptjs, jsonwebtoken, express-rate-limit (3), bullmq + Redis (6), @google/genai (6), playwright (9), unpdf (11), socket.io (11).
- Redis opțional până la etapa 6: `REDIS_URL` gol = dezactivat.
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
- Rapoartele din seed au `data` provizoriu (`generatedBy: "seed"`); structura finală a raportului se fixează la etapa 8.
- Șablonul de email e citit din `src/templates`; la `npm run build` trebuie copiat în `dist` (de rezolvat dacă facem build de producție).
