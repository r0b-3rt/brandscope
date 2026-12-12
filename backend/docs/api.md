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
