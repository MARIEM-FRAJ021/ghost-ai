Review the editor workspace implementation and fix the following
issues. Check `components/editor` first. Do not break existing
features.

## Issues

### 1. Delete Nodes and Edges [PENDING TEST]

Read Liveblocks agent skills before implementing this.
Then read the canvas wrapper component and the existing
node and edge mutation helpers.

Selected nodes and edges cannot be deleted from the canvas.

Add a keydown event listener to the canvas wrapper that:

- listens for Delete and Backspace keys
- does not fire when the event target is an input, textarea,
  or contenteditable element
- gets currently selected nodes using useNodes() filtered
  by selected state
- gets currently selected edges using useEdges() filtered
  by selected state
- removes them using the existing Liveblocks collaborative
  mutation helpers

Do not use React Flow's built-in deleteKeyCode or any
React Flow keyboard deletion behavior. All deletions must
go through the existing Liveblocks collaborative state so
they sync across all connected clients in real time.

Do not change anything else.

### 2. Drag and Drop Position Offset [PENDING TEST]

Read Liveblocks agent skills before implementing this.

When dropping a shape from the shape panel onto the canvas,
the node places below where the cursor actually is.

Check the drop handler in the canvas wrapper. The position
calculation must account for:

- the drag offset from where the user grabbed the shape
  inside the drag element, not just the element's top-left
  corner
- the canvas container's bounding rect
- the current React Flow pan offset and zoom scale via
  screenToFlowPosition or project

The node should appear with its center at the exact cursor
position on drop.

### 3. Auto Zoom on First Node Drop [PENDING TEST]

Read Liveblocks agent skills before implementing this.

Dropping the first node onto a fully empty canvas causes an
automatic zoom-in. This does not happen when other nodes
exist. Check the drop handler and any fitView or fitBounds
calls that may be triggered after the first node is added.
Disable or guard any automatic fit/zoom behavior so it does
not fire during a drop event. The viewport should stay
exactly where the user left it after dropping a node.

### 4. Collaborator Avatar Image Error [PENDING TEST]

Check Clerk agent skills before implementing this.

Add img.clerk.com to the allowed image hostnames in
next.config.js using the correct remotePatterns
configuration.

### 5. Remove UserButton from Workspace Navbar [PENDING TEST]

Check Clerk agent skills before implementing this.

Remove the UserButton from the workspace navbar only. The
navbar is shared so make sure the UserButton remains on the
editor home navbar. Conditionally render it based on whether
the component is being used in the workspace context or the
editor home context.

## Scope

- Fix only what is listed above
- Do not change canvas node or edge rendering behavior
- Do not modify the editor home navbar layout
- Do not break existing autosave, presence, or collaboration
  logic
- npm run build passes