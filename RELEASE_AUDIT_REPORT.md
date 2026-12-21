# Pedrocchi Social Media Hub — V1.0 / V1.5 发布前审计报告

- 审计日期：2026-12-21（Asia/Shanghai）
- 审计分支：`cursor/release-audit-0bea`（基于 `cursor/seed-preview-demo-data-0bea` @ `6500a8b`）
- 审计范围：分支完整性、真实代码与界面交互、数据完整性、工程质量命令、安全修复
- 结论：**当前代码尚未达到 V1.0 / V1.5 正式发布门槛。** 六个业务页面、导入导出向导、JSON 备份预览和演示数据可以本地运行；备份可恢复性、工作区时区、多平台导出回导、公式注入防护和关键路径 E2E 仍构成发布阻塞。`main` 仍只有初始提交，不含应用代码。

本次只做审计和可安全落地的修复。未开发 V2.0，未接入第三方 API，未删除或覆盖任何分支。

---

## 1. 已完成模块

以下判断来自当前源码、单元测试和浏览器实测，不以文档勾选状态为准。

| 模块 | 实测结果 |
|---|---|
| Overview | `/overview` 可打开。演示数据下可见内容数、观看合计、触达合计、互动、加权互动率和目标达成。覆盖条分别显示观看、触达、曝光覆盖率。 |
| Content Planner | `/content-planner` 可打开。演示内容带 `[demo]` 标记。已实测新增内容、筛选入口、多平台内容组合行、行删除确认、撤销删除。 |
| Analytics | `/analytics` 可打开。创作者排名可见 `[demo] Giulia Bianchi`。观看与触达分列。分组柱状图包含观看、触达、曝光。Elena 的触达显示为 `—`，与空值语义一致。 |
| Creators | `/creators` 可打开。目录显示 `[demo] Elena Conti`、`[demo] Marco Rossi`、`[demo] Giulia Bianchi`，并提供新增、编辑、删除。删除创作者会把关联内容改为未分配。 |
| Reports | `/reports` 可打开。可见报告预览、周期与筛选摘要、附录局限说明，以及“导出 PDF”。PDF 走浏览器打印。 |
| Settings | `/settings` 可打开。只读展示工作区、品牌、时区 `UTC`、周起始周一。可导出 JSON、选择备份文件、查看恢复预览并确认恢复。可手动加载演示数据。 |
| CSV/XLSX Import & Export | 内容规划中的“导入 / 导出”对话框可打开。可下载模板、导出 CSV/XLSX、选择文件。导入流程包含解析、映射、校验、预览、重复检测和确认。默认重复策略为跳过。空指标单元格保持为空，不写成 0。 |
| JSON Backup & Restore | 设置页可导出完整 JSON。浏览器实测：导出后新增一条内容，再确认恢复，新增内容消失，`[demo] Espresso Reel` 仍在。恢复前有预览和确认。恢复写入使用同一 Dexie 事务。 |
| Demo Data | 首次创建本地工作区时写入带 `[demo]` 标记的创作者、活动、帖子和指标。顶部有演示数据横幅。清空后刷新不会自动重建；设置页可再次加载。 |

支撑能力也已落地：本地 IndexedDB、仓储端口、`scheduledAt` 与 `publishedAt` 分字段、软删除与恢复、导入确认门闩、中英界面。

---

## 2. 未完成模块

这些项目在 V1.5 文档中有明确验收要求，当前实现仍不完整。

