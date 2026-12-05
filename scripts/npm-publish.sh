#!/usr/bin/env bash
# Publishes the package in the current directory, or skips it when this version is already on
# npm, so a re-run of a release is safe while a real failure still fails the job. Extra arguments
# go to `npm publish`. A prerelease version (one with a hyphen, such as 0.2.0-beta.1) goes out
# under the `next` dist-tag, so `latest` stays on the last full release.
#
# Publishing uses npm trusted publishing: the job needs `id-token: write` and npm 11.5.1 or later,
# and no token. Provenance is off (publishConfig), because the source repository is private.
set -euo pipefail

name=$(node -p "require('./package.json').name")
version=$(node -p "require('./package.json').version")

if [ -n "$(npm view "${name}@${version}" version 2>/dev/null || true)" ]; then
  echo "${name}@${version} is already on npm, skipping"
  exit 0
fi

case "$version" in
  *-*)
    echo "Publishing ${name}@${version} under the dist-tag next"
    npm publish --access public --tag next "$@"
    ;;
  *)
    echo "Publishing ${name}@${version}"
    npm publish --access public "$@"
    ;;
esac
