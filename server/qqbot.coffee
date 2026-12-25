client = require './qqbot/client.coffee'
listeners = require './qqbot/listeners.coffee'
bridge = require './qqbot/bridge.js'
dailyCasting = require './libs/qqbot-daily-casting.coffee'
randomCasting = require './libs/random-casting.coffee'

ROOMS_URL = 'https://www.jinrou.icu/rooms'
SITE_URL = 'https://www.jinrou.icu'

exports.start = ->
    config = Config.qqbot
    unless config?.enable
        return
    unless config.appID && config.appSecret
        console.error '[QQBot] appID and appSecret are required.'
        return
    # 定时主动发送不依赖网关连接状态，沿用开局通知的目标群配置。
    dailyCasting.start config, (-> getGroupOpenIDs config), (groupOpenID, content)->
        sendTextGroupMessage groupOpenID, content, config
    client.connect config, listeners.create(config, actions)
        .catch (err)->
            console.error '[QQBot] Failed to connect gateway.'
            console.error err.stack || err

exports.sendGroupMessage = (content, keyboard)->
    config = Config.qqbot
    groupOpenIDs = getGroupOpenIDs config
    return Promise.resolve [] unless config?.enable && groupOpenIDs.length > 0
    return Promise.reject new Error '[QQBot] appID and appSecret are required.' unless config.appID && config.appSecret
    body = {msg_type: 2, markdown: {content}}
    body.keyboard = keyboard if keyboard?
    client.send config, groupOpenIDs, body

# 与既有开局播报共用群列表解析，兼容旧的单群 groupOpenID 配置。
getGroupOpenIDs = (config)->
    groupOpenIDs = config?.groupOpenIDs
    if !groupOpenIDs? || (Array.isArray(groupOpenIDs) && groupOpenIDs.length == 0)
        groupOpenIDs = config?.groupOpenID
    groupOpenIDs = [groupOpenIDs] unless Array.isArray groupOpenIDs
    groupOpenIDs = groupOpenIDs.map (groupOpenID)-> String(groupOpenID ? '').trim()
    groupOpenIDs = groupOpenIDs.filter (groupOpenID)-> groupOpenID.length > 0
    groupOpenIDs

# 新功能使用纯文本，不改变既有开局播报的 Markdown 和按钮。
sendTextGroupMessage = (groupOpenID, content, config, msgID)->
    body = {msg_type: 0, content}
    if msgID?
        body.msg_id = msgID
        body.msg_seq = 1
    client.send config, [groupOpenID], body

actions =
    ai: (message, config)->
        bridge.ask(message, config.ai.port).then (result)->
            return unless result?
            sent = if result.reply then sendTextGroupMessage(message.group, result.reply, config, message.id) else Promise.resolve()
            sent.then ->
                return unless result.sticker
                bridge.pickSticker(result.sticker).then (image)->
                    return unless image?
                    seq = if result.reply then 2 else 1
                    client.sendSticker config, message.group, message.id, image, seq
                .catch ->
                    console.error '[QQBot] Sticker unavailable.'

    rooms: ({group, id}, config)->
        buildWaitingRoomsMessage().then (content)->
            replyGroupMessage group, id, content, config

    casting: ({group, id, text}, config)->
        castingMessage(text).then (content)->
            sendTextGroupMessage group, content, config, id

castingMessage = (text)->
    Promise.resolve().then ->
        match = text.match /^[\/／]?使绊子(?:\s+([0-9]+))?$/
        number = if match?[1]? then Number match[1] else undefined
        # 不带参数走推荐权重；带参数只校验游戏支持的范围，直接按该人数生成。
        unless match? && (!number? || randomCasting.minPlayers <= number <= randomCasting.maxPlayers)
            return "用法：/使绊子（按流程随机12–30人），或 /使绊子 9（指定#{randomCasting.minPlayers}–#{randomCasting.maxPlayers}人）。"
        randomCasting.buildMessage number
    .catch (err)->
        console.error '[QQBot] Failed to generate random casting.'
        console.error err.stack || err
        '生成名单失败，请稍后再试。'

replyGroupMessage = (groupOpenID, msgID, content, config)->
    client.send config, [groupOpenID], {
        msg_type: 2
        markdown: {content}
        msg_id: msgID
        msg_seq: 1
        keyboard: roomListKeyboard()
    }

buildWaitingRoomsMessage = ->
    new Promise (resolve, reject)->
        freshTime = Date.now() - Config.rooms.fresh * 60 * 60 * 1000
        M.rooms.find({
            mode:
                $in: ['waiting', 'playing']
            made:
                $gt: freshTime
        }).sort({made: -1}).limit(50).toArray (err, rooms)->
            if err?
                reject err
                return
            rooms = sortRoomsForMessage rooms
            rooms = rooms.slice 0, 20
            unless rooms.length
                resolve '\n📢📢📢下村下村📢📢📢\n暂无募集或对战中的房间。'
                return
            resolve "\📢📢📢下村下村📢📢📢\n#{rooms.map(formatRoomLine).join '\n'}"

sortRoomsForMessage = (rooms)->
    rooms.sort (a, b)->
        modeOrder(a.mode) - modeOrder(b.mode) || b.made - a.made

modeOrder = (mode)->
    switch mode
        when 'waiting' then 0
        when 'playing' then 1
        else 2

formatRoomLine = (room)->
    players = room.players ? []
    "#{formatRoomMode room.mode} (#{players.length}人/#{room.number}人) #{room.name}"

formatRoomMode = (mode)->
    switch mode
        when 'waiting' then '募集中'
        when 'playing' then '对战中'
        else mode

roomListKeyboard = ->
    roomKeyboard ROOMS_URL, '访问房间列表'

roomKeyboard = (url, label)->
    content:
        rows: [
            {
                buttons: [
                    {
                        id: 'rooms'
                        render_data:
                            label: label
                            visited_label: label
                            style: 1
                        action:
                            type: 0
                            permission:
                                type: 2
                            data: url
                            unsupport_tips: url
                    }
                ]
            }
        ]

exports.gameRoomKeyboard = (roomID)->
    roomKeyboard "#{SITE_URL}/room/#{encodeURIComponent roomID}", '进入房间'
