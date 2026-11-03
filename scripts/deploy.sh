#!/usr/bin/env bash
# Deploys the helper bot: pull, install, build, restart the systemd unit (sm-helper).
# Run as the service user (helper):  bash ~/bot/scripts/deploy.sh
# The restart needs the sudo rule installed by `sudo make install` (see Makefile).
#
# Everything lives in main() so bash has parsed the whole script before `git pull` rewrites it.
set -euo pipefail

UNIT=sm-helper.service

main() {
  cd "${APP_DIR:-$HOME/bot}"

  echo "==> Pulling latest changes"
  local before
  before="$(git rev-parse HEAD)"
  git fetch
  git reset --hard origin/main
  git pull origin

  echo "==> Installing dependencies"
  bun install

  echo "==> Building"
  bun run build

  echo "==> Restarting service"
  sudo systemctl restart "$UNIT"

  # A unit can crash right after a successful start, so look again after a moment.
  sleep 5
  if ! systemctl is-active --quiet "$UNIT"; then
    echo "$UNIT: NOT active. Logs: journalctl -u $UNIT -n 100" >&2
    exit 1
  fi
  echo "$UNIT: active"

  if ! git diff --quiet "$before" HEAD -- deploy/ Makefile; then
    echo "NOTE: deploy/ or Makefile changed. Apply with 'sudo make install' (as a sudo user, in this directory)."
  fi
  echo "Deployment complete!"
}

main "$@"
