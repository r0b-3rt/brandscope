# BRANDSCOPE: API

Adresa de bază: `http://localhost:4000/api` (frontendul trece prin proxy-ul `/api` de pe `localhost:5173`).

## Convenții
- Răspuns reușit: `{ "data": ... }` (listele au și `meta: { page, limit, total, pages }`).
- Eroare: `{ "error": { "code", "message", "details?" } }`, mesaj în română, fără stack trace.
- Coduri de eroare: `VALIDATION_ERROR` (400, `details` = `[{ path, message }]`), `BAD_REQUEST` (400),
  `UNAUTHORIZED` (401), `FORBIDDEN` / `EMAIL_NOT_VERIFIED` (403), `NOT_FOUND` (404), `CONFLICT` (409),
  `PAYLOAD_TOO_LARGE` (413), `ACCOUNT_LOCKED` (423), `RATE_LIMITED` (429), `SERVICE_UNAVAILABLE` (503), `INTERNAL_ERROR` (500).
- Liste: `?page=1&limit=20` (implicit 20, maxim 100).
- Fiecare răspuns are antetul `x-request-id`.

## Sănătate
### `GET /api/health`
200 când tot ce e pornit răspunde, 503 când lipsește ceva.

```json
{ "data": { "status": "ok", "mongo": "up", "redis": "disabled", "dataMode": "mock", "uptimeSec": 6, "time": "2026-12-12T08:46:34.923Z" } }
```
- `mongo`: `up` | `down`
- `redis`: `up` | `down` | `disabled` (`disabled` = `REDIS_URL` gol; nu strică starea `ok`)

## Autentificare
Sesiunea e un JWT în cookie-ul `bs_token` (`httpOnly`, `sameSite=lax`, `secure` în producție, 7 zile).
Pentru teste din linia de comandă merge și antetul `Authorization: Bearer <token>`.
Rutele protejate răspund **401** fără sesiune validă și **403** când tipul contului sau rolul nu au voie.

### `POST /api/auth/signup`
Doar sponsori (`BRAND`) și influenceri (`CREATOR`). Limită: 10 pe oră per IP.
```json
{ "email": "marketing@cartofiseria.ro", "password": "minim 8 caractere", "type": "BRAND", "organizationName": "Cartofiseria", "niche": "food" }
```
- 201 `{ data: { message } }`. Trimite linkul `CLIENT_URL/verify-email?token=...` (24 h, o folosire).
  **Fără SMTP, linkul apare în consola serverului** (`SMTP neconfigurat: linkul de verificare e aici`).
- 409 `CONFLICT` dacă emailul există. 400 `VALIDATION_ERROR` (ex: `type: "FESTIVAL"`, parolă scurtă).

### `POST /api/auth/verify-email`
`{ "token": "..." }` → 200 cu același corp ca `/me` și cookie de sesiune (intră direct în cont).
400 dacă linkul a expirat sau a fost folosit.

### `POST /api/auth/resend-verification`
`{ "email": "..." }` → 200, mereu același mesaj (nu dezvăluie dacă emailul există). Invalidează linkul vechi. Limită: 5 pe oră.

### `POST /api/auth/login`
`{ "email": "...", "password": "..." }` (festivalul pune codul de acces la parolă). Limită: 20 la 15 minute per IP.
- 200 cu corpul `/me` și cookie.
- 401 `UNAUTHORIZED` „Email sau parolă greșită.” (același mesaj și pentru email inexistent).
- 403 `EMAIL_NOT_VERIFIED`.
- 423 `ACCOUNT_LOCKED` după **5** parole greșite la rând: blocat 15 minute (și cu parola corectă).

### `POST /api/auth/logout`
Șterge cookie-ul. 200.

### `GET /api/auth/me`
```json
{ "data": {
  "user": { "id": "…", "email": "marketing@cartofiseria.ro" },
  "organization": { "id": "…", "type": "BRAND", "name": "Cartofiseria", "niche": "food" },
  "role": "OWNER",
  "canViewStats": true
} }
```
`organization.type` (`FESTIVAL` | `BRAND` | `CREATOR`) decide navbar-ul. 401 fără sesiune.

### Cont de festival (doar din linia de comandă)
```
npm run create-festival -- --email org@festival.ro --name "Beach, Please!"
npm run create-festival -- --email coleg@festival.ro --member [--name "Beach, Please!"] [--no-stats]
```
Afișează **o singură dată** codul de acces (ex: `K7QM-ZP3D-W9RT-H2XA`); în bază e doar hash-ul bcrypt.
Fără verificare pe email. `--member` adaugă un coleg (rol `MEMBER`); `--no-stats` îi ascunde statisticile.

