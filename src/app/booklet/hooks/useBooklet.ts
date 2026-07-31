import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { bookletPdf, type BookletConfig } from "@/engines/organization-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export function useBooklet() {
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
  const [paperSize, setPaperSize] = useState<BookletConfig["paperSize"]>("A4");

  const processor = usePdfProcessor<BookletConfig>({
    processFn: async (bytes, cfg, onProgress) => {
      return bookletPdf(bytes, cfg, onProgress);
    },
    outputSuffix: "booklet",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    processor.run(session.file, { paperSize });
  }, [session.file, paperSize, processor]);

  const handleReset = useCallback(() => {
    session.reset();
    setPaperSize("A4");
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
    paperSize,
    setPaperSize,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