1. **JSON 备份清单不完整。** 实测导出字段只有 `schemaVersion`、`exportedAt`、`workspace`、`brands`、`posts`、`metricSnapshots`、`creators`、`campaigns`、`assets`、`tags`。缺少 `appVersion`、记录计数和 checksum。
2. **恢复缺少发布级保护。** 没有恢复前自动备份、恢复后计数核验、失败回滚。恢复会清空当前工作区后写入备份内容。
3. **工作区时区未接入计算。** 设置页展示 `UTC`，但 Overview / Analytics / Reports 的日期区间使用浏览器本地日历日。设置页不能修改时区或周起始。
4. **多平台导出不是逐平台明细。** CSV/XLSX 按内容组合并为一行，指标取同组合计，URL、状态、日期、目标取主记录。
5. **Impressions 展示不完整。** 领域层会汇总 impressions，覆盖条和平台柱状图也会用到它；Overview / Analytics 的 KPI 卡没有曝光合计；CSV/XLSX 导出列不含 impressions；报告 KPI 表只列观看和触达。
6. **CSV/XLSX 导出没有公式注入防护。** 以 `=`、`+`、`-`、`@` 开头的标题或文案会原样写出。
7. **PDF 未达到 V1.5 版式验收。** 当前是浏览器打印。缺少页眉页脚页码、演示水印、数据新鲜度时间，以及与生成时间分开的数据更新时间。
8. **设置页能力不足。** 不能编辑时区、周起始，也不能一键清除演示数据或重置工作区。
9. **E2E 覆盖偏浅。** 现有 4 条路径只覆盖启动导航、创建后刷新、导入对话框关闭、演示数据后打开报告。文档要求的行内编辑、筛选、复制、删除撤销、导入校验、筛选导出、KPI、PDF、备份恢复尚未进入 E2E。
10. **`main` 尚未承载产品代码。** Origin 与 GitHub 的 `main` 都停在 `acb2cff` Initial commit，目录树为空。

---

## 3. 发现的 Bug

### 3.1 本次已安全修复

| ID | 严重级别 | 问题 | 修复 |
|---|---|---|---|
| B1 | P0 | `posts.list` 把单页上限卡在 200。规划器、分析、创作者删除解绑、演示数据检测都可能静默丢掉后续记录。 | 单页上限调整为 10,000，并新增 `listAllPosts` 分页拉全量。规划器、分析、创作者删除、演示数据检测改为走全量加载。补充 210 条列表测试。 |
| B2 | P0 | 清空内容后刷新会再次自动写入演示数据，用户数据边界被演示种子覆盖。 | 仅在首次创建工作区时自动写入。清空后不再重建。设置页文案已同步。 |
| B3 | P0 | 导入更新策略会把省略字段写回默认值：文案、链接、发布时间被清空；状态被写成 `draft`；内容类型被写成 `other`；带空标签列时标签被清空。 | 更新时只写入文件中实际提供的字段。补充回归测试。 |
| B4 | P1 | 既有 lint 错误阻止 `npm run lint` 通过。 | 修复 `useEscapeKey`、平台多选、目标进度浮层和报告页依赖问题。当前 lint 为 0 error。 |

### 3.2 仍然存在、本次未改产品行为的问题

| ID | 严重级别 | 问题 | 证据 |
|---|---|---|---|
| B5 | P0 | 多平台内容导出后再导入会丢失逐平台身份。 | 实测导出 `[demo] Cross-Platform Launch` 只有一行，`platforms=youtube,instagram`，`postUrl` 只保留 YouTube 链接 `https://example.com/demo/cross-youtube`，观看合计 `17600`（6400+11200）。Instagram 链接 `https://example.com/demo/cross-instagram` 和分平台指标不会出现在导出行中。回导后两条平台帖会共享这一份合计值和同一个 URL。 |
| B6 | P0 | 内容详情抽屉对多平台内容共用一个状态、计划时间、发布时间和 URL。保存时会把同一组值写到每个平台帖。 | `PostDetailDrawer` 草稿只有一组 `status` / `scheduledAt` / `publishedAt` / `postUrl`。 |
| B7 | P1 | 仅日期的导入值按浏览器本地午夜解析，再转成 UTC。重复检测用 ISO 字符串前 10 位当日期。 | 在 `Asia/Shanghai` 下，`2026-12-21` 会存成 `2026-12-20T16:00:00.000Z`，日期键变成 `2026-12-20`。 |
| B8 | P1 | 工作区时区字段不参与周期计算。 | `resolveDateRange` 使用 `startOfDay` / `endOfDay` 的运行环境本地时区；`useAnalyticsWorkspaceData` 不读取 `workspace.timezone`。 |
| B9 | P1 | URL 重复匹配只比较完整 URL，没有同时限定品牌和平台。 | `detectDuplicates` 在 URL 命中时直接返回第一条相同 `postUrl` 的记录。 |
| B10 | P1 | 导入提交按行写入，中途失败会留下部分已写入记录和指标快照。 | `commitImport` 没有包在同一事务中。 |
| B11 | P1 | 趋势图把观看、触达、互动画在同一条 Y 轴上。观看量远大于互动时，互动线会被压扁。 | `TrendChart` 只有一个 `YAxis`。界面文案写的是分列展示，实现仍共用纵轴。 |
| B12 | P2 | 单页 `list` 仍有 10,000 上限。超过该数量时，直接调用单页列表仍可能截断。全量加载路径已分页，当前演示数据远小于该上限。 | `dexiePostRepository.ts` |
| B13 | P2 | 生产包主脚本约 1.61 MB，构建提示超过 500 kB。不影响功能正确性，但会增加首次加载成本。 | `npm run build` |

