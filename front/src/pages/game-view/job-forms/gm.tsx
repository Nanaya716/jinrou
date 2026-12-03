import * as React from 'react';
import styled from 'styled-components';
import { TranslationFunction } from '../../../i18n';
import {
  FormDesc,
  FormOption,
  GameMasterFormData,
  getFormData,
  GMBallot,
  GMRoleNode,
} from '../defs';
import { OptionLabel } from './elements';

type RoleOperation = 'changeRole' | 'stackRole' | 'addStatus';
type Operation = RoleOperation | 'protection' | 'editVote';
type GMCommand = (command: string, fields?: Record<string, string>) => void;
const operations: Operation[] = [
  'changeRole',
  'stackRole',
  'addStatus',
  'protection',
  'editVote',
];

interface Props {
  form: FormDesc & { type: 'GameMaster' };
  t: TranslationFunction;
  onSubmit: (query: Record<string, string>) => void;
}

export function GameMasterForm({ form, t, onSubmit }: Props) {
  const data = getFormData(form);
  const [advanced, setAdvanced] = React.useState(false);
  const [target, setTarget] = React.useState('');
  const [selected, setSelected] = React.useState<Operation>('changeRole');
  const panel = advanced ? data : undefined;
  const available = operations.filter(
    op =>
      op === 'editVote' ||
      (panel?.players && (op !== 'changeRole' || panel.canChangeRole)),
  );
  const operation = available.includes(selected) ? selected : available[0];
  const player = panel?.players?.find(p => p.id === target);
  const ballot = panel?.ballot;
  const votes = new Map(ballot?.votes.map(v => [v.voter, v]));
  const names = new Map(form.options.map(p => [p.value, p.name]));
  const vote = votes.get(target);
  const wards = player ? protectionCount(player.role) : 0;
  const send: GMCommand = (commandname, fields) =>
    onSubmit({
      jobtype: form.type,
      objid: form.objid,
      target,
      commandname,
      ...fields,
    });
  const apply: GMCommand = (command, fields) => {
    if (panel && target) send(command, { advanced: 'yes', ...fields });
  };

  function renderAction() {
    if (!target || !panel) return t('GameMaster.choosePlayer');
    if (operation === 'editVote') {
      if (!ballot) return t('GameMaster.noVoting');
      if (!vote) return t('GameMaster.selectVoter');
      return (
        <VoteEditor
          key={JSON.stringify([ballot.round, target, vote.to, vote.power])}
          ballot={ballot}
          vote={vote}
          options={form.options}
          send={apply}
          t={t}
        />
      );
    }
    if (!player) return t('GameMaster.choosePlayer');
    const structure = JSON.stringify(player.role);
    if (operation === 'protection') {
      return (
        <>
          <input
            type="button"
            value={t('GameMaster.grantProtection')}
            onClick={() => apply('grantProtection', { structure })}
          />
          <input
            type="button"
            value={t('GameMaster.removeProtection')}
            disabled={!wards}
            onClick={() => apply('removeProtection', { structure })}
          />
        </>
      );
    }
    return (
      <RoleAction
        key={`${operation}-${structure}`}
        operation={operation}
        structure={structure}
        target={target}
        options={form.options}
        data={panel}
        send={apply}
        t={t}
      />
    );
  }

  return (
    <>
      <p>
        {t('GameMaster.deadalive')}：
        <input
          type="button"
          value={t('GameMaster.kill')}
          disabled={!target}
          onClick={() => send('kill')}
        />{' '}
        <input
          type="button"
          value={t('GameMaster.revive')}
          disabled={!target}
          onClick={() => send('revive')}
        />{' '}
        {data && (
          <label>
            <input
              type="checkbox"
              checked={advanced}
              onChange={e => setAdvanced(e.target.checked)}
            />
            {t('GameMaster.advanced')}
          </label>
        )}
      </p>
      <p>
        {t('GameMaster.time')}：
        <input
          type="button"
          value={t('GameMaster.longer', { count: 30 })}
          onClick={() => send('longer')}
        />{' '}
        <input
          type="button"
          value={t('GameMaster.shorter', { count: 30 })}
          onClick={() => send('shorter')}
        />
      </p>
      <p>
        {form.options.map(({ name, value }) => {
          const row = operation === 'editVote' && votes.get(value);
          return (
            <OptionLabel key={value}>
              <bdi>{name}</bdi>
              <input
                type="radio"
                name="target"
                value={value}
                checked={target === value}
                onChange={() => setTarget(value)}
              />
              {row &&
                t('GameMaster.ballotSummary', {
                  name: names.get(row.to),
                  count: row.power,
                })}
            </OptionLabel>
          );
        })}
      </p>
      {panel && (
        <AdvancedPart>
          {player && (
            <p>
              <bdi>
                <strong>{names.get(target)}</strong>
              </bdi>
              {'　'}
              {t('GameMaster.primaryRole')} {roleDescription(player.role, t)}
              {(wards > 0 || operation === 'protection') && (
                <>　{t('GameMaster.protectionCount', { count: wards })}</>
              )}
            </p>
          )}
          <Controls>
            <label>
              {t('GameMaster.action')}　
              <select
                value={operation}
                onChange={e => setSelected(e.target.value as Operation)}
              >
                {available.map(op => (
                  <option key={op} value={op}>
                    {t(`GameMaster.${op}`)}
                  </option>
                ))}
              </select>
            </label>
            {renderAction()}
          </Controls>
        </AdvancedPart>
      )}
    </>
  );
}

