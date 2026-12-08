#!/usr/bin/env bash
# The Playwright tests, always in Playwright's Linux image, as kosmeo-view runs its own: on a developer's machine and on
# CI's runner alike they run in that container through Docker, so every screenshot baseline is written and checked by
# the same Chromium and fonts. Inside the image (its browsers are in /ms-playwright) they run directly. Extra arguments
# go to `playwright test` (--project, --workers, --update-snapshots=all to rewrite the baselines).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ -d /ms-playwright ]; then
  cd "$ROOT"
  exec npx playwright test "$@"
fi

# The image of the @playwright/test version in package.json
IMAGE="mcr.microsoft.com/playwright:v1.65.1-noble"
mount="$ROOT"
command -v cygpath > /dev/null && mount="$(cygpath -w "$ROOT")"
# node_modules stays the container's own (an anonymous volume): the host's is built for another platform
MSYS_NO_PATHCONV=1 docker run --rm --ipc=host -e CI -e GU_E2E_PORT -e DOCS_IMAGES \
  -v "$mount:/work" -v /work/node_modules \
  -w /work "$IMAGE" \
  bash -c 'npm ci --no-audit --no-fund > /dev/null && npx playwright test "$@"' bash "$@"
