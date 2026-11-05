# Fix Spec: Editor Home Description Omission

## Issue
The previous `/editor` homepage implementation omitted the mandatory body description text beneath the main heading.

## Required UI Structure
- **Heading (`h1` or `h2`):** `Create a project or open an existing one`
- **Description (`p`):** `Start a new architecture workspace, or choose a project from the sidebar.`
- **Action (`Button`):** `New Project` with a `Plus` icon.

## Constraints
- Do NOT wrap this content in `Card` containers. Keep the layout minimal.
- Wire the button click to trigger the Create Project dialog hook (`useProjectDialogs`).