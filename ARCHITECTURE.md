# Architecture Note — Ajaia Docs

## 1. Product & Engineering Priorities

Given the 4–6 hour timebox, I prioritized **depth on core collaborative workflows** (reliable rich-text editing, true server-enforced access control, clean file import/attachment handling, and zero-config persistence) over shallow real-time multi-cursor infrastructure.

Specifically, I chose to invest engineering effort in:
1. **Authoritative Server-Side Permissions**: Every read, edit, rename, share, export, and attachment endpoint evaluates ownership and `document_shares` roles (`owner`, `editor`, `viewer`) on the backend rather than hiding buttons only in the UI.
2. **Lossless Rich-Text Persistence**: Documents store TipTap's canonical Prosemirror JSON (`content_json`) alongside sanitized HTML (`content_html`) and indexed plain text (`plain_text`). This preserves heading levels, nested lists, and inline marks across reloads and enables deterministic Markdown export without fragile HTML regex scraping.
3. **Frictionless Reviewer Evaluation**: Seeded demo accounts (`Maya`, `Alex`, `Samira`) use real password hashing (`scrypt`) and HMAC-signed bearer tokens stored in `sessionStorage` so two browser tabs can act as two distinct users simultaneously without cookie collisions.

---

## 2. System Architecture

```
┌──────────────────────────────────────────────────────────┐
│  React + Vite + Tailwind CSS + TipTap Client (client/)   │
│  - LoginPage (demo quick sign-in + email/password auth)  │
│  - DashboardPage (All / Owned / Shared filters, search)  │
│  - EditorPage (TipTap canvas, autosave, Export, Share,   │
│    Attachments drawer)                                   │
└───────────────────────────┬──────────────────────────────┘
                            │ REST + Multipart JSON/Files
                            ▼
┌──────────────────────────────────────────────────────────┐
│  Express + TypeScript API Server (server/)               │
│  - /api/auth/*       (scrypt + HMAC-SHA256 bearer auth)  │
│  - /api/documents/*  (CRUD, import, export, shares,      │
│                       attachments)                       │
│  - Serves client/dist in production (single origin)      │
└───────────────────────────┬──────────────────────────────┘
                            │
              ┌─────────────┴──────────────┐
              ▼                            ▼
┌───────────────────────────┐  ┌───────────────────────────┐
│  SQLite (better-sqlite3)  │  │  Disk Attachment Store    │
│  - users                  │  │  DATA_DIR/uploads/<uuid>  │
│  - documents              │  └───────────────────────────┘
│  - document_shares        │
│  - attachments            │
└───────────────────────────┘
```

---

## 3. Key Technical Decisions & Tradeoffs

| Decision | Choice Made | Why & Tradeoff |
| --- | --- | --- |
| **Stack Split** | Vite + React (`client/`) & Express (`server/`) | Clear API boundaries and fast TypeScript builds. In production (`NODE_ENV=production`), Express serves `client/dist` so the entire app deploys as one container without CORS complexity. |
| **Persistence** | SQLite (`better-sqlite3`) + WAL mode | Zero external database setup for reviewers running locally or deploying via Docker. Tradeoff: requires a persistent volume on cloud platforms for multi-deploy durability (unlike managed Postgres). |
| **Rich-Text Editor** | TipTap (`StarterKit` + `Underline` + `Placeholder`) | Built on ProseMirror with clean JSON serialization and native keyboard shortcuts (`Cmd+B`, `Cmd+I`, `Cmd+U`, lists). Much cleaner and safer than raw `contentEditable` + `document.execCommand`. |
| **File Import** | `multer` (memory) + `marked` (`.md`) + `mammoth` (`.docx`) + `sanitize-html` | Converts uploaded files directly into sanitized HTML that TipTap hydrates into structured document nodes, then persists as TipTap JSON on first edit. Limited to `.txt`, `.md`, `.docx` (5 MB) to ensure predictable conversion fidelity. |
| **Sharing & Auth** | `scrypt` password hashes + HMAC-SHA256 signed tokens in `sessionStorage` | Avoids external OAuth dependencies while enforcing real server-side auth. Using `sessionStorage` instead of `localStorage` isolates sessions per browser tab so reviewers can demo two collaborators side-by-side. |
| **PDF Export** | Print CSS (`@media print`) + browser print dialog | Produces crisp vector PDFs without shipping Chromium/Puppeteer in the container (~400 MB image savings). |

---

## 4. Data Model Summary

- **`users`**: `id`, `name`, `email`, `password_hash`, `avatar_color`, `role_title`, `is_demo`, `created_at`
- **`documents`**: `id`, `title`, `content_json`, `content_html`, `plain_text`, `owner_id`, `source_type`, `source_filename`, `created_at`, `updated_at`
- **`document_shares`**: `id`, `document_id`, `user_id`, `role` (`'editor' | 'viewer'`), `granted_by`, `created_at`, unique `(document_id, user_id)`
- **`attachments`**: `id`, `document_id`, `uploaded_by`, `original_name`, `stored_name`, `mime_type`, `size_bytes`, `created_at`

Foreign keys and `ON DELETE CASCADE` ensure deleting a document automatically removes its share rows and triggers cleanup of attachment files from disk.
