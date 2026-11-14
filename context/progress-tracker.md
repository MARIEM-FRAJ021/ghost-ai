# Progress Tracker

Update this file whenever the current phase, active feature, or implementation state changes.

## Current Phase

- Feature 07: Editor home wired to the project APIs (see Completed)

## Current Goal

- None. Feature 07 is implemented and verified.

## Completed

- 01-design-system: shadcn/ui primitives (Button, Card, Dialog, Input, Tabs, Textarea, ScrollArea), lucide-react, `cn()` in `lib/utils.ts`, and dark theme tokens in `globals.css`. Foundation `components/ui/*` files were left unmodified.
- 02-editor: fixed-height editor navbar, floating project sidebar, and dialog pattern. No product dialogs.
- 03-auth: Clerk authentication integration. `ClerkProvider` wraps root layout with `@clerk/ui/themes` `dark` base theme and CSS variable appearance overrides. `proxy.ts` defines route protection and redirects `/` (authenticated to `/editor`, unauthenticated to `/sign-in`). Sign-in (`/sign-in`) and sign-up (`/sign-up`) pages with minimal two-panel layout on large screens and form-only on small screens using CSS variable tokens. `UserButton` mounted in editor navbar right section.
- 04-project-dialogs: minimal `/editor` home with a New Project action; shared create, rename, and destructive delete dialogs; live slug preview in both create and rename dialogs (same slug logic); slug generation is Unicode-aware so non-ASCII names (create and rename) produce a slug and can be submitted; owned/shared mock project lists with actions only on owned projects; and a mobile sidebar scrim that closes on outside tap. All changes remain in client state without API calls or persistence.
- 05-prisma: `prisma/models/project.prisma` with `ProjectStatus` enum (`DRAFT`, `ARCHIVED`), `Project` (Clerk `ownerId`, `name`, optional `description`, `status`, `canvasJsonPath`, timestamps; indexed on `ownerId` and `createdAt`) and `ProjectCollaborator` (cascade-delete relation, `email`, `createdAt`; unique `projectId+email`; indexes on `email` and `projectId+createdAt`). `lib/prisma.ts` exports a cached singleton (cached on `globalThis` outside production): Accelerate for `prisma+postgres://` URLs, otherwise `@prisma/adapter-pg`. Added `@prisma/extension-accelerate`. Migration `init_projects` applied and client generated to `app/generated/prisma`. `prisma7.config.ts` now also loads `.env.local`; run Prisma CLI with `--config prisma7.config.ts`. `npm run build` passes.

- 06-project-apis: backend-only REST routes. `GET/POST /api/projects` (`app/api/projects/route.ts`) list the current user's projects and create one (`ownerId` = Clerk user ID, missing/blank name defaults to `Untitled Project`, ID from the schema's `cuid()`). `PATCH/DELETE /api/projects/[projectId]` rename/delete. Unauthenticated requests return `401`; missing project `404`; non-owner mutations `403`; invalid input `400`. Shared helpers in `lib/project-api.ts` (auth, JSON parsing, name validation, owner check). `proxy.ts` no longer calls `auth.protect()` for `/api/*` so handlers return JSON `401` themselves. `lib/prisma.ts` is now typed as `PrismaClient` (the Accelerate/adapter union type was not callable). UI is not wired yet. `npm run build` passes.

- 07-wire-editor-home: the sidebar and dialogs now use real data and the project API. `app/editor/layout.tsx` (server) loads owned and shared projects via `lib/projects.ts` (`getOwnedProjects`, `getSharedProjects`; shared = projects where one of the user's verified Clerk emails is a collaborator) and passes both lists through `EditorShell` to `ProjectSidebar`; no client-side initial fetch. New hook `hooks/use-project-actions.ts` owns dialog state and mutations: create (name input, short unique suffix generated on open, Unicode-aware slug, room ID = `slug-suffix` sent as the project `id` via `POST /api/projects`, then navigates to `/editor/<id>` and refreshes), rename (`PATCH`, pre-filled name, refresh), delete (`DELETE`, redirects to `/editor` if the active workspace was deleted, otherwise refresh); API errors show inline in the dialog. `components/editor/use-project-dialogs.tsx` is now a thin context around the hook. Create dialog shows a Room ID preview; the rename dialog no longer shows a slug (ID never changes). `POST /api/projects` accepts an optional `id` (validated slug, max 128 chars, `409` on collision) via `parseProjectId` in `lib/project-api.ts` so the project ID equals the Liveblocks room ID. Mock projects removed. `tsc`, `eslint`, and `npm run build` pass. The `/editor/<id>` workspace route is not implemented yet.

## Next Up

- Implement the `/editor/[projectId]` workspace route (canvas, Liveblocks room using the project ID, membership check).

## Open Questions

- None.

## Architecture Decisions

- Project sidebar is `absolute` (out of flow) and slides in from the left, so opening it does not push editor content. The parent canvas must be `relative`.
- Sidebar open state is owned by the parent and passed into the navbar and sidebar.
- Dialog styling is the app-level `EditorDialog` pattern. It uses existing `globals.css` tokens and does not modify `components/ui/*`.
- Next.js 16 Proxy convention (`proxy.ts`) at project root executes Clerk middleware, securing all routes except public auth paths configured via environment variables.
- Clerk appearance variables map directly to app CSS custom properties (`--accent-primary`, `--bg-surface`, `--text-primary`, etc.) without hardcoded colors.

## Session Notes

- `npm run build`, `npm run lint`, and `npx tsc --noEmit` all passed.
- Added `app/loading.tsx` to ensure root route suspense boundary compatibility with Next.js 16 cache components.

## Open Questions

- None.

## Architecture Decisions

- Project sidebar is `absolute` (out of flow) and slides in from the left, so opening it does not push editor content. The parent canvas must be `relative`.
- Sidebar open state is owned by the parent and passed into the navbar and sidebar.
- Dialog styling is the app-level `EditorDialog` pattern. It uses existing `globals.css` tokens and does not modify `components/ui/*`.

## Session Notes

- `npx tsc --noEmit` and `npx eslint components/editor` passed.
- Navbar and sidebar are mounted via `components/editor/editor-shell.tsx` (client, owns sidebar state) in `app/editor/layout.tsx`. `app/editor/page.tsx` renders the project home until a project canvas is implemented.
- Feature 04 dialog and project actions use local mock state only; no API calls or persistence were added.
