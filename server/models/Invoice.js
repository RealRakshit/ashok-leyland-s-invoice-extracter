import mongoose from "mongoose";

const invoiceSchema = new mongoose.Schema(
  {
    invoice_number: { type: String, default: null },
    invoice_date: { type: Date, default: null },
    vendor_name: { type: String, default: null },
    vendor_gstin: { type: String, default: null },
    buyer_name: { type: String, default: null },
    buyer_gstin: { type: String, default: null },
    hsn_sac_code: { type: String, default: null },
    taxable_amount: { type: Number, default: null },
    gst_rate: { type: Number, default: null },
    cgst_rate: { type: Number, default: null },
    sgst_rate: { type: Number, default: null },
    igst_rate: { type: Number, default: null },
    cgst_amount: { type: Number, default: null },
    sgst_amount: { type: Number, default: null },
    igst_amount: { type: Number, default: null },
    total_tax: { type: Number, default: null },
    invoice_total: { type: Number, default: null },
    extraction_source: {
      type: String,
      enum: ["embedded", "ocr", "embedded+ocr"],
      default: "embedded",
    },
    raw_text_preview: { type: String, default: "" },
  },
  { timestamps: true }
);

export const Invoice = mongoose.model("Invoice", invoiceSchema);
