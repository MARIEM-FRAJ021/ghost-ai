# Liveblocks Connection Handling Implementation

## Overview

This document describes the implementation of robust connection handling for the Ghost AI collaborative canvas using Liveblocks. The implementation provides proper monitoring of connection status, clear UI indicators for different connection states, reliable handling of temporary disconnections, safe handling of pending local changes, and appropriate retry behavior.

## Liveblocks Built-in Capabilities (What Liveblocks Already Handles)

### Real-time Synchronization
- **Core multiplayer functionality**: Automatic synchronization of presence and storage data
- **Conflict resolution**: Built-in Operational Transformation (OT) for concurrent edits
- **Optimistic updates**: Immediate local feedback with background synchronization
- **Storage migrations**: Support for schema evolution and format migrations
- **Automatic reconnection**: Built-in reconnection logic with exponential backoff
- **Error recovery**: Automatic retry for transient network failures

### Connection Management
- **Connection states**: `initial`, `connecting`, `connected`, `reconnecting`, `disconnected`
- **Lost connection events**: `lost`, `restored`, `failed` (via `useLostConnectionListener`)
- **Error handling**: Categorized error codes for room connection errors
- **Sync status**: `synchronizing`, `synchronized` (via `useSyncStatus`)
- **Authentication**: Server-side auth with token generation
- **Room access control**: Permission-based room access

## Additional Mechanisms Implemented (What We Added)

### 1. Connection Status Monitoring
```typescript
// Core hooks used:
const connectionStatus = useStatus();           // Real-time connection state
useLostConnectionListener(callback);            // Disconnection/reconnection events
useErrorListener(callback);                     // Error categorization
const syncStatus = useSyncStatus({ smooth: true });  // Storage sync status
```

**Connection States:**
| State | Description | UI Indicator |
|-------|-------------|--------------|
| `initial` | Room hasn't attempted to connect | Gray indicator |
| `connecting` | Authenticating/connecting | Blue spinner |
| `connected` | Fully connected | Green dot |
| `reconnecting` | Disconnected, attempting to reconnect | Yellow pulsing dot |
| `disconnected` | Disconnected, no longer attempting | Red dot |

### 2. UI Connection Indicator
A fixed status banner displays in the top-right corner showing:
- **Connected**: Green dot + "Connected"
- **Reconnecting**: Yellow pulsing dot + "Reconnecting..."
- **Offline**: Red dot + "Offline"
- **Error messages**: Red text for specific errors

### 3. Reconnection Logic
- **Lost connection timeout**: Configurable (default 5000ms)
- **Automatic retry**: Liveblocks handles initial reconnection
- **Failed reconnection**: Shows error banner with retry option
- **Maximum retries**: Configurable limit to prevent infinite loops
- **Exponential backoff**: Automatic backoff between retries

### 4. Unsaved Changes Protection
```typescript
// Enable preventUnsavedChanges in LiveblocksProvider
<LiveblocksProvider
  preventUnsavedChanges={true}
  lostConnectionTimeout={5000}
  authEndpoint="/api/liveblocks-auth"
>
```

**Features:**
- Prevents tab closure with pending changes
- Tracks unsynced changes through `useMutation` callbacks
- Visual indicator when changes are pending synchronization
- Clear warning before page unload with unsynced data

### 5. Error Categorization
**Room Connection Errors (handled separately):**
| Code | Type | Action |
|------|------|--------|
| `-1` | Authentication error | Show auth error, don't retry |
| `4001` | Access denied | Show permission error, don't retry |
| `4005` | Room full | Show room full error, retry later |
| `4006` | Room ID changed | Show refresh prompt |

**Network Errors (retried automatically):**
- Temporary connection loss
- Server timeout
- Network interruptions

### 6. Configuration Options
```typescript
// config/connection-settings.ts
export interface ConnectionConfig {
  lostConnectionTimeout: number;
  backgroundKeepAliveTimeout: number;
  maxRetries: number;
  retryBackoffMs: number;
  enablePreventUnsavedChanges: boolean;
  showOfflineBanner: boolean;
  treatAuthErrorsAsNetworkErrors: boolean;
  customErrorMessages: { ... };
}
```

Environment variables for overrides:
- `NEXT_PUBLIC_LIVEBLOCKS_LOST_CONNECTION_TIMEOUT`
- `NEXT_PUBLIC_LIVEBLOCKS_MAX_RETRIES`
- `NEXT_PUBLIC_LIVEBLOCKS_PREVENT_UNSAVED_CHANGES`

## Implementation Files

### Core Components

1. **`components/editor/canvas-wrapper.tsx`** - Main canvas component with connection handling
   - Uses all connection status hooks
   - Implements UI banner for connection status
   - Handles error and lost connection events
   - Tracks unsynced changes

2. **`config/connection-settings.ts`** - Configuration module
   - Default connection settings
   - Environment variable overrides
   - Custom error messages

3. **`app/api/liveblocks-auth/route.ts`** - Authentication endpoint
   - Clerk authentication verification
   - Room access validation
   - Liveblocks session token generation

### Tests

1. **`tests/connection-status.test.tsx`** - Unit tests for connection status
2. **`tests/connection-integration.test.tsx`** - Integration tests

## Usage Examples

