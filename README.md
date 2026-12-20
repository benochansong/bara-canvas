# BARA CANVAS

**DIGITAL IMAGE STUDIO** · Imagine. Create. Transform.

Desktop browser raster editor · 0.1.0-alpha. The app processes images locally.

## Run locally

Use Node 24 LTS and pnpm 11.25.0. From the repository root run

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Open the localhost URL printed by Vite. Use a desktop viewport at least 1280 × 720. English is the default. Switch to Korean in the title bar or Preferences.

## Workflow

- Create a document from File or choose one of seven size presets. RGB 8-bit pixels only. Each side is 1–8192 px, reduced to 4096 when a device reports 2 GB RAM or less. A buffer of 128 MiB or more triggers a warning. Browser and GPU limits still apply.
- Open or drop local PNG, JPEG or WebP files. Each opens in a separate tab. Use H or Space to pan, Z to zoom, Alt-click to zoom out, or the wheel. View includes fit and actual size. Help lists shortcuts. Browser-reserved shortcuts may require the menu.
- Select layers, double-click to rename, toggle visibility, undo or redo. Export visible layers at native resolution as PNG with transparency or JPEG with a white matte and adjustable quality.
- Project saving is unavailable in Phase 001. Export before closing. Painting, advanced layers, filters, other color modes, AI and desktop installers remain planned. The wordmark is temporary.

## Verification

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
pnpm preview
```

With Chrome already installed, use `$env:BARA_BROWSER='chrome'` in PowerShell before running browser tests instead of installing Chromium. Static output goes to `dist/`. See [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [development rules](docs/DEVELOPMENT_RULES.md) and [third-party notices](public/THIRD_PARTY_NOTICES.txt).
