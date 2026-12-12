# BRANDSCOPE: API

Adresa de bază: `http://localhost:4000/api` (frontendul trece prin proxy-ul `/api` de pe `localhost:5173`).

## Convenții
- Răspuns reușit: `{ "data": ... }` (listele au și `meta: { page, limit, total, pages }`).
- Eroare: `{ "error": { "code", "message", "details?" } }`, mesaj în română, fără stack trace.
- Coduri de eroare: `VALIDATION_ERROR` (400, `details` = `[{ path, message }]`), `BAD_REQUEST` (400),
  `INVALID_TOKEN` (400, link din email expirat sau folosit), `UNAUTHORIZED` (401), `FORBIDDEN` / `EMAIL_NOT_VERIFIED` (403),
  `NOT_FOUND` (404), `CONFLICT` (409), `PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `SERVICE_UNAVAILABLE` (503), `INTERNAL_ERROR` (500).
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
Frontendul nu citește și nu salvează tokenul: trimite cererile cu `credentials: "include"` și browserul pune cookie-ul.
Pentru teste din linia de comandă merge și antetul `Authorization: Bearer <token>`.
Rutele protejate răspund **401** fără sesiune validă și **403** când tipul contului sau rolul nu au voie.

Sesiunea nu mai e acceptată (401) după: „Ieși din cont”, „Ieși de peste tot”, resetarea sau schimbarea parolei.
La **orice 401** pe o rută protejată, frontendul trimite utilizatorul la `/login`.

**Paginile pe care frontendul trebuie să le aibă** (linkurile din emailuri duc aici):

| Pagina | Ce face |
|---|---|
| `/verify-email?token=...` | trimite tokenul la `POST /api/auth/verify-email`; la 200 utilizatorul e logat |
| `/reset-password?token=...` | `POST /api/auth/reset-password/check`, apoi formularul de parolă nouă → `POST /api/auth/reset-password` |
| `/forgot-password` | formular cu emailul → `POST /api/auth/forgot-password` |
| `/login` | formularul de login (și link spre `/forgot-password`) |

Tokenul din URL se citește o dată și se trimite în **body** (niciodată în query la API). După folosire, scoate-l din bara de adrese (`history.replaceState`).

**Reguli pentru parolele noi** (sign-up, resetare, schimbare), de afișat lângă câmp:
minim **10 caractere**, maxim 72 de octeți (diacriticele ocupă câte 2), fără spații la început/sfârșit,
cel puțin 4 caractere diferite, nu o parolă foarte comună, nu conține partea din fața `@` a emailului.
Opțional (`PASSWORD_BREACH_CHECK=true`): nu apare în listele publice de parole furate.
Erorile vin ca 400 `VALIDATION_ERROR` cu `details: [{ path: "password" | "newPassword" | "currentPassword", message }]`.

**Limite** (răspuns 429 `RATE_LIMITED`, cu antetul `RateLimit` care spune când se poate reîncerca):
login 30 / 15 min per IP și **5 parole greșite / 15 min per IP + cont** (contul nu se blochează pentru alții);
sign-up 10 / oră per IP; emailuri (confirmare, resetare) 10 / oră per IP și 5 / oră per adresă;
linkuri din email 20 / 15 min per IP; schimbarea parolei 5 încercări greșite / 15 min per utilizator.

### `POST /api/auth/signup`
Doar sponsori (`BRAND`) și influenceri (`CREATOR`).
```json
{ "email": "marketing@cartofiseria.ro", "password": "minim 10 caractere", "type": "BRAND", "organizationName": "Cartofiseria", "niche": "food" }
```
- 201 `{ data: { message } }`. Trimite linkul `CLIENT_URL/verify-email?token=...` (24 h, o folosire).
  **Fără SMTP (doar în dezvoltare), linkul apare în consola serverului** (`SMTP neconfigurat: emailul nu a plecat`).
- **Același 201 și dacă emailul există deja** (nu dezvăluim cine are cont). Contul existent primește pe email
  fie un link nou de confirmare (dacă nu era confirmat), fie mesajul „Ai deja un cont” cu linkuri spre login și resetare.
  Frontendul arată mereu: „Verifică-ți emailul”.
- 400 `VALIDATION_ERROR` (ex: `type: "FESTIVAL"`, parolă slabă).

### `POST /api/auth/verify-email`
`{ "token": "..." }` → 200 cu același corp ca `/me` și cookie de sesiune (intră direct în cont).
400 `INVALID_TOKEN` dacă linkul a expirat sau a fost folosit (frontendul oferă „Retrimite linkul”).

### `POST /api/auth/resend-verification`
`{ "email": "..." }` → 200, mereu același mesaj (nu dezvăluie dacă emailul există). Invalidează linkul vechi.

### `POST /api/auth/login`
`{ "email": "...", "password": "..." }` (festivalul pune codul de acces la parolă).
- 200 cu corpul `/me` și cookie.
- 401 `UNAUTHORIZED` „Email sau parolă greșită.” (același mesaj și pentru email inexistent).
- 403 `EMAIL_NOT_VERIFIED` (doar cu parola corectă) → frontendul oferă „Retrimite linkul de confirmare”.
- 429 `RATE_LIMITED` după 5 parole greșite → frontendul arată mesajul și linkul „Ai uitat parola?”.

### `POST /api/auth/logout`
Închide sesiunea curentă (tokenul nu mai merge nici dacă a fost copiat) și șterge cookie-ul. 200, și fără sesiune.

### `POST /api/auth/logout-all` (autentificat)
Închide sesiunile de pe **toate** dispozitivele, inclusiv cea curentă. 200.

### `POST /api/auth/forgot-password`
`{ "email": "..." }` → 200, **mereu același mesaj**. Dacă există contul, trimite `CLIENT_URL/reset-password?token=...`
(valabil **60 de minute**, o folosire; un link nou îl anulează pe cel vechi).

### `POST /api/auth/reset-password/check`
`{ "token": "..." }` → 200 `{ data: { email: "ma*******@cartofiseria.ro" } }` dacă linkul e bun (arată formularul),
400 `INVALID_TOKEN` dacă nu (arată „Linkul a expirat” + buton spre `/forgot-password`).

### `POST /api/auth/reset-password`
`{ "token": "...", "password": "parola nouă" }` → 200 cu corpul `/me` și cookie (utilizatorul e logat direct).
- Toate celelalte sesiuni sunt închise; contul primește emailul „Parola a fost schimbată”.
- Confirmă și emailul, dacă nu era confirmat.
- 400 `VALIDATION_ERROR` pentru parolă slabă (linkul **rămâne valabil**, utilizatorul poate încerca altă parolă).
- 400 `INVALID_TOKEN` dacă linkul a expirat sau a fost folosit.

### `POST /api/auth/change-password` (autentificat)
`{ "currentPassword": "...", "newPassword": "..." }` → 200 cu corpul `/me` și **cookie nou** (dispozitivul curent rămâne logat).
- Celelalte dispozitive ies din cont; contul primește emailul „Parola a fost schimbată”.
- 400 `VALIDATION_ERROR` cu `path: "currentPassword"` dacă parola actuală e greșită,
  sau `path: "newPassword"` dacă parola nouă e slabă ori identică cu cea actuală.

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

## Campanii

**Doar brandul creează și gestionează campanii. Influencerul primește invitații și le acceptă sau le refuză.**
Rutele `/api/sponsor/...` cer un cont `BRAND`, rutele `/api/influencer/...` un cont `CREATOR`. O campanie la care nu ai acces răspunde 404.

### Formularul: aceleași id-uri peste tot

`GET /api/sponsor/campaigns/form` și `GET /api/influencer/campaigns/form` întorc **aceeași** definiție de formular.
Id-ul fiecărui câmp este, în același timp:
- numele inputului din formularul sponsorului;
- cheia din corpul `POST` / `PATCH`;
- cheia din răspunsul `GET` (la sponsor **și** la influencer);
- `details[].path` din erorile de validare: `deliverables.0.fee` → câmpul `fee` din primul element `deliverables[]`.

```json
{ "data": {
  "version": 1,
  "statuses": ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"],
  "sections": [
    { "id": "details", "label": "Despre campanie", "fields": [
      { "id": "title", "label": "Titlul campaniei", "type": "text", "required": true, "maxLength": 140,
        "visibleTo": ["BRAND", "CREATOR"], "editableIn": ["DRAFT"] }
    ] }
  ]
} }
```

| Câmp | Ce înseamnă |
|---|---|
| `type` | `text`, `textarea`, `url`, `datetime` (ISO 8601 cu fus orar), `money` (întreg în **bani**, `unit: "bani"`), `integer`, `select`, `list` |
| `options` / `optionsFrom` | opțiuni fixe, sau ruta de unde vin (ex. influencerii: `/api/sponsor/campaigns/options?type=CREATOR`) |
| `itemFields`, `minItems` | pentru `list`: câmpurile fiecărui element (`requirements[]`, `deliverables[]`, `deliverables[].slots[]`) |
| `visibleTo` | cine vede valoarea. Influencerul primește cheia și pentru câmpurile doar pentru brand (`budget`, `cpm`), cu valoarea `null` |
| `editableIn` | în ce stare a campaniei poate fi schimbat câmpul (`DRAFT` sau și `ACTIVE`) |

Secțiunile și câmpurile, în ordine: `details` (`title`, `product`, `description`, `festivalId`), `period` (`startsAt`, `endsAt`),
`promotion` (`discountCode`, `targetUrl`), `money` (`budget`, `cpm`), `brief` (`requirements[]`: `text`, `type`),
`influencers` (`deliverables[]`: `creatorId`, `slots[]` cu `platform` și `count`, `deadline`, `fee`, `expectedViews`).

### Stările

```
Campania:   DRAFT ──publicare──► ACTIVE ──endsAt trecut──► COMPLETED
              └──────────anulare───┴──► CANCELLED

