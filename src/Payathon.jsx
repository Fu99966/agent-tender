import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  FileText,
  Globe2,
  LockKeyhole,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  DEFAULT_WEIGHTS,
  DEMO_SUPPLIERS,
  SAMPLE_TASK,
  demoQuotes,
  demoReport,
  event,
  scoreQuotes,
} from "../shared/tender.js";

const zh = {
  brand: "Agent Tender",
  edition: "PAYATHON 2026 · Machine Pay",
  newTask: "新建采购",
  overview: "采购台",
  quotes: "报价比较",
  payment: "支付进度",
  report: "报告与审计",
  demo: "演示模式",
  sandbox: "沙箱模式",
  live: "真实模式",
  local: "静态演示",
  localNote: "当前为本地模拟流程，不会发起真实支付。",
  serverNote: "服务端演示流程，不会发起真实支付。",
  kicker: "AI 服务采购工作台",
  title: "让每笔 Agent 支出都有选择依据。",
  subtitle: "提出研究问题，比较独立供应商报价，在预算内选标并追踪付款与交付。",
  company: "研究对象",
  question: "研究问题",
  budget: "最高预算",
  currency: "人民币",
  weights: "选标权重",
  price: "价格",
  reputation: "信誉",
  speed: "速度",
  launch: "询价并自动选标",
  running: "正在询价",
  selected: "中标供应商",
  noTask: "尚未创建采购任务",
  noTaskHint: "填写左侧采购需求，启动询价。",
  tender: "采购任务",
  supplier: "供应商",
  offer: "报价",
  eta: "预计耗时",
  valid: "报价有效至",
  score: "综合得分",
  reason: "选标依据",
  noData: "暂无数据",
  unavailable: "不可用",
  overBudget: "超预算",
  expired: "已过期",
  eligible: "符合条件",
  winner: "中标",
  min: "分钟",
  prepare: "生成并核对账单",
  simulate: "模拟支付并获取报告",
  awaiting: "等待用户确认支付",
  verified: "商户核验通过",
  simulated: "模拟支付完成",
  invoice: "付款账单",
  merchant: "收款商户",
  amount: "应付金额",
  order: "订单引用",
  resource: "资源 ID",
  expires: "付款截止",
  paymentHint:
    "真实模式须使用官方买方支付能力完成用户确认；付款凭证由 Agent 在服务端提交，不在网页填写。",
  paymentDemoHint: "此按钮仅模拟付款与交付，不产生支付宝交易。",
  refresh: "刷新状态",
  noPayment: "选标后生成账单。",
  noReport: "付款核验及履约后显示报告。",
  sources: "来源",
  findings: "研究要点",
  audit: "审计时间线",
  status: "状态",
  back: "返回采购台",
  retry: "重试",
  notSaved: "无数据库持久化",
  persisted: "数据库持久化",
  fen: "元",
  reportDisclaimer: "演示数据，不代表真实企业研究结论。",
  allQuotes: "供应商报价",
  supplierCount: "家服务商",
  noEligible: "没有符合预算和有效期的报价。",
  paymentVerified: "支付状态",
  reportHash: "报告摘要哈希",
  connected: "已连接后端",
  error: "操作失败",
  purchaseComplete: "采购完成",
  details: "查看详情",
  loading: "连接中",
  account: "采购 Agent",
  scoreCaption: "价格 / 信誉 / 速度",
  step1: "定义任务",
  step2: "比价选标",
  step3: "确认付款",
  step4: "交付审计",
  confirm: "确认",
  quoteMode: "服务类型",
  realAvailable: "真实商户",
  demoService: "演示服务",
  id: "任务 ID",
  secured: "账单与冻结报价逐项核对",
  demoRule: "演示账单不可用于真实支付",
  docs: "接入文档",
  sourceDemo: "演示来源",
  taskCreated: "任务已创建",
  quoteReady: "报价已收集",
  awardReady: "已冻结中标报价",
  invoiceReady: "账单已核对",
  paymentReady: "已模拟支付",
  reportReady: "报告已交付",
  invalid: "请填写企业名称、至少 10 字的研究问题，以及 0.01–50.00 元预算。",
};
const en = {
  brand: "Agent Tender",
  edition: "PAYATHON 2026 · Machine Pay",
  newTask: "New tender",
  overview: "Procurement",
  quotes: "Compare quotes",
  payment: "Payment",
  report: "Report & audit",
  demo: "Demo mode",
  sandbox: "Sandbox mode",
  live: "Live mode",
  local: "Static demo",
  localNote: "Local simulation. No real payment will be made.",
  serverNote: "Server demo. No real payment will be made.",
  kicker: "AI service procurement",
  title: "Every agent purchase needs a reason.",
  subtitle:
    "Define a research task, compare independent suppliers, award within budget, and trace payment and delivery.",
  company: "Company",
  question: "Research question",
  budget: "Maximum budget",
  currency: "CNY",
  weights: "Selection weights",
  price: "Price",
  reputation: "Reputation",
  speed: "Speed",
  launch: "Get quotes & select",
  running: "Collecting quotes",
  selected: "Selected supplier",
  noTask: "No tender yet",
  noTaskHint: "Enter a research request to start procurement.",
  tender: "Tender",
  supplier: "Supplier",
  offer: "Quote",
  eta: "ETA",
  valid: "Valid until",
  score: "Score",
  reason: "Decision factors",
  noData: "No data",
  unavailable: "Unavailable",
  overBudget: "Over budget",
  expired: "Expired",
  eligible: "Eligible",
  winner: "Winner",
  min: "min",
  prepare: "Generate & check invoice",
  simulate: "Simulate payment & deliver",
  awaiting: "Awaiting user payment approval",
  verified: "Merchant verified",
  simulated: "Simulated payment",
  invoice: "Payment invoice",
  merchant: "Merchant",
  amount: "Amount",
  order: "Order reference",
  resource: "Resource ID",
  expires: "Pay before",
  paymentHint:
    "Live mode requires buyer approval through the official payment capability. The agent submits proof server-side; do not enter it here.",
  paymentDemoHint:
    "This only simulates payment and delivery; no Alipay transaction occurs.",
  refresh: "Refresh status",
  noPayment: "An invoice appears after award.",
  noReport: "The report appears after verified payment and fulfillment.",
  sources: "Sources",
  findings: "Findings",
  audit: "Audit timeline",
  status: "Status",
  back: "Back to procurement",
  retry: "Retry",
  notSaved: "Memory only",
  persisted: "Database persisted",
  fen: "CNY",
  reportDisclaimer: "Demo data, not a factual company investigation.",
  allQuotes: "Supplier quotes",
  supplierCount: "suppliers",
  noEligible: "No quote fits the budget and validity rules.",
  paymentVerified: "Payment state",
  reportHash: "Report digest",
  connected: "Backend connected",
  error: "Action failed",
  purchaseComplete: "Procurement complete",
  details: "View details",
  loading: "Connecting",
  account: "Buyer agent",
  scoreCaption: "Price / Reputation / Speed",
  step1: "Define task",
  step2: "Compare & award",
  step3: "Approve payment",
  step4: "Delivery & audit",
  confirm: "Confirm",
  quoteMode: "Service type",
  realAvailable: "Live merchant",
  demoService: "Demo service",
  id: "Tender ID",
  secured: "Invoice matches frozen award",
  demoRule: "Demo invoice is not payable",
  docs: "Integration docs",
  sourceDemo: "Demo source",
  taskCreated: "Tender created",
  quoteReady: "Quotes collected",
  awardReady: "Award frozen",
  invoiceReady: "Invoice checked",
  paymentReady: "Payment simulated",
  reportReady: "Report delivered",
  invalid:
    "Enter a company, a research question of at least 10 characters, and a budget of CNY 0.01–50.00.",
};
const eventLabels = {
  tender_created: "taskCreated",
  quotes_collected: "quoteReady",
  supplier_awarded: "awardReady",
  payment_requested: "invoiceReady",
  demo_payment_simulated: "paymentReady",
  payment_verified_by_merchant: "verified",
  report_delivered: "reportReady",
};
const apiBase = import.meta.env.VITE_API_BASE_URL || "";
const money = (fen, locale) =>
  new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-US", {
    style: "currency",
    currency: "CNY",
  }).format(fen / 100);
