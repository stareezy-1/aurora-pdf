import { ToolLayout } from "@/components/ToolLayout/ToolLayout";
import { FileDropZone } from "@/components/FileDropZone/FileDropZone";
import { ProgressPanel } from "@/components/ProgressPanel/ProgressPanel";
import { PrivacyShield } from "@/components/PrivacyShield/PrivacyShield";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuroraStore } from "@/stores/aurora.store";
import {
  useChangePermissions,
  type PermissionKey,
} from "./hooks/useChangePermissions";

const PERMS: { key: PermissionKey; label: string }[] = [
  { key: "print", label: "Allow printing" },
  { key: "copy", label: "Allow copying text" },
  { key: "modify", label: "Allow editing" },
  { key: "annotate", label: "Allow annotating" },
  { key: "fillForms", label: "Allow filling forms" },
  { key: "assemble", label: "Allow page assembly" },
];

export default function ChangePermissionsPage() {
  usePageTitle("Change Permissions");
  const vm = useChangePermissions();

  return (
    <ToolLayout toolName="Change Permissions">
      <div className="tool-header">
        <h1>🛡️ Change Permissions</h1>
        <p>
          Set new passwords and control what recipients can do. Enforcing
          restrictions requires an owner password. Runs locally via qpdf.
        </p>
      </div>

      {!vm.file && vm.status === "idle" && (
        <FileDropZone
          accept={vm.PDF_ACCEPT}
          onFilesAccepted={vm.handleFileDrop}
          onError={(msg) => useAuroraStore.getState().failSession(msg)}
          aria-label="Drop a PDF to change permissions"
          tool="change-permissions"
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
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              maxWidth: 600,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label className="label" htmlFor="cp-current">
                Current password (if any)
              </label>
              <input
                id="cp-current"
                type="password"
                className="input"
                value={vm.currentPassword}
                onChange={(e) => vm.setCurrentPassword(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label className="label" htmlFor="cp-user">
                New user password
              </label>
              <input
                id="cp-user"
                type="password"
                className="input"
                value={vm.userPassword}
                onChange={(e) => vm.setUserPassword(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label className="label" htmlFor="cp-owner">
                New owner password
              </label>
              <input
                id="cp-owner"
                type="password"
                className="input"
                value={vm.ownerPassword}
                onChange={(e) => vm.setOwnerPassword(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 8,
              maxWidth: 600,
            }}
          >
            {PERMS.map(({ key, label }) => (
              <label
                key={key}
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                <input
                  type="checkbox"
                  checked={vm.permissions[key] ?? false}
                  onChange={(e) =>
                    vm.setPermissions({
                      ...vm.permissions,
                      [key]: e.target.checked,
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={vm.handleApply}
              disabled={vm.processor.isPending}
              aria-busy={vm.processor.isPending}
            >
              🛡️ Apply Permissions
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
          tool="change-permissions"
        />
      )}
    </ToolLayout>
  );
}
