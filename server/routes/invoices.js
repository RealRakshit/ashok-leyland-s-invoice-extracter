// import express from "express";
// import multer from "multer";
// import { Invoice } from "../models/Invoice.js";
// import { extractEmbeddedText, shouldTryOcr } from "../services/pdfText.js";
// import { ocrEntirePdf } from "../services/ocrPdf.js";
// import { extractInvoiceWithGroq } from "../services/groqExtract.js";

// const upload = multer({
//   storage: multer.memoryStorage(),
//   limits: { fileSize: 15 * 1024 * 1024 },
//   fileFilter: (_req, file, cb) => {
//     if (file.mimetype !== "application/pdf") {
//       cb(new Error("Only PDF files are allowed"));
//       return;
//     }
//     cb(null, true);
//   },
// });

// function handleMulter(req, res, next) {
//   upload.single("pdf")(req, res, (err) => {
//     if (err) {
//       res.status(400).json({ error: err.message || "Upload error" });
//       return;
//     }
//     next();
//   });
// }

// export const invoiceRouter = express.Router();

// function toDateOrNull(value) {
//   if (value == null || value === "") return null;
//   if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
//   const d = new Date(value);
//   return Number.isNaN(d.getTime()) ? null : d;
// }

// function toNumOrNull(value) {
//   if (value == null || value === "") return null;
//   const n = Number(value);
//   return Number.isFinite(n) ? n : null;
// }

// invoiceRouter.post("/upload", handleMulter, async (req, res) => {
//   try {
//     if (!req.file?.buffer) {
//       res.status(400).json({ error: "Missing PDF file (field name: pdf)" });
//       return;
//     }

//     const { text: embedded, numpages } = await extractEmbeddedText(
//       req.file.buffer
//     );
//     let source = "embedded";
//     let fullText = embedded;

//     if (shouldTryOcr(embedded, numpages)) {
//       try {
//         const ocrText = await ocrEntirePdf(req.file.buffer);
//         if (ocrText.length > embedded.length) {
//           fullText = ocrText;
//           source = "ocr";
//         } else if (embedded.length === 0 && ocrText.length > 0) {
//           fullText = ocrText;
//           source = "ocr";
//         } else if (ocrText.length > 0) {
//           fullText = `${embedded}\n\n--- OCR ---\n\n${ocrText}`;
//           source = "embedded+ocr";
//         }
//       } catch (ocrErr) {
//         console.error("OCR failed, using embedded text only:", ocrErr);
//         if (!fullText) {
//           res.status(422).json({
//             error: "Could not read text from PDF and OCR failed.",
//             detail: String(ocrErr?.message || ocrErr),
//           });
//           return;
//         }
//       }
//     }

//     if (!fullText || fullText.length < 10) {
//       res.status(422).json({
//         error: "Could not extract enough text from the PDF.",
//       });
//       return;
//     }

//     let extracted;
//     try {
//       extracted = await extractInvoiceWithGroq(fullText);
//     } catch (groqErr) {
//       console.error("Groq extraction failed:", groqErr);
//       res.status(502).json({
//         error: "Groq could not return valid JSON for this invoice.",
//         detail: String(groqErr?.message || groqErr),
//       });
//       return;
//     }

//     const doc = await Invoice.create({
//       invoice_number: extracted.invoice_number ?? null,
//       invoice_date: toDateOrNull(extracted.invoice_date),
//       vendor_name: extracted.vendor_name ?? null,
//       vendor_gstin: extracted.vendor_gstin ?? null,
//       buyer_name: extracted.buyer_name ?? null,
//       buyer_gstin: extracted.buyer_gstin ?? null,
//       hsn_sac_code: extracted.hsn_sac_code ?? null,
//       taxable_amount: toNumOrNull(extracted.taxable_amount),
//       gst_rate: toNumOrNull(extracted.gst_rate),
//       cgst_rate: toNumOrNull(extracted.cgst_rate),
//       sgst_rate: toNumOrNull(extracted.sgst_rate),
//       igst_rate: toNumOrNull(extracted.igst_rate),
//       cgst_amount: toNumOrNull(extracted.cgst_amount),
//       sgst_amount: toNumOrNull(extracted.sgst_amount),
//       igst_amount: toNumOrNull(extracted.igst_amount),
//       total_tax: toNumOrNull(extracted.total_tax),
//       invoice_total: toNumOrNull(extracted.invoice_total),
//       extraction_source: source,
//       raw_text_preview: fullText.slice(0, 4000),
//     });

//     res.status(201).json({ invoice: doc });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({
//       error: err?.message || "Server error",
//     });
//   }
// });

// invoiceRouter.get("/", async (_req, res) => {
//   const list = await Invoice.find().sort({ createdAt: -1 }).limit(100).lean();
//   res.json({ invoices: list });
// });

// invoiceRouter.get("/:id", async (req, res) => {
//   const doc = await Invoice.findById(req.params.id).lean();
//   if (!doc) {
//     res.status(404).json({ error: "Not found" });
//     return;
//   }
//   res.json({ invoice: doc });
// });
import express from "express";
import multer from "multer";

