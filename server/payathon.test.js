import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./payathon.js";

let server;
let store;
let base;
const token = "test-token-with-at-least-thirty-two-characters";
async function request(path, method = "GET", body, owner = token) {
  const response = await fetch(`${base}${path}`, { method, headers: { "Content-Type": "application/json", "X-Tender-Token": owner },
    body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, body: await response.json() };
}

beforeAll(async () => {
  const built = await createApp(); store = built.store;
  server = built.app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => { await new Promise((resolve) => server.close(resolve)); await store.close(); });

describe("demo procurement flow", () => {
  it("runs create, quote, award, 402 invoice and simulated delivery with ownership checks", async () => {
    const created = await request("/api/tenders", "POST", { company: "Test Company", question: "Research its public business information", budgetFen: 300 });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect(created.body.tokenHash).toBeUndefined();
    expect((await request(`/api/tenders/${id}`, "GET", null, "wrong-token")).status).toBe(403);
    const quoted = await request(`/api/tenders/${id}/collect-quotes`, "POST");
    expect(quoted.body.quotes).toHaveLength(3);
    expect(quoted.body.ranked).toHaveLength(3);
    const awarded = await request(`/api/tenders/${id}/award`, "POST");
    expect(awarded.body.award.priceFen).toBeLessThanOrEqual(300);
    const invoice = await request(`/api/tenders/${id}/prepare-payment`, "POST");
    expect(invoice.body.payment.amountFen).toBe(awarded.body.award.priceFen);
    expect(invoice.body.payment.simulated).toBe(true);
    expect((await request(`/api/tenders/${id}/evidence`, "POST")).status).toBe(409);
    const delivered = await request(`/api/tenders/${id}/demo-pay`, "POST");
    expect(delivered.body.status).toBe("completed");
    expect(delivered.body.report.sources[0].url).toContain("example.com");
    expect(delivered.body.payment.status).toBe("simulated");
    expect(delivered.body.events.map((item) => item.type)).toContain("report_delivered");
    expect((await request(`/api/tenders/${id}/demo-pay`, "POST")).body.events).toHaveLength(delivered.body.events.length);
  });
  it("does not award an over-budget tender", async () => {
    const created = await request("/api/tenders", "POST", { company: "Test Company", question: "Research its public business information", budgetFen: 50 });
    await request(`/api/tenders/${created.body.id}/collect-quotes`, "POST");
    const result = await request(`/api/tenders/${created.body.id}/award`, "POST");
    expect(result.status).toBe(422);
    expect(result.body.error).toBe("no_eligible_quote");
  });
});
