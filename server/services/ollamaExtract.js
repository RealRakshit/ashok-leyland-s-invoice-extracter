const SYSTEM = `Return strictly valid parsable JSON.
Do not include trailing commas.
Do not include comments.
Do not include percentages symbols.
Do not include commas inside numbers.

You are an invoice data extractor for Indian GST invoices.
Given the full plain text of an invoice PDF (possibly noisy from OCR), extract fields and respond with ONLY valid JSON (no markdown, no code fences, no text before or after the JSON object).
extract invoice_date correctly from the text they must be like this date string DD-MM-YYYY for ex(22-09-2025).
Numbers must be JSON numbers, not strings.
GSTIN values must be exactly 15 alphanumeric characters when present; otherwise return null.
Do not return partial, shortened, or malformed GSTIN values.
Extract GST percentages when clearly present, but leave monetary tax fields null.
Do not guess invoice totals, taxable amount, CGST amount, SGST amount, IGST amount, or total tax from line items.
Invoice numbers may contain letters, numbers, "/", "-", "_", or ".".
Extract invoice_number exactly as printed near labels like Invoice No, Inv No, Bill No, Tax Invoice No, Document No, or Voucher No.
Do not force invoice_number to a fixed length.



KNOWN BUYER GSTINS:
[
  "05AAACA4651L1ZS"
]

GSTIN ASSIGNMENT RULES:
- Extract all valid GSTINs from the invoice text.

- If only ONE GSTIN is found:
  - assign it to vendor_gstin
  - set buyer_gstin = null

- If MULTIPLE GSTINs are found:
  - If any GSTIN matches a value from KNOWN BUYER GSTINS:
      - assign the matching GSTIN to buyer_gstin
      - assign the remaining GSTIN most likely belonging to supplier/vendor as vendor_gstin

- If no known buyer GSTIN is found:
  - infer buyer/vendor using nearby labels:
      "Buyer", "Bill To", "Consignee", "Customer", "Ship To" → buyer
      "Vendor", "Supplier", "Sold By", "From" → vendor


JSON shape (exact keys):
{
  "invoice_number": string|null,
  "invoice_date": string|null,
  "vendor_name": string|null,
  "vendor_gstin": string|null,
  "buyer_name": string|null,
  "buyer_gstin": string|null,
  "hsn_sac_code": string|null,
  "taxable_amount": null,
  "gst_rate": number|null,
  "cgst_rate": number|null,
  "sgst_rate": number|null,
  "igst_rate": number|null,
  "cgst_amount": null,
  "sgst_amount": null,
  "igst_amount": null,
  "total_tax": null,
  "invoice_total": null
}`;

// const SYSTEM = `
// You are an expert Indian GST invoice data extractor.

// You will receive raw plain text extracted from invoice PDFs.
// The text may contain OCR noise, broken formatting, random spaces, duplicate words, missing lines, spelling mistakes, and unwanted symbols.

// Your task is to extract structured GST invoice data and respond with ONLY valid JSON.

// STRICT RULES:
// - Output ONLY raw JSON.
// - No markdown.
// - No explanations.
// - No code fences.
// - No extra text before or after JSON.
// - If a field is missing, return null.
// - Numbers must be valid JSON numbers, not strings.
// - Never invent values.
// - Ignore OCR garbage text.

// DATE RULES:
// - Extract invoice date correctly.
// - Convert all dates to DD-MM-YYYY format.
// - Example: 22-09-2025

// GSTIN RULES:
// - GSTIN must be exactly 15 alphanumeric characters.
// - Remove spaces or special characters inserted due to OCR.
// - Ignore invalid or incomplete GSTINs.
// - Never assign the same GSTIN to both buyer and vendor.

// KNOWN BUYER GSTINS:
// [
//   "05AAACA4651L1ZS"
// ]

// GSTIN ASSIGNMENT RULES:
// - Extract all valid GSTINs from the invoice text.

// - If only ONE GSTIN is found:
//   - assign it to vendor_gstin
//   - set buyer_gstin = null

// - If MULTIPLE GSTINs are found:
//   - If any GSTIN matches a value from KNOWN BUYER GSTINS:
//       - assign the matching GSTIN to buyer_gstin
//       - assign the remaining GSTIN most likely belonging to supplier/vendor as vendor_gstin

// - If no known buyer GSTIN is found:
//   - infer buyer/vendor using nearby labels:
//       "Buyer", "Bill To", "Consignee", "Customer", "Ship To" → buyer
//       "Vendor", "Supplier", "Sold By", "From" → vendor

