import { useFileProcessor } from "@/hooks/useFileProcessor";
import { useAuroraStore } from "@/stores/aurora.store";
import { pdfToSvg } from "@/engines/conversion-engine";
import { packageFilesAsZip } from "@/lib/zip-helper";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export function usePdfToSvg() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
  } = useAuroraStore();

  const processor = useFileProcessor({
    process: async (file, onProgress) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pages = await pdfToSvg(bytes, onProgress);
      const base = file.name.replace(/\.pdf$/i, "");
      const encoder = new TextEncoder();
      if (pages.length === 1) {
        return {
          blob: new Blob([pages[0].data], { type: "image/svg+xml" }),
          filename: `${base}.svg`,
        };
      }
      const zip = await packageFilesAsZip(
        pages.map((p) => ({
          filename: p.filename,
          data: encoder.encode(p.data),
        })),
      );
      return { blob: zip, filename: `${base}_svg.zip` };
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
    processor,
    PDF_ACCEPT,
  };
}
