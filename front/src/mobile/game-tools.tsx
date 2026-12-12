import * as React from 'react';
import { observer } from 'mobx-react-lite';
import { MobileIcon } from './icon';
import { GameStore } from '../pages/game-view/store';
import { IPropJobForms } from '../pages/game-view/job-forms';
import { IPropPlayers } from '../pages/game-view/players';
import { Roster } from './roster';
import { MobileSheet } from './sheet';
import { MobileActions } from './actions';

export function RoomOptions({ children }: { children: React.ReactNode }) {
  const sheet = React.useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
      >
        房间操作
      </button>
      <MobileSheet ref={sheet} title="房间操作">
        <div
          className="room-options"
          onClickCapture={event => {
            // Release the modal before the action opens its own dialog.
            if ((event.target as Element).closest('button')) {
              sheet.current?.close();
            }
          }}
        >
          {children}
        </div>
      </MobileSheet>
    </>
  );
}

interface Props
  extends Pick<IPropPlayers, 'players' | 'onFilter'>,
    IPropJobForms {
  store: GameStore;
  children?: React.ReactNode;
  onRule(): void;
  onClearFilter(): void;
}

export const MobileTools = observer(function MobileTools({
  store,
  children,
  players,
  forms,
  onFilter,
  onSubmit,
  onRule,
  onClearFilter,
}: Props) {
  const roster = React.useRef<HTMLDialogElement>(null);
  const actions = React.useRef<HTMLDialogElement>(null);
  const [aliveOnly, setAliveOnly] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const alive = players.filter(player => !player.dead);
  const query = search.trim().toLowerCase();
  const pool = aliveOnly ? alive : players;
  const visible = query
    ? pool.filter(player => player.name.toLowerCase().includes(query))
    : pool;
  const required = forms.some(form => form.formType === 'required');
  const vote = forms.some(form => form.type === '_day');
  const actionName = !vote
    ? '行动'
    : forms.length === 1
    ? '投票'
    : '投票与行动';
  const picked = players.find(player => player.id === store.logPickup);
  const playing = store.gameInfo.status === 'playing';
  const rosterLabel = playing
    ? `存活 ${alive.length}/${players.length}`
    : `玩家 ${players.length}`;

  return (
    <div
      className="game-tools"
      data-filtering={store.logPickup != null || undefined}
    >
      <button
        type="button"
        className="roster-toggle"
        aria-label={`玩家名单，${rosterLabel}`}
        aria-haspopup="dialog"
        onClick={() => roster.current?.showModal()}
      >
        <MobileIcon name="UsersRound" size={17} />
        <span>{rosterLabel}</span>
      </button>
      {store.rule && (
        <button type="button" aria-expanded={store.ruleOpen} onClick={onRule}>
          规则
        </button>
      )}
      {forms.length > 0 && (
        <>
          <button
            type="button"
            className="mobile-primary"
            aria-haspopup="dialog"
            onClick={() => actions.current?.showModal()}
          >
            {actionName}
            {forms.length > 1 && (
              <span className="action-count">{forms.length}</span>
            )}
            {required && <span className="required-action">必选</span>}
          </button>
          <MobileSheet ref={actions} className="actions" title="投票与行动">
            <MobileActions
              forms={forms}
              onSubmit={query => {
                actions.current?.close();
                onSubmit(query);
              }}
            />
          </MobileSheet>
        </>
      )}
      {children}
      {store.logPickup != null && (
        <button
          className="game-filter"
          type="button"
          aria-label="清除发言筛选"
          onClick={onClearFilter}
        >
          <MobileIcon name="Search" size={14} />
          <span>{picked?.name || '发言筛选'}</span>
          <MobileIcon name="X" size={16} />
        </button>
      )}
      <MobileSheet
        ref={roster}
        className="roster"
        title={`玩家名单 · ${players.length}`}
        onClose={() => setSearch('')}
      >
        <div className="roster-controls">
          <div className="alive-filter">
            <span>
              存活 <b>{alive.length}</b>　死亡{' '}
              <b>{players.length - alive.length}</b>
            </span>
            <label>
              <input
                type="checkbox"
                checked={aliveOnly}
                onChange={e => setAliveOnly(e.target.checked)}
              />
              只看存活
            </label>
          </div>
          {(players.length > 8 || search) && (
            <input
              type="search"
              aria-label="查找玩家"
              placeholder="查找玩家"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          )}
        </div>
        <Roster
          players={visible}
          filterId={store.logPickup}
          onFilter={id => {
            roster.current?.close();
            onFilter(id);
          }}
        />
        {visible.length === 0 && (
          <p role="status">
            {players.length === 0
              ? '还没有玩家入村。'
              : query
              ? '没有符合条件的玩家。'
              : '没有存活的玩家。'}
          </p>
        )}
      </MobileSheet>
    </div>
  );
});
