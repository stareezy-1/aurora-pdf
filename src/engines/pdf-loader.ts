/**
 * loadPdfDocument — BentoPDF-compatible repair-first PDF loader.
 *
 * Faithful port of BentoPDF's `utils/load-pdf-document.ts`. Every tool loads
 * PDFs through this so malformed/xref-broken or owner-locked files are first
 * normalized by qpdf (`--decrypt`, which also rebuilds the structure) before
 * pdf-lib parses them. Repair is best-effort: if qpdf is unavailable or the
 * file needs a user password, it falls back to a plain pdf-lib load with the
 * same lenient options BentoPDF uses.
 */

import { PDFDocument } from "pdf-lib";
import { runQpdf } from "@/engines/document-wasm-engine";

type LoadOptions = Parameters<typeof PDFDocument.load>[1];
type PDFDocumentInstance = Awaited<ReturnType<typeof PDFDocument.load>>;

async function repairPdfBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    return await runQpdf(bytes, (input, output) => [
      input,
      "--decrypt",
      output,
    ]);
  } catch {
    // qpdf unavailable, or the file needs a user password — skip repair.
    return null;
  }
}

export async function loadPdfDocument(
  bytes: Uint8Array,
  options?: LoadOptions,
): Promise<PDFDocumentInstance> {
  const loadOpts = {
    ignoreEncryption: true,
    throwOnInvalidObject: false,
    ...options,
  };

  const repaired = await repairPdfBytes(bytes);
  if (repaired) {
    try {
      return await PDFDocument.load(repaired, loadOpts);
    } catch {
      // Repaired bytes failed to parse — fall back to the original.
    }
  }

  return PDFDocument.load(bytes, loadOpts);
}
