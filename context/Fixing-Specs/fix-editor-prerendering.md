# Fix: Editor Route Blocking Prerendering Error

## Problem

The `/editor/[roomId]` route triggers a `blocking-prerender-dynamic` error in Next.js 16.4.3 during prerendering or navigation.

The error originates from `currentUser()` inside `getCurrentUserIdentity()` in `lib/project-access.ts`, called by `app/editor/[roomId]/page.tsx`.

Next.js reports that uncached dynamic data is being accessed outside a React `<Suspense>` boundary.

This prevents the editor route from being prerendered or navigated to instantly.

## Expected Behavior

The editor route should handle dynamic Clerk authentication and project access checks correctly, without triggering prerendering errors.

The existing authentication, authorization, and project access behavior must remain intact.