import styled from '../../util/styled';
import {
  lightBorderColor,
  activeButtonColor,
  activeButtonTextColor,
  subActiveButtonColor,
  subActiveButtonTextColor,
} from '../color';
import { contentMargin } from './style';
import { appPhone, phone } from '../media';

/**
 * Color used for borders.
 */
export const borderColor = lightBorderColor;

/**
 * Props of button.
 */
export interface IPropButton {
  children?: React.ReactNode;
  /**
   * make it slim button.
   */
  slim?: boolean;
  /**
   * expand to parent width.
   */
  expand?: boolean;
}

/**
 * Reusable button.
 */
export const Button = styled.button<IPropButton>`
  display: inline-block;
  margin: ${contentMargin}px;
  background-color: white;
  border: 1px solid ${borderColor};
  border-radius: 3px;
  padding: ${props => (props.slim ? '4px 5px' : '8px 10px')};
  width: ${props => (props.expand ? '100%' : 'auto')};
  font-size: 0.9rem;
  text-align: center;

  ${phone`
    font-size: 0.75rem;
  `};
  ${appPhone`
    box-sizing: border-box;
    min-height: 42px;
    margin: 3px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink);
    font-size: 14px;
  `};
`;

/**
 * Button which may have pretty background.
 */
export const ActiveButton = styled(Button)<{
  active?: boolean;
}>`
  ${props =>
    props.active
      ? `
  background-color: ${activeButtonColor};
  color: ${activeButtonTextColor};
  `
      : ''};
  ${appPhone`
    ${props =>
      props.active &&
      'background: var(--blue); border-color: var(--blue); color: white;'}
  `};
`;

export const SubActiveButton = styled(Button)<{
  active?: boolean;
}>`
  ${props =>
    props.active
      ? `
  background-color: ${subActiveButtonColor};
  color: ${subActiveButtonTextColor};
  `
      : ''};
`;
