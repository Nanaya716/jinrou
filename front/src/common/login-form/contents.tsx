import { useI18n } from '../../i18n/react';
import * as React from 'react';
import { FormInput } from '../../dialog/components/parts';
import { FormWrapper, Label, LabelInner } from './elements';
import { useUniqueId } from '../../util/useUniqueId';
import { isMobileApp } from '../../mobile/mode';
import { MobileIcon } from '../../mobile/icon';

interface Props {
  /**
   * ref to userid input
   */
  userIdRef?: React.RefObject<HTMLInputElement>;
  /**
   * ref to password input
   */
  passwordRef?: React.RefObject<HTMLInputElement>;
  /**
   * Whether this is for signup form.
   */
  signup?: boolean;
}

/**
 * Show the main contents of login form.
 * @internal
 */
export const LoginFormContents = ({
  userIdRef,
  passwordRef,
  signup,
}: Props) => {
  const t = useI18n('common');
  const nameInputId = useUniqueId();
  const passwordInputId = useUniqueId();
  const [visible, setVisible] = React.useState(false);
  return (
    <FormWrapper>
      <Label htmlFor={nameInputId}>
        <LabelInner>{t('loginForm.userid')}</LabelInner>
      </Label>
      <span>
        <FormInput
          ref={userIdRef}
          id={nameInputId}
          type="text"
          autoComplete="username"
          autoCapitalize={isMobileApp ? 'none' : undefined}
          spellCheck={isMobileApp ? false : undefined}
          enterKeyHint={isMobileApp ? 'next' : undefined}
          placeholder={
            isMobileApp
              ? signup
                ? '英文字母、数字或下划线'
                : '输入账号'
              : undefined
          }
          required
        />
      </span>
      <Label htmlFor={passwordInputId}>
        <LabelInner>{t('loginForm.password')}</LabelInner>
      </Label>
      <span>
        <FormInput
          ref={passwordRef}
          id={passwordInputId}
          type={visible ? 'text' : 'password'}
          autoComplete={signup ? 'new-password' : 'current-password'}
          enterKeyHint={isMobileApp ? 'go' : undefined}
          placeholder={
            isMobileApp ? (signup ? '设置密码' : '输入密码') : undefined
          }
          required
        />
        {isMobileApp && (
          <button
            type="button"
            className="phone-only"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? '隐藏密码' : '显示密码'}
          >
            <MobileIcon name={visible ? 'EyeOff' : 'Eye'} />
          </button>
        )}
      </span>
    </FormWrapper>
  );
};
