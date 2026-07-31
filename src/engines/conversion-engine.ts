import * as pdfjsLib from "pdfjs-dist";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { loadPdfDocument } from "@/engines/pdf-loader";
import * as XLSX from "xlsx";
import {
  convertOfficeToPdf,
  loadGhostscript,
  loadPyMuPDF,
  pdfBlob,
} from "@/engines/document-wasm-engine";
import { parseRange } from "@/lib/range-parser";
import type { ProgressCallback, TableSheet } from "@/types/engine.types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function loadPdfJs(bytes: Uint8Array) {
  // pdfjs transfers the ArrayBuffer — copy to avoid detach
  const copy = new Uint8Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  return pdfjsLib.getDocument({ data: copy }).promise;
}

// ---------------------------------------------------------------------------
// pdfToDocx
// ---------------------------------------------------------------------------

export async function pdfToDocx(
  pdfBytes: Uint8Array,
  onProgress: ProgressCallback,
): Promise<Uint8Array> {
  onProgress(0, "Loading document engine…");
  const engine = await loadPyMuPDF();
  onProgress(40, "Reconstructing Word document…");
  const result = await engine.pdfToDocx(pdfBlob(pdfBytes));
  onProgress(100, "Done");
  return new Uint8Array(await result.arrayBuffer());
}

// ---------------------------------------------------------------------------
// Shared HTML → PDF renderer (used by markdownToPdf)
// ---------------------------------------------------------------------------

// Simple HTML-to-pdf-lib renderer — maps common tags to pdf-lib drawing calls
async function renderHtmlToPdf(html: string): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const italicFont = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const PAGE_WIDTH = 595;
  const PAGE_HEIGHT = 842;
  const MARGIN = 50;
  const LINE_HEIGHT = 16;
  const MAX_WIDTH = PAGE_WIDTH - MARGIN * 2;

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  function newPage() {
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  }

  function ensureSpace(needed: number) {
    if (y - needed < MARGIN) newPage();
  }

  function drawLine(
    text: string,
    fontSize: number,
    font: typeof regularFont,
    color = rgb(0, 0, 0),
  ) {
    ensureSpace(fontSize + 4);
    // Word-wrap
    const words = text.split(" ");
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      const w = font.widthOfTextAtSize(test, fontSize);
      if (w > MAX_WIDTH && line) {
        page.drawText(line, { x: MARGIN, y, size: fontSize, font, color });
        y -= LINE_HEIGHT;
        ensureSpace(fontSize + 4);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) {
      page.drawText(line, { x: MARGIN, y, size: fontSize, font, color });
      y -= LINE_HEIGHT;
    }
  }

  // Strip tags and render with basic heuristics
  const parser = new DOMParser();
  const dom = parser.parseFromString(html, "text/html");
  const body = dom.body;

  function processNode(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) drawLine(text, 11, regularFont);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    switch (tag) {
      case "h1":
        drawLine(el.textContent ?? "", 22, boldFont);
        y -= 4;
        break;
      case "h2":
        drawLine(el.textContent ?? "", 18, boldFont);
        y -= 4;
        break;
      case "h3":
        drawLine(el.textContent ?? "", 16, boldFont);
        y -= 2;
        break;
      case "h4":
        drawLine(el.textContent ?? "", 14, boldFont);
        break;
      case "h5":
        drawLine(el.textContent ?? "", 13, boldFont);
        break;
      case "h6":
        drawLine(el.textContent ?? "", 12, boldFont);
        break;
      case "p":
        for (const child of Array.from(el.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE) {
            const t = child.textContent?.trim();
            if (t) drawLine(t, 11, regularFont);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            const childEl = child as Element;
            const childTag = childEl.tagName.toLowerCase();
            const t = childEl.textContent?.trim() ?? "";
            if (!t) continue;
            if (childTag === "strong" || childTag === "b")
              drawLine(t, 11, boldFont);
            else if (childTag === "em" || childTag === "i")
              drawLine(t, 11, italicFont);
            else drawLine(t, 11, regularFont);
          }
        }
        y -= 4;
        break;
      case "br":
        y -= LINE_HEIGHT;
        break;
      default:
        for (const child of Array.from(el.childNodes)) processNode(child);
    }
  }

  for (const child of Array.from(body.childNodes)) processNode(child);

  return pdfDoc.save();
}

// ---------------------------------------------------------------------------
// docxToPdf — Word/ODT/RTF → PDF via LibreOffice WASM (same engine as BentoPDF)
// ---------------------------------------------------------------------------

export async function docxToPdf(
  file: File,
  onProgress: ProgressCallback,
): Promise<Uint8Array> {
  return convertOfficeToPdf(file, onProgress);
}

// ---------------------------------------------------------------------------
// pdfToXlsx
// ---------------------------------------------------------------------------

