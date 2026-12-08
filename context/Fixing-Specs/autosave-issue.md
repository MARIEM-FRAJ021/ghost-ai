Investigate and fix the canvas autosave issue.

**Current behavior:**
- After making changes to the canvas, the autosave status switches to `error`.
- The `PUT /api/projects/[projectId]/canvas` endpoint returns a `500 Internal Server Error`.
- The autosave status only displays `saved` after refreshing the application.

**Expected behavior:**
- Canvas changes should be saved successfully without requiring a page refresh.
- The autosave status should transition correctly from `saving` to `saved` after a successful save.
- Errors should only be displayed when the save operation actually fails.