## Campanii pentru sponsor

Rutele de mai jos cer un cont `BRAND`. ID-ul sponsorului vine din sesiune. O campanie a altui brand răspunde cu 404.

### `GET /api/sponsor/dashboard`

Întoarce `campaigns`, `activeCampaigns`, `influencerCount` (organizații distincte), `postedVideos` și până la cinci `recentReports` gata. Fiecare raport are `id`, `campaignId`, `milestone`, `score`, `createdAt` și `source`. O sursă necunoscută apare ca `null`.

### `GET /api/sponsor/campaigns/options`

Listă paginată pentru formularul de campanie. Folosește `?type=CREATOR` (implicit) sau `?type=FESTIVAL`. Fiecare opțiune conține `id`, `type`, `name` și `niche`.

### `POST /api/sponsor/campaigns`

Creează o campanie `ACTIVE` și întoarce detaliile ei cu 201.

```json
{
  "title": "Weekend la Cartofiseria",
  "product": "Cartofi cu parmezan",
  "discountCode": "BEACH20",
  "targetUrl": "https://example.com/oferta",
  "budget": 120000,
  "cpm": 1200,
  "requirements": [{ "text": "Arată codul pe ecran", "type": "DISCOUNT_CODE" }],
  "deliverables": [{
    "creatorId": "507f1f77bcf86cd799439011",
    "slots": [{ "platform": "TIKTOK", "count": 1 }],
    "deadline": "2027-07-12T19:00:00+03:00",
    "fee": 100000,
    "expectedViews": 20000
  }]
}
```

- Alege un `creatorId` din lista de opțiuni. `festivalId`, `discountCode` și `targetUrl` sunt opționale. Pentru `targetUrl` se acceptă HTTP și HTTPS.
- `budget`, `fee` și `cpm` sunt întregi, în bani. Bugetul trebuie să acopere onorariile. Termenul include fusul orar, iar API-ul îl întoarce în UTC.
- Fiecare influencer apare o dată. Grupează clipurile de pe aceeași platformă prin `count`. Platformele sunt `TIKTOK`, `INSTAGRAM` și `YOUTUBE`.
- API-ul generează un `id` stabil pentru fiecare cerință fără ID. Tipurile sunt `SPOKEN`, `VISUAL`, `ON_SCREEN_TEXT`, `DISCOUNT_CODE`, `HASHTAG` și `OTHER` (implicit).

### `GET /api/sponsor/campaigns` și `GET /api/sponsor/campaigns/:id`

Lista paginată și detaliul includ `brandId`, `brandName`, `festivalId`, `title`, `product`, `discountCode`, `targetUrl`, `budget`, `cpm`, `requirements`, `deliverables`, `status`, `createdAt` și `updatedAt`.

Fiecare livrabil conține `creatorId`, `creatorName`, `deadline`, `fee`, `expectedViews` și `slots`. Un grup de locuri are `platform`, `count`, `notStartedCount` și `videos`. Sponsorul vede ultima versiune comunicată pentru fiecare loc. Un loc fără versiune trimisă intră în `notStartedCount`.

Fiecare video are `id`, `slotNumber` (de la 1), `version`, `status` și `state`. În răspunsul sponsorului, `state` este `TO_APPROVE` când `status` este `SENT`. O postare cu raport gata are `state: "REPORT_READY"`. În celelalte cazuri, `state` coincide cu `status`.

### `PATCH /api/sponsor/campaigns/:id/cpm`

`{ "cpm": 1500 }` actualizează costul la 1.000 de afișări (în bani), cu răspuns `{ data: { id, cpm } }`.

## Pagini de influencer

Rutele de mai jos cer un cont `CREATOR`.

### `GET /api/influencer/campaigns` și `GET /api/influencer/campaigns/:id`

Lista paginată conține campaniile în care e alocat influencerul. Detaliul întoarce 404 pentru o campanie la care influencerul nu participă. Structura urmează detaliul de sponsor, cu livrabilul influencerului autentificat. Câmpurile comerciale la nivel de brand, `budget` și `cpm`, sunt omise. Clipurile includ ultima versiune din fiecare loc, inclusiv cele în lucru.

### `GET /api/influencer/dashboard`

