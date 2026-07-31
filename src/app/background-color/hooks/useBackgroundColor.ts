import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { backgroundColorPdf } from "@/engines/organization-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export function useBackgroundColor() {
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
  const [color, setColor] = useState("#fffef0");

  const processor = usePdfProcessor<{ color: string }>({
    processFn: async (bytes, cfg, onProgress) => {
      return backgroundColorPdf(bytes, cfg.color, onProgress);
    },
    outputSuffix: "background",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    processor.run(session.file, { color });
  }, [session.file, color, processor]);

  const handleReset = useCallback(() => {
    session.reset();
    setColor("#fffef0");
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
    color,
    setColor,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