import { Invoice } from "../models/Invoice.js";
import { extractEmbeddedText, shouldTryOcr } from "../services/pdfText.js";
import { ocrEntirePdf } from "../services/ocrPdf.js";
import { extractInvoiceWithGroq } from "../services/groqExtract.js";
import { extractInvoiceWithOllama } from "../services/ollamaExtract.js";

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 15 * 1024 * 1024,
  },

  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      cb(new Error("Only PDF files are allowed"));
      return;
    }

    cb(null, true);
  },
});

function handleMulter(req, res, next) {
  upload.single("pdf")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        error: err.message || "Upload error",
      });
    }

    next();
  });
}

export const invoiceRouter = express.Router();

function toDateFromParts(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return null;
  }
  const candidate = new Date(Date.UTC(y, m - 1, d));
  if (
    candidate.getUTCFullYear() !== y ||
    candidate.getUTCMonth() !== m - 1 ||
    candidate.getUTCDate() !== d
  ) {
    return null;
  }
  return candidate;
}

function parseLooseDate(value) {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;

  const raw = String(value).trim();
  if (!raw) return null;

  // ISO-ish first (YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD)
  let m = raw.match(/\b(20\d{2}|19\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
  if (m) {
    return toDateFromParts(m[1], m[2], m[3]);
  }

  // Indian/common format (DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY)
  m = raw.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2}|19\d{2})\b/);
  if (m) {
    return toDateFromParts(m[3], m[2], m[1]);
  }

  // Month names (e.g., 12 Sep 2025)
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function toDateOrNull(value, fullText = "") {
  const primary = parseLooseDate(value);
  if (primary) return primary;

  if (!fullText) return null;

  // If model misses the date, try extracting date-like tokens from invoice text.
  const labelMatch = fullText.match(
    /(?:invoice\s*date|dated|date)\s*[:\-]?\s*([0-9]{1,4}[\/.\-][0-9]{1,2}[\/.\-][0-9]{1,4}|[0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{2,4})/i
  );
  if (labelMatch?.[1]) {
    const labeled = parseLooseDate(labelMatch[1]);
    if (labeled) return labeled;
  }

  const anyDate = fullText.match(
    /\b((?:20\d{2}|19\d{2})[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])|(?:0?[1-9]|[12]\d|3[01])[-/.](?:0?[1-9]|1[0-2])[-/.](?:20\d{2}|19\d{2}))\b/
  );
  if (anyDate?.[1]) {
    return parseLooseDate(anyDate[1]);
  }

  return null;
}

