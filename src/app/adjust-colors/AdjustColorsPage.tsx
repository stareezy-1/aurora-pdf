import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import type { AdjustColorsConfig } from "@/engines/conversion-engine";
import { useAdjustColors } from "./hooks/useAdjustColors";

const SLIDERS: { key: keyof AdjustColorsConfig; label: string }[] = [
  { key: "brightness", label: "Brightness" },
  { key: "contrast", label: "Contrast" },
  { key: "saturation", label: "Saturation" },
];

export default function AdjustColorsPage() {
  usePageTitle("Adjust Colors");
  const vm = useAdjustColors();

  return (
    <ToolLayout toolName="Adjust Colors">
      <div className="tool-header">
        <h1>🎚️ Adjust Colors</h1>
        <p>
          Tune brightness, contrast, and saturation, or convert to grayscale.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to adjust colors"
          tool="adjust-colors"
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
              display: "flex",
              flexDirection: "column",
              gap: 14,
              maxWidth: 420,
            }}
          >
            {SLIDERS.map(({ key, label }) => (
              <div
                key={key}
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
              >
                <label className="label" htmlFor={`adj-${key}`}>
                  {label}: {vm.config[key] as number}
                </label>
                <input
                  id={`adj-${key}`}
                  type="range"
                  min={-100}
                  max={100}
                  value={vm.config[key] as number}
                  onChange={(e) =>
                    vm.setConfig({
                      ...vm.config,
                      [key]: Number(e.target.value),
                    })
                  }
                />
              </div>
            ))}
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={vm.config.grayscale}
                onChange={(e) =>
                  vm.setConfig({ ...vm.config, grayscale: e.target.checked })
                }
              />
              Convert to grayscale
            </label>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-busy={vm.processor.isPending}
            >
              🎚️ Apply Adjustments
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
          tool="adjust-colors"
        />
      )}
    </ToolLayout>
  );
}
