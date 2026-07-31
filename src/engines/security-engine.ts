/**
 * Security Engine — encrypt, decrypt, sanitize, remove metadata,
 * digital signature (X.509 placeholder), and signature validation.
 *
 * Requirements: 8.1–8.7, 68.1–68.6, 69.1–69.4, 70.1–70.5, 71.1–71.4
 *
 * NOTE on encryption: encrypt/decrypt run on qpdf WASM (the same engine
 * BentoPDF uses), giving real 256-bit AES encryption and password removal
 * that interoperates with PDFs protected by other tools.
 *
 * NOTE on PKCS#12 / full CAdES-PAdES signing: a complete cryptographic
 * signature requires a PKCS#12 parser (e.g. node-forge or pkijs) which
 * is not bundled. This engine creates a visible signature appearance field
 * via pdf-lib's AcroForm API and embeds the signer metadata. The byte-range
 * hash is left as a placeholder — recipients will see "signature validity
 * unknown" in Acrobat until a full PKCS#12 implementation is wired in.
 */

import {
  PDFName,
  PDFString,
  PDFDict,
  PDFArray,
  PDFHexString,
  rgb,
  StandardFonts,
} from "pdf-lib";
import type { ProgressCallback } from "@/types/engine.types";
import { InvalidCertificateError } from "@/lib/errors";
import { runQpdf, runQpdfMulti } from "@/engines/document-wasm-engine";
import { loadPdfDocument } from "@/engines/pdf-loader";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function copyBytes(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
}

// ---------------------------------------------------------------------------
// Public API — Encryption (qpdf WASM, 256-bit AES — same engine as BentoPDF)
// ---------------------------------------------------------------------------

export interface EncryptOptions {
  userPassword: string;
  /** Defaults to userPassword when omitted (Req 8.7) */
  ownerPassword?: string;
  /** Kept for API compatibility; qpdf always applies 256-bit AES. */
  algorithm?: "rc4-128" | "aes-256";
  permissions: {
    print?: boolean;
    copy?: boolean;
    edit?: boolean;
    annotate?: boolean;
  };
}

/**
 * Encrypt a PDF with user + owner passwords and permission flags using
 * qpdf's real 256-bit AES encryption.
 *
 * Permission restrictions are only applied when a distinct owner password is
 * supplied — matching BentoPDF and the PDF spec, since without a separate
 * owner password the user can lift any restriction after opening the file.
 *
 * Requirements: 8.1, 8.2, 8.3, 8.7
 */
