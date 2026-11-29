# skills 详情页与筛选视图实现

## Goal

按 skillry.dev 实测的信息架构，把 skills-web 从「市场列表页 + 3 组占位路由」
补齐为可访问的技能详情页与分类筛选视图：点开卡片看到完整详情（版本号、
一句话用途、媒体画廊、交付清单、适用性、准备事项、标签云），点开浏览区块
条目（输出类型/职业角色/Coding Agent）筛选出对应技能。

**用户价值**：市场卡片只承载「预览图 + 名称 + 统计」，用户判断「能不能解决
我的问题」只能靠详情页；占位页让所有浏览入口成为死路。本任务把 11-24 已
入库的详情字段真正展示出来，并让分类浏览可用。

## Background（实测证据）

调研方式：REA `capture_browser_scenario` 无头实测 skillry.dev zh 版 6 页
（列表页 + `output/slides` 分类页 + 4 类输出详情页：video `bs-plush-crew-launch-video` /
slides `bs-audio-report-deck` / web `bs-dot-avatar-maker` / image
`bs-headspace-style-og`），DOM + `data-testid` 快照留存于会话 tmp/。

**详情页骨架**（4 类输出一致）：面包屑 → 双栏 hero（左画廊 / 右 sticky 采集卡）
→ 适配卡 → 相似 Skill 横滑 → offer 三列（你将获得/适合/不适合 + 标签云）→
关于此 Skill（你说气泡 + 可折叠准备事项）→ 用户评价 → 常见问题。采集卡内容
序：推荐徽章 → 标题+版本号 → 一句话用途 → 热门徽章 → 四统计 → 特性图标 →
价格三态 → 订阅横幅 → 安装/下载 ZIP → 描述 → 职业胶囊 → 更新日期。

**按输出类型差异**：web 支持付费 + 在线试用横幅、guide 最简；slides guide 内
多长文小节（怎么用 5 步/示例/语言与音色/费用）；video 画廊首位是视频；
image 最简。

**数据契约已就绪**（11-24-skills-detail-schema 归档任务）：`SkillRecord`
（[skills.ts](apps/skills-web/src/api/skills.ts)）已含全部详情字段；mock 富
种子 id=1；`skillsApi.get(id, locale)` 支持译文回落。**数据层零改动**，
本任务只做 UI + 路由 + i18n。缺口：FAQ 与评论列表无字段（省略，D3）；
无 slug 列（详情路由用数字 id，D1）。

**宿主路由证据**：portal `activeRule: '/skills'` 前缀匹配
（[subapp-layer.tsx](apps/portal-web/src/micro/subapp-layer.tsx) `pathname.startsWith`），
`/skills/skill/1` 自动命中——宿主零改动。

## Requirements

### R1 详情页路由与数据加载

- R1.1 新增 `/skill/:id` 路由（数字 id）；非法/不存在 id 渲染「不存在」态
  + 返回市场页链接。
- R1.2 市场页卡片可点击：`SkillCard` 加可选 `href` prop，Link 包裹缩略图 +
  标题行；hover 操作层（喜欢/收藏/编辑/删除）行为不变。
- R1.3 详情经 `skillsApi.get(id, i18n.language)` 拉取（译文覆盖 + 基线回落；
  语言切换不重拉）；加载/失败态复用市场页先例。

### R2 详情页区块（按实测顺序；空数据省略规则见各项）

- R2.1 面包屑：Skills / {输出类型} / {标题}；输出类型链 `output/:slug`
  （ENTRY_ICON_FILE 正查），标题段不链。
- R2.2 双栏 hero（lg:grid-cols-2，右栏 sticky）。采集卡内容序：标题+版本号
  （version 缺省不渲染）→ taskExpression → 四统计（score/downloads/likes/
  bookmarks，tabular-nums + sr-only i18n）→ 价格三态（free=「免费」；
  paid=金额+立即购买，点击 toast「购买功能未接入」；requires_key=priceNote
  徽章）→ 安装行（「在 Agent 中安装」点击 toast「未接入」；「下载 ZIP」
  packageUrl 有值才可点，无值 disabled+tooltip）→ 描述段（description 空
  回落 summary）→ 职业胶囊（roles 前 3 链 `role/:slug`，未命中角色纯胶囊）→
  更新日期。订阅横幅不做（无订阅体系）。
- R2.3 画廊：主媒体 + 3/5 列缩略卡（本地 activeIndex）；视频可排首位；
  media 空渲染 tone 渐变占位（TONE_CLASS 从 skill-card.tsx 导出复用）。
- R2.4 适配卡：运行于 agent 芯片（AgentAvatarIcon）+ generatesWith +
  usesTools 文本胶囊。
- R2.5 相似 Skill 横滑：pickSimilar 纯函数（outputTypes 交集优先，downloads
  降序，同输出类型补齐，前 8，排除自身）；卡片复用 SkillCard。
