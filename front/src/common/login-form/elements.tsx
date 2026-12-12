import styled from '../../util/styled';
import { formComponentsVerticalMergin } from '../style';
import { appPhone, phone } from '../media';

/**
 * @package
 */
export const FormWrapper = styled.div`
  margin: ${formComponentsVerticalMergin} 0;
  display: grid;

  grid-template:
    'namelabel nameinput' 1fr
    'passlabel passinput' 1fr / max-content max-content;
  gap: 2px;
  justify-content: center;

  ${phone`
    grid-template:
      'namelabel' auto
      'nameinput' 1fr
      'passlabel' auto
      'passinput' 1fr / max-content;
  `};
  ${appPhone`
    grid-template-columns: minmax(0, 1fr);
    gap: 7px;
    label { font-size: 14px; }
    label:not(:first-child) { margin-top: 9px; }
    > span { position: relative; }
    input { min-height: 46px; width: 100%; }
    > span:last-child input { padding-right: 46px !important; }
    button {
      position: absolute;
      inset: 0 0 0 auto;
      background: transparent;
      border: none;
      color: var(--muted);
      width: 46px;
    }
  `};
`;

/**
 * @package
 */
export const Label = styled.label`
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
`;

/**
 * @package
 */
export const LabelInner = styled.span`
  font-weight: bold;
`;
