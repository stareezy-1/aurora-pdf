import {
  WorkerBrowserConverter,
  type InputFormat,
  type WasmLoadProgress,
} from "@matbee/libreoffice-converter/browser";
import createQpdfModule, { type QpdfInstance } from "@neslinesli93/qpdf-wasm";
import qpdfWasmUrl from "@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url";

const PYMUPDF_URL =
  import.meta.env.VITE_WASM_PYMUPDF_URL ??
  "https://cdn.jsdelivr.net/npm/@bentopdf/pymupdf-wasm@0.11.16/";
const GHOSTSCRIPT_URL =
  import.meta.env.VITE_WASM_GS_URL ??
  "https://cdn.jsdelivr.net/npm/@bentopdf/gs-wasm@0.1.1/assets/";
const OFFICE_ASSET_URL = `${import.meta.env.BASE_URL}libreoffice-wasm/`;

export interface PyMuPDFCompressionOptions {
  images: {
    enabled: boolean;
    quality: number;
    dpiTarget: number;
    dpiThreshold: number;
    convertToGray: boolean;
  };
  scrub: { metadata: boolean; thumbnails: boolean; xmlMetadata?: boolean };
  subsetFonts: boolean;
  save: { garbage: 4; deflate: boolean; clean: boolean; useObjstms: boolean };
}

export interface PyMuPDFPage {
  getText(format?: string): string;
  findTables(): Array<{ rows: (string | null)[][] }>;
  toSvg(): string;
}

export interface PyMuPDFDocument {
  pageCount: number;
  getPage(index: number): PyMuPDFPage;
  close(): void;
}

export interface PyMuPDFEngine {
  load(): Promise<void>;
  compressPdf(
    file: Blob,
    options: PyMuPDFCompressionOptions,
  ): Promise<{ blob: Blob; compressedSize: number }>;
  open(file: Blob | File): Promise<PyMuPDFDocument>;
  pdfToDocx(file: Blob | File): Promise<Blob>;
  pdfToText(file: Blob | File): Promise<string>;
  extractImages(
    file: Blob | File,
  ): Promise<Array<{ data: Uint8Array; ext: string }>>;
  rasterizePdf(
    file: Blob | File,
    options: {
      dpi?: number;
      format?: string;
      pages?: number[];
      grayscale?: boolean;
      quality?: number;
    },
  ): Promise<Blob>;
}

interface PyMuPDFModule {
  PyMuPDF: new (options: {
    assetPath: string;
    ghostscriptUrl: string;
  }) => PyMuPDFEngine;
}

let pyMuPDFPromise: Promise<PyMuPDFEngine> | null = null;

function normalizeBaseUrl(value: string): string {
  const url = new URL(value, window.location.origin);
  if (url.protocol !== "https:" && url.origin !== window.location.origin) {
    throw new Error("WASM engine URLs must use HTTPS or the current origin.");
  }
  return url.href.endsWith("/") ? url.href : `${url.href}/`;
}

export function loadPyMuPDF(): Promise<PyMuPDFEngine> {
  if (pyMuPDFPromise) return pyMuPDFPromise;

  pyMuPDFPromise = (async () => {
    const baseUrl = normalizeBaseUrl(PYMUPDF_URL);
    const module = (await import(
      /* @vite-ignore */ `${baseUrl}dist/index.js`
    )) as PyMuPDFModule;
    const engine = new module.PyMuPDF({
      assetPath: `${baseUrl}assets/`,
      ghostscriptUrl: normalizeBaseUrl(GHOSTSCRIPT_URL),
    });
    await engine.load();
    return engine;
  })().catch((error) => {
    pyMuPDFPromise = null;
    throw new Error(
      `Unable to load the PDF engine: ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  });

  return pyMuPDFPromise;
}

let officeConverter: WorkerBrowserConverter | null = null;
let officeInitialization: Promise<WorkerBrowserConverter> | null = null;

async function loadOfficeConverter(
  onProgress?: (progress: WasmLoadProgress) => void,
): Promise<WorkerBrowserConverter> {
  if (officeConverter?.isReady()) return officeConverter;
  if (officeInitialization) return officeInitialization;
  if (!crossOriginIsolated) {
    throw new Error(
      "Office conversion requires cross-origin isolation headers (COOP/COEP).",
    );
  }

  officeInitialization = (async () => {
    const converter = new WorkerBrowserConverter({
      sofficeJs: `${OFFICE_ASSET_URL}soffice.js`,
      sofficeWasm: `${OFFICE_ASSET_URL}soffice.wasm.gz`,
      sofficeData: `${OFFICE_ASSET_URL}soffice.data.gz`,
      sofficeWorkerJs: `${OFFICE_ASSET_URL}soffice.worker.js`,
      browserWorkerJs: `${OFFICE_ASSET_URL}browser.worker.global.js`,
      onProgress,
    });
    await converter.initialize();
    officeConverter = converter;
    return converter;
  })().catch((error) => {
    officeInitialization = null;
    throw error;
  });

  return officeInitialization;
}

export async function convertOfficeToPdf(
  file: File,
  onProgress: (percent: number, label?: string) => void,
): Promise<Uint8Array> {
  const converter = await loadOfficeConverter((progress) =>
    onProgress(Math.round(progress.percent * 0.8), progress.message),
  );
  const extension = file.name.split(".").pop()?.toLowerCase() as
    | InputFormat
    | undefined;
  onProgress(85, "Converting document…");
  const result = await converter.convert(
    new Uint8Array(await file.arrayBuffer()),
    { outputFormat: "pdf", inputFormat: extension },
    file.name,
  );
  onProgress(100, "Done");
  return new Uint8Array(result.data);
}

export function pdfBlob(bytes: Uint8Array): Blob {
  const data = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return new Blob([data], { type: "application/pdf" });
}

interface GhostscriptEngine {
  convertToPDFA(pdfBuffer: ArrayBuffer, profile: string): Promise<ArrayBuffer>;
}

interface GhostscriptGlobal {
  loadGS?: (config: { baseUrl: string }) => Promise<GhostscriptEngine>;
  GhostscriptWASM?: new (baseUrl: string) => GhostscriptEngine & {
    init?: () => Promise<void>;
  };
}

let ghostscriptPromise: Promise<GhostscriptEngine> | null = null;

export function loadGhostscript(): Promise<GhostscriptEngine> {
  if (ghostscriptPromise) return ghostscriptPromise;

  ghostscriptPromise = (async () => {
    const baseUrl = normalizeBaseUrl(GHOSTSCRIPT_URL);
    await new Promise<void>((resolve, reject) => {
      const source = `${baseUrl}gs.js`;
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${source}"]`,
      );
      if (existing?.dataset.loaded === "true") return resolve();
      const script = existing ?? document.createElement("script");
      script.src = source;
      script.async = true;
      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = () => reject(new Error("Unable to load Ghostscript."));
      if (!existing) document.head.appendChild(script);
    });

    const scope = globalThis as typeof globalThis & GhostscriptGlobal;
    if (scope.loadGS) return scope.loadGS({ baseUrl });
    if (scope.GhostscriptWASM) {
      const engine = new scope.GhostscriptWASM(baseUrl);
      await engine.init?.();
      return engine;
    }
    throw new Error("Ghostscript did not expose a supported browser API.");
  })().catch((error) => {
    ghostscriptPromise = null;
    throw error;
  });

  return ghostscriptPromise;
}

