#!/bin/sh
set -eu
umask 077
until [ -s /data/nest.db ]; do sleep 30; done
while true; do
  out=/snapshots/nest-$(date -u +%F).db
  sqlite3 /data/nest.db ".timeout 30000" ".backup '$out.tmp'"
  test "$(sqlite3 "$out.tmp" 'pragma integrity_check')" = ok
  mv "$out.tmp" "$out"
  find /snapshots -type f -name 'nest-*.db' -mtime +29 -delete
  sleep 86400
done
