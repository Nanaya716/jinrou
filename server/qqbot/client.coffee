https = require 'https'
WebSocket = require 'ws'

OP_DISPATCH = 0
OP_HEARTBEAT = 1
OP_IDENTIFY = 2
OP_RECONNECT = 7
OP_INVALID_SESSION = 9
OP_HELLO = 10
OP_HEARTBEAT_ACK = 11
GROUP_AND_C2C_EVENT = 1 << 25

accessToken = null
accessTokenExpiresAt = 0
ws = null
heartbeatTimer = null
lastSeq = null
reconnectTimer = null

# 复用一次鉴权，群发和单群回复共用同一个发送接口。
exports.send = (config, groups, body)->
    getAccessToken(config).then (token)->
        Promise.all groups.map (groupOpenID)->
            postGroup config, token, groupOpenID, 'messages', body

postGroup = (config, token, group, endpoint, body, signal)->
    requestJSON {
        hostname: apiHost config
        path: "/v2/groups/#{encodeURIComponent group}/#{endpoint}"
        method: 'POST'
        headers:
            Authorization: "QQBot #{token}"
        signal
    }, body

# 同一条入站消息的文字、图片和表情共用递增序号。上传本身不发群。
exports.sendSticker = (config, group, msgID, image, seq = 2)->
    unless group && msgID && Number.isSafeInteger(seq) && seq > 0 && image?.ext in ['jpg', 'png'] && Buffer.isBuffer(image.data) && 0 < image.data.length <= 5000000
        return Promise.reject new Error 'Invalid QQ sticker or reply target'
    getAccessToken(config).then (token)->
        signal = AbortSignal.timeout 15000
        postGroup config, token, group, 'files', {
            file_type: 1
            file_name: "sticker.#{image.ext}"
            file_data: image.data.toString 'base64'
            srv_send_msg: false
        }, signal
        .then (upload)->
            unless typeof upload?.file_info == 'string' && upload.file_info.trim()
                throw new Error 'QQ sticker upload did not return file_info'
            postGroup config, token, group, 'messages', {
                msg_type: 7
                msg_id: msgID
                msg_seq: seq
                media: {file_info: upload.file_info}
            }, signal

dispatch = null

exports.connect = (config, onEvent)->
    dispatch = onEvent
    connectGateway config

connectGateway = (config)->
    getAccessToken(config)
        .then (token)->
            getGateway token, config
                .then (gateway)->
                    openWebSocket gateway.url, token, config

openWebSocket = (url, token, config)->
    ws = new WebSocket url
    ws.on 'message', (data)->
        handleGatewayMessage data, token, config
    ws.on 'close', (code, reason)->
        console.error "[QQBot] websocket closed: #{code} #{reason}"
        clearHeartbeat()
        reconnectLater config
    ws.on 'error', (err)->
        console.error '[QQBot] websocket error.'
        console.error err.stack || err

handleGatewayMessage = (data, token, config)->
    try
        payload = JSON.parse data
    catch err
        console.error '[QQBot] Failed to parse websocket payload.'
        console.error err.stack || err
        return
    lastSeq = payload.s if payload.s?
    switch payload.op
        when OP_HELLO
            startHeartbeat payload.d.heartbeat_interval
            identify token
        when OP_DISPATCH
            dispatch payload.t, payload.d
        when OP_RECONNECT
            reconnectNow config
        when OP_INVALID_SESSION
            reconnectLater config
        when OP_HEARTBEAT_ACK
            return

identify = (token)->
    sendGateway
        op: OP_IDENTIFY
        d:
            token: "QQBot #{token}"
            intents: GROUP_AND_C2C_EVENT
            shard: [0, 1]
            properties:
                os: process.platform
                browser: 'jinrou'
                device: 'jinrou'

startHeartbeat = (interval)->
    clearHeartbeat()
    heartbeatTimer = setInterval (->
        sendGateway
            op: OP_HEARTBEAT
            d: lastSeq
    ), interval

clearHeartbeat = ->
    if heartbeatTimer?
        clearInterval heartbeatTimer
        heartbeatTimer = null

sendGateway = (payload)->
    if ws? && ws.readyState == WebSocket.OPEN
        ws.send JSON.stringify payload

getGateway = (token, config)->
    requestJSON {
        hostname: apiHost config
        path: '/gateway'
        method: 'GET'
        headers:
            Authorization: "QQBot #{token}"
    }

getAccessToken = (config)->
    now = Date.now()
    if accessToken? && now < accessTokenExpiresAt - 60 * 1000
        return Promise.resolve accessToken
    requestJSON {
        hostname: 'bots.qq.com'
        path: '/app/getAppAccessToken'
        method: 'POST'
    }, {
        appId: String config.appID
        clientSecret: config.appSecret
    }
        .then (result)->
            unless result.access_token?
                throw new Error "Invalid QQ Bot access token response"
            accessToken = result.access_token
            expiresIn = parseInt(result.expires_in ? 7200, 10)
            accessTokenExpiresAt = Date.now() + Math.max(expiresIn - 60, 60) * 1000
            accessToken

requestJSON = (options, body)->
    new Promise (resolve, reject)->
        data = if body? then JSON.stringify body else null
        headers = Object.assign {}, options.headers ? {}
        if data?
            headers['Content-Type'] = 'application/json'
            headers['Content-Length'] = Buffer.byteLength data
        requestOptions =
            hostname: options.hostname
            path: options.path
            method: options.method
            headers: headers
        requestOptions.signal = options.signal ? AbortSignal.timeout(15000)
        req = https.request requestOptions, (res)->
            chunks = []
            res.on 'error', reject
            res.on 'data', (chunk)-> chunks.push chunk
            res.on 'end', ->
                text = Buffer.concat(chunks).toString 'utf8'
                result = null
                try
                    result = if text then JSON.parse text else {}
                catch err
                    reject new Error "QQ Bot returned non-JSON response (HTTP #{res.statusCode})"
                    return
                if res.statusCode < 200 || res.statusCode >= 300 || (result?.code? && Number(result.code) != 0)
                    reject new Error "QQ Bot HTTP #{res.statusCode}, code #{Number result?.code}"
                    return
                resolve result
        req.on 'error', reject
        req.write data if data?
        req.end()

apiHost = (config)->
    if config?.sandbox then 'sandbox.api.sgroup.qq.com' else 'api.sgroup.qq.com'

reconnectNow = (config)->
    try
        ws?.close()
    catch err
        null
    clearHeartbeat()

reconnectLater = (config)->
    return if reconnectTimer?
    reconnectTimer = setTimeout (->
        reconnectTimer = null
        connectGateway config
            .catch (err)->
                console.error '[QQBot] Failed to reconnect gateway.'
                console.error err.stack || err
    ), 5000
