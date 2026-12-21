export default function RoomLoading() {
  return (
    <div className="flex h-full w-full flex-1 items-center justify-center bg-base p-6 text-center select-none">
      <div className="flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-surface-border border-t-accent-primary" />
        <p className="text-xs text-copy-muted">Loading workspace...</p>
      </div>
    </div>
  );
}
