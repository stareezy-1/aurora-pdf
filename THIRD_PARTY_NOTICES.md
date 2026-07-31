# Third-party processing engines

AuroraPDF can load the following browser-side engines. Documents remain in the browser; only engine code/assets are fetched.

- `@matbee/libreoffice-converter` 2.5.0 — MPL-2.0. Used for Office-to-PDF conversion. Source: https://github.com/matbeedotcom/libreoffice-document-converter
- `@bentopdf/pymupdf-wasm` 0.11.16 — AGPL-3.0-only. Loaded as an optional, separately hosted runtime for PDF compression and conversion. Source: https://github.com/alam00000/bentopdf-pymupdf-wasm
- `@bentopdf/gs-wasm` 0.1.1 — AGPL-3.0-only. Loaded by the PyMuPDF runtime and for PDF/A conversion. Source: https://github.com/alam00000/bentopdf-gs-wasm
- `@neslinesli93/qpdf-wasm` 0.3.0 — Apache-2.0 (wraps qpdf, Apache-2.0). Bundled WASM used for 256-bit AES encryption and password removal. Source: https://github.com/neslinesli93/qpdf-wasm

BentoPDF itself was used as a behavioral reference at commit `59de52931110d0b7605a5d0167841052d46dac72`; no BentoPDF application source is vendored into AuroraPDF.
