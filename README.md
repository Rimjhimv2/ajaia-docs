# Ajaia Docs

A lightweight collaborative document workspace inspired by Google Docs, built with **React + Vite + TipTap**, **Express + TypeScript**, and **SQLite**.

> **GitHub Repository:** https://github.com/Rimjhimv2/ajaia-docs  
> **Live Deployment URL:** `<PASTE_YOUR_RENDER_OR_RAILWAY_URL_HERE>`  
> **Walkthrough Video URL:** See [`VIDEO_URL.txt`](./VIDEO_URL.txt)

---

## Implemented Capabilities

### 1. Document Creation & Rich-Text Editing
- Create blank documents from the workspace dashboard (`New Document`)
- Inline document renaming in both the editor header (`Enter` or blur) and the dashboard card menu
- Rich-text editing powered by **TipTap (ProseMirror)**:
  - **Bold**, **Italic**, **Underline**, **Inline Code**
  - **Paragraph**, **Heading 1**, **Heading 2**, **Heading 3**, **Blockquote**
  - **Bulleted lists** and **Numbered lists**
  - **Undo / Redo** and **Clear formatting**
- Automatic debounced saving (`800ms`) + manual **Save** button (`Ctrl/Cmd + S`) with live save status (`Saved`, `Unsaved changes`, `Saving changes...`)
- Word and character count footer

### 2. File Upload (Import + Document Attachments)
- **Import into a new editable document** (`Import File` modal):
  - **Supported import formats:** `.txt`, `.md`, `.docx`
  - **Max file size:** `5 MB`
  - `.txt` preserves paragraphs and line breaks; `.md` converts Markdown via `marked`; `.docx` converts Word formatting via `mammoth`; all imported HTML is sanitized server-side with `sanitize-html`.
- **Attach supporting files to a document** (`Attachments` drawer in the editor):
  - **Supported attachment formats:** `.txt`, `.md`, `.docx`, `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.csv`, `.json`
  - **Max file size:** `5 MB`
  - Owners and Editors can upload and delete attachments; Viewers can download attachments but cannot upload or delete them.

### 3. Role-Based Sharing & Access Control
- Clear ownership model: every document has a single `owner` and optional collaborator shares (`editor` or `viewer`).
- **Owner** can edit, rename, manage sharing (grant/change/revoke access), upload/delete attachments, and delete the document.
- **Editor** can edit content, rename, export, and upload/delete attachments, but cannot delete the document or alter sharing permissions.
- **Viewer** has read-only access: the TipTap canvas is locked (`editable: false`), the formatting toolbar is hidden, and write endpoints (`PATCH`, `DELETE`, attachment upload/delete) enforce `403 Forbidden` on the server.
- Dashboard visually separates **Owned by me** vs **Shared with me** with filter tabs (`All Documents`, `Owned by me`, `Shared with me`) and role badges (`Owned by you`, `Shared · Editor`, `Shared · Viewer`).

### 4. Stretch Features Included
- **Role-based sharing permissions** (`Owner` / `Editor` / `Viewer`)
- **Export to Markdown (`.md`)** via structured TipTap JSON-to-Markdown serialization
- **Print / Save as PDF** using a dedicated `@media print` document stylesheet

---

## Seeded Test Accounts

The database automatically seeds 3 workspace accounts and 3 sample documents on first startup:

| Name | Role | Email | Password |
| --- | --- | --- | --- |
| Maya Lin | Product Lead | `maya@ajaia.dev` | `ajaia-demo` |
| Alex Rivera | Staff Engineer | `alex@ajaia.dev` | `ajaia-demo` |
| Samira Patel | Design Ops | `sam@ajaia.dev` | `ajaia-demo` |

You can sign in with one click from the Login screen, switch demo accounts directly from the top-right user menu (including mid-document to test permission changes), or register a new account. Auth sessions are stored per browser tab (`sessionStorage`), allowing reviewers to test two users side-by-side in separate tabs.

---

## Local Setup & Run Instructions

### Prerequisites
- **Node.js 20+** (tested on Node `v24.10.0`) and **npm**

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Run in Development Mode (Hot Reload)
Starts both the Express API server (`http://localhost:3001`) and Vite React client (`http://localhost:5173`, proxying `/api/*` to `:3001`):
```bash
npm run dev
```
Open `http://localhost:5173`.

### 3. Build & Run in Production Mode (Single Server)
Builds the React frontend into `client/dist` and compiles the Express backend into `server/dist`, then serves both on `http://localhost:3001`:
```bash
npm run build
npm start
```

### 4. Run Automated Tests
Runs server integration tests (Vitest + Supertest against in-memory SQLite) and client unit tests (Vitest + React Testing Library):
```bash
npm test
```

---

## Deployment Guide (Render / Railway / Fly.io)

This repository includes a production `Dockerfile` and `render.yaml` that build both the client and server into a single deployable web service:

1. Push this directory to a Git repository (or deploy directly from source).
2. **Render**: Create a new **Blueprint** or **Web Service (Docker)** pointing to the repository. `render.yaml` configures `NODE_ENV=production`, `PORT=3001`, health check `/api/health`, and `SESSION_SECRET`.
   - *Note on free tier storage:* Render's free plan uses ephemeral storage (`/tmp/ajaia-docs-data`), so SQLite state resets on service sleep/redeploy. On Render paid plans, Railway, or Fly.io, mount a persistent volume at `/app/data` and set `DATA_DIR=/app/data`.
3. **Railway / Fly.io**: Deploy with the provided `Dockerfile` and attach a volume to `/app/data`.

---

## Project Status & Next Steps

### What Is Working End to End
- Account authentication, account registration, and 1-click demo user switching
- Document creation, inline renaming, rich-text formatting, autosave, manual save, and refresh persistence
- `.txt`, `.md`, and `.docx` import into editable documents with server-side HTML sanitization
- Document attachments upload, download, and deletion with file-type and size (`5 MB`) validation
- Owner / Editor / Viewer sharing workflows enforced by backend middleware and reflected in UI controls
- Markdown download and print-ready PDF export
- Automated backend API + frontend component test suites

### Intentionally Deprioritized
- Real-time multi-user CRDT/OT cursor sync (WebSockets/Yjs)
- Threaded inline comments and suggestion mode
- Version history snapshots

### What I Would Build Next (2–4 Hours)
1. **Version History Snapshots**: Record periodic snapshots in a `document_versions` table on manual saves/major edits so collaborators can inspect diffs and restore prior revisions.
2. **Live Presence & Sync Notifications**: Add lightweight Server-Sent Events (SSE) per document to broadcast active viewers and notify open tabs when another collaborator saves an update.
3. **Object Storage Adapter for Attachments**: Add an S3/R2 storage adapter alongside local disk storage for stateless horizontal scaling.
