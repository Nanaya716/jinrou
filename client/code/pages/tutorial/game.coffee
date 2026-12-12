app = require '/app'
tutorial_view = null

exports.start = (roomid)->
    node = document.getElementById 'tutorial-game-app'
    pi18n = app.getI18n()
    papp = JinrouFront.loadGameTutorial()

    Promise.all([pi18n, papp]).then(([i18n, japp])->
        return unless document.contains node
        japp.place {
            i18n: i18n
            node: node
            teamColors: Shared.game.makeTeamColors()
            getUserProfile:->
                new Promise (resolve)->
                    ss.rpc "user.myProfile", (res)->
                        # The tutorial runs in memory and does not need a real account.
                        res ?= {userid: "tutorial_guest", name: "游客"}
                        unless res.icon
                            res.icon = null
                        resolve res
        })
    .then (v)->
        if document.contains node
            tutorial_view = v
        else
            v?.unmount()

exports.end = ->
    tutorial_view?.unmount()
    tutorial_view = null