Invitația:  DRAFT (în ciornă) ──publicare──► INVITED ──► ACCEPTED ──► (clipuri) ──► completedAt
                                               ├──► DECLINED (refuz, cu motiv)
                                               ├──► EXPIRED  (fără răspuns până la expiresAt)
                                               └──► REVOKED  (retrasă de brand sau campanie anulată)
            DECLINED / EXPIRED / REVOKED ──ofertă nouă──► INVITED
```

- O ciornă (`DRAFT`) e **invizibilă** pentru influenceri și nu trimite nimic. Se editează complet.
- La publicare, fiecare influencer primește **email** cu invitația. Are la dispoziție **72 de ore** (dar nu după termenul clipurilor): `expiresAt`.
- Bugetul trebuie să acopere onorariile invitațiilor `DRAFT` / `INVITED` / `ACCEPTED`. Refuzurile, expirările și retragerile eliberează bugetul.
- După publicare, **termenii acceptați nu se mai schimbă**: se poate doar mări `budget`, prelungi `endsAt` și ajusta `cpm`.
- O acceptare nu se poate retrage; pentru oprire, brandul anulează campania.
- Upload, trimitere și postare de clipuri: doar cu invitația `ACCEPTED` și campania `ACTIVE` (altfel 409).
- Un job verifică la fiecare minut: invitațiile cu `expiresAt` trecut devin `EXPIRED`, campaniile active cu `endsAt` trecut devin `COMPLETED`.
- Emailuri: invitație → influencer; acceptare / refuz → brand; retragere și anulare → influencerii implicați.
  Linkurile din emailuri: `CLIENT_URL/influencer/campaigns/:id` și `CLIENT_URL/sponsor/campaigns/:id`.

### Răspunsul: același format pentru sponsor și influencer

`GET /api/sponsor/campaigns/:id`, `GET /api/influencer/campaigns/:id` și toate rutele de mai jos care schimbă o campanie întorc același obiect, cu **aceleași chei, în aceeași ordine**:

```json
{ "data": {
  "id": "…", "status": "ACTIVE", "brandId": "…", "brandName": "Cartofiseria",
  "title": "…", "product": "…", "description": "…", "festivalId": "…", "festivalName": "Beach, Please!",
  "startsAt": "…", "endsAt": "…", "discountCode": "BEACH20", "targetUrl": "https://…",
  "budget": 120000, "cpm": 2500,
  "requirements": [{ "id": "r1", "type": "DISCOUNT_CODE", "text": "Arată codul pe ecran" }],
  "deliverables": [{
    "creatorId": "…",
    "slots": [{ "platform": "TIKTOK", "count": 1, "notStartedCount": 1, "videos": [] }],
    "deadline": "…", "fee": 100000, "expectedViews": 20000,
    "creatorName": "Iulia SCS", "status": "INVITED",
    "invitedAt": "…", "expiresAt": "…", "respondedAt": null, "declineReason": null, "completedAt": null,
    "history": [{ "type": "INVITED", "at": "…", "by": "BRAND", "reason": null, "fee": 100000, "deadline": "…" }],
    "trackingLink": null,
    "actions": ["REVOKE"]
  }],
  "summary": { "reservedBudget": 100000, "remainingBudget": 20000,
    "draft": 0, "invited": 1, "accepted": 0, "declined": 0, "expired": 0, "revoked": 0 },
  "publishedAt": "…", "completedAt": null, "cancelledAt": null, "cancelReason": null,
  "createdAt": "…", "updatedAt": "…",
  "permissions": { "actions": ["EDIT", "INVITE", "CANCEL"], "editableFields": ["endsAt", "budget", "cpm"] }
} }
```

- **Influencerul** vede doar propriul livrabil, iar `budget`, `cpm` și valorile din `summary` sunt `null`.
- `permissions.actions` (doar brandul): `EDIT`, `PUBLISH`, `INVITE`, `CANCEL`. `permissions.editableFields`: câmpurile permise acum la `PATCH`.
- `deliverables[].actions`: ce butoane să arate frontendul.
  - Brand: `REMOVE` (din ciornă), `REVOKE` (invitație fără răspuns), `REINVITE` (după refuz / expirare / retragere).
  - Influencer: `ACCEPT` și `DECLINE` (invitație valabilă), `UPLOAD` (după acceptare).
- `history`: evenimentele invitației (`INVITED`, `REINVITED`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `REVOKED`, `COMPLETED`), cu `by` = `BRAND`, `CREATOR` sau `SYSTEM`.
- `trackingLink` există doar după acceptare.
- Slot-uri și clipuri: un grup de locuri are `platform`, `count`, `notStartedCount` și `videos`. Fiecare video are `id`, `slotNumber`, `version`, `status` și `state`
  (`TO_APPROVE` la sponsor când `status` e `SENT`; `REPORT_READY` pentru o postare cu raport gata).

### Rute pentru brand

| Rută | Ce face |
|---|---|
| `GET /api/sponsor/campaigns?status=&page=&limit=` | Lista paginată (filtru opțional după stare) |
| `GET /api/sponsor/campaigns/options?type=CREATOR\|FESTIVAL` | Opțiunile pentru `creatorId` și `festivalId`: `id`, `type`, `name`, `niche` |
| `POST /api/sponsor/campaigns` | Creează. Corpul = câmpurile formularului + `publish` (implicit `true`; `false` = ciornă). 201 |
| `PATCH /api/sponsor/campaigns/:id` | Schimbă doar câmpurile trimise, dacă sunt în `permissions.editableFields`. Câmp nepermis → 400 cu `path` pe el |
| `POST /api/sponsor/campaigns/:id/publish` | Ciornă → activă; trimite invitațiile. Repetarea nu retrimite |
| `POST /api/sponsor/campaigns/:id/invitations` | Corpul = un element `deliverables[]`. Adaugă în ciornă sau invită într-o campanie activă; după refuz / expirare / retragere trimite o ofertă nouă. 201 |
| `DELETE /api/sponsor/campaigns/:id/invitations/:creatorId` | Scoate din ciornă sau retrage o invitație fără răspuns (`{ "reason": "…" }` opțional). Acceptările → 409 |
| `POST /api/sponsor/campaigns/:id/cancel` | Anulează (`{ "reason": "…" }` opțional). Invitațiile fără răspuns devin `REVOKED` |
| `PATCH /api/sponsor/campaigns/:id/cpm` | `{ "cpm": 1500 }` → `{ id, cpm }` (rămâne pentru compatibilitate; `PATCH` cu `cpm` face același lucru) |

Exemplu de creare:

```json
{
  "title": "Weekend la Cartofiseria",
  "product": "Cartofi cu parmezan",
  "description": "Ton vesel, filmat la stand.",
  "festivalId": "507f1f77bcf86cd799439012",
  "startsAt": "2027-07-01T00:00:00+03:00",
  "endsAt": "2027-07-15T23:59:00+03:00",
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
  }],
  "publish": false
}
```

- **Câmpurile necunoscute sunt refuzate** (400), de exemplu un `brandId` trimis din formular.
- Sumele sunt întregi, în bani. Datele au fus orar; API-ul le întoarce în UTC.
- Fără `startsAt` / `endsAt`: campania începe la publicare și se termină la ultimul termen al influencerilor.
- Fiecare influencer apare o dată; clipurile de pe aceeași platformă se grupează prin `count`. Platforme: `TIKTOK`, `INSTAGRAM`, `YOUTUBE`.
- Cerințele fără `id` primesc unul stabil. Tipuri: `SPOKEN`, `VISUAL`, `ON_SCREEN_TEXT`, `DISCOUNT_CODE`, `HASHTAG`, `OTHER`.
- La publicare și la invitare, termenul clipurilor trebuie să fie în viitor.

### `GET /api/sponsor/dashboard`

`campaigns`, `draftCampaigns`, `activeCampaigns`, `influencerCount` (influenceri care au **acceptat** cel puțin o campanie), `pendingInvitations`, `postedVideos` și până la cinci `recentReports` gata (`id`, `campaignId`, `milestone`, `score`, `createdAt`, `source`).

### Rute pentru influencer

| Rută | Ce face |
|---|---|
| `GET /api/influencer/campaigns?invitation=&status=&page=&limit=` | Campaniile în care e invitat (fără ciorne). `invitation`: `INVITED`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `REVOKED` |
| `GET /api/influencer/campaigns/:id` | Detaliul, cu aceleași chei ca la brand |
| `POST /api/influencer/campaigns/:id/accept` | Acceptă. 200 cu campania (primește `trackingLink`) |
| `POST /api/influencer/campaigns/:id/decline` | Refuză, `{ "reason": "…" }` opțional (max 500 de caractere) |

- Se răspunde o singură dată; repetarea aceluiași răspuns întoarce 200.
- 409 cu mesaj clar: „Ai răspuns deja la această invitație.”, „Invitația a expirat.”, „Invitația a fost retrasă.”, „Campania nu mai este activă.”

## Pagini de influencer

Rutele de mai jos cer un cont `CREATOR`.

### `GET /api/influencer/dashboard`

Pagina „Acasă” a influencerului. Primele patru câmpuri sunt pentru cele patru zone ale paginii:

| Câmp | Conținut |
|---|---|
| `calendar` | Evenimente ordonate după dată: `{ type, date, campaignId, title, brandName, invitation, campaignStatus }`. `type`: `CAMPAIGN_START`, `CAMPAIGN_END` (când se termină campania) sau `DEADLINE` (termenul clipurilor). `invitation`: `INVITED` sau `ACCEPTED`; campaniile refuzate nu apar. |
| `score` | Nota influencerului (0–10) = media notelor din rapoartele gata. `{ current, previous, change: { percent, direction }, history }`. `previous` = nota de acum 30 de zile; `change.percent` e variația procentuală (ex. `10.7`), `direction` e `UP`, `DOWN` sau `SAME` (`null` fără istoric de 30 de zile). `history` = `[{ at, score, reports }]`, media după fiecare raport, pentru grafic. |
| `earnings` | `{ currency: "RON", unit: "bani", last30Days, previous30Days, completedLast30Days, change }`. Onorariile livrabilelor terminate (`completedAt`) în ultimele 30 de zile, față de cele 30 de dinainte. Sumele sunt în bani: 360000 = 3.600 lei. |
| `pendingInvitations` | Câte invitații la campanii active așteaptă răspuns. |

Câmpurile de mai jos țin doar de campaniile **acceptate**:

| Câmp | Conținut |
|---|---|
| `earned` | Onorariile, în bani. Un onorariu se adună o dată când toate locurile din livrabil au clipuri postate. |
| `averageScore`, `scoreSources` | Media notelor din rapoartele gata pentru clipurile proprii și sursele lor. Fără note, media este `null`. |
| `scoreHistory` | Notele rapoartelor gata, în ordine cronologică: `{ campaignId, title, score, at }`. Gol dacă nu există rapoarte. |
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

Trimite `{ "campaignId": "…", "creatorId": "…", "instructions": "Propune o nouă colaborare." }`. Sponsorul alege un influencer alocat campaniei (altfel 404, pentru că mesajul nu ar putea fi trimis).
**Recolaborare:** ciorna folosește cel mai recent raport cu notă din *orice* campanie a brandului cu acel influencer. Într-o campanie nouă: „Ne-a făcut plăcere să lucrăm împreună la „X”, unde raportul a avut nota 9,3/10. Avem o campanie nouă, „Y”…”.
Flux: căutare sau recomandări → campanie nouă cu influencerul ales (`POST /api/sponsor/campaigns`) → `draft-invite` → editare → `POST /api/sponsor/messages`.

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

### `GET /api/sponsor/history`

Istoricul sponsorului: toate rapoartele gata (`READY`), din toate campaniile proprii, cele mai noi primele. Paginat (`?page&limit`), opțional `?campaignId=`.
Fiecare element are câmpurile din lista de rapoarte plus `campaignTitle`, `creatorName`, `platform`, `postedAt`, `views`, `adsLabel` (ex: „1,5x”), `source`, `pdfUrl` și `pdfReady`.

### `GET /api/sponsor/reports/:id/pdf`

Descarcă PDF-ul raportului (`Content-Disposition: attachment`, nume de forma `raport-<campanie>-24h-<id>.pdf`).
La prima cerere, Playwright deschide pagina de print și salvează `storage/reports/<id>.pdf` (~1 s); apoi fișierul se refolosește, pentru că cifrele raportului sunt înghețate. Două cereri simultane așteaptă aceeași generare.
- 404 pentru raportul altui brand, 401 fără sesiune, 409 dacă raportul nu e încă `READY`, 503 dacă nu există Chromium.

### Pagina de print (`/api/print/reports/:id?token=…`)

Folosită doar de Playwright. Tokenul e un JWT de **5 minute**, emis pentru un singur raport (`signPrintToken`); nu ține loc de sesiune.
- `GET /api/print/reports/:id?token=` → HTML minim cu aceleași date ca pagina interactivă: notă și componente (inclusiv cele lipsă), cifre („indisponibil” la `null`), grafic de vizualizări, comparația cu reclamele, checklist cu „▶ 0:12”, link/cod/vânzări, efectul asupra traficului cu avertismentul, concluzii. Eticheta „Date de exemplu” apare când `source` nu e `REAL`.
- `GET /api/print/reports/:id/data?token=` → aceleași date în JSON, pentru o pagină de print din frontend.
- 400 fără token, 403 token expirat, greșit sau pentru alt raport.

Când frontendul are pagina `/print/reports/:id`, setează în `.env`: `PDF_PRINT_URL=http://localhost:5173/print/reports/{id}?token={token}`; pagina citește datele din `/api/print/reports/:id/data?token=…`.
Chromium: `PLAYWRIGHT_CHROMIUM_PATH` sau, dacă e gol, căutat automat (Chromium-ul Playwright, apoi `/usr/bin/chromium-browser`, `chromium`, `google-chrome`, apoi orice Chromium din `~/.cache/ms-playwright`).

