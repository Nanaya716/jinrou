# 业务指令始终优先，未授权的免 @ 指令也不能作为闲聊转交 AI。
commands = [
    {action: 'casting', pattern: /^[\/／]?使绊子(?:\s|$)/}
    {action: 'rooms', pattern: /^[\/／]房间列表$/}
]

validID = (id)-> typeof id == 'string' && 0 < id.length <= 256

exports.create = (config, actions)->
    seen = new Map
    (event, data)->
        return unless event in ['GROUP_AT_MESSAGE_CREATE', 'GROUP_MESSAGE_CREATE']
        return unless validID(data?.group_openid) && validID(data.id) && !data.author?.bot
        group = data.group_openid
        text = if typeof data.content == 'string' then data.content.trim() else ''
        mentioned = event == 'GROUP_AT_MESSAGE_CREATE'
        listen = Array.isArray(config.listenGroups) && group in config.listenGroups
        ai = config.ai?.enable == true && Array.isArray(config.ai.groups) && group in config.ai.groups
        unless mentioned
            return unless listen || ai
            # 全量模式中 @ 当前机器人的前缀可能仍在正文内。
            for member in data.mentions ? [] when member?.is_you && member.member_openid
                prefix = "<@#{member.member_openid}>"
                if text.startsWith prefix
                    text = text.slice(prefix.length).trim()
                    mentioned = true
                    break

        pictures = []
        if ai
            files = if Array.isArray(data.attachments) then data.attachments else []
            face = /<faceType=[^>]*>/i.test(text)
            for file in files when typeof file?.url == 'string' && file.url.trim()
                type = String(file.content_type || file.type || '').trim().toLowerCase()
                emoji = file.is_emoji == true || file.type in ['emoji', 'sticker', 'face'] || text in ['[表情]', '[动画表情]'] || (face && files.length == 1)
                if emoji || /^image(?:\/|$)/.test(type) || file.type == 'image' || /\.(png|jpe?g|gif|webp)$/i.test(file.filename) || type in ['', 'application/octet-stream']
                    pictures.push {url: file.url.trim(), emoji: emoji}
                    break if pictures.length == 3
            if pictures.length
                text = text.replace(/<(?:attachment|face)Type=[^>]*>/gi, '').trim()
            else if face
                text = text.replace(/<faceType=[^>]*>/gi, '[QQ表情，未附图片]')
                console.info '[QQBot] media marker without image'
            else if files.length || /<attachmentType=[^>]*>/i.test(text)
                console.info '[QQBot] media without usable attachment'
                text = text.replace(/<attachmentType=[^>]*>/gi, '[附件未提供可用图片]')
        message = {group, id: data.id, text, mentioned}
        command = commands.find (rule)-> rule.pattern.test text
        if command?
            return unless mentioned || listen
            action = command.action
        else if mentioned && (!ai || text == '房间列表' || (!text && !pictures.length))
            action = 'rooms'
        else
            return unless ai && (text || pictures.length) && validID(data.author?.member_openid)
            return if text.length > 2000 || Array.from(text).length > 1000
            action = 'ai'
            message.pictures = pictures if pictures.length
            message.user = data.author.member_openid
            name = data.author.member_nickname || data.author.username
            message.name = if typeof name == 'string' then Array.from(name).slice(0, 64).join('').trim() else ''
            message.name ||= '群友'

        # 两种事件可能来自同一条消息。先登记再执行，避免重复回复。
        now = Date.now()
        for [key, expires] from seen
            break if expires > now
            seen.delete key
        key = "#{group}:#{data.id}"
        return if seen.has key
        seen.delete seen.keys().next().value if seen.size >= 5000
        seen.set key, now + 60 * 60 * 1000
        Promise.resolve().then ->
            actions[action] message, config
        .catch (err)->
            console.error "[QQBot] #{action} failed.", err.message
        return
