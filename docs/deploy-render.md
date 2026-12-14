# Backend-ul pe Render (pas cu pas)

Frontendul stă pe **Vercel**. Backend-ul trebuie să ruleze **permanent** (analiza AI în fundal, rapoartele automate,
PDF-urile, verificarea campaniilor, socket.io), deci stă pe **Render**. Baza de date rămâne pe **MongoDB Atlas**.

```
browser ──► Vercel (frontend) ──/api, /r──► Render: brandscope-api (Docker) ──► MongoDB Atlas
                                                     │
                                                     └──► Render: brandscope-redis (Key Value, cozi)
```

Tot ce trebuie e în repo: `render.yaml` (rădăcină) și `backend/Dockerfile`.

## Costuri
- `brandscope-api`: planul **Starter** (plătit). Planul gratuit nu are disc pentru fișiere și se oprește după inactivitate, ceea ce oprește analiza AI și rapoartele.
- `brandscope-redis`: planul **gratuit** e suficient (cozile se refac din MongoDB dacă Redis repornește).
- Prețurile actuale: render.com/pricing.

## 1. Contul și Blueprint-ul (5 minute)
1. Intră pe **render.com** → **Get Started** → **Sign in with GitHub**.
2. Când îți cere acces la repository-uri, alege **Only select repositories** → `brandscope` → **Install**.
   (Dacă repo-ul e al altcuiva, proprietarul trebuie să-ți dea acces sau să facă el pasul ăsta.)
3. În dashboard: **New +** → **Blueprint**.
4. Alege repo-ul `brandscope`, branch `main`. Render găsește `render.yaml` și arată:
   `brandscope-api` (Web Service) și `brandscope-redis` (Key Value).
5. Îți cere valorile marcate „sync: false”. Le copiezi din `backend/.env` de pe calculatorul tău:

| Cheie | Ce pui |
|---|---|
| `CLIENT_URL` | adresa site-ului de pe Vercel, ex. `https://brandscope.vercel.app` (fără `/` la final) |
| `MONGO_URI` | linkul Atlas, la fel ca în `.env` |
| `JWT_SECRET` | la fel ca în `.env` (64 de caractere hex) |
| `TOKEN_ENCRYPTION_KEY` | la fel ca în `.env` (64 de caractere hex, diferit de JWT_SECRET) |
| `SMTP_USER` | `brandscope2026@gmail.com` (sau contul Gmail folosit) |
| `SMTP_PASS` | parola de aplicație Gmail (16 caractere) |
| `MAIL_FROM` | `BrandScope <brandscope2026@gmail.com>` |
| `GEMINI_API_KEY` | cheia din AI Studio (analiza clipurilor) |
| `ANTHROPIC_API_KEY` | cheia din console.anthropic.com (editarea video cu AI) |

6. **Apply**. Prima construire durează ~5–10 minute (instalează FFmpeg și Chromium).

## 2. MongoDB Atlas: permite conexiunea de pe Render
Render nu are IP fix pe planurile de bază.
Atlas → **Security → Network Access** → **+ Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`) → **Confirm**.
Protecția rămâne userul cu parolă puternică și drepturi doar de citire/scriere.

## 3. Verifică
- Verificarea platformei folosește `/api/health/live` (200 cât procesul trăiește).
- Render → `brandscope-api` → sus e adresa, ex. `https://brandscope-api.onrender.com`.
- Deschide `https://<adresa>/api/health`. Trebuie să vezi `"mongo":"up"` și `"redis":"up"`.
- Dacă nu: Render → `brandscope-api` → **Logs**. Mesajele sunt în română (ex. ce variabilă lipsește).

## 4. Leagă Vercel de Render
În `vercel.json`, `/api` și `/r` trebuie să meargă la adresa Render (în locul backend-ului serverless).
Dă adresa Render celui care se ocupă de cod; după push, Vercel se redeployează singur.

## 5. Date de demo (opțional)
Baza e aceeași (Atlas), deci conturile de demo merg deja. Pentru a le reface: local, `npm run seed` din `backend/`.

## Probleme frecvente
| Simptom | Cauză |
|---|---|
| Build eșuat la `npm ci` | `package-lock.json` nu e la zi: `npm install` local și push |
| `Configurație invalidă în backend/.env` în Logs | o variabilă lipsă sau greșită; mesajul spune care |
| `mongo: down` | Atlas nu permite IP-ul (pasul 2) sau `MONGO_URI` greșit |
| Login merge, dar ieși din cont imediat | `CLIENT_URL` greșit sau `/api` nu trece prin Vercel |
| PDF: 503 | Chromium lipsește (imaginea nu e construită din `backend/Dockerfile`) |
