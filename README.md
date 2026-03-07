# NYC Housing Finder

Search real NYC affordable housing listings by borough, zip code, bedroom count, and income tier — backed by live city data.

**Live demo:** [web-production-20c6.up.railway.app](https://web-production-20c6.up.railway.app)

---

## Screenshot

<!-- Add screenshots here -->
> <img width="2704" height="1696" alt="Image 3-7-26 at 12 49 AM" src="https://github.com/user-attachments/assets/90b5f944-6294-4f8d-8e87-8739fa048c58" />
<img width="2704" height="1696" alt="Image 3-7-26 at 12 48 AM" src="https://github.com/user-attachments/assets/5f319185-8c1f-4999-aac1-d899bad9a6a4" />
<img width="2704" height="1696" alt="Image 3-7-26 at 12 47 AM" src="https://github.com/user-attachments/assets/1d3a67f9-f2ce-490a-a412-afc5d985335d" />


---

## What it does

- **Search affordable listings** filtered by borough, zip code, bedroom count, and AMI income tier (0–30% up to 81–120%)
- **Detail modal** on each result shows full unit breakdown, income tiers, and a Google Maps link for the address
- **NYC Housing Connect deep-link** from every listing so users can jump straight to the official application
- **Notify Me form** — users can submit their contact info against a listing; requests are stored in Supabase for follow-up
- **Auth (signup / login)** via Supabase with a personal dashboard view
- **Rate limiting** on the search endpoint (60 requests per 15 minutes per IP) and **in-memory caching** with 5-minute TTL — stale cache is served as a fallback if the upstream API goes down

---

## Tech stack

| Layer      | Choice                                              |
|------------|-----------------------------------------------------|
| Frontend   | Vanilla HTML, CSS, JavaScript — no framework        |
| Backend    | Node.js + Express 5                                 |
| Database   | Supabase (PostgreSQL) — auth + notifications table  |
| API        | NYC Open Data — Affordable Housing Production dataset |
| Deployment | Railway                                             |

---

## Run locally

**Prerequisites:** Node.js 18+

```bash
# 1. Clone the repo
git clone https://github.com/drevonbullock/nyc-housing-finder.git
cd nyc-housing-finder

# 2. Install dependencies
npm install

# 3. Create your .env file (see section below)
cp backend/.env.example backend/.env
# or create backend/.env manually

# 4. Set up the Supabase notifications table
# Run the SQL in the comment block at the top of backend/routes/notify.js
# in your Supabase project's SQL editor

# 5. Start the server
node backend/server.js

# 6. Open the app
# http://localhost:3000
```

---

## Environment variables

Create a file at `backend/.env`:

```env
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
NYC_OPEN_DATA_TOKEN=
PORT=3000
```

| Variable               | Required | Where to get it                                                                 |
|------------------------|----------|---------------------------------------------------------------------------------|
| `SUPABASE_URL`         | Yes      | Supabase dashboard → Project Settings → API → Project URL                      |
| `SUPABASE_SERVICE_KEY` | Yes      | Supabase dashboard → Project Settings → API → `service_role` secret key        |
| `NYC_OPEN_DATA_TOKEN`  | No       | [data.cityofnewyork.us](https://data.cityofnewyork.us) — create a free app token to raise rate limits |
| `PORT`                 | No       | Defaults to `3000`                                                              |

> **Note:** `SUPABASE_SERVICE_KEY` is a privileged key — it's only used server-side and must never be sent to the browser.

On Railway, set these under **Variables** in your service settings. `NODE_ENV=production` tells the app to skip loading `.env` from disk.

---

## What I built / learned

This project was built to validate a complete full-stack system end to end — not just "does it run," but does it hold up as a real product.

A few things I worked through:

- **Real external API integration** — the NYC Open Data dataset has inconsistent field names, borough casing quirks, and duplicate building IDs. The search route normalizes all of that and deduplicates before returning results.
- **Caching without a cache layer** — no Redis. A plain in-memory `Map` with TTL and a stale-cache fallback handles the NYC Open Data rate limits fine at this scale.
- **Auth without overbuilding it** — Supabase handles the session/token complexity. I wire in the `access_token` on the frontend, store it in `sessionStorage`, and the backend uses the service key for protected inserts. Simple and correct.
- **No framework on the frontend** — forced me to write clean, direct DOM code. The listing modal, form validation, and word-cycling animation are all vanilla JS. It's faster to ship this way for a project of this size than pulling in React.
- **Deploying on Railway** — environment variables, `NODE_ENV` handling, and making Express serve the static frontend from the same origin so there are no CORS issues in production.

The goal was a working, deployable product — not a tutorial or a showcase of libraries.
