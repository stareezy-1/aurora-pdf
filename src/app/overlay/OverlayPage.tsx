import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import type { OverlayOptions } from "@/engines/security-engine";
import { useOverlay } from "./hooks/useOverlay";

export default function OverlayPage() {
  usePageTitle("Overlay / Underlay PDF");
  const vm = useOverlay();

  return (
    <ToolLayout toolName="Overlay / Underlay PDF">
      <div className="tool-header">
        <h1>🗂️ Overlay / Underlay</h1>
        <p>
          Stamp one PDF over (or under) another — great for letterheads,
          backgrounds, or watermark documents. Runs locally via qpdf.
        </p>
      </div>

      {vm.status === "idle" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div>
            <label className="label">Base PDF</label>
            {vm.baseFile ? (
              <div className="file-info-strip">
                <span className="file-icon">📄</span>
                <div>
                  <div className="file-name">{vm.baseFile.name}</div>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => vm.setBaseFile(null)}
                  style={{ marginLeft: "auto" }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <FileDropZone
                accept={vm.PDF_ACCEPT}
                onFilesAccepted={([f]) => vm.setBaseFile(f)}
                onError={(msg) => useAuroraStore.getState().failSession(msg)}
                aria-label="Drop the base PDF"
                tool="overlay"
              />
            )}
          </div>

          <div>
            <label className="label">Overlay / Underlay PDF</label>
            {vm.overlayFile ? (
              <div className="file-info-strip">
                <span className="file-icon">📄</span>
                <div>
                  <div className="file-name">{vm.overlayFile.name}</div>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => vm.setOverlayFile(null)}
                  style={{ marginLeft: "auto" }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <FileDropZone
                accept={vm.PDF_ACCEPT}
                onFilesAccepted={([f]) => vm.setOverlayFile(f)}
                onError={(msg) => useAuroraStore.getState().failSession(msg)}
                aria-label="Drop the overlay PDF"
                tool="overlay"
              />
            )}
          </div>

          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="ov-mode">
                Mode
              </label>
              <select
                id="ov-mode"
                className="input"
                value={vm.mode}
                onChange={(e) =>
                  vm.setMode(e.target.value as OverlayOptions["mode"])
                }
              >
                <option value="overlay">Overlay (on top)</option>
                <option value="underlay">Underlay (behind)</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="ov-pages">
                Apply to pages (optional)
              </label>
              <input
                id="ov-pages"
                type="text"
                className="input"
                placeholder="e.g. 1-3,5"
                value={vm.toPages}
                onChange={(e) => vm.setToPages(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={
                !vm.baseFile || !vm.overlayFile || vm.processor.isPending
              }
              aria-busy={vm.processor.isPending}
            >
              🗂️ Apply {vm.mode === "overlay" ? "Overlay" : "Underlay"}
            </button>
            <button className="btn btn-secondary" onClick={vm.handleReset}>
              Clear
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
          onDownload={() => useAuroraStore.getState().clearWorkbox()}
          onReset={vm.handleReset}
          tool="overlay"
        />
      )}
    </ToolLayout>
  );
}
