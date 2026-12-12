# BRANDSCOPE: API

Adresa de bază: `http://localhost:4000/api` (frontendul trece prin proxy-ul `/api` de pe `localhost:5173`).

## Convenții
- Răspuns reușit: `{ "data": ... }` (listele au și `meta: { page, limit, total, pages }`).
- Eroare: `{ "error": { "code", "message", "details?" } }`, mesaj în română, fără stack trace.
- Coduri de eroare: `VALIDATION_ERROR` (400, `details` = `[{ path, message }]`), `BAD_REQUEST` (400),
  `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409),
  `PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `SERVICE_UNAVAILABLE` (503), `INTERNAL_ERROR` (500).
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

## Bază de date
Modelul de date: `docs/data-model.md`. Indexuri: `npm run db:indexes`.

## Conturi de test
Încă nu există (vin la etapa 4, seed).