export async function pdfToXlsx(
  pdfBytes: Uint8Array,
  onProgress: ProgressCallback,
): Promise<{ sheets: TableSheet[]; bytes: Uint8Array }> {
  onProgress(0, "Loading table extraction engine…");
  const engine = await loadPyMuPDF();
  const document = await engine.open(pdfBlob(pdfBytes));
  const tables: Array<{ page: number; rows: (string | null)[][] }> = [];

  try {
    for (let pageIndex = 0; pageIndex < document.pageCount; pageIndex++) {
      onProgress(
        Math.round(((pageIndex + 1) / document.pageCount) * 80),
        `Scanning page ${pageIndex + 1} of ${document.pageCount}…`,
      );
      for (const table of document.getPage(pageIndex).findTables()) {
        tables.push({ page: pageIndex + 1, rows: table.rows });
      }
    }
  } finally {
    document.close();
  }

  const workbook = XLSX.utils.book_new();
  const sheets: TableSheet[] = tables.map((table, index) => {
    const label =
      tables.length === 1
        ? "Table"
        : `Table ${index + 1} (Page ${table.page})`.slice(0, 31);
    const data = table.rows.map((row) => row.map((cell) => cell ?? ""));
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(data),
      label,
    );
    return { label, data };
  });

  onProgress(90, "Writing Excel workbook…");
  const bytes = XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
  }) as Uint8Array;
  onProgress(100, "Done");
  return { sheets, bytes };
}

// ---------------------------------------------------------------------------
// xlsxToPdf
// ---------------------------------------------------------------------------

export async function xlsxToPdf(
  file: File,
  onProgress: ProgressCallback,
): Promise<Uint8Array> {
  return convertOfficeToPdf(file, onProgress);
}

// ---------------------------------------------------------------------------
// Internal helpers (shared across new functions)
// ---------------------------------------------------------------------------

/**
 * Render a pdfjs page to a canvas at the given scale.
 * Optionally converts to greyscale using luminance weighting.
 */
async function renderPageToCanvas(
  pdfJsPage: pdfjsLib.PDFPageProxy,
  scale: number,
  greyscale = false,
): Promise<HTMLCanvasElement> {
  const viewport = pdfJsPage.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d")!;

  await pdfJsPage.render({
    canvasContext: ctx as unknown as CanvasRenderingContext2D,
    viewport,
  }).promise;

  if (greyscale) {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.round(
        0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2],
      );
      d[i] = lum;
      d[i + 1] = lum;
      d[i + 2] = lum;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  return canvas;
}

/** Convert a canvas to a PNG Uint8Array */
async function canvasToPngBytes(
  canvas: HTMLCanvasElement,
): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Canvas toBlob returned null"));
        return;
      }
      blob
        .arrayBuffer()
        .then((ab) => resolve(new Uint8Array(ab)))
        .catch(reject);
    }, "image/png");
  });
}

/** Convert a canvas to a JPEG Uint8Array at the given quality (0–1) */
async function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality = 0.92,
): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Canvas toBlob returned null"));
          return;
        }
        blob
          .arrayBuffer()
          .then((ab) => resolve(new Uint8Array(ab)))
          .catch(reject);
      },
      "image/jpeg",
      quality,
    );
  });
}

/** Resolve page indices from an optional range string (1-based → 0-based) */
function resolvePageIndices(
  rangeStr: string | undefined,
  totalPages: number,
): number[] {
  if (!rangeStr || rangeStr.trim() === "") {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  // parseRange returns 1-based; convert to 0-based
  return parseRange(rangeStr, totalPages).map((p) => p - 1);
}

/** Resolve standard font name for pdf-lib */
function resolveStandardFont(family: string): StandardFonts {
  const lower = family.toLowerCase();
  if (lower.includes("courier")) return StandardFonts.Courier;
  if (lower.includes("times")) return StandardFonts.TimesRoman;
  return StandardFonts.Helvetica;
}

// ---------------------------------------------------------------------------
// 21.1 — PDF to PNG
// ---------------------------------------------------------------------------

export interface PdfToPngResult {
  filename: string;
  data: Uint8Array;
}

/**
 * Rasterize each page (or a page range) of a PDF to PNG at the given DPI.
 * Returns an array of { filename, data } entries ready for ZIP packaging.
 *
 * Requirements: 44.1, 44.2, 44.3
 */
export async function pdfToPng(
  bytes: Uint8Array,
  dpi: 72 | 96 | 150 | 300,
  pageRange?: string,
  totalPages?: number,
  onProgress?: ProgressCallback,
): Promise<PdfToPngResult[]> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const numPages = totalPages ?? pdfJsDoc.numPages;
  const indices = resolvePageIndices(pageRange, numPages);
  const scale = dpi / 72;
  const results: PdfToPngResult[] = [];

  for (let i = 0; i < indices.length; i++) {
    const pageIdx = indices[i];
    onProgress?.(
      Math.round((i / indices.length) * 95),
      `Rendering page ${pageIdx + 1}…`,
    );
    const page = await pdfJsDoc.getPage(pageIdx + 1);
    const canvas = await renderPageToCanvas(page, scale);
    const pngBytes = await canvasToPngBytes(canvas);
    results.push({
      filename: `page-${String(pageIdx + 1).padStart(4, "0")}.png`,
      data: pngBytes,
    });
  }

  onProgress?.(100, "Done");
  return results;
}

