# Otacation 阶段 1 设计文档：数据库持久化 + 国际化

## 概述

Otacation 是一个 Next.js 16 内部门户，用于 BestBrokers 驱动的券商开户流程自动化研究。当前所有状态存储在内存中，UI 全部为硬编码英文。

本设计覆盖**阶段 1**：将内存 store 迁移到 Postgres 持久化，并接入中英文国际化（默认中文）。阶段 2（真实 Playwright Runner + Artifact 文件存储）在本阶段预留接口，但不实现。

---

## 目标

1. 重启 dev server 后数据不丢失（Postgres 持久化）。
2. Dashboard 默认显示中文，支持中英文切换。
3. 所有现有 API 路由、页面组件无需修改 import 和调用逻辑。
4. 所有现有测试（Vitest + Playwright）继续通过。

---

## 技术选型

| 领域 | 选择 | 理由 |
|------|------|------|
| i18n 框架 | `next-intl` v4 | Next.js App Router 原生支持，服务端/客户端组件均可使用，类型安全 |
| 语言存储 | Cookie (`locale=zh\|en`) | 服务端组件首屏即可读取，无语言闪烁；不设 URL 前缀路由 |
| 数据库 | Postgres 17 | schema.sql 已存在，docker-compose 已配置 |
| 数据库访问 | `postgres` 库 + 手写 SQL | 已安装，轻量；6 张表规模无需 ORM |
| 种子数据 | `src/lib/seed.ts` | 应用启动时自动检测空表并插入种子 |

---

## 1. 数据库持久化

### 1.1 Schema 补全

现有 `schema.sql` 与 `src/lib/types.ts` 存在字段缺口。由于 schema 从未被应用过，直接修改 DDL 使其与 domain types 一一对应。

**变更清单：**

- `broker_targets`：新增 `enabled boolean`, `script_profile text`, `risk_notes text`, `jurisdictions text[]`, `previous_rank integer`, `trust_score text`
- `automation_runs`：新增 `broker_name text`, `operator text`, `summary text`
- `flow_steps`：新增 `started_at timestamptz`, `ended_at timestamptz`, `notes text`, `detected_labels text[]`, `sensitive boolean`
- `human_tasks`：新增 `broker_id text`, `broker_name text`, `created_at timestamptz`, `completed_at timestamptz`, `operator text`, `audit_trail text[]`
- `artifacts`：新增 `step_id text`, `privacy text`, `skipped_reason text`, `retention_days integer`
- `change_records`：新增 `broker_name text`, `baseline_run_id text`, `current_run_id text`, `changed_area text`, `severity text`, `analyst_decision text`, `summary text`, `created_at timestamptz`

所有核心查询字段平铺为列，`payload` JSONB 仅用于扩展/未来字段。外键关系保持不变。

### 1.2 Store 重写策略

重写 `src/lib/store.ts` 的内部实现，**保持所有导出函数签名不变**。

原函数与 SQL 映射：

| 函数 | SQL 操作 |
|------|----------|
| `getSourceSnapshot()` | `select * from bestbrokers_snapshots order by captured_at desc limit 1` |
| `replaceSourceSnapshot(s)` | 事务：`insert` snapshot；`delete from broker_targets`；批量 `insert` targets |
| `listBrokerTargets()` | `select * from broker_targets order by bestbrokers_rank` |
| `listRuns()` | `select * from automation_runs order by started_at desc` |
| `getRunDetail(id)` | 4 条并行 `select`（run + steps + artifacts + human_tasks） |
| `startMockRun(brokerId)` | 事务：`insert` run → steps → artifacts → human_tasks |
| `listHumanTasks()` | `select * from human_tasks order by created_at desc` |
| `completeHumanTask(id)` | `update human_tasks set status='completed', completed_at=now(), operator=$1` |
| `listChanges()` | `select * from change_records order by created_at desc` |
| `getBrokerMatrix()` | `select` targets + 聚合最新 run 和 stage 状态 |
| `getOperationalSummary()` | 聚合查询 |

