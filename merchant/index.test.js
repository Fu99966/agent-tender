import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createInvoice, decodeProof, verifyPaymentFields } from "./index.js";

const original = { ...process.env };
afterEach(() => { process.env = { ...original }; });

describe("merchant Machine Pay adapter", () => {
  it("signs the canonical 402 invoice with RSA2", () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.ALIPAY_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" });
    process.env.SELLER_ID = "20880001";
    process.env.SERVICE_ID = "research";
    process.env.MERCHANT_NAME = "Research Seller";
    process.env.ALIPAY_APP_ID = "20260001";
    const order = { orderNo: "AT_123", resourceId: "res_123", priceFen: 120,
      expiresAt: "2026-10-17T10:00:00.000Z" };
    const invoice = JSON.parse(Buffer.from(createInvoice(order), "base64url").toString("utf8"));
    expect(invoice.protocol.amount).toBe("1.20");
    const fields = { amount: "1.20", currency: "CNY", goods_name: "企业公开信息研究",
      out_trade_no: "AT_123", pay_before: order.expiresAt, resource_id: "res_123",
      seller_id: "20880001", service_id: "research" };
    const canonical = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join("&");
    expect(crypto.verify("RSA-SHA256", Buffer.from(canonical), publicKey,
      Buffer.from(invoice.protocol.seller_signature, "base64"))).toBe(true);
  });
  it("parses proof and rejects a mismatched payment response", () => {
    const header = Buffer.from(JSON.stringify({ protocol: { trade_no: "trade", payment_proof: "proof" },
      method: { client_session: "session" } })).toString("base64url");
    expect(decodeProof(header)).toEqual({ tradeNo: "trade", proof: "proof", clientSession: "session" });
    const order = { orderNo: "order", resourceId: "resource", priceFen: 120 };
    const response = { code: "10000", active: true, trade_no: "trade", out_trade_no: "order",
      resource_id: "resource", amount: "1.20" };
    expect(verifyPaymentFields(response, order, "trade")).toBe(response);
    expect(() => verifyPaymentFields({ ...response, amount: "1.21" }, order, "trade")).toThrow("payment_not_verified");
    expect(() => verifyPaymentFields({ ...response, active: false }, order, "trade")).toThrow("payment_not_verified");
  });
});
