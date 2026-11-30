### Rendering and synchronization priority

The first priority is to ensure that all collaborators see the exact same canvas content and visual state.

This includes synchronizing:
- Node creation and deletion.
- Node positions and dimensions.
- Node shapes and visual properties (color, text color, labels, etc.).
- Edge creation, deletion and connections.

**Important:**
- Do not introduce new custom node or edge rendering implementations at this stage.
- Do not remove or discard existing visual properties or shape functionality.
- Ensure that all visual properties are stored in Liveblocks and synchronized between collaborators.
- Use React Flow's existing rendering capabilities where possible.
- Prioritize data synchronization and consistent rendering across users before implementing additional visual features.

The acceptance criterion is that when User A creates or modifies a shape, User B sees the same shape with the same appearance, properties and position in real time.