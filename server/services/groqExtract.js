import OpenAI from "openai";

const SYSTEM = `You are an invoice data extractor for Indian GST invoices.
Given the full plain text of an invoice PDF (possibly noisy from OCR), extract fields and respond with ONLY valid JSON (no markdown, no code fences, no text before or after the JSON object).
Use null for any field you cannot determine with reasonable confidence.
Dates must be date strings YYYY-MM-DD or null.
Numbers must be JSON numbers, not strings.
GSTIN values are 15-character alphanumeric when present.
invoice_number values are 16-character alphanumeric when present it should ony contain numbers and alphabets
also try to extract cgst, sgst rate and amount correctly if rate not given then try to extract it from the taxable amount and total tax amount for cgst sgst and total tax

JSON shape (exact keys):
{
  "invoice_number": string|null,
  "invoice_date": string|null,
  "vendor_name": string|null,
  "vendor_gstin": string|null,
  "buyer_name": string|null,
  "buyer_gstin": string|null,
  "hsn_sac_code": string|null,
  "taxable_amount": number|null,
  "gst_rate": number|null,
  "cgst_rate": number|null,
  "sgst_rate": number|null,
  "igst_rate": number|null,
  "cgst_amount": number|null,
  "sgst_amount": number|null,
  "igst_amount": number|null,
  "total_tax": number|null,
  "invoice_total": number|null
}`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
 * @param {string} fullText
 * @returns {Promise<Record<string, unknown>>}
 */
export async function extractInvoiceWithGroq(fullText) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY");
  }

  const client = new OpenAI({
    apiKey,
    baseURL: "https://api.groq.com/openai/v1",
  });

  const model =
    process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b";

  const cleanedText = fullText
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 30_000);

  const userContent = `INVOICE_TEXT:\n"""${cleanedText}"""`;

  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userContent },
        ],
        temperature: 0.1,
        max_tokens: 4096,
      });

      const raw = completion.choices[0]?.message?.content?.trim() ?? "";
      if (!raw) {
        throw new Error("Empty response from Groq");
      }

      return parseModelJson(raw);
    } catch (err) {
      lastError = err;
      const msg = String(err?.message ?? err);
      const status = err?.status;
      const rateLimited =
        status === 429 ||
        msg.includes("429") ||
        /rate limit|too many requests/i.test(msg);

      if (rateLimited && attempt < 3) {
        await sleep(2000 * attempt);
        continue;
      }

      throw err;
    }
  }

  throw lastError ?? new Error("Groq extraction failed");
}
