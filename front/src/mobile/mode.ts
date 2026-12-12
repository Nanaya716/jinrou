// Chosen once per document. Plain links and other tabs keep the classic UI.
export const isAppPath = (path: string) => /^\/app(?:\/|$)/.test(path);
export const isMobileApp =
  typeof window !== 'undefined' && isAppPath(window.location.pathname);
// Presentation only. This marker is never used to authorize a request.
export const isAndroidApp =
  typeof window !== 'undefined' &&
  /\bJinrouAndroid\//.test(window.navigator.userAgent);

// Keep the same controls and draft selections when a phone turns sideways.
// WebView rounds screen.width but media queries can use fractional CSS pixels.
export const phoneWidth =
  isMobileApp && isAndroidApp
    ? Math.max(960, window.screen.width, window.screen.height) + 1
    : isMobileApp && window.matchMedia('(pointer: coarse)').matches
    ? 960
    : 600;