### `GET /api/public/sample-report`

Raport public pregătit pentru prezentare, cu `source: "MOCK"`. Funcționează și cu baza de date goală.

## Căutare și recomandări (sponsor)

### `GET /api/sponsor/search/influencers?q&niche&platform&minRating&minFollowers&page&limit`
Toți filtrii sunt opționali. `niche` fără diferență de majuscule, `platform` = `TIKTOK|INSTAGRAM|YOUTUBE`, `minRating` 0–10 (exclude influencerii fără notă), `minFollowers` se aplică celui mai mare cont (sau contului de pe `platform`). Parametru necunoscut → 400.
Ordine: nota descrescător (cei fără notă la final), apoi urmăritori. Paginat (`meta: { page, limit, total, pages }`).
Element: `{ id, name, niche, rating, accounts: [{ platform, handle, followers, source }], reach, collaboration }`.
`collaboration` = ce a făcut influencerul **cu brandul tău**: `{ campaigns, postedVideos, averageScore, last: { campaignId, campaignTitle, score, reportedAt, source } }` sau `null`.

### `GET /api/sponsor/campaigns/:id/recommendations`
Cel mult 5 candidați, aleși de cod din baza de date (fără cei deja alocați campaniei), cu `matchScore` 0–100:
nișă identică cu a brandului (30) sau apropiată (15), nota BRANDSCOPE (până la 25), nota colaborărilor anterioare cu brandul (până la 25), cont pe platformele campaniei (20), reach (până la 10).
Răspuns: `{ campaignId, source: "ai"|"template", platforms, candidates: [{ …câmpurile din căutare, matchScore, reasons: [...], why }] }`.
`reasons` sunt faptele calculate de cod; `why` e explicația Gemini (verificată: aceiași candidați, fără cifre noi) sau, fără Gemini, `reasons` lipite. 404 pentru campania altui brand.

