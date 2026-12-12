import styled from '../util/styled';
import { phone } from '../common/media';
import { isMobileApp } from './mode';
import { AppWrapper as Base, SectionWrapper } from '../pages/mypage/elements';
import { LinksWrapper, LinkElement } from '../pages/mypage/links/elements';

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
      flex-direction: column;
      margin: 0;
    }
    ${LinkElement} {
      flex-basis: auto;
      display: grid;
      grid-template-columns: 32px minmax(0, 1fr);
      margin: 0;
      border: none;
      border-bottom: 1px solid var(--line);
      padding: 10px 0;
      color: var(--blue);
      svg { font-size: 19px; grid-row: 1 / 3; }
      b { font-size: 16px; }
      p { font-size: 13px; }
    }
  `};
    `;
