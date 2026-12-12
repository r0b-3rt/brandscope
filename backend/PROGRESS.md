# Progres backend BRANDSCOPE

**Următorul pas:** etapa 3 (autentificare și contact)

## Etape
- [x] 1. Fundația
- [x] 2. Modele MongoDB
- [ ] 3. Autentificare și contact
- [ ] 4. Seed și formule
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
- [ ] P4 SMTP (opțional)
- [ ] P5 FFmpeg: instalat (8.1.3), de verificat `ffprobe` la etapa 6
- [ ] P6 Cheie Gemini
- [ ] P7 Video-urile v1 și v2
- [ ] P8 TikTok Sandbox și adresă https (fă-ți din timp contul de developer TikTok)
- [ ] P9 ESP32 (opțional)

## Unde am rămas
Etapele 1 și 2 sunt gata.
- Etapa 2: 15 modele Mongoose (`src/modules/*/*.model.ts`, toate exportate din `src/models/index.ts`), cu numele colecțiilor din specificație și indexurile cerute. Descriere: `docs/data-model.md`.
- Am șters folderele de module goale care nu erau în specificație: content, detections, devices, festivals, influencers, notifications, sponsors (toate aveau doar fișiere de 0 octeți).
- Încă goale (se completează la etapa lor): auth, campaigns, reports etc. (controller/service/routes), integrations, jobs, realtime, seeds.

## Verificat / neverificat
Verificat (rulat):
- `npm run typecheck`, `npm test`: 29 de teste (5 fișiere), inclusiv 7 teste pe MongoDB-ul real, într-o bază temporară care se șterge la final (se sar dacă Mongo e oprit).
- `npm run db:indexes`: indexurile create în baza `brandscope`.
- `npm run dev`: health 200 cu Mongo pornit, 503 cu Mongo oprit, revine după repornire; 404 pe adresă necunoscută; 400 pe JSON stricat; mesaj clar la `.env` greșit.

Neverificat: Redis, Compass, orice API extern.

## Decizii
- Baza de date MongoDB (Mongoose), AI Gemini, PDF cu Playwright.
- Pachete minime: instalăm doar ce cere etapa curentă (rețeaua spre npm e lentă). Scoase din `package.json` vechi: Anthropic SDK, puppeteer, pdf-parse, pdfkit, axios, morgan, mqtt, csv-parse, uuid, eslint/prettier. Se adaugă la etapa lor: multer, bcryptjs, jsonwebtoken, express-rate-limit (3), bullmq + Redis (6), @google/genai (6), playwright (9), unpdf (11), socket.io (11).
- Redis opțional până la etapa 6: `REDIS_URL` gol = dezactivat.
- TypeScript 5 (nu 6), importuri relative cu `.js`, fără alias `@/`.
- `docker-compose.yml` e în rădăcina repo-ului (cum scrie în INSTALARE.md).
- Câmpuri adăugate față de tabelul din specificație, cerute de alte secțiuni: `campaigns.discountCode/targetUrl` (sponsorul dă codul, `/r/:code`), `submissions.analysis` structurat (+ `framePath`, `source`), `reports.submissionId/brandId/festivalId/error`, `salesUploads.error`.
- Standurile sunt în modulul `live` (`live/stands.model.ts`).
