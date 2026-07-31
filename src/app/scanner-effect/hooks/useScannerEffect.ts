import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import {
  scannerEffect,
  type ScannerEffectConfig,
} from "@/engines/conversion-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

const DEFAULT_CONFIG: ScannerEffectConfig = {
  grayscale: true,
  contrast: 15,
  brightness: 0,
  noise: 8,
  yellowish: 10,
};

export function useScannerEffect() {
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
  const [config, setConfig] = useState<ScannerEffectConfig>(DEFAULT_CONFIG);

  const processor = usePdfProcessor<ScannerEffectConfig>({
    processFn: async (bytes, cfg, onProgress) => {
      return scannerEffect(bytes, cfg, onProgress);
    },
    outputSuffix: "scanned",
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