### Basic Connection Status Display
```tsx
import { useStatus, useLostConnectionListener } from "@liveblocks/react/suspense";

function ConnectionIndicator() {
  const status = useStatus();
  
  return (
    <div className={`status-${status}`}>
      {status === 'connected' && '🟢 Connected'}
      {status === 'reconnecting' && '🟡 Reconnecting...'}
      {status === 'disconnected' && '🔴 Offline'}
    </div>
  );
}
```

### Handling Lost Connection Events
```tsx
import { useLostConnectionListener } from "@liveblocks/react/suspense";

function useConnectionEvents() {
  useLostConnectionListener((event) => {
    switch (event) {
      case 'lost':
        showToast('Connection lost, attempting to reconnect...');
        break;
      case 'restored':
        showToast('Connection restored!');
        break;
      case 'failed':
        showError('Unable to reconnect. Please refresh the page.');
        break;
    }
  });
}
```

### Tracking Unsaved Changes
```tsx
import { useSyncStatus } from "@liveblocks/react/suspense";

function SaveIndicator() {
  const syncStatus = useSyncStatus({ smooth: true });
  
  return syncStatus === 'synchronizing' ? (
    <span>Saving...</span>
  ) : (
    <span>All changes saved</span>
  );
}
```

### Custom Configuration
```tsx
<LiveblocksProvider
  authEndpoint="/api/liveblocks-auth"
  lostConnectionTimeout={10000} // 10 seconds
  preventUnsavedChanges={true}
>
  <RoomProvider id={roomId}>
    <CanvasWrapper />
  </RoomProvider>
</LiveblocksProvider>
```

## Best Practices

### 1. Don't Weaken Authentication
- Authentication errors (`-1`, `4001`) are NOT treated as network errors
- Users must re-authenticate properly
- No automatic retry on auth failures

### 2. Don't Claim Synchronization Prematurely
- Only show "saved" when `syncStatus === 'synchronized'`
- Use `smooth: true` to avoid flickering during rapid changes
- Track unsynced changes separately from connection status

### 3. Preserve Real-time Collaboration
- Continue showing other users' cursors during reconnection
- Maintain local optimistic updates
- Don't disable editing during reconnection (unless completely offline)

### 4. Prevent Data Loss
- Enable `preventUnsavedChanges` in production
- Warn users before navigation with pending changes
- Store critical changes locally as backup

### 5. User Experience
- Show clear, non-technical status messages
- Don't panic users with "Connection failed" - use "Reconnecting..."
- Provide manual refresh option for persistent issues

## Configuration Reference

### LiveblocksProvider Props
| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `authEndpoint` | string | Required | URL for authentication |
| `lostConnectionTimeout` | number | 5000 | Ms before "lost" event |
| `preventUnsavedChanges` | boolean | false | Warn on tab close with pending changes |
| `backgroundKeepAliveTimeout` | number | 30000 | Keep-alive in background |
| `badgeLocation` | string | "bottom-right" | Brand badge position |

### RoomProvider Props
| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `id` | string | Required | Room ID |
| `initialPresence` | object | {} | Initial presence data |
| `initialStorage` | object | {} | Initial storage data |
| `autoConnect` | boolean | true | Auto-connect on mount |

## Troubleshooting

### Connection Stays in "reconnecting"
- Check network connectivity
- Verify auth endpoint returns valid tokens
- Check browser console for errors
- Verify Liveblocks dashboard for room status

### "Connection error: 4001"
- User doesn't have access to room
- Check `getProjectAccess` logic
- Verify room ID matches project ID

### Changes Lost on Disconnect
- Ensure `preventUnsavedChanges={true}`
- Check `useSyncStatus` for "synchronized"
- Verify storage structure matches expectations

### Performance Issues
- Use `useStatus` instead of polling
- Enable `smooth: true` on `useSyncStatus`
- Optimize `useOthers` with selectors

## Migration Notes

### From Previous Version
1. Added `useStatus`, `useLostConnectionListener`, `useErrorListener`, `useSyncStatus` hooks
2. Added `lostConnectionTimeout` and `preventUnsavedChanges` to LiveblocksProvider
3. Added connection status banner UI
4. Added error categorization in error listener
5. Added configuration module for customizable behavior
6. Added comprehensive tests

### Breaking Changes
- None - all additions are backward compatible
- New hooks are optional additions
- Default behavior unchanged

## Future Enhancements

1. **Offline mode**: Full local editing with sync on reconnect
2. **Conflict UI**: Visual conflict resolution for concurrent edits
3. **Connection quality indicator**: Signal strength visualization
4. **Custom retry policies**: Per-error-type retry configuration
5. **Analytics**: Connection quality metrics dashboard
6. **Mobile optimizations**: Better handling of network transitions

## References

- [Liveblocks Connection Status](https://liveblocks.io/docs/api-reference/liveblocks-react#useStatus)
- [Liveblocks Lost Connection Listener](https://liveblocks.io/docs/api-reference/liveblocks-react#useLostConnectionListener)
- [Liveblocks Error Listener](https://liveblocks.io/docs/api-reference/liveblocks-react#useErrorListener)
- [Liveblocks Sync Status](https://liveblocks.io/docs/api-reference/liveblocks-react#useSyncStatus)
- [Prevent Unsaved Changes](https://liveblocks.io/docs/api-reference/liveblocks-react#prevent-users-losing-unsaved-changes)