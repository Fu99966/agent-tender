import crypto from "node:crypto";

export function decodePaymentNeeded(header) {
  if (!header || header.length > 16_384) throw new Error("missing_payment_needed");
  let invoice;
  try { invoice = JSON.parse(Buffer.from(header, "base64url").toString("utf8")); }
  catch { throw new Error("invalid_payment_needed"); }
  if (!invoice?.protocol || !invoice?.method) throw new Error("invalid_payment_needed");
  return invoice;
}

export function checkInvoice(invoice, quote, now = Date.now()) {
  const protocol = invoice.protocol;
  const method = invoice.method;
  if (!/^\d{1,4}\.\d{2}$/.test(String(protocol.amount))) throw new Error("invalid_payment_amount");
  const [yuan, fen] = String(protocol.amount).split(".").map(Number);
  const amountFen = yuan * 100 + fen;
  if (!Number.isSafeInteger(amountFen) || amountFen !== quote.priceFen) throw new Error("invoice_amount_mismatch");
  if (protocol.currency !== "CNY") throw new Error("invoice_currency_mismatch");
  if (String(method.seller_id) !== String(quote.sellerId) ||
      String(protocol.seller_unique_id) !== String(quote.sellerId)) throw new Error("invoice_seller_mismatch");
  if (String(method.service_id) !== String(quote.serviceId)) throw new Error("invoice_service_mismatch");
  if (String(protocol.resource_id) !== String(quote.resourceId)) throw new Error("invoice_resource_mismatch");
  if (!protocol.out_trade_no || !protocol.seller_signature || protocol.seller_sign_type !== "RSA2") {
    throw new Error("invalid_payment_needed");
  }
  if (!Number.isFinite(Date.parse(protocol.pay_before)) || Date.parse(protocol.pay_before) <= now) {
    throw new Error("invoice_expired");
  }
  return {
    orderNo: String(protocol.out_trade_no),
    resourceId: String(protocol.resource_id),
    sellerId: String(method.seller_id),
    serviceId: String(method.service_id),
    amountFen,
    expiresAt: String(protocol.pay_before),
    goodsName: String(method.goods_name ?? ""),
  };
}

export function canonicalQuote(quote) {
  return JSON.stringify({
    supplierId: quote.supplierId,
    sellerId: quote.sellerId,
    serviceId: quote.serviceId,
    resourceId: quote.resourceId,
    priceFen: quote.priceFen,
    deliveryMinutes: quote.deliveryMinutes,
    expiresAt: quote.expiresAt,
    available: quote.available,
  });
}

export function verifyQuoteSignature(quote, publicKey) {
  if (!quote.signature || !publicKey) return false;
  try {
    return crypto.verify(null, Buffer.from(canonicalQuote(quote)), publicKey, Buffer.from(quote.signature, "base64"));
  } catch { return false; }
}

export function safeReport(value) {
  const report = value?.report ?? value;
  if (!report || typeof report !== "object") throw new Error("invalid_report");
  const title = String(report.title ?? "").trim();
  const summary = String(report.summary ?? "").trim();
  if (!title || !summary || title.length > 200 || summary.length > 5000) throw new Error("invalid_report");
  const findings = Array.isArray(report.findings) ? report.findings.slice(0, 12).map((item) => String(item).slice(0, 1000)) : [];
  const sources = Array.isArray(report.sources) ? report.sources.slice(0, 20).flatMap((item) => {
    try {
      const url = new URL(item.url);
      if (!["https:", "http:"].includes(url.protocol)) return [];
      return [{ title: String(item.title ?? url.hostname).slice(0, 160), url: url.toString(), accessedAt: item.accessedAt ?? null }];
    } catch { return []; }
  }) : [];
  if (sources.length === 0) throw new Error("report_sources_missing");
  return { title, summary, findings, sources };
}

export function reportHash(report) {
  return `sha256:${crypto.createHash("sha256").update(JSON.stringify(report)).digest("hex")}`;
}