---

## 4. 数据完整性风险

### 4.1 多平台内容关系

- 规划器和分析会按 `contentGroupId` 合并同一内容的多个平台帖，这一点在演示数据 `[demo] Cross-Platform Launch` 上可见。
- 存储层仍是“一条平台帖一行”。导出层把同组行压成一行，回导层再按 `platforms` 展开。展开后的每个平台会复制同一 URL、同一状态、同一日期和同一组合计指标。
- 详情抽屉保存时也会把一组 URL / 状态 / 日期写回所有兄弟平台帖。分平台发布时间和分平台链接无法在当前编辑界面保持独立。

### 4.2 Views / Reach / Impressions

- 聚合函数分别汇总 `views`、`reach`、`impressions`，没有把三者加成同一个指标。
- 空快照返回 `null`。创作者排名中 Elena 的触达显示 `—`。
- 覆盖条显示曝光覆盖率；平台柱状图包含曝光系列。
- KPI 卡、CSV/XLSX 导出和报告 KPI 表没有把曝光合计作为独立主指标展示。导出后再导入无法带回 impressions。

### 4.3 null 与 0

- 导入时空单元格保持缺失，不写快照。单元测试覆盖 `views=100` 且 `reach` 为空时只写入 views。
- 聚合时缺失值不按 0 累加；整组都缺失时合计为 `null`。
- 目标进度在实际值为 `null` 时显示无数据，实际值为 `0` 时按 0 计算。
- 演示数据包含 `reach: null` 的样本，用于区分未知和零。

### 4.4 导入重复检测

- 匹配顺序：externalId、postUrl、importKey、标题+平台+日期。
- 默认策略是跳过。界面提供更新和作为新记录导入。
- 仅标题相似不会直接合并。
- 日期键取 UTC 日期前 10 位，跨时区仅日期导入时可能漏检或错检。
- URL 匹配未限定平台。多平台回导后若多个平台帖共享同一 URL，后续更新可能命中错误的平台帖。
- 重复检测使用规划器已加载的未删除全量列表。本次修复后，该列表不再受 200 条上限影响。

### 4.5 备份恢复完整性

- 导出读取各表全量记录，不走帖子分页。浏览器导出得到 posts、metrics、creators、campaigns 计数，预览与文件一致。
- 确认恢复后，恢复前新增的内容被替换掉，原演示内容回到备份状态。
- 备份文件没有 checksum，损坏或被改动的文件只要仍能通过 schema 校验就会被接受。
- 恢复前不会自动下载当前工作区备份。一旦确认恢复，当前浏览器中的未备份改动会被替换。
- 软删除记录包含在 `posts.toArray()` 导出中，恢复后仍保留 `deletedAt`。这一点对完整备份是必要的。

### 4.6 删除和撤销

- 行删除和批量删除都会先 `window.confirm`，再软删除。
- 浏览器实测：创建 `Audit undo post`，确认删除后该行消失，出现“撤销删除”，点击后该行恢复。
- 撤销只保留最近一次删除的 ID 列表。刷新页面后撤销入口消失，记录仍保持软删除。
- 创作者删除会解绑其内容。该路径已改为全量加载后再解绑。

