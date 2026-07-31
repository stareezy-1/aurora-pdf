/**
 * useNUp — hook for the N-up tool.
 * Places 2/4/9/16 source pages onto each output sheet in a grid.
 */

import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { nUpPdf, type NUpConfig } from "@/engines/organization-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

const DEFAULT_CONFIG: NUpConfig = {
  perSheet: 2,
  pageSize: "A4",
  orientation: "auto",
  margins: true,
  border: false,
};

export function useNUp() {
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
  const [config, setConfig] = useState<NUpConfig>(DEFAULT_CONFIG);

  const processor = usePdfProcessor<NUpConfig>({
    processFn: async (bytes, cfg, onProgress) => {
      return nUpPdf(bytes, cfg, onProgress);
    },
    outputSuffix: "n-up",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    processor.run(session.file, config);
  }, [session.file, config, processor]);

  const handleReset = useCallback(() => {
    session.reset();
    setConfig(DEFAULT_CONFIG);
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
    config,
    setConfig,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
