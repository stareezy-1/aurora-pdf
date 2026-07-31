# Security Audit — AuroraPDF Processing Libraries

Documents are processed exclusively in browser memory and are never uploaded. On first use, advanced tools may download pinned WASM engine assets from jsDelivr; those requests contain no document bytes. Office conversion assets are served from AuroraPDF's own origin.

## Library Audit Table

| Library          | Pinned Version | Verified Network Behavior                                                                         |
| ---------------- | -------------- | ------------------------------------------------------------------------------------------------- |
| pdf-lib          | 1.17.1         | No network requests. Operates entirely on in-memory Uint8Array buffers.                           |
| pdfjs-dist       | 4.4.168        | Worker script loaded from local bundle only. No external fetches during PDF parsing or rendering. |
| tesseract.js     | 5.1.1          | Language model files use Tesseract's configured runtime; no user document bytes are uploaded.     |
| xlsx (SheetJS)   | 0.20.3         | No network requests. Reads/writes spreadsheet formats entirely in memory.                         |
| jszip            | 3.10.1         | No network requests. Creates ZIP archives entirely in memory.                                     |
| html2canvas      | 1.4.1          | No outbound network requests — renders DOM to canvas locally.                                     |
| LibreOffice WASM | 2.5.0          | Same-origin assets; converts Office files in a dedicated browser worker.                          |
| PyMuPDF WASM     | 0.11.16        | Pinned assets may be fetched from jsDelivr; document bytes stay inside the browser runtime.       |
| Ghostscript WASM | 0.1.1          | Pinned assets may be fetched from jsDelivr; PDF/A conversion remains local.                       |

## Verification

Network behavior can be verified in browser DevTools → Network. Initial use may fetch pinned engine assets; processing must not send `fetch`/XHR requests containing the selected document.