### 4.7 日期和时区

- `scheduledAt` 与 `publishedAt` 分字段保存。
- 工作区默认时区是 `UTC`，周起始默认周一，设置页只读展示。
- 周期计算和日期展示使用浏览器本地时区。用户所在时区与 `UTC` 不一致时，跨日边界的帖子可能落入相邻日期。
- 详情抽屉用浏览器本地时间编辑 `datetime-local`，保存时再转 ISO。
- 仅日期导入在非 UTC 时区会偏移到前一 UTC 日，见 B7。

---

## 5. 测试执行结果

执行环境：审计工作区当前代码，含本次安全修复。

| 命令 | 结果 |
|---|---|
| `npm run lint` | 通过。0 error，3 warning：`PlatformMultiSelectCell` 缺少 `finish` 依赖、`ContentPlannerPage` 使用 TanStack Table、`ReportsPage` 的 `useMemo` 缺少 `data`。 |
| `npm run typecheck` | 通过。 |
| `npm run test` | 通过。25 个文件，64 个测试。 |
| `npm run build` | 通过。产物 `dist/assets/index-CSipMcYW.js`。有大于 500 kB 的包体积提示。 |
| `npm run test:e2e` | 第一次在默认端口 `4173` 失败，因为本地预览服务已占用该端口。改用 `PLAYWRIGHT_PORT=4174 npm run test:e2e` 后，desktop Chromium 4/4 通过。 |
| `npm run test:e2e:tablet` | 使用 `PLAYWRIGHT_PORT=4174` 后，tablet Chromium 4/4 通过。该脚本是补充验证，用户要求的主命令是 `npm run test:e2e`。 |

浏览器实测覆盖：

- 总览、内容规划、数据分析、创作者、报告、设置六个页面
- 演示横幅与 `[demo]` 标记
- 新增内容
- 删除确认与撤销删除
- 导入导出对话框
- JSON 导出、恢复预览、确认恢复后的数据替换
- CSV 导出表头和多平台合并行

未纳入自动化、仍建议人工补测的项目：Chrome/Edge 打印 PDF、超过 200 条后的真实导入重复检测、公式型单元格导出、非 UTC 时区下的仅日期导入。

---

## 6. 发布阻塞问题

以下问题会阻止把当前分支当作 V1.0 / V1.5 正式发布：

1. **`main` 没有应用代码。** 现在把空 `main` 当作已发布版本，使用者拿到的会是初始空仓库。
2. **备份不能按 V1.5 要求恢复核验。** 缺少 checksum、`appVersion`、恢复前自动备份、恢复后核验和回滚。本地优先产品一旦误恢复或文件损坏，缺少可验证的退路。
3. **多平台导出回导会改写分平台 URL 和指标。** 这会直接破坏内容与平台数据关系。
4. **工作区时区未生效，仅日期导入会随时区偏移。** 周期统计和排期日期可能与设置页展示的 `UTC` 不一致。
5. **导出缺少公式注入防护。** 这是 V1.5 安全和 QA 清单中的明确项。
6. **关键发布路径缺少 E2E。** 删除撤销、导入确认、筛选导出、KPI、PDF、备份恢复还没有自动化门禁。
7. **文档勾选状态超前于实现。** `docs/QA_ACCEPTANCE.md` 多项已勾选，但不能作为发布依据。

在这些阻塞项关闭或被产品负责人书面接受为已知限制之前，不建议把任何开发分支合并为正式发布版 `main`。

---

## 7. 两个开发分支的差异

检查时本地、Origin、GitHub 指向一致。未发现漏推提交。本次没有删除、覆盖或强制推送任何分支。

| 分支 | 提交 | 说明 |
|---|---|---|
| `main` | `acb2cff` | 仅 Initial commit。`git ls-tree main` 为空。 |
| `cursor/import-planning-docs-0bea` | `1417e10` | 含 V1 应用代码和 v1.5 文档合并。 |
| `cursor/seed-preview-demo-data-0bea` | `6500a8b` | 在文档分支之上多 1 个提交：首次打开写入带标记的演示数据、演示横幅、相关测试和 README/QA 文案。 |
| `cursor/release-audit-0bea` | 审计提交 | 在演示数据分支之上增加本次安全修复和本报告。 |

