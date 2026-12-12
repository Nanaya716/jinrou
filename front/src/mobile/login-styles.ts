import styled from '../util/styled';
import {
  AppWrapper as Base,
  ContentsWrapper,
  FormWrapper,
  ErrorLine,
  FeaturesHeading,
  FeatureWrapper,
  FeatureIcon,
  Footer,
} from '../pages/top-page/elements';

export const Introduction = styled.p`
  padding: 11px 10px;
  text-align: center;
  background: var(--blue);
  color: white;
  font-size: clamp(12px, 3.5vw, 14px);
  line-height: 1.55;
`;

export const AppWrapper = styled(Base)`
  padding: 5px var(--gutter) 20px;
  ${ContentsWrapper} {
    width: 100%;
    .auth-switch {
      display: flex;
      border-bottom: 1px solid var(--line);
    }
    .auth-switch button {
      flex: 1;
      min-height: 48px;
      background: white;
      border: none;
      color: var(--muted);
      font-size: 17px;
    }
    button[aria-pressed='true'] {
      font-weight: 700;
      color: var(--blue);
      box-shadow: inset 0 -3px var(--blue);
    }
    .watch-link {
      display: block;
      margin: 0 0 24px;
      padding: 12px;
      background: var(--tint);
      border-radius: 9px;
      text-align: center;
      text-decoration: none;
      font-weight: 600;
      color: var(--blue);
    }
  }
  ${FormWrapper} {
    margin: 9px 0;
    padding: 0;
    border: none;
    h2 {
      display: none;
    }
    > button {
      margin-top: 8px;
      width: 100%;
      min-height: 48px;
      border: 0;
      border-radius: 9px;
      background: var(--blue);
      color: white;
      font-weight: 650;
    }
    a {
      display: inline-block;
    }
  }
  ${ErrorLine} {
    height: auto;
    font-size: 14px;
    color: #ae2336;
  }
  ${FeaturesHeading} {
    font-size: 18px;
    font-weight: 650;
    padding-bottom: 12px;
    color: var(--ink);
    border-color: var(--line);
    margin-bottom: 0;
  }
  ${FeatureWrapper} {
    padding-block: 16px;
    border-bottom: 1px solid var(--line);
    margin: 0;
    grid-template-columns: 36px 1fr;
    svg {
      font-size: 20px;
      color: var(--blue);
    }
    p {
      line-height: 1.65;
      color: var(--muted);
    }
  }
  ${FeatureIcon} {
    align-items: flex-start;
    padding: 5px 12px 0 0;
  }
  ${Footer} {
    padding: 16px 0;
    color: var(--muted);
    text-align: center;
  }
`;
