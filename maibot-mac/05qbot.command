#!/bin/bash
set -euo pipefail
umask 077
base="$HOME/Library/Application Support/05qbot"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
unset HTTP_HOST WEBUI_HOST
mai="$base/mai/bin/maibot"
if [[ ! -x "$mai" && -x "$HOME/Code/jinrou-maibot-mac/.venv/bin/maibot" ]]; then
  mai="$HOME/Code/jinrou-maibot-mac/.venv/bin/maibot"
fi
case "${1:-help}" in
  install)
    mkdir -p "$base/workspace"
    if [[ ! -x "$mai" ]]; then uv venv --python 3.13 "$base/mai"; fi
    uv pip install --python "$(dirname "$mai")/python" maibot==1.5.0
    if [[ ! -e "$base/workspace/config/bot_config.toml" ]]; then
      "$mai" init --directory "$base/workspace"
    fi ;;
  mai) exec "$mai" run --directory "$base/workspace" ;;
  list) exec "$mai" host list --directory "$base/workspace" ;;
  tunnel)
    target=$(cat "$base/ssh-target")
    opts=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no -o ConnectTimeout=10)
    socket=/srv/jinrou/shared/maim/gateway.sock
    # Remove only an orphaned socket left behind by a previous SSH session.
    ssh -nT "${opts[@]}" "$target" 'set -e; f=/srv/jinrou/shared/maim/gateway.sock; if test -S "$f"; then sockets=$(ss -xlH); if echo "$sockets" | grep -Fq "$f"; then exit 1; fi; rm -- "$f"; fi'
    exec ssh -nNT "${opts[@]}" -o ExitOnForwardFailure=yes -o ServerAliveInterval=20 \
      -o ServerAliveCountMax=3 -R "$socket:127.0.0.1:8001" "$target" ;;
  *) echo "用法：./05qbot.command install | mai | list | tunnel" ;;
esac
