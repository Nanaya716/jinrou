import * as React from 'react';
import { observer } from 'mobx-react-lite';
import { IsPhone } from '../common/media';
import { I18nProvider } from '../i18n';
import { RoomList, IPropRoomList } from '../pages/room-list/component';
import {
  FavoriteSearchForm,
  RoomListWrapper,
} from '../pages/room-list/elements';
import { Room } from '../pages/room-list/room';
import { IPlaceOptions, place as mountList } from '../pages/room-list/place';
import { MobileIcon } from './icon';
import { Rooms } from './room-styles';

interface RoomJump {
  onOpenRoom(id: number): void;
}

export function place(options: IPlaceOptions & RoomJump) {
  return mountList(options, props => (
    <IsPhone>
      {phone =>
        phone ? (
          <MobileRooms {...props} onOpenRoom={options.onOpenRoom} />
        ) : (
          <RoomList {...props} />
        )
      }
    </IsPhone>
  ));
}

const modes = [
  { key: '', label: '活动中' },
  { key: 'old', label: '陈旧房间' },
  { key: 'log', label: '已结束' },
];

const MobileRooms = observer(function MobileRooms({
  store,
  i18n,
  noLinks,
  onOpenRoom,
  keyword,
  onSearch,
  onPageMove,
}: IPropRoomList & RoomJump) {
  const { rooms, mode, page, state, prevAvailable, nextAvailable } = store;
  const [search, setSearch] = React.useState(keyword);
  const loading = state === 'loading';
  const refresh = () => onPageMove(0);
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (heading.current && heading.current.getBoundingClientRect().top < 0)
      heading.current.scrollIntoView();
  }, [page]);

  return (
    <I18nProvider i18n={i18n}>
      <Rooms aria-busy={loading}>
        <div className="rooms-heading">
          <h1 ref={heading}>
            {mode === 'favorites'
              ? '收藏一览'
              : mode === 'my'
              ? '参加过的房间'
              : i18n.t('rooms_client:title')}
          </h1>
          <div>
            <button
              className="mobile-action"
              type="button"
              aria-label="刷新房间"
              disabled={loading}
              onClick={refresh}
            >
              <MobileIcon name="RotateCw" />
            </button>
            {!noLinks && (
              <a className="mobile-primary" href="/app/newroom">
                <MobileIcon name="Plus" size={18} />
                {i18n.t('rooms_client:link.newRoom')}
              </a>
            )}
          </div>
        </div>
        {!noLinks && (
          <>
            <nav aria-label="房间分类">
              {modes.map(({ key, label }) => (
                <a
                  key={key}
                  aria-current={mode === key ? 'page' : undefined}
                  href={key ? `/app/rooms/${key}` : '/app/rooms'}
                >
                  {label}
                </a>
              ))}
            </nav>
            <form
              className="room-jump"
              onSubmit={event => {
                event.preventDefault();
                onOpenRoom(
                  Number(new FormData(event.currentTarget).get('room')),
                );
              }}
            >
              <MobileIcon name="Search" size={18} />
              <input
                type="text"
                name="room"
                inputMode="numeric"
                pattern="[0-9]+"
                enterKeyHint="go"
                maxLength={10}
                required
                placeholder="输入房间号"
                aria-label="房间号"
                autoComplete="off"
              />
              <button type="submit" className="mobile-primary">
                前往
              </button>
            </form>
          </>
        )}
        {mode === 'favorites' && (
          <>
            {onSearch && (
              <FavoriteSearchForm
                onSubmit={event => {
                  event.preventDefault();
                  onSearch(search.trim());
                }}
              >
                <input
                  type="search"
                  aria-label="搜索收藏房间"
                  value={search}
                  onChange={event => setSearch(event.currentTarget.value)}
                  placeholder="房间名、职业名或胜负"
                />
                <button type="submit">搜索</button>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    onSearch('');
                  }}
                >
                  清空
                </button>
              </FavoriteSearchForm>
            )}
            {store.favoriteSummary && (
              <p>收藏 {store.favoriteSummary.total} 间房间。</p>
            )}
            <details>
              <summary>全部战绩</summary>
              <div
                id="favorite-userlog"
                data-userlog-state={
                  store.favoriteUserlog == null ? 'empty' : 'loaded'
                }
              />
            </details>
          </>
        )}
        {state === 'error' && (
          <p role="alert">
            {i18n.t('rooms_client:loadFailed')}
            <button type="button" className="retry-rooms" onClick={refresh}>
              重新加载
            </button>
          </p>
        )}
        {loading && !rooms.length && (
          <p role="status">{i18n.t('rooms_client:loading')}</p>
        )}
        {state === 'loaded' &&
          !rooms.length &&
          (!mode && !page ? (
            <div className="empty-rooms" role="status">
              <h2>暂无活动房间</h2>
              <p>可以用房间号进入，或查看更早创建的房间。</p>
              <a href="/app/rooms/old">
                <MobileIcon name="History" size={17} />
                查看陈旧房间
              </a>
              <a href="/app/tutorial/game">
                <MobileIcon name="GraduationCap" size={17} />
                新手教学
              </a>
            </div>
          ) : (
            <p role="status">
              {mode === 'favorites' && search.trim()
                ? '没有符合条件的收藏房间。'
                : i18n.t('rooms_client:noRoom')}
            </p>
          ))}
        <RoomListWrapper>
          {rooms.map((room, i) => (
            <Room
              key={room.id}
              room={room}
              listMode={mode}
              index={store.indexStart + i}
              compact
            />
          ))}
        </RoomListWrapper>
        {(prevAvailable || nextAvailable) && (
          <div className="rooms-pager">
            <button disabled={!prevAvailable} onClick={() => onPageMove(-1)}>
              {i18n.t('rooms_client:prevPageButton')}
            </button>
            <span>第 {page + 1} 页</span>
            <button disabled={!nextAvailable} onClick={() => onPageMove(1)}>
              {i18n.t('rooms_client:nextPageButton')}
            </button>
          </div>
        )}
      </Rooms>
    </I18nProvider>
  );
});