function statusName(type: string, t: TranslationFunction) {
  return t(`roles:${type}.name`, {
    defaultValue: t(`GameMaster.statusNames.${type}`, {
      defaultValue: t(`roles:jobname.${type}`, { defaultValue: type }),
    }),
  });
}

function roleDescription(
  node: GMRoleNode,
  t: TranslationFunction,
  grouped = false,
): string {
  const subroles: string[] = [];
  const statuses: string[] = [];
  function readRole(part: GMRoleNode): string {
    if (!part.main)
      return t(`roles:jobname.${part.type}`, { defaultValue: part.type });
    const sub = part.sub && roleDescription(part.sub, t, true);
    if (part.type === 'Chemical' && sub)
      return `${roleDescription(part.main, t, true)} × ${sub}`;
    const main = readRole(part.main);
    if (part.type === 'Complex') {
      if (sub) subroles.push(sub);
    } else if (part.type === 'MagicalGirlKit' && sub) {
      subroles.push(t('GameMaster.kitRole', { role: sub }));
    } else if (part.type !== 'HolyProtected' && part.type !== 'Chemical') {
      const name = statusName(part.type, t);
      // Older games stored the hero's Guard on the awakening marker.
      if (part.type === 'HeroAwakened' && sub) {
        subroles.push(sub);
        statuses.push(name);
      } else {
        statuses.push(sub ? `${name}（${sub}）` : name);
      }
    }
    return main;
  }
  const parts = [readRole(node)];
  if (subroles.length)
    parts.push(`${t('GameMaster.secondaryRole')} ${subroles.join('、')}`);
  if (statuses.length)
    parts.push(`${t('GameMaster.attachedStatus')} ${statuses.join('、')}`);
  const description = parts.join('　');
  return grouped && (parts.length > 1 || node.type === 'Chemical')
    ? `（${description}）`
    : description;
}

function protectionCount(node?: GMRoleNode): number {
  if (!node) return 0;
  return (
    Number(node.type === 'HolyProtected') +
    protectionCount(node.main) +
    protectionCount(node.sub)
  );
}