const date = (value, locale) =>
  value
    ? new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
function localizedReport(report, tender, locale) {
  if (locale !== "en" || !tender.payment?.simulated) return report;
  const supplier = tender.quotes.find(
    (quote) => quote.id === tender.award?.quoteId,
  );
  return {
    ...report,
    title: `${tender.company} · Public information research summary`,
    summary: `This is a demo report generated by ${supplier?.supplierName || "a demo supplier"}. The company and materials are illustrative, not factual research.`,
    findings: [
      "The demo covers company background, recent developments, and potential business risks.",
      "A live service must provide real, verifiable public sources and retrieval dates.",
    ],
    sources: report.sources.map((source) => ({
      ...source,
      title: "Example Domain (demo source)",
    })),
  };
}

function localTender(task, token) {
  const now = new Date().toISOString();
  return event(
    {
      id: crypto.randomUUID(),
      ...task,
      status: "created",
      mode: "demo",
      token,
      quotes: [],
      ranked: [],
      award: null,
      payment: null,
      report: null,
      events: [],
      createdAt: now,
      updatedAt: now,
    },
    "tender_created",
    { budgetFen: task.budgetFen },
  );
}
function localAdvance(tender, step) {
  const next = structuredClone(tender);
  if (step === "quotes") {
    next.quotes = demoQuotes(next, DEMO_SUPPLIERS).map((quote) => ({
      ...quote,
      resourceId: `demo_${next.id}_${quote.supplierId}`,
    }));
    next.ranked = scoreQuotes(next.quotes, next.budgetFen, next.weights);
    next.status = "quotes_received";
    event(next, "quotes_collected", {
      received: 3,
      eligible: next.ranked.length,
    });
  } else if (step === "award") {
    next.ranked = scoreQuotes(next.quotes, next.budgetFen, next.weights);
    const winner = next.ranked[0];
    if (!winner) throw new Error("no_eligible_quote");
    next.award = {
      quoteId: winner.id,
      supplierId: winner.supplierId,
      sellerId: winner.sellerId,
      priceFen: winner.priceFen,
      selectedAt: new Date().toISOString(),
    };
    next.status = "awarded";
    event(next, "supplier_awarded", {
      supplierId: winner.supplierId,
      priceFen: winner.priceFen,
      score: winner.score,
    });
  } else if (step === "prepare") {
    const winner = next.quotes.find((quote) => quote.id === next.award.quoteId);
    next.payment = {
      orderNo: `DEMO_${next.id.replaceAll("-", "").slice(0, 20)}_${winner.supplierId}`,
      resourceId: winner.resourceId,
      sellerId: winner.sellerId,
      serviceId: winner.serviceId,
      amountFen: winner.priceFen,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      status: "awaiting_confirmation",
      simulated: true,
      mode: "demo",
    };
    next.status = "awaiting_confirmation";
    event(next, "payment_requested", {
      orderNo: next.payment.orderNo,
      amountFen: winner.priceFen,
      simulated: true,
    });
  } else if (step === "pay") {
    const winner = next.quotes.find((quote) => quote.id === next.award.quoteId);
    next.report = demoReport(
      next,
      DEMO_SUPPLIERS.find((supplier) => supplier.id === winner.supplierId),
    );
    next.payment.status = "simulated";
    next.payment.reference = `DEMO-${next.id.slice(0, 8)}`;
    next.status = "completed";
    event(next, "demo_payment_simulated", { amountFen: winner.priceFen });
    event(next, "report_delivered", { simulated: true });
  }
  return next;
}

