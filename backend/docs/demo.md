# Repetiția de demo (etapa 13)

Scenariul complet e verificat automat de `tests/integration/demoRehearsal.test.ts`:
bază goală → seed → login real → v1 → modificări → v2 → aprobare → postare → raport + PDF → festival (live, raport de stand) → căutare, recomandări, reinvitație.

## Înainte de prezentare (o dată)

1. `docker compose up -d` (MongoDB și Redis). Verifică: `curl localhost:4000/api/health` după pornire → `mongo: up`, `redis: up`.
2. În `backend/.env`: `MONGO_URI` spre baza pe care o folosești la demo (local: `mongodb://localhost:27017/brandscope`), `DATA_MODE=mock` dacă nu ai cheia Gemini.
3. `npm run demo:videos` → `storage/demo/mock/v1.mp4` (fără cod) și `v2.mp4` (cu `FINAL15` de la secunda 3).
4. `npm test` → toate testele trec (inclusiv repetiția).

## Cu 10 minute înainte

```bash
npm run seed        # date proaspete, relative la ora de acum
npm run dev         # API pe :4000 (+ socket.io)
npm run simulate    # alt terminal: trafic live pe cele 8 standuri
```

Conturi (parola `demo1234`, festivalul folosește codul):

| Cine | Email | Parolă |
|---|---|---|
| Festival (OWNER) | `festival@demo.brandscope.ro` | `BEACH-DEMO-2026` |
| Sponsor | `cartofiseria@demo.brandscope.ro` | `demo1234` |
| Influencer | `iulia@demo.brandscope.ro` | `demo1234` |

## Scenariul (în ordinea prezentării)

1. **Influencer (Iulia):** campania „Weekendul final la Cartofiseria” → urcă `v1.mp4` → checklist: codul FINAL15 ✕ → „Trimite”.
2. **Sponsor (Cartofiseria):** vede clipul și checklistul → „Ciornă AI” pentru feedback → „Cere modificări”.
3. **Iulia:** vede mesajul → urcă `v2.mp4` → codul ✓ la ▶ 0:03, cu cadrul ca dovadă → „Trimite”.
4. **Sponsor:** „Aprobă”. **Iulia:** „Am postat” cu linkul TikTok **și ora de ieri** (`postedAt`, ex. ieri la 19:00).
   Cifrele de exemplu cresc în timp de la momentul postării: cu ora de acum, raportul generat imediat are 0 vizualizări.
5. **Sponsor:** „Generează acum” → raportul (nota, comparația cu reclamele, checklist, cod și vânzări) → „Descarcă PDF”.
   Pentru un raport cu efect asupra traficului: istoricul are raportul Iulia × Cartofiseria (alaltăieri la 19:00, trafic ~20 → 60/oră).
6. **Festival:** dashboard (sponsori, influenceri, profit) → harta live se mișcă (simulatorul) → „Influenceri” (trafic înainte/după fiecare postare) → raport de stand Cartofiseria → PDF.
   Pentru „efectul unei postări” în direct: `npm run simulate -- --boost cartofiseria`.
7. **Sponsor:** căutare (nișă food) → recomandări pentru o campanie → campanie nouă cu Iulia → ciornă de reinvitație → trimite.

De spus la trafic: e o **estimare** din semnale WiFi/BLE, nu un număr exact de oameni; clipul poate să fi contribuit, alături de alți factori.

## Dacă ceva nu merge

| Problemă | Ce faci |
|---|---|
| `health` arată `mongo: down` | `docker compose up -d`; cu Atlas: IP-ul tău în Network Access |
| Analiza rămâne „în analiză” | Redis pornit? (`redis: up` în health). Fără Redis nu rulează workerul |
| Analiza dă „doar pentru clipurile de exemplu” | Ai urcat alt fișier decât `storage/demo/mock/v1.mp4`/`v2.mp4` sau ai regenerat clipurile fără să rulezi din nou seed-ul |
| PDF → 503 | Lipsește Chromium: `PLAYWRIGHT_CHROMIUM_PATH` în `.env` |
| Harta live goală | `npm run simulate` pornit? (serverul trebuie să ruleze înainte) |
| Date vechi sau stricate | `npm run seed` (șterge doar conturile `@demo.brandscope.ro`) |

## De făcut de tine

- [ ] **Filmează video-ul de rezervă** cu scenariul de mai sus, după ce trece repetiția, ca plan B dacă rețeaua sau laptopul cedează la prezentare.
