// Route params can arrive percent-encoded (room IDs may contain non-ASCII letters).
export function decodeRoomId(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
