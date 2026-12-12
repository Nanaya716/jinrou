import * as React from 'react';
import styled from '../util/styled';
import { FormDesc } from '../pages/game-view/defs';
import { Form, IPropJobForms } from '../pages/game-view/job-forms';
import {
  JobFormsWrapper,
  FormWrapper,
  FormStatusLine,
  FormName,
  FormTypeWrapper,
  FormContent,
  OptionLabel,
} from '../pages/game-view/job-forms/elements';

export function MobileActions({ forms, onSubmit }: IPropJobForms) {
  return (
    <Actions>
      {forms.map(form => (
        <Form
          key={`${form.objid}-${form.type}`}
          form={form}
          onSubmit={onSubmit}
        >
          {form.type === '_day' ? (
            <MobileBallot options={form.options} />
          ) : null}
        </Form>
      ))}
    </Actions>
  );
}

// Use the normal form submission path, including objid and commandname.
function MobileBallot({ options }: Pick<FormDesc, 'options'>) {
  const [target, setTarget] = React.useState<string | null>(null);
  const selected = options.find(option => option.value === target);
  return (
    <>
      <div className="vote-targets" role="radiogroup" aria-label="投票对象">
        {options.map(({ name, value }) => (
          <OptionLabel key={value}>
            <bdi>{name}</bdi>
            <input
              type="radio"
              name="target"
              required
              value={value}
              checked={value === target}
              onChange={() => setTarget(value)}
            />
          </OptionLabel>
        ))}
      </div>
      <div className="vote-footer">
        <div>
          <strong aria-live="polite">
            {selected ? (
              <>
                投给 <bdi>{selected.name}</bdi>
              </>
            ) : (
              '请选择投票对象'
            )}
          </strong>
          <p>本轮投票提交后无法更改</p>
        </div>
        <input
          type="submit"
          name="submitForm"
          disabled={!selected}
          value="确认投票"
        />
      </div>
    </>
  );
}

const Actions = styled(JobFormsWrapper)`
  ${FormWrapper} {
    margin: 0;
    padding: 6px 0;
    color: var(--ink);
    &:not(:first-child) {
      border-top: 1px solid var(--line);
    }
    font-size: 15px;
    input[type='submit'],
    button {
      min-height: 44px;
      max-width: 100%;
      margin: 3px;
      border: 0;
      border-radius: 8px;
      padding: 8px 15px;
      background: var(--blue);
      color: white;
      font-size: inherit;
    }
    input[type='radio'] {
      flex: none;
      margin: 0;
      width: 16px;
      height: 16px;
    }
    select,
    textarea {
      width: 100%;
    }
  }
  ${FormStatusLine} {
    align-items: center;
    gap: 8px;
    padding-block: 4px;
  }
  ${FormName} {
    padding: 0;
    background: none;
    font-size: 16px;
    font-weight: bold;
  }
  ${FormContent} {
    padding-inline: 0;
    .vote-targets {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .vote-targets label {
      margin: 0;
      justify-content: flex-end;
    }
    .vote-footer {
      position: sticky;
      bottom: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding-top: 12px;
      padding-bottom: var(--safe-bottom);
      margin-top: 12px;
      border-top: 1px solid var(--line);
      background: white;
      p {
        margin: 2px 0 0;
        font-size: 12px;
        color: var(--muted);
      }
      input {
        flex: none;
        margin: 0;
      }
    }
  }
  ${OptionLabel} {
    box-sizing: border-box;
    max-width: 100%;
    display: inline-flex;
    align-items: center;
    flex-direction: row-reverse;
    min-height: 44px;
    margin: 2px 4px 2px 0;
    padding: 0 8px;
    background: var(--tint);
    border: 1px solid transparent;
    border-radius: 8px;
    gap: 7px;
    overflow-wrap: anywhere;
    &:hover {
      background: var(--tint);
      box-shadow: none;
    }
    &:has(:checked) {
      border-color: var(--blue);
      background: var(--blue-tint);
      color: var(--blue);
      font-weight: 600;
    }
  }
  ${FormTypeWrapper} {
    border-radius: 5px;
    font-size: 12px;
    padding: 2px 7px;
    color: var(--muted);
    background: var(--tint);
    &[data-required] {
      color: #a52b34;
      background: #ffebec;
    }
  }
`;
