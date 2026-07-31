import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import { useAlternateMerge } from "./hooks/useAlternateMerge";

export default function AlternateMergePage() {
  usePageTitle("Alternate & Mix");
  const vm = useAlternateMerge();

  return (
    <ToolLayout toolName="Alternate & Mix">
      <div className="tool-header">
        <h1>🔀 Alternate & Mix</h1>
        <p>
          Interleave pages from two or more PDFs round-robin — ideal for merging
          separate front and back scans into one document.
        </p>
      </div>

      {vm.status === "idle" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <FileDropZone
            accept={vm.PDF_ACCEPT}
            multiple
            onFilesAccepted={vm.handleFileDrop}
            onError={(msg) => useAuroraStore.getState().failSession(msg)}
            aria-label="Drop PDFs to interleave"
            tool="alternate-merge"
          />

          {vm.files.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {vm.files.map((f, i) => (
                <div key={f.id} className="file-info-strip">
                  <span className="file-icon">📄</span>
                  <div>
                    <div className="file-name">
                      {i + 1}. {f.file.name}
                    </div>
                    <div className="file-size">
                      {(f.file.size / 1024).toFixed(1)} KB
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => vm.removeFile(f.id)}
                    style={{ marginLeft: "auto" }}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <p
                style={{ fontSize: 12, color: "var(--text-muted)", margin: 0 }}
              >
                {vm.files.length < 2
                  ? "Add at least 2 PDFs to interleave."
                  : `${vm.files.length} files — pages will be taken one at a time from each, in order.`}
              </p>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  className="btn btn-primary btn-lg"
                  onClick={vm.handleApply}
                  disabled={vm.files.length < 2 || vm.processor.isPending}
                  aria-busy={vm.processor.isPending}
                >
                  🔀 Interleave PDFs
                </button>
                <button className="btn btn-secondary" onClick={vm.handleReset}>
                  Clear
                </button>
              </div>
            </div>
          )}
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
          tool="alternate-merge"
        />
      )}
    </ToolLayout>
  );
}
