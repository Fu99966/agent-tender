import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTenderStore, tokenHash } from "./tenderStore.js";
import { checkInvoice, decodePaymentNeeded, reportHash, safeReport, verifyQuoteSignature } from "./paymentProtocol.js";
import { DEFAULT_WEIGHTS, DEMO_SUPPLIERS, SAMPLE_TASK, demoQuotes, demoReport, event, scoreQuotes, validateTask } from "../shared/tender.js";

const mode = process.env.PAYMENT_MODE || "demo";
if (!["demo", "sandbox", "live"].includes(mode)) throw new Error("PAYMENT_MODE must be demo, sandbox, or live");
const port = Number(process.env.PORT || 8787);
const origin = process.env.CORS_ORIGIN?.split(",").map((item) => item.trim()).filter(Boolean) || false;

function loadSuppliers() {
  if (mode === "demo") return DEMO_SUPPLIERS.map((item) => ({ ...item }));
  const entries = JSON.parse(process.env.SUPPLIERS_JSON || "[]");
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("SUPPLIERS_JSON is required outside demo mode");
  const sellers = new Set();
  for (const item of entries) {
    if (![item.id, item.name, item.sellerId, item.serviceId, item.quoteUrl, item.deliverUrl, item.quotePublicKey].every(Boolean)) {
      throw new Error("Every supplier needs id, name, sellerId, serviceId, quoteUrl, deliverUrl, and quotePublicKey");
    }
    if (sellers.has(item.sellerId)) throw new Error("Suppliers must have distinct sellerId values");
    sellers.add(item.sellerId);
    for (const url of [item.quoteUrl, item.deliverUrl]) if (new URL(url).protocol !== "https:") throw new Error("Supplier URLs must use HTTPS");
  }
  return entries.map((item) => ({ ...item, mode }));
}

const suppliers = loadSuppliers();
const publicSupplier = (supplier) => ({
  id: supplier.id, name: supplier.name, sellerId: supplier.sellerId,
  serviceId: supplier.serviceId, mode: supplier.mode,
});
const visibleTender = ({ tokenHash: _tokenHash, ...safe }) => safe;
const yuan = (fen) => (fen / 100).toFixed(2);

function fail(status, code) {
  const error = new Error(code);
  error.status = status;
  throw error;
}

async function supplierRequest(url, body, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    return await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
}

function supplierBody(tender) {
  return { tenderId: tender.id, quoteId: tender.award?.quoteId, company: tender.company, question: tender.question };
}

function demoInvoice(tender, quote) {
  const bill = {
    protocol: {
      out_trade_no: `DEMO_${tender.id.replaceAll("-", "").slice(0, 20)}_${quote.supplierId}`,
      amount: yuan(quote.priceFen), currency: "CNY", resource_id: quote.resourceId,
      pay_before: new Date(Date.now() + 10 * 60_000).toISOString(),
      seller_signature: "DEMO_ONLY_NOT_RSA2", seller_sign_type: "RSA2", seller_unique_id: quote.sellerId,
    },
    method: { seller_name: quote.supplierName, seller_id: quote.sellerId,
      seller_app_id: "demo_app", goods_name: "企业公开信息研究（演示）", service_id: quote.serviceId,
      seller_unique_id_key: "seller_id" },
  };
  return Buffer.from(JSON.stringify(bill)).toString("base64url");
}

async function collectLiveQuotes(tender) {
  return Promise.all(suppliers.map(async (supplier) => {
    try {
      const response = await supplierRequest(supplier.quoteUrl, {
        tenderId: tender.id, company: tender.company, question: tender.question,
      });
      if (!response.ok) throw new Error("supplier_unavailable");
      const offered = await response.json();
      const quote = {
        id: `${tender.id}_${supplier.id}`, supplierId: supplier.id, supplierName: supplier.name,
        sellerId: String(offered.sellerId), serviceId: String(offered.serviceId),
        resourceId: String(offered.resourceId), priceFen: Number(offered.priceFen),
        deliveryMinutes: Number(offered.deliveryMinutes), reputation: null,
        mode, available: offered.available === true, expiresAt: offered.expiresAt,
        signature: offered.signature,
      };
      if (quote.sellerId !== supplier.sellerId || quote.serviceId !== supplier.serviceId ||
          !Number.isSafeInteger(quote.priceFen) || quote.priceFen <= 0 ||
          !verifyQuoteSignature(quote, supplier.quotePublicKey)) throw new Error("invalid_supplier_quote");
      return quote;
    } catch {
      return { id: `${tender.id}_${supplier.id}`, supplierId: supplier.id, supplierName: supplier.name,
        sellerId: supplier.sellerId, serviceId: supplier.serviceId, priceFen: 0,
        deliveryMinutes: 0, reputation: null, mode, available: false, expiresAt: new Date(0).toISOString() };
    }
  }));
}