// ---------------------------------------------------------------------------
// 21.1 — PDF to Text
// ---------------------------------------------------------------------------

/**
 * Extract text from a PDF with reading order and page breaks.
 * Returns a plain string with "\n\n--- Page N ---\n\n" separators.
 *
 * Requirements: 46.1, 46.2, 46.3
 */
export async function pdfToText(
  bytes: Uint8Array,
  pageRange?: string,
  totalPages?: number,
  onProgress?: ProgressCallback,
): Promise<string> {
  onProgress?.(0, "Loading text extraction engine…");
  const engine = await loadPyMuPDF();
  const input = pdfBlob(bytes);

  if (!pageRange?.trim()) {
    const text = await engine.pdfToText(input);
    onProgress?.(100, "Done");
    return text;
  }

  const document = await engine.open(input);
  const indices = resolvePageIndices(
    pageRange,
    totalPages ?? document.pageCount,
  );
  try {
    const pages = indices.map((pageIndex, index) => {
      onProgress?.(
        Math.round(((index + 1) / indices.length) * 95),
        `Extracting page ${pageIndex + 1}…`,
      );
      return document.getPage(pageIndex).getText();
    });
    onProgress?.(100, "Done");
    return pages.join("\n\n");
  } finally {
    document.close();
  }
}

// ---------------------------------------------------------------------------
// 21.1 — PDF to Greyscale
// ---------------------------------------------------------------------------

/**
 * Rasterize each page, apply luminance-weighted greyscale, and re-embed
 * at the original page dimensions.
 *
 * Requirements: 50.1, 50.2, 50.3
 */
export async function pdfToGreyscale(
  bytes: Uint8Array,
  pageRange?: string,
  totalPages?: number,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const srcDoc = await loadPdfDocument(bytes);
  const numPages = totalPages ?? pdfJsDoc.numPages;
  const indices = resolvePageIndices(pageRange, numPages);

  const newDoc = await PDFDocument.create();

  // Copy pages that are NOT in the greyscale range as-is
  const greySet = new Set(indices);

  for (let i = 0; i < numPages; i++) {
    onProgress?.(Math.round((i / numPages) * 90), `Processing page ${i + 1}…`);

    if (!greySet.has(i)) {
      // Copy original page unchanged
      const [copiedPage] = await newDoc.copyPages(srcDoc, [i]);
      newDoc.addPage(copiedPage);
      continue;
    }

    // Render at 2x (matches BentoPDF's greyscale scale) and re-embed as JPEG
    const scale = 2;
    const pdfJsPage = await pdfJsDoc.getPage(i + 1);
    const canvas = await renderPageToCanvas(pdfJsPage, scale, true);
    const jpegBytes = await canvasToJpegBytes(canvas, 0.9);

    const srcPage = srcDoc.getPage(i);
    const { width, height } = srcPage.getSize();

    const jpegImage = await newDoc.embedJpg(jpegBytes);
    const newPage = newDoc.addPage([width, height]);
    newPage.drawImage(jpegImage, { x: 0, y: 0, width, height });
  }

  onProgress?.(95, "Saving…");
  const result = await newDoc.save();
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// 21.1 — Extract Images
// ---------------------------------------------------------------------------

export interface ExtractedImage {
  filename: string;
  data: Uint8Array;
}

/**
 * Identify and extract all embedded image XObjects from a PDF.
 * Returns an array of { filename, data } entries.
 *
 * Requirements: 48.1, 48.2, 48.3
 */
export async function extractImages(
  bytes: Uint8Array,
  onProgress?: ProgressCallback,
): Promise<ExtractedImage[]> {
  onProgress?.(0, "Loading image extraction engine…");
  const engine = await loadPyMuPDF();
  const images = await engine.extractImages(pdfBlob(bytes));
  const results = images.map((image, index) => ({
    filename: `image-${String(index + 1).padStart(4, "0")}.${image.ext}`,
    data: new Uint8Array(image.data),
  }));
  onProgress?.(100, "Done");
  return results;
}

// ---------------------------------------------------------------------------
// 21.2 — PDF to PDF/A
// ---------------------------------------------------------------------------

/**
 * Convert a PDF to PDF/A-1b or PDF/A-2b by:
 *   - Embedding all fonts (subset)
 *   - Removing JavaScript actions
 *   - Removing external references
 *   - Removing encryption
 *   - Adding required PDF/A metadata (XMP)
 *
 * Requirements: 62.1, 62.2, 62.3
 */
export async function pdfToPdfa(
  bytes: Uint8Array,
  variant: "1b" | "2b",
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(0, "Loading Ghostscript…");
  const engine = await loadGhostscript();
  const input = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  onProgress?.(35, `Converting to PDF/A-${variant}…`);
  const result = await engine.convertToPDFA(input, `PDF/A-${variant}`);
  onProgress?.(100, "Done");
  return new Uint8Array(result);
}

// ---------------------------------------------------------------------------
// 21.2 — Rasterize PDF
// ---------------------------------------------------------------------------

/**
 * Rasterize each page at the given DPI and re-embed as JPEG pages.
 * Output has no selectable text.
 *
 * Requirements: 65.1, 65.2
 */
export async function rasterizePdf(
  bytes: Uint8Array,
  dpi: 72 | 96 | 150 | 300,
  pageRange?: string,
  totalPages?: number,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(0, "Loading rasterization engine…");
  const engine = await loadPyMuPDF();
  let pageCount = totalPages;
  if (pageRange && pageCount === undefined) {
    const document = await engine.open(pdfBlob(bytes));
    try {
      pageCount = document.pageCount;
    } finally {
      document.close();
    }
  }
  const pages = pageRange
    ? resolvePageIndices(pageRange, pageCount ?? 0)
    : undefined;
  onProgress?.(40, "Rasterizing PDF…");
  const result = await engine.rasterizePdf(pdfBlob(bytes), {
    dpi,
    format: "jpeg",
    pages,
    quality: 92,
  });
  onProgress?.(100, "Done");
  return new Uint8Array(await result.arrayBuffer());
}

// ---------------------------------------------------------------------------
// 21.3 — Text to PDF
// ---------------------------------------------------------------------------

export interface TextToPdfConfig {
  fontFamily?: string;
  fontSize?: number;
  lineSpacing?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  pageSize?: "A4" | "Letter" | "Legal";
  orientation?: "portrait" | "landscape";
}

const PAGE_SIZES: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
};

