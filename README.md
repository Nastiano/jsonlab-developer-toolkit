# JSONLab

Developer toolkit to format, validate, compare and explore JSON in the browser. An independent portfolio project: a small, working demo, not a commercial product.

**Live demo:** not published yet. After deployment it will be at https://nastiano.github.io/jsonlab-developer-toolkit/ (GitHub Pages).

## Purpose

Shows a code editor (Monaco) wired to a strict JSON engine that never changes your data by accident: big numbers keep their digits, duplicate keys are reported instead of silently dropped, and every error says where it is.

## Key features

- **Editor:** format (2 spaces, 4 spaces or tabs), minify, sort keys, copy, download, open a local file (up to 2 MB), load an example, clear. Operations are disabled or refused while the text is invalid.
- **Validate:** syntax check plus optional [JSON Schema](https://json-schema.org) validation. Problems are listed with line and column and marked inside the editor.
- **Compare:** two editors and a structural diff by path (added, removed, changed, type changed). Key order, spacing and number notation (`1` vs `1.0`) are ignored. Arrays are compared by position, which the page says.
- **Tree:** collapsible view with value types, search across keys and values, copy the path of any value (`$.users[0]["first name"]`), long lists shown in pages.
- **Honest warnings:** duplicate keys; integers beyond 2^53 and numbers that lose precision as JavaScript numbers (the original text is kept when formatting).
- **Errors in plain words** with line and column: trailing commas, single quotes, comments, unterminated strings, bad escapes, leading zeros, `NaN`/`Infinity`, extra content after the value, and more.
- Limits: 2 MB of text, nesting depth 512.
- Light, dark and system theme (the editor follows it); English and Spanish; labelled controls, keyboard-operable tabs, visible focus.
- Your text is saved in this browser only (`localStorage`); if the browser refuses to save, a visible warning says so. Nothing is uploaded.

## Screenshots

![JSONLab on desktop](docs/screenshot.webp)

![JSONLab on a phone](docs/screenshot-phone.webp)

The screenshots show the built-in example (loaded with the "Load example" button and formatted) in the production build.

## Technology stack

React 19, TypeScript, Vite, Tailwind CSS 4, [Monaco Editor](https://github.com/microsoft/monaco-editor) bundled locally (no CDN) and loaded on demand. No backend, no accounts, no network requests.

## Architecture

```
src/lib/parser.ts    strict JSON parser that returns an AST with offsets, error codes and warnings
src/lib/print.ts     format / minify / sort keys from the AST (raw numbers and duplicate keys are kept), paths
src/lib/diff.ts      structural diff by path
src/lib/search.ts    tree search
src/lib/monaco.ts    loads Monaco and its JSON/editor web workers lazily, themes, schema registration
src/lib/storage.ts   versioned localStorage load/save
src/components/      Editor, Validate, Compare and Tree tabs, JsonEditor (Monaco wrapper), ParseStatus
```

Design choices:

- Formatting, sorting and diffing work on the parser's own AST, not on `JSON.parse`, so numbers such as `12345678901234567890` and repeated keys are never rounded or dropped.
- Syntax errors come from the project's parser (localised, with line and column). Schema problems come from Monaco's JSON language service, so those messages are in English.
- The editor and its workers are a separate, lazily loaded chunk; the page shell loads first.

## Installation

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | type-check and production build |
| `npm run lint` | oxlint |
| `npm run typecheck` | `tsc -b` |
| `npm test` | Vitest: parser, printer, diff, UI components (Monaco replaced by a textarea) |
| `npm run test:e2e` | Playwright, desktop and phone, with the real Monaco editor |
| `node scripts/screenshots.mjs` | retakes the README screenshots from `npm run preview` |

## Tests

Run on 2026-12-19: lint, type-check and build clean; 85 unit and component tests; 14 Playwright tests (7 scenarios on desktop and on a phone viewport), including real Monaco typing, JSON Schema validation and dark theme.

## Deployment

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages (Settings → Pages → Source: GitHub Actions). No configuration or secrets are needed.

## Limitations

- The editor bundle is large (about 3.6 MB of JavaScript before compression, plus the editor and JSON workers); it loads only when an editor is shown.
- Schema validation uses Monaco's JSON service: it supports the common JSON Schema keywords but I have not verified every draft. Remote `$ref` URLs are not fetched.
- Arrays are compared by position, not matched by content.
- Texts over 2 MB are refused; very large documents may be slow in the tree.
- The data stays in one browser; there is no sync between devices.

## Licence

MIT (see `LICENSE`). Third-party packages: `THIRD_PARTY_NOTICES.md`.