| Câmp | Conținut |
|---|---|
| `earned` | Onorariile, în bani. Un onorariu se adună o dată când toate locurile din livrabil au clipuri postate. |
| `averageScore`, `scoreSources` | Media notelor din rapoartele gata pentru clipurile proprii și sursele lor. Fără note, media este `null`. |
| `deadlines` | Livrabilele rămase din campaniile active, ordonate după termen, cu `campaignId`, `title`, `deadline` și `remainingSlots`. |
| `viewProgress` | `views` din cel mai recent snapshot al fiecărui clip postat, `expectedViews` însumate pentru campaniile active și finalizate, plus `ratio` (views / expectedViews). `postedVideos`, `measuredVideos` și `sources` arată acoperirea și proveniența cifrelor. Raportul este `null` dacă lipsește obiectivul sau dacă o postare nu are snapshot. |
| `bestVideo` | Clipul propriu cu cele mai multe views măsurate, cu `submissionId`, `campaignId`, `title`, `platform`, `views`, `source` și `capturedAt`. Fără măsurători, câmpul este `null`. |

### `GET /api/influencer/account` și `PATCH /api/influencer/account`

Profilul conține `id` (organizația), `email`, `name`, `niche`, `rating` și `connectedAccounts`. Fiecare cont conectat conține `platform`, `handle`, `followers` și `source`. Tokenurile și identificatorii externi rămân pe server.

Trimite `{ "name": "Iulia SCS", "niche": "food" }` sau doar câmpul pe care vrei să-l editezi. Șterge nișa cu `{ "niche": null }`. PATCH întoarce profilul actualizat.

### `POST /api/influencer/campaigns/:id/submissions`

Încarcă un clip în propria campanie activă. Cererea este `multipart/form-data`, cu un fișier `video`, câmpul `platform` și opțional `slotNumber` (implicit 1). Platforma și locul trebuie să facă parte din livrabil. API-ul verifică formatul MP4 sau MOV cu ffprobe și acceptă un clip de până la 200 MiB și 180 de secunde.

Răspunsul 202 conține detaliile clipului și `status: "UPLOADED"` pentru o versiune nouă. Versiunea crește în cadrul aceleiași campanii, aceluiași influencer și aceleiași platforme. Retrimiterea aceluiași fișier pentru ultimul clip din același loc întoarce același ID. Dacă analiza acelui clip a eșuat, retrimiterea îl pune din nou în așteptare.

Un fișier invalid sau un loc nealocat răspunde cu 400, o campanie străină cu 404, un loc deja aprobat sau postat cu 409 și un fișier peste limită cu 413. Fără Redis configurat, uploadul răspunde cu 503. Dacă Redis se întrerupe temporar, uploadurile acceptate rămân în așteptare și sunt reluate la reconectare.

### `GET /api/influencer/submissions/:id`

Întoarce `id`, `campaignId`, `platform`, `slotNumber`, `version`, `status`, `video: { durationSec, url }`, `score`, `analysis`, `sponsorDecision` și `postLinks`. Pentru uploadurile noi starea trece prin `UPLOADED` → `ANALYZING` → `ANALYZED` sau `ANALYSIS_FAILED`.

Interoghează detaliul periodic până la finalizarea analizei. După analiză, `analysis` conține `source`, `model`, `summary`, `analyzedAt`, `error`, `highlights[{ second, text }]` și lista `requirements[{ requirementId, passed, second, evidence, frameUrl }]`. Leagă `requirementId` de `requirements[].id` din brief. `score` este procentul de cerințe îndeplinite, pe scara 0–10, și este `null` dacă lipsește analiza sau brief-ul nu are cerințe.

| Sursă | Rezultat |
|---|---|
| `AI` | Rezultat Gemini verificat în backend. |
| `SAVED` | Rezultat anterior valid pentru același SHA-256 și brief. Se folosește doar la eșecul Gemini. |
| `MOCK` | Rezultat de exemplu pentru clipul sintetic și brief-ul pregătit. |
| `TEMPLATE` | Analiza este indisponibilă. UI poate afișa `analysis.error`. Checklistul este gol, iar nota este `null`. |

### `GET /api/influencer/submissions/:id/video` și `GET /api/influencer/submissions/:id/frames/:requirementId`

Servesc fișierele private indicate de `video.url` și `analysis.requirements[].frameUrl`. Video-ul acceptă cereri HTTP Range pentru redare și salt la secundă. Cadrele sunt JPEG. Influencerul alocat poate accesa fișierele prin sesiunea sa. Sponsorul primește URL-uri proprii pentru media după trimiterea clipului.

