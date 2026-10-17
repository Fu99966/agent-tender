# 技术说明：Agent Tender 2.0

## 赛道与 Sponsor 技术

项目主投 **PAYATHON 2026 · Machine Pay**。支付宝 AI 付的 Machine Pay 采用 `402 Payment Required`、`Payment-Needed`、`Payment-Proof`、商户支付凭证核验和履约确认构成按次付费链路。本项目把这条链路放进一个多商户竞争采购场景，而不是把“付款”当成孤立按钮。

官方参考：[赛道说明](https://aipay.alipay.com/community/events/payathon-2026)、[Machine Pay 接入指南](https://aipay.alipay.com/docs/ai-receive/MACHINE_PAY.html)、[支付验证接口](https://aipay.alipay.com/docs/ai-receive/api-list/alipay-aipay-agent-payment-verify.html)。

## 核心架构

```text
用户 / 双语 React 控制台
          |
          v
采购 API（Express） ---- PostgreSQL：任务、报价、授标、订单引用、审计事件
          |
   报价与付费服务请求
          |
          +---- 商户 A：报价签名 + 402 + 支付核验 + 报告 + 履约回执
          +---- 商户 B：独立部署，同一协议
          +---- 商户 C：独立部署，同一协议
                         |
                         +---- 支付宝开放平台：payment.verify / fulfillment.confirm

采购 Agent CLI ---- 支付宝官方买方付款能力（用户确认）
```

前端入口为 `src/Payathon.jsx`；采购服务为 `server/payathon.js`；评分和演示数据在 `shared/tender.js`；账单核对与报价验签在 `server/paymentProtocol.js`；PostgreSQL / 内存存储在 `server/tenderStore.js`；独立商户模板在 `merchant/index.js`；命令行 Agent 在 `bin/agent-tender.mjs`。

## 关键流程

1. `POST /api/tenders` 创建任务，预算转换为整数分，随机 owner token 在客户端生成，服务端只保存哈希。`Idempotency-Key` 防重复创建。
2. `POST /api/tenders/:id/collect-quotes` 向配置的商户 `POST /quote` 并验 Ed25519 报价签名。演示模式仅使用三家明确标记的模拟商户。
3. `POST /api/tenders/:id/award` 过滤无效、过期、不可用和超预算报价，按权重评分。无历史信誉时，UI 显示“暂无数据”，算法采用 50/100 的中性分。冻结中标 `quoteId`、`sellerId`、`priceFen`。
4. `POST /api/tenders/:id/prepare-payment` 请求中标商户 `POST /deliver`，必须得到 HTTP 402 和 `Payment-Needed`。核对币种、金额、商户 ID、服务 ID、资源 ID、订单号和截止时间。账单签名交由支付宝官方买方能力校验；采购服务不自称替代此验签。
5. 买方通过官方能力完成用户确认后，CLI 以 `Payment-Proof` 请求头调用 `POST /api/tenders/:id/evidence`。平台只将凭证转发到预配置商户 HTTPS 地址，不写库或日志。
6. 商户调用 `alipay.aipay.agent.payment.verify`，检查 `active`、金额、`out_trade_no`、`resource_id`、`trade_no` 并使用 PostgreSQL 唯一约束防跨订单重复履约。报告生成后调用 `alipay.aipay.agent.fulfillment.confirm`，结果和脱敏交易引用回到平台。平台展示报告与事件记录。

## 接口与状态

| 接口 | 作用 |
| --- | --- |
| `GET /api/bootstrap` | 模式与公开商户信息 |
| `POST /api/tenders` | 创建任务 |
| `POST /api/tenders/:id/collect-quotes` | 拉取报价 |
| `POST /api/tenders/:id/award` | 冻结中标方 |
| `POST /api/tenders/:id/prepare-payment` | 获取并核对 402 账单 |
| `POST /api/tenders/:id/evidence` | 转发官方付款凭证并保存商户核验结果 |
| `POST /api/tenders/:id/demo-pay` | 仅演示模式模拟付款与交付 |
| `POST /api/tenders/:id/cancel` | 支付准备之前取消 |
| `GET /api/tenders/:id`、`GET /api/tenders/:id/events` | 查询任务与审计事件 |

当前状态：`created → quotes_received → awarded → awaiting_confirmation → completed`，以及支付准备前的 `cancelled`。超预算或报价失效时不能授标。真实支付验证失败、商户不可用等错误不会被标为完成；待后续引入显式失败状态和补偿流程。

## 商户部署与安全边界

每家真实商户独立配置自己的 `SELLER_ID`、`SERVICE_ID`、支付宝应用密钥和 `QUOTE_PRIVATE_KEY`。平台 `SUPPLIERS_JSON` 登记固定 HTTPS 端点及对应公钥，不接受用户请求里的任意商户 URL。商户模板使用支付宝 Node SDK调用 `payment.verify` 与 `fulfillment.confirm`，但必须在商户实际开通产品能力后，用官方沙箱及真实商户配置做联调；当前仓库没有这些凭证，**不能据此宣称实网支付已接通**。

商户 `REPORT_API_URL` 必须提供真实研究服务；演示报告只供流程展示。生产环境还应增加反向代理限流、请求鉴权、密钥管理、报告服务超时控制、交易异常告警，以及履约回执失败后的可靠重试队列。数据库中不持久化原始 `Payment-Proof` 和应用私钥。

## 模式与持久化

- `PAYMENT_MODE=demo`：完整模拟流程，模拟账单、模拟凭证与示例报告，无真实资金流。
- `PAYMENT_MODE=sandbox`：只请求配置的商户沙箱端点；需要商户沙箱凭证和买方沙箱能力。
- `PAYMENT_MODE=live`：只请求配置的正式商户端点；需要真实商户开通、用户授权及正式凭证。
- 未设置 `DATABASE_URL`：内存演示。设置后自动创建 PostgreSQL 表并持久化任务。
- vnext 静态页：若 API 不可用，启用浏览器端静态演示，界面单独标记。

## 后续迭代

1. 与三家真实独立商户完成准入、报价协议及沙箱联调，接入真实的有来源链接的企业公开信息研究服务。
2. 增加报价 SLA、履约质量反馈和可解释信誉模型，避免新商户受到历史数据缺失的不合理惩罚。
3. 增加付款中、核验失败、服务失败、订单过期的持久状态与可靠重试；引入订单级幂等与回执 outbox。
4. 增加服务端用户账户、组织权限、预算审批与可导出审计报表。
