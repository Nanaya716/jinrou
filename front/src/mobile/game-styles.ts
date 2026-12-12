import { appPhone } from '../common/media';
import * as role from '../pages/game-view/job-info/elements';
import * as speech from '../pages/game-view/speak-form/layout';

// Scope the compact layout to the actual game view. The team gradient and
// player-selected colors continue to come from the shared theme.
export const gameStyles = appPhone`
  flex: 1;
  min-height: 0;
  padding-bottom: var(--safe-bottom);
  ${role.WrapperElement} {
    border-inline: 0; line-height: 1.3;
  }
  ${role.WrapperHeader} {
    padding: 3px 10px;
  }
  ${role.Content} {
    padding: 4px 10px;
    @media (orientation: landscape) and (min-width: 640px) and (max-height: 520px) {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
  }
  ${role.GameInfoPart} {
    flex: auto;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    font-variant-numeric: tabular-nums;
    p { margin: 0; line-height: 1.35; }
    p:nth-child(2) { font-weight: bold; }
    @media (orientation: landscape) and (min-width: 640px) and (max-height: 520px) {
      width: auto;
      align-self: center;
      justify-content: flex-end;
      gap: 8px;
    }
  }
  ${role.JobInfoButton} {
    button { min-width: 42px; min-height: 32px; font-size: 18px; }
  }
  ${speech.MainForm} {
    grid-template:
      "button input speakbutton" auto
      "controls controls controls" auto
      / 42px minmax(0, 1fr) 62px;
    gap: 3px 7px;
    button, input[type="submit"] {
      min-height: 40px;
      border-radius: 8px;
      padding: 6px 10px;
      border: 1px solid rgb(128 128 128 / 40%);
      background: transparent;
      color: inherit;
      font-size: 14px;
    }
    input[type="submit"] {
      min-height: 42px;
      width: 100%;
      padding: 0;
      border: 0;
      color: white;
      background-color: var(--blue);
      font-size: 16px;
      font-weight: 600;
    }
  }
  ${speech.SpeakInputArea} {
    min-width: 0;
  }
  ${speech.ButtonArea} {
    button { width: 42px; padding: 0; font-size: 19px; min-height: 42px; }
    .log-range { display: block; font-size: 11px; line-height: 1.1; }
  }
  ${speech.CharCount} {
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  input:placeholder-shown + ${speech.CharCount}, textarea:placeholder-shown + ${speech.CharCount} { visibility: hidden; }
`;

export const roomPreludePart = appPhone`
  gap: 6px;
  flex: none;
  max-height: 24vh;
  overflow-y: auto;
  padding: 0 12px;
  margin: 5px 0;
  &:empty { display: none; }
  > button {
    min-height: 40px;
    margin: 0;
    padding: 6px 10px;
    flex: auto;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: white;
    color: var(--ink);
    font-size: 14px;
  }
  > button[data-primary] {
    background: var(--blue);
    color: white;
    border-color: transparent;
  }
`;

export const speakFormPart = appPhone`
  position: static;
  flex: none;
  max-height: min(40vh, calc(var(--app-height, 100vh) * .4));
  overflow-y: auto;
  overscroll-behavior: none;
  border-block: 1px solid rgb(128 128 128 / 25%);
  margin: 0;
  padding: 5px 10px 3px;
`;

export const jobInfoPart = appPhone`
  position: static;
  flex: none;
  max-height: calc(var(--app-height, 100vh) * .24);
  overflow-y: auto;
  margin: 0;
`;

export const mainWrapper = appPhone`
  min-height: 0;
  flex: 1;
`;

export const logsWrapper = appPhone`
  min-width: 0;
  overflow: auto;
  overscroll-behavior: none;
`;

export const ruleWrapper = appPhone`
  max-height: 100%;
  background-color: #f5f6ff;
  box-shadow: 0 0 0 1px var(--line);
`;

export const ruleInnerWrapper = appPhone`
  width: 100%;
`;
