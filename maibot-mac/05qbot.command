#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
unset HTTP_HOST WEBUI_HOST
base="$HOME/Library/Application Support/05qbot"
workspace="$base/workspace"
mai="$base/mai/bin/maibot"
py="$base/adapter/bin/python"
case "${1:-help}" in
  install)
    command -v uv >/dev/null || { echo '需要先安装 uv，见 README.md'; exit 1; }
    mkdir -p "$workspace"
    for env in mai adapter; do
      if [[ ! -x "$base/$env/bin/python" ]]; then
        uv venv --python 3.13 "$base/$env"
      fi
    done
    uv pip install --python "$base/mai/bin/python" maibot==1.5.0
    uv pip install --python "$py" aiohttp==3.14.5
    "$mai" --version
    if [[ ! -e "$workspace/.initialized" ]]; then
      "$mai" init --directory "$workspace"
      touch "$workspace/.initialized"
    fi
    "$py" -B -m unittest -v test_bridge
    ;;
  mai) exec "$mai" run --directory "$workspace" ;;
  list) exec "$mai" host list --directory "$workspace" ;;
  test) exec "$py" -B -m unittest -v test_bridge ;;
  setup|preview) exec "$py" -B bridge.py "$1" ;;
  live)
    "$py" -B -u bridge.py live &
    worker=$!
    tunnel=""
    cleanup() {
      if [[ -n "$tunnel" ]]; then kill "$tunnel" 2>/dev/null || true; fi
      kill "$worker" 2>/dev/null || true
    }
    trap cleanup EXIT
    trap 'exit 130' INT TERM HUP
    sleep 2
    kill -0 "$worker" 2>/dev/null || { echo '桥未就绪，未启动 SSH'; exit 1; }
    while kill -0 "$worker" 2>/dev/null; do
      ssh -nNT -o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no \
        -o ExitOnForwardFailure=yes -o ConnectTimeout=10 -o ServerAliveInterval=20 \
        -o ServerAliveCountMax=3 -R 127.0.0.1:8791:127.0.0.1:8791 jinrou &
      tunnel=$!
      while kill -0 "$worker" 2>/dev/null && kill -0 "$tunnel" 2>/dev/null; do sleep 1; done
      kill -0 "$worker" 2>/dev/null || exit 1
      wait "$tunnel" || true
      tunnel=""
      echo "隧道已断开，15 秒后重连，Ctrl+C 停止"
      sleep 15
    done
    ;;
  *) echo "用法：./05qbot.command install | test | mai | list | setup | preview | live" ;;
esac
