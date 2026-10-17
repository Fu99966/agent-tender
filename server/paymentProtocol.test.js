import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalQuote, checkInvoice, decodePaymentNeeded, verifyQuoteSignature } from "./paymentProtocol.js";

describe("merchant boundaries", () => {
  it("verifies signed quotes and rejects tampering", () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
    const quote = { supplierId: "a", sellerId: "seller", serviceId: "service", resourceId: "resource",
      priceFen: 120, deliveryMinutes: 5, expiresAt: new Date(Date.now() + 60_000).toISOString(), available: true };
    const signed = { ...quote, signature: crypto.sign(null, Buffer.from(canonicalQuote(quote)), privateKey).toString("base64") };
    expect(verifyQuoteSignature(signed, publicKey)).toBe(true);
    expect(verifyQuoteSignature({ ...signed, priceFen: 121 }, publicKey)).toBe(false);
  });
  it("checks the invoice against the frozen quote", () => {
    const quote = { sellerId: "seller", serviceId: "service", resourceId: "resource", priceFen: 120 };
    const invoice = { protocol: { amount: "1.20", currency: "CNY", seller_unique_id: "seller", resource_id: "resource",
      out_trade_no: "order", seller_signature: "sig", seller_sign_type: "RSA2", pay_before: new Date(Date.now() + 60_000).toISOString() },
      method: { seller_id: "seller", service_id: "service", goods_name: "Research" } };
    expect(checkInvoice(decodePaymentNeeded(Buffer.from(JSON.stringify(invoice)).toString("base64url")), quote).amountFen).toBe(120);
    expect(() => checkInvoice({ ...invoice, protocol: { ...invoice.protocol, amount: "1.21" } }, quote)).toThrow("invoice_amount_mismatch");
    expect(() => checkInvoice({ ...invoice, method: { ...invoice.method, seller_id: "attacker" } }, quote)).toThrow("invoice_seller_mismatch");
    expect(() => checkInvoice({ ...invoice, protocol: { ...invoice.protocol, resource_id: "other" } }, quote)).toThrow("invoice_resource_mismatch");
  });
});
