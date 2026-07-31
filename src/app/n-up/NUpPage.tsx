import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import type { NUpConfig } from "@/engines/organization-engine";
import { useNUp } from "./hooks/useNUp";

export default function NUpPage() {
  usePageTitle("N-up PDF");
  const vm = useNUp();

  function update<K extends keyof NUpConfig>(key: K, value: NUpConfig[K]) {
    vm.setConfig({ ...vm.config, [key]: value });
  }

  return (
    <ToolLayout toolName="N-up PDF">
      <div className="tool-header">
        <h1>🔲 N-up PDF</h1>
        <p>
          Place multiple pages onto each sheet (2, 4, 9, or 16-up) to save paper
          when printing. All processing happens locally.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to arrange N-up"
          tool="n-up"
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
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: 16,
              maxWidth: 520,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="nup-per-sheet">
                Pages per sheet
              </label>
              <select
                id="nup-per-sheet"
                className="input"
                value={vm.config.perSheet}
                onChange={(e) =>
                  update(
                    "perSheet",
                    Number(e.target.value) as NUpConfig["perSheet"],
                  )
                }
              >
                <option value={2}>2 (2×1)</option>
                <option value={4}>4 (2×2)</option>
                <option value={9}>9 (3×3)</option>
                <option value={16}>16 (4×4)</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="nup-page-size">
                Output page size
              </label>
              <select
                id="nup-page-size"
                className="input"
                value={vm.config.pageSize}
                onChange={(e) =>
                  update("pageSize", e.target.value as NUpConfig["pageSize"])
                }
              >
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
                <option value="Legal">Legal</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="nup-orientation">
                Orientation
              </label>
              <select
                id="nup-orientation"
                className="input"
                value={vm.config.orientation}
                onChange={(e) =>
                  update(
                    "orientation",
                    e.target.value as NUpConfig["orientation"],
                  )
                }
              >
                <option value="auto">Auto</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={vm.config.margins}
                onChange={(e) => update("margins", e.target.checked)}
              />
              Add margins &amp; gutters
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={vm.config.border}
                onChange={(e) => update("border", e.target.checked)}
              />
              Draw border around each page
            </label>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-label="Create N-up PDF"
              aria-busy={vm.processor.isPending}
            >
              🔲 Create N-up PDF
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
          tool="n-up"
        />
      )}
    </ToolLayout>
  );
}