/**
 * Convert a plain text string to a PDF with configurable typography.
 * Auto-wraps long lines and paginates content.
 *
 * Requirements: 40.1, 40.2, 40.3
 */
export async function textToPdf(
  text: string,
  config: TextToPdfConfig = {},
): Promise<Uint8Array> {
  const {
    fontFamily = "Helvetica",
    fontSize = 11,
    lineSpacing = 1.4,
    marginTop = 50,
    marginRight = 50,
    marginBottom = 50,
    marginLeft = 50,
    pageSize = "A4",
    orientation = "portrait",
  } = config;

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(resolveStandardFont(fontFamily));

  let [pageWidth, pageHeight] = PAGE_SIZES[pageSize] ?? PAGE_SIZES.A4;
  if (orientation === "landscape") {
    [pageWidth, pageHeight] = [pageHeight, pageWidth];
  }

  const maxWidth = pageWidth - marginLeft - marginRight;
  const lineHeight = fontSize * lineSpacing;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  function ensureSpace() {
    if (y - lineHeight < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  }

  function drawTextLine(line: string) {
    ensureSpace();
    page.drawText(line, {
      x: marginLeft,
      y,
      size: fontSize,
      font,
      color: rgb(0, 0, 0),
    });
    y -= lineHeight;
  }

  function wrapAndDraw(rawLine: string) {
    if (rawLine === "") {
      y -= lineHeight * 0.5;
      return;
    }
    const words = rawLine.split(" ");
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(test, fontSize) > maxWidth && current) {
        drawTextLine(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) drawTextLine(current);
  }

  const lines = text.split("\n");
  for (const line of lines) {
    wrapAndDraw(line);
  }

  return pdfDoc.save();
}

// ---------------------------------------------------------------------------
// 21.3 — Markdown to PDF
// ---------------------------------------------------------------------------

export type MarkdownTheme = "light" | "dark" | "github";

/**
 * Simple inline Markdown parser — converts Markdown to HTML without
 * requiring an external library. Handles headings, bold, italic, code,
 * lists, blockquotes, horizontal rules, and paragraphs.
 */
function parseMarkdownToHtml(markdown: string, theme: MarkdownTheme): string {
  const themeStyles: Record<MarkdownTheme, string> = {
    light: "background:#fff;color:#000;font-family:sans-serif;",
    dark: "background:#1e1e1e;color:#d4d4d4;font-family:sans-serif;",
    github:
      "background:#fff;color:#24292e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;",
  };

  const lines = markdown.split("\n");
  const htmlLines: string[] = [];
  let inCodeBlock = false;
  let inList = false;

  for (const rawLine of lines) {
    // Fenced code blocks
    if (rawLine.startsWith("```")) {
      if (inList) {
        htmlLines.push("</ul>");
        inList = false;
      }
      if (inCodeBlock) {
        htmlLines.push("</code></pre>");
        inCodeBlock = false;
      } else {
        htmlLines.push("<pre><code>");
        inCodeBlock = true;
      }
      continue;
    }
    if (inCodeBlock) {
      htmlLines.push(escapeHtml(rawLine));
      continue;
    }

    // Headings
    const h6 = rawLine.match(/^######\s+(.*)/);
    const h5 = rawLine.match(/^#####\s+(.*)/);
    const h4 = rawLine.match(/^####\s+(.*)/);
    const h3 = rawLine.match(/^###\s+(.*)/);
    const h2 = rawLine.match(/^##\s+(.*)/);
    const h1 = rawLine.match(/^#\s+(.*)/);

    if (inList && !rawLine.match(/^[-*+]\s/)) {
      htmlLines.push("</ul>");
      inList = false;
    }

    if (h1) {
      htmlLines.push(`<h1>${inlineMarkdown(h1[1])}</h1>`);
      continue;
    }
    if (h2) {
      htmlLines.push(`<h2>${inlineMarkdown(h2[1])}</h2>`);
      continue;
    }
    if (h3) {
      htmlLines.push(`<h3>${inlineMarkdown(h3[1])}</h3>`);
      continue;
    }
    if (h4) {
      htmlLines.push(`<h4>${inlineMarkdown(h4[1])}</h4>`);
      continue;
    }
    if (h5) {
      htmlLines.push(`<h5>${inlineMarkdown(h5[1])}</h5>`);
      continue;
    }
    if (h6) {
      htmlLines.push(`<h6>${inlineMarkdown(h6[1])}</h6>`);
      continue;
    }

    // Horizontal rule
    if (rawLine.match(/^[-*_]{3,}$/)) {
      htmlLines.push("<hr/>");
      continue;
    }

    // Unordered list items
    const listMatch = rawLine.match(/^[-*+]\s+(.*)/);
    if (listMatch) {
      if (!inList) {
        htmlLines.push("<ul>");
        inList = true;
      }
      htmlLines.push(`<li>${inlineMarkdown(listMatch[1])}</li>`);
      continue;
    }

    // Blockquote
    const bqMatch = rawLine.match(/^>\s?(.*)/);
    if (bqMatch) {
      htmlLines.push(`<blockquote>${inlineMarkdown(bqMatch[1])}</blockquote>`);
      continue;
    }

    // Empty line → paragraph break
    if (rawLine.trim() === "") {
      htmlLines.push("<br/>");
      continue;
    }

    // Regular paragraph
    htmlLines.push(`<p>${inlineMarkdown(rawLine)}</p>`);
  }

  if (inList) htmlLines.push("</ul>");
  if (inCodeBlock) htmlLines.push("</code></pre>");

  return `<html><body style="${
    themeStyles[theme]
  }padding:20px;">${htmlLines.join("\n")}</body></html>`;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMarkdown(str: string): string {
  return str
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_]+)__/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/_([^_]+)_/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

/**
 * Convert Markdown to PDF.
 * Parses Markdown to HTML, then renders using the existing renderHtmlToPdf helper.
 *
 * Requirements: 41.1, 41.2, 41.3
 */
export async function markdownToPdf(
  markdown: string,
  theme: MarkdownTheme = "light",
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.(0, "Parsing Markdown…");
  const html = parseMarkdownToHtml(markdown, theme);
  onProgress?.(30, "Rendering PDF…");
  const pdfBytes = await renderHtmlToPdf(html);
  onProgress?.(100, "Done");
  return pdfBytes;
}

// ---------------------------------------------------------------------------
// 21.3 — PowerPoint to PDF
// ---------------------------------------------------------------------------

/**
 * Convert a PPT/PPTX/ODP file to PDF via LibreOffice WASM, preserving slide
 * layout, images, fonts, and charts (same engine BentoPDF uses).
 *
 * Requirements: 42.1, 42.2
 */
export async function pptxToPdf(
  file: File,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  return convertOfficeToPdf(file, onProgress ?? (() => {}));
}

// ---------------------------------------------------------------------------
// 21.3 — Images to PDF
// ---------------------------------------------------------------------------

export type ImagePageSize = "A4" | "Letter" | "Legal" | "fit";
export type ImageOrientation = "portrait" | "landscape";

/**
 * Convert an ordered list of image data URLs (PNG/JPEG/WebP/BMP/TIFF)
 * to a PDF, one image per page.
 *
 * @param imageDataUrls - Array of data URLs in the desired page order
 * @param pageSize      - Output page size; "fit" sizes the page to the image
 * @param orientation   - Portrait or landscape (ignored when pageSize is "fit")
 * @param onProgress    - Optional progress callback
 *
 * Requirements: 16.1, 16.2, 16.3, 16.4
 */
export async function imagesToPdf(
  imageDataUrls: string[],
  pageSize: ImagePageSize = "A4",
  orientation: ImageOrientation = "portrait",
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  if (imageDataUrls.length === 0) {
    throw new Error("No images provided.");
  }

  const pdfDoc = await PDFDocument.create();
  const failed: number[] = [];

  for (let i = 0; i < imageDataUrls.length; i++) {
    onProgress?.(
      Math.round((i / imageDataUrls.length) * 95),
      `Embedding image ${i + 1} of ${imageDataUrls.length}…`,
    );

    const dataUrl = imageDataUrls[i];
    const [header, base64Data] = dataUrl.split(",");
    if (!base64Data) {
      failed.push(i + 1);
      continue;
    }

    const imgBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));

    // Determine image type from data URL header
    const isJpeg = header.includes("jpeg") || header.includes("jpg");
    const isPng = header.includes("png");

    let embeddedImage: Awaited<ReturnType<typeof pdfDoc.embedJpg>>;
    try {
      if (isJpeg) {
        embeddedImage = await pdfDoc.embedJpg(imgBytes);
      } else if (isPng) {
        embeddedImage = await pdfDoc.embedPng(imgBytes);
      } else {
        // For WebP/BMP/TIFF: draw to a canvas and re-encode as JPEG
        const canvas = document.createElement("canvas");
        const img = await loadImageElement(dataUrl);
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const jpegBytes = await canvasToJpegBytes(canvas, 0.92);
        embeddedImage = await pdfDoc.embedJpg(jpegBytes);
      }
    } catch {
      // Formats the browser can't decode (e.g. JPEG 2000, HEIC) land here.
      failed.push(i + 1);
      continue;
    }

    const imgWidth = embeddedImage.width;
    const imgHeight = embeddedImage.height;

    let pageW: number;
    let pageH: number;

    if (pageSize === "fit") {
      pageW = imgWidth;
      pageH = imgHeight;
    } else {
      let [w, h] = PAGE_SIZES[pageSize] ?? PAGE_SIZES.A4;
      if (orientation === "landscape") [w, h] = [h, w];
      pageW = w;
      pageH = h;
    }

    const page = pdfDoc.addPage([pageW, pageH]);

    // Scale image to fill the page while preserving aspect ratio
    const scale = Math.min(pageW / imgWidth, pageH / imgHeight);
    const drawW = imgWidth * scale;
    const drawH = imgHeight * scale;
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;

    page.drawImage(embeddedImage, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });
  }

  if (pdfDoc.getPageCount() === 0) {
    throw new Error(
      "None of the provided images could be embedded. They may be an unsupported format (e.g. JPEG 2000 or HEIC).",
    );
  }
  if (failed.length > 0) {
    throw new Error(
      `${
        failed.length
      } image(s) could not be embedded (unsupported format such as JPEG 2000 or HEIC): #${failed.join(
        ", #",
      )}.`,
    );
  }

  onProgress?.(95, "Saving…");
  const result = await pdfDoc.save();
  onProgress?.(100, "Done");
  return result;
}

/** Load an image data URL into an HTMLImageElement and wait for it to load */
function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = dataUrl;
  });
}

// ---------------------------------------------------------------------------
// Invert Colors — rasterize each page and invert RGB (negative / dark mode).
// Ported from BentoPDF's invert-colors tool (pdfjs render → invert → PNG).
// ---------------------------------------------------------------------------

export async function invertColors(
  bytes: Uint8Array,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const newDoc = await PDFDocument.create();
  const numPages = pdfJsDoc.numPages;
  const scale = 1.5;

  for (let i = 0; i < numPages; i++) {
    onProgress?.(
      Math.round((i / numPages) * 90),
      `Inverting page ${i + 1} of ${numPages}…`,
    );
    const page = await pdfJsDoc.getPage(i + 1);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d")!;

    await page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let k = 0; k < d.length; k += 4) {
      d[k] = 255 - d[k];
      d[k + 1] = 255 - d[k + 1];
      d[k + 2] = 255 - d[k + 2];
    }
    ctx.putImageData(imageData, 0, 0);

    const png = await canvasToPngBytes(canvas);
    const image = await newDoc.embedPng(png);
    const newPage = newDoc.addPage([image.width, image.height]);
    newPage.drawImage(image, {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    });
    canvas.width = 0;
    canvas.height = 0;
  }

  onProgress?.(95, "Saving…");
  const result = await newDoc.save();
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// Posterize — split each page into an R×C grid of tiles, one tile per page.
// Ported from BentoPDF's posterize tool (pdfjs render → tile → pdf-lib).
// ---------------------------------------------------------------------------

export interface PosterizeConfig {
  rows: number;
  cols: number;
  pageSize: "A4" | "Letter" | "Legal";
  orientation: "portrait" | "landscape" | "auto";
}

const POSTERIZE_SIZES: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
};

