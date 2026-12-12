# Safari can still offer pull-to-refresh at the page boundary. Never cancel
# in-list scrolling, horizontal swipes, text editing, selection or pinch zoom.
exports.prepare = (phone)->
    document.documentElement.classList.add "apple-mobile"
    head = $("head")
    head.append '<meta name="apple-mobile-web-app-capable" content="yes">'
    head.append '<meta name="apple-mobile-web-app-title" content="月下人狼">'
    head.append '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'

    start = null
    stop = ->
        start = null
        document.removeEventListener "touchmove", move
    move = (event)->
        return stop() unless event.cancelable && event.touches.length == 1
        finger = event.touches[0]
        dy = finger.clientY - start.clientY
        if dy > Math.abs(finger.clientX - start.clientX)
            event.preventDefault()
        else
            stop()

    begin = (event)->
        stop()
        return unless phone.matches && event.touches.length == 1
        return if window.visualViewport?.scale > 1 || window.getSelection()?.isCollapsed == false
        return unless event.target instanceof Element
        return if event.target.closest 'input, textarea, select, [contenteditable="true"]'
        for element in event.composedPath() when element instanceof HTMLElement
            return if element.scrollTop > 0
            break if element.tagName == "DIALOG"
        start = event.touches[0]
        document.addEventListener "touchmove", move, {passive: false}

    document.addEventListener "touchstart", begin, {passive: true}
    document.addEventListener "touchend", stop, {passive: true}
    document.addEventListener "touchcancel", stop, {passive: true}