export default function App() {
  const [locale, setLocale] = useState(
    localStorage.getItem("at-locale") || "zh",
  );
  const t = locale === "zh" ? zh : en;
  const [view, setView] = useState("overview");
  const [config, setConfig] = useState(null);
  const [local, setLocal] = useState(false);
  const [tender, setTender] = useState(null);
  const [form, setForm] = useState({
    company: SAMPLE_TASK.company,
    question: SAMPLE_TASK.question,
    budget: "3.00",
    weights: { ...DEFAULT_WEIGHTS },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState(
    sessionStorage.getItem("at-owner-token") || "",
  );
  const suppliers = config?.suppliers || DEMO_SUPPLIERS;
  const effectiveMode = local ? "demo" : config?.mode || "demo";
  const rank = useMemo(
    () =>
      tender
        ? scoreQuotes(tender.quotes, tender.budgetFen, tender.weights)
        : [],
    [tender],
  );
  const winner = tender?.award
    ? tender.quotes.find((quote) => quote.id === tender.award.quoteId)
    : null;
  const visibleReport = tender?.report
    ? localizedReport(tender.report, tender, locale)
    : null;

  useEffect(() => {
    let active = true;
    fetch(`${apiBase}/api/bootstrap`)
      .then((response) => {
        if (!response.ok) throw new Error("unavailable");
        return response.json();
      })
      .then(async (data) => {
        if (!active) return;
        setConfig(data);
        const id = sessionStorage.getItem("at-tender-id");
        const owner = sessionStorage.getItem("at-owner-token");
        if (id && owner) {
          const response = await fetch(`${apiBase}/api/tenders/${id}`, {
            headers: { "X-Tender-Token": owner },
          });
          if (response.ok && active) setTender(await response.json());
        }
      })
      .catch(() => {
        if (active) {
          setLocal(true);
          const saved = sessionStorage.getItem("at-local-tender");
          if (saved) {
            try {
              setTender(JSON.parse(saved));
            } catch {
              /* ignore stale demo */
            }
          }
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function request(path, method = "POST", body, owner = token) {
    const response = await fetch(`${apiBase}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Tender-Token": owner,
        ...(method === "POST"
          ? { "Idempotency-Key": crypto.randomUUID() }
          : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || `HTTP ${response.status}`);
    }
    return response.json();
  }
  function persist(next, owner = token) {
    setTender(next);
    if (local) sessionStorage.setItem("at-local-tender", JSON.stringify(next));
    else {
      sessionStorage.setItem("at-tender-id", next.id);
      sessionStorage.setItem("at-owner-token", owner);
    }
  }
  async function launch() {
    setError("");
    const budgetFen = Math.round(Number(form.budget) * 100);
    if (
      form.company.trim().length < 2 ||
      form.question.trim().length < 10 ||
      !Number.isSafeInteger(budgetFen) ||
      budgetFen < 1 ||
      budgetFen > 5000
    ) {
      setError(t.invalid);
      return;
    }
    setBusy(true);
    try {
      const task = {
        company: form.company.trim(),
        question: form.question.trim(),
        budgetFen,
        weights: form.weights,
      };
      const owner = randomToken();
      setToken(owner);
      let next = local
        ? localTender(task, owner)
        : await request("/api/tenders", "POST", task, owner);
      persist(next, owner);
      next = local
        ? localAdvance(next, "quotes")
        : await request(
            `/api/tenders/${next.id}/collect-quotes`,
            "POST",
            null,
            owner,
          );
      persist(next, owner);
      if (scoreQuotes(next.quotes, next.budgetFen, next.weights).length) {
        next = local
          ? localAdvance(next, "award")
          : await request(`/api/tenders/${next.id}/award`, "POST", null, owner);
        persist(next, owner);
      }
      setView("quotes");
    } catch (cause) {
      setError(`${t.error}: ${cause.message}`);
    } finally {
      setBusy(false);
    }
  }
  async function advance(step) {
    setBusy(true);
    setError("");
    try {
      const next = local
        ? localAdvance(tender, step === "prepare" ? "prepare" : "pay")
        : await request(
            `/api/tenders/${tender.id}/${step === "prepare" ? "prepare-payment" : "demo-pay"}`,
          );
      if (local && step === "pay") {
        const bytes = new TextEncoder().encode(JSON.stringify(next.report));
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        next.reportHash = `sha256:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
        next.events.at(-1).detail.hash = next.reportHash;
      }
      persist(next);
      setView(step === "prepare" ? "payment" : "report");
    } catch (cause) {
      setError(`${t.error}: ${cause.message}`);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (local || !tender) return;
    setBusy(true);
    try {
      persist(await request(`/api/tenders/${tender.id}`, "GET"));
    } catch (cause) {
      setError(`${t.error}: ${cause.message}`);
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    setTender(null);
    setView("overview");
    setError("");
    sessionStorage.removeItem("at-local-tender");
    sessionStorage.removeItem("at-tender-id");
    sessionStorage.removeItem("at-owner-token");
  }
  function quoteStatus(quote) {
    if (!quote.available) return t.unavailable;
    if (quote.priceFen > tender.budgetFen) return t.overBudget;
    if (Date.parse(quote.expiresAt) <= Date.now()) return t.expired;
    return t.eligible;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <Scale size={22} />
          </span>
          <div>
            <strong>{t.brand}</strong>
            <small>2.0</small>
          </div>
        </div>
        <div className="sidebar-label">{t.edition}</div>
        <nav className="nav" aria-label="Primary navigation">
          {[
            ["overview", Sparkles, t.overview],
            ["quotes", Scale, t.quotes],
            ["payment", Wallet, t.payment],
            ["report", FileText, t.report],
          ].map(([id, Icon, label]) => (
            <button
              key={id}
              className={view === id ? "nav-item active" : "nav-item"}
              onClick={() => setView(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {view === id && <ChevronRight size={16} />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-account">
            <span className="avatar">A</span>
            <div>
              <strong>{t.account}</strong>
              <small>{local ? t.local : t[effectiveMode]}</small>
            </div>
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{t.brand}</span>
            <ChevronRight size={15} />
            <strong>
              {
                [
                  ["overview", t.overview],
                  ["quotes", t.quotes],
                  ["payment", t.payment],
                  ["report", t.report],
                ].find(([id]) => id === view)?.[1]
              }
            </strong>
          </div>
          <div className="top-actions">
            <span className={`mode-tag ${effectiveMode}`}>
              <span className="mode-dot" />
              {local ? t.local : t[effectiveMode]}
            </span>
            <button
              className="icon-text"
              onClick={() => {
                const next = locale === "zh" ? "en" : "zh";
                setLocale(next);
                localStorage.setItem("at-locale", next);
              }}
              title="中文 / English"
            >
              <Globe2 size={17} />
              {locale === "zh" ? "EN" : "中文"}
            </button>
          </div>
        </header>
        <div className="content">
          <div className="intro">
            <div>
              <div className="eyebrow">{t.kicker}</div>
              <h1>{t.title}</h1>
              <p>{t.subtitle}</p>
            </div>
            <a
              className="doc-link"
              href="https://aipay.alipay.com/docs/ai-receive/MACHINE_PAY.html"
              target="_blank"
              rel="noreferrer"
            >
              {t.docs}
              <ExternalLink size={15} />
            </a>
          </div>
          <div className={`notice ${effectiveMode}`}>
            <ShieldCheck size={18} />
            <span>
              {effectiveMode === "demo"
                ? local
                  ? t.localNote
                  : t.serverNote
                : t.paymentHint}
            </span>
            <span className="notice-end">
              {config?.durable ? t.persisted : t.notSaved}
            </span>
          </div>
          <div className="steps">
            {[t.step1, t.step2, t.step3, t.step4].map((label, index) => (
              <div
                key={label}
                className={`step ${index === 0 || (index === 1 && tender?.quotes?.length) || (index === 2 && tender?.payment) || (index === 3 && tender?.report) ? "done" : ""}`}
              >
                <span>{index + 1}</span>
                {label}
              </div>
            ))}
          </div>
          {error && (
            <div className="error-banner" role="alert">
              {error}
              <button onClick={() => setError("")} aria-label="Close">
                ×
              </button>
            </div>
          )}
          {view === "overview" && (
            <div className="workspace-grid">
              <section className="form-section">
                <div className="section-heading">
                  <div>
                    <span className="section-index">01 / REQUEST</span>
                    <h2>{t.newTask}</h2>
                  </div>
                </div>
                <label>
                  {t.company}
                  <input
                    value={form.company}
                    maxLength={100}
                    onChange={(e) =>
                      setForm({ ...form, company: e.target.value })
                    }
                  />
                </label>
                <label>
                  {t.question}
                  <textarea
                    value={form.question}
                    maxLength={1000}
                    rows={5}
                    onChange={(e) =>
                      setForm({ ...form, question: e.target.value })
                    }
                  />
                </label>
                <div className="form-row">
                  <label>
                    {t.budget}
                    <div className="input-suffix">
                      <span>¥</span>
                      <input
                        type="number"
                        min="0.01"
                        max="50"
                        step="0.01"
                        value={form.budget}
                        onChange={(e) =>
                          setForm({ ...form, budget: e.target.value })
                        }
                      />
                      <small>{t.currency}</small>
                    </div>
                  </label>
                </div>
                <div className="weights-heading">
                  <strong>{t.weights}</strong>
                  <span>{t.scoreCaption}</span>
                </div>
                <div className="weight-controls">
                  {[
                    ["price", t.price],
                    ["reputation", t.reputation],
                    ["speed", t.speed],
                  ].map(([key, label]) => (
                    <label key={key}>
                      <span>
                        {label}
                        <strong>{form.weights[key]}</strong>
                      </span>
                      <input
                        aria-label={label}
                        type="range"
                        min="0"
                        max="100"
                        value={form.weights[key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            weights: {
                              ...form.weights,
                              [key]: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
                <button
                  className="primary-btn"
                  disabled={busy}
                  onClick={launch}
                >
                  {busy ? t.running : t.launch}
                  <ArrowRight size={18} />
                </button>
              </section>
              <section className="summary-section">
                <div className="section-heading">
                  <div>
                    <span className="section-index">02 / STATUS</span>
                    <h2>{t.tender}</h2>
                  </div>
                  {tender && (
                    <button className="subtle-btn" onClick={reset}>
                      {t.newTask}
                    </button>
                  )}
                </div>
                {tender ? (
                  <>
                    <div className="task-heading">
                      <strong>{tender.company}</strong>
                      <span className="task-id">{tender.id.slice(0, 8)}</span>
                    </div>
                    <p className="task-question">{tender.question}</p>
                    <div className="stat-row">
                      <div>
                        <small>{t.budget}</small>
                        <strong>{money(tender.budgetFen, locale)}</strong>
                      </div>
                      <div>
                        <small>{t.supplier}</small>
                        <strong>
                          {tender.quotes?.length || 0} {t.supplierCount}
                        </strong>
                      </div>
                    </div>
                    <div className="summary-divider" />
                    <div className="summary-meta">
                      <span>{t.status}</span>
                      <strong>
                        {tender.report
                          ? t.purchaseComplete
                          : tender.payment
                            ? t.awaiting
                            : tender.award
                              ? t.winner
                              : t.taskCreated}
                      </strong>
                    </div>
                    {winner && (
                      <div className="winner-preview">
                        <span className="winner-icon">
                          <Check size={18} />
                        </span>
                        <div>
                          <small>{t.selected}</small>
                          <strong>{winner.supplierName}</strong>
                          <span>
                            {money(winner.priceFen, locale)} ·{" "}
                            {winner.deliveryMinutes} {t.min}
                          </span>
                        </div>
                      </div>
                    )}
                    <button
                      className="outline-btn"
                      onClick={() => setView("quotes")}
                    >
                      {t.details}
                      <ArrowRight size={17} />
                    </button>
                  </>
                ) : (
                  <div className="empty-state">
                    <CircleHelp size={28} />
                    <strong>{t.noTask}</strong>
                    <p>{t.noTaskHint}</p>
                  </div>
                )}
              </section>
            </div>
          )}
          {view === "quotes" && (
            <section className="data-section">
              <div className="section-heading">
                <div>
                  <span className="section-index">02 / COMPARE</span>
                  <h2>{t.allQuotes}</h2>
                </div>
                {tender && (
                  <span className="count-label">
                    {tender.quotes?.length || 0} {t.supplierCount}
                  </span>
                )}
              </div>
              {tender?.quotes?.length ? (
                <>
                  <div className="quote-table-wrap">
                    <table className="quote-table">
                      <thead>
                        <tr>
                          <th>{t.supplier}</th>
                          <th>{t.offer}</th>
                          <th>{t.eta}</th>
                          <th>{t.reputation}</th>
                          <th>{t.score}</th>
                          <th>{t.status}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tender.quotes.map((quote) => {
                          const ranked = rank.find(
                            (item) => item.id === quote.id,
                          );
                          const selected = winner?.id === quote.id;
                          return (
                            <tr
                              key={quote.id}
                              className={selected ? "winning-row" : ""}
                            >
                              <td>
                                <div className="supplier-cell">
                                  <span className="supplier-avatar">
                                    {quote.supplierName?.[0]}
                                  </span>
                                  <div>
                                    <strong>{quote.supplierName}</strong>
                                    <small>
                                      {quote.mode === "demo"
                                        ? t.demoService
                                        : t.realAvailable}
                                    </small>
                                  </div>
                                </div>
                              </td>
                              <td className="money-cell">
                                {money(quote.priceFen, locale)}
                              </td>
                              <td>
                                {quote.deliveryMinutes} {t.min}
                              </td>
                              <td>
                                {quote.reputation == null
                                  ? t.noData
                                  : `${quote.reputation}/100`}
                              </td>
                              <td>
                                <div className="score-cell">
                                  <strong>{ranked?.score ?? "—"}</strong>
                                  {ranked && (
                                    <span className="score-bar">
                                      <i
                                        style={{ width: `${ranked.score}%` }}
                                      />
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`status-pill ${selected ? "selected" : ranked ? "eligible" : "muted"}`}
                                >
                                  {selected ? t.winner : quoteStatus(quote)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {winner && (
                    <div className="decision-strip">
                      <div>
                        <span className="decision-icon">
                          <Scale size={19} />
                        </span>
                        <div>
                          <small>{t.reason}</small>
                          <strong>
                            {winner.supplierName} ·{" "}
                            {money(winner.priceFen, locale)}
                          </strong>
                          <p>
                            {t.price} {rank[0]?.breakdown.price}/100 ·{" "}
                            {t.reputation}{" "}
                            {winner.reputation == null
                              ? t.noData
                              : `${rank[0]?.breakdown.reputation}/100`}{" "}
                            · {t.speed} {rank[0]?.breakdown.speed}/100
                          </p>
                        </div>
                      </div>
                      <button
                        className="primary-btn compact"
                        disabled={busy}
                        onClick={() => {
                          setView("payment");
                          if (!tender.payment) advance("prepare");
                        }}
                      >
                        {tender.payment ? t.payment : t.prepare}
                        <ArrowRight size={17} />
                      </button>
                    </div>
                  )}
                  {!rank.length && (
                    <div className="empty-inline">{t.noEligible}</div>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <Scale size={28} />
                  <strong>{t.noTask}</strong>
                  <p>{t.noTaskHint}</p>
                  <button
                    className="outline-btn"
                    onClick={() => setView("overview")}
                  >
                    {t.back}
                  </button>
                </div>
              )}
            </section>
          )}
          {view === "payment" && (
            <section className="data-section">
              <div className="section-heading">
                <div>
                  <span className="section-index">03 / PAYMENT</span>
                  <h2>{t.invoice}</h2>
                </div>
                {tender && (
                  <button
                    className="icon-btn"
                    title={t.refresh}
                    onClick={refresh}
                    disabled={busy || local}
                  >
                    <RefreshCw size={17} />
                  </button>
                )}
              </div>
              {tender?.payment ? (
                <>
                  <div className="payment-layout">
                    <div className="invoice-panel">
                      <div className="invoice-top">
                        <span className="invoice-symbol">
                          <Wallet size={24} />
                        </span>
                        <div>
                          <small>{t.paymentVerified}</small>
                          <strong>
                            {tender.payment.simulated
                              ? tender.status === "completed"
                                ? t.simulated
                                : t.demo
                              : tender.status === "completed"
                                ? t.verified
                                : t.awaiting}
                          </strong>
                        </div>
                      </div>
                      <div className="invoice-amount">
                        <small>{t.amount}</small>
                        <strong>
                          {money(tender.payment.amountFen, locale)}
                        </strong>
                      </div>
                      <dl className="invoice-details">
                        <div>
                          <dt>{t.merchant}</dt>
                          <dd>{winner?.supplierName}</dd>
                        </div>
                        <div>
                          <dt>{t.order}</dt>
                          <dd className="mono">{tender.payment.orderNo}</dd>
                        </div>
                        <div>
                          <dt>{t.resource}</dt>
                          <dd className="mono">{tender.payment.resourceId}</dd>
                        </div>
                        <div>
                          <dt>{t.expires}</dt>
                          <dd>{date(tender.payment.expiresAt, locale)}</dd>
                        </div>
                      </dl>
                    </div>
                    <div className="payment-side">
                      <div className="secure-line">
                        <ShieldCheck size={20} />
                        <strong>{t.secured}</strong>
                      </div>
                      <p>
                        {tender.payment.simulated
                          ? t.paymentDemoHint
                          : t.paymentHint}
                      </p>
                      {tender.payment.simulated ? (
                        <>
                          <div className="simulation-label">
                            <LockKeyhole size={17} />
                            {t.demoRule}
                          </div>
                          <button
                            className="primary-btn"
                            disabled={busy || tender.status === "completed"}
                            onClick={() => advance("pay")}
                          >
                            {tender.status === "completed"
                              ? t.simulated
                              : t.simulate}
                            <ArrowRight size={18} />
                          </button>
                        </>
                      ) : (
                        <button
                          className="outline-btn"
                          disabled={busy}
                          onClick={refresh}
                        >
                          <RefreshCw size={17} />
                          {t.refresh}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="empty-state">
                  <Wallet size={28} />
                  <strong>{t.noPayment}</strong>
                  {tender?.award && (
                    <button
                      className="primary-btn compact"
                      disabled={busy}
                      onClick={() => advance("prepare")}
                    >
                      {t.prepare}
                      <ArrowRight size={17} />
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
          {view === "report" && (
            <div className="report-grid">
              <section className="data-section">
                <div className="section-heading">
                  <div>
                    <span className="section-index">04 / DELIVERY</span>
                    <h2>{t.report}</h2>
                  </div>
                </div>
              {visibleReport ? (
                  <>
                    <div className="report-heading">
                      <span className="report-icon">
                        <FileText size={25} />
                      </span>
                      <div>
                        <span className="status-pill selected">
                          {t.purchaseComplete}
                        </span>
                        <h3>{visibleReport.title}</h3>
                      </div>
                    </div>
                    {effectiveMode === "demo" && (
                      <p className="report-warning">{t.reportDisclaimer}</p>
                    )}
                    <p className="report-summary">{visibleReport.summary}</p>
                    <h4>{t.findings}</h4>
                    <ul className="findings">
                      {visibleReport.findings.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                    <h4>{t.sources}</h4>
                    <div className="sources">
                      {visibleReport.sources.map((item, index) => (
                        <a
                          key={index}
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink size={16} />
                          <span>{item.title}</span>
                          <small>{date(item.accessedAt, locale)}</small>
                        </a>
                      ))}
                    </div>
                    {tender.reportHash && (
                      <div className="hash-line">
                        <small>{t.reportHash}</small>
                        <code>{tender.reportHash}</code>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="empty-state">
                    <FileText size={28} />
                    <strong>{t.noReport}</strong>
                  </div>
                )}
              </section>
              <section className="audit-section">
                <div className="section-heading">
                  <div>
                    <span className="section-index">TRACE / EVENTS</span>
                    <h2>{t.audit}</h2>
                  </div>
                </div>
                {tender?.events?.length ? (
                  <ol className="timeline">
                    {[...tender.events].reverse().map((item) => (
                      <li key={item.id}>
                        <span className="timeline-dot" />
                        <div>
                          <strong>
                            {t[eventLabels[item.type]] || item.type}
                          </strong>
                          <time>{date(item.at, locale)}</time>
                          {item.detail?.orderNo && (
                            <small className="mono">
                              {item.detail.orderNo}
                            </small>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="empty-state">
                    <Clock3 size={26} />
                    <strong>{t.noTask}</strong>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