export async function posterizePdf(
  bytes: Uint8Array,
  config: PosterizeConfig,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const newDoc = await PDFDocument.create();
  const { rows, cols } = config;

  for (let i = 0; i < pdfJsDoc.numPages; i++) {
    onProgress?.(
      Math.round((i / pdfJsDoc.numPages) * 90),
      `Tiling page ${i + 1} of ${pdfJsDoc.numPages}…`,
    );
    const page = await pdfJsDoc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    await page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    let [targetW, targetH] =
      POSTERIZE_SIZES[config.pageSize] ?? POSTERIZE_SIZES.A4;
    let orientation = config.orientation;
    if (orientation === "auto") {
      orientation = viewport.width > viewport.height ? "landscape" : "portrait";
    }
    if (orientation === "landscape" && targetW < targetH) {
      [targetW, targetH] = [targetH, targetW];
    } else if (orientation === "portrait" && targetW > targetH) {
      [targetW, targetH] = [targetH, targetW];
    }

    const tileW = canvas.width / cols;
    const tileH = canvas.height / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tileCanvas = document.createElement("canvas");
        tileCanvas.width = tileW;
        tileCanvas.height = tileH;
        const tileCtx = tileCanvas.getContext("2d")!;
        tileCtx.drawImage(
          canvas,
          c * tileW,
          r * tileH,
          tileW,
          tileH,
          0,
          0,
          tileW,
          tileH,
        );
        const png = await canvasToPngBytes(tileCanvas);
        const image = await newDoc.embedPng(png);
        const outPage = newDoc.addPage([targetW, targetH]);
        const scale = Math.min(targetW / tileW, targetH / tileH);
        const w = tileW * scale;
        const h = tileH * scale;
        outPage.drawImage(image, {
          x: (targetW - w) / 2,
          y: (targetH - h) / 2,
          width: w,
          height: h,
        });
      }
    }
    canvas.width = 0;
    canvas.height = 0;
  }

  onProgress?.(95, "Saving…");
  const result = await newDoc.save();
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// Adjust Colors — brightness / contrast / saturation / grayscale per page.
// Ported from BentoPDF's adjust-colors (image-effects.ts formulas).
// ---------------------------------------------------------------------------

