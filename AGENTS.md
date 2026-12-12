# Agent guide (motion-panels repository)

This repo is the **motion-panels** monorepo (library + docs site). Agents here are **maintainers** working on the package or the docs.

## Repository layout

| Path | Purpose |
| --- | --- |
| `motion-panels/` | Published npm package (`motion-panels`); build inside this folder |
| `motion-panels/src/core/` | Framework-agnostic engine — panel sizing, grips, group state, DOM writes |
| `motion-panels/src/react/` | React adapter (`Group`, `Panel`, `Separator`, `Handle`, `Pin`) on motion/react |
| `motion-panels/src/vue/` | Vue adapter, render functions over the core (no SFC compiler) |
| `motion-panels/src/solid/` | Solid 2 adapter, JSX compiled by `unplugin-solid` (browser, server and preserved-JSX builds) |
| `docs/` | Documentation site (Next.js + Tailwind + Base UI) |
| `docs/content/` | Page sections and the API reference table |
| `docs/demos/` | Live demos; each one is also its own displayed source |
| `docs/components/ui/` | shadcn-generated components — lint-ignored, do not hand-edit |

The package exports four entrypoints: `motion-panels` (core), `motion-panels/react`, `motion-panels/vue` and `motion-panels/solid`. `motion` is a peer dependency; `react`, `vue`, `solid-js` and `@solidjs/web` are optional peers. The Solid build imports the engine from `motion-panels`, so registries (grips, carries, the drag veil) stay shared.

## Maintainer commands

From repo root (pnpm workspace: `motion-panels`, `docs`):

```bash
pnpm install
pnpm test                    # vitest in motion-panels
pnpm run check-types
pnpm run lint                # oxlint, type-aware, warnings are errors
pnpm run format              # oxfmt
pnpm run format:check
pnpm run build               # tsdown, into motion-panels/dist
pnpm run docs                # docs site on http://localhost:3200
```

A `pre-commit` hook runs `format:check`, `test`, `lint` and `check-types` in parallel — the same checks CI runs.

## Commits and releases

Commit messages and PR titles follow [Conventional Commits](https://www.conventionalcommits.org) (`feat(vue): …`, `fix(core): …`, `docs: …`, `chore(release): v0.8.0`). GitHub release notes are built from them: after `npm publish`, the `Build and publish` workflow tags `v<version>` and changelogithub lists the `feat`, `fix` and `perf` commits since the previous tag. Mark a breaking change with `!` (`feat!: …`) to give it a section of its own.

A release: bump `version` in `motion-panels/package.json` on a `release/v<version>` branch, merge its PR, then run `Build and publish` on `main`.

## Conventions

- Lint and format are oxlint/oxfmt only. No ESLint, no Prettier, no Biome.
- Shared lint/format ignore patterns live in `ignores.ts`.
- Do not commit unless the user asks.
