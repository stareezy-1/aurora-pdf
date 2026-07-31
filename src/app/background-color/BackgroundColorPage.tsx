import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import { useBackgroundColor } from "./hooks/useBackgroundColor";

export default function BackgroundColorPage() {
  usePageTitle("Background Color");
  const vm = useBackgroundColor();

  return (
    <ToolLayout toolName="Background Color">
      <div className="tool-header">
        <h1>🎨 Background Color</h1>
        <p>
          Paint a solid color behind every page — handy for scanned or
          transparent PDFs.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to add a background color"
          tool="background-color"
        />
      )}

      {vm.file && vm.status === "idle" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="file-info-strip">
            <span className="file-icon">📄</span>
            <div>
              <div className="file-name">{vm.file.name}</div>
              <div className="file-size">
                {vm.pageCount > 0 ? `${vm.pageCount} pages` : ""}
              </div>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              onClick={vm.handleReset}
              style={{ marginLeft: "auto" }}
            >
              Change file
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <label className="label" htmlFor="bg-color">
              Background color
            </label>
            <input
              id="bg-color"
              type="color"
              value={vm.color}
              onChange={(e) => vm.setColor(e.target.value)}
              style={{
                width: 56,
                height: 36,
                border: "none",
                background: "none",
              }}
            />
            <input
              type="text"
              className="input"
              value={vm.color}
              onChange={(e) => vm.setColor(e.target.value)}
              style={{ maxWidth: 120 }}
            />
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-busy={vm.processor.isPending}
            >
              🎨 Apply Background
            </button>
            <button className="btn btn-secondary" onClick={vm.handleReset}>
              Change file
            </button>
          </div>
        </div>
      )}

      <ProgressPanel
        status={vm.status}
        progress={vm.progress}
        label={vm.progressLabel}
        errorMessage={vm.errorMessage ?? undefined}
        onRetry={vm.handleReset}
      />
      {vm.status === "success" && (
        <PrivacyShield
          variant="card"
          status={vm.status}
          outputFilename={vm.outputFilename ?? undefined}
          blobUrl={vm.resultBlobUrl}
          onDownload={vm.clearWorkbox}
          onReset={vm.handleReset}
          tool="background-color"
        />
      )}
    </ToolLayout>
  );
}