### Demo de upload fără Gemini

1. Din rădăcina repo-ului rulează `docker compose --profile jobs up -d`.
2. Din `backend/` rulează `npm run demo:videos` și pornește serverul cu `npm run dev`. Generatorul folosește FFmpeg cu filtrul `drawtext` și adaugă voce sintetică dacă e disponibil `espeak-ng`.
3. Cu datele de demo deja încărcate, intră ca `iulia@demo.brandscope.ro`. În `GET /api/influencer/campaigns` ia ID-ul campaniei „Weekendul final la Cartofiseria”.
4. Urcă pe rând `storage/demo/mock/v1.mp4` și `storage/demo/mock/v2.mp4` în locul TikTok al campaniei. Interoghează detaliul fiecărei versiuni. În v1 lipsește FINAL15, iar v2 are codul și un cadru la 3,5 secunde.

```bash
curl -c /tmp/brandscope-demo.cookies -H 'Content-Type: application/json' \
  -d '{"email":"iulia@demo.brandscope.ro","password":"demo1234"}' \
  http://localhost:4000/api/auth/login

curl -b /tmp/brandscope-demo.cookies -F 'platform=TIKTOK' \
  -F 'video=@storage/demo/mock/v1.mp4' \
  "http://localhost:4000/api/influencer/campaigns/${CAMPAIGN_ID}/submissions"

curl -b /tmp/brandscope-demo.cookies \
  "http://localhost:4000/api/influencer/submissions/${SUBMISSION_ID}"
```

