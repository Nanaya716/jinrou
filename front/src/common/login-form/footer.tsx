import * as React from 'react';
import { useI18n } from '../../i18n/react';
import styled from '../../util/styled';
import { formLinkColor } from '../color';
import { contentMargin } from '../forms/style';
import { smallTextSize } from '../style';
import { isMobileApp } from '../../mobile/mode';
import { appPhone } from '../media';

interface Props {
  /**
   * Whether to show sign up link.
   */
  signup?: boolean;
  /**
   * Called when content of footer causes a move to another page.
   * TODO: remove need of this prop
   */
  onCancel?(): void;
}
/**
 * Show the footer of login form.
 * @internal
 */
export const LoginFormFooter = ({ signup, onCancel }: Props) => {
  const t = useI18n('common');

  return (
    <FooterWrapper>
      <a
        href="/reset"
        target={isMobileApp ? undefined : '_blank'}
        onClick={isMobileApp ? onCancel : undefined}
      >
        {t('loginForm.passwordReset')}
      </a>
      {signup ? (
        <>
          {'　'}
          <a href="/" onClick={onCancel}>
            {t('loginForm.signup')}
          </a>
        </>
      ) : null}
      {'　'}
      <a
        href="/manual/login"
        target={isMobileApp ? undefined : '_blank'}
        onClick={isMobileApp ? onCancel : undefined}
      >
        {t('loginForm.help')}
      </a>
    </FooterWrapper>
  );
};

const FooterWrapper = styled.div`
  margin: ${contentMargin}px 0;

  text-align: right;
  font-size: ${smallTextSize};

  a {
    color: ${formLinkColor};
  }
  ${appPhone`
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 3px 0 0;
    a {
      box-sizing: border-box;
      min-height: 44px;
      min-width: 44px;
      padding: 11px 0;
      color: var(--blue);
      text-decoration: none;
    }
  `};
`;
