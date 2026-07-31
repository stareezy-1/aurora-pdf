import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import {
  posterizePdf,
  type PosterizeConfig,
} from "@/engines/conversion-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

const DEFAULT_CONFIG: PosterizeConfig = {
  rows: 2,
  cols: 2,
  pageSize: "A4",
  orientation: "auto",
};

export function usePosterize() {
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
  const [config, setConfig] = useState<PosterizeConfig>(DEFAULT_CONFIG);

  const processor = usePdfProcessor<PosterizeConfig>({
    processFn: async (bytes, cfg, onProgress) => {
      return posterizePdf(bytes, cfg, onProgress);
    },
    outputSuffix: "poster",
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
    handleFileDrop: session.handleDrop,
    config,
    setConfig,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
