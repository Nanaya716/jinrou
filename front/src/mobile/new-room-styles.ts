import styled from '../util/styled';
import {
  ControlsWrapper,
  ControlsHeader,
} from '../common/forms/controls-wrapper';
import { phone } from '../common/media';
import { isMobileApp } from './mode';
import {
  Wrapper as Base,
  TemplateControls,
  VillageRulesRichEditor,
  MarkdownToolbar,
  MarkdownButton,
  VillageRulesRichEditorSurface,
} from '../pages/new-room/elements';

// Component selectors track the original styled elements without relying on generated class names.
export const Wrapper = !isMobileApp
  ? Base
  : styled(Base)`
      ${phone`
    padding: 0 var(--gutter) 16px;
    h1 { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0; }
    form > button[type="submit"] { width: 100%; }
    form > ${ControlsWrapper}:first-child { display: grid; grid-template-columns: minmax(0, 1fr); row-gap: 2px; }
    form > ${ControlsWrapper}:first-child > ${ControlsHeader}:not(:first-child) { margin-top: 5px; }
    select { margin: 0; }
    [role="radiogroup"] { margin-top: 0; }
    [role="radio"] { max-width: 100%; }
    input, select { min-height: 44px; }
    input[type="checkbox"], input[type="radio"] { min-height: 0; }
    ${TemplateControls} {
      margin-top: 10px;
      gap: 8px;
      button {
        margin: 0;
        flex: 1;
        min-height: 44px;
        border-radius: 8px;
        border: 1px solid var(--line);
        color: var(--blue);
        background: white;
        font-size: 14px;
      }
      button:last-child { color: #a52b34; }
      button:disabled { color: var(--muted); }
      select { flex: 1 0 100%; }
    }
    ${VillageRulesRichEditor} {
      border-color: #cdd1dc; background: var(--tint);
    }
    ${MarkdownToolbar} {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(68px, 1.35fr);
      gap: 2px;
      padding: 3px;
      border-color: var(--line);
    }
    ${MarkdownButton} {
      min-width: 0;
      min-height: 40px;
      padding: 0 2px;
      color: var(--ink);
      border: none;
      border-radius: 6px;
      background: transparent;
      font-size: 14px;
      &:first-child { font-weight: bold; }
    }
    ${VillageRulesRichEditorSurface} {
      resize: vertical;
      min-height: 7em;
      max-height: 32vh;
      &:focus { outline: 2px solid var(--blue); outline-offset: -2px; }
    }

  `};
    `;
