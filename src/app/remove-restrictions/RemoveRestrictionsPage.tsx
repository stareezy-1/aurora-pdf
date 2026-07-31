import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import { useRemoveRestrictions } from "./hooks/useRemoveRestrictions";

export default function RemoveRestrictionsPage() {
  usePageTitle("Remove Restrictions");
  const vm = useRemoveRestrictions();

  return (
    <ToolLayout toolName="Remove Restrictions">
      <div className="tool-header">
        <h1>🔓 Remove Restrictions</h1>
        <p>
          Strip owner-password locks that block printing, copying, or editing —
          producing a fully usable PDF. Runs locally via qpdf.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to remove restrictions"
          tool="remove-restrictions"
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
              gap: 8,
              maxWidth: 400,
            }}
          >
            <label className="label" htmlFor="rr-password">
              Owner password (only if the file has one)
            </label>
            <input
              id="rr-password"
              type="password"
              className="input"
              placeholder="Leave blank if not password-protected"
              value={vm.password}
              onChange={(e) => vm.setPassword(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-label="Remove restrictions"
              aria-busy={vm.processor.isPending}
            >
              🔓 Remove Restrictions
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
          tool="remove-restrictions"
        />
      )}
    </ToolLayout>
  );
}
