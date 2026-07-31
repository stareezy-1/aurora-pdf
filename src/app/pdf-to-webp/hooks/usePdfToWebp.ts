import { useState } from "react";
import { useFileProcessor } from "@/hooks/useFileProcessor";
import { useAuroraStore } from "@/stores/aurora.store";
import { pdfToWebp } from "@/engines/conversion-engine";
import { packageFilesAsZip } from "@/lib/zip-helper";
import type { DpiOption } from "@/types/tool.types";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export function usePdfToWebp() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
  } = useAuroraStore();

  const [dpi, setDpi] = useState<DpiOption>(150);

  const processor = useFileProcessor({
    process: async (file, onProgress) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pages = await pdfToWebp(bytes, dpi, onProgress);
      const base = file.name.replace(/\.pdf$/i, "");
      if (pages.length === 1) {
        const buf = pages[0].data.buffer.slice(
          pages[0].data.byteOffset,
          pages[0].data.byteOffset + pages[0].data.byteLength,
        ) as ArrayBuffer;
        return {
          blob: new Blob([buf], { type: "image/webp" }),
          filename: `${base}.webp`,
        };
      }
      const zip = await packageFilesAsZip(pages);
      return { blob: zip, filename: `${base}_webp.zip` };
    },
  });

  return {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
    dpi,
    setDpi,
    processor,
    PDF_ACCEPT,
  };
}
