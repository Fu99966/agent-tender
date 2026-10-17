#!/usr/bin/env node
import crypto from "node:crypto";

const [command, ...args] = process.argv.slice(2);
const base = process.env.TENDER_API_URL || "http://localhost:8787";
const token = process.env.TENDER_TOKEN;
const id = args[0];

async function call(path, method = "POST", body, owner = token, proof) {
  const response = await fetch(`${base}${path}`, { method, headers: {
    "Content-Type": "application/json", "X-Tender-Token": owner || "",
    ...(proof ? { "Payment-Proof": proof } : {}),
    ...(method === "POST" ? { "Idempotency-Key": crypto.randomUUID() } : {}),
  }, body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${result.error || "request_failed"}`);
  return result;
}

function show(tender) {
  const { tokenHash, paymentNeeded, ...safe } = tender;
  if (safe.payment) delete safe.payment.paymentNeeded;
  console.log(JSON.stringify(safe, null, 2));
}

async function main() {
  if (command === "create") {
    const [company, question, budgetYuan] = args;
    const budgetFen = Math.round(Number(budgetYuan) * 100);
    const owner = crypto.randomBytes(32).toString("hex");
    const tender = await call("/api/tenders", "POST", { company, question, budgetFen }, owner);
    console.log(`TENDER_TOKEN=${owner}`);
    show(tender);
    return;
  }
  if (!id || !token) throw new Error("Usage: npm run agent -- <command> <tender-id>; set TENDER_TOKEN for existing tenders");
  if (command === "status") return show(await call(`/api/tenders/${id}`, "GET"));
  if (command === "quotes") return show(await call(`/api/tenders/${id}/collect-quotes`));
  if (command === "award") return show(await call(`/api/tenders/${id}/award`));
  if (command === "prepare") {
    const tender = await call(`/api/tenders/${id}/prepare-payment`);
    show(tender);
    console.log("Payment-Needed:", tender.payment.paymentNeeded);
    return;
  }
  if (command === "demo-pay") return show(await call(`/api/tenders/${id}/demo-pay`));
  if (command === "complete") {
    if (process.stdin.isTTY) throw new Error("Pipe the official Payment-Proof into stdin; do not pass it as an argument");
    let proof = "";
    for await (const chunk of process.stdin) proof += chunk;
    proof = proof.trim();
    if (!proof) throw new Error("Payment-Proof missing on stdin");
    return show(await call(`/api/tenders/${id}/evidence`, "POST", null, token, proof));
  }
  throw new Error("Commands: create, quotes, award, prepare, status, demo-pay, complete");
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
