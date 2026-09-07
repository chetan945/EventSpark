# EventSpark — Local + Vercel Setup

## Local development

1. Install Node.js 22.x.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in the required values.
4. Run `npm start`.
5. Open `http://localhost:4000`.

The local database is `eventspark.db`. It is created automatically from the schema and seed catalog. It is ignored by Git.

## Vercel production database

This version no longer uses `better-sqlite3` on Vercel. In production, EventSpark uses Turso/libSQL over HTTPS so users, tickets, payments, events and check-ins persist outside the Vercel function filesystem.

Create a Turso database and obtain:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`

Then add them to Vercel Project Settings → Environment Variables.

Also add:

- `JWT_SECRET`
- `ADMIN_JWT_SECRET`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `EMAIL_USER`
- `EMAIL_PASS`
- `CONTACT_RECEIVER`

Optional:

- `FRONTEND_ORIGIN=https://your-project.vercel.app`
- SMTP variables from `.env.example`

The database schema and the 12-event seed catalog are initialized automatically on the first API invocation.

## Admin login

For a local database, run:

`npm run seed-admin -- <username> <password>`

For the Turso production database, first configure the Turso variables locally (or pull the Vercel environment variables), then run the same command. It writes the admin user into the same Turso database.

## Deploy from GitHub / VS Code

1. Open this project folder in VS Code.
2. In the VS Code terminal run:

```bash
npm install
git init
git add .
git commit -m "Prepare EventSpark for Vercel"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

3. Import the GitHub repository into Vercel.
4. Add the environment variables listed above.
5. Deploy.

Vercel detects the Express app from `server.js`. Static frontend files live under `public/` so Vercel can serve them through its CDN.

## Important

- Never commit `.env`, Razorpay secrets, JWT secrets, SMTP passwords, or `eventspark.db`.
- Do not use GitHub Pages for this project; EventSpark needs its Express backend and database.
- Use the Vercel deployment URL for testing. The ticket purchase endpoints require login.