## Vânzări (sponsor)

### `POST /api/sponsor/sales`
Multipart: câmpul `file` (PDF, max 10 MB) și opțional `standId`. Fără `standId`, se folosește standul brandului dacă are unul singur.
Format acceptat (text din PDF, nu scanat):
```
Data: 10.07.2026
19:00-20:00 | Cartofi mari | 14 | 350,00 | BEACH20
20:00 | Cartofi mici | 9 | 135,00 | -
```
- `-` = fără cod. O oră singură = interval de o oră. Ora e ora României.
- Orice linie care începe cu o oră dar nu respectă formatul → `status: "FAILED"` cu `error` (ex: „Linia 2 nu respectă formatul…”). Nu ghicim cifre.
- 201 → `{ id, standId, status: PROCESSED|FAILED, error, source: "MANUAL", totals: { lines, quantity, amount, codeUses, codeRevenue }, period }` (sumele în bani).
- 400 dacă fișierul nu e PDF (verificăm semnătura `%PDF-`), 413 peste 10 MB, 404 pentru standul altui brand.

### `GET /api/sponsor/sales`
Încărcările brandului, paginat, cele mai noi primele.

## Senzori (ESP32 sau simulator)

### `POST /api/sensors/:standId/counts`
Antet `X-Sensor-Key: <cheia standului>`. Corp strict, fără identificatori de dispozitiv:
```json
{ "counts": [{ "minute": "2026-12-12T10:19:00Z", "count": 7 }], "source": "ESP32" }
```
- 1–120 minute pe cerere; `source` e `ESP32` (implicit) sau `SIMULATOR`. Orice câmp în plus (ex: `mac`) → 400.
- Același minut retrimis se numără o singură dată. Minutele mai vechi de 24 h sau din viitor (> 2 min) sunt refuzate.
- 200 → `{ accepted, duplicates, rejected }`. 401 „Senzor neautorizat.” atât pentru cheie greșită, cât și pentru stand inexistent. Limită: 240 cereri/minut.

