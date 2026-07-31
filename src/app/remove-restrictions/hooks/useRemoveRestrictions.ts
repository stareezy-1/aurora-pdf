/**
 * useRemoveRestrictions — hook for the Remove Restrictions tool.
 * Uses qpdf WASM to strip owner-password permission locks (print/copy/edit).
 */

import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { removeRestrictions } from "@/engines/security-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export function useRemoveRestrictions() {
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
  const [password, setPassword] = useState("");

  const processor = usePdfProcessor<{ password: string }>({
    processFn: async (bytes, config, onProgress) => {
      return removeRestrictions(
        bytes,
        config.password || undefined,
        onProgress,
      );
    },
    outputSuffix: "unlocked",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    processor.run(session.file, { password });
  }, [session.file, password, processor]);

  const handleReset = useCallback(() => {
    session.reset();
    setPassword("");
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
    password,
    setPassword,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
