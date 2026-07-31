import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import type { PosterizeConfig } from "@/engines/conversion-engine";
import { usePosterize } from "./hooks/usePosterize";

export default function PosterizePage() {
  usePageTitle("Posterize PDF");
  const vm = usePosterize();

  function update<K extends keyof PosterizeConfig>(
    key: K,
    value: PosterizeConfig[K],
  ) {
    vm.setConfig({ ...vm.config, [key]: value });
  }

  return (
    <ToolLayout toolName="Posterize PDF">
      <div className="tool-header">
        <h1>🧱 Posterize PDF</h1>
        <p>
          Split each page into a grid of tiles across multiple sheets to print a
          large poster from a standard printer.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to posterize"
          tool="posterize"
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
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: 16,
              maxWidth: 560,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="poster-rows">
                Rows
              </label>
              <input
                id="poster-rows"
                type="number"
                min={1}
                max={10}
                className="input"
                value={vm.config.rows}
                onChange={(e) =>
                  update("rows", Math.max(1, Number(e.target.value) || 1))
                }
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="poster-cols">
                Columns
              </label>
              <input
                id="poster-cols"
                type="number"
                min={1}
                max={10}
                className="input"
                value={vm.config.cols}
                onChange={(e) =>
                  update("cols", Math.max(1, Number(e.target.value) || 1))
                }
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="poster-size">
                Page size
              </label>
              <select
                id="poster-size"
                className="input"
                value={vm.config.pageSize}
                onChange={(e) =>
                  update(
                    "pageSize",
                    e.target.value as PosterizeConfig["pageSize"],
                  )
                }
              >
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
                <option value="Legal">Legal</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="label" htmlFor="poster-orientation">
                Orientation
              </label>
              <select
                id="poster-orientation"
                className="input"
                value={vm.config.orientation}
                onChange={(e) =>
                  update(
                    "orientation",
                    e.target.value as PosterizeConfig["orientation"],
                  )
                }
              >
                <option value="auto">Auto</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-busy={vm.processor.isPending}
            >
              🧱 Posterize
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
          tool="posterize"
        />
      )}
    </ToolLayout>
  );
}
