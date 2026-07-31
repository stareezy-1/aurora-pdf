import { useState, useCallback } from "react";
import { useFileSession } from "@/hooks/useFileSession";
import { usePdfProcessor } from "@/hooks/usePdfProcessor";
import {
  changePermissions,
  type ChangePermissionsOptions,
} from "@/engines/security-engine";
import { useAuroraStore } from "@/stores/aurora.store";

const PDF_ACCEPT = [{ mime: "application/pdf", extension: ".pdf" }];

export type PermissionKey = keyof ChangePermissionsOptions["permissions"];

const DEFAULT_PERMISSIONS: ChangePermissionsOptions["permissions"] = {
  print: true,
  copy: true,
  modify: true,
  annotate: true,
  fillForms: true,
  assemble: true,
};

export function useChangePermissions() {
  const {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
  } = useAuroraStore();

  const session = useFileSession({ accept: PDF_ACCEPT });
  const [currentPassword, setCurrentPassword] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [permissions, setPermissions] =
    useState<ChangePermissionsOptions["permissions"]>(DEFAULT_PERMISSIONS);

  const processor = usePdfProcessor<ChangePermissionsOptions>({
    processFn: async (bytes, cfg, onProgress) => {
      return changePermissions(bytes, cfg, onProgress);
    },
    outputSuffix: "permissions",
  });

  const handleApply = useCallback(() => {
    if (!session.file) return;
    processor.run(session.file, {
      currentPassword: currentPassword || undefined,
      userPassword: userPassword || undefined,
      ownerPassword: ownerPassword || undefined,
      permissions,
    });
  }, [
    session.file,
    currentPassword,
    userPassword,
    ownerPassword,
    permissions,
    processor,
  ]);

  const handleReset = useCallback(() => {
    session.reset();
    setCurrentPassword("");
    setUserPassword("");
    setOwnerPassword("");
    setPermissions(DEFAULT_PERMISSIONS);
  }, [session]);

  return {
    status,
    progress,
    progressLabel,
    errorMessage,
    resultBlobUrl,
    outputFilename,
    clearWorkbox,
    file: session.file,
    pageCount: session.pageCount,
    handleFileDrop: session.handleDrop,
    currentPassword,
    setCurrentPassword,
    userPassword,
    setUserPassword,
    ownerPassword,
    setOwnerPassword,
    permissions,
    setPermissions,
    processor,
    handleApply,
    handleReset,
    PDF_ACCEPT,
  };
}