- R2.6 offer 三列 + 标签云：deliverables/goodFit/notFor 三列，空列省略，
  全空整节省略；tags 四桶——scenarios/tasks 值命中本站 scenes 值域才渲染
  为链接胶囊，否则纯胶囊（降级路径）；highlights 纯展示；styles 保留原文
  不译（11-24 i18n 契约）；标签 t() 解析结果 === key 时跳过不渲染。
- R2.7 关于此 Skill：demoExamples[0]「你说」气泡（prompt + 成品图）+
  requirements 四段 dt/dd 折叠区 + 展开按钮；两者皆空整节省略。
- R2.8 用户评价：score+reviewsCount 汇总 + 「暂无评价」；score null 整节
  省略；不做假评论数据。
- R2.9 常见问题：不渲染（无字段，不做静态固化文案）。

### R3 分类筛选视图（替代占位页；形态 = 市场页整页 + 预置筛选，用户决策 D6）

- R3.1 `output/:slug`、`role/:slug`、`agent/:slug` 三路由 element 换成
  MarketplacePage；`usePresetFilters()` 读 useParams 经反查表生成初始筛选
  （output→中文键 / role→中文键 / agent→缩写码），作为 `active` useState
  初始值——用户可继续增删筛选，清除后即普通市场页。
- R3.2 反查表单一事实源：从 browse-section.tsx 既有正向表派生导出；agent
  新增 `AGENT_SLUG_BY_CODE`（`agentSlug(name)` kebab 纯函数放 agent/data.ts），
  AGENT_ITEMS 由其前 5 项派生。未知 slug → 按无预置渲染（静默回落市场页，
  不跳转不 404）。
- R3.3 slug 命中时渲染分类说明条（图标 + 筛选值 + 清除筛选链接）；其余
  版式（侧栏/工具栏/页脚）与市场页一致，不抽独立精简页。
- R3.4 数据源：`skillsApi.list()` 本地过滤，不新增接口。
- R3.5 删除 `browse-placeholder.tsx` 与 `skills.placeholder.*` i18n 键。

### R4 i18n 与种子

- R4.1 `skills.detail.*` 两语言包全量键（清单见 design §5）；富种子用到的
  tag key（`skills.tag.task.*` 等）补齐；en-US 同键全量翻译。
- R4.2 mock 种子：id=2 → paid（price_amount 4.99）、id=3 → requires_key
  （price_note + requires_api_key）；其余维持极简态（空壳省略 AC 的验证对象）。
- R4.3 `main.tsx` 挂 `<ToastRegion/>`（notify toast 出口；集成态无 onNotify
  通道 → 本地渲染，不扩 props 契约）。

## Acceptance Criteria

- [ ] 市场页点卡片进入 `/skill/:id`；富种子 id=1 渲染全部区块（版本号/价格/
  统计/画廊/清单/适用性/准备事项/标签云/相似横滑）
- [ ] 极简条目（非富种子）不崩、空壳区块按省略规则不渲染
- [ ] 价格三态分支各自可见（id=1 free、id=2 paid、id=3 requires_key）
- [ ] zh-CN/en-US 两语言包 key 齐全，切语言详情页文案随动
- [ ] 15 个已发 slug（4 output + 6 role + 5 agent）渲染对应筛选结果，
  未知 slug 静默回落市场页
- [ ] `pnpm --filter @zanelab/skills-web lint`、`test`、`build` 全绿；
  新增/改动组件有测试（use-preset-filters 单测、detail-page 测试、
  卡片链接断言、agent-page.test.tsx 重写）
- [ ] 明暗两主题无对比度破例（base-content/base-100 语义 token，不抄
  参考站固定色值）

## Out of Scope

- 参考站分类页的 SEO 长文、首个 skill 精选卡、订阅方案、CTA 区
- FAQ 区块（无字段；不做静态文案）
- 真实安装流程与购买后端（按钮 → toast「未接入」）
- 喜欢/收藏后端持久化（沿用卡片本地状态先例）
- 采集参考站新图标/插画资源
- slug 列与 SEO URL 化（详情页用数字 id）

## Key Decisions

- D1 详情路由用数字 id：skills 表无 slug 列，加列涉及 DB 迁移+种子+唯一
  约束，超出本任务范围。
- D2 相似 Skill 客户端计算（同 11-24 决策：不建列）。
- D3 FAQ 与评论列表省略（无字段）。
- D4 筛选视图复用市场页数据源本地过滤，不新增接口。
- D5 宿主零改动（activeRule 前缀匹配已覆盖子路由，11-27 先例验证）。
- D6 筛选视图 = 市场页整页 + 预置筛选（用户 2026-11-28 选定，弃独立精简页）。
- D7 paid「立即购买」/安装按钮点击 → notify toast「未接入」（用户 2026-11-28
  接受 toast 方案）。

## Notes

- 版式/间距/色值映射细则（tailwind 类与语义 token 对照表）见 design.md §3.3。
- 全部改动限于 `apps/skills-web/`，回滚 = revert 提交。
