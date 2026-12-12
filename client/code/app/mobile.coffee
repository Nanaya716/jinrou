phone = window.matchMedia "(max-width: #{JinrouFront.phoneWidth}px)"
standalone = window.matchMedia "(display-mode: standalone)"
installPrompt = null
installed = false
appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform == "MacIntel" && navigator.maxTouchPoints > 1)

# Keep all existing route handlers and RPCs on their canonical paths.
exports.route = (url)->
    if url == "/app" || url == "/app/" then return "/rooms"
    if url == "/app/login" then return "/"
    url.replace /^\/app\//, "/"

exports.path = (url)->
    return url if /^\/app\//.test url
    if url == "/" then "/app/login" else "/app#{url}"

# Both layouts reuse the same menu across socket-driven page changes.
exports.initLayoutSwitch = ->
    item = $("#menu .layout-switch")
    if JinrouFront.isAndroidApp || navigator.standalone || standalone.matches
        item.remove()
        return
    link = item.find "a"
    link.text "切换到经典布局" if JinrouFront.isMobileApp
    destination = if JinrouFront.isMobileApp then exports.route else exports.path
    $("#menu-open-icon button").click ->
        link.attr "href", location.origin + destination(location.pathname) + location.search + location.hash

exports.navigate = (url, search)->
    next = exports.path(url) + search
    return if next == location.pathname + location.search
    # The anonymous profile route redirects to login, not another page to step through.
    if next == "/app/login" && location.pathname == "/app/my"
        history.replaceState null, "", next
        return
    fromRooms = /^\/app\/rooms(\/|$)/.test location.pathname
    history.pushState {fromRooms}, "", next

exports.backToRooms = backToRooms = ->
    if history.state?.fromRooms
        history.back()
    else
        history.replaceState null, "", "/app/rooms"
        Index.app.showUrl "/rooms", {}, true

# The template name is shared by normal navigation, popstate and redirects.
exports.showPage = (name)->
    document.body.dataset.page = name
    tab = switch name
        when "game-rooms", "game-newroom", "game-game" then "rooms"
        when "lobby" then "lobby"
        when "manual", "pages-casting", "pages-castlist", "tutorial-game" then "manual"
        else "my"
    $("#mobile-tabs a").removeAttr("aria-current")
    $("#mobile-tabs [data-tab='#{tab}']").attr "aria-current", "page"
    if name == "lobby"
        if Index.app.userid()
            $("#lobbyform input[type=text]").attr {placeholder:"输入发言内容", "aria-label":"发言内容"}
        else
            $("#lobbyform").replaceWith '<p class="lobby-login">登录并验证邮箱后可以发言。<a href="/app/login">登录</a></p>'
    if name == "game-game"
        setup = $("#gamestart-app").wrap("<div id='game-setup'></div>").parent()
        close = $("<button class='phone-only' id='close-setup' type='button'>收起开局设置</button>")
        close.click -> setup.addClass "folded"
        setup.prepend close
    if phone.matches
        document.getElementById("content").scrollTop = 0 if appleMobile
        window.scrollTo 0, 0

# Keep the full, classic heading available when a tablet switches to wide mode.
exports.roomTitle = (heading, number, icons, dialog)->
    name = heading.text()
    details = (icon.title for icon in icons.children when icon.tagName == "I")
    button = $("<button type='button' class='phone-only room-title' aria-haspopup='dialog'>")
    button.append $("<small>").text(number.textContent), $("<span>").text(name)
    button.click ->
        dialog.showMessageDialog {
            modal: true
            title: "房间信息 #{number.textContent}"
            message: [name].concat(details).join " · "
            ok: "关闭"
        }
    heading.wrapInner("<span class='room-title-wide'></span>").prepend button
    rules = icons.querySelector ".roomname-village-rules"
    if rules
        rules.setAttribute "role", "button"
        rules.setAttribute "aria-label", rules.title
        rules.addEventListener "keydown", (event)->
            if event.key == "Enter" || event.key == " "
                event.preventDefault()
                rules.click()

exports.prepare = ->
    # The roster and actions require native dialogs. Older engines can use
    # the same room in the classic client without ever registering this PWA.
    if typeof window.HTMLDialogElement?.prototype?.showModal != "function"
        route = exports.route location.pathname
        location.replace "#{location.protocol}//#{location.host}#{route}#{location.search}#{location.hash}"
        return

    document.documentElement.lang = "zh-CN"
    head = $("head")
    head.append '<meta name="theme-color" content="#191b24">'
    head.append '<meta name="mobile-web-app-capable" content="yes">'
    head.append '<link rel="apple-touch-icon" sizes="180x180" href="/mobile/icon-180.png">'
    require('/iphone').prepare phone if appleMobile
    head.append "<style media='not all and #{phone.media}'>.phone-only{display:none!important}</style>"
    for url in JinrouFront.mobileStyles
        head.append $("<link rel='stylesheet'>").attr {href: url, media: phone.media}

    # HTML may load even if the socket never opens. Offer a manual retry only before play.
    setTimeout (->
        return if !phone.matches || !document.body || document.body.dataset.page
        status = $("<div class='app-connecting' role='status'>连接时间较长，请检查网络。</div>")
        retry = $("<button type='button' class='mobile-primary'>重新连接</button>")
        retry.click -> location.reload() unless document.body.dataset.page
        $("#content").append status.append(retry)
    ), 8000

    # Installation belongs to the top-level App page, never the desktop preview.
    return if window.self != window.top || JinrouFront.isAndroidApp
    window.addEventListener "beforeinstallprompt", (event)->
        event.preventDefault()
        installPrompt = event
    window.addEventListener "appinstalled", hideInstall
    head.append '<link rel="manifest" href="/mobile/manifest.json">'
    if window.isSecureContext && navigator.serviceWorker?
        navigator.serviceWorker.register("/sw.js", {scope: "/app/"}).catch (err)-> console.warn err

