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
type GMCommand = (command: string, fields?: Record<string, string>) => void;
interface Props {
  form: FormDesc & { type: 'GameMaster' };
  t: TranslationFunction;
  onSubmit: (query: Record<string, string>) => void;
}

export function GameMasterForm({ form, t, onSubmit }: Props) {
  const data = getFormData(form);
  const [advanced, setAdvanced] = React.useState(false);
  const [target, setTarget] = React.useState('');
  const [editingVote, setEditingVote] = React.useState(false);
  const panel = advanced ? data : undefined;
  const player = panel?.players?.find(p => p.id === target);
  const ballot = panel?.ballot;
  const votes = new Map(ballot?.votes.map(v => [v.voter, v]));
  const names = new Map(form.options.map(p => [p.value, p.name]));
  const vote = votes.get(target);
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

  function renderVote() {
    if (!target) return t('GameMaster.choosePlayer');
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
          const row = editingVote && votes.get(value);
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
          <Controls>
            <strong>
              <bdi>{names.get(target) || t('GameMaster.choosePlayer')}</bdi>
            </strong>
            <button
              type="button"
              aria-pressed={editingVote}
              onClick={() => setEditingVote(!editingVote)}
            >
              {t(
                editingVote ? 'GameMaster.manageRoles' : 'GameMaster.editVote',
              )}
            </button>
          </Controls>
          {editingVote ? (
            <Controls>{renderVote()}</Controls>
          ) : player ? (
            <PlayerEditor
              key={JSON.stringify([target, player.role])}
              player={player}
              options={form.options}
              data={panel}
              send={apply}
              t={t}
            />
          ) : null}
        </AdvancedPart>
      )}
    </>
  );
}

function statusName(type: string, t: TranslationFunction) {
  return (
    t(`roles:GameMaster.statusInfo.${type}.name`, { defaultValue: '' }) ||
    t(`roles:${type}.name`, {
      defaultValue: t(`GameMaster.statusNames.${type}`, {
        defaultValue: t(`roles:jobname.${type}`, { defaultValue: type }),
      }),
    })
  );
}

function StatusDetails({ type, t }: { type: string; t: TranslationFunction }) {
  const info = `roles:GameMaster.statusInfo.${type}`;
  const effect = t(`${info}.effect`, { defaultValue: '' });
  if (!effect) return null;
  return (
    <StatusNote>
      <strong>{statusName(type, t)}</strong>
      <div>
        <DurationLabel>{t('GameMaster.duration')}</DurationLabel>
        {'　'}
        {t(`${info}.duration`)}
      </div>
      <div>
        <EffectLabel>{t('GameMaster.effect')}</EffectLabel>
        {'　'}
        {effect}
      </div>
    </StatusNote>
  );
}

interface Layer {
  node: GMRoleNode;
  label: string;
  partner?: string;
  bundled: boolean;
}

// A regular wrapper owns its sub-role. Chemical keeps both primary roles.
function describeLayers(
  node: GMRoleNode,
  options: FormOption[],
  t: TranslationFunction,
) {
  const roles: Layer[] = [];
  const statuses: Layer[] = [];
  function read(part: GMRoleNode, owner?: string): string {
    if (!part.main)
      return t(`roles:jobname.${part.type}`, { defaultValue: part.type });
    const main = read(part.main, owner);
    if (part.type === 'Chemical')
      return part.sub ? `${main} × ${read(part.sub, owner)}` : main;
    const role = part.type === 'Complex' || part.type === 'MagicalGirlKit';
    let sub: string | undefined;
    if (part.sub) {
      let base = part.sub;
      while (base.main) base = base.main;
      sub = read(
        part.sub,
        t(`roles:jobname.${base.type}`, { defaultValue: base.type }),
      );
    }
    if (part.type === 'Complex' && !sub) return main;
    const partner = options.find(p => p.value === part.partner)?.name;
    let label = statusName(part.type, t);
    if (sub) {
      if (part.type === 'Complex') label = sub;
      else if (part.type === 'MagicalGirlKit')
        label = t('GameMaster.kitRole', { role: sub });
      else label += `（${sub}）`;
    }
    if (owner) label = t('GameMaster.layerOf', { owner, item: label });
    const source = options.find(p => p.value === part.source)?.name;
    if (source && part.source !== part.partner)
      label += `（${t('GameMaster.sourcePlayer')} ${source}）`;
    if (part.amount != null)
      label += `（${t('GameMaster.amountValue', { amount: part.amount })}）`;
    const list = role ? roles : statuses;
    list.push({
      node: part,
      label,
      partner,
      bundled: !!part.sub && (!role || !!part.sub.main),
    });
    return main;
  }
  const primary = read(node);
  return { primary, roles, statuses };
}

