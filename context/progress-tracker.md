# Progress Tracker

Update this file whenever the current phase, active feature, or implementation state changes.

## Current Phase

- Feature 08: Editor workspace shell complete — AI sidebar exit transition (`aria-hidden` for slide-out), navigation to `/editor` resets AI sidebar state.
- Feature 09: Share dialog (implemented; authenticated end-to-end verification pending)
- Share behavior fix: Clerk search for invites, owner exclusion, server-side validation (complete)

## Current Goal

- Verify the share dialog with signed-in owner and collaborator accounts.

## Completed

- 01-design-system: shadcn/ui primitives (Button, Card, Dialog, Input, Tabs, Textarea, ScrollArea), lucide-react, `cn()` in `lib/utils.ts`, and dark theme tokens in `globals.css`. Foundation `components/ui/*` files were left unmodified.
- 02-editor: fixed-height editor navbar, floating project sidebar, and dialog pattern. No product dialogs.
- 03-auth: Clerk authentication integration. `ClerkProvider` wraps root layout with `@clerk/ui/themes` `dark` base theme and CSS variable appearance overrides. `proxy.ts` defines route protection and redirects `/` (authenticated to `/editor`, unauthenticated to `/sign-in`). Sign-in (`/sign-in`) and sign-up (`/sign-up`) pages with minimal two-panel layout on large screens and form-only on small screens using CSS variable tokens. `UserButton` mounted in editor navbar right section.
- 04-project-dialogs: minimal `/editor` home with a New Project action; shared create, rename, and destructive delete dialogs; live slug preview in both create and rename dialogs (same slug logic); slug generation is Unicode-aware so non-ASCII names (create and rename) produce a slug and can be submitted; owned/shared mock project lists with actions only on owned projects; and a mobile sidebar scrim that closes on outside tap. All changes remain in client state without API calls or persistence.
- 05-prisma: `prisma/models/project.prisma` with `ProjectStatus` enum (`DRAFT`, `ARCHIVED`), `Project` (Clerk `ownerId`, `name`, optional `description`, `status`, `canvasJsonPath`, timestamps; indexed on `ownerId` and `createdAt`) and `ProjectCollaborator` (cascade-delete relation, `email`, `createdAt`; unique `projectId+email`; indexes on `email` and `projectId+createdAt`). `lib/prisma.ts` exports a cached singleton (cached on `globalThis` outside production): Accelerate for `prisma+postgres://` URLs, otherwise `@prisma/adapter-pg`. Added `@prisma/extension-accelerate`. Migration `init_projects` applied and client generated to `app/generated/prisma`. `prisma7.config.ts` now also loads `.env.local`; run Prisma CLI with `--config prisma7.config.ts`. `npm run build` passes.

- 06-project-apis: backend-only REST routes. `GET/POST /api/projects` (`app/api/projects/route.ts`) list the current user's projects and create one (`ownerId` = Clerk user ID, missing/blank name defaults to `Untitled Project`, ID from the schema's `cuid()`). `PATCH/DELETE /api/projects/[projectId]` rename/delete. Unauthenticated requests return `401`; missing project `404`; non-owner mutations `403`; invalid input `400`. Shared helpers in `lib/project-api.ts` (auth, JSON parsing, name validation, owner check). `proxy.ts` no longer calls `auth.protect()` for `/api/*` so handlers return JSON `401` themselves. `lib/prisma.ts` is now typed as `PrismaClient` (the Accelerate/adapter union type was not callable). UI is not wired yet. `npm run build` passes.