### Simulator: `npm run simulate`
Trimite, ca un ESP32, trafic pentru cele 8 standuri de demo (după `npm run seed`, cu serverul pornit): întâi ultimele 15 minute, apoi minutul încheiat, la fiecare minut.
Opțiuni: `--scale 10` (implicit; înmulțește traficul ca harta să se miște, `1` = ritmul din seed), `--boost cartofiseria` (trafic triplu la un stand, ca după o postare), `--once` (doar ultimele 15 minute), `--api http://…/api`.

## Timp real (socket.io)
Conectare la `http://localhost:4000` (path `/socket.io`), cu cookie-ul de sesiune sau `auth: { token }`. Fără sesiune → `connect_error` „UNAUTHORIZED”.
- Conturile de festival cu acces la statistici intră automat în camera festivalului.
- `socket.emit("stand:join", standId, (r) => r.ok)` — festivalul (cu statistici) pentru standurile lui, brandul pentru standurile proprii. `stand:leave` iese.
- `traffic:update` → `{ standId, points: [{ minute, count, estimate, source }] }`, la fiecare minut nou primit.
- `heatmap:update` → același obiect ca `GET /api/festival/live/heatmap`, cel mult o dată pe secundă.

## Festival
Toate rutele cer cont de festival (`401` fără sesiune, `403` pentru sponsor/influencer).
Cifrele (dashboard, live, sponsori, influenceri, rapoarte) cer și `canViewStats` → altfel 403 „Nu ai acces la statistici”.
Traficul e mereu o **estimare** din semnale WiFi/BLE; fiecare răspuns are `label` cu avertismentul. `DATA_MODE=real` folosește doar `ESP32`; `mock` și `SIMULATOR`.