function PlayerEditor({ player, options, data, send, t }: EditorProps) {
  const [editing, setEditing] = React.useState<RoleOperation>();
  const [pending, setPending] = React.useState<Layer>();
  const { primary, roles, statuses } = describeLayers(player.role, options, t);
  const structure = JSON.stringify(player.role);
  const name = options.find(p => p.value === player.id)?.name;
  function edit(operation: RoleOperation) {
    setPending(undefined);
    setEditing(editing === operation ? undefined : operation);
  }
  function group(title: string, items: Layer[], operation: RoleOperation) {
    return (
      <Controls>
        <strong>{t(title)}</strong>
        {!items.length && <Empty>{t('GameMaster.empty')}</Empty>}
        {items.map(item => {
          const text = item.partner
            ? `${item.label}（${item.partner}）`
            : item.label;
          const same = items.filter(
            other =>
              other.label === item.label && other.partner === item.partner,
          );
          const label =
            same.length > 1
              ? t('GameMaster.duplicate', {
                  item: text,
                  index: same.indexOf(item) + 1,
                })
              : text;
          return (
            <Chip
              key={item.node.id}
              type="button"
              aria-label={t('GameMaster.removeItem', { item: label })}
              aria-pressed={pending?.node.id === item.node.id}
              onClick={() => {
                setEditing(undefined);
                setPending(
                  pending?.node.id === item.node.id
                    ? undefined
                    : { ...item, label },
                );
              }}
            >
              <bdi>{label}</bdi> <span aria-hidden="true">×</span>
            </Chip>
          );
        })}
        <button
          type="button"
          aria-label={t('GameMaster.' + operation)}
          aria-expanded={editing === operation}
          onClick={() => edit(operation)}
        >
          ＋ {t('GameMaster.add')}
        </button>
      </Controls>
    );
  }
  return (
    <>
      <Controls>
        <strong>{t('GameMaster.primaryRole')}</strong>
        {primary}
        {data.canChangeRole && (
          <button
            type="button"
            aria-expanded={editing === 'changeRole'}
            onClick={() => edit('changeRole')}
          >
            {t('GameMaster.change')}
          </button>
        )}
      </Controls>
      {group('GameMaster.secondaryRole', roles, 'stackRole')}
      {group('GameMaster.attachedStatus', statuses, 'addStatus')}
      {editing && (
        <Controls>
          <RoleAction
            key={editing}
            operation={editing}
            player={player}
            options={options}
            data={data}
            send={send}
            t={t}
          />
          <button type="button" onClick={() => setEditing(undefined)}>
            {t('GameMaster.cancel')}
          </button>
        </Controls>
      )}
      {pending && (
        <Controls role="group" aria-live="polite">
          <StatusDetails type={pending.node.type} t={t} />
          <span>
            {pending.partner
              ? t('GameMaster.confirmUnpair', {
                  name,
                  partner: pending.partner,
                  item: statusName(pending.node.type, t),
                })
              : t('GameMaster.confirmRemoval', { name, item: pending.label })}
            {pending.bundled && t('GameMaster.bundled')}
          </span>
          <RemoveButton
            type="button"
            onClick={() =>
              send('removeLayer', { structure, layerId: pending.node.id })
            }
          >
            {t('GameMaster.remove')}
          </RemoveButton>
          <button type="button" onClick={() => setPending(undefined)}>
            {t('GameMaster.cancel')}
          </button>
        </Controls>
      )}
    </>
  );
}

interface EditorProps {
  player: GameMasterFormData['players'][number];
  options: FormOption[];
  data: GameMasterFormData;
  send: GMCommand;
  t: TranslationFunction;
}

