/**
 * Classic pages keep their original keys. The PWA supplies a room id, including
 * zero for the tutorial. Never import an unrelated room's unsent text.
 */
export function textDraft(key: string, roomId?: number) {
  if (roomId != null) {
    let account = '';
    try {
      account = localStorage.getItem('userid') || '';
    } catch {
      // Storage may be unavailable even though the page is usable.
    }
    key = `app:${account}:${roomId}:${key}`;
  }
  return {
    read(): string {
      try {
        return localStorage.getItem(key) || '';
      } catch {
        return '';
      }
    },
    write(text: string | null) {
      try {
        if (text == null || (roomId != null && !text)) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, text);
        }
      } catch {
        // A disabled or full store must not block typing.
      }
    },
  };
}
