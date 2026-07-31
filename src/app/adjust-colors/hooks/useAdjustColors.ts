import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import {
  adjustColors,
  type AdjustColorsConfig,
} from "@/engines/conversion-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

const DEFAULT_CONFIG: AdjustColorsConfig = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  grayscale: false,
};

export function useAdjustColors() {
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
  const [config, setConfig] = useState<AdjustColorsConfig>(DEFAULT_CONFIG);

  const processor = usePdfProcessor<AdjustColorsConfig>({
    processFn: async (bytes, cfg, onProgress) => {
      return adjustColors(bytes, cfg, onProgress);
    },
    outputSuffix: "adjusted",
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
