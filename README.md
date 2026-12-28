# 🍌 Writing Palace

A single-user Japanese novel editor with vertical/horizontal writing, system dark mode, cloud autosave, local drafts, revision history and chapter TXT export.

## Deploy on Render

Create a Blueprint from this repository (render.yaml), or create a free Node web service with build command `npm install` and start command `npm start`.

Set these environment variables in Render:
- `DATABASE_URL`: your Neon PostgreSQL connection string (from the Neon dashboard, with SSL enabled).
- `PALACE_PASSWORD`: a strong unique password you choose.

Open the deployed URL. Browser login username: `writer`; password: your PALACE_PASSWORD. Use HTTPS. Never commit credentials to GitHub.

The database tables novels, chapters, revisions and settings must exist in the connected database. This project uses the existing Neon database. Revisions are created when a changed chapter is saved. Local drafts are stored in the browser and may be lost if browser data is cleared. This is a single-user editor; avoid simultaneous editing in multiple tabs or devices.

## Local development
Install Node.js 20+, run `npm install`, set the two environment variables, then `npm start`. Open http://localhost:3000.
