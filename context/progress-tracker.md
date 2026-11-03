# Progress Tracker

Update this file whenever the current phase, active feature, or implementation state changes.

## Current Phase

- Feature 02: Editor chrome (complete)

## Current Goal

- None. Feature 02 is implemented and verified.

## Completed

- 01-design-system: shadcn/ui primitives (Button, Card, Dialog, Input, Tabs, Textarea, ScrollArea), lucide-react, `cn()` in `lib/utils.ts`, and dark theme tokens in `globals.css`. Foundation `components/ui/*` files were left unmodified.
- 02-editor: fixed-height editor navbar, floating project sidebar, and dialog pattern. No product dialogs.

## In Progress

- None.

## Next Up

- Next feature unit is not specified yet. Later editor screens should compose the chrome; product dialogs stay out of scope until specified.

## Open Questions

- None.

## Architecture Decisions

- Project sidebar is `absolute` (out of flow) and slides in from the left, so opening it does not push editor content. The parent canvas must be `relative`.
- Sidebar open state is owned by the parent and passed into the navbar and sidebar.
- Dialog styling is the app-level `EditorDialog` pattern. It uses existing `globals.css` tokens and does not modify `components/ui/*`.

## Session Notes

- `npx tsc --noEmit` and `npx eslint components/editor` passed.
- Navbar and sidebar are mounted via `components/editor/editor-shell.tsx` (client, owns sidebar state) in `app/editor/layout.tsx`. `app/editor/page.tsx` is an empty placeholder for the future canvas.
- New Project is a full-width button only. It does not open a dialog.