Modul `mock` păstrează și procesează media pentru alte clipuri, apoi întoarce `ANALYSIS_FAILED` cu sursa `TEMPLATE` când nu există un rezultat de demo. În modul `live`, Gemini primește o copie MP4 redimensionată de FFmpeg. Dacă analiza unui clip din `storage/demo/v1.mp4` sau `storage/demo/v2.mp4` reușește, backendul salvează rezultatul pentru folosire la un eșec ulterior. [Gemini Files API](https://ai.google.dev/api/files)

## Trimitere, aprobare și postare

### `POST /api/influencer/submissions/:id/send`

Trimite ultima versiune disponibilă a clipului într-o campanie activă. Corpul poate fi gol. Întoarce detaliile clipului cu starea `SENT`. Un clip cu `ANALYSIS_FAILED` poate fi trimis pentru verificare manuală. Un singur clip din același loc poate fi simultan în verificare sau aprobat. După `CHANGES_REQUESTED`, influencerul încarcă și trimite o versiune nouă.

### `GET /api/sponsor/submissions/:id`

Întoarce detaliile și checklistul după trimitere. `video.url` și `frameUrl` folosesc rutele `GET /api/sponsor/submissions/:id/video` și `GET /api/sponsor/submissions/:id/frames/:requirementId`. Sponsorul le poate accesa cu sesiunea proprie pentru clipurile trimise din campaniile sale. Versiunile private și campaniile străine răspund cu 404.

### `POST /api/sponsor/submissions/:id/approve` și `POST /api/sponsor/submissions/:id/request-changes`

Sponsorul poate decide cât timp clipul are starea `SENT`. Aprobarea acceptă un corp gol sau `{ "message": "Poți posta clipul." }`. Cererea de modificări cere un mesaj. Răspunsul conține starea nouă și `sponsorDecision: { decision, message, at }`, vizibil și influencerului. O decizie concurentă sau o tranziție invalidă răspunde cu 409.

### `POST /api/influencer/submissions/:id/posted`

Înregistrează linkul clipului aprobat. Trimite `{ "url": "https://www.tiktok.com/@demo/video/123456789" }` și opțional `postedAt` în format ISO 8601 cu fus orar. Implicit se folosește momentul cererii. Data trebuie să fie cel mult prezentul.

API-ul acceptă linkuri HTTPS de pe platforma clipului. Răspunsul are `status: "POSTED"` și `postLinks: [{ url, externalId, postedAt }]`. Linkul este normalizat. Un link scurt TikTok poate fi înregistrat cu `externalId: null`. Pentru sincronizarea ulterioară a cifrelor TikTok, folosește linkul complet cu ID-ul postării. [Formatul linkului TikTok](https://developers.tiktok.com/docs/en/display-api-get-started)

## Mesaje și ciorne

### `POST /api/sponsor/ai/draft-feedback`

Trimite `{ "submissionId": "…", "instructions": "Menționează clar codul." }`. Sponsorul primește o ciornă pentru un clip trimis în propria campanie. Câmpul `instructions` este opțional.

### `POST /api/sponsor/ai/draft-invite`

Trimite `{ "campaignId": "…", "creatorId": "…", "instructions": "Propune o nouă colaborare." }`. Sponsorul alege un influencer alocat campaniei. Dacă există un raport gata pentru acel influencer, ciorna poate folosi nota din raport.

Ambele rute întorc `{ data: { text, source } }`. Sursa este `ai` pentru răspunsul Gemini validat și `template` pentru șablonul local. Ciornele sunt editabile și se trimit doar prin ruta de mesaje.

### `POST /api/sponsor/messages`

```json
{
  "campaignId": "507f1f77bcf86cd799439011",
  "recipientIds": ["507f1f77bcf86cd799439012"],
  "text": "Te rog să afișezi codul în noua versiune.",
  "aiDrafted": true,
  "requestId": "a9d667ae-e2ed-4678-9611-4f90ed9eef7a"
}
```

Trimite textul final către unul sau mai mulți influenceri alocați aceleiași campanii, cu limită de 50. API-ul validează toți destinatarii înainte de a scrie mesajele. Răspunde cu 201 și câte un mesaj per destinatar distinct. La reîncercare, folosește același `requestId` și același conținut pentru a primi aceleași mesaje. `requestId` este opțional.

### `GET /api/influencer/messages` și `GET /api/sponsor/messages`

Liste paginate. Influencerul vede mesajele primite și sponsorul pe cele trimise. `?campaignId=…` filtrează după o campanie accesibilă. Fiecare mesaj are `id`, `fromOrgId`, `toOrgId`, `campaignId`, `text`, `aiDrafted`, `readAt` și `createdAt`.

## Rapoarte și linkuri scurte

### `GET /r/:code`

Link public la rădăcina backendului. Răspunde cu 302 către destinația HTTP sau HTTPS salvată și incrementează contorul. Un link inexistent răspunde cu 404. Adresa de destinație se configurează cu `targetUrl` la crearea campaniei. În campanie, fiecare influencer vede `deliverables[].trackingLink` pentru locul său, cu `code`, `path`, `clicks`, `source` și `discountCode`. Sponsorul vede linkurile tuturor influencerilor din campania proprie. Dacă o campanie nu are o destinație validă, `trackingLink` este `null`.

### `POST /api/sponsor/campaigns/:id/reports`

Pune în coadă un raport pentru o postare din campania proprie. Răspunde cu 202 și identificatorul raportului. Câmpul `submissionId` poate lipsi când campania are o singură postare.

```json
{
  "submissionId": "507f1f77bcf86cd799439011",
  "requestId": "a9d667ae-e2ed-4678-9611-4f90ed9eef7a"
}
```

La reîncercare, folosește același `requestId` împreună cu același `submissionId`. Cererile pentru alt brand răspund cu 404. O campanie fără postări răspunde cu 409. Coada de rapoarte necesită Redis.

### `GET /api/sponsor/campaigns/:id/reports` și `GET /api/sponsor/reports/:id`

Lista este paginată. Pentru fiecare postare apar rapoarte automate programate la 24 de ore și la 7 zile de la `postedAt`. Generarea la cerere adaugă un raport cu `milestone: "MANUAL"`. Detaliul întoarce `data: null` până la starea `READY`. În caz de eșec, starea este `FAILED` și câmpul `error` conține mesajul.

Un raport gata păstrează o copie a cifrelor și a formulei. Câmpurile principale din `data` sunt următoarele.

- `metrics`, `history`, `capturedAt`, `asOf` și `source` pentru metrici, seria de vizualizări și termen. Cifrele indisponibile sunt `null`.
- `score.score`, `score.components` și `score.missing` pentru nota 0–10, greutățile folosite și componentele lipsă.
- `fee`, `adsBudget`, `cpm` și `ads` pentru comparația cu publicitatea. Toate sumele sunt în bani. Cu mai mulți influenceri, comparația folosește onorariul influencerului. Cu unul singur, folosește bugetul campaniei.
- `brief.requirements[].second`, `frameUrl` și `videoUrl` pentru dovezi. URL-urile către cadre și video sunt accesibile cu sesiunea sponsorului.
- `tracking` pentru clickurile cumulate până la `observedAt` și `sales` pentru cantitatea și suma asociate codului în intervalele de vânzări disponibile. `trafficEffect` apare când există măsurători la același stand înainte și după postare.
- `narrative` pentru rezumat, puncte forte, observații și recomandare, cu sursa `ai` sau `template`. Textul Gemini este verificat față de numerele furnizate de backend.

În modul `mock`, workerul creează snapshot-uri marcate `MOCK` în prima perioadă de șapte zile, la fiecare oră în primele 48 h și apoi la fiecare șase ore. Raportul folosește datele măsurate persistate dacă există la termen. Datele simulate sunt folosite ca alternativă în modul demo. Colectarea directă din TikTok vine în etapa de integrare live.

### `GET /api/public/sample-report`

Raport public pregătit pentru prezentare, cu `source: "MOCK"`. Funcționează și cu baza de date goală.

## Contact
### `POST /api/contact`
`{ "name": "Ana", "email": "ana@x.ro", "message": "minim 10 caractere" }` → 201. Limită: 5 pe oră per IP.

## Bază de date
Modelul de date: `docs/data-model.md`. Indexuri: `npm run db:indexes`.

## Conturi de test (`npm run seed`)
Seed-ul se poate rula oricând: șterge doar datele conturilor `@demo.brandscope.ro` și le recreează, cu date relative la ziua rulării.
Toate cifrele din seed sunt marcate `MOCK` (trafic: `SIMULATOR`), deci interfața scrie „date de exemplu”.

| Rol | Nume | Email | Parolă |
|---|---|---|---|
| Festival (OWNER) | Beach, Please! | `festival@demo.brandscope.ro` | `BEACH-DEMO-2026` |
| Festival (MEMBER, fără statistici) | Beach, Please! | `coleg.festival@demo.brandscope.ro` | `demo1234` |
| Sponsor | Cartofiseria | `cartofiseria@demo.brandscope.ro` | `demo1234` |
| Sponsor | Limonada Răcoare | `racoare@demo.brandscope.ro` | `demo1234` |
| Sponsor | Voltaj Energy | `voltaj@demo.brandscope.ro` | `demo1234` |
| Sponsor | Nisip & Val | `nisipval@demo.brandscope.ro` | `demo1234` |
| Sponsor | Ritm Audio | `ritm@demo.brandscope.ro` | `demo1234` |
| Sponsor | Brizo Gelato | `brizo@demo.brandscope.ro` | `demo1234` |
| Sponsor | Solar SPF | `solar@demo.brandscope.ro` | `demo1234` |
| Sponsor | Pixel Mobile | `pixel@demo.brandscope.ro` | `demo1234` |
| Influencer | Iulia SCS | `iulia@demo.brandscope.ro` | `demo1234` |
| Influencer | Andrei Drumeș | `andrei@demo.brandscope.ro` | `demo1234` |
| Influencer | Maria Soare | `maria@demo.brandscope.ro` | `demo1234` |
| Influencer | Tudor Bass | `tudor@demo.brandscope.ro` | `demo1234` |

Ce conține:
- 9 campanii, cu toate stările: 7 video-uri postate, 1 trimis la aprobare, 1 cu modificări cerute, 2 locuri neîncepute.
- **Campania pentru fluxul live:** „Weekendul final la Cartofiseria” (Iulia, 1 TikTok, cod `FINAL15`), fără video. Id-ul apare la sfârșitul seed-ului.
- **Scenariul Iulia SCS × Cartofiseria:** postare TikTok alaltăieri la 19:00 cu codul `BEACH20`. Trafic la stand: ~20/oră la 19:00, 35 la 20:00, 48 la 21:00, 60 la 22:00. Raport 24H cu efectul asupra traficului și vânzările cu cod.
- 7–8 zile de cifre (`metricSnapshots`, din oră în oră primele 48 h, apoi la 6 h). Pentru TikTok, `saves` e `null` (indisponibil, ca în API-ul real).
- 5 zile de trafic (12:00–24:00), 8 standuri, câte o înregistrare pe minut.
- Rapoarte 24H (și 7D pentru postarea de acum 8 zile), cu nota calculată de `core/utils/metrics.ts`. `rating`-ul influencerilor = media notelor.
- 2 PDF-uri de vânzări în `storage/sales-pdfs/demo-*.pdf` (format `ora | produs | cantitate | suma | cod`).
- Linkuri scurte (ex: `iulia-cartofiseria`, `iulia-final`) și 3 mesaje.
- Senzor de test: standul Cartofiseria, `X-Sensor-Key: senzor-cartofiseria-demo` (cheile celorlalte: `senzor-<cheie>-demo`).