export async function encryptPdf(
  bytes: Uint8Array,
  opts: EncryptOptions,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(20, "Loading encryption engine…");

  const userPassword = opts.userPassword;
  const ownerInput = opts.ownerPassword?.trim() ?? "";
  const ownerPassword = ownerInput || userPassword;
  const hasDistinctOwner = ownerInput !== "" && ownerInput !== userPassword;

  onProgress?.(50, "Encrypting with 256-bit AES…");

  const result = await runQpdf(copyBytes(bytes), (input, output) => {
    const args = [input, "--encrypt", userPassword, ownerPassword, "256"];
    if (hasDistinctOwner) {
      const p = opts.permissions;
      args.push(
        `--print=${p.print ? "full" : "none"}`,
        `--modify=${p.edit ? "all" : "none"}`,
        `--extract=${p.copy ? "y" : "n"}`,
        `--annotate=${p.annotate ? "y" : "n"}`,
      );
    }
    args.push("--", output);
    return args;
  });

  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// Public API — Decryption (qpdf WASM — handles AES + RC4 from any tool)
// ---------------------------------------------------------------------------

/**
 * Remove password protection from a PDF using the user or owner password.
 * qpdf validates the password and rejects an incorrect one.
 *
 * Requirements: 8.4, 8.5, 8.6
 */
export async function decryptPdf(
  bytes: Uint8Array,
  password: string,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(20, "Loading decryption engine…");
  onProgress?.(50, "Removing encryption…");

  try {
    const result = await runQpdf(copyBytes(bytes), (input, output) => [
      input,
      `--password=${password}`,
      "--decrypt",
      "--",
      output,
    ]);
    onProgress?.(100, "Done");
    return result;
  } catch (error) {
    throw new Error(
      "Could not decrypt the PDF. The password may be incorrect, or the file uses an unsupported encryption format.",
      { cause: error },
    );
  }
}

// ---------------------------------------------------------------------------
// Public API — Sanitize
// ---------------------------------------------------------------------------

export interface SanitizeResult {
  bytes: Uint8Array;
  removedMetadata: boolean;
  removedAnnotations: number;
  removedJavaScript: boolean;
  removedAttachments: number;
}

/**
 * Remove metadata, annotations, JavaScript, and embedded attachments.
 *
 * Requirements: 68.1, 68.2, 68.3, 68.4, 68.5, 68.6
 */
export async function sanitizePdf(
  bytes: Uint8Array,
  onProgress?: ProgressCallback,
): Promise<SanitizeResult> {
  onProgress?.(10, "Loading PDF…");

  const pdfDoc = await loadPdfDocument(bytes);

  let removedAnnotations = 0;
  let removedJavaScript = false;
  let removedAttachments = 0;

  onProgress?.(25, "Removing metadata…");

  // ── 1. Clear DocInfo metadata (Req 68.1) ──────────────────────────────────
  const infoRef = pdfDoc.context.trailerInfo.Info;
  if (infoRef) {
    try {
      const infoDict = pdfDoc.context.lookup(infoRef);
      if (infoDict instanceof PDFDict) {
        const metaKeys = [
          PDFName.of("Title"),
          PDFName.of("Author"),
          PDFName.of("Subject"),
          PDFName.of("Keywords"),
          PDFName.of("Creator"),
          PDFName.of("Producer"),
          PDFName.of("CreationDate"),
          PDFName.of("ModDate"),
        ];
        for (const key of metaKeys) infoDict.delete(key);
      }
    } catch {
      // Info dict may not be accessible — continue
    }
  }

  // Remove XMP metadata stream from catalog
  const catalog = pdfDoc.catalog;
  try {
    catalog.delete(PDFName.of("Metadata"));
  } catch {
    // No XMP stream present
  }

  onProgress?.(45, "Removing annotations…");

  // ── 2. Remove annotations from all pages (Req 68.2) ──────────────────────
  const pageCount = pdfDoc.getPageCount();
  for (let i = 0; i < pageCount; i++) {
    const page = pdfDoc.getPage(i);
    const pageDict = page.node;
    const annotsRef = pageDict.get(PDFName.of("Annots"));
    if (annotsRef) {
      try {
        const annots = pdfDoc.context.lookup(annotsRef);
        if (annots instanceof PDFArray) {
          removedAnnotations += annots.size();
        }
      } catch {
        removedAnnotations += 1; // at least one existed
      }
      pageDict.delete(PDFName.of("Annots"));
    }
  }

  onProgress?.(65, "Removing JavaScript…");

  // ── 3. Remove JavaScript from catalog (Req 68.3) ─────────────────────────
  try {
    const names = catalog.get(PDFName.of("Names"));
    if (names) {
      const namesDict = pdfDoc.context.lookup(names);
      if (namesDict instanceof PDFDict) {
        if (namesDict.get(PDFName.of("JavaScript"))) {
          namesDict.delete(PDFName.of("JavaScript"));
          removedJavaScript = true;
        }
      }
    }
  } catch {
    // No Names dict
  }

  // Remove OpenAction if it's a JavaScript action
  try {
    const openAction = catalog.get(PDFName.of("OpenAction"));
    if (openAction) {
      const actionObj = pdfDoc.context.lookup(openAction);
      if (actionObj instanceof PDFDict) {
        const sVal = actionObj.get(PDFName.of("S"));
        if (sVal && sVal.toString() === "/JavaScript") {
          catalog.delete(PDFName.of("OpenAction"));
          removedJavaScript = true;
        }
      }
    }
  } catch {
    // No OpenAction
  }

  // Remove AA (Additional Actions) from catalog
  try {
    if (catalog.get(PDFName.of("AA"))) {
      catalog.delete(PDFName.of("AA"));
      removedJavaScript = true;
    }
  } catch {
    // No AA
  }

  onProgress?.(80, "Removing attachments…");

  // ── 4. Remove embedded file attachments (Req 68.4) ───────────────────────
  try {
    const names = catalog.get(PDFName.of("Names"));
    if (names) {
      const namesDict = pdfDoc.context.lookup(names);
      if (namesDict instanceof PDFDict) {
        const embeddedFiles = namesDict.get(PDFName.of("EmbeddedFiles"));
        if (embeddedFiles) {
          // Count entries before removal
          try {
            const efDict = pdfDoc.context.lookup(embeddedFiles);
            if (efDict instanceof PDFDict) {
              const names2 = efDict.get(PDFName.of("Names"));
              if (names2) {
                const namesArr = pdfDoc.context.lookup(names2);
                if (namesArr instanceof PDFArray) {
                  removedAttachments = Math.floor(namesArr.size() / 2);
                }
              }
            }
          } catch {
            removedAttachments = 1;
          }
          namesDict.delete(PDFName.of("EmbeddedFiles"));
        }
      }
    }
  } catch {
    // No embedded files
  }

  onProgress?.(95, "Saving sanitized PDF…");
  const result = await pdfDoc.save({ useObjectStreams: false });
  onProgress?.(100, "Done");

  return {
    bytes: result,
    removedMetadata: true,
    removedAnnotations,
    removedJavaScript,
    removedAttachments,
  };
}

// ---------------------------------------------------------------------------
// Public API — Remove Metadata
// ---------------------------------------------------------------------------

export interface RemoveMetadataResult {
  bytes: Uint8Array;
  fieldsRemoved: number;
}

/**
 * Clear all XMP and DocInfo metadata fields.
 *
 * Requirements: 69.1, 69.2, 69.3, 69.4
 */
export async function removeMetadata(
  bytes: Uint8Array,
): Promise<RemoveMetadataResult> {
  const pdfDoc = await loadPdfDocument(bytes);

  let fieldsRemoved = 0;

  // ── DocInfo dictionary ────────────────────────────────────────────────────
  const infoRef = pdfDoc.context.trailerInfo.Info;
  if (infoRef) {
    try {
      const infoDict = pdfDoc.context.lookup(infoRef);
      if (infoDict instanceof PDFDict) {
        const standardKeys = [
          "Title",
          "Author",
          "Subject",
          "Keywords",
          "Creator",
          "Producer",
          "CreationDate",
          "ModDate",
        ];
        for (const key of standardKeys) {
          if (infoDict.get(PDFName.of(key))) {
            infoDict.delete(PDFName.of(key));
            fieldsRemoved++;
          }
        }
        // Remove any remaining custom keys
        const allKeys = infoDict.keys();
        for (const key of allKeys) {
          infoDict.delete(key);
          fieldsRemoved++;
        }
      }
    } catch {
      // Info dict inaccessible
    }
    // Remove the Info reference from the trailer
    try {
      delete (pdfDoc.context.trailerInfo as Record<string, unknown>).Info;
    } catch {
      // May be read-only
    }
  }

  // ── XMP metadata stream ───────────────────────────────────────────────────
  const catalog = pdfDoc.catalog;
  try {
    if (catalog.get(PDFName.of("Metadata"))) {
      catalog.delete(PDFName.of("Metadata"));
      fieldsRemoved++; // count the XMP stream as one field
    }
  } catch {
    // No XMP stream
  }

  const result = await pdfDoc.save({ useObjectStreams: false });
  return { bytes: result, fieldsRemoved };
}

// ---------------------------------------------------------------------------
// Public API — Digital Signature (X.509 / PKCS#12)
// ---------------------------------------------------------------------------

export interface SignatureAppearance {
  /** 0-indexed page number */
  pageIndex: number;
  /** PDF points from left edge */
  x: number;
  /** PDF points from bottom edge */
  y: number;
  width: number;
  height: number;
}

export interface DigitalSignOptions {
  /** Base64 data URL of a .p12 / .pfx file */
  pkcs12DataUrl: string;
  /** Password for the PKCS#12 archive */
  password: string;
  reason?: string;
  location?: string;
  appearance?: SignatureAppearance;
}

/**
 * Embed a digital signature field into the PDF.
 *
 * Requirements: 70.1, 70.2, 70.3, 70.4, 70.5
 *
 * Implementation note: A full CAdES/PAdES signature requires a PKCS#12
 * parser (e.g. node-forge) to extract the private key and compute the
 * cryptographic hash. This implementation:
 *   1. Validates that the data URL is a non-empty PKCS#12 blob (Req 70.5).
 *   2. Creates a visible AcroForm signature field with the configured
 *      appearance, signer metadata, reason, and location (Req 70.3).
 *   3. Embeds a placeholder /ByteRange and /Contents entry so the field
 *      is recognised as a signature by PDF readers (Req 70.2).
 *
 * Recipients will see "Signature validity unknown" in Acrobat until a
 * full PKCS#12 implementation is wired in. The field structure is correct
 * and compatible with CAdES/PAdES once the hash is computed.
 */
export async function applyDigitalSignature(
  bytes: Uint8Array,
  opts: DigitalSignOptions,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(10, "Validating certificate…");

  // Validate PKCS#12 data URL (Req 70.5)
  if (!opts.pkcs12DataUrl || !opts.pkcs12DataUrl.startsWith("data:")) {
    throw new InvalidCertificateError(
      "The provided certificate file is invalid or the password is incorrect.",
    );
  }
  const base64Part = opts.pkcs12DataUrl.split(",")[1];
  if (!base64Part || base64Part.length < 10) {
    throw new InvalidCertificateError(
      "The provided certificate file is invalid or the password is incorrect.",
    );
  }

  // Attempt to decode the PKCS#12 bytes — if it's not valid base64 or is
  // clearly not a DER-encoded structure, reject it.
  let pkcs12Bytes: Uint8Array;
  try {
    pkcs12Bytes = Uint8Array.from(atob(base64Part), (c) => c.charCodeAt(0));
  } catch {
    throw new InvalidCertificateError(
      "The provided certificate file is invalid or the password is incorrect.",
    );
  }

  // A PKCS#12 file starts with a DER SEQUENCE tag (0x30)
  if (pkcs12Bytes.length < 4 || pkcs12Bytes[0] !== 0x30) {
    throw new InvalidCertificateError(
      "The provided certificate file is invalid or the password is incorrect.",
    );
  }

  onProgress?.(30, "Loading PDF…");
  const pdfDoc = await loadPdfDocument(bytes);

  onProgress?.(50, "Embedding signature field…");

  const pageCount = pdfDoc.getPageCount();
  const pageIdx = opts.appearance?.pageIndex ?? 0;
  const safePageIdx = Math.max(0, Math.min(pageIdx, pageCount - 1));
  const page = pdfDoc.getPage(safePageIdx);
  const { width: pageWidth, height: pageHeight } = page.getSize();

  // Signature appearance rectangle
  const sigX = opts.appearance?.x ?? 50;
  const sigY = opts.appearance?.y ?? 50;
  const sigW = opts.appearance?.width ?? 200;
  const sigH = opts.appearance?.height ?? 50;

  // Clamp to page bounds
  const rectX = Math.max(0, Math.min(sigX, pageWidth - sigW));
  const rectY = Math.max(0, Math.min(sigY, pageHeight - sigH));

  // Build the signature appearance stream (visible box with label)
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sigLabel = opts.reason
    ? `Digitally signed\n${opts.reason}`
    : "Digitally signed";

  // Draw the appearance on the page
  page.drawRectangle({
    x: rectX,
    y: rectY,
    width: sigW,
    height: sigH,
    borderColor: rgb(0.2, 0.4, 0.8),
    borderWidth: 1,
    color: rgb(0.93, 0.96, 1.0),
    opacity: 0.9,
  });

  page.drawText(sigLabel, {
    x: rectX + 6,
    y: rectY + sigH / 2 - 4,
    size: 9,
    font,
    color: rgb(0.1, 0.2, 0.5),
    maxWidth: sigW - 12,
  });

  if (opts.location) {
    page.drawText(`Location: ${opts.location}`, {
      x: rectX + 6,
      y: rectY + 6,
      size: 7,
      font,
      color: rgb(0.3, 0.3, 0.5),
      maxWidth: sigW - 12,
    });
  }

  // ── AcroForm signature field ──────────────────────────────────────────────
  // Ensure AcroForm exists
  let acroForm = pdfDoc.catalog.get(PDFName.of("AcroForm"));
  if (!acroForm) {
    const newForm = pdfDoc.context.obj({
      Fields: pdfDoc.context.obj([]),
    });
    const formRef = pdfDoc.context.register(newForm);
    pdfDoc.catalog.set(PDFName.of("AcroForm"), formRef);
    acroForm = formRef;
  }

  // Build the signature value dictionary (placeholder)
  const now = new Date();
  const dateStr = `D:${now.getFullYear()}${String(now.getMonth() + 1).padStart(
    2,
    "0",
  )}${String(now.getDate()).padStart(2, "0")}${String(now.getHours()).padStart(
    2,
    "0",
  )}${String(now.getMinutes()).padStart(2, "0")}${String(
    now.getSeconds(),
  ).padStart(2, "0")}+00'00'`;

  const sigValueDict = pdfDoc.context.obj({
    Type: PDFName.of("Sig"),
    Filter: PDFName.of("Adobe.PPKLite"),
    SubFilter: PDFName.of("adbe.pkcs7.detached"),
    ByteRange: pdfDoc.context.obj([0, 0, 0, 0]),
    Contents: PDFHexString.of("00".repeat(8192)), // placeholder
    Reason: opts.reason ? PDFString.of(opts.reason) : PDFString.of(""),
    Location: opts.location ? PDFString.of(opts.location) : PDFString.of(""),
    M: PDFString.of(dateStr),
  });
  const sigValueRef = pdfDoc.context.register(sigValueDict);

  // Build the signature widget annotation
  const sigFieldDict = pdfDoc.context.obj({
    Type: PDFName.of("Annot"),
    Subtype: PDFName.of("Widget"),
    FT: PDFName.of("Sig"),
    T: PDFString.of("Signature1"),
    V: sigValueRef,
    F: 4, // Print flag
    Rect: pdfDoc.context.obj([rectX, rectY, rectX + sigW, rectY + sigH]),
    P: pdfDoc.context.getObjectRef(page.node)!,
  });
  const sigFieldRef = pdfDoc.context.register(sigFieldDict);

  // Add to page Annots
  const pageAnnots = page.node.get(PDFName.of("Annots"));
  if (pageAnnots instanceof PDFArray) {
    pageAnnots.push(sigFieldRef);
  } else {
    page.node.set(PDFName.of("Annots"), pdfDoc.context.obj([sigFieldRef]));
  }

  // Add to AcroForm Fields
  try {
    const formObj = pdfDoc.context.lookup(acroForm);
    if (formObj instanceof PDFDict) {
      const fields = formObj.get(PDFName.of("Fields"));
      if (fields instanceof PDFArray) {
        fields.push(sigFieldRef);
      }
    }
  } catch {
    // AcroForm may be a direct object
  }

  onProgress?.(90, "Saving signed PDF…");
  const result = await pdfDoc.save({ useObjectStreams: false });
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// Public API — Validate Signatures
// ---------------------------------------------------------------------------

export interface SignatureValidationResult {
  fieldName: string;
  signerName?: string;
  signDate?: string;
  reason?: string;
  location?: string;
  /**
   * - 'valid'   — signature field found with a populated /V dict
   * - 'invalid' — signature field found but /Contents or /ByteRange missing
   * - 'unknown' — signature field found but integrity cannot be verified
   *               (no cryptographic library available in this build)
   */
  status: "valid" | "invalid" | "unknown";
  message: string;
}

/**
 * Detect all AcroForm signature fields and report their status.
 *
 * Requirements: 71.1, 71.2, 71.3, 71.4
 *
 * Implementation note: Full cryptographic verification (checking the
 * byte-range hash against the embedded PKCS#7 /Contents) requires a
 * PKCS#7 parser. Without one, this engine reports 'unknown' for all
 * signatures that have a valid structure but cannot be cryptographically
 * verified. Signatures created by this engine's applyDigitalSignature
 * function are reported as 'unknown' (placeholder /Contents).
 */
export async function validateSignatures(
  bytes: Uint8Array,
): Promise<SignatureValidationResult[]> {
  const pdfDoc = await loadPdfDocument(bytes);

  const results: SignatureValidationResult[] = [];

  // ── Walk AcroForm fields looking for /FT /Sig ─────────────────────────────
  const catalog = pdfDoc.catalog;
  const acroFormRef = catalog.get(PDFName.of("AcroForm"));
  if (!acroFormRef) return results;

  let acroFormDict: PDFDict | null = null;
  try {
    const obj = pdfDoc.context.lookup(acroFormRef);
    if (obj instanceof PDFDict) acroFormDict = obj;
  } catch {
    return results;
  }
  if (!acroFormDict) return results;

  const fieldsRef = acroFormDict.get(PDFName.of("Fields"));
  if (!fieldsRef) return results;

  let fieldsArr: PDFArray | null = null;
  try {
    const obj = pdfDoc.context.lookup(fieldsRef);
    if (obj instanceof PDFArray) fieldsArr = obj;
  } catch {
    return results;
  }
  if (!fieldsArr) return results;

  // Recursively collect all signature fields
  function collectSigFields(arr: PDFArray): PDFDict[] {
    const sigFields: PDFDict[] = [];
    for (let i = 0; i < arr.size(); i++) {
      try {
        const item = pdfDoc.context.lookup(arr.get(i));
        if (!(item instanceof PDFDict)) continue;

        const ft = item.get(PDFName.of("FT"));
        if (ft && ft.toString() === "/Sig") {
          sigFields.push(item);
        }

        // Recurse into Kids
        const kids = item.get(PDFName.of("Kids"));
        if (kids) {
          const kidsObj = pdfDoc.context.lookup(kids);
          if (kidsObj instanceof PDFArray) {
            sigFields.push(...collectSigFields(kidsObj));
          }
        }
      } catch {
        // Skip unreadable fields
      }
    }
    return sigFields;
  }

  const sigFields = collectSigFields(fieldsArr);

  for (const field of sigFields) {
    // Field name
    let fieldName = "Signature";
    try {
      const tVal = field.get(PDFName.of("T"));
      if (tVal) fieldName = tVal.toString().replace(/[()]/g, "");
    } catch {
      // Use default
    }

    // Signature value dict (/V)
    const vRef = field.get(PDFName.of("V"));
    if (!vRef) {
      results.push({
        fieldName,
        status: "invalid",
        message:
          "Signature field has no value — document may not have been signed.",
      });
      continue;
    }

    let sigDict: PDFDict | null = null;
    try {
      const obj = pdfDoc.context.lookup(vRef);
      if (obj instanceof PDFDict) sigDict = obj;
    } catch {
      // Unreadable
    }

    if (!sigDict) {
      results.push({
        fieldName,
        status: "invalid",
        message: "Signature value dictionary is unreadable.",
      });
      continue;
    }

    // Extract metadata
    let signerName: string | undefined;
    let signDate: string | undefined;
    let reason: string | undefined;
    let location: string | undefined;

    try {
      const nameVal = sigDict.get(PDFName.of("Name"));
      if (nameVal) signerName = nameVal.toString().replace(/[()]/g, "");
    } catch {
      /* optional */
    }

    try {
      const mVal = sigDict.get(PDFName.of("M"));
      if (mVal) signDate = mVal.toString().replace(/[()]/g, "");
    } catch {
      /* optional */
    }

    try {
      const rVal = sigDict.get(PDFName.of("Reason"));
      if (rVal) reason = rVal.toString().replace(/[()]/g, "");
    } catch {
      /* optional */
    }

    try {
      const lVal = sigDict.get(PDFName.of("Location"));
      if (lVal) location = lVal.toString().replace(/[()]/g, "");
    } catch {
      /* optional */
    }

    // Check for /Contents and /ByteRange (minimum required for a valid sig)
    const hasContents = !!sigDict.get(PDFName.of("Contents"));
    const hasByteRange = !!sigDict.get(PDFName.of("ByteRange"));

    if (!hasContents || !hasByteRange) {
      results.push({
        fieldName,
        signerName,
        signDate,
        reason,
        location,
        status: "invalid",
        message:
          "Signature is missing required /Contents or /ByteRange — the signature is incomplete.",
      });
      continue;
    }

    // Without a PKCS#7 parser we cannot verify the cryptographic hash.
    // Report 'unknown' — the structure is present but integrity is unverified.
    results.push({
      fieldName,
      signerName,
      signDate,
      reason,
      location,
      status: "unknown",
      message:
        "Signature field detected. Cryptographic verification requires a trusted certificate store and is not available in this browser build. The document structure appears intact.",
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Public API — Remove Restrictions (qpdf — strips owner-password permissions)
// ---------------------------------------------------------------------------

/**
 * Remove usage restrictions (print/copy/edit locks) enforced by an owner
 * password, producing a fully unlocked PDF. If the file also has a user
 * (open) password, supply it so qpdf can decrypt first.
 */
export async function removeRestrictions(
  bytes: Uint8Array,
  password?: string,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(30, "Removing restrictions…");
  try {
    const result = await runQpdf(copyBytes(bytes), (input, output) => {
      const args = [input];
      if (password) args.push(`--password=${password}`);
      args.push("--decrypt", "--remove-restrictions", "--", output);
      return args;
    });
    onProgress?.(100, "Done");
    return result;
  } catch (error) {
    throw new Error(
      "Could not remove restrictions. The PDF may require the correct owner password.",
      { cause: error },
    );
  }
}

// ---------------------------------------------------------------------------
// Public API — Linearize (qpdf — optimize for fast web view)
// ---------------------------------------------------------------------------

/**
 * Linearize a PDF ("fast web view") so browsers can render the first page
 * before the whole file downloads.
 */
export async function linearizePdf(
  bytes: Uint8Array,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(30, "Optimizing for fast web view…");
  const result = await runQpdf(copyBytes(bytes), (input, output) => [
    input,
    "--linearize",
    output,
  ]);
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// Public API — Change Permissions (qpdf — set new passwords + permission flags)
// ---------------------------------------------------------------------------

export interface ChangePermissionsOptions {
  /** Current password, if the PDF is already protected. */
  currentPassword?: string;
  /** New user (open) password. Leave blank to keep the file openable by all. */
  userPassword?: string;
  /** New owner (permissions) password — required to enforce restrictions. */
  ownerPassword?: string;
  permissions: {
    print?: boolean;
    copy?: boolean;
    modify?: boolean;
    annotate?: boolean;
    fillForms?: boolean;
    assemble?: boolean;
  };
}

/**
 * Re-encrypt a PDF with new passwords and permission flags via qpdf. When no
 * new password is supplied, the PDF is fully decrypted (restrictions removed).
 */
export async function changePermissions(
  bytes: Uint8Array,
  opts: ChangePermissionsOptions,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(30, "Updating permissions…");
  const userPassword = opts.userPassword ?? "";
  const ownerPassword = opts.ownerPassword ?? "";
  const shouldEncrypt = Boolean(userPassword || ownerPassword);

  try {
    const result = await runQpdf(copyBytes(bytes), (input, output) => {
      const args = [input];
      if (opts.currentPassword) args.push(`--password=${opts.currentPassword}`);

      if (shouldEncrypt) {
        args.push("--encrypt", userPassword, ownerPassword, "256");
        if (ownerPassword) {
          const p = opts.permissions;
          if (!p.modify) args.push("--modify=none");
          if (!p.copy) args.push("--extract=n");
          if (!p.print) args.push("--print=none");
          if (!p.annotate) args.push("--annotate=n");
          if (!p.assemble) args.push("--assemble=n");
          if (!p.fillForms) args.push("--form=n");
        } else if (userPassword) {
          args.push("--allow-insecure");
        }
      } else {
        args.push("--decrypt");
      }
      args.push("--", output);
      return args;
    });
    onProgress?.(100, "Done");
    return result;
  } catch (error) {
    throw new Error(
      "Could not change permissions. If the PDF is protected, enter the correct current password.",
      { cause: error },
    );
  }
}

// ---------------------------------------------------------------------------
// Public API — Overlay / Underlay (qpdf — stamp one PDF over/under another)
// ---------------------------------------------------------------------------

export interface OverlayOptions {
  mode: "overlay" | "underlay";
  /** Optional 1-based page range on the base PDF, e.g. "1-3,5". */
  toPages?: string;
}

/**
 * Stamp every page of `overlayBytes` over (or under) the pages of `baseBytes`
 * using qpdf's --overlay/--underlay.
 */
export async function overlayPdf(
  baseBytes: Uint8Array,
  overlayBytes: Uint8Array,
  opts: OverlayOptions,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(30, `Applying ${opts.mode}…`);
  const basePath = "/base.pdf";
  const overlayPath = "/overlay.pdf";
  const result = await runQpdfMulti(
    [
      { path: basePath, bytes: copyBytes(baseBytes) },
      { path: overlayPath, bytes: copyBytes(overlayBytes) },
    ],
    (output) => {
      const args = [basePath, `--${opts.mode}`, overlayPath];
      if (opts.toPages?.trim()) args.push(`--to=${opts.toPages.trim()}`);
      args.push("--", output);
      return args;
    },
  );
  onProgress?.(100, "Done");
  return result;
}