### `GET /api/festival/dashboard`
`{ festival, sponsors, influencers, stands, posts, profit: { standFees, costs, profit }, traffic: { last24h, last15min, standsOnline, label }, recentReports }`.

### `GET /api/festival/live/heatmap`
Ultimele 15 minute, per stand: `{ standId, name, brandName, x, y, estimate, perHour, minutesWithData, sources, lastSeenAt, online, intensity }`. `x`, `y` sunt 0–1 pe harta festivalului; `intensity` 0–1 față de cel mai aglomerat stand.

### `GET /api/festival/live/traffic?from&to&bucket&standId`
Implicit ultimele 3 ore, `bucket` = 5 minute (1, 5, 15 sau 60), interval maxim 8 zile.
`{ from, to, bucketMinutes, label, stands: [{ standId, name, brandName, points: [{ at, estimate }] }], total: [{ at, estimate }] }`. 404 pentru standul altui festival.

### `GET /api/festival/sponsors`
Per stand: `{ standId, standName, brandId, brandName, x, y, fee, calibration, lastSeenAt, traffic24h, campaigns, posts, lastReport }`.

### `POST /api/festival/sponsors/:standId/reports`
Generează pe loc raportul de stand (`type: "STAND"`) și îl îngheață: trafic (total, medie pe oră, ora de vârf, pe zile, pe ore), postările brandului în festival cu vizualizări și trafic înainte/după, vânzări din PDF-uri.
201 → raportul cu `data` și `pdfUrl`. 404 pentru standul altui festival, 409 dacă standul nu are trafic, postări sau vânzări.

