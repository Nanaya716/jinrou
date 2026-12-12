import styled from '../util/styled';
import { phone } from '../common/media';
import { isMobileApp } from './mode';
import { AppWrapper as Base, SectionWrapper } from '../pages/mypage/elements';
import {
  LinksWrapper,
  LinkElement,
  LinkTitle,
  LinkDescription,
  LineSeparator,
} from '../pages/mypage/links/elements';

// Component selectors track the original styled elements without relying on generated class names.
export const AppWrapper = !isMobileApp
  ? Base
  : styled(Base)`
      ${phone`
    padding: 0 var(--gutter) 12px;
    h2 { display: flex; align-items: center; gap: 8px; }
    h2 button { margin-left: auto; }
    input:not([type="checkbox"]) { width: 100%; }
    hr { border: 0; border-bottom: 1px solid var(--line); }
    table { max-width: 100%; }
    ${SectionWrapper} {
      padding: 6px 0 16px;
      border-color: var(--line);
      margin: 0;
    }
    ${LinksWrapper} {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      margin: 12px 0;
    }
    ${LineSeparator} { display: none; }
    ${LinkElement} {
      min-width: 0;
      margin: 0;
      padding: 14px 10px;
      gap: 6px;
      border: 1px solid #b9bbc2;
      border-radius: 8px;
      color: #000;
      text-align: center;
      overflow-wrap: anywhere;
      svg { font-size: 32px; }
      &[href="/my/prize"], &[href="/thememaker"], &[href="/logout"] {
        grid-column: 1 / -1;
      }
      &:active { background: var(--tint); }
      ${LinkTitle} { font-size: 16px; margin: 0; }
      ${LinkDescription} { font-size: 13px; margin: 0; }
    }
  `};
    `;
