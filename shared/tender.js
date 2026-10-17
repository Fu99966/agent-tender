export const DEFAULT_WEIGHTS = Object.freeze({ price: 40, reputation: 35, speed: 25 });

export const DEMO_SUPPLIERS = Object.freeze([
  { id: "northstar", name: "Northstar Data", sellerId: "demo_northstar", serviceId: "demo_research_northstar", priceFen: 120, deliveryMinutes: 8, reputation: null, mode: "demo" },
  { id: "cedar", name: "Cedar Insights", sellerId: "demo_cedar", serviceId: "demo_research_cedar", priceFen: 160, deliveryMinutes: 5, reputation: null, mode: "demo" },
  { id: "lumen", name: "Lumen Research", sellerId: "demo_lumen", serviceId: "demo_research_lumen", priceFen: 210, deliveryMinutes: 3, reputation: null, mode: "demo" },
]);

export const SAMPLE_TASK = Object.freeze({
  company: "澄光科技（演示企业）",
  question: "梳理公开业务信息、近期动态与潜在经营风险，并附可核查的来源。",
  budgetFen: 300,
  weights: DEFAULT_WEIGHTS,
});

export function normalizeWeights(value = DEFAULT_WEIGHTS) {
  const weights = Object.fromEntries(["price", "reputation", "speed"].map((key) => [key, Number(value?.[key])]));
  if (Object.values(weights).some((number) => !Number.isFinite(number) || number < 0 || number > 100)) {
    throw new Error("invalid_weights");
  }
  const sum = Object.values(weights).reduce((total, number) => total + number, 0);
  if (sum === 0) throw new Error("invalid_weights");
  return weights;
}

export function validateTask(input) {
  const company = String(input?.company ?? "").trim();
  const question = String(input?.question ?? "").trim();
  const budgetFen = Number(input?.budgetFen);
  if (company.length < 2 || company.length > 100 || question.length < 10 || question.length > 1000) {
    throw new Error("invalid_task");
  }
  if (!Number.isSafeInteger(budgetFen) || budgetFen < 1 || budgetFen > 5000) throw new Error("invalid_budget");
  return { company, question, budgetFen, weights: normalizeWeights(input.weights) };
}

export function scoreQuotes(quotes, budgetFen, weights = DEFAULT_WEIGHTS, now = Date.now()) {
  const normalized = normalizeWeights(weights);
  const totalWeight = Object.values(normalized).reduce((sum, value) => sum + value, 0);
  const eligible = quotes.filter((quote) =>
    quote.available === true &&
    Number.isSafeInteger(quote.priceFen) &&
    quote.priceFen > 0 &&
    quote.priceFen <= budgetFen &&
    Number.isFinite(quote.deliveryMinutes) &&
    quote.deliveryMinutes > 0 &&
    Date.parse(quote.expiresAt) > now,
  );
  if (eligible.length === 0) return [];
  const minPrice = Math.min(...eligible.map((quote) => quote.priceFen));
  const minMinutes = Math.min(...eligible.map((quote) => quote.deliveryMinutes));
  return eligible.map((quote) => {
    const breakdown = {
      price: Math.round((minPrice / quote.priceFen) * 100),
      reputation: quote.reputation == null ? 50 : Math.max(0, Math.min(100, Number(quote.reputation))),
      speed: Math.round((minMinutes / quote.deliveryMinutes) * 100),
    };
    const score = Object.entries(normalized).reduce((sum, [key, weight]) => sum + breakdown[key] * weight / totalWeight, 0);
    return { ...quote, score: Number(score.toFixed(1)), breakdown };
  }).sort((a, b) => b.score - a.score || a.priceFen - b.priceFen || a.supplierId.localeCompare(b.supplierId));
}

export function demoQuotes(tender, suppliers = DEMO_SUPPLIERS, now = Date.now()) {
  return suppliers.map((supplier) => ({
    id: `${tender.id}_${supplier.id}`,
    supplierId: supplier.id,
    supplierName: supplier.name,
    sellerId: supplier.sellerId,
    serviceId: supplier.serviceId,
    priceFen: supplier.priceFen,
    deliveryMinutes: supplier.deliveryMinutes,
    reputation: supplier.reputation,
    mode: "demo",
    available: true,
    expiresAt: new Date(now + 15 * 60_000).toISOString(),
  }));
}

export function event(tender, type, detail = {}) {
  tender.events.push({ id: `${tender.id}:${tender.events.length + 1}`, type, detail, at: new Date().toISOString() });
  tender.updatedAt = new Date().toISOString();
  return tender;
}

export function demoReport(tender, supplier) {
  return {
    title: `${tender.company} · 公开信息研究摘要`,
    summary: `这是由 ${supplier.name} 生成的演示报告。所列企业及资料仅用于流程展示，不代表真实调查结果。`,
    findings: [
      "演示样本展示企业背景、近期动态和潜在风险三个标准栏目。",
      "正式服务需返回真实、可核查的公开来源及采集时间。",
    ],
    sources: [{ title: "Example Domain（演示引用）", url: "https://example.com/", accessedAt: new Date().toISOString() }],
  };
}