### `GET /api/festival/reports/:id` și `GET /api/festival/reports/:id/pdf`
Rapoartele de stand și rapoartele de campanie din festival. Festivalul vede cifrele, fără clipuri și cadre (`videoUrl: null`). PDF-ul se generează ca la sponsor (`raport-stand-<nume>-manual-<id>.pdf`). 404 pentru raportul altui festival.

### `GET /api/festival/influencers`
Postările din campaniile festivalului: `{ creatorName, creatorRating, brandName, campaignTitle, platform, url, postedAt, views, viewsSource, stand, trafficEffect }`. `trafficEffect` = media pe oră în ora dinainte față de cele 3 ore de după (`null` până trec 3 ore sau dacă lipsesc date).

### `GET /api/festival/account` și `PATCH /api/festival/account`
`{ id, name, startsAt, endsAt, costs }` (costuri în bani). Orice membru citește; doar OWNER modifică (altfel 403).

### `GET /api/festival/members` și `PATCH /api/festival/members/:id`
`:id` e id-ul din listă. Corp `{ "canViewStats": true }`. Doar OWNER; proprietarul nu poate fi modificat (409); membrul altui festival → 404.

## Contact
### `POST /api/contact`
`{ "name": "Ana", "email": "ana@x.ro", "message": "minim 10 caractere" }` → 201. Limită: 5 pe oră per IP.