function RoleAction({
  operation,
  ...props
}: EditorProps & { operation: RoleOperation }) {
  const { player, data, send, t } = props;
  const [choice, setChoice] = React.useState('');
  const [keep, setKeep] = React.useState(true);
  const [category, setCategory] = React.useState('');
  const [search, setSearch] = React.useState('');
  const status = operation === 'addStatus';
  const term = search.trim().toLowerCase();
  const searchLabel = t(
    status ? 'GameMaster.searchStatus' : 'GameMaster.searchRole',
  );
  const candidates = status
    ? data.statusGroups[category] || data.statuses
    : data.roles;
  const choiceName = (id: string) =>
    status ? statusName(id, t) : t(`roles:jobname.${id}`);
  const choices = candidates.filter(
    id =>
      !term ||
      id.toLowerCase().includes(term) ||
      choiceName(id)
        .toLowerCase()
        .includes(term) ||
      (status &&
        t(`roles:GameMaster.statusInfo.${id}.effect`)
          .toLowerCase()
          .includes(term)),
  );
  const submit = () => {
    const fields: Record<string, string> = {
      structure: JSON.stringify(player.role),
      role: choice,
    };
    if (operation === 'changeRole') fields.keepStatuses = keep ? 'yes' : 'no';
    send(operation, fields);
  };
  return (
    <>
      {status && (
        <select
          aria-label={t('GameMaster.statusCategory')}
          value={category}
          onChange={e => {
            setCategory(e.target.value);
            setChoice('');
          }}
        >
          <option value="">{t('GameMaster.statusGroups.all')}</option>
          {Object.keys(data.statusGroups).map(id => (
            <option key={id} value={id}>
              {t(`GameMaster.statusGroups.${id}`)}
            </option>
          ))}
        </select>
      )}
      <input
        type="search"
        aria-label={searchLabel}
        placeholder={searchLabel}
        value={search}
        onChange={e => {
          setSearch(e.target.value);
          setChoice('');
        }}
      />
      <select
        aria-label={t(status ? 'GameMaster.status' : 'GameMaster.role')}
        value={choice}
        disabled={!choices.length}
        onChange={e => setChoice(e.target.value)}
      >
        <option value="">
          {!choices.length
            ? t(status ? 'GameMaster.noMatches' : 'GameMaster.noRoleMatches')
            : t(status ? 'GameMaster.chooseStatus' : 'GameMaster.chooseRole')}
        </option>
        {choices.map(id => (
          <option key={id} value={id}>
            {choiceName(id)}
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
          {!keep && <strong>{t('GameMaster.confirmClear')}</strong>}
        </label>
      )}
      {status ? (
        choice && <StatusAction key={choice} {...props} status={choice} />
      ) : (
        <input
          type="button"
          value={t('GameMaster.confirm')}
          disabled={!choice}
          onClick={submit}
        />
      )}
    </>
  );
}

// Only job leaves confer eligibility. A status with a similar name is not a role.
function hasRole(node: GMRoleNode, roles: string[]): boolean {
  if (!node.main) return roles.includes(node.type);
  // A stolen job is still displayed to its owner, but is already a Phantom.
  if (node.type === 'PhantomStolen') return roles.includes('Phantom');
  return hasRole(node.main, roles) || (!!node.sub && hasRole(node.sub, roles));
}

function StatusAction({
  status,
  player,
  options,
  data,
  send,
  t,
}: EditorProps & { status: string }) {
  const [partnerId, setPartnerId] = React.useState('');
  const [sourceId, setSourceId] = React.useState('');
  const [kit, setKit] = React.useState('');
  const [amount, setAmount] = React.useState('1');
  const pair = data.statusPairs.includes(status);
  const requiredRoles = data.statusSources[status] || [];
  const optional = status === 'Guarded' || status === 'HolyProtected';
  const others = options.filter(p => p.value !== player.id);
  const sources = data.players.filter(
    p =>
      (p.id !== player.id || status === 'FoxMatchmakerFriend') &&
      hasRole(p.role, requiredRoles),
  );
  const source = sources.find(p => p.id === sourceId);
  const partner = data.players.find(
    p => p.id !== player.id && p.id === partnerId,
  );
  const requiresStreamer =
    status === 'StreamerTrial' && !hasRole(player.role, ['Streamer']);
  const valid =
    !requiresStreamer &&
    (!pair || !!partner) &&
    (!requiredRoles.length || !!source || (optional && !sourceId)) &&
    (status !== 'MagicalGirlKit' || data.kitRoles.includes(kit)) &&
    (status !== 'SpentVotesForGacha' ||
      (/^[1-9]\d*$/.test(amount) && Number.isSafeInteger(Number(amount))));
  function submit() {
    if (!valid) return;
    const fields: Record<string, string> = {
      status,
      structure: JSON.stringify(player.role),
    };
    // A matchmaker needs both the other lover and the originator.
    if (pair && partner) {
      fields.partner = partner.id;
      fields.partnerStructure = JSON.stringify(partner.role);
    }
    if (source) {
      fields[pair ? 'source' : 'partner'] = source.id;
      fields[pair ? 'sourceStructure' : 'partnerStructure'] = JSON.stringify(
        source.role,
      );
    }
    if (status === 'MagicalGirlKit') fields.role = kit;
    if (status === 'SpentVotesForGacha') fields.amount = amount;
    send('addStatus', fields);
  }

  return (
    <>
      <StatusDetails type={status} t={t} />
      {pair && (
        <label>
          {t(
            status === 'Friend' || status === 'FoxMatchmakerFriend'
              ? 'GameMaster.partner'
              : 'GameMaster.otherPlayer',
          )}
          　
          <select
            value={partnerId}
            onChange={e => setPartnerId(e.target.value)}
          >
            <option value="">{t('GameMaster.choosePlayer')}</option>
            {others.map(p => (
              <option key={p.value} value={p.value}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {requiredRoles.length > 0 && (
        <>
          <label>
            {t('GameMaster.sourcePlayer')}　
            <select
              value={sourceId}
              disabled={!sources.length && !optional}
              onChange={e => setSourceId(e.target.value)}
            >
              <option value="">
                {t(
                  optional ? 'GameMaster.defaultGM' : 'GameMaster.choosePlayer',
                )}
              </option>
              {options
                .filter(p => sources.some(s => s.id === p.value))
                .map(p => (
                  <option key={p.value} value={p.value}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <span>
            {t('GameMaster.sourceRoles', {
              roles: requiredRoles.map(r => t(`roles:jobname.${r}`)).join('、'),
            })}
            {!sources.length && !optional && <>　{t('GameMaster.noSource')}</>}
          </span>
        </>
      )}
      {requiresStreamer && <span>{t('GameMaster.requireStreamer')}</span>}
      {status === 'MagicalGirlKit' && (
        <label>
          {t('GameMaster.secondaryRole')}　
          <select value={kit} onChange={e => setKit(e.target.value)}>
            <option value="">{t('GameMaster.chooseRole')}</option>
            {data.kitRoles.map(id => (
              <option key={id} value={id}>
                {t(`roles:jobname.${id}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {status === 'SpentVotesForGacha' && (
        <label>
          {t('GameMaster.amount')}　
          <input
            type="number"
            min={1}
            step={1}
            value={amount}
            onChange={e => setAmount(e.target.value)}
          />
        </label>
      )}
      <input
        type="button"
        value={t('GameMaster.confirm')}
        disabled={!valid}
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
  button,
  input[type='button'] {
    cursor: pointer;
    min-height: 26px;
  }
  label,
  select,
  input {
    max-width: 100%;
    box-sizing: border-box;
  }
  input[type='search'] {
    width: 10em;
  }
  input[type='number'] {
    width: 6em;
  }
`;

const StatusNote = styled.div`
  flex: 1 0 100%;
  min-width: 0;
  padding: 4px 8px;
  box-sizing: border-box;
  border-left: 3px solid #67859d;
  background: #edf3f7;
`;
const DurationLabel = styled.span`
  color: #50676d;
`;
const EffectLabel = styled.span`
  color: #8a490f;
`;
const Empty = styled.span`
  color: #666;
`;
const Chip = styled.button`
  max-width: 100%;
  background: #edf3f7;
  color: #203a4b;
  border: 1px solid #b8cdd9;
  border-radius: 5px;
  padding: 2px 7px;
  font: inherit;
  overflow-wrap: anywhere;
  span {
    color: #943931;
  }
  &:hover,
  &[aria-pressed='true'] {
    background: #fff0e9;
    border-color: #ba665e;
  }
`;
const RemoveButton = styled.button`
  border: 1px solid #92372e;
  border-radius: 4px;
  background: #a32e27;
  color: white;
`;
