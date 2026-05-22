import { useCallback, useEffect, useState } from "react";
import "./App.css";

const API = "/api";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatMoney(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function App() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [invoices, setInvoices] = useState([]);

  const loadInvoices = useCallback(async () => {
    const res = await fetch(`${API}/invoices`);
    if (!res.ok) throw new Error("Failed to load invoices");
    const data = await res.json();
    setInvoices(data.invoices || []);
  }, []);

  useEffect(() => {
    loadInvoices().catch((e) => setError(e.message));
  }, [loadInvoices]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!file) {
      setError("Choose a PDF file first.");
      return;
    }
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("pdf", file);
      const res = await fetch(`${API}/invoices/upload`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Upload failed (${res.status})`);
      }
      setMessage("Invoice processed and saved.");
      setFile(null);
      e.target.reset();
      await loadInvoices();
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="hero">
        <p className="eyebrow">MERN · Groq · MongoDB</p>
        <h1>Invoice PDF extractor</h1>
        <p className="lede">
          Upload a GST invoice PDF. Embedded text is read first; scanned PDFs
          fall back to OCR. A Groq-hosted model parses fields and stores them in
          MongoDB.
        </p>
      </header>

      <section className="card upload-card">
        <h2>Upload PDF</h2>
        <form onSubmit={handleSubmit} className="upload-form">
          <label className="file-label">
            <input
              type="file"
              accept="application/pdf"
              onChange={(ev) => setFile(ev.target.files?.[0] || null)}
              disabled={loading}
            />
            <span className="file-pill">
              {file ? file.name : "Select invoice.pdf"}
            </span>
          </label>
          <button type="submit" className="btn primary" disabled={loading}>
            {loading ? "Processing…" : "Extract & save"}
          </button>
        </form>
        {message && <p className="banner success">{message}</p>}
        {error && <p className="banner error">{error}</p>}
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Saved invoices</h2>
          <button
            type="button"
            className="btn ghost"
            onClick={() => loadInvoices().catch((e) => setError(e.message))}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        {invoices.length === 0 ? (
          <p className="muted">No invoices yet. Upload one above.</p>
        ) : (
          <div className="table-wrap">
            <table className="invoice-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th>Vendor</th>
                  <th>Buyer</th>
                  <th>Total</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id}>
                    <td className="mono small">{inv._id?.slice(-6)}</td>
                    <td>{inv.invoice_number || "—"}</td>
                    <td>{formatDate(inv.invoice_date)}</td>
                    <td className="clamp">{inv.vendor_name || "—"}</td>
                    <td className="clamp">{inv.buyer_name || "—"}</td>
                    <td className="num">{formatMoney(inv.invoice_total)}</td>
                    <td>
                      <span className="tag">{inv.extraction_source}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {invoices.length > 0 && (
        <section className="card detail-card">
          <h2>Latest record (full fields)</h2>
          <InvoiceDetail invoice={invoices[0]} />
        </section>
      )}
    </div>
  );
}

function InvoiceDetail({ invoice }) {
  if (!invoice) return null;
  const rows = [
    ["invoice_number", invoice.invoice_number],
    ["invoice_date", formatDate(invoice.invoice_date)],
    ["vendor_name", invoice.vendor_name],
    ["vendor_gstin", invoice.vendor_gstin],
    ["buyer_name", invoice.buyer_name],
    ["buyer_gstin", invoice.buyer_gstin],
    ["hsn_sac_code", invoice.hsn_sac_code],
    ["taxable_amount", formatMoney(invoice.taxable_amount)],
    ["gst_rate", invoice.gst_rate],
    ["cgst_rate", invoice.cgst_rate],
    ["sgst_rate", invoice.sgst_rate],
    ["igst_rate", invoice.igst_rate],
    ["cgst_amount", formatMoney(invoice.cgst_amount)],
    ["sgst_amount", formatMoney(invoice.sgst_amount)],
    ["igst_amount", formatMoney(invoice.igst_amount)],
    ["total_tax", formatMoney(invoice.total_tax)],
    ["invoice_total", formatMoney(invoice.invoice_total)],
    ["extraction_source", invoice.extraction_source],
  ];
  return (
    <dl className="grid-dl">
      {rows.map(([k, v]) => (
        <div key={k} className="grid-dl-row">
          <dt>{k}</dt>
          <dd>{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
