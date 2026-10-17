import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Pool } from "pg";
import { AlipaySdk } from "alipay-sdk";
import { canonicalQuote, safeReport } from "../server/paymentProtocol.js";

const env = process.env;
const required = ["MERCHANT_ID", "MERCHANT_NAME", "SELLER_ID", "SERVICE_ID", "ALIPAY_APP_ID",
  "ALIPAY_PRIVATE_KEY", "ALIPAY_PUBLIC_KEY", "QUOTE_PRIVATE_KEY", "DATABASE_URL", "REPORT_API_URL"];
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const missing = required.filter((key) => !env[key]);
  if (missing.length) throw new Error(`Missing merchant settings: ${missing.join(", ")}`);
}

function amount(fen) { return (fen / 100).toFixed(2); }
function normalizeKey(key) { return key?.replaceAll("\\n", "\n"); }
function resourceId(tenderId) {
  return `res_${crypto.createHash("sha256").update(`${env.MERCHANT_ID}:${tenderId}`).digest("hex").slice(0, 24)}`;
}
function orderNo(resource) { return `AT_${resource.slice(4)}`; }

export function createInvoice(order) {
  const fields = {
    amount: amount(order.priceFen), currency: "CNY", goods_name: "企业公开信息研究",
    out_trade_no: order.orderNo, pay_before: order.expiresAt, resource_id: order.resourceId,
    seller_id: env.SELLER_ID, service_id: env.SERVICE_ID,
  };
  const payload = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join("&");
  const signature = crypto.sign("RSA-SHA256", Buffer.from(payload, "utf8"), normalizeKey(env.ALIPAY_PRIVATE_KEY)).toString("base64");
  return Buffer.from(JSON.stringify({
    protocol: { out_trade_no: fields.out_trade_no, amount: fields.amount, currency: fields.currency,
      resource_id: fields.resource_id, pay_before: fields.pay_before, seller_signature: signature,
      seller_sign_type: "RSA2", seller_unique_id: env.SELLER_ID },
    method: { seller_name: env.MERCHANT_NAME, seller_id: env.SELLER_ID,
      seller_app_id: env.ALIPAY_APP_ID, goods_name: fields.goods_name,
      seller_unique_id_key: "seller_id", service_id: env.SERVICE_ID },
  })).toString("base64url");
}

export function decodeProof(header) {
  if (!header || header.length > 8192) throw new Error("invalid_proof");
  const value = JSON.parse(Buffer.from(header, "base64url").toString("utf8"));
  const tradeNo = String(value?.protocol?.trade_no || "");
  const proof = String(value?.protocol?.payment_proof || "");
  const clientSession = String(value?.method?.client_session || "");
  if (!tradeNo || !proof || clientSession.length > 1024) throw new Error("invalid_proof");
  return { tradeNo, proof, clientSession };
}

export function verifyPaymentFields(response, order, tradeNo) {
  const value = response?.alipay_aipay_agent_payment_verify_response || response;
  if (String(value?.code) !== "10000" || value?.active !== true ||
      String(value?.trade_no ?? value?.tradeNo) !== tradeNo ||
      String(value?.out_trade_no ?? value?.outTradeNo) !== order.orderNo ||
      String(value?.resource_id ?? value?.resourceId) !== order.resourceId ||
      Number(value?.amount) !== Number(amount(order.priceFen))) throw new Error("payment_not_verified");
  return value;
}