function RoleAction({
  operation,
  structure,
  target,
  options,
  data,
  send,
  t,
}: {
  operation: RoleOperation;
  structure: string;
  target: string;
  options: FormOption[];
  data: GameMasterFormData;
  send: GMCommand;
  t: TranslationFunction;
}) {
  const [choice, setChoice] = React.useState('');
  const [keep, setKeep] = React.useState(true);
  const [partner, setPartner] = React.useState('');
  const status = operation === 'addStatus';
  const pair = status && choice === 'Friend';
  const partnerPlayer = pair && data.players.find(p => p.id === partner);
  const submit = () => {
    const fields: Record<string, string> = { structure };
    if (status) fields.status = choice;
    else fields.role = choice;
    if (operation === 'changeRole') fields.keepStatuses = keep ? 'yes' : 'no';
    if (partnerPlayer) {
      fields.partner = partnerPlayer.id;
      fields.partnerStructure = JSON.stringify(partnerPlayer.role);
    }
    send(operation, fields);
  };
  return (
    <>
      <select
        aria-label={t(status ? 'GameMaster.status' : 'GameMaster.role')}
        value={choice}
        onChange={e => setChoice(e.target.value)}
      >
        <option value="">
          {t(status ? 'GameMaster.chooseStatus' : 'GameMaster.chooseRole')}
        </option>
        {(status ? data.statuses : data.roles).map(id => (
          <option key={id} value={id}>
            {status ? statusName(id, t) : t(`roles:jobname.${id}`)}
          </option>
        ))}
      </select>
      {operation === 'changeRole' && (
        <label>
          <input
            type="checkbox"
            checked={keep}
            onChange={e => setKeep(e.target.checked)}
          />
          {t('GameMaster.keepStatuses')}
        </label>
      )}
      {pair && (
        <label>
          {t('GameMaster.partner')}　
          <select value={partner} onChange={e => setPartner(e.target.value)}>
            <option value="">{t('GameMaster.choosePlayer')}</option>
            {options
              .filter(p => p.value !== target)
              .map(p => (
                <option key={p.value} value={p.value}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <input
        type="button"
        value={t('GameMaster.confirm')}
        disabled={!choice || (pair && !partnerPlayer)}
        onClick={submit}
      />
    </>
  );
}

function VoteEditor({
  ballot,
  vote,
  options,
  send,
  t,
}: {
  ballot: GMBallot;
  vote: GMBallot['votes'][number];
  options: FormOption[];
  send: GMCommand;
  t: TranslationFunction;
}) {
  const candidates = options.filter(
    p =>
      ballot.candidates.includes(p.value) &&
      (ballot.selfVote || p.value !== vote.voter),
  );
  const [to, setTo] = React.useState(vote.to);
  const [power, setPower] = React.useState(String(vote.power));
  const validPower =
    power === String(vote.power) ||
    (/^\d+$/.test(power) && Number(power) <= ballot.maxPower);
  const valid = candidates.some(p => p.value === to) && validPower;
  return (
    <>
      <label>
        {t('GameMaster.voteTo')}　
        <select value={to} onChange={e => setTo(e.target.value)}>
          <option value="">{t('GameMaster.choosePlayer')}</option>
          {candidates.map(p => (
            <option key={p.value} value={p.value}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('GameMaster.votePower')}　
        <input
          type="number"
          min="0"
          max={ballot.maxPower}
          step="1"
          value={power}
          onChange={e => setPower(e.target.value)}
        />
      </label>
      <input
        type="button"
        value={t('GameMaster.saveVote')}
        disabled={!valid || (to === vote.to && Number(power) === vote.power)}
        onClick={() =>
          send('editVote', {
            round: ballot.round,
            oldTo: vote.to,
            oldPower: String(vote.power),
            voteTo: to,
            power,
          })
        }
      />
    </>
  );
}

const AdvancedPart = styled.div`
  border-top: 1px solid #ccc;
  margin-top: 4px;
  padding-top: 2px;
  overflow-wrap: anywhere;
`;
const Controls = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  margin: 4px 0;
  select {
    max-width: 100%;
  }
`;
