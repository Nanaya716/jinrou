import * as React from 'react';
import { IsPhone } from '../common/media';
import { LoginFormContents, LoginFormFooter } from '../common/login-form';
import { WideButton } from '../common/button';
import { I18nProvider } from '../i18n';
import { TopPage } from '../pages/top-page/component';
import {
  ContentsWrapper,
  ErrorLine,
  Footer,
  FormWrapper,
} from '../pages/top-page/elements';
import { Features } from '../pages/top-page/features';
import { IPlaceOptions } from '../pages/top-page/place';
import { mountReact } from '../util/react-root';
import { MobileIcon } from './icon';
import { AppWrapper, Introduction } from './login-styles';

type Props = Omit<IPlaceOptions, 'node'>;

export function place({ node, ...props }: IPlaceOptions) {
  return mountReact(
    node,
    <IsPhone>
      {phone => (phone ? <LoginPage {...props} /> : <TopPage {...props} />)}
    </IsPhone>,
  );
}

function LoginPage({ i18n, onLogin, onSignup }: Props) {
  const [signup, setSignup] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const account = React.useRef<HTMLInputElement>(null);
  const password = React.useRef<HTMLInputElement>(null);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !account.current || !password.current) return;
    const credentials = {
      userId: account.current.value,
      password: password.current.value,
    };
    setBusy(true);
    try {
      const result = signup
        ? await onSignup(credentials)
        : await onLogin({ ...credentials, rememberMe: true });
      setError(
        result.error && !signup
          ? i18n.t('top_client:app.loginError')
          : result.error || '',
      );
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <I18nProvider i18n={i18n}>
      <Introduction>{i18n.t('top_client:app.description')}</Introduction>
      <AppWrapper>
        <ContentsWrapper>
          <div className="auth-switch">
            {[false, true].map(register => (
              <button
                key={String(register)}
                type="button"
                aria-pressed={register === signup}
                disabled={busy}
                onClick={() => {
                  setSignup(register);
                  setError('');
                }}
              >
                {i18n.t(
                  register
                    ? 'top_client:signup.title'
                    : 'common:loginForm.title',
                )}
              </button>
            ))}
          </div>
          <FormWrapper onSubmit={submit}>
            <LoginFormContents
              key={String(signup)}
              signup={signup}
              userIdRef={account}
              passwordRef={password}
            />
            {signup && (
              <p>
                {i18n.t('top_client:signup.notice.notice1')}
                {i18n.t('top_client:signup.notice.notice2')}
                <a href="/app/manual/prohibited">
                  {i18n.t('top_client:signup.notice.manualLink')}
                </a>
              </p>
            )}
            <ErrorLine role="alert">{error}</ErrorLine>
            <WideButton disabled={busy}>
              {busy
                ? signup
                  ? '注册中…'
                  : '登录中…'
                : i18n.t(
                    signup ? 'top_client:signup.title' : 'common:loginForm.ok',
                  )}
            </WideButton>
            {!signup && <LoginFormFooter />}
          </FormWrapper>
          <a className="watch-link" href="/app/rooms">
            先去观战 <MobileIcon name="ArrowRight" size={17} />
          </a>
          <Features i18n={i18n} />
        </ContentsWrapper>
        <Footer>
          {i18n.t('top_client:footer.text')} (
          <a
            href="https://github.com/uhyo/jinrou"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          )
        </Footer>
      </AppWrapper>
    </I18nProvider>
  );
}
