Clerk is already installed and connected. Wire it into the Next.js app:
provider, auth pages, redirects, route protection, and user menu.

## Design
Use Clerk's `@clerk/ui/themes` as the base.

Override Clerk apperance variables using the app's existing CSS variables. Do not hardcode colors.

### Sign-in and sign-up pages:

- large screens : simple two-panel layout
- left: compact logo, tagline, short text-only feature list
- right: centered Clerk form
- small screens: form only
- no gradients
- no oversized hero sections
- no feature cards
- no scroll-heavy layouts
Keep the layout minimal and professional.

## Implementaion
Wrap the root layout with `ClerkProvider` using Clerk's `dark` theme.

Create sign-in and sign-up pages usings Clrk Components.

Use `proxy.ts` as the project root, not `middleware.ts`.

Define public routes using the existing sign in and sign up env vars. Protect everything else by default.

Update `/`:
- authenticated users refirect to `/editor`
- unauthenticated users redirect to `/sign-in`

Add Clerk's built-in `UserButtton` to the editor navbar right section for profile settings and logout.

Keep Clerk's default user menu and profile flows intact. Do not rebuild or heavily customize Clerk internals.

Use existing Clerk env vars. Do not rename or event new ones.

## Dependencies

install: @clerk/ui.

## Check when done
- `proxy.ts` exists at the root
- all routes are protected excpt public auth paths
- auth pages use CSS variables with no hardcoded colors
- `ClerkProvider` wraps the root layout
- `npm run build` passes 
