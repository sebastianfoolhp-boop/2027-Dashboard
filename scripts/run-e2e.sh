#!/bin/bash
# Fresh local database, then the walk-through. The app must already be running on port 3027.
cd "$(dirname "$0")/.." || exit 1
node scripts/mock-supabase.mjs > /dev/null 2>&1 &
mock=$!
sleep 3
node scripts/e2e.mjs
status=$?
kill "$mock"
exit $status
