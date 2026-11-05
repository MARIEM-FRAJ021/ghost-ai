# Progress Tracker

Update this file whenever the current phase, active feature, or implementation state changes.

## Current Phase

- Feature 04: Project dialogs and sidebar actions (complete)

## Current Goal

- None. Feature 04 is implemented and verified using mock data only.

## Completed

- 01-design-system: shadcn/ui primitives (Button, Card, Dialog, Input, Tabs, Textarea, ScrollArea), lucide-react, `cn()` in `lib/utils.ts`, and dark theme tokens in `globals.css`. Foundation `components/ui/*` files were left unmodified.
- 02-editor: fixed-height editor navbar, floating project sidebar, and dialog pattern. No product dialogs.
- 03-auth: Clerk authentication integration. `ClerkProvider` wraps root layout with `@clerk/ui/themes` `dark` base theme and CSS variable appearance overrides. `proxy.ts` defines route protection and redirects `/` (authenticated to `/editor`, unauthenticated to `/sign-in`). Sign-in (`/sign-in`) and sign-up (`/sign-up`) pages with minimal two-panel layout on large screens and form-only on small screens using CSS variable tokens. `UserButton` mounted in editor navbar right section.
- 04-project-dialogs: minimal `/editor` home with a New Project action; shared create, rename, and destructive delete dialogs; live slug preview in both create and rename dialogs (same slug logic); slug generation is Unicode-aware so non-ASCII names (create and rename) produce a slug and can be submitted; owned/shared mock project lists with actions only on owned projects; and a mobile sidebar scrim that closes on outside tap. All changes remain in client state without API calls or persistence.

## In Progress

- None.

## Next Up

- Feature 05: To be determined by the next feature spec.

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
