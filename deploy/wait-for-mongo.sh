#!/usr/bin/env bash
# Waits until MongoDB accepts TCP connections. Used as ExecStartPre= by the sm-helper unit, because
# mongod.service reports "started" before MongoDB is listening.
#
# Usage: wait-for-mongo.sh [host] [port] [timeout-seconds]
set -euo pipefail

host="${1:-127.0.0.1}"
port="${2:-27017}"
timeout="${3:-60}"

for ((i = 0; i < timeout; i++)); do
  if (exec 3<>"/dev/tcp/${host}/${port}") 2>/dev/null; then
    exit 0
  fi
  sleep 1
done

echo "MongoDB not reachable on ${host}:${port} after ${timeout}s" >&2
exit 1
