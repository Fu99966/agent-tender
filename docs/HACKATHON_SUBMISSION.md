# PAYATHON 2026 提交内容

**作品：** Agent Tender 2.0：会比价的 AI 服务采购 Agent

**赛道：** Machine Pay
**一句话介绍：** 让 AI 在预算内比较多家付费研究服务，选择最合适的报价，并解释每一次选标与付款。

## 可运行 Demo

在线静态演示：[https://ibfdbx.vnxt.cc](https://ibfdbx.vnxt.cc)。本地完整 Web + API 运行方法见仓库 README。默认流程无需钱包或商户密钥：输入任务、获取三家演示商户报价、自动选标、检查模拟 402 账单、模拟支付、查看报告及审计时间线。网页支持简体中文和英文，所有模拟内容均有显著标识。

## GitHub 仓库

[https://github.com/Fu99966/agent-tender](https://github.com/Fu99966/agent-tender)

README 包含项目功能、Node.js / PostgreSQL 安装方式、Web 与 CLI 运行方式、真实商户接入环境变量和当前限制。提交前需确认仓库远端已推送到最新版本。

## 产品演示视频

建议 2–3 分钟，按[演示脚本](DEMO_SCRIPT.md)录制。建议现场先展示演示模式的完整闭环，再解释真实模式所需的商户接入与用户付款确认，避免把模拟付款说成实网交易。

## 技术说明

详见 [TECHNICAL.md](TECHNICAL.md)。核心是报价签名、预算过滤与可解释评分、冻结中标报价、HTTP 402 `Payment-Needed` 账单核对、`Payment-Proof` 商户核验、履约回执及审计事件。商户代码模板调用支付宝官方接口；由于尚无独立商户应用及凭证，真实支付链路目前是**待联调状态**。