- 07-wire-editor-home: the sidebar and dialogs now use real data and the project API. `app/editor/layout.tsx` (server) loads owned and shared projects via `lib/projects.ts` (`getOwnedProjects`, `getSharedProjects`; shared = projects where one of the user's verified Clerk emails is a collaborator) and passes both lists through `EditorShell` to `ProjectSidebar`; no client-side initial fetch. New hook `hooks/use-project-actions.ts` owns dialog state and mutations: create (name input, short unique suffix generated on open, Unicode-aware slug, room ID = `slug-suffix` sent as the project `id` via `POST /api/projects`, then navigates to `/editor/<id>` and refreshes), rename (`PATCH`, pre-filled name, refresh), delete (`DELETE`, redirects to `/editor` if the active workspace was deleted, otherwise refresh); API errors show inline in the dialog. `components/editor/use-project-dialogs.tsx` is now a thin context around the hook. Create dialog shows a Room ID preview; the rename dialog no longer shows a slug (ID never changes). `POST /api/projects` accepts an optional `id` (validated slug, max 128 chars, `409` on collision) via `parseProjectId` in `lib/project-api.ts` so the project ID equals the Liveblocks room ID. Mock projects removed. `tsc`, `eslint`, and `npm run build` pass. The `/editor/<id>` workspace route is not implemented yet.

- 08-editor-workspace-shell: app/editor/[roomId]/page.tsx added as a server component using Next.js 16 async params, redirecting unauthenticated users to /sign-in and rendering components/editor/access-denied.tsx for missing or unauthorized rooms. lib/project-access.ts centralizes current Clerk identity lookup (userId + primary email) and project access checks by owner/collaborator. components/editor/editor-shell.tsx and components/editor/workspace-canvas.tsx render the guarded workspace shell with project-aware navbar, active-room sidebar highlight, canvas placeholder, and toggleable right AI placeholder. components/editor/editor-navbar.tsx now supports project title plus share/AI actions; ProjectSidebar uses a fixed default tab ("mine") and does not auto-switch based on the active room. `npm run lint` and `npm run build` both pass. AI sidebar exit transition fixed (uses `aria-hidden` instead of `hidden` for slide-out), and navigation to `/editor` correctly resets AI sidebar state.

- 09-share-dialog: the workspace Share button opens an access-checked dialog. Owners can grant access by email, remove collaborators, and copy a project link; collaborators see a read-only list. Collaborator records remain in PostgreSQL, and verified Clerk email matches supply names and avatars; unknown emails are shown without a profile. Granting access does not send an email; the owner shares the link separately. The API checks project access for listing and ownership for mutations. Build, lint, mocked API behavior tests, and live unauthenticated API checks pass; signed-in end-to-end checks remain outstanding.
- Share behavior fix: Invite flow now uses Clerk user search. Owner's email is excluded from results. Invitations only allowed for verified Clerk users (server-side validation). Unknown/manually entered emails rejected. Added `/api/projects/[projectId]/collaborators/search` endpoint for debounced user search with autocomplete dropdown in the Share dialog.

## Next Up

- Verify Feature 09 with signed-in owner and collaborator accounts.
- Liveblocks real-time room integration, canvas primitives, and collaboration presence.

## Open Questions

- None.

## Architecture Decisions

- Project sidebar is `absolute` (out of flow) and slides in from the left, so opening it does not push editor content. Sidebar open state is owned by `EditorShell`.
- Dialog styling is the app-level `EditorDialog` pattern. It uses existing `globals.css` tokens and does not modify `components/ui/*`.
- Next.js 16 Proxy convention (`proxy.ts`) at project root executes Clerk middleware, securing all routes except public auth paths configured via environment variables.
- Clerk appearance variables map directly to app CSS custom properties (`--accent-primary`, `--bg-surface`, `--text-primary`, etc.) without hardcoded colors.
- Access checks for `/editor/[roomId]` are enforced on the server in `lib/project-access.ts` and `app/editor/[roomId]/page.tsx` before rendering workspace content. Collaborator access is matched on verified emails only.
- `EditorShell` derives the active project from the `roomId` route param and the lists loaded by `app/editor/layout.tsx`; there is no shared workspace context.

## Session Notes

- `npm run build`, `npm run lint`, and `npx tsc --noEmit` all passed.
- Added `app/loading.tsx` to ensure root route suspense boundary compatibility with Next.js 16 cache components.
- Fixed `/editor/[roomId]` prerendering (`blocking-prerender-dynamic`): the dynamic access (`currentUser()` and the project lookup) runs inside a `<Suspense>` boundary in `app/editor/[roomId]/page.tsx`, with `app/editor/[roomId]/loading.tsx` as the fallback and `app/editor/loading.tsx` for the segment.
- The project and AI sidebars are positioned as floating overlays on the editor canvas; opening either panel does not change canvas sizing.
- Feature 09 checks: `npm run build`, `npm run lint`, and `node --test tests/collaborators.test.mjs` passed. Live GET, POST, and DELETE requests returned `401` while signed out. The available browser session was signed out, so authenticated UI and live Clerk enrichment have not been verified.