### 1.3 数据初始化（Seed）

`src/lib/seed.ts` 封装种子逻辑，在 `getDb()` 首次被调用时检测 `broker_targets` 表是否为空。若为空，自动执行：

1. 插入一条 `BestBrokersSnapshot`
2. 插入 Top 20 `BrokerTarget`（调用 `createBestBrokersSnapshot`）
3. 插入 2 条 `AutomationRun`（一 paused、一 completed）
4. 插入对应的 `FlowStep`、`Artifact`、`HumanTask`
5. 插入 2 条 `ChangeRecord`

种子数据与当前内存 store 的硬编码数据一致，确保 UI 首次渲染效果不变。

### 1.4 连接初始化

`src/lib/store.ts` 开始 `import { getDb } from "@/lib/db"`，所有函数内部通过 `getDb()` 获取 SQL client。`getDb()` 首次被调用时，自动检查 `broker_targets` 表行数；若为空，调用 `src/lib/seed.ts` 的 `seedDatabase(db)` 完成初始化。

### 1.5 不改的部分

- `src/lib/bestbrokers.ts`：抓取逻辑不变（seed + optional live fetch）
- `src/lib/runner.ts`：仍是 mock 事件生成
- `src/lib/privacy.ts`：策略不变
- API 返回的 JSON 结构不变

---

## 2. 国际化（i18n）

### 2.1 文件结构

```
messages/
  zh.json
  en.json
next.config.ts     # 集成 next-intl/plugin
src/
  i18n/
    config.ts      # 支持语言 ['zh', 'en']，默认 'zh'
    request.ts     # 从 cookie 读取 locale，回退默认
    routing.ts     # next-intl 路由/导航配置
```

### 2.2 Cookie 策略

- Cookie 名：`locale`
- 值：`zh` 或 `en`
- 默认：`zh`
- 不设 URL 前缀路由（如 `/zh/dashboard`）
- 语言切换按钮写入 Cookie 后 `window.location.reload()` 刷新（与现有 action-panel 模式一致）

服务端组件通过 `next-intl/server` 的 `getTranslations()` 读取当前 locale。首屏无语言闪烁。

### 2.3 翻译文件分组

按 UI 区域分组，键名保持扁平前缀风格：

```json
{
  "brand": { "title": "Otacation", "subtitle": "券商流程监控" },
  "nav": {
    "dashboard": "仪表盘",
    "source": "BestBrokers 监控",
    "matrix": "券商矩阵",
    "tasks": "人工任务",
    "changes": "变更日志",
    "settings": "设置"
  },
  "metrics": {
    "topN": "Top N 目标",
    "enabledBrokers": "启用券商",
    "runsRecorded": "已记录运行",
    "pausedRuns": "暂停运行",
    "humanTasks": "人工任务",
    "changes": "变更"
  },
  "sections": {
    "sourceMonitor": "BestBrokers 监控",
    "brokerMatrix": "券商矩阵",
    "latestRun": "最新运行详情",
    "humanTasks": "人工任务队列",
    "changeLog": "变更日志"
  },
  "table": {
    "rank": "排名",
    "broker": "券商",
    "officialSite": "官网",
    "scriptProfile": "脚本配置",
    "lastRun": "上次运行",
    "openTasks": "待处理任务",
    "stages": "阶段",
    "latestSummary": "最新摘要"
  },
  "status": {
    "completed": "已完成",
    "passed": "通过",
    "paused": "暂停",
    "running": "运行中",
    "failed": "失败",
    "open": "待处理",
    "notRun": "未运行",
    "queued": "排队中",
    "skipped": "已跳过"
  },
  "stages": {
    "official-site": "官网",
    "signup": "注册",
    "email-verification": "邮箱验证",
    "profile": "资料",
    "suitability": "适当性",
    "kyc": "KYC",
    "poa": "POA"
  },
  "privacy": {
    "sensitive": "敏感",
    "capturable": "可采集",
    "skippedReason": "敏感 KYC/POA 或身份验证页面，未保存原始截图"
  },
  "actions": {
    "refreshSource": "刷新源数据",
    "startMockRun": "开始模拟运行",
    "completeTask": "完成任务"
  },
  "safety": "安全策略：Cloudflare、CAPTCHA、滑块、邮箱验证、MFA、活体检测、KYC 和 POA 关卡均为人工辅助检查点。敏感截图和身份证件不会被保存。",
  "errors": {
    "unknownBroker": "未知券商目标",
    "runNotFound": "运行未找到",
    "taskNotFound": "任务未找到"
  }
}
```

