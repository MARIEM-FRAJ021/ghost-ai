# AI Sidebar Fix

## Goal
Fix the AI Sidebar layout and positioning. It must behave as a mirrored version of the existing Project Sidebar.

## Context
`EditorShell` contains:
- `ProjectSidebar` (left)
- `<main>` rendering `WorkspaceCanvas` (center)
- `AiSidebar` (right)

Both sidebars share the same workspace container.

## Expected Behavior
- ProjectSidebar opens/closes from/to the left.
- AiSidebar opens/closes from/to the right.
- Both remain anchored to the editor workspace, below the navbar.
- Consistent dimensions and transition animations.
- WorkspaceCanvas must not unexpectedly shift or resize when AiSidebar toggles.
- Preserve mobile responsiveness, overlays, accessibility, and close behavior.

## Tasks
1. Inspect `EditorShell`, `ProjectSidebar`, `AiSidebar`, and `WorkspaceCanvas`.
2. Trace positioning, flex sizing, stacking contexts, and responsive behavior.
3. Identify the root cause before making changes.
4. Implement the smallest correct fix.
5. Keep ProjectSidebar behavior unchanged and avoid unrelated modifications.

Do not apply isolated Tailwind class changes without understanding the parent layout.

## Validation
Test:
- Opening/closing each sidebar independently.
- Both sidebars open simultaneously.
- Correct positioning and animation directions.
- Stable canvas dimensions and position.
- Desktop and mobile behavior.

## Deliverable
Implement the fix and briefly report the root cause, modified files, and validation results.