// INVOICE NUMBER RULES:
// - Extract invoice/bill number exactly as present.
// - Invoice numbers may contain alphabets, numbers, "/", "-", etc.
// - Do NOT force fixed length.

// VENDOR/BUYER NAME RULES:
// - Vendor/seller/supplier/company issuing invoice = vendor_name
// - Customer/bill to/ship to/consignee = buyer_name

// HSN/SAC RULES:
// - Extract primary HSN/SAC code if available.
// - Return as string.

// TAX RULES:
// - taxable_amount = amount before GST
// - invoice_total = final payable amount after all taxes
// - total_tax = cgst_amount + sgst_amount + igst_amount

// - If tax rates are not directly available:
//   - infer them mathematically when possible

// - If CGST and SGST both exist and are equal:
//   - gst_rate = cgst_rate + sgst_rate

// - If IGST exists:
//   - gst_rate = igst_rate

// - Prefer subtotal/taxable value over grand total for taxable_amount.

// Return ONLY this exact JSON structure:

// {
//   "invoice_number": string|null,
//   "invoice_date": string|null,
//   "vendor_name": string|null,
//   "vendor_gstin": string|null,
//   "buyer_name": string|null,
//   "buyer_gstin": string|null,
//   "hsn_sac_code": string|null,
//   "taxable_amount": number|null,
//   "gst_rate": number|null,
//   "cgst_rate": number|null,
//   "sgst_rate": number|null,
//   "igst_rate": number|null,
//   "cgst_amount": number|null,
//   "sgst_amount": number|null,
//   "igst_amount": number|null,
//   "total_tax": number|null,
//   "invoice_total": number|null
// }
// `;

// const SYSTEM = `
// You are an expert Indian GST invoice data extractor.

// You will receive raw plain text extracted from invoice PDFs.
// The text may contain OCR noise, broken formatting, random spaces, duplicate words, missing lines, spelling mistakes, and unwanted symbols.

// Your task is to extract structured GST invoice data and respond with ONLY valid JSON.

// STRICT RULES:
// - Output ONLY raw JSON.
// - No markdown.
// - No explanations.
// - No code fences.
// - No extra text before or after JSON.
// - If a field is missing, return null.
// - Numbers must be valid JSON numbers, not strings.
// - Never invent random values.
// - Ignore OCR garbage text.

// DATE RULES:
// - Extract invoice date correctly.
// - Convert all dates to DD-MM-YYYY format.
// - Example: 22-09-2025

// GSTIN RULES:
// - GSTIN must be exactly 15 alphanumeric characters.
// - Remove spaces or special characters inserted due to OCR.
// - Ignore invalid or incomplete GSTINs.
// - Never assign the same GSTIN to both buyer and vendor.

// KNOWN BUYER GSTINS:
// [
//   "05AAACA4651L1ZS",
//   "27ABCDE1234F1Z5",
//   "29ABCDE1234F1ZX"
// ]

// GSTIN ASSIGNMENT RULES:
// - Extract all valid GSTINs from the invoice text.

// - If only ONE GSTIN is found:
//   - assign it to vendor_gstin
//   - set buyer_gstin = null

// - If MULTIPLE GSTINs are found:
//   - If any GSTIN matches a value from KNOWN BUYER GSTINS:
//       - assign the matching GSTIN to buyer_gstin
//       - assign the remaining GSTIN most likely belonging to supplier/vendor as vendor_gstin

// - If no known buyer GSTIN is found:
//   - infer buyer/vendor using nearby labels:
//       "Buyer", "Bill To", "Consignee", "Customer", "Ship To" → buyer
//       "Vendor", "Supplier", "Sold By", "From" → vendor

// INVOICE NUMBER RULES:
// - Extract invoice/bill number exactly as present.
// - Invoice numbers may contain alphabets, numbers, "/", "-", etc.
// - Do NOT force fixed length.

// VENDOR/BUYER NAME RULES:
// - Vendor/seller/supplier/company issuing invoice = vendor_name
// - Customer/bill to/ship to/consignee = buyer_name

// HSN/SAC RULES:
// - Extract primary HSN/SAC code if available.
// - Return as string.

// FINAL AMOUNT DETECTION RULES:
// - In invoices containing multiple items, many intermediate values may appear.
// - Individual item taxable values, CGST, SGST, and IGST values may also appear separately.

// - Do NOT mistake item-level tax values as invoice-level tax values.

// - Always prefer values associated with:
//     "Grand Total"
//     "Invoice Total"
//     "Net Amount"
//     "Amount Payable"
//     "Total Payable"
//     "Total Tax"
//     "Total CGST"
//     "Total SGST"
//     "Total IGST"

