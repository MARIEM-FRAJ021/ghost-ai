Set up the realtime collaboration infrastructure

## Configuration

Configure the `liveblocks.config.ts` at the project root

Define:

### Presence

- cursor position
- `isThinking` boolean

### UserMeta

- user ID
- display name
- avatar URL
- cursor color

## Liveblocks Client 

Create a cached Liveblocks node client in `lib`.

Add a helper that deterministically maps a user ID to a consistent color from fixed palette.

## Auth Route

Create `POST /api/liveblocks-auth`.

Use the project ID as the Liveblocks room ID.

This route must: 

1. require Clerk authentication
2. verify project access using the existing access helper
3. ensure the Liveblocks room exists with private default access
4. grant room access only to the authenticated user
5. return a session token with:
    - user name
    - avatar
    - generated cursor color
Return `403` for unauthorized project access

## Dependencies

All required Liveblocks packages are already installed

## Check When Done

- `liveblocks.config.ts` defines Presence and UserMeta
- Liveblocks client is cached
- auth route verifies user access
- user metadata is attached to sessions
- `npm run build` passes

## Permission Revocation

- Rooms use `defaultAccesses: []`; the auth route grants `*:write` only to a verified project member's Liveblocks user ID.
- Removing a collaborator clears that user's `usersAccesses` entry and broadcasts a targeted `ACCESS_REVOKED` event.
- Only the server-originated event triggers logout; the removed user's active client hides the room, and the auth callback returns Liveblocks' non-retrying `forbidden` response on subsequent authorization attempts.