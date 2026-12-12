# BRANDSCOPE: modelul de date (MongoDB)

Toate modelele sunt în `src/modules/*/*.model.ts` și exportate din `src/models/index.ts`.
Legături prin `ObjectId`. `influencer` = organizație `CREATOR`, `sponsor` = organizație `BRAND`.

**Reguli comune**
- Bani: numere întregi, în **bani** (subunitate). 1 leu = 100. Validat în schemă.
- Date: salvate în UTC, afișate în `Europe/Bucharest`.
- `source` pe orice cifră: `REAL`, `MOCK`, `MANUAL` (senzori: `ESP32`, `SIMULATOR`). `null` = indisponibil, niciodată inventat.
- În JSON: `id` în loc de `_id`, fără `__v`. Câmpurile secrete (`passwordHash`, `sensorKeyHash`, `accessTokenEnc`, `refreshTokenEnc`) au `select: false` și nu apar niciodată în răspunsuri.
- Indexuri: în dezvoltare se creează la pornire; oricând cu `npm run db:indexes` (le și șterge pe cele vechi).

```
users ──< memberships >── organizations (FESTIVAL | BRAND | CREATOR)
                               │
   BRAND ──< campaigns >── FESTIVAL           campaigns.deliverables[].creatorId → CREATOR
                 │
                 ├──< submissions (o versiune per upload) ──< metricSnapshots
                 ├──< trackingLinks (per influencer)
                 └──< reports (CAMPAIGN)
   FESTIVAL ──< stands >── BRAND
                 ├──< sensorCounts (pe minut)
                 ├──< salesUploads
                 └──< reports (STAND)
```

## Conturi

### `users`
| Câmp | Tip | Note |
|---|---|---|
| email | string | **unic**, lowercase |
| passwordHash | string | bcrypt, `select: false` |
| emailVerified | bool | implicit `false` (festivalul se creează direct `true`) |
| sessionVersion | int | implicit 0; intră în fiecare sesiune. Crește la resetarea/schimbarea parolei și la „ieși de peste tot” → sesiunile vechi nu mai merg |
| passwordChangedAt | Date \| null | |

### `organizations`
| Câmp | Tip | Note |
|---|---|---|
| type | `FESTIVAL` \| `BRAND` \| `CREATOR` | |
| name | string | |
| niche | string \| null | ex. „food”, „lifestyle” (căutare) |
| rating | 0–10 \| null | media notelor din rapoarte; null = „fără notă” |
| startsAt, endsAt | Date \| null | doar festival; `endsAt ≥ startsAt` |
| costs | int (bani) | doar festival; profit = taxe standuri − costuri |

Indexuri: `(type, niche)`, `(type, rating desc)`.

### `memberships`
`userId`, `organizationId`, `role` (`OWNER` \| `MEMBER`), `canViewStats` (implicit `true`).
Index **unic** `(userId, organizationId)`; `organizationId`.

### `emailTokens`
`userId`, `purpose` (`VERIFY_EMAIL` 24 h \| `RESET_PASSWORD` 60 min), `tokenHash` (**unic**, sha256 al tokenului din link), `expiresAt`.
Index **TTL** pe `expiresAt`: MongoDB șterge singur tokenurile expirate. La folosire documentul se șterge (o singură folosire); un token nou cu același scop îl anulează pe cel vechi.

### `revokedSessions`
`_id` = id-ul sesiunii (`jti` din JWT), `expiresAt` (TTL). Sesiuni închise cu „Ieși din cont” înainte să expire.

### `rateLimits`
`_id` = limitator + cheie (IP, IP + email, utilizator), `hits`, `expiresAt` (TTL). Contoarele limitatoarelor, comune pentru toate instanțele serverului.

## Campanii și video

### `campaigns`
Doar brandul creează campanii; fiecare influencer invitat are un element în `deliverables[]` (o invitație).
Id-urile câmpurilor sunt aceleași ca în formular (`GET /api/sponsor/campaigns/form`, definit în `campaigns/campaignForm.ts`).

