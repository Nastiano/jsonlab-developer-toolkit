# Third-party notices

This repository's own code is under the MIT licence (see `LICENSE`). The production build also contains the following third-party packages, each under its own licence. Their copyright stays with their authors.

| Package | Licence |
| --- | --- |
| `@fontsource-variable/archivo` | OFL-1.1 |
| `@fontsource-variable/space-grotesk` | OFL-1.1 |
| `@fontsource/ibm-plex-mono` | OFL-1.1 |
| `lucide-react` | ISC |
| `monaco-editor` | MIT |
| `react` | MIT |
| `react-dom` | MIT |

- **Monaco Editor** is bundled unmodified, including its JSON language service and web workers; nothing is loaded from a CDN.
- **Fonts** (`@fontsource*` packages) are distributed under the [SIL Open Font License 1.1](https://openfontlicense.org). The font files are bundled into the build unmodified.
- **Icons** come from [Lucide](https://lucide.dev) (ISC licence).
- Development-only tools (Vite, TypeScript, Vitest, Playwright, oxlint, Tailwind CSS) are not part of the published site.

No code, images or data were copied from other projects.