### 2.4 组件适配

| 组件 | 方式 |
|------|------|
| `src/app/layout.tsx` | 服务端 `getTranslations()` 设置 metadata |
| `src/app/page.tsx` | 服务端 `getTranslations()`，通过变量替换所有硬编码字符串 |
| `src/components/action-panel.tsx` | 客户端 `useTranslations()` hook |

### 2.5 需要替换的硬编码字符串

- `page.tsx`：约 30 处可见文案（标题、段落、表头、Badge、脚注）
- `layout.tsx`：metadata title/description
- `action-panel.tsx`：按钮文案和 title

---

## 3. 阶段边界

### 3.1 阶段 1 实现范围

- [ ] 补全 `schema.sql` DDL
- [ ] 重写 `src/lib/store.ts` 为 Postgres 实现
- [ ] 创建 `src/lib/seed.ts` 初始化脚本
- [ ] 安装 `next-intl`，在 `next.config.ts` 中集成 `next-intl/plugin`
- [ ] 创建 `messages/zh.json` 和 `messages/en.json`
- [ ] 创建 `src/i18n/*.ts` 配置文件
- [ ] 替换 `layout.tsx`、`page.tsx`、`action-panel.tsx` 中的硬编码字符串
- [ ] 在 action-panel 添加语言切换按钮
- [ ] 更新/补充单元测试和 E2E 测试

### 3.2 阶段 1 不改的范围

- `bestbrokers.ts` 抓取逻辑（仍为 seed + optional live fetch）
- `runner.ts` 事件生成（仍为 mock）
- `privacy.ts` 策略
- API 返回的 JSON 数据结构
- 外部依赖列表（除新增 `next-intl`）

### 3.3 阶段 2 预留接口

阶段 2（真实 Playwright Runner + Artifact 存储）需要以下已预留的字段/结构：

- `automation_runs.browser_session_ref`：阶段 1 存 mock 值，阶段 2 存真实 Playwright session ID
- `artifacts.uri`：阶段 1 存字符串占位，阶段 2 存真实文件路径
- `broker_targets.script_profile`：阶段 1 存 `"generic-onboarding-v1"`，阶段 2 用于选择不同自动化脚本
- `docker-compose.yml` 中的 `ARTIFACT_ROOT`：阶段 1 不读，阶段 2 作为截图存储根目录

---

## 4. 验收标准

1. `npm run dev` 启动后，Dashboard 默认显示中文。
2. 点击语言切换按钮后，Cookie `locale` 变为 `en`，页面刷新后显示英文。
3. 重启 dev server 后，Dashboard 数据与重启前一致（Postgres 持久化）。
4. API 路由返回的数据来自 DB 查询，而非内存对象。
5. `npm run test` 全部通过。
6. `npx playwright test` 全部通过（E2E 测试可能需要调整选择器以匹配翻译后的文案）。

---

## 5. 风险与缓解

| 风险 | 缓解 |
|------|------|
| next-intl 与 Next.js 16 兼容性 | 使用 next-intl v4，官方支持 Next.js 16 |
| 服务端组件无法读取 Cookie | next-intl 的 `createRequestConfig` 支持从 headers/cookies 读取 |
| Playwright E2E 选择器依赖英文文案 | Playwright 测试通过 `setCookie` 在测试前置中固定 `locale=en`，确保 E2E 始终跑在英文环境，选择器无需改动 |
| DB 连接失败导致 dev server 无法启动 | seed 逻辑在首次查询时懒执行，连接错误正常抛出，不阻塞启动 |