## Bază de date
Modelul de date: `docs/data-model.md`. Indexuri: `npm run db:indexes`.

## Conturi de test (`npm run seed`)
Scenariul de prezentare, pas cu pas, și ce faci dacă ceva nu merge: `docs/demo.md`.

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
| Influencer (fără campanii) | Ioana Gustări | `ioana@demo.brandscope.ro` | `demo1234` |
| Influencer (fără campanii) | Bianca Glow | `bianca@demo.brandscope.ro` | `demo1234` |
| Influencer (fără campanii) | Radu Fit | `radu@demo.brandscope.ro` | `demo1234` |
| Influencer (fără campanii) | Vlad Gadget | `vlad@demo.brandscope.ro` | `demo1234` |

Ce conține:
- 9 campanii, cu toate stările: 7 video-uri postate, 1 trimis la aprobare, 1 cu modificări cerute, 2 locuri neîncepute.
- **Campania pentru fluxul live:** „Weekendul final la Cartofiseria” (Iulia, 1 TikTok, cod `FINAL15`), fără video. Id-ul apare la sfârșitul seed-ului.
- **Scenariul Iulia SCS × Cartofiseria:** postare TikTok alaltăieri la 19:00 cu codul `BEACH20`. Trafic la stand: ~20/oră la 19:00, 35 la 20:00, 48 la 21:00, 60 la 22:00. Raport 24H cu efectul asupra traficului și vânzările cu cod.
- 7–8 zile de cifre (`metricSnapshots`, din oră în oră primele 48 h, apoi la 6 h). Pentru TikTok, `saves` e `null` (indisponibil, ca în API-ul real).
- 5 zile de trafic (12:00–24:00), 8 standuri, câte o înregistrare pe minut.
- Rapoarte 24H (și 7D pentru postarea de acum 8 zile), cu nota calculată de `core/utils/metrics.ts`. `rating`-ul influencerilor = media notelor.
- 2 PDF-uri de vânzări în `storage/sales-pdfs/demo-*.pdf` (format `ora | produs | cantitate | suma | cod`).
- Linkuri scurte (ex: `iulia-cartofiseria`, `iulia-final`) și 3 mesaje.
- Senzor de test: standul Cartofiseria, `X-Sensor-Key: senzor-cartofiseria-demo` (cheile celorlalte: `senzor-<cheie>-demo`). Pentru trafic live acum: `npm run simulate`.
