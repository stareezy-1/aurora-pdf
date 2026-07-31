/**
 * useFlattenPdf — hook for the Flatten PDF tool.
 * Flatten form fields + annotations, display flattened count, Worker processing.
 *
 * Requirements: 10.1, 10.2, 10.3, 10.4
 */

import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { useAuroraStore } from "@/stores/aurora.store";
import { loadPdfDocument } from "@/engines/pdf-loader";
import { flattenAnnotations } from "@/lib/flatten-annotations";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

interface FlattenResult {
  bytes: Uint8Array;
  fieldsFlattened: number;
  annotationsFlattened: number;
}

async function flattenPdf(
  bytes: Uint8Array,
  onProgress: (pct: number, label?: string) => void,
): Promise<FlattenResult> {
  onProgress(10, "Loading PDF…");

  const pdfDoc = await loadPdfDocument(bytes);

  onProgress(35, "Flattening form fields…");

  // ── 1. Flatten interactive form fields — bakes filled values into the page
  //       content (same as BentoPDF's getForm().flatten()). ──────────────────
  let fieldsFlattened = 0;
  try {
    const form = pdfDoc.getForm();
    fieldsFlattened = form.getFields().length;
    form.flatten();
  } catch {
    // No AcroForm present, or fields could not be flattened — leave as-is.
    fieldsFlattened = 0;
  }

  onProgress(60, "Flattening annotations…");

  // ── 2. Bake non-widget annotation appearances into the page content before
  //       removing them, instead of erasing them outright. ───────────────────
  let annotationsFlattened = 0;
  try {
    annotationsFlattened = flattenAnnotations(pdfDoc);
  } catch {
    annotationsFlattened = 0;
  }

  onProgress(80, "Saving flattened PDF…");
  const result = await pdfDoc.save({ useObjectStreams: false });
  onProgress(100, "Done");

  return { bytes: result, fieldsFlattened, annotationsFlattened };
}

export function useFlattenPdf() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
  } = useAuroraStore();

  const session = useFileSession({ accept: PDF_ACCEPT });
  const [flattenStats, setFlattenStats] = useState<{
    fields: number;
    annotations: number;
  } | null>(null);

  const processor = usePdfProcessor<Record<string, never>>({
    processFn: async (bytes, _config, onProgress) => {
      const result = await flattenPdf(bytes, onProgress);
      setFlattenStats({
        fields: result.fieldsFlattened,
        annotations: result.annotationsFlattened,
      });
      return result.bytes;
    },
    outputSuffix: "flattened",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    setFlattenStats(null);
    processor.run(session.file, {});
  }, [session.file, processor]);

  const handleReset = useCallback(() => {
    session.reset();
    setFlattenStats(null);
  }, [session]);

  return {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
    file: session.file,
    pageCount: session.pageCount,
    isLoading: session.isLoading,
    handleFileDrop: session.handleDrop,
    flattenStats,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