export interface AdjustColorsConfig {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  grayscale: boolean;
}

function rgbToHslLocal(
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h, s, l];
}

function hslToRgbLocal(
  h: number,
  s: number,
  l: number,
): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number): number => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export async function adjustColors(
  bytes: Uint8Array,
  config: AdjustColorsConfig,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const newDoc = await PDFDocument.create();
  const contrastFactor =
    config.contrast !== 0
      ? (259 * (config.contrast + 255)) / (255 * (259 - config.contrast))
      : 1;

  for (let i = 0; i < pdfJsDoc.numPages; i++) {
    onProgress?.(
      Math.round((i / pdfJsDoc.numPages) * 90),
      `Adjusting page ${i + 1} of ${pdfJsDoc.numPages}…`,
    );
    const page = await pdfJsDoc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    await page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let k = 0; k < d.length; k += 4) {
      let r = d[k];
      let g = d[k + 1];
      let b = d[k + 2];

      if (config.brightness !== 0) {
        const adj = config.brightness * 2.55;
        r += adj;
        g += adj;
        b += adj;
      }
      if (config.contrast !== 0) {
        r = contrastFactor * (r - 128) + 128;
        g = contrastFactor * (g - 128) + 128;
        b = contrastFactor * (b - 128) + 128;
      }
      if (config.saturation !== 0) {
        const [h, s, l] = rgbToHslLocal(
          Math.max(0, Math.min(255, r)),
          Math.max(0, Math.min(255, g)),
          Math.max(0, Math.min(255, b)),
        );
        const satAdj = config.saturation / 100;
        let ns = satAdj > 0 ? s + (1 - s) * satAdj : s * (1 + satAdj);
        ns = Math.max(0, Math.min(1, ns));
        [r, g, b] = hslToRgbLocal(h, ns, l);
      }
      if (config.grayscale) {
        const grey = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        r = grey;
        g = grey;
        b = grey;
      }
      d[k] = Math.max(0, Math.min(255, r));
      d[k + 1] = Math.max(0, Math.min(255, g));
      d[k + 2] = Math.max(0, Math.min(255, b));
    }
    ctx.putImageData(imageData, 0, 0);

    const png = await canvasToPngBytes(canvas);
    const image = await newDoc.embedPng(png);
    const newPage = newDoc.addPage([image.width, image.height]);
    newPage.drawImage(image, {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    });
    canvas.width = 0;
    canvas.height = 0;
  }

  onProgress?.(95, "Saving…");
  const result = await newDoc.save();
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// Scanner Effect — simulate a scanned document (grayscale + contrast + noise).
// Ported from BentoPDF's scanner-effect (image-effects.ts applyScannerEffect).
// ---------------------------------------------------------------------------

