import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import type { ScannerEffectConfig } from "@/engines/conversion-engine";
import { useScannerEffect } from "./hooks/useScannerEffect";

const SLIDERS: {
  key: keyof ScannerEffectConfig;
  label: string;
  min: number;
  max: number;
}[] = [
  { key: "contrast", label: "Contrast", min: -100, max: 100 },
  { key: "brightness", label: "Brightness", min: -100, max: 100 },
  { key: "noise", label: "Noise", min: 0, max: 50 },
  { key: "yellowish", label: "Aged paper tint", min: 0, max: 100 },
];

export default function ScannerEffectPage() {
  usePageTitle("Scanner Effect");
  const vm = useScannerEffect();

  return (
    <ToolLayout toolName="Scanner Effect">
      <div className="tool-header">
        <h1>🖨️ Scanner Effect</h1>
        <p>
          Make a clean PDF look like a physical scan — grayscale, contrast,
          grain, and paper tint.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to apply a scanner effect"
          tool="scanner-effect"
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
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={vm.config.grayscale}
                onChange={(e) =>
                  vm.setConfig({ ...vm.config, grayscale: e.target.checked })
                }
              />
              Grayscale
            </label>
            {SLIDERS.map(({ key, label, min, max }) => (
              <div
                key={key}
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
              >
                <label className="label" htmlFor={`scan-${key}`}>
                  {label}: {vm.config[key] as number}
                </label>
                <input
                  id={`scan-${key}`}
                  type="range"
                  min={min}
                  max={max}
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
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-busy={vm.processor.isPending}
            >
              🖨️ Apply Scanner Effect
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
          tool="scanner-effect"
        />
      )}
    </ToolLayout>
  );
}
