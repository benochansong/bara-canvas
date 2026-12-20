# Third-party components

See [distributed notices](../public/THIRD_PARTY_NOTICES.txt) for license texts and the lockfile for exact resolution. No converted files or user data are sent to a codec service.

| Package                                                                                                                                                   | License                                 | Role                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------- |
| [ag-psd 34.2.8](https://github.com/Agamnentzar/ag-psd)                                                                                                    | MIT                                     | PSD read and write with image data in a worker |
| pako 2.1.0, base64-js 1.5.1                                                                                                                               | MIT and Zlib, MIT respectively          | ag-psd dependencies                            |
| [gifenc 1.0.3](https://github.com/mattdesl/gifenc)                                                                                                        | MIT                                     | Single frame quantization and LZW              |
| [@jsquash/webp 1.5.0 and @jsquash/avif 2.1.1](https://github.com/jamsinclair/jSquash)                                                                     | Apache-2.0                              | Browser WASM encode only                       |
| libwebp, [libavif](https://github.com/AOMediaCodec/libavif/blob/v1.0.1/LICENSE), [libaom](https://aomedia.googlesource.com/aom/+/refs/heads/main/LICENSE) | BSD family, additional embedded notices | Codec components                               |
| wasm-feature-detect 1.10.1                                                                                                                                | Apache-2.0                              | Runtime codec feature selection                |
| fflate 0.8.4                                                                                                                                              | MIT                                     | Existing ZIP and zlib implementation           |

TypeScript, Vite, Vitest and Playwright are development dependencies. Pillow was used locally for compatibility checks only. The app does not require Python. Current scoped review covers package metadata and available notices. Audit transitive native codec builds and applicable patent grants before distributing binaries.

## Installed direct dependencies · 1.0.0-alpha

Read from the installed manifests and license files with `pnpm qa:audit`. Development tools are excluded from the web payload. Bundled JavaScript, WOFF2 and codec payload sizes are in the [performance report](PERFORMANCE_REPORT.md). Keep the supplied notices with the web assets, including copyright, license and attribution text. Retain applicable Apache notices and changes, font notices and embedded codec terms. Review native codec provenance and distribution rights separately before external release.

| Package                            | Installed | Declared license and file | Use     | Purpose and delivery                 |
| ---------------------------------- | --------- | ------------------------- | ------- | ------------------------------------ |
| @fontsource-variable/inter         | 5.3.2     | OFL-1.1 · LICENSE         | runtime | Inter · local WOFF2                  |
| @fontsource-variable/space-grotesk | 5.3.1     | OFL-1.1 · LICENSE         | runtime | Space Grotesk · local WOFF2          |
| @jsquash/avif                      | 2.1.1     | Apache-2.0 · LICENSE      | runtime | AVIF · lazy WASM                     |
| @jsquash/webp                      | 1.5.0     | Apache-2.0 · LICENSE      | runtime | WebP lossless · lazy WASM            |
| ag-psd                             | 34.2.8    | MIT · LICENSE             | runtime | PSD · lazy worker module             |
| fflate                             | 0.8.4     | MIT · LICENSE             | runtime | ZIP · project and batch              |
| gifenc                             | 1.0.3     | MIT · LICENSE.md          | runtime | GIF · lazy palette encoder           |
| lucide-react                       | 0.562.0   | ISC · LICENSE             | runtime | SVG icons · UI                       |
| react                              | 19.3.1    | MIT · LICENSE             | runtime | Component runtime · framework        |
| react-dom                          | 19.3.1    | MIT · LICENSE             | runtime | DOM renderer · framework             |
| zod                                | 4.6.7     | MIT · LICENSE             | runtime | File validation · schema and workers |
| zustand                            | 5.1.0     | MIT · LICENSE             | runtime | Store · UI                           |
| @eslint/js                         | 10.0.1    | MIT · LICENSE             | dev     | Lint defaults                        |
| @playwright/test                   | 1.66.1    | Apache-2.0 · LICENSE      | dev     | System and browser tests             |
| @types/node                        | 24.19.5   | MIT · LICENSE             | dev     | Node types                           |
| @types/react                       | 19.3.4    | MIT · LICENSE             | dev     | React types                          |
| @types/react-dom                   | 19.3.0    | MIT · LICENSE             | dev     | DOM types                            |
| @vitejs/plugin-react               | 5.2.0     | MIT · LICENSE             | dev     | Vite JSX transform                   |
| eslint                             | 10.17.0   | MIT · LICENSE             | dev     | Lint runner                          |
| eslint-plugin-react-hooks          | 7.1.1     | MIT · LICENSE             | dev     | Hook checks                          |
| globals                            | 16.5.0    | MIT · license             | dev     | ESLint globals                       |
| prettier                           | 3.10.3    | MIT · LICENSE             | dev     | Formatting                           |
| typescript                         | 5.9.3     | Apache-2.0 · LICENSE.txt  | dev     | Type checker                         |
| typescript-eslint                  | 8.76.0    | MIT · LICENSE             | dev     | Typed linting                        |
| vite                               | 7.3.8     | MIT · LICENSE.md          | dev     | Dev server and bundling              |
| vitest                             | 4.1.12    | MIT · LICENSE.md          | dev     | Unit runner                          |

TIFF strip handling and restricted SVG validation are in the repository. The browser rasterizes accepted SVG. Fonts are local. The package audit reported zero advisories among 260 dependency entries in this environment. This snapshot does not certify security, every transitive right or suitability for commercial use.