export async function createApp(options = {}) {
  const store = options.store || await createTenderStore();
  const app = express();
  const demoTokens = new Map();
  app.use(cors({ origin, allowedHeaders: ["Content-Type", "X-Tender-Token", "Idempotency-Key", "Payment-Proof"] }));
  app.use(express.json({ limit: "32kb" }));
  app.disable("x-powered-by");

  async function owned(req) {
    const tender = await store.get(req.params.id);
    if (!tender) fail(404, "tender_not_found");
    const supplied = tokenHash(String(req.get("X-Tender-Token") || ""));
    if (!crypto.timingSafeEqual(Buffer.from(tender.tokenHash, "hex"), Buffer.from(supplied, "hex"))) fail(403, "forbidden");
    return tender;
  }

  app.get("/api/health", (_req, res) => res.json({ ok: true, mode, durable: store.durable }));
  app.get("/api/bootstrap", (_req, res) => res.json({ mode, suppliers: suppliers.map(publicSupplier), sample: SAMPLE_TASK, defaultWeights: DEFAULT_WEIGHTS, durable: store.durable }));

  function deliverDemo(tender, quote, encodedProof) {
    if (!encodedProof) return { status: 402, header: demoInvoice(tender, quote) };
    let supplied;
    try { supplied = JSON.parse(Buffer.from(encodedProof, "base64url").toString("utf8")); }
    catch { return { status: 402, header: demoInvoice(tender, quote) }; }
    const record = demoTokens.get(supplied.token);
    if (!record || record.used || record.tenderId !== tender.id || record.quoteId !== quote.id) {
      return { status: 402, header: demoInvoice(tender, quote) };
    }
    record.used = true;
    const supplier = suppliers.find((item) => item.id === quote.supplierId);
    return { status: 200, body: { report: demoReport(tender, supplier),
      payment: { simulated: true, orderNo: tender.payment?.orderNo,
        reference: `DEMO-${tender.id.slice(0, 8)}` } } };
  }

  app.post("/demo-suppliers/:supplierId/deliver", async (req, res, next) => {
    try {
      if (mode !== "demo") fail(404, "not_found");
      const tender = await store.get(String(req.body?.tenderId || ""));
      const quote = tender?.quotes.find((item) => item.supplierId === req.params.supplierId);
      if (!quote) fail(404, "quote_not_found");
      const result = deliverDemo(tender, quote, req.get("Payment-Proof"));
      if (result.status === 402) return res.status(402).set("Payment-Needed", result.header).json({ error: "payment_needed", simulated: true });
      res.json(result.body);
    } catch (error) { next(error); }
  });

  app.post("/api/tenders", async (req, res, next) => {
    try {
      const task = validateTask(req.body);
      const ownerToken = String(req.get("X-Tender-Token") || "");
      if (ownerToken.length < 32 || ownerToken.length > 256) fail(400, "invalid_owner_token");
      const idempotencyKey = String(req.get("Idempotency-Key") || "");
      if (idempotencyKey && (idempotencyKey.length < 8 || idempotencyKey.length > 128)) fail(400, "invalid_idempotency_key");
      const now = new Date().toISOString();
      const tender = event({ id: crypto.randomUUID(), ...task, status: "created", mode,
        tokenHash: tokenHash(ownerToken), quotes: [], ranked: [], award: null, payment: null,
        report: null, events: [], createdAt: now, updatedAt: now }, "tender_created", { budgetFen: task.budgetFen });
      const saved = await store.create(tender, idempotencyKey || null);
      if (saved.tokenHash !== tokenHash(ownerToken)) fail(409, "idempotency_key_in_use");
      res.status(201).json(visibleTender(saved));
    } catch (error) { next(error); }
  });

  app.get("/api/tenders/:id", async (req, res, next) => {
    try { res.json(visibleTender(await owned(req))); } catch (error) { next(error); }
  });
  app.get("/api/tenders/:id/events", async (req, res, next) => {
    try { res.json({ events: (await owned(req)).events }); } catch (error) { next(error); }
  });

  app.post("/api/tenders/:id/collect-quotes", async (req, res, next) => {
    try {
      const tender = await owned(req);
      if (tender.status !== "created" && tender.status !== "quotes_received") fail(409, "invalid_state");
      if (tender.status === "quotes_received") return res.json(visibleTender(tender));
      const quotes = mode === "demo" ? demoQuotes(tender, suppliers).map((quote) => ({ ...quote, resourceId: `demo_${tender.id}_${quote.supplierId}` })) : await collectLiveQuotes(tender);
      const updated = await store.update(tender.id, (current) => {
        if (current.status !== "created") return current;
        current.quotes = quotes;
        current.ranked = scoreQuotes(quotes, current.budgetFen, current.weights);
        current.status = "quotes_received";
        return event(current, "quotes_collected", { received: quotes.filter((quote) => quote.available).length, eligible: current.ranked.length });
      });
      res.json(visibleTender(updated));
    } catch (error) { next(error); }
  });

  app.post("/api/tenders/:id/award", async (req, res, next) => {
    try {
      await owned(req);
      const updated = await store.update(req.params.id, (current) => {
        if (current.status === "awarded" || current.status === "awaiting_confirmation" || current.status === "completed") return current;
        if (current.status !== "quotes_received") fail(409, "invalid_state");
        current.ranked = scoreQuotes(current.quotes, current.budgetFen, current.weights);
        if (current.ranked.length === 0) fail(422, "no_eligible_quote");
        const winner = current.ranked[0];
        current.award = { quoteId: winner.id, supplierId: winner.supplierId, sellerId: winner.sellerId,
          priceFen: winner.priceFen, selectedAt: new Date().toISOString() };
        current.status = "awarded";
        return event(current, "supplier_awarded", { supplierId: winner.supplierId, priceFen: winner.priceFen, score: winner.score });
      });
      res.json(visibleTender(updated));
    } catch (error) { next(error); }
  });

  app.post("/api/tenders/:id/cancel", async (req, res, next) => {
    try {
      await owned(req);
      const updated = await store.update(req.params.id, (current) => {
        if (current.status === "cancelled") return current;
        if (!["created", "quotes_received", "awarded"].includes(current.status)) fail(409, "payment_may_be_in_progress");
        current.status = "cancelled";
        return event(current, "tender_cancelled");
      });
      res.json(visibleTender(updated));
    } catch (error) { next(error); }
  });

  app.post("/api/tenders/:id/prepare-payment", async (req, res, next) => {
    try {
      const tender = await owned(req);
      if (tender.status === "awaiting_confirmation") return res.json(visibleTender(tender));
      if (tender.status !== "awarded") fail(409, "invalid_state");
      const quote = tender.quotes.find((item) => item.id === tender.award.quoteId);
      const supplier = suppliers.find((item) => item.id === quote.supplierId);
      let header;
      if (mode === "demo") header = demoInvoice(tender, quote);
      else {
        const response = await supplierRequest(supplier.deliverUrl, supplierBody(tender));
        if (response.status !== 402) fail(502, "supplier_did_not_request_payment");
        header = response.headers.get("Payment-Needed");
      }
      let invoice;
      try { invoice = checkInvoice(decodePaymentNeeded(header), quote); }
      catch { fail(502, "supplier_invoice_invalid"); }
      const updated = await store.update(tender.id, (current) => {
        if (current.status !== "awarded") return current;
        current.payment = { ...invoice, protocol: "alipay-machine-pay", mode,
          paymentNeeded: header, status: "awaiting_confirmation", simulated: mode === "demo" };
        current.status = "awaiting_confirmation";
        return event(current, "payment_requested", { orderNo: invoice.orderNo, amountFen: invoice.amountFen, simulated: mode === "demo" });
      });
      res.json(visibleTender(updated));
    } catch (error) { next(error); }
  });

  app.post("/api/tenders/:id/demo-pay", async (req, res, next) => {
    try {
      if (mode !== "demo") fail(404, "not_found");
      const tender = await owned(req);
      if (tender.status === "completed") return res.json(visibleTender(tender));
      if (tender.status !== "awaiting_confirmation") fail(409, "invalid_state");
      if (Date.parse(tender.payment.expiresAt) <= Date.now()) fail(409, "invoice_expired");
      const quote = tender.quotes.find((item) => item.id === tender.award.quoteId);
      const token = crypto.randomBytes(24).toString("base64url");
      demoTokens.set(token, { tenderId: tender.id, quoteId: quote.id, used: false });
      const proof = Buffer.from(JSON.stringify({ token })).toString("base64url");
      const delivery = deliverDemo(tender, quote, proof);
      if (delivery.status !== 200) fail(500, "demo_delivery_failed");
      demoTokens.delete(token);
      const report = safeReport(delivery.body);
      const updated = await store.update(tender.id, (current) => {
        if (current.status !== "awaiting_confirmation") return current;
        current.report = report;
        current.payment = { ...current.payment, status: "simulated", reference: `DEMO-${tender.id.slice(0, 8)}`, paymentNeeded: null };
        current.reportHash = reportHash(report);
        current.status = "completed";
        event(current, "demo_payment_simulated", { amountFen: quote.priceFen });
        return event(current, "report_delivered", { hash: current.reportHash, simulated: true });
      });
      res.json(visibleTender(updated));
    } catch (error) { next(error); }
  });

  app.post("/api/tenders/:id/evidence", async (req, res, next) => {
    try {
      if (mode === "demo") fail(409, "demo_has_no_real_payment");
      const tender = await owned(req);
      if (tender.status === "completed") return res.json(visibleTender(tender));
      if (tender.status !== "awaiting_confirmation") fail(409, "invalid_state");
      const proof = String(req.get("Payment-Proof") || "");
      if (!proof || proof.length > 8192) fail(400, "invalid_payment_proof");
      const quote = tender.quotes.find((item) => item.id === tender.award.quoteId);
      const supplier = suppliers.find((item) => item.id === quote.supplierId);
      const response = await supplierRequest(supplier.deliverUrl, supplierBody(tender), { "Payment-Proof": proof });
      if (!response.ok) fail(502, "supplier_delivery_failed");
      const body = await response.json();
      if (body.payment?.verified !== true || body.payment?.orderNo !== tender.payment.orderNo ||
          body.payment?.resourceId !== tender.payment.resourceId ||
          body.payment?.amountFen !== tender.payment.amountFen || !body.payment?.tradeNo) fail(502, "supplier_payment_evidence_invalid");
      const report = safeReport(body);
      const updated = await store.update(tender.id, (current) => {
        if (current.status !== "awaiting_confirmation") return current;
        current.report = report;
        current.reportHash = reportHash(report);
        current.payment = { ...current.payment, status: "merchant_verified", reference: String(body.payment.tradeNo),
          fulfillmentStatus: body.payment.fulfillmentStatus || "pending", paymentNeeded: null };
        current.status = "completed";
        event(current, "payment_verified_by_merchant", { tradeNo: current.payment.reference, amountFen: current.payment.amountFen });
        return event(current, "report_delivered", { hash: current.reportHash, simulated: false });
      });
      res.json(visibleTender(updated));
    } catch (error) { next(error); }
  });

  app.use((error, _req, res, _next) => {
    const status = error.status || (["invalid_task", "invalid_budget", "invalid_weights"].includes(error.message) ? 400 : 500);
    if (status >= 500) console.error(error.message);
    res.status(status).json({ error: status >= 500 ? "server_error" : error.message });
  });

  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
  app.use(express.static(dist));
  app.get("*splat", (_req, res) => res.sendFile(path.join(dist, "index.html")));
  return { app, store };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createApp().then(({ app }) => app.listen(port, () => console.log(`Agent Tender 2.0 API on http://localhost:${port} (${mode})`))).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
