# Developing @grafeo-db/ui

This file stays in the repo; it is not in the package's `files`, so the public npm page never shows it.

## Commands

```sh
npm install
npm run dev        # the demo app (demo/), routed by ?part=
npm test           # Vitest + jsdom (tests/unit); builds dist/ first if it is missing, for the package test
npm run lint       # ESLint, loading eslint.config.ts with Node's own TypeScript support
npm run typecheck  # tsc over src, tests, demo and scripts
npm run build      # vite library build, declarations, and the declaration import check
npm run e2e        # Playwright against the demo, in Playwright's Linux image through Docker (scripts/e2e.sh)
npm run e2e:serial -- --update-snapshots=all  # rewrite the screenshot baselines
```

The repo has no JavaScript sources: the scripts in `scripts/` and the ESLint config are TypeScript, which Node (22.18 or later, set in `devEngines`; CI runs Node 24) runs as is. ESLint loads `eslint.config.ts` with Node's own type stripping through `--flag unstable_native_nodejs_ts_config` in `npm run lint`, so no `jiti` is needed. The flag is unstable, which is why `eslint` is pinned to an exact version: when upgrading ESLint, check that `npm run lint` still loads the config, and drop the flag once ESLint loads TypeScript configs natively by default.

On Windows, run Vitest from PowerShell or cmd. From Git Bash the drive letter's case (`/h/` against `H:`) can load Vitest twice, and every suite fails with "Vitest failed to find the runner".

## The demo

`demo/main.tsx` routes by query string, so each end-to-end test opens one part: `?part=graph`, `inspector`, `results`, `editor`, `pages`, and the shell demos `workbench`, `simple`, `lesson` and `page` (`demo/workbench.tsx`). `&theme=dark|light` sets the first theme. The comment at the top of `demo/main.tsx` lists every parameter.

## End-to-end tests and baselines

- The baselines in `tests/e2e/__screenshots__` are Linux renders at a device scale factor of 1 (`-linux` in their names), written in Playwright's image (`mcr.microsoft.com/playwright`, the tag of the `@playwright/test` version). `scripts/e2e.sh` runs every Playwright test in that image, locally through Docker and on CI alike, so the comparison runs in both places and a visual regression fails CI. Local runs need Docker.
- `--update-snapshots` rewrites only images past the comparison threshold. A subtle restyle (a faint band, a ligature) can pass against a stale image; use `--update-snapshots=all` after a visual change, then read every image it wrote.
- Playwright starts its own demo server inside the container, so a dev server on the host is never reused, and two checkouts (worktrees) run side by side without testing each other's. `GU_E2E_PORT` sets that server's port (5260 by default).

## Design tokens

`npm run sync-tokens -- <path/to/grafeo/tokens.json>` copies the Grafeo design tokens into `tokens/grafeo.json` and regenerates `src/styles/tokens.css` (between the `design-tokens` markers) and `src/views/palette.ts` (Grafeo's palette and tokens). Those two files and `src/theme/palette.ts` (the views' own default, held by hand) are the only places the code writes a colour value; `tests/unit/no-hex.test.ts` fails on a hex literal in any other TypeScript or CSS file in `src/`. The brand marks in `src/marks/*.svg` are images with their own colours and are not scanned.

## The README screenshots

The README's screenshots load from the published package through jsDelivr, so each version's npm page shows that version's pictures: `https://cdn.jsdelivr.net/npm/@grafeo-db/ui@<version>/docs/…`. The banner (`docs/header-*.svg`) loads from the `main` branch, so a new look shows without a release. For a release:

1. Copy `tests/e2e/__screenshots__/workbench-{dark,light}-desktop-linux.png` to `docs/workbench-{dark,light}.png` when the workbench look changed.
2. Set the version in the README's screenshot URLs to the new `package.json` version; `tests/unit/package.test.ts` fails until they match.

## What goes public

The tarball holds `dist/`, `docs/`, `README.md`, `CHANGELOG.md`, `LICENSE` and `package.json`; the build puts both OFL font licences in `dist/`. `tests/unit/package.test.ts` pins this, and checks that `package.json` links the repository (and no `homepage` or `bugs`) and that the README has no development section or repo internals.

## Releasing

A version tag publishes to npm through `.github/workflows/release.yml`, using npm trusted publishing: no token, with provenance. The `npm` GitHub environment admits only `v*` tags and has no approval step, so push a tag only when releasing.

1. The build bundles the installed kosmeo into the layout workers, so release with the kosmeo the package depends on, from npm: after a kosmeo release, `npm install` (to refresh the lock), rebuild and run the checks. Never release from a tree with a local kosmeo tarball installed.
2. Set `version` in `package.json`, date the CHANGELOG heading (`## [<version>] - YYYY-MM-DD`), and point the README screenshot URLs at the new version.
3. Merge to `main`, then `git tag v<version> && git push origin v<version>`.
4. The workflow checks that the tag matches `package.json`, runs lint and tests, and publishes with `scripts/npm-publish.sh`. A version already on npm is skipped, and a prerelease goes out under `next`.

If a trusted publish fails at the Publish step with a 404 or an auth error, publish once by hand from a clean checkout of the tag: `npm ci && npm publish --access public` (2FA), adding `--tag next` for a prerelease so `latest` stays on the last full release, as `scripts/npm-publish.sh` does. `prepack` builds `dist/` first.