# Safari can pan the layout viewport as well as shrinking the visible area.
trackViewport = ->
    viewport = window.visualViewport
    return unless viewport?
    body = document.body
    frame = null
    update = ->
        frame = null
        return unless viewport.scale == 1
        bottom = Math.max 0, window.innerHeight - viewport.height - viewport.offsetTop
        body.style.setProperty "--app-height", "#{viewport.height}px"
        body.style.setProperty "--keyboard-inset", "#{bottom}px"
        if appleMobile
            body.style.setProperty "--app-top", "#{viewport.offsetTop}px"
            body.classList.toggle "keyboard-open", window.innerHeight - viewport.height > 120
    schedule = -> frame ?= requestAnimationFrame update
    viewport.addEventListener "resize", schedule
    viewport.addEventListener "scroll", schedule if appleMobile
    update()

exports.init = ->
    trackViewport()
    $(JT.mobile()).appendTo document.body
    $("#room-back").prependTo("body > header").click (event)->
        event.preventDefault()
        backToRooms()
    $("body > header h1 a").attr "href", "/app/rooms"
    $("#android-download").remove() if appleMobile || JinrouFront.isAndroidApp
    if JinrouFront.isAndroidApp
        # The app already has a home link. Skip the configured external redirect.
        $("#menu a[href='/backdoor/home']").parent().remove()
        window.addEventListener "jinrou-back", closeLayer
    initMenu()
    initInstall()

# Keep Android's Back behavior beside the UI, so changing a dialog never needs a new APK.
closeLayer = (event)->
    modal = document.querySelector "dialog[open]"
    if modal
        modal.close()
    else
        button = $("#dialogs-overlay .dialog-close-button:visible").last()
        if !button.length && $(".roomname-village-rules-panel.open").length
            button = $(".roomname-village-rules")
        unless button.length
            button = $("#close-setup:visible, .game-tools > button[aria-expanded=true]").first()
        return unless button.length
        button.get(0).click()
    event.preventDefault()

initMenu = ->
    dialog = document.getElementById "app-menu"
    menu = $("#menu")
    button = $("#menu-open-icon button")
    button.empty().append($("#app-menu-icon")).attr {"aria-controls":"app-menu", "aria-haspopup":"dialog"}
    # Move the existing links only while the sheet is open. Login and mode links stay live.
    icons =
        "/": "LogIn"
        "/my": "UserRound"
        "/lobby": "MessagesSquare"
        "/rooms": "House"
        "/manual": "BookOpen"
        "/manual/about": "Info"
        "/my/settings": "Settings"
        "/backdoor/home": "ArrowUpRight"
        "/app/rooms": "SlidersHorizontal"
    for link in document.querySelectorAll "#menu nav a"
        icon = if link.hasAttribute("download") then "Download" else icons[link.pathname]
        continue unless icon
        svg = document.querySelector("#app-menu-icon svg").cloneNode true
        svg.classList.add "phone-only"
        svg.firstElementChild.setAttributeNS "http://www.w3.org/1999/xlink", "xlink:href", "/mobile/icons.svg##{icon}"
        link.insertBefore svg, link.firstChild
    menu.find("nav ul").append $("<li class='phone-only'>").append $("#tutorial-link")
    button.click ->
        dialog.insertBefore menu.get(0), document.getElementById("install-app")
        dialog.showModal()
    dialog.addEventListener "click", (event)->
        dialog.close() if event.target == dialog || event.target.closest("a, button")
    dialog.addEventListener "close", -> menu.insertAfter "#userinfo"
    phone.addListener -> dialog.close() if !phone.matches && dialog.open

hideInstall = ->
    installed = true
    installPrompt = null
    $("#install-app").prop "hidden", true

showInstallGuide = ->
    message = if window.self != window.top
        "这是电脑预览。请在手机浏览器直接打开网站的 /app/rooms，再选择「添加到主屏幕」。"
    else if !window.isSecureContext
        "请用手机浏览器打开本站的 HTTPS 地址，再选择「添加到主屏幕」。"
    else if appleMobile
        "在 Safari 里点「共享」→「添加到主屏幕」。如果出现「作为网页 App 打开」，请保持开启，再点「添加」。"
    else
        "用 Android 版 Chrome 打开此页，点右上角 ⋮，选择「添加到主屏幕」或「安装并创建快捷方式」，再选「安装」。"
    JinrouFront.loadDialog().then (dialog)->
        dialog.showMessageDialog {
            modal: true
            title: "添加到主屏幕"
            message: message
            ok: "知道了"
        }

initInstall = ->
    install = document.getElementById "install-app"
    if JinrouFront.isAndroidApp || installed || navigator.standalone || standalone.matches
        install.hidden = true
        return
    failed = (err)-> showInstallGuide() unless err?.name == "AbortError"
    install.addEventListener "click", ->
        if window.self != window.top || !window.isSecureContext
            return showInstallGuide()
        try
            if typeof navigator.install == "function"
                navigator.install().then(hideInstall).catch failed
            else if installPrompt
                prompt = installPrompt
                installPrompt = null
                Promise.resolve(prompt.prompt()).catch failed
            else
                showInstallGuide()
        catch err
            failed err
