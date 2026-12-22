# Agent Tender 2.0：会比价的 AI 服务采购 Agent

![Agent Tender 封面：预算内比价，确认后再付款](docs/cover.jpg)

**参赛方向：PAYATHON 2026 · Machine Pay。** 用户提出企业公开信息研究需求并设定人民币预算；采购 Agent 向多家独立服务商询价，按价格、信誉与交付速度确定中标方，核对 HTTP 402 账单，在用户确认付款后获取报告与交易审计记录。

> 当前可完整运行的是**演示模式**，三家供应商和付款均为模拟。仓库提供真实商户接入模板，但尚未配置独立商户的支付宝应用、服务 ID、密钥及真实研究服务，因此不声称已产生真实支付宝交易。

- 在线静态演示：[https://ibfdbx.vnxt.cc](https://ibfdbx.vnxt.cc)
- 支付宝协议：[Machine Pay 产品接入指南](https://aipay.alipay.com/docs/ai-receive/MACHINE_PAY.html)
- 技术说明：[docs/TECHNICAL.md](docs/TECHNICAL.md)
- 参赛提交文案：[docs/HACKATHON_SUBMISSION.md](docs/HACKATHON_SUBMISSION.md)
- 演示视频脚本：[docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)

## 功能

1. 输入企业、研究问题、最高预算和价格 / 信誉 / 速度权重。
2. 三家演示商户返回同规格报价；服务端排除超预算、过期或不可用报价，并公开各项得分。没有成交记录的商户显示“暂无数据”，评分时使用中性值 50。
3. 自动冻结中标报价。商户的付费接口返回 `402` 和 `Payment-Needed`；采购端逐项检查收款商户、服务 ID、金额、资源 ID、订单有效期。
4. 演示模式使用模拟凭证完成交付，界面始终显示“模拟支付”。真实模式仅在商户通过 `alipay.aipay.agent.payment.verify` 核验 `Payment-Proof` 后标为“商户核验通过”。
5. 展示报告、来源链接、订单引用和事件时间线；网页支持简体中文与英文。

## 安装与运行

需要 Node.js 20+ 和 npm。PowerShell：

```powershell
git clone https://github.com/Fu99966/agent-tender.git
cd agent-tender
npm install
Copy-Item .env.example .env
npm run dev
```

打开 [http://localhost:5173](http://localhost:5173)。`npm run dev` 同时启动 Vite 与 Express API（端口 8787）。不设置 `DATABASE_URL` 时使用内存存储，重启后任务会丢失；设置 PostgreSQL 连接串后自动创建 `tenders` 表。

生产构建及服务：

```powershell
npm run build
npm start
```

打开 [http://localhost:8787](http://localhost:8787)。在线 vnext 入口是静态构建，连接不到 API 时自动切换到浏览器内的**静态演示**，不会触发真实支付。

测试：`npm test`；构建与测试：`npm run verify`。

## 采购 Agent CLI

```powershell
npm run agent -- create "示例企业" "整理公开业务信息与近期动态，并附可核查来源" 3.00
```

输出任务 ID 和一次性的 `TENDER_TOKEN`。在当前终端设置该 token 后：

```powershell
$env:TENDER_TOKEN="上一步输出的 token"
npm run agent -- quotes <任务ID>
npm run agent -- award <任务ID>
npm run agent -- prepare <任务ID>
npm run agent -- demo-pay <任务ID>
npm run agent -- status <任务ID>
```

演示模式的 `demo-pay` 仅模拟支付。真实或沙箱模式下，`prepare` 输出核对后的 `Payment-Needed`，买方必须使用[支付宝官方买方付款能力](https://aipay.alipay.com/wallet-guide)获得**用户确认**和 `Payment-Proof`，再经标准输入提交给 `complete`。不要把付款凭证放入命令参数、网页表单、代码仓库或日志。

## 接入真实商户

三家独立商户应分别部署 `merchant/index.js`，各自持有支付宝应用、收款身份、服务 ID、报价签名密钥及研究报告服务。模板提供：

- `GET /capabilities`：商户能力与价格信息。
- `POST /quote`：生成 Ed25519 签名报价。
- `POST /deliver`：首次返回 402 账单；收到 `Payment-Proof` 后调用官方支付验证接口，核对金额、订单、资源及交易号，取得报告并调用履约确认接口。

每家商户设置不同的 `MERCHANT_ID`、`SELLER_ID`、`SERVICE_ID`、`QUOTE_PRIVATE_KEY`、`ALIPAY_APP_ID`、`ALIPAY_PRIVATE_KEY`、`ALIPAY_PUBLIC_KEY`、`REPORT_API_URL` 和 `DATABASE_URL`。`QUOTE_PRIVATE_KEY` 对应的公钥注册在采购平台的 `SUPPLIERS_JSON` 中。详情见 [.env.example](.env.example) 和[技术说明](docs/TECHNICAL.md)。没有真实商户配置时，不能开启有效真实交易。

平台配置 `PAYMENT_MODE=sandbox` 或 `PAYMENT_MODE=live`、`DATABASE_URL`、`SUPPLIERS_JSON` 后才会请求独立商户。商户 URL 必须是 HTTPS，商户 `SELLER_ID` 必须不同。前端通过 `VITE_API_BASE_URL` 指向采购 API。首版款项直接付给中标商户，平台不声称自动抽佣或分账。

## 安全与现有限制

- 预算以整数分保存；任务用随机 owner token 授权，服务端只保存其 SHA-256 摘要。真实部署应通过 HTTPS、反向代理限流和密钥管理服务保护商户及平台。
- 报价签名由采购平台核验；支付宝账单签名应由官方买方支付能力校验。平台只比较账单和冻结报价，不冒充支付宝验签。
- 平台不保存原始 `Payment-Proof`。支付核验由收款商户调用支付宝官方接口完成；平台记录的是**商户返回的脱敏核验结果**。
- 尚无独立商户凭证，也未完成支付宝沙箱与实网端到端验证。真实研究报告必须由商户配置的 `REPORT_API_URL` 提供，演示报告中的企业及来源是虚构样本。
- 旧版 Kite Passport 原型文件保留在仓库中供历史参考，不参与当前 PAYATHON 入口构建。

## 技术栈

React 19、Vite、Express 5、PostgreSQL、支付宝 Node SDK、Vitest。详见[架构与迭代计划](docs/TECHNICAL.md)。
