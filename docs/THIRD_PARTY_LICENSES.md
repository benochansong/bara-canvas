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
