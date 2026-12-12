import '@babel/polyfill';
import '_polyfills';
import './init-icons';
import { isMobileApp } from './mobile/mode';
export {
  isAppPath,
  isMobileApp,
  isAndroidApp,
  phoneWidth,
} from './mobile/mode';

// Webpack emits content-hashed styles so installed clients reuse unchanged assets.
export const mobileStyles = isMobileApp
  ? [
      new URL('../../client/static/mobile/app.css', import.meta.url).href,
      new URL('../../client/static/mobile/game.css', import.meta.url).href,
    ]
  : [];

/**
 * Asynchronously load the theme store.
 */
export async function loadThemeStore(): Promise<import('./theme').ThemeStore> {
  const themeModule = await import(
    /*
    webpackPreload: true,
    webpackChunkName: "theme"
   */ './theme'
  );
  return themeModule.themeStore;
}
/**
 * Asynchronously load the i18n module.
 */
export function loadI18n() {
  return import(
    /*
    webpackPrefetch: true,
    webpackChunkName: "i18n"
   */ './i18n'
  );
}

/**
 * Load i18n with default language.
 */
export function loadDefaultI18n() {
  return loadI18n().then(i18n => i18n.getI18nFor());
}

/**
 * Asynchronously load the dialog module.
 */
export function loadDialog() {
  return import(
    /*
    webpackPrefetch: true,
    webpackChunkName: "dialog"
   */ './dialog'
  );
}

/**
 * Asynchronously load the game-start-control module.
 */
export function loadGameStartControl() {
  return import(
    /*
    webpackChunkName: "game-start-control"
  */ './pages/game-start-control'
  );
}

/**
 * Asynchronously load the game-view module.
 */
export function loadGameView() {
  return import(/*
    webpackChunkName: "game-view"
  */ './pages/game-view');
}

/**
 * Asynchronoulsly load the user settings module.
 */
export function loadUserSettings() {
  return import(
    /*
    webpackChunkName: "user-settings"
  */ './pages/user-settings'
  );
}

/**
 * Asynchronously load the manual module.
 */
export function loadManual() {
  return import(/* webpackMode: "eager"*/ './manual');
}

/**
 * Asynchronously load the sever-connection module.
 */
export function loadServerConnection() {
  return import(
    /*
    webpackPrefetch: true,
    webpackChunkName: "server-connection-info"
   */ './pages/server-connection-info'
  );
}

/**
 * Asynchronously load the roomlist module.
 */
export function loadRoomList() {
  if (isMobileApp) {
    return import(/* webpackChunkName: "mobile-rooms" */ './mobile/rooms');
  }
  return import(
    /*
    webpackPrefetch: true,
    webpackChunkName: "room-list"
    */ './pages/room-list'
  );
}

/**
 * Asynchronously load the prize module.
 */
export function loadPrize() {
  return import(/*
    webpackChunkName: "prize"
  */ './pages/prize');
}

/**
 * Asynchronously load the new-room module.
 */
export function loadNewRoom() {
  return import(/*
    webpackChunkName: "new-room"
   */ './pages/new-room');
}

/**
 * Asynchronously load the top-page module.
 */
export function loadTopPage() {
  if (isMobileApp) {
    return import(/* webpackChunkName: "mobile-login" */ './mobile/login');
  }
  return import(
    /*
    webpackPrefetch: true,
    webpackChunkName: "top-page"
  */ './pages/top-page'
  );
}

/**
 * Asynchronously load the game-tutorial module.
 */
export function loadGameTutorial() {
  return import(
    /*
    webpackChunkName: "game-tutorial"
  */ './pages/game-tutorial'
  );
}

/**
 * Asynchronously load the mypage module.
 */
export function loadMyPage() {
  return import(/*
    webpackChunkName: "mypage"
  */ './pages/mypage');
}

/**
 * Asynchronously load the lobby module.
 */
export function loadLobby() {
  return import(/*
    webpackChunkName: "lobby"
  */ './pages/lobby');
}
