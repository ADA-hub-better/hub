#!/usr/bin/env bash
# Runs every test, then puts the committed work live in two steps: the new files in site/a and site/fonts first, then the pages that ask for them.
set -euo pipefail
cd "$(dirname "$0")/.."; url=https://hub.ascendance-online.com; [ -z "$(git status --porcelain)" ] || { echo "Commit first."; exit 1; }
latest() { git fetch -q origin main; git merge-base --is-ancestor origin/main HEAD || { echo "main has work this branch lacks."; exit 1; }; }
node tools/build.mjs check; latest; head=$(git rev-parse HEAD)
node tools/test.mjs || { echo "Tests failed. Nothing was released."; exit 1; }
[ "$(git rev-parse HEAD)" = "$head" ] && [ -z "$(git status --porcelain)" ] || { echo "The code changed while the tests ran. Nothing was released."; exit 1; }; latest
sum() { sha256sum | cut -c1-16; }
waitfor() { for _ in $(seq 60); do [ "$(curl -s "$url/$1" | sum)" = "$(sum < "site/$2")" ] && return; sleep 3; done; echo "$1 is not live yet; stopped."; exit 1; }
if ! git diff --quiet origin/main HEAD -- site/a site/fonts site/_headers; then
  tree=$(export GIT_INDEX_FILE="$(mktemp -u)"; git read-tree origin/main; git ls-tree -r HEAD site/a site/fonts site/_headers | awk '{print $1" "$3"\t"$4}' | git update-index --add --index-info; git write-tree; rm -f "$GIT_INDEX_FILE")
  first=$(git commit-tree "$tree" -p origin/main -m "New files for the next release")
  git merge -q --no-edit -s ours "$first" -m "Release" ; git push -q origin "$first:refs/heads/main"
  for f in $(git diff --name-only --diff-filter=A "$first^" "$first" -- site/a site/fonts | sed 's#^site/##' | grep -v files.json); do waitfor "$f" "$f"; done; sleep 20
fi
git push -q origin HEAD:main; waitfor sw.js sw.js; echo "live"
