import { createRequire } from "module";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import Tesseract from "tesseract.js";
import path from "path";
import { pathToFileURL } from "url";

const require = createRequire(import.meta.url);

const workerPath = path.join(
  path.dirname(require.resolve("pdfjs-dist/package.json")),
  "legacy",
  "build",
  "pdf.worker.mjs"
);
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

/**
 * Rasterize each page and OCR. Concatenate page texts.
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
export async function ocrEntirePdf(buffer) {
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  const parts = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = createCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport }).promise;
    const png = canvas.toBuffer("image/png");
    const {
      data: { text },
    } = await Tesseract.recognize(png, "eng", { logger: () => {} });
    parts.push((text || "").trim());
  }

  return parts.join("\n\n").trim();
}
