import styled from '../../../util/styled';
import { appPhone, phone } from '../../../common/media';

/**
 * Columns definition of fixed-size log layout.
 */
const fixedSizeGridColumnsPC = '16px 10em 1fr auto';
const fixedSizeGridColumnsPhone = '16px 1fr auto';
/**
 * Wrapper of whole logs.
 */
export const LogWrapper = styled.div<{
  /**
   * Whether the UI is in "fixed-size mode".
   */
  fixedSize: boolean;
  /**
   * Callback for click to reset log pickup filter (double-click detection).
   */
  onClick?: (e: React.MouseEvent) => void;
}>`
  width: 100%;
  display: ${props => (props.fixedSize ? 'block' : 'grid')};
  grid-template-columns:
    minmax(8px, max-content)
    fit-content(10em)
    1fr
    auto;
  ${phone`
    grid-template-columns:
      minmax(8px, max-content)
      1fr
      auto;
    grid-auto-flow: row dense;
  `};
  ${appPhone`
    --base-font-size: ${({ theme }) =>
      ({
        large: '1.0625rem',
        normal: '.9375rem',
        small: '.8125rem',
        'very-small': '.6875rem',
      }[theme.user.phoneFontSize])};
  `};
`;

/**
 * Wrapper of chunk, used in fixed-size mode.
 */
export const FixedSizeChunkWrapper = styled.div<{
  visible: boolean;
}>`
  contain: layout paint style;
  display: ${({ visible }) => (visible ? 'block' : 'none')};
`;

/**
 * Wrapper of one log line, used in fixed-size layout.
 */
export const FixedSizeLogRow = styled.div`
  contain: layout paint style;
  box-shadow: 0 1px 0 var(--jf-log-bg);
  display: grid;
  grid-template-columns: ${fixedSizeGridColumnsPC};
  ${phone`
    grid-template-columns: ${fixedSizeGridColumnsPhone};
    grid-auto-flow: row dense;
  `};
  ${appPhone`
    /* Only the name row needs a column for the avatar. */
    grid-template-columns: auto minmax(0, 1fr) auto;
    background: var(--jf-log-bg);
    box-shadow: none;
    border-bottom: 1px solid rgba(128, 128, 144, 0.22);
  `};
`;

/**
 * Wrapper of log rendering pending indicator.
 */
export const PendingLogMessage = styled.div`
  grid-column: 1 / -1;
  padding: 0.7em 1em;
  background-color: #929292;
  color: #f4f4f4;
  font-size: calc(0.8 * var(--base-font-size));
  text-align: center;
`;