export interface ScannerEffectConfig {
  grayscale: boolean;
  contrast: number; // -100..100
  brightness: number; // -100..100
  noise: number; // 0..50
  yellowish: number; // 0..100
}

export async function scannerEffect(
  bytes: Uint8Array,
  config: ScannerEffectConfig,
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const newDoc = await PDFDocument.create();
  const contrastFactor =
    config.contrast !== 0
      ? (259 * (config.contrast + 255)) / (255 * (259 - config.contrast))
      : 1;

  for (let i = 0; i < pdfJsDoc.numPages; i++) {
    onProgress?.(
      Math.round((i / pdfJsDoc.numPages) * 90),
      `Scanning page ${i + 1} of ${pdfJsDoc.numPages}…`,
    );
    const page = await pdfJsDoc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    await page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let k = 0; k < d.length; k += 4) {
      let r = d[k];
      let g = d[k + 1];
      let b = d[k + 2];
      if (config.grayscale) {
        const grey = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        r = grey;
        g = grey;
        b = grey;
      }
      if (config.brightness !== 0) {
        r += config.brightness;
        g += config.brightness;
        b += config.brightness;
      }
      if (config.contrast !== 0) {
        r = contrastFactor * (r - 128) + 128;
        g = contrastFactor * (g - 128) + 128;
        b = contrastFactor * (b - 128) + 128;
      }
      if (config.yellowish > 0) {
        const intensity = config.yellowish / 50;
        r += 20 * intensity;
        g += 12 * intensity;
        b -= 15 * intensity;
      }
      if (config.noise > 0) {
        const n = (Math.random() - 0.5) * config.noise;
        r += n;
        g += n;
        b += n;
      }
      d[k] = Math.max(0, Math.min(255, r));
      d[k + 1] = Math.max(0, Math.min(255, g));
      d[k + 2] = Math.max(0, Math.min(255, b));
    }
    ctx.putImageData(imageData, 0, 0);

    const jpeg = await canvasToJpegBytes(canvas, 0.85);
    const image = await newDoc.embedJpg(jpeg);
    const newPage = newDoc.addPage([image.width, image.height]);
    newPage.drawImage(image, {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    });
    canvas.width = 0;
    canvas.height = 0;
  }

  onProgress?.(95, "Saving…");
  const result = await newDoc.save();
  onProgress?.(100, "Done");
  return result;
}

