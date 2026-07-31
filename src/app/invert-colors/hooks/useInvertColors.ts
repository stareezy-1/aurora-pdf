/**
 * useInvertColors — hook for the Invert Colors tool.
 * Rasterizes each page and inverts RGB (negative / dark-mode look).
 */

import { useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { invertColors } from "@/engines/conversion-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export function useInvertColors() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
  } = useAuroraStore();

  const session = useFileSession({ accept: PDF_ACCEPT, generatePreview: true });

  const processor = usePdfProcessor<Record<string, never>>({
    processFn: async (bytes, _config, onProgress) => {
      return invertColors(bytes, onProgress);
    },
    outputSuffix: "inverted",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    processor.run(session.file, {});
  }, [session.file, processor]);

  const handleReset = useCallback(() => {
    session.reset();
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
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