| Câmp | Tip | Note |
|---|---|---|
| brandId | → organizations (BRAND) | |
| festivalId | → organizations (FESTIVAL) \| null | |
| title, product | string | |
| description | string \| null | detalii pentru influencer (max 4000) |
| startsAt, endsAt | Date \| null | perioada campaniei (calendar); `endsAt ≥ startsAt`. La publicare: implicit acum / ultimul termen |
| discountCode | string \| null | uppercase |
| targetUrl | string \| null | unde duce `/r/:code` |
| budget | int (bani) | acoperă onorariile livrabilelor `DRAFT` / `INVITED` / `ACCEPTED` |
| cpm | int (bani) | cost la 1000 de afișări, ≥ 1 |
| requirements[] | `{ id, text, type }` | `type`: `SPOKEN`, `VISUAL`, `ON_SCREEN_TEXT`, `DISCOUNT_CODE`, `HASHTAG`, `OTHER`; `id` unic în campanie |
| deliverables[] | vezi mai jos | un influencer o singură dată |
| status | `DRAFT` \| `ACTIVE` \| `COMPLETED` \| `CANCELLED` | `DRAFT` e invizibilă pentru influenceri |
| publishedAt, completedAt, cancelledAt | Date \| null | momentele schimbării de stare |
| cancelReason | string \| null | |

**`deliverables[]`** (invitația unui influencer):

| Câmp | Tip | Note |
|---|---|---|
| creatorId | → organizations (CREATOR) | |
| slots[] | `{ platform, count }` | cel puțin unul; o platformă o singură dată |
| deadline | Date | termenul clipurilor |
| fee | int (bani) | onorariul |
| expectedViews | int ≥ 1 | ținta de vizualizări |
| status | `DRAFT` \| `INVITED` \| `ACCEPTED` \| `DECLINED` \| `EXPIRED` \| `REVOKED` | lipsă (date vechi) = `ACCEPTED` |
| invitedAt | Date \| null | la publicare / invitare / ofertă nouă |
| expiresAt | Date \| null | `min(invitedAt + 72 h, deadline)`; după, `EXPIRED` |
| respondedAt | Date \| null | acceptare sau refuz |
| declineReason | string \| null | |
| completedAt | Date \| null | data ultimei postări cerute; onorariul e câștigat atunci |
| history[] | `{ type, at, by, reason, fee, deadline }` | `type`: `INVITED`, `REINVITED`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `REVOKED`, `COMPLETED`; `by`: `BRAND`, `CREATOR`, `SYSTEM` |

Indexuri: `(brandId, createdAt desc)`, `festivalId`, `(deliverables.creatorId, endsAt)`,
`(status, deliverables.status, deliverables.expiresAt)` și `(status, endsAt)` pentru jobul care expiră invitațiile și încheie campaniile.

### `submissions`
| Câmp | Tip | Note |
|---|---|---|
| campaignId, creatorId | ObjectId | |
| platform | `TIKTOK` \| `INSTAGRAM` \| `YOUTUBE` | |
| slotNumber | int ≥ 1 | locul clipului în platforma livrabilului. Pentru documentele vechi se folosește 1. |
| version | int ≥ 1 | număr unic în campanie pentru același influencer și aceeași platformă. O versiune nouă primește propriul document. |
| video | `{ path, previewPath, hash, durationSec }` | sha256; maxim 180 s |
| status | vezi mai jos | |
| analysis | `{ requirements[{requirementId, passed, second, evidence, framePath}], highlights[{second, text}], summary, source, model, analyzedAt, error }` \| null | `source`: `AI`, `SAVED` (plasa de siguranță v1/v2), `TEMPLATE`, `MOCK` (seed). Toate secundele între 0 și `durationSec` (validat). |
| score | 0–10 \| null | |
| sponsorDecision | `{ decision: APPROVED \| CHANGES_REQUESTED, message, at }` \| null | |
| postLinks[] | `{ url, externalId, postedAt }` | |
| reportsScheduledAt | Date \| null | intern, setat după programarea rapoartelor automate |

Stări: `UPLOADED → ANALYZING → ANALYZED` (sau `ANALYSIS_FAILED`) `→ SENT → APPROVED` sau `CHANGES_REQUESTED`, apoi `APPROVED → POSTED`.

`video.previewPath` indică MP4-ul pregătit pentru redare. `analysisAttemptId` este intern și leagă publicarea rezultatului de tentativa curentă a workerului.

Indexuri: **unic** `(campaignId, creatorId, platform, version)`, **unic parțial** `(campaignId, creatorId, platform, slotNumber)` pentru stările `SENT`, `APPROVED` și `POSTED`, `(creatorId, createdAt desc)`, `video.hash`, `status`.

