# Submission Checklist — Ajaia Docs

## Included Deliverables
- **Source Code**: Full-stack application under [`client/`](./client/) and [`server/`](./server/) with Docker/Render deployment config ([`Dockerfile`](./Dockerfile), [`render.yaml`](./render.yaml), [`.env.example`](./.env.example))
- **Setup & Run Guide**: [`README.md`](./README.md)
- **Architecture Note**: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- **AI Workflow Note**: [`AI_WORKFLOW.md`](./AI_WORKFLOW.md)
- **Walkthrough Video URL**: [`VIDEO_URL.txt`](./VIDEO_URL.txt)
- **Walkthrough Presenter Script**: [`WALKTHROUGH_SCRIPT.md`](./WALKTHROUGH_SCRIPT.md)
- **Screenshot Preview**: [`docs/editor-viewer-attachments.png`](./docs/editor-viewer-attachments.png)

## Live Deployment & Video Links
- **GitHub Repository:** https://github.com/Rimjhimv2/ajaia-docs
- **Live Application URL:** `<PASTE_YOUR_DEPLOYED_URL_HERE>`
- **Walkthrough Video URL:** `<PASTE_YOUR_LOOM_OR_YOUTUBE_URL_HERE>` *(also paste into `VIDEO_URL.txt`)*

## Seeded Test Credentials
| User | Role | Email | Password |
| --- | --- | --- | --- |
| Maya Lin | Product Lead | `maya@ajaia.dev` | `ajaia-demo` |
| Alex Rivera | Staff Engineer | `alex@ajaia.dev` | `ajaia-demo` |
| Samira Patel | Design Ops | `sam@ajaia.dev` | `ajaia-demo` |

*(1-click demo login cards and an in-header account switcher are also available in the UI.)*

## Scope Summary

### What Is Working
- **Document Creation & Editing**: Create blank docs, rename inline or from dashboard, format with TipTap (Bold, Italic, Underline, Inline Code, Headings H1–H3, Bulleted & Numbered Lists, Blockquote, Undo/Redo), debounced autosave + manual Save (`Ctrl/Cmd+S`), and persistence across refreshes.
- **File Upload**:
  - Import `.txt`, `.md`, or `.docx` (up to `5 MB`) into new editable documents.
  - Attach `.txt`, `.md`, `.docx`, `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.csv`, `.json` files (up to `5 MB`) to documents with download and delete actions.
- **Role-Based Sharing**: Explicit document owners, Editor vs Viewer grants, role updates, access revocation, server-side `403` enforcement, and clear Owned vs Shared dashboard badges/tabs.
- **Stretch Export**: Download Markdown (`.md`) and Print / Save as PDF.
- **Testing**: 6 automated Vitest test suites (backend Supertest integration tests + frontend React Testing Library tests) plus live browser end-to-end verification.

### What Is Intentionally Deprioritized / Partial
- Real-time multi-cursor / WebSocket co-editing (edits persist via autosave/refresh rather than live OT/CRDT streaming).
- Document version history and inline comments.
- Free-tier cloud deployments without persistent disks (e.g., Render free tier) reset SQLite data when the container sleeps; persistent volume instructions are documented for production hosting.

### Next Steps (With Another 2–4 Hours)
1. Document version snapshots (`document_versions` table) with diff & one-click restore.
2. SSE-based live document refresh notifications & active collaborator presence indicators.
3. S3/R2 object storage adapter for attachments in multi-instance deployments.