`cursor/import-planning-docs-0bea` 是 `cursor/seed-preview-demo-data-0bea` 的祖先。两者差异只有提交 `6500a8b`，涉及 8 个文件：

- `README.md`
- `docs/QA_ACCEPTANCE.md`
- `src/application/demo/seedDemoData.ts`
- `src/application/demo/seedDemoData.test.ts`
- `src/components/layout/AppShell.tsx`
- `src/hooks/useWorkspaceBootstrap.ts`
- `src/i18n/messages.ts`
- `src/test/setup.ts`

从 `main` 到 `cursor/seed-preview-demo-data-0bea` 共 40 个提交，约 189 个文件。最新完整产品代码在演示数据分支，加上本审计分支上的安全修复。文档分支缺少演示数据自动写入，不能单独当作当前最新预览基线。

---

## 8. 推荐合并到 main 的具体方案

目标：让 `main` 拥有当前最完整代码，同时保留全部现有分支，便于回看文档合并和演示数据提交。

1. **先不要合并到 `main`。** 第 6 节的阻塞项仍然成立。当前更合适的动作是评审本审计分支，而不是发布。
2. **保留三条开发分支，不删除、不覆盖。**
   - `cursor/import-planning-docs-0bea`：文档与 V1 功能基线
   - `cursor/seed-preview-demo-data-0bea`：预览演示数据
   - `cursor/release-audit-0bea`：审计修复与本报告
3. **若只同步“当前最完整可运行代码”，以 `cursor/release-audit-0bea` 为唯一候选源。** 它包含文档分支、演示数据提交和本次安全修复。
4. **正式把代码送入空 `main` 时，使用普通合并提交，禁止 force push。** 建议顺序：
   1. 从 `cursor/release-audit-0bea` 向 `main` 开合并请求。
   2. 确认 `main` 仍是 `acb2cff`，且合并请求只引入现有历史，没有改写提交。
   3. 使用 merge commit 合并，保留 `1417e10`、`6500a8b` 和审计提交的祖先关系。
   4. 合并后分别在 Origin 与 GitHub 确认 `main` 含应用代码，再考虑把 GitHub 默认分支继续留在 `main`。
5. **在阻塞项关闭前，可以把审计分支作为预览分支继续使用。** 预览不等于 V1.0 / V1.5 发布。
6. **下一阶段只处理发布阻塞，不开始 V2。** 建议顺序：备份 checksum 与恢复前备份、多平台逐行导出回导、工作区时区与仅日期解析、导出公式防护、补齐删除/导入/备份 E2E。

---

## 附录 A. 本次安全修复涉及的文件

- `src/infrastructure/repositories/dexiePostRepository.ts`
- `src/application/posts/listAllPosts.ts`
- `src/hooks/useContentPlannerData.ts`
- `src/hooks/useAnalyticsWorkspaceData.ts`
- `src/hooks/useWorkspaceBootstrap.ts`
- `src/application/creators/deleteCreator.ts`
- `src/application/demo/seedDemoData.ts`
- `src/application/import/commitImport.ts`
- `src/application/import/importPipeline.test.ts`
- `src/infrastructure/repositories/localRepositories.test.ts`
- `src/lib/useEscapeKey.ts`
- `src/features/content-planner/components/PlatformMultiSelectCell.tsx`
- `src/features/content-planner/components/TargetProgressCell.tsx`
- `src/features/reports/pages/ReportsPage.tsx`
- `src/i18n/messages.ts`
- `README.md`

## 附录 B. 分支操作声明

- 已检查 `main`、`cursor/import-planning-docs-0bea`、`cursor/seed-preview-demo-data-0bea` 以及本审计分支。
- 已确认 Origin 与 GitHub 上上述三条既有分支的提交一致。
- 未执行 `branch -D`、`push --force`、`reset --hard` 或任何删除远程分支的操作。
