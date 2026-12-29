# AI-Native Workflow Note

## 1. AI Tools Used
- **Antigravity AI Coding Agent** (orchestrated file authoring, TypeScript/React/Express implementation, test authoring, and browser QA automation)

## 2. Where AI Materially Sped Up Work
1. **End-to-End Scaffolding & Schema Alignment**: Generating cohesive TypeScript interfaces across `server/src/types.ts` and `client/src/types.ts`, Express routes with `zod` validation, and SQLite schema/seed logic saved substantial boilerplate time.
2. **File Conversion & Markdown Serialization**: Implementing deterministic TipTap JSON-to-Markdown rendering (`server/src/utils/markdown.ts`) and sanitized `.txt`/`.md`/`.docx` import pipelines (`marked` + `mammoth` + `sanitize-html`).
3. **Automated Test Generation & Multi-Role Verification**: Rapidly building `supertest` permission-matrix tests (`Owner` vs `Editor` vs `Viewer` vs unshared user) alongside frontend component tests.

## 3. What AI-Generated Output I Changed, Caught, or Rejected
- **Rejected `localStorage` for Session Tokens**: An initial default of `localStorage` would overwrite sessions across browser tabs, breaking side-by-side sharing demos. I switched auth storage to `sessionStorage` (persisting across page reloads in a single tab while keeping separate tabs isolated as different users) and added an in-header Demo User Switcher.
- **Fixed TipTap Hydration False-Dirty Bug**: Initial editor hydration called `editor.setEditable(editable)` without the second argument (`emitUpdate = false`), causing TipTap to emit an `update` event immediately upon loading or refreshing a document and displaying `"Unsaved changes"` before any user edit. Caught during live browser testing and fixed with `editor.setEditable(editable, false)` plus a microtask-scoped `hydratingRef` guard.
- **Fixed User-Switch `PATCH 403` Race Condition**: Live browser network inspection caught a stray `403` `PATCH` request when switching directly from an `Owner` account to a `Viewer` account on an open document. Added `onBeforeSwitch` timer cancellation plus `loadedForUserIdRef !== activeUserIdRef` identity guards in `EditorPage.tsx` so pending saves for a prior user can never fire under a newly switched user's token.
- **Adjusted Responsive Header & Tab Layout**: Initial header and dashboard tab bars clipped on narrow (`~320px–360px`) mobile viewports; refined wrapping and compact button labels (`flex-wrap`, responsive labels) after viewport inspection.
- **Avoided Heavy Headless-Browser PDF Dependency**: Chose `@media print` vector print styling over bundling Puppeteer/Playwright inside the production Docker image, keeping container builds fast and free-tier deployable.

## 4. Verification Strategy
- **Static & Build Verification**: Verified strict TypeScript compilation (`tsc -b` on client, `tsc` on server) and Vite production bundle build (`npm run build`).
- **Automated Integration & Unit Tests (`npm test`)**:
  - **Backend (`server/src/app.test.ts` — 4 integration suites)**: Tested authentication & registration, document CRUD + refresh persistence + Markdown export, full `Owner` / `Editor` / `Viewer` / non-collaborator authorization enforcement (including `403` on viewer edits and attachment uploads), `.txt`/`.md` import, invalid file rejection (`.exe`), and attachment upload/download/delete.
  - **Frontend (`ImportModal.test.tsx`, `ShareModal.test.tsx` — 2 test suites)**: Verified client-side file extension validation and owner vs non-owner sharing UI visibility.
- **Live Browser End-to-End QA**: Verified the production build (`NODE_ENV=production`) in a real browser across login, dashboard scoping, `.md` file import, title renaming, rich-text formatting, reload persistence, `.txt` attachment upload, sharing with `sam@ajaia.dev` as `viewer`, live user switching with zero console or `403` network errors, and responsive layout checks at `360px` and `1280px`.