function cleanInvoiceNumber(value) {
  if (value == null) return null;

  const cleaned = String(value)
    .trim()
    .replace(/^[#:\-\s]+/, "")
    .replace(/\s+/g, "")
    .replace(/[,;|]+$/g, "")
    .replace(/^[.,/\\_-]+|[.,/\\_-]+$/g, "");

  if (!cleaned) return null;
  if (cleaned.length < 2 || cleaned.length > 40) return null;
  if (!/[A-Za-z0-9]/.test(cleaned)) return null;
  if (!/\d/.test(cleaned)) return null;
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(cleaned)) return null;
  if (/^(?:gstin|gst|pan|date|tax|invoice|inv|bill|no|number|ref|reference|id|document|doc|voucher|serial)$/i.test(cleaned)) {
    return null;
  }
  if (/^\d{10,15}$/.test(cleaned)) return null;
  if (/^[A-Z]{5}\d{4}[A-Z]$/i.test(cleaned)) return null;

  return cleaned;
}

function findInvoiceNumberCandidate(fragment) {
  const source = String(fragment || "");
  const tokenRe = /[A-Z0-9][A-Z0-9/_.,-]{1,39}/gi;

  for (const match of source.matchAll(tokenRe)) {
    const candidate = cleanInvoiceNumber(match[0]);
    if (!candidate) continue;

    const start = match.index ?? 0;
    const local = source.slice(Math.max(0, start - 35), start + match[0].length + 35);
    if (/\b(?:e-?\s*way|eway|way\s*bill|gstin|gst|pan|amount|total|taxable|phone|mobile|email|state|code)\b/i.test(local)) {
      continue;
    }

    return candidate;
  }

  return null;
}

function extractInvoiceNumberFromText(fullText) {
  const text = String(fullText || "");
  const labelRe =
    /\b(?:(?:tax\s*)?invoice|inv\.?|bill|document|doc|voucher|serial|reference|ref)\s*(?:no\.?|number|#|id)\b/i;

  const lines = text.split(/\n+/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const labelMatch = line.match(labelRe);
    if (!labelMatch) continue;

    const afterLabel = line.slice((labelMatch.index ?? 0) + labelMatch[0].length);
    const sameLineValue = findInvoiceNumberCandidate(afterLabel.replace(/^[:#\-\s]+/, ""));
    if (sameLineValue) return sameLineValue;

    const nextLineValue = findInvoiceNumberCandidate(lines.slice(i + 1, i + 3).join(" "));
    if (nextLineValue) return nextLineValue;
  }

  const looseMatch = text.match(
    /\b(?:invoice|inv\.?|bill|document|doc|voucher|serial|reference|ref)\s*(?:no\.?|number|#|id)\s*[:#\-\s]+([A-Z0-9][A-Z0-9/_.,-]{1,39})/i
  );

  return cleanInvoiceNumber(looseMatch?.[1]);
}

const KNOWN_BUYER_GSTINS = new Set(["05AAACA4651L1ZS"]);
const BUYER_GSTIN_CONTEXT =
  /\b(?:buyer|bill\s*to|billed\s*to|consignee|customer|ship\s*to|recipient|receiver|client|party\s*details)\b/i;
const VENDOR_GSTIN_CONTEXT =
  /\b(?:vendor|supplier|seller|sold\s*by|from|company|taxpayer|proprietor|manufacturer|service\s*provider)\b/i;

function normalizeGstin(value) {
  if (value == null || value === "") return null;

  const cleaned = String(value)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

  return /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(cleaned)
    ? cleaned
    : null;
}

function extractGstinCandidatesFromText(fullText) {
  const text = String(fullText || "");
  const candidates = new Map();
  const gstinRe = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]\b/gi;

  for (const match of text.matchAll(gstinRe)) {
    const value = normalizeGstin(match[0]);
    if (!value) continue;

    const start = match.index ?? 0;
    const end = start + match[0].length;
    const nearby = text.slice(Math.max(0, start - 140), Math.min(text.length, end + 140));
    const existing = candidates.get(value) || {
      value,
      buyerScore: 0,
      vendorScore: 0,
    };

    if (BUYER_GSTIN_CONTEXT.test(nearby)) existing.buyerScore += 2;
    if (VENDOR_GSTIN_CONTEXT.test(nearby)) existing.vendorScore += 2;
    if (KNOWN_BUYER_GSTINS.has(value)) existing.buyerScore += 5;

    candidates.set(value, existing);
  }

  return [...candidates.values()];
}

function assignGstinsFromText(extracted, fullText) {
  const candidates = extractGstinCandidatesFromText(fullText);
  const values = candidates.map(({ value }) => value);
  const modelVendor = normalizeGstin(extracted?.vendor_gstin);
  const modelBuyer = normalizeGstin(extracted?.buyer_gstin);

  if (!values.length) {
    return {
      vendor_gstin: modelVendor,
      buyer_gstin: modelBuyer && modelBuyer !== modelVendor ? modelBuyer : null,
    };
  }

  let buyer =
    candidates.find(({ value }) => KNOWN_BUYER_GSTINS.has(value))?.value ??
    candidates
      .filter(({ buyerScore, vendorScore }) => buyerScore > vendorScore)
      .sort((a, b) => b.buyerScore - a.buyerScore)[0]?.value ??
    (modelBuyer && values.includes(modelBuyer) ? modelBuyer : null);

  let vendor =
    candidates
      .filter(({ value, vendorScore, buyerScore }) => value !== buyer && vendorScore > buyerScore)
      .sort((a, b) => b.vendorScore - a.vendorScore)[0]?.value ??
    (modelVendor && values.includes(modelVendor) && modelVendor !== buyer ? modelVendor : null);

  if (values.length === 1) {
    const only = candidates[0];
    return KNOWN_BUYER_GSTINS.has(only.value) || only.buyerScore > only.vendorScore
      ? { vendor_gstin: null, buyer_gstin: values[0] }
      : { vendor_gstin: values[0], buyer_gstin: null };
  }

  if (!vendor && buyer) {
    vendor = candidates
      .filter(({ value }) => value !== buyer)
      .sort((a, b) => b.vendorScore - a.vendorScore)[0]?.value ?? null;
  }

  if (!buyer && vendor) {
    buyer = candidates
      .filter(({ value }) => value !== vendor)
      .sort((a, b) => b.buyerScore - a.buyerScore)[0]?.value ?? null;
  }

  if (!buyer && !vendor && values.length === 2) {
    vendor = values[0];
    buyer = values[1];
  }

  return {
    vendor_gstin: vendor,
    buyer_gstin: buyer && buyer !== vendor ? buyer : null,
  };
}

function normalizeIdentityFields(extracted, fullText) {
  const gstins = assignGstinsFromText(extracted, fullText);

  return {
    ...extracted,
    invoice_number:
      extractInvoiceNumberFromText(fullText) ??
      cleanInvoiceNumber(extracted?.invoice_number),
    vendor_gstin: gstins.vendor_gstin,
    buyer_gstin: gstins.buyer_gstin,
  };
}

function toNumOrNull(value) {
  if (value == null || value === "") return null;

  const raw = String(value).trim();
  const decimalMoney = raw.match(/(?:rs\.?|inr|\u20b9)?\s*([+-]?\d[\d,]*)\s*\.\s*(\d{2})(?!\d)/i);
  const source = decimalMoney?.[1] ?? raw;
  const cleaned = (decimalMoney ? `${decimalMoney[1]}.${decimalMoney[2]}` : source)
    .replace(/,/g, "")
    .replace(/[^\d.+-]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);

  return Number.isFinite(n) ? n : null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

const GST_SLABS = [0, 5, 12, 18, 24];
const PRINTED_AMOUNT_TOLERANCE = 0.2;
const FINAL_TOTAL_LABEL =
  /\b(?:grand\s*total|invoice\s*total|total\s*invoice\s*value|total\s*amount|amount\s*payable|total\s*payable|net\s*payable|net\s*amount|bill\s*amount|balance\s*due|final\s*amount|round(?:ed)?\s*off\s*total|total\s*value)\b/i;
const FINAL_TOTAL_LABEL_GLOBAL =
  /\b(?:grand\s*total|invoice\s*total|total\s*invoice\s*value|total\s*amount|amount\s*payable|total\s*payable|net\s*payable|net\s*amount|bill\s*amount|balance\s*due|final\s*amount|round(?:ed)?\s*off\s*total|total\s*value)\b/gi;
const AMOUNT_CONTEXT =
  /(?:\b(?:amount|total|taxable|value|price|rate|rs|inr|payable|tax)\b|\b(?:cgst|sgst|igst|gst)(?=\b|\d))/i;
const CGST_CONTEXT = /\bcgst(?=\b|\d)/i;
const SGST_CONTEXT = /\bsgst(?=\b|\d)/i;
const IGST_CONTEXT = /\bigst(?=\b|\d)/i;

function fixQuantityJoinedAmount(raw, nearby) {
  const text = String(raw || "").trim();
  const match = text.match(/^([1-9])(\d{4,})(\.\d{2})$/);
  if (!match) return text;
  if (/(?:rs\.?|inr|\u20b9|,)/i.test(text)) return text;
  if (FINAL_TOTAL_LABEL.test(nearby)) return text;

  if (!/\b(?:qty|quantity|nos?|pcs?|rate|unit|item|description|hsn|sac)\b/i.test(nearby)) {
    return text;
  }

  return `${match[2]}${match[3]}`;
}

function extractNumberCandidates(fullText) {
  const candidates = [];
  const text = String(fullText || "");
  const re = /(?:rs\.?|inr|\u20b9)?\s*[+-]?\d[\d,]*\s*\.\s*\d{2}/gi;

  for (const match of text.matchAll(re)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const end = start + raw.length;
    const before = text[start - 1] || "";
    const after = text[end] || "";
    const nearby = text.slice(Math.max(0, start - 90), Math.min(text.length, end + 90));

    if (
      (/[A-Za-z0-9]/.test(before) || /[A-Za-z0-9]/.test(after)) &&
      !AMOUNT_CONTEXT.test(nearby)
    ) {
      continue;
    }
    if (/%/.test(text.slice(end, end + 3))) continue;

    const normalizedRaw = fixQuantityJoinedAmount(raw, nearby);
    const value = toNumOrNull(normalizedRaw);
    if (value == null || value <= 0 || value > 1_000_000_000) continue;

    if (
      /\b(?:gstin|pan|phone|mobile|pin|pincode|hsn|sac|invoice\s*no|bill\s*no)\b/i.test(nearby) &&
      !AMOUNT_CONTEXT.test(nearby)
    ) {
      continue;
    }

    candidates.push({
      raw: normalizedRaw,
      value: round2(value),
      index: start,
      nearby,
    });
  }

  return candidates;
}

function isLikelyHsnOrCode(candidate) {
  const raw = String(candidate.raw || "").trim();
  const compact = raw.replace(/[^\d]/g, "");
  const hasMoneyMarker = /(?:rs\.?|inr|\u20b9|,|\.)/i.test(raw);
  const localIndex = Math.max(0, candidate.nearby.indexOf(raw));
  const local = candidate.nearby.slice(
    Math.max(0, localIndex - 45),
    Math.min(candidate.nearby.length, localIndex + raw.length + 45)
  );

  if (/\b(?:gstin|pan|invoice\s*no|bill\s*no|pin|pincode)\b/i.test(local)) {
    return true;
  }

  if (/\b(?:hsn|sac)\b/i.test(local) && !AMOUNT_CONTEXT.test(local)) {
    return true;
  }

  if (!hasMoneyMarker && /^(?:\d{4}|\d{6}|\d{8})$/.test(compact)) {
    return true;
  }

  return false;
}

function isMoneyLikeCandidate(candidate) {
  return (
    /(?:rs\.?|inr|\u20b9)/i.test(candidate.raw) ||
    /\d[\d,]*\.\d{2}/.test(candidate.raw) ||
    /(?:\b(?:amount|total|taxable|value|price|payable|round\s*off)\b|\b(?:cgst|sgst|igst)(?=\b|\d))/i.test(candidate.nearby)
  );
}

function isPreDiscountAmount(candidate) {
  const raw = String(candidate.raw || "");
  const localIndex = Math.max(0, candidate.nearby.indexOf(raw));
  const after = candidate.nearby.slice(localIndex + raw.length, localIndex + raw.length + 70);

  return /^\s*(?:\b(?:discount|disc|coupon|rebate)\b\s*)?-+\s*(?:rs\.?|inr|\u20b9)?\s*\d[\d,]*\s*\.\s*\d{2}/i.test(after);
}

function findFinalTotalByLabel(fullText, candidates) {
  const text = String(fullText || "");
  const matches = [...text.matchAll(FINAL_TOTAL_LABEL_GLOBAL)];
  const labeled = [];

  for (const match of matches) {
    const labelStart = match.index ?? 0;
    const labelEnd = labelStart + match[0].length;
    const afterEnd = labelEnd + 140;
    const beforeStart = Math.max(0, labelStart - 45);

    const afterCandidates = candidates.filter((candidate) => {
      if (candidate.index < labelEnd || candidate.index > afterEnd) return false;
      if (isLikelyHsnOrCode(candidate)) return false;
      if (!isMoneyLikeCandidate(candidate)) return false;
      if (isPreDiscountAmount(candidate)) return false;

      const between = text.slice(labelEnd, candidate.index);
      return !/\b(?:hsn|sac|qty|quantity|rate\s*per|unit\s*price|cgst|sgst|igst|taxable|subtotal|sub\s*total|total\s*tax|tax\s*amount)\b/i.test(between);
    });

    if (afterCandidates.length) {
      labeled.push(...afterCandidates);
      continue;
    }

    const beforeCandidates = candidates.filter((candidate) => {
      if (candidate.index < beforeStart || candidate.index >= labelStart) return false;
      if (isLikelyHsnOrCode(candidate)) return false;
      if (!isMoneyLikeCandidate(candidate)) return false;
      if (isPreDiscountAmount(candidate)) return false;
      return true;
    });
    labeled.push(...beforeCandidates);
  }

  if (!labeled.length) return null;
  return labeled.reduce((best, item) => (item.value > best.value ? item : best)).value;
}

function findLargestInvoiceAmount(fullText) {
  const candidates = extractNumberCandidates(fullText);
  if (!candidates.length) return null;

  const labeledTotal = findFinalTotalByLabel(fullText, candidates);
  if (labeledTotal != null) return labeledTotal;

  const moneyLike = candidates.filter((candidate) => {
    if (isLikelyHsnOrCode(candidate)) return false;
    if (isPreDiscountAmount(candidate)) return false;
    return isMoneyLikeCandidate(candidate);
  });

  if (!moneyLike.length) return null;
  return moneyLike.reduce((best, item) => (item.value > best.value ? item : best)).value;
}

function amountAppearsInText(candidates, amount) {
  if (amount == null) return false;
  const rounded = round2(amount);
  const tolerance = Math.max(0.51, rounded * 0.0005);

  return candidates.some(({ value }) => Math.abs(value - rounded) <= tolerance);
}

function amountAppearsNearKeyword(candidates, amount, keywordRe) {
  if (amount == null) return false;
  const rounded = round2(amount);
  const tolerance = Math.max(0.51, rounded * 0.0005);

  return candidates.some(({ value, nearby }) => {
    return Math.abs(value - rounded) <= tolerance && keywordRe.test(nearby);
  });
}

function findPrintedAmountNearPrediction(candidates, predicted, keywordRe = null) {
  if (predicted == null) return null;
  const rounded = round2(predicted);

  const matches = candidates
    .filter((candidate) => {
      if (Math.abs(candidate.value - rounded) > PRINTED_AMOUNT_TOLERANCE) {
        return false;
      }
      if (isLikelyHsnOrCode(candidate) || !isMoneyLikeCandidate(candidate)) {
        return false;
      }
      return !keywordRe || keywordRe.test(candidate.nearby);
    })
    .sort((a, b) => Math.abs(a.value - rounded) - Math.abs(b.value - rounded));

  return matches[0]?.value ?? null;
}

function snapPredictedAmountsToPrintedValues(candidates, amounts) {
  const out = { ...amounts };
  const fieldKeywords = {
    taxable_amount:
      /\b(?:taxable|taxable\s*value|before\s*tax|pre\s*tax|amount\s*before\s*tax|subtotal|sub\s*total|assessable\s*value)\b/i,
    cgst_amount: CGST_CONTEXT,
    sgst_amount: SGST_CONTEXT,
    igst_amount: IGST_CONTEXT,
  };

  for (const [field, keywordRe] of Object.entries(fieldKeywords)) {
    const predicted = toNumOrNull(out[field]);
    const labeledMatch = findPrintedAmountNearPrediction(candidates, predicted, keywordRe);
    const fallbackMatch =
      labeledMatch ?? findPrintedAmountNearPrediction(candidates, predicted);

    if (fallbackMatch != null) {
      out[field] = fallbackMatch;
    }
  }

  const printedTotalTax = findPrintedAmountNearPrediction(
    candidates,
    out.total_tax,
    /\b(?:total\s*tax|tax\s*amount|gst\s*amount|total\s*gst)\b/i
  );

  if (printedTotalTax != null) {
    out.total_tax = printedTotalTax;
  } else {
    const componentTax =
      (toNumOrNull(out.cgst_amount) ?? 0) +
      (toNumOrNull(out.sgst_amount) ?? 0) +
      (toNumOrNull(out.igst_amount) ?? 0);

    if (componentTax > 0) {
      out.total_tax = round2(componentTax);
    }
  }

  return out;
}

function rateAppearsInText(fullText, rate) {
  const escaped = String(rate).replace(".", "\\.");
  return new RegExp(`(^|[^\\d.])${escaped}\\s*%`, "i").test(fullText);
}

function getExtractedGstSlab(extracted) {
  const gstRate = toNumOrNull(extracted.gst_rate);
  const cgstRate = toNumOrNull(extracted.cgst_rate);
  const sgstRate = toNumOrNull(extracted.sgst_rate);
  const igstRate = toNumOrNull(extracted.igst_rate);
  const derivedRate =
    gstRate ??
    igstRate ??
    (cgstRate != null && sgstRate != null ? round2(cgstRate + sgstRate) : null);

  return GST_SLABS.find((slab) => Math.abs(slab - (derivedRate ?? -1)) <= 0.01) ?? null;
}

function getGstSlabFromText(fullText) {
  const text = String(fullText || "");
  const slabHits = GST_SLABS.filter((slab) => {
    if (slab === 0) {
      return /\b(?:nil|exempt|zero\s*rated|0\s*%)\b/i.test(text);
    }
    return rateAppearsInText(text, slab);
  });

  if (slabHits.length) return Math.max(...slabHits);

  const componentRates = [];
  const componentRe = /\b(?:cgst|sgst)\b[^\d%]{0,20}(\d+(?:\.\d+)?)\s*%/gi;
  for (const match of text.matchAll(componentRe)) {
    const rate = toNumOrNull(match[1]);
    if (rate != null && rate > 0) componentRates.push(rate);
  }

  for (const rate of componentRates) {
    const slab = round2(rate * 2);
    if (GST_SLABS.includes(slab)) return slab;
  }

  return null;
}

function buildSlabAmounts(invoiceTotal, gstRate) {
  const taxable = gstRate === 0 ? invoiceTotal : invoiceTotal / (1 + gstRate / 100);
  const totalTax = invoiceTotal - taxable;
  const cgstRate = gstRate / 2;
  const sgstRate = gstRate / 2;

  return {
    taxable_amount: round2(taxable),
    gst_rate: gstRate,
    cgst_rate: round2(cgstRate),
    sgst_rate: round2(sgstRate),
    igst_rate: null,
    cgst_amount: round2(totalTax / 2),
    sgst_amount: round2(totalTax / 2),
    igst_amount: null,
    total_tax: round2(totalTax),
    invoice_total: round2(invoiceTotal),
  };
}

function scoreSlabAmounts(fullText, candidates, amounts, hintedSlab) {
  let score = 0;
  const isZeroSlab = amounts.gst_rate === 0;

  if (isZeroSlab) {
    if (/\b(?:nil|exempt|zero\s*rated|0\s*%)\b/i.test(fullText)) score += 8;
    if (amounts.gst_rate === hintedSlab) score += 1;
    return score;
  }

  if (
    amountAppearsNearKeyword(
      candidates,
      amounts.taxable_amount,
      /\b(?:taxable|taxable\s*value|before\s*tax|pre\s*tax|amount\s*before\s*tax|subtotal|sub\s*total|assessable\s*value)\b/i
    )
  ) {
    score += 6;
  }

  if (
    amountAppearsNearKeyword(
      candidates,
      amounts.total_tax,
      /\b(?:total\s*tax|tax\s*amount|gst\s*amount|total\s*gst)\b/i
    )
  ) {
    score += 5;
  }

  if (amountAppearsNearKeyword(candidates, amounts.cgst_amount, CGST_CONTEXT)) score += 5;
  if (amountAppearsNearKeyword(candidates, amounts.sgst_amount, SGST_CONTEXT)) score += 5;

  if (rateAppearsInText(fullText, amounts.gst_rate)) score += 2;
  if (amounts.cgst_rate > 0 && rateAppearsInText(fullText, amounts.cgst_rate)) score += 2;
  if (amounts.gst_rate === hintedSlab) score += 1;

  return score;
}

function normalizeInvoiceAmountsFromText(extracted, fullText) {
  const invoiceTotal = findLargestInvoiceAmount(fullText);
  if (invoiceTotal == null) return { ...extracted };

  const candidates = extractNumberCandidates(fullText);
  const extractedSlab = getExtractedGstSlab(extracted);
  const textSlab = getGstSlabFromText(fullText);
  const hintedSlab = textSlab ?? extractedSlab;

  const scored = GST_SLABS.map((slab) => {
    const amounts = snapPredictedAmountsToPrintedValues(
      candidates,
      buildSlabAmounts(invoiceTotal, slab)
    );
    return {
      slab,
      amounts,
      score: scoreSlabAmounts(fullText, candidates, amounts, hintedSlab),
    };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  const second = scored[1];
  if (!best || best.score <= 0) {
    if (hintedSlab != null) {
      return {
        ...extracted,
        ...snapPredictedAmountsToPrintedValues(
          candidates,
          buildSlabAmounts(invoiceTotal, hintedSlab)
        ),
      };
    }

    return {
      ...extracted,
      invoice_total: round2(invoiceTotal),
    };
  }

  if (second && best.score === second.score && hintedSlab != null) {
    return {
      ...extracted,
      ...snapPredictedAmountsToPrintedValues(
        candidates,
        buildSlabAmounts(invoiceTotal, hintedSlab)
      ),
    };
  }

  return {
    ...extracted,
    ...best.amounts,
  };
}

function normalizeTaxFields(extracted) {
  const out = { ...extracted };
  const taxable = toNumOrNull(out.taxable_amount);
  let gstRate = toNumOrNull(out.gst_rate);
  let cgstRate = toNumOrNull(out.cgst_rate);
  let sgstRate = toNumOrNull(out.sgst_rate);
  let igstRate = toNumOrNull(out.igst_rate);
  let cgstAmount = toNumOrNull(out.cgst_amount);
  let sgstAmount = toNumOrNull(out.sgst_amount);
  let igstAmount = toNumOrNull(out.igst_amount);
  let totalTax = toNumOrNull(out.total_tax);

  if (taxable && taxable > 0) {
    if (cgstAmount != null && cgstRate == null) {
      cgstRate = round2((cgstAmount * 100) / taxable);
    }
    if (sgstAmount != null && sgstRate == null) {
      sgstRate = round2((sgstAmount * 100) / taxable);
    }
    if (igstAmount != null && igstRate == null) {
      igstRate = round2((igstAmount * 100) / taxable);
    }

    if (cgstRate != null && cgstAmount == null) {
      cgstAmount = round2((taxable * cgstRate) / 100);
    }
    if (sgstRate != null && sgstAmount == null) {
      sgstAmount = round2((taxable * sgstRate) / 100);
    }
    if (igstRate != null && igstAmount == null) {
      igstAmount = round2((taxable * igstRate) / 100);
    }
  }

  if (gstRate == null && cgstRate != null && sgstRate != null) {
    gstRate = round2(cgstRate + sgstRate);
  }
  if (gstRate == null && igstRate != null) {
    gstRate = igstRate;
  }

  if (
    gstRate != null &&
    cgstRate == null &&
    sgstRate == null &&
    igstRate == null &&
    taxable &&
    taxable > 0
  ) {
    // For most intra-state invoices, GST is split equally.
    cgstRate = round2(gstRate / 2);
    sgstRate = round2(gstRate / 2);
    cgstAmount = cgstAmount ?? round2((taxable * cgstRate) / 100);
    sgstAmount = sgstAmount ?? round2((taxable * sgstRate) / 100);
  }

  if (totalTax == null) {
    const sum = (cgstAmount ?? 0) + (sgstAmount ?? 0) + (igstAmount ?? 0);
    totalTax = sum > 0 ? round2(sum) : null;
  }

  out.gst_rate = gstRate;
  out.cgst_rate = cgstRate;
  out.sgst_rate = sgstRate;
  out.igst_rate = igstRate;
  out.cgst_amount = cgstAmount;
  out.sgst_amount = sgstAmount;
  out.igst_amount = igstAmount;
  out.total_tax = totalTax;
  return out;
}

function normalizeInvoiceTotal(extracted) {
  const out = { ...extracted };
  const taxable = toNumOrNull(out.taxable_amount);
  const totalTax = toNumOrNull(out.total_tax);
  let invoiceTotal = toNumOrNull(out.invoice_total);

  if (taxable == null || totalTax == null) {
    out.invoice_total = invoiceTotal;
    return out;
  }

  const expected = round2(taxable + totalTax);
  if (invoiceTotal == null) {
    out.invoice_total = expected;
    return out;
  }

  // Keep current value if it's already close enough.
  if (Math.abs(invoiceTotal - expected) <= 1) {
    out.invoice_total = round2(invoiceTotal);
    return out;
  }

  // Fix common LLM scale mistakes, e.g. 14730 instead of 1473.
  const scaledBy10 = invoiceTotal / 10;
  const scaledBy100 = invoiceTotal / 100;
  if (Math.abs(scaledBy10 - expected) <= 1) {
    out.invoice_total = round2(scaledBy10);
    return out;
  }
  if (Math.abs(scaledBy100 - expected) <= 1) {
    out.invoice_total = round2(scaledBy100);
    return out;
  }

  // If still inconsistent, trust arithmetic from components.
  out.invoice_total = expected;
  return out;
}

invoiceRouter.post(
  "/upload",
  handleMulter,
  async (req, res) => {
    console.log("UPLOAD API HIT");

    try {
      if (!req.file?.buffer) {
        return res.status(400).json({
          error: "Missing PDF file (field name: pdf)",
        });
      }

      console.log("Extracting embedded text...");

      const { text: embedded, numpages } =
        await extractEmbeddedText(req.file.buffer);

      console.log("Embedded text length:", embedded.length);

      let source = "embedded";

      let fullText = embedded;

      // OCR only if needed
      if (shouldTryOcr(embedded, numpages)) {
        console.log("OCR started...");

        try {
          const ocrText = await ocrEntirePdf(req.file.buffer);

          console.log("OCR text length:", ocrText.length);

          if (ocrText.length > embedded.length) {
            fullText = ocrText;
            source = "ocr";
          } else if (embedded.length === 0 && ocrText.length > 0) {
            fullText = ocrText;
            source = "ocr";
          } else if (ocrText.length > 0) {
            fullText = `
${embedded}

--- OCR ---

${ocrText}
`;
            source = "embedded+ocr";
          }
        } catch (ocrErr) {
          console.error("OCR failed:", ocrErr);

          if (!fullText) {
            return res.status(422).json({
              error: "Could not read text from PDF and OCR failed.",
              detail: String(ocrErr?.message || ocrErr),
            });
          }
        }
      }

      if (!fullText || fullText.length < 10) {
        return res.status(422).json({
          error: "Could not extract enough text from PDF.",
        });
      }

      // IMPORTANT
      // reduce huge OCR text
      fullText = fullText
        .replace(/\r\n?/g, "\n")
        .replace(/\t/g, "    ")
        .replace(/\u00a0/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, 30000);

      console.log("Final text length:", fullText.length);

      let extracted;

      try {
        const provider = (process.env.LLM_PROVIDER || "ollama").toLowerCase();
        console.log(`Sending to LLM provider: ${provider}`);

        if (provider === "groq") {
          extracted = await extractInvoiceWithGroq(fullText);
        } else {
          extracted = await extractInvoiceWithOllama(fullText);
        }

        console.log("LLM extraction success");
      } catch (groqErr) {
        console.error("LLM extraction failed:");
        console.error(groqErr);

        return res.status(502).json({
          error: "LLM extraction failed",
          detail: String(groqErr?.message || groqErr),
        });
      }

      extracted = normalizeIdentityFields(extracted, fullText);
      extracted = normalizeInvoiceAmountsFromText(extracted, fullText);
      extracted = normalizeTaxFields(extracted);
      extracted = normalizeInvoiceTotal(extracted);

      console.log("Saving invoice to MongoDB...");

      const doc = await Invoice.create({
        invoice_number: extracted.invoice_number ?? null,

        invoice_date: toDateOrNull(
          extracted.invoice_date,
          fullText
        ),

        vendor_name: extracted.vendor_name ?? null,

        vendor_gstin:
          extracted.vendor_gstin ?? null,

        buyer_name: extracted.buyer_name ?? null,

        buyer_gstin:
          extracted.buyer_gstin ?? null,

        hsn_sac_code:
          extracted.hsn_sac_code ?? null,

        taxable_amount: toNumOrNull(
          extracted.taxable_amount
        ),

        gst_rate: toNumOrNull(
          extracted.gst_rate
        ),

        cgst_rate: toNumOrNull(
          extracted.cgst_rate
        ),

        sgst_rate: toNumOrNull(
          extracted.sgst_rate
        ),

        igst_rate: toNumOrNull(
          extracted.igst_rate
        ),

        cgst_amount: toNumOrNull(
          extracted.cgst_amount
        ),

        sgst_amount: toNumOrNull(
          extracted.sgst_amount
        ),

        igst_amount: toNumOrNull(
          extracted.igst_amount
        ),

        total_tax: toNumOrNull(
          extracted.total_tax
        ),

        invoice_total: toNumOrNull(
          extracted.invoice_total
        ),

        extraction_source: source,

        raw_text_preview: fullText.slice(0, 4000),
      });

      console.log("Invoice saved");

      return res.status(201).json({
        invoice: doc,
      });
    } catch (err) {
      console.error("SERVER ERROR:");
      console.error(err);

      return res.status(500).json({
        error: err?.message || "Server error",
      });
    }
  }
);

invoiceRouter.get("/", async (_req, res) => {
  const list = await Invoice.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({
    invoices: list,
  });
});

invoiceRouter.get("/:id", async (req, res) => {
  const doc = await Invoice.findById(req.params.id).lean();

  if (!doc) {
    return res.status(404).json({
      error: "Not found",
    });
  }

  res.json({
    invoice: doc,
  });
});
