Fix `ShareDialog` user search and invitation validation.

## Implementation
- Exclude the project owner's email from search results.
- Allow invitations only to users returned by Clerk.
- Reject unknown or manually entered emails not associated with an existing Clerk user.
- Enforce validation server-side, not just in the UI.

Inspect the existing flow and implement the minimal fix without unnecessary refactoring or breaking existing functionality. 


