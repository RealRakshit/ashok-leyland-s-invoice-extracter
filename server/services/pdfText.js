import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

/**
 * @param {Buffer} buffer
 * @returns {Promise<{ text: string; numpages: number }>}
 */
export async function extractEmbeddedText(buffer) {
  const data = await pdfParse(buffer, {
    pagerender: renderPageWithSpacing,
  });
  const text = normalizeExtractedText(data.text || "");
  return { text, numpages: data.numpages || 1 };
}

async function renderPageWithSpacing(pageData) {
  const content = await pageData.getTextContent({
    normalizeWhitespace: false,
    disableCombineTextItems: true,
  });

  const rows = [];
  for (const item of content.items || []) {
    const str = String(item.str || "");
    if (!str.trim()) continue;

    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const width = item.width || 0;
    const row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2);

    if (row) {
      row.y = (row.y + y) / 2;
      row.items.push({ str, x, width });
    } else {
      rows.push({ y, items: [{ str, x, width }] });
    }
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      const sorted = row.items.sort((a, b) => a.x - b.x);
      let line = "";
      let lastEnd = null;

      for (const item of sorted) {
        if (lastEnd != null) {
          const gap = item.x - lastEnd;
          if (gap > 1) {
            const spaces = Math.min(20, Math.max(1, Math.round(gap / 3)));
            line += " ".repeat(spaces);
          }
        }

        line += item.str;
        lastEnd = item.x + item.width;
      }

      return line.trimEnd();
    })
    .filter(Boolean)
    .join("\n");
}

function normalizeExtractedText(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/\u00a0/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Heuristic: scanned PDFs often yield very little text per page.
 * @param {string} text
 * @param {number} numpages
 */
export function shouldTryOcr(text, numpages) {
  const pages = Math.max(1, numpages);
  const meaningful = text.replace(/[^\w\d./:%-]/g, "").length;
  return meaningful < Math.min(80, 40 * pages);
}
