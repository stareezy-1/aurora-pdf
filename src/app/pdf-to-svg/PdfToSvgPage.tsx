import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import { usePdfToSvg } from "./hooks/usePdfToSvg";

export default function PdfToSvgPage() {
  usePageTitle("PDF to SVG");
  const vm = usePdfToSvg();

  return (
    <ToolLayout toolName="PDF to SVG">
      <div className="tool-header">
        <h1>🧩 PDF to SVG</h1>
        <p>
          Convert each PDF page to a scalable vector SVG using PyMuPDF. The
          engine downloads and caches on first use.
        </p>
      </div>

      {vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={([f]) => vm.processor.run(f)}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to convert to SVG"
          tool="pdf-to-svg"
        />
      )}

      <ProgressPanel
        status={vm.status}
        progress={vm.progress}
        label={vm.progressLabel}
        errorMessage={vm.errorMessage ?? undefined}
        onRetry={vm.clearWorkbox}
      />
      {vm.status === "success" && (
        <PrivacyShield
          variant="card"
          status={vm.status}
          outputFilename={vm.outputFilename ?? undefined}
          blobUrl={vm.resultBlobUrl}
          onDownload={vm.clearWorkbox}
          onReset={vm.clearWorkbox}
          tool="pdf-to-svg"
        />
      )}
    </ToolLayout>
  );
}
