#!/bin/sh
# The build's first step in a fresh checkout (docs/history/SPEC.md section 2): install, turn on the
# pre-push hook, write Henderson Supply (the made-up distributor every test and example uses), and
# run the Node tests. The pages are static and the functions run on Vercel, so there is no local
# server: each pull request's Vercel preview is the running app.
#
#   sh scripts/init.sh
set -eu
cd "$(dirname "$0")/.."

npm ci
npm run hooks
node scripts/fixtures/henderson/make.mjs
npm test

echo "Ready. TEST_MODE is on unless set to exactly \"off\": nothing reaches a real person or card."