export async function createMerchantApp({ pool, sdk, reportFetch = fetch } = {}) {
  const database = pool || new Pool({ connectionString: env.DATABASE_URL });
  const alipay = sdk || new AlipaySdk({ appId: env.ALIPAY_APP_ID, privateKey: normalizeKey(env.ALIPAY_PRIVATE_KEY),
    alipayPublicKey: normalizeKey(env.ALIPAY_PUBLIC_KEY), keyType: "PKCS8",
    gateway: env.ALIPAY_GATEWAY || "https://openapi.alipay.com/gateway.do" });
  await database.query(`CREATE TABLE IF NOT EXISTS merchant_orders (
    resource_id TEXT PRIMARY KEY, order_no TEXT UNIQUE NOT NULL, trade_no TEXT UNIQUE,
    tender_id TEXT NOT NULL, company TEXT NOT NULL, question TEXT NOT NULL,
    price_fen INTEGER NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
    report JSONB, fulfillment_status TEXT NOT NULL DEFAULT 'pending'
  )`);
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));
  app.get("/capabilities", (_req, res) => res.json({ id: env.MERCHANT_ID, name: env.MERCHANT_NAME,
    sellerId: env.SELLER_ID, serviceId: env.SERVICE_ID, category: "public-company-research",
    currency: "CNY", priceFen: Number(env.PRICE_FEN), mode: env.MERCHANT_MODE || "live" }));
  app.post("/quote", (req, res) => {
    const { tenderId, company, question } = req.body || {};
    if (![tenderId, company, question].every((item) => typeof item === "string" && item.length > 1)) return res.status(400).json({ error: "invalid_task" });
    const priceFen = Number(env.PRICE_FEN);
    if (!Number.isSafeInteger(priceFen) || priceFen < 1) return res.status(503).json({ error: "invalid_price" });
    const quote = { supplierId: env.MERCHANT_ID, sellerId: env.SELLER_ID, serviceId: env.SERVICE_ID,
      resourceId: resourceId(tenderId), priceFen, deliveryMinutes: Number(env.DELIVERY_MINUTES || 10),
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), available: true };
    const signature = crypto.sign(null, Buffer.from(canonicalQuote(quote)), normalizeKey(env.QUOTE_PRIVATE_KEY)).toString("base64");
    res.json({ ...quote, signature });
  });
  app.post("/deliver", async (req, res) => {
    try {
      const { tenderId, company, question } = req.body || {};
      if (![tenderId, company, question].every((item) => typeof item === "string" && item.length > 1)) return res.status(400).json({ error: "invalid_task" });
      const id = resourceId(tenderId);
      const priceFen = Number(env.PRICE_FEN);
      const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
      await database.query(`INSERT INTO merchant_orders (resource_id, order_no, tender_id, company, question, price_fen, expires_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (resource_id) DO NOTHING`,
      [id, orderNo(id), tenderId, company, question, priceFen, expiresAt]);
      const result = await database.query("SELECT * FROM merchant_orders WHERE resource_id = $1", [id]);
      const row = result.rows[0];
      if (row.company !== company || row.question !== question) return res.status(409).json({ error: "request_changed" });
      const order = { orderNo: row.order_no, resourceId: id, priceFen: row.price_fen, expiresAt: row.expires_at.toISOString() };
      const invoice = createInvoice(order);
      const payRequired = () => res.status(402).set("Payment-Needed", invoice).json({ error: "payment_needed", resourceId: id });
      if (!req.get("Payment-Proof")) return payRequired();
      let proof;
      try { proof = decodeProof(req.get("Payment-Proof")); } catch { return payRequired(); }
      if (row.trade_no && row.trade_no !== proof.tradeNo) return payRequired();
      const verification = await alipay.exec("alipay.aipay.agent.payment.verify", { bizContent: {
        trade_no: proof.tradeNo, payment_proof: proof.proof, client_session: proof.clientSession,
      } }, { validateSign: true });
      try { verifyPaymentFields(verification, order, proof.tradeNo); } catch { return payRequired(); }
      let report = row.report;
      if (!report) {
        const response = await reportFetch(env.REPORT_API_URL, { method: "POST", headers: {
          "Content-Type": "application/json", "Authorization": `Bearer ${env.REPORT_API_TOKEN || ""}` },
          body: JSON.stringify({ tenderId, company, question }) });
        if (!response.ok) throw new Error("report_service_failed");
        report = safeReport(await response.json());
      }
      const saved = await database.query(`UPDATE merchant_orders SET trade_no = $2, report = $3
        WHERE resource_id = $1 AND (trade_no IS NULL OR trade_no = $2) RETURNING *`, [id, proof.tradeNo, report]);
      if (!saved.rows[0]) return payRequired();
      let fulfillmentStatus = saved.rows[0].fulfillment_status;
      if (fulfillmentStatus !== "confirmed") {
        try {
          const confirmation = await alipay.exec("alipay.aipay.agent.fulfillment.confirm", {
            bizContent: { trade_no: proof.tradeNo },
          }, { validateSign: true });
          const value = confirmation?.alipay_aipay_agent_fulfillment_confirm_response || confirmation;
          if (String(value?.code) === "10000") {
            fulfillmentStatus = "confirmed";
            await database.query("UPDATE merchant_orders SET fulfillment_status = 'confirmed' WHERE resource_id = $1", [id]);
          }
        } catch { /* Persisted report remains available for a later confirmation retry. */ }
      }
      return res.json({ report, payment: { verified: true, tradeNo: proof.tradeNo, orderNo: order.orderNo,
        resourceId: id, amountFen: order.priceFen, fulfillmentStatus } });
    } catch (error) {
      console.error("merchant_delivery_error", error.message);
      return res.status(503).json({ error: "delivery_unavailable" });
    }
  });
  return { app, database };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createMerchantApp().then(({ app }) => app.listen(Number(env.MERCHANT_PORT || 8791), () => {
    console.log(`Merchant ${env.MERCHANT_ID} listening on ${env.MERCHANT_PORT || 8791}`);
  })).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