// ---------------------------------------------------------------------------
// PDF → WebP — rasterize each page to a WebP image (ZIP of one per page).
// ---------------------------------------------------------------------------

export async function pdfToWebp(
  bytes: Uint8Array,
  dpi: 72 | 96 | 150 | 300,
  onProgress?: ProgressCallback,
): Promise<PdfToPngResult[]> {
  const pdfJsDoc = await loadPdfJs(bytes);
  const scale = dpi / 72;
  const results: PdfToPngResult[] = [];

  for (let i = 0; i < pdfJsDoc.numPages; i++) {
    onProgress?.(
      Math.round((i / pdfJsDoc.numPages) * 95),
      `Rendering page ${i + 1}…`,
    );
    const page = await pdfJsDoc.getPage(i + 1);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d")!;
    await page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    const data = await new Promise<Uint8Array>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Canvas toBlob returned null"));
            return;
          }
          blob
            .arrayBuffer()
            .then((ab) => resolve(new Uint8Array(ab)))
            .catch(reject);
        },
        "image/webp",
        0.9,
      );
    });
    results.push({
      filename: `page-${String(i + 1).padStart(4, "0")}.webp`,
      data,
    });
    canvas.width = 0;
    canvas.height = 0;
  }

  onProgress?.(100, "Done");
  return results;
}

// ---------------------------------------------------------------------------
// PDF → SVG — vector conversion via PyMuPDF (one SVG per page).
// ---------------------------------------------------------------------------

export async function pdfToSvg(
  bytes: Uint8Array,
  onProgress?: ProgressCallback,
): Promise<Array<{ filename: string; data: string }>> {
  onProgress?.(0, "Loading vector engine…");
  const engine = await loadPyMuPDF();
  const document = await engine.open(pdfBlob(bytes));
  const results: Array<{ filename: string; data: string }> = [];
  try {
    for (let i = 0; i < document.pageCount; i++) {
      onProgress?.(
        Math.round(((i + 1) / document.pageCount) * 95),
        `Converting page ${i + 1} of ${document.pageCount}…`,
      );
      results.push({
        filename: `page-${String(i + 1).padStart(4, "0")}.svg`,
        data: document.getPage(i).toSvg(),
      });
    }
  } finally {
    document.close();
  }
  onProgress?.(100, "Done");
  return results;
}