// ---------------------------------------------------------------------------
// qpdf WASM — real 256-bit AES encryption, password removal, and repair.
// This is the same engine BentoPDF uses for its security tools.
// ---------------------------------------------------------------------------

/** Emscripten FS surface we rely on (not fully described by the package types). */
interface QpdfFileSystem {
  writeFile(path: string, data: Uint8Array): void;
  readFile(path: string, opts: { encoding: "binary" }): Uint8Array;
  unlink(path: string): void;
}

interface QpdfRuntime extends Omit<QpdfInstance, "FS"> {
  FS: QpdfFileSystem;
}

let qpdfPromise: Promise<QpdfRuntime> | null = null;

export function loadQpdf(): Promise<QpdfRuntime> {
  if (qpdfPromise) return qpdfPromise;

  qpdfPromise = (
    createQpdfModule({
      locateFile: () => qpdfWasmUrl,
    }) as unknown as Promise<QpdfRuntime>
  ).catch((error) => {
    qpdfPromise = null;
    throw new Error(
      `Unable to load the qpdf engine: ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  });

  return qpdfPromise;
}

/**
 * Run a qpdf command against the given bytes in the WASM in-memory FS.
 * `buildArgs` receives the virtual input/output paths and returns the argv.
 *
 * qpdf throws on a non-zero exit (e.g. wrong password); warnings (exit 3)
 * still produce an output file, so success is decided by a readable,
 * non-empty output rather than the exit code alone.
 */
export async function runQpdf(
  inputBytes: Uint8Array,
  buildArgs: (input: string, output: string) => string[],
): Promise<Uint8Array> {
  const qpdf = await loadQpdf();
  const input = "/input.pdf";
  const output = "/output.pdf";

  qpdf.FS.writeFile(input, inputBytes);
  try {
    let threw: unknown = null;
    try {
      qpdf.callMain(buildArgs(input, output));
    } catch (error) {
      threw = error;
    }

    let out: Uint8Array | null = null;
    try {
      out = qpdf.FS.readFile(output, { encoding: "binary" });
    } catch {
      out = null;
    }

    if (!out || out.length === 0) {
      throw new Error(
        threw instanceof Error
          ? threw.message
          : "qpdf could not process the PDF.",
        { cause: threw },
      );
    }
    return new Uint8Array(out);
  } finally {
    try {
      qpdf.FS.unlink(input);
    } catch {
      /* already gone */
    }
    try {
      qpdf.FS.unlink(output);
    } catch {
      /* already gone */
    }
  }
}

/**
 * Run a qpdf command with multiple input files written into the WASM FS.
 * Used by tools like overlay/underlay that reference a second PDF.
 */
export async function runQpdfMulti(
  inputs: Array<{ path: string; bytes: Uint8Array }>,
  buildArgs: (output: string) => string[],
  outputPath = "/output.pdf",
): Promise<Uint8Array> {
  const qpdf = await loadQpdf();
  for (const { path, bytes } of inputs) {
    qpdf.FS.writeFile(path, bytes);
  }
  try {
    let threw: unknown = null;
    try {
      qpdf.callMain(buildArgs(outputPath));
    } catch (error) {
      threw = error;
    }
    let out: Uint8Array | null = null;
    try {
      out = qpdf.FS.readFile(outputPath, { encoding: "binary" });
    } catch {
      out = null;
    }
    if (!out || out.length === 0) {
      throw new Error(
        threw instanceof Error
          ? threw.message
          : "qpdf could not process the PDF.",
        { cause: threw },
      );
    }
    return new Uint8Array(out);
  } finally {
    for (const { path } of inputs) {
      try {
        qpdf.FS.unlink(path);
      } catch {
        /* ignore */
      }
    }
    try {
      qpdf.FS.unlink(outputPath);
    } catch {
      /* ignore */
    }
  }
}