### `connectedAccounts`
`organizationId`, `platform`, `externalId`, `handle`, `followers`, `accessTokenEnc`, `refreshTokenEnc` (AES-256-GCM cu `TOKEN_ENCRYPTION_KEY`, `select: false`), `expiresAt`, `source`.
Indexuri: **unic** `(organizationId, platform)`, `(platform, followers desc)`.

### `metricSnapshots`
`submissionId`, `platform`, `capturedAt`, `views` (obligatoriu), `likes`, `comments`, `shares`, `saves` (`null` = indisponibil; TikTok Display API nu dă salvări), `source`. `sentimentPositive` este opțional și folosit doar din snapshot-uri `MANUAL` sau `MOCK`.
Index: `(submissionId, capturedAt)`.

## Rapoarte și vânzări

### `reports`
| Câmp | Tip | Note |
|---|---|---|
| type | `CAMPAIGN` \| `STAND` | CAMPAIGN cere `campaignId`, STAND cere `standId` |
| campaignId, submissionId, standId | ObjectId \| null | |
| brandId, festivalId | ObjectId \| null | copiate pentru verificarea accesului |
| creatorId | ObjectId \| null | influencerul postării; pentru nota lui și graficul notei |
| milestone | `24H` \| `7D` \| `MANUAL` | |
| scheduledFor | Date \| null | termenul până la care raportul folosește snapshot-urile |
| data | obiect | cifrele înghețate; aceleași pentru pagină și PDF |
| score | 0–10 \| null | calculată în cod |
| pdfPath | string \| null | |
| status | `PENDING` \| `GENERATING` \| `READY` \| `FAILED` | + `error` |

Indexuri: `(brandId|festivalId|campaignId|standId, createdAt desc)`, `(type, status, scheduledFor)`; **unic parțial** `(submissionId, milestone)` doar pentru `24H`/`7D` (un singur raport automat per postare; `MANUAL` oricâte).

### `salesUploads`
`brandId`, `standId`, `filePath`, `status` (`PENDING` \| `PROCESSED` \| `FAILED`), `error`, `source` (`MANUAL` sau `MOCK`), `entries[{ from, to, product, quantity, amount (bani), discountCode }]`.
Indexuri: `(brandId, createdAt desc)`, `standId`.

### `trackingLinks`
`code` (**unic**, 4–32 caractere `A-Z a-z 0-9 _ -`), `campaignId`, `creatorId`, `targetUrl` (doar `http(s)://`), `discountCode`, `clicks`, `source`.
Index: `(campaignId, creatorId)`.

## Festival și Live

### `stands`
`festivalId`, `brandId`, `name`, `x`, `y` (0–1 pe hartă), `fee` (bani), `sensorKeyHash` (bcrypt al `X-Sensor-Key`, `select: false`), `calibration` (factor din numărătoare manuală, implicit 1), `lastSeenAt`.
Indexuri: `festivalId`, `brandId`.

### `sensorCounts`
`standId`, `minute` (tăiat automat la începutul minutului, UTC), `count` (int ≥ 0), `source` (`ESP32` \| `SIMULATOR`). Fără adrese MAC.
Indexuri: **unic** `(standId, minute, source)` (aceeași minută se numără o dată), `minute`.

## Mesaje

### `messages`
`fromOrgId`, `toOrgId`, `campaignId`, `text`, `aiDrafted`, `readAt`.
Indexuri: `(toOrgId, createdAt desc)`, `(fromOrgId, createdAt desc)`.

### `contactMessages`
`name`, `email`, `message`, `createdAt`.

## Formule (`src/core/utils/metrics.ts`)
- **Nota 0–10:** 25% brief (cerințe trecute / total), 25% views (min(views / expectedViews, 1)),
  20% engagement (min(rată / 0,08; 1)), 20% cost față de reclame (min(raport / 2; 1)), 10% sentiment (procent pozitiv).
  Componentele lipsă își împart greutatea proporțional; `computeScore` întoarce și lista `missing`, de spus în raport.
- **Engagement:** (like + comentarii + share + salvări) / views, doar din ce se știe (salvările lipsă nu se adună).
- **Reclame:** `buget / CPM × 1000` = views din reclame; `views reale / views din reclame` = „2,1x” (`formatMultiplier`). Cu mai mulți influenceri, bugetul e `fee`-ul fiecăruia.
- **Efectul clipului:** trafic pe oră în cele 60 de minute dinainte de postare față de media pe oră din cele 3 ore de după, × `calibration`. Textul: „Clipul poate să fi contribuit, alături de alți factori.”
- **Profit festival:** suma `fee` a standurilor − `costs`.
