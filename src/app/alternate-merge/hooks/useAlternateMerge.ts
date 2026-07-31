import { useState, useCallback } from "react";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import { alternateMerge } from "@/engines/organization-engine";
import { useAuroraStore } from "@/stores/aurora.store";

export interface AlternateFile {
  id: string;
  file: File;
}

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];
const MAX_FILES = 10;

export function useAlternateMerge() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
  } = useAuroraStore();

  const [files, setFiles] = useState<AlternateFile[]>([]);

  const processor = usePdfProcessor<AlternateFile[]>({
    processFn: async (_, list, onProgress) => {
      const buffers: Uint8Array[] = [];
      for (const item of list) {
        buffers.push(new Uint8Array(await item.file.arrayBuffer()));
      }
      return alternateMerge(buffers, onProgress);
    },
    outputSuffix: "interleaved",
  });

  const handleFileDrop = useCallback((dropped: File[]) => {
    const valid = dropped.filter((f) => f.type === "application/pdf");
    setFiles((prev) =>
      [
        ...prev,
        ...valid.map((f) => ({ id: crypto.randomUUID(), file: f })),
      ].slice(0, MAX_FILES),
    );
  }, []);

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleApply = useCallback(() => {
    if (files.length < 2) return;
    processor.run(files[0].file, files);
  }, [files, processor]);

  const handleReset = useCallback(() => {
    setFiles([]);
    useAuroraStore.getState().clearWorkbox();
  }, []);

  return {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    files,
    handleFileDrop,
    removeFile,
    handleApply,
    handleReset,
    processor,
    MAX_FILES,
    PDF_ACCEPT,
  };
}
