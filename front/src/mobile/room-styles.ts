import styled from '../util/styled';
import {
  Wrapper,
  FavoriteSearchForm,
  RoomWrapper,
  RoomNumber,
  RoomName,
  StatusLine,
  RoomStatusLine,
  RoomTypeLine,
  GameInfoLine,
  CommentStatusLine,
  OwnerStatusLine,
  RoomOpenTimeLine,
  Locked,
} from '../pages/room-list/elements';

// Keep the classic list and this layout on the same room/status components.
export const Rooms = styled(Wrapper)`
  display: flex;
  flex-direction: column;
  padding: 0 var(--gutter);
  .rooms-heading,
  .rooms-heading > div,
  .room-jump,
  .rooms-pager {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .rooms-heading {
    justify-content: space-between;
    margin: 14px 0 8px;
  }
  .rooms-heading h1 {
    margin: 0;
    font-size: clamp(21px, 6.5vw, 26px);
    letter-spacing: -0.02em;
  }
  @media (prefers-reduced-motion: no-preference) {
    &[aria-busy='true'] .mobile-action svg {
      animation: room-refresh 1s linear infinite;
    }
  }
  .room-jump {
    position: relative;
    gap: 10px;
    margin: 14px 0 8px;
  }
  .room-jump svg {
    position: absolute;
    left: 12px;
    color: var(--muted);
  }
  .rooms-pager {
    justify-content: space-between;
    padding: 12px 0;
    color: var(--muted);
    font-size: 14px;
  }
  .retry-rooms {
    margin: 8px auto 0;
    min-height: 44px;
    padding: 0 14px;
    color: var(--blue);
    background: var(--tint);
    border: 0;
    border-radius: 9px;
  }
  .empty-rooms {
    text-align: center;
    padding-top: clamp(28px, 10vh, 84px);
    font-size: 14px;
  }
  .empty-rooms h2 {
    font-size: 18px;
    margin: 0 0 6px;
  }
  .empty-rooms p {
    color: var(--muted);
    margin: 0 0 14px;
  }
  .empty-rooms a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    min-height: 44px;
    font-weight: 600;
    text-decoration: none;
  }
  .rooms-pager button {
    margin: 0;
    min-height: 42px;
    padding: 0 16px;
    background: white;
    border-radius: 8px;
    border: 1px solid var(--line);
    color: var(--blue);
    font-size: inherit;
  }
  > p {
    text-align: center;
    color: var(--muted);
    padding: 20px 0;
  }
  > nav {
    display: flex;
    position: sticky;
    top: 0;
    z-index: 1;
    background: white;
    border-bottom: 1px solid var(--line);
    a {
      flex: 1;
      padding: 12px 0;
      color: var(--muted);
      text-decoration: none;
      text-align: center;
      font-size: 15px;
    }
    a[aria-current] {
      color: var(--blue);
      font-weight: 700;
      box-shadow: inset 0 -3px var(--blue);
    }
  }
  ${FavoriteSearchForm} {
    display: grid;
    grid-template-columns: 1fr auto auto;
    padding: 6px 0;
    button {
      margin: 0;
      min-height: 44px;
      padding: 0 12px;
      font-size: 14px;
      border: 0;
      border-radius: 8px;
      color: var(--blue);
      background: var(--tint);
    }
    button[type='submit'] {
      background: var(--blue);
      color: white;
    }
  }
  ${RoomWrapper} {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas:
      'name name status'
      'id owner status'
      'type type time'
      'comment comment comment'
      'result result result';
    align-items: center;
    gap: 0 10px;
    padding: 14px 0;
    border: 0;
    border-bottom: 1px solid var(--line);
    font-variant-numeric: tabular-nums;
    &:hover {
      background: transparent;
    }
    &:active {
      background: var(--tint);
    }
  }
  ${RoomNumber} {
    position: static;
    grid-area: id;
    color: var(--muted);
    font-size: 13px;
    align-self: end;
    line-height: 1.5;
  }
  ${RoomName} {
    grid-area: name;
    font-weight: 650;
    font-size: 18px;
    text-decoration: none;
    line-height: 1.4;
    margin-bottom: 5px;
    word-break: normal;
  }
  ${StatusLine} {
    min-width: 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.5;
    margin: 0;
  }
  ${RoomStatusLine} {
    order: 0;
    grid-area: status;
    display: grid;
    justify-items: end;
    gap: 5px;
    white-space: nowrap;
    > span:last-child {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    [data-status] {
      padding: 2px 9px;
      margin: 0;
      border-radius: 6px;
      background: #eff0f3;
      color: #555c6c;
      font-weight: 600;
    }
    [data-status='waiting'] {
      background: #e1f5ed;
      color: #086648;
    }
    [data-status='playing'] {
      background: #e8ecff;
      color: var(--blue);
    }
  }
  ${RoomTypeLine} {
    grid-area: type;
    display: flex;
    flex-wrap: wrap;
    align-self: start;
    gap: 2px 12px;
    &:not(:empty) {
      padding-top: 4px;
    }
    span {
      margin: 0;
      display: inline-flex;
      align-items: baseline;
      max-width: 100%;
      gap: 4px;
      flex-shrink: 1;
    }
    svg {
      width: 13px;
      flex: none;
    }
  }
  ${GameInfoLine} {
    grid-area: result;
  }
  ${CommentStatusLine} {
    grid-area: comment;
    margin-top: 5px;
    span {
      margin: 0;
    }
  }
  ${OwnerStatusLine} {
    grid-area: owner;
    text-align: left;
    overflow-wrap: anywhere;
    span {
      margin: 0;
    }
    svg {
      width: 12px;
    }
    a {
      text-decoration: none;
      color: inherit;
    }
  }
  ${RoomOpenTimeLine} {
    grid-area: time;
    font-size: 13px;
    align-self: start;
    margin-top: 4px;
    white-space: nowrap;
    span {
      margin: 0;
    }
  }
  ${Locked} {
    color: #825614;
  }
`;