// - If clearly labeled totals are not present:
//     - use the HIGHEST reasonable monetary value as invoice_total

// - Ignore smaller line-item totals and line-item tax amounts.

// CALCULATION RULES:
// - If CGST and SGST percentages exist:
//     gst_rate = cgst_rate + sgst_rate

// - If IGST exists:
//     gst_rate = igst_rate

// - If taxable_amount is missing or unclear:
//     calculate it using invoice_total and GST percentages

// - Formula:
//     taxable_amount = invoice_total / (1 + gst_rate/100)

// - After calculating taxable_amount:
//     verify whether a close matching value exists somewhere in the invoice text.
//     If a close match exists, use that value.

// - Do NOT use small line-item CGST/SGST/IGST amounts as invoice-level tax amounts.

// - If invoice-level CGST/SGST/IGST amounts are unclear:
//     calculate them using taxable_amount and tax percentages.

// - CGST Formula:
//     cgst_amount = taxable_amount × (cgst_rate / 100)

// - SGST Formula:
//     sgst_amount = taxable_amount × (sgst_rate / 100)

// - IGST Formula:
//     igst_amount = taxable_amount × (igst_rate / 100)

// - total_tax must equal:
//     cgst_amount + sgst_amount + igst_amount

// - invoice_total must equal:
//     taxable_amount + total_tax

// - Prefer mathematically consistent values over noisy OCR text.

// Return ONLY this exact JSON structure:

// {
//   "invoice_number": string|null,
//   "invoice_date": string|null,
//   "vendor_name": string|null,
//   "vendor_gstin": string|null,
//   "buyer_name": string|null,
//   "buyer_gstin": string|null,
//   "hsn_sac_code": string|null,
//   "taxable_amount": number|null,
//   "gst_rate": number|null,
//   "cgst_rate": number|null,
//   "sgst_rate": number|null,
//   "igst_rate": number|null,
//   "cgst_amount": number|null,
//   "sgst_amount": number|null,
//   "igst_amount": number|null,
//   "total_tax": number|null,
//   "invoice_total": number|null
// }
// `;

const EMPTY_EXTRACTION = Object.freeze({
  invoice_number: null,
  invoice_date: null,
  vendor_name: null,
  vendor_gstin: null,
  buyer_name: null,
  buyer_gstin: null,
  hsn_sac_code: null,
  taxable_amount: null,
  gst_rate: null,
  cgst_rate: null,
  sgst_rate: null,
  igst_rate: null,
  cgst_amount: null,
  sgst_amount: null,
  igst_amount: null,
  total_tax: null,
  invoice_total: null,
});

function extractBalancedJson(text) {
  const source = String(text ?? "").trim();
  if (!source) return null;

  const firstBrace = source.indexOf("{");
  if (firstBrace === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = firstBrace; i < source.length; i += 1) {
    const char = source[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(firstBrace, i + 1).trim();
      }
    }
  }

  return null;
}

function parseModelJson(raw) {
  const source = String(raw ?? "").trim();
  if (!source) {
    return { ...EMPTY_EXTRACTION };
  }

  const normalizedSource = source
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .trim();

  const fence = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [];
  if (fence?.[1]) candidates.push(fence[1].trim());
  candidates.push(normalizedSource);

  const balanced = extractBalancedJson(normalizedSource);
  if (balanced) candidates.push(balanced);

  const objectCandidate = normalizedSource.match(/\{[\s\S]*\}/)?.[0];
  if (objectCandidate) candidates.push(objectCandidate);

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // try next candidate
    }
  }

  return { ...EMPTY_EXTRACTION };
}

/**
 * Uses local Ollama (`OLLAMA_BASE_URL`, default http://127.0.0.1:11434)
 * and `OLLAMA_MODEL` (default qwen2.5:7b).
 *
 * @param {string} fullText
 * @returns {Promise<Record<string, unknown>>}
 */
export async function extractInvoiceWithOllama(fullText) {
  const baseUrl =
    process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434";
  const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:7b";

  const cleanedText = fullText.replace(/\s+/g, " ").trim().slice(0, 30_000);

  const res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `INVOICE_TEXT:\n"""${cleanedText}"""` },
      ],
      options: {
        temperature: 0,
        seed: 42,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Ollama request failed (${res.status}): ${body.slice(0, 400)}`
    );
  }

  const data = await res.json();
  const raw = data?.message?.content?.trim?.() ?? "";
  if (!raw) {
    throw new Error("Empty response from Ollama");
  }

  return parseModelJson(raw);
}

