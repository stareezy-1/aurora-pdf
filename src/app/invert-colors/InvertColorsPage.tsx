import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import { useInvertColors } from "./hooks/useInvertColors";

export default function InvertColorsPage() {
  usePageTitle("Invert Colors");
  const vm = useInvertColors();

  return (
    <ToolLayout toolName="Invert Colors">
      <div className="tool-header">
        <h1>🌗 Invert Colors</h1>
        <p>
          Flip every page to its color negative — turning light documents dark
          and easier on the eyes. All processing happens locally.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to invert colors"
          tool="invert-colors"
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

          <div
            style={{
              padding: "12px 16px",
              background: "rgba(0,204,255,0.06)",
              border: "1px solid rgba(0,204,255,0.2)",
              borderRadius: "var(--radius-md)",
              fontSize: 13,
              color: "var(--text-muted)",
            }}
          >
            ℹ️ Pages are rasterized to invert colors, so the output no longer
            contains selectable text.
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-label="Invert colors"
              aria-busy={vm.processor.isPending}
            >
              🌗 Invert Colors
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
          tool="invert-colors"
        />
      )}
    </ToolLayout>
  );
}
