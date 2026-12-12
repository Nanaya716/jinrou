#entry!

# global ss
window.ss=require 'socketstream'

# Installation and touch behavior must be ready even while the game connects.
require('/mobile').prepare() if JinrouFront.isMobileApp

ss.server.on 'ready',->
    # 全てのやつ
    window.Index=require '/index'
    window.Shared=
        game:require '/game'
        prize:require '/prize'
    # 最初
    require('/app').init()

