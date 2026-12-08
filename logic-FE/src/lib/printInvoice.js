import QRCode from "qrcode";

/**
 * Prints a clean single-page A4 Tax Invoice using a hidden iframe
 * so the website navbar, footer, and dark backgrounds are excluded.
 * Embeds the live UPI Payment QR automatically when unpaid qrCodeData is provided.
 */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCurrencyINR(amount) {
  const numeric = Number(amount) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);
}

function formatDisplayDate(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export async function printTaxInvoice({
  invoiceNumber,
  orderNumber,
  status = "PAID",
  paidAt,
  paymentMethod = "ICICI Bank Payment Gateway",
  transactionId,
  subtotal,
  taxAmount,
  totalAmount,
  qrCodeData,
  items = [],
  customer = {},
}) {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const computedTotal = Number(totalAmount) || 0;
  const computedTax =
    taxAmount !== undefined && taxAmount !== null
      ? Number(taxAmount) || 0
      : Math.round((computedTotal - computedTotal / 1.18) * 100) / 100;
  const computedSubtotal =
    subtotal !== undefined && subtotal !== null
      ? Number(subtotal) || 0
      : Math.max(0, computedTotal - computedTax);

  const normalizedItems =
    Array.isArray(items) && items.length > 0
      ? items
      : [
          {
            name: "LogicLabz Enterprise Software License",
            price: computedSubtotal,
          },
        ];

  const rowsHtml = normalizedItems
    .map((item, idx) => {
      const name = item.item_name ?? item.name ?? "Software License Item";
      const price = item.unit_price ?? item.price ?? 0;
      return `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #64748b; width: 42px;">${idx + 1}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 500;">${escapeHtml(name)}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #0f172a; font-variant-numeric: tabular-nums;">${escapeHtml(formatCurrencyINR(price))}</td>
        </tr>`;
    })
    .join("");

  const isPaid = String(status).toUpperCase() === "PAID";
  let qrDataUrl = "";
  if (qrCodeData && !isPaid) {
    try {
      qrDataUrl = await QRCode.toDataURL(qrCodeData, {
        width: 240,
        margin: 1,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
    } catch {
      qrDataUrl = "";
    }
  }

  const qrBlockHtml = qrDataUrl
    ? `
      <div class="qr-box">
        <img src="${qrDataUrl}" alt="Scan to Pay UPI QR" width="116" height="116" />
        <div>
          <div class="section-label" style="color: #007AFF;">Scan to Pay via UPI</div>
          <div class="info-line">
            Scan with GPay, PhonePe, Paytm or any UPI app to pay the exact invoice amount:<br />
            <strong style="font-size: 14px; color: #0f172a;">${escapeHtml(formatCurrencyINR(computedTotal))}</strong><br />
            <span style="font-size: 11px; color: #64748b;">Ref: <span class="mono">${escapeHtml(orderNumber || invoiceNumber || "—")}</span></span>
          </div>
        </div>
      </div>`
    : "";

  const logoUrl = `${window.location.origin}/logo.png`;
  const customerName = customer.name || "Valued Customer";
  const companyName = customer.company_name || customer.companyName || "";
  const customerEmail = customer.email || "";
  const customerPhone = customer.phone || "";
  const customerGstin = customer.gstin || "";

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Tax Invoice - ${escapeHtml(invoiceNumber || "LogicLabz")}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet { max-width: 780px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding-bottom: 18px;
      border-bottom: 2px solid #0f172a;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { height: 42px; width: auto; object-fit: contain; }
    .company-meta { font-size: 12px; color: #475569; line-height: 1.5; margin-top: 6px; }
    .invoice-title { text-align: right; }
    .invoice-title h1 { margin: 0; font-size: 24px; letter-spacing: 0.04em; color: #007AFF; }
    .badge {
      display: inline-block;
      margin-top: 6px;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      border-radius: 999px;
      background: ${isPaid ? "#dcfce7" : "#fef3c7"};
      color: ${isPaid ? "#166534" : "#92400e"};
      border: 1px solid ${isPaid ? "#86efac" : "#fcd34d"};
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin: 22px 0;
      padding: 16px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
    }
    .section-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 6px;
    }
    .info-line { font-size: 12.5px; line-height: 1.6; color: #1e293b; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    thead th {
      background: #0f172a;
      color: #ffffff;
      text-align: left;
      padding: 10px 12px;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    thead th:last-child { text-align: right; }
    .bottom-row {
      display: flex;
      justify-content: ${qrDataUrl ? "space-between" : "flex-end"};
      align-items: flex-start;
      gap: 24px;
      margin-top: 18px;
    }
    .qr-box {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #f8fafc;
      max-width: 400px;
    }
    .qr-box img {
      display: block;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: #ffffff;
    }
    .totals { width: 290px; font-size: 13px; margin-left: auto; }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      color: #475569;
    }
    .grand-total {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      margin-top: 6px;
      border-top: 2px solid #0f172a;
      font-size: 16px;
      font-weight: 800;
      color: #007AFF;
    }
    .footer {
      margin-top: 32px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
      text-align: center;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">
          <img src="${escapeHtml(logoUrl)}" alt="LogicLabz" onerror="this.style.display='none'" />
        </div>
        <div class="company-meta">
          <strong>LogicLabz Software Solutions</strong><br />
          Kottayam, Kerala, India<br />
          hello@logiclabz.co.in • logiclabz.co.in
        </div>
      </div>
      <div class="invoice-title">
        <h1>TAX INVOICE</h1>
        <div class="badge">${escapeHtml(String(status).toUpperCase())}</div>
        <div class="company-meta" style="margin-top: 10px;">
          <div>Invoice No: <span class="mono">${escapeHtml(invoiceNumber || "—")}</span></div>
          <div>Order Ref: <span class="mono">${escapeHtml(orderNumber || "—")}</span></div>
          <div>Date: <strong>${escapeHtml(formatDisplayDate(paidAt))}</strong></div>
        </div>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="section-label">Billed To</div>
        <div class="info-line">
          <strong>${escapeHtml(customerName)}</strong><br />
          ${companyName ? `${escapeHtml(companyName)}<br />` : ""}
          ${customerEmail ? `${escapeHtml(customerEmail)}<br />` : ""}
          ${customerPhone ? `${escapeHtml(customerPhone)}<br />` : ""}
          ${customerGstin ? `GSTIN: <span class="mono">${escapeHtml(customerGstin)}</span>` : ""}
        </div>
      </div>
      <div>
        <div class="section-label">Payment Details</div>
        <div class="info-line">
          Method: <strong>${escapeHtml(paymentMethod)}</strong><br />
          ${transactionId ? `Transaction Ref: <span class="mono">${escapeHtml(transactionId)}</span><br />` : ""}
          Currency: <strong>INR (₹)</strong><br />
          Tax Rate: <strong>18% GST</strong>
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Description</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="bottom-row">
      ${qrBlockHtml}
      <div class="totals">
        <div class="total-row">
          <span>Subtotal</span>
          <span>${escapeHtml(formatCurrencyINR(computedSubtotal))}</span>
        </div>
        <div class="total-row">
          <span>GST (18%)</span>
          <span>${escapeHtml(formatCurrencyINR(computedTax))}</span>
        </div>
        <div class="grand-total">
          <span>${isPaid ? "Total Paid" : "Amount Due"}</span>
          <span>${escapeHtml(formatCurrencyINR(computedTotal))}</span>
        </div>
      </div>
    </div>

    <div class="footer">
      Thank you for choosing LogicLabz.<br />
      This is a computer-generated GST tax invoice and does not require a physical signature.
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => iframe.remove(), 60000);
    }
  };

  iframe.onload = () => setTimeout(triggerPrint, 150);
  setTimeout(triggerPrint, 500);
}
