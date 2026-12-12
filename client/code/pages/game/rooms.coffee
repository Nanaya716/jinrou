rooms_view = null
exports.start=(query={})->
    node = document.getElementById 'rooms-app'
    roomCursors = [null]
    mode = query.mode
    page = query.page || 0
    noLinks = !!query.noLinks
    keyword = query.keyword ? ''
    if page < 0
        page = 0

    pi18n = JinrouFront.loadI18n()
        .then((i18n)-> i18n.getI18nFor())
    papp = JinrouFront.loadRoomList()
    # Fetch data and render code in parallel. A previous page can't write into a new one.
    latest = null
    reqRpc = ->
        rooms_view?.store.setLoading() if JinrouFront.isMobileApp
        request = latest = requestRooms(mode, page, keyword, roomCursors).catch (error)-> {error}
        Promise.all([mounted, request, pi18n]).then ([view, result, i18n])->
            return unless view? && document.contains(node) && request == latest
            if result.error?
                console.error result.error
                view.store.setError()
                return
            view.store.setRooms result.rooms, page, result.summary, result.userlog
            renderFavoriteUserlog i18n, mode, result.userlog

    mounted = Promise.all([pi18n, papp]).then ([i18n, app])->
        return unless document.contains node
        rooms_view = app.place {
            i18n: i18n
            node: node
            pageNumber: 10
            indexStart: page * 10 + 1
            listMode: mode ? ''
            noLinks: noLinks
            keyword: keyword
            onOpenRoom: (id)-> Index.app.showUrl "/room/#{id}"
            onPageMove: (dist)->
                page += dist
                if page < 0
                    page = 0
                reqRpc()
                return if dist == 0
                pushQuery =
                    page: page
                if keyword
                    pushQuery.keyword = keyword
                Index.app.pushState location.pathname, pushQuery
            onSearch: (nextKeyword)->
                keyword = nextKeyword
                page = 0
                reqRpc()
                pushQuery =
                    page: page
                if keyword
                    pushQuery.keyword = keyword
                Index.app.pushState location.pathname, pushQuery
            getJobColor: (job)->
                jobobj = Shared.game.getjobobj job
                jobobj?.color
        }
    reqRpc()

# Request rooms and return result as Promise.
requestRooms = (mode, page, keyword, roomCursors)->
    new Promise (resolve, reject)->
        if mode == "favorites"
            ss.rpc "game.rooms.getFavoriteRooms", page, {keyword: keyword}, (results)->
                if results.error?
                    reject results.error
                else
                    roomResults = results.rooms ? results
                    summary = results.summary ? null
                    userlog = results.userlog ? null
                    resolve {
                        rooms: roomResults.map (obj)->
                            # align with other query's object structure
                            # (with additional properties)
                            room = obj.room
                            if obj.job? || obj.subtype?
                                room.gameinfo = {
                                    job: obj.job
                                    subtype: obj.subtype
                                }
                            return room
                        summary: summary
                        userlog: userlog
                    }
        else if mode == "my"
            ss.rpc "game.rooms.getMyRooms", page, roomCursors[page], (results)->
                if results.error?
                    reject results.error
                else
                    roomCursors[page + 1] = results[results.length - 1]?.room?.id
                    resolve {
                        rooms: results.map (obj)->
                            # align with other query's object structure
                            # (with additional properties)
                            room = obj.room
                            if obj.job? || obj.subtype?
                                room.gameinfo = {
                                    job: obj.job
                                    subtype: obj.subtype
                                }
                            return room
                        summary: null
                        userlog: null
                    }
        else
            ss.rpc "game.rooms.getRooms", mode, page, (rooms)->
                return reject rooms.error if rooms.error?
                resolve {
                    rooms: rooms
                    summary: null
                    userlog: null
                }

exports.end = ->
    rooms_view?.unmount()
    rooms_view = null

renderFavoriteUserlog = (i18n, mode, userlog)->
    return unless mode == "favorites"
    node = document.getElementById "favorite-userlog"
    return unless node?
    Index.user.mylog.showUserlog i18n, userlog, node
