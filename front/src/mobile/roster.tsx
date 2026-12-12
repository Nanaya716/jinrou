import * as React from 'react';
import styled from '../util/styled';
import { useI18n } from '../i18n/react';
import {
  PlayerBox,
  Wrapper as Card,
  Name,
  ToolIcons,
  Jobname,
} from '../pages/game-view/players/box';
import { IconWrapper } from '../pages/game-view/players/icon';
import { IPropPlayers } from '../pages/game-view/players';

export function Roster({
  players,
  filterId,
  onFilter,
}: Pick<IPropPlayers, 'players' | 'onFilter'> & { filterId: string | null }) {
  const t = useI18n('game_client');
  return (
    <Cards>
      {players.map(player => (
        <PlayerBox
          key={player.id}
          t={t}
          player={player}
          filtered={filterId === player.id}
          onEnableFilter={() => onFilter(player.id)}
        />
      ))}
    </Cards>
  );
}

const Cards = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: none;

  ${IconWrapper} {
    align-self: center;
    width: clamp(32px, 10.5vw, 44px);
    height: auto;
    aspect-ratio: 1;
    margin-right: 7px;
    img {
      width: 100%;
      height: 100%;
      border-radius: 5px;
    }
  }
  ${Card} {
    position: relative;
    box-sizing: border-box;
    min-width: 0;
    margin: 0;
    min-height: 54px;
    padding: 6px 7px;
    border: 1px solid #d4d8e1;
    border-radius: 9px;
    align-content: center;
    grid-template-columns: auto minmax(0, 1fr) auto;
    font-size: 14px;
    line-height: 1.35;
    overflow-wrap: anywhere;
    background: white;
    &[data-dead] {
      background: var(--tint);
    }
    &[data-filtered] {
      border-color: var(--blue);
      box-shadow: inset 0 0 0 1px var(--blue);
      background: var(--blue-tint);
    }
    &:active {
      border-color: var(--blue);
    }
  }
  ${Name} {
    font-weight: 600;
    align-self: center;
    a {
      position: relative;
      z-index: 1;
    }
  }
  ${ToolIcons} {
    align-self: start;
    margin-left: 3px;
    opacity: 1;
    color: var(--muted);
    button {
      width: 19px;
      height: 19px;
      font: inherit;
      cursor: pointer;
      color: inherit;
      padding: 0;
      border: 0;
      background: none;
    }
    button[aria-pressed='true'] {
      color: var(--blue);
    }
    /* The card filters speech. A linked name remains a separate target. */
    button::after {
      content: '';
      position: absolute;
      inset: 0;
    }
  }
  ${Jobname} {
    display: flex;
    flex-wrap: wrap;
    gap: 0 4px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 500;
    &:not(:empty) {
      margin-top: 2px;
    }
  }
`;
