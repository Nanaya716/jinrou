import styled from '../../util/styled';
import { appPhone, phone } from '../../common/media';
import {
  yesColor,
  yesColorText,
  noColor,
  noColorText,
} from '../../common/color';
import {
  smallTextSize,
  formComponentsVerticalMergin,
} from '../../common/style';

const ButtonBase = styled.button`
  appearance: none;

  border: none;
  margin: 6px;
  padding: 0.3em 1em;
  text-align: center;

  font-size: 1.24em;
  font-weight: bold;

  ${phone`
    font-size: 1em;
  `};
  ${appPhone`
    min-height: 44px;
    flex: 1;
    padding: 8px 10px;
    min-width: 0;
    margin: 4px;
    font-size: 15px;
  `};
`;
/**
 * Button with affirmative impression.
 */
export const YesButton = styled(ButtonBase)`
  background-color: ${yesColor};
  color: ${yesColorText};
  ${appPhone`background: var(--blue); color: white;`};
`;
/**
 * Button with negative impression.
 */
export const NoButton = styled(ButtonBase)`
  background-color: ${noColor};
  color: ${noColorText};
  ${appPhone`background: var(--tint); color: var(--ink);`};
`;

/**
 * Table for use in dialog.
 */
export const FormTable = styled.table`
  margin: ${formComponentsVerticalMergin} auto;

  th,
  td {
    border: none;
    vertical-align: middle;
  }
`;

/**
 * Wrapper of simple form component in form.
 */
export const FormControlWrapper = styled.div`
  margin: ${formComponentsVerticalMergin} auto;
  text-align: center;
`;

/**
 * Wrapper of aside text in a dialog.
 */
export const FormAsideText = styled.div`
  margin: ${formComponentsVerticalMergin} 0;

  text-align: right;
  font-size: ${smallTextSize};
`;

/**
 * Wrapper of error message in a dialog.
 */
export const FormErrorMessage = styled.div`
  margin: ${formComponentsVerticalMergin} 0;

  color: red;
  font-size: ${smallTextSize};
`;
/**
 * Input for form in dialog.
 */
export const FormInput = styled.input`
  background-color: white;
  width: 240px;
  padding: 0.4em;
  border: 1px solid #cccccc;

  &:focus {
    border-color: #83f183;
    outline-color: #83f183;
  }
  &:disabled {
    background-color: #eeeeee;
    color: #888888;
  }
`;

/**
 * Select for form in dialog.
 */
export const FormSelect = styled.select`
  background-color: white;
  width: 240px;
  padding: 0.4em;
  border: 1px solid #cccccc;

  &:focus {
    border-color: #83f183;
    outline-color: #83f183;
  }
  &:disabled {
    background-color: #eeeeee;
    color: #888888;
  }
`;
