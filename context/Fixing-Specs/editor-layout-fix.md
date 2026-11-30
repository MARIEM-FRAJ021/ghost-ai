## Editor Layout — Styling Only

The four editor components already exist. Do not create or rebuild components. This task is limited to styling and layout adjustments on /editor/[roomId].

Use the attached reference image as the visual target:

- Editor Navbar: full-width top bar.
- Project Sidebar: left panel.
- Canvas: central workspace.
- AI Sidebar: right panel, visually distinct from the canvas.

### Expected behavior

- Keep the canvas in the same position and preserve its dimensions when AI Chat opens or closes; the AI Sidebar must overlay the workspace rather than resize or shift the canvas.
- Anchor the AI Sidebar to the right edge of the editor area, independently of the Project Sidebar.
- Keep the four regions visually distinct, with consistent borders, spacing, backgrounds, and the existing dark design system.
- Make the AI panel responsive; use a drawer/overlay on narrow screens without causing horizontal overflow.
- Preserve the existing Project Sidebar behavior and all current interactions.

Inspect the existing layout and styles first. Make only the smallest necessary styling or layout changes (Tailwind classes, CSS, and minimal wrappers if essential). Do not change business logic, state management, data fetching, authentication, or component functionality. Do not modify unrelated files.