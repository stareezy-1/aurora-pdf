import { useState, useCallback } from "react";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { overlayPdf, type OverlayOptions } from "@/engines/security-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

interface OverlayConfig {
  overlayFile: File;
  options: OverlayOptions;
}

export function useOverlay() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
  } = useAuroraStore();

  const [baseFile, setBaseFile] = useState<File | null>(null);
  const [overlayFile, setOverlayFile] = useState<File | null>(null);
  const [mode, setMode] = useState<OverlayOptions["mode"]>("overlay");
  const [toPages, setToPages] = useState("");

  const processor = usePdfProcessor<OverlayConfig>({
    processFn: async (baseBytes, cfg, onProgress) => {
      const overlayBytes = new Uint8Array(await cfg.overlayFile.arrayBuffer());
      return overlayPdf(baseBytes, overlayBytes, cfg.options, onProgress);
    },
    outputSuffix: "overlay",
  });

  const handleApply = useCallback(() => {
    if (!baseFile || !overlayFile) return;
    processor.run(baseFile, {
      overlayFile,
      options: { mode, toPages: toPages || undefined },
    });
  }, [baseFile, overlayFile, mode, toPages, processor]);

  const handleReset = useCallback(() => {
    setBaseFile(null);
    setOverlayFile(null);
    setMode("overlay");
    setToPages("");
    useAuroraStore.getState().clearWorkbox();
  }, []);

  return {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    baseFile,
    setBaseFile,
    overlayFile,
    setOverlayFile,
    mode,
    setMode,
    toPages,
    setToPages,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
