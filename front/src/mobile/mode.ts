// Chosen once per document. Plain links and other tabs keep the classic UI.
export const isAppPath = (path: string) => /^\/app(?:\/|$)/.test(path);
export const isMobileApp =
  typeof window !== 'undefined' && isAppPath(window.location.pathname);

// Keep the same controls and draft selections when a phone turns sideways.
export const phoneWidth =
  isMobileApp && window.matchMedia('(pointer: coarse)').matches ? 960 : 600;
