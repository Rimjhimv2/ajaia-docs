# Walkthrough Video Script (3.5–4.5 Minutes)

Keep the browser open on the live deployed URL (or `http://localhost:3001`), signed out on `/login`, with a sample `.md` or `.docx` file and a sample `.txt`/`.pdf` attachment ready on your desktop.

## 0:00–0:40 — Problem Framing & Prioritization
- Introduce **Ajaia Docs**, a lightweight collaborative document workspace built with React + Vite + TipTap, Express + TypeScript, and SQLite.
- Explain your scoping decision: *"Instead of spreading thin across real-time CRDT cursors or comments, I prioritized rock-solid rich-text formatting, lossless TipTap JSON persistence, real server-enforced Owner/Editor/Viewer sharing, and practical `.txt`/`.md`/`.docx` file workflows."*

## 0:40–1:45 — End-to-End Flow: Auth, Dashboard & Rich-Text Editing
- Show `/login` with the 3 seeded team accounts (`Maya Lin`, `Alex Rivera`, `Samira Patel`). Click **Maya Lin** to sign in.
- Point out the dashboard tabs (**All Documents**, **Owned by me**, **Shared with me**) and the clear ownership vs shared role badges (`Owned by you`, `Shared · Viewer`).
- Click **New Document**, rename it inline (e.g., `"Launch Checklist"`), write a Heading (`H1`/`H2`), **bold** / *italic* / <u>underline</u> text, and a bulleted list.
- Show autosave / manual **Save**, refresh the browser page, and confirm everything reloads identically from SQLite.

## 1:45–2:30 — File Import, Attachments & Export
- Go back to the dashboard, click **Import File**, note the clearly stated `.txt`, `.md`, `.docx` (5 MB max) rule, and import a `.md` or `.docx` file to show it converted straight into an editable document.
- Open the **Attachments** drawer, upload a supporting file (e.g., `.txt` or `.pdf`), and demonstrate **Export → Download Markdown (.md)** (and mention **Print / Save as PDF**).

## 2:30–3:20 — Role-Based Sharing & Server Enforcement
- Click **Share**, add **Samira Patel (`sam@ajaia.dev`)** as **Viewer** (and show how **Owner** can toggle `Editor` / `Viewer` or revoke access).
- Open the top-right **User Menu** and switch to **Samira Patel** right on the open document:
  - Point out the read-only banner (`Shared by Maya Lin · Read-only Viewer`), locked canvas, hidden formatting toolbar, and read-only Attachments drawer (download allowed, upload/delete disabled).
- Switch to **Alex Rivera** on `"Q1 Product Collaboration Spec"` to show **Editor** access works while Owner-only share management stays restricted.

## 3:20–4:15 — Architecture, Tradeoffs & AI-Native Workflow
- Briefly highlight architecture: separated `client/` and `server/` built into a single Express service in production, TipTap JSON + sanitized HTML storage, `scrypt` + HMAC auth in `sessionStorage` so two tabs can simulate two users simultaneously.
- Explain AI usage: used AI to accelerate TypeScript scaffolding, file parsing, and test coverage, **but actively steered and corrected it** — e.g., catching TipTap's `setEditable` firing false dirty state on load, fixing a `403` autosave race condition when hot-switching accounts in the browser, and choosing `sessionStorage` + print CSS over brittle localStorage/Puppeteer setups.
- Mention what you intentionally deprioritized (live WebSocket cursors, comments, version history) and what you'd tackle next.
