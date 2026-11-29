# Design — skills 详情页与筛选视图

## 1. 路由与页面边界

```
App.tsx（改动）
  index            → MarketplacePage（不变）
  agent            → AgentPage（不变）
  output/:slug     → MarketplacePage（预置筛选，原占位页移除）
  role/:slug       → MarketplacePage（预置筛选）
  agent/:slug      → MarketplacePage（预置筛选）
  skill/:id        → SkillDetailPage（新增）
  *                → MarketplacePage（不变）
```

- `BrowsePlaceholderPage` 与 `skills.placeholder.*` i18n 键删除（筛选视图上线
  后无落点）；`agent-page.test.tsx` 的占位页路由测试同步改写为筛选视图断言。
- qiankun 集成态：宿主 `activeRule: '/skills'` 前缀匹配（subapp-layer.tsx
  `pathname.startsWith(cfg.activeRule)`），`/skills/skill/1` 自动命中，宿主
  **零改动**（11-27 的 `output/:slug` 已验证同机制）。
- 独立态：BrowserRouter basename='/'，vite dev 直接可达。

## 2. 筛选视图 = 市场页 + 预置筛选（用户决策 D6）

MarketplacePage 增加**受 URL 驱动的初始筛选**：

- 新 hook `usePresetFilters()`（`src/pages/marketplace/use-preset-filters.ts`）：
  读 `useParams()`，经 `browse-section.tsx` 的映射表反查：
  - `output/:slug` → `ENTRY_ICON_FILE` 反查（slug → 中文键，如 slides → 幻灯片）
  - `role/:slug` → `ROLE_ICON_FILE` 反查（designer → 设计师）
  - `agent/:slug` → 新增 `AGENT_SLUG_BY_CODE`（code → slug）反查（CC → claude-code）
- 预置值作为 `useState` 初始值：`{ output: ['幻灯片'] }` / `{ role: ['设计师'] }` /
  `{ agent: ['CC'] }`——用户可在筛选视图内继续增删筛选项（与参考站分类页
  「按用途筛选」chips 行为一致）；清除筛选后即回归普通市场页行为。
- **反查表单一事实源**：在 browse-section.tsx 导出 `slug → 数据键` 的反查
  （从既有三个正向表 `Object.fromEntries` 派生），不在筛选侧复制第二份。
  agent 新增映射表与 AGENT_ITEMS（5 项）同置同源：`AGENT_ITEMS` 由
  `AGENT_SLUG_BY_CODE` 的前 5 项派生（顺序保持 claude-code/codex/cursor/
  openclaw/antigravity）。
- **agent slug 派生规则**：`AGENT_CATALOG` 的 `name` → kebab-case
  （'Claude Code'→claude-code、'Kimi Code'→kimi-code、'GitHub Copilot'→
  github-copilot…）。纯函数 `agentSlug(name)` 放 data.ts 导出，映射表与
  测试同源断言。与参考站 slug 抽样核对一致（claude-code/codex/cursor/
  openclaw/antigravity/kimi-code/github-copilot 均命中）。
- 未知 slug：`usePresetFilters` 返回 null → MarketplacePage 按无预置渲染
  （= 市场页），**不**跳转（占位页时代的「未知 slug 落占位页」改为静默回落，
  AC 同步放宽——参考站未知 slug 是 404，本站无 404 路由先例，回落比跳转稳）。
- 筛选视图头部：slug 命中时在标题区下方渲染一行**分类说明条**（图标 +
  「{筛选值}」+ 清除筛选链接），不新建独立版式；标题/计数沿用市场页。

## 3. 详情页（新增 `src/pages/detail/`）

### 3.1 目录结构

```
src/pages/detail/
  skill-detail-page.tsx    页面骨架：数据拉取 + 区块装配 + 加载/错误/404 态
  acquisition-card.tsx     采集卡（hero 右栏）
  media-gallery.tsx        画廊（主媒体 + 缩略卡，本地 activeIndex state）
  works-with.tsx           适配卡（运行于/生成模型/使用工具）
  similar-rail.tsx         相似 Skill 横滑
  offer-grid.tsx           你将获得/适合/不适合 三列 + 标签云
  guide-section.tsx        关于此 Skill（你说气泡 + 可折叠准备事项）
  reviews-summary.tsx      评分汇总（无评论列表）
  detail-i18n.ts           统计 sr-only、区块标题等 t() 取词辅助
  detail-page.test.tsx     页面级测试
```

数据模型**不新增**：消费 `SkillRecord`（api/skills.ts 现有字段）。
页面内部轻量转换（日期格式化、价格文案）就地内联，不入 record.ts
（列表转换逻辑不混入详情展示关注点）。

### 3.2 数据流

```
useParams().id → Number 校验（NaN → 404 态）
  → skillsApi.get(id, i18n.language)（mount 拉一次；语言切换不重拉——
    译文回落基线可接受，重拉留给后续需要时再加）
  → { loading | error(含 404) | record }
相似 Skill：同页拿到 list？否——经 skillsApi.list()（客户端缓存由 React Query
  无、本站无查询库 → 直接再拉一次 list，mock 态 200ms 延迟可接受）；
  计算纯函数 pickSimilar(record, all) 放 similar-rail.tsx：
  outputTypes 交集非空优先（downloads 降序）→ 同任一 outputType 补齐 → 前 8。
```

### 3.3 区块规格（实测值，tailwind 语义映射）

| 区块 | 实测版式 | 本站实现 |
|---|---|---|
| 面包屑 | `text-xs text-black/42`，`/` 分隔 | `text-base-content/45 text-xs`，输出类型链 `/?output=视频`（marketplace 现未消费 query——改为链 `output/:slug` 筛选视图，见 §3.4） |
| hero 双栏 | `lg:grid-cols-2 gap-10`，右栏 sticky top | 同款；右栏 `lg:sticky lg:top-6 self-start` |
| 采集卡 | `rounded-[20px] p-6 bg-[#fffdf8]` | `rounded-[20px] border border-base-content/10 bg-base-100`（语义 token，不抄固定色） |
| 版本号 | 标题旁 `text-[13px] black/38` | 同语义 |
| 统计行 | 图标+数字 4 项 + 分隔线 | score(star)/downloads/likes/bookmarks，`tabular-nums`，sr-only 文案走 i18n |
| 价格三态 | free=「免费」大字 / paid=$4.99+立即购买 / key=橙色小徽章 | 三分支；paid 「立即购买」点击 `notify()` toast「购买功能未接入」（用户决策 D7）；`requires_key` 徽章色用 `warning` 语义 |
| 订阅横幅 | 黄底大按钮 | **不做**（无订阅体系）——采集卡价格区直接接安装按钮行 |
| 安装/下载 | 双钮 grid-cols-2 | 「在 Agent 中安装」点击 toast「未接入」；「下载 ZIP」`packageUrl` 有值 → `<a href download>`，无值 disabled |
| 职业胶囊 | 描边圆角小胶囊 ×3 | roles 前 3 → `role/:slug`（ROLE_ICON_FILE 反查；未命中渲染纯胶囊不链） |
| 画廊 | figure 主媒体 aspect-video + 3/5 列缩略卡，选中描边 `#d97958` | 同布局；选中描边 `ring-primary/35`（语义）；media 空渲染 tone 渐变占位（TONE_CLASS 从 skill-card.tsx 导出复用，**不复制**） |
| 适配卡 | 标签左、内容右的两行 dl | 运行于 agents 芯片（AgentAvatarIcon size 20 + 名称）；generatesWith/usesTools 文本胶囊（无图标资源，首字圆片省略——直接文本） |
| 相似横滑 | `[flex:0_0_82vw] sm:/2 lg:/4` + snap | 复用 SkillCard + 同款 flex-basis；左右箭头省略（桌面可滚动，触屏滑动）——保留滚动容器 |
| offer 网格 | 3 列 `min-[900px]:grid-cols-[1.15fr_1fr_1fr]` 分隔线 | 同款；空列省略（R2.5） |
| 标签云 | 圆角胶囊；scenario 可链 | tags 四桶；scenarios/tasks 值命中 scenes/任务值域才链（R2.6 降级：不命中→纯胶囊）；styles 原文 |
| 关于此 | 「你说」气泡 + dl 折叠 + 展开按钮 | demoExamples[0] 气泡（prompt + mediaUrl 图）；requirements 四段 dt/dd；`hidden` + aria-expanded 折叠；无 demo 且无 requirements → 整节省略 |
| 评价 | 大号均分 + 星条 + 列表 | score+reviewsCount 汇总 + 「暂无评价」；score null → 省略 |
| FAQ | 手风琴 | **不渲染**（D3） |

### 3.4 面包屑输出类型链接

详情 `record.outputTypes[0]` → `ENTRY_ICON_FILE` 正查 slug（幻灯片 → slides）
→ `<Link to="/output/slides">`。多输出类型取第一个（参考站面包屑同为单值）。

## 4. 卡片入口改造

- `SkillCard` 增加可选 `href?: string` prop：缩略图 div 外包 `<Link>`（覆盖
  整个 aspect-video 区 + 标题行，参考站同款整卡可点）；编辑/删除/喜欢/收藏
  按钮在 Link 外层浮层（现有 DOM 结构：操作层 pointer-events-auto 且 z-30
  高于 Link 默认层——点击按钮不会触发导航，需 e.preventDefault 不必要，
  因为按钮不在 Link 内部）。
- 无 href（未传）时保持现状纯展示——向后兼容测试。
- marketplace.tsx 传 `href={`/skill/${skill.id}`}`。

## 5. i18n key 规划（`skills.detail.*`）

```
skills.detail.breadcrumb.home        Skills
skills.detail.section.preview        效果预览（sr-only）
skills.detail.section.similar        相似 Skill
skills.detail.section.get            你将获得
skills.detail.section.goodFit        适合
skills.detail.section.notFor         不适合
skills.detail.section.about          关于此 Skill
skills.detail.section.reviews        用户评价
skills.detail.youSay                 你说
skills.detail.prepare                开始前需要准备什么
skills.detail.requirements.bring     你需要提供
skills.detail.requirements.dependencies  依赖项
skills.detail.requirements.outsideCosts  外部成本
skills.detail.requirements.lastTested    最近实测
skills.detail.expand                 展开全文
skills.detail.collapse               收起
skills.detail.pickBadge              Skillry 推荐
skills.detail.popular                热门
skills.detail.stat.rating/downloads/likes/bookmarks  sr-only
skills.detail.price.free             免费
skills.detail.price.buy              立即购买
skills.detail.price.buyNotAvailable  购买功能未接入
skills.detail.price.requiresKey      需要 API Key
skills.detail.install                在 Agent 中安装
skills.detail.installNotAvailable    安装指引未接入
skills.detail.downloadZip            下载 ZIP
skills.detail.zipUnavailable         暂无可下载的技能包
skills.detail.pickedByRoles          最常被这些职业选择
skills.detail.worksWith.runsOn       运行于
skills.detail.worksWith.generates    生成模型
skills.detail.worksWith.tools        使用工具
skills.detail.updated                更新于 {{date}}
skills.detail.reviews.none           暂无评价
skills.detail.notFound.title         没有找到这个 Skill
skills.detail.notFound.back          返回 Agent Skills 市场
skills.detail.loading                加载中…
skills.detail.loadError              加载失败，请重试
skills.detail.retry                  重试
skills.detail.preset.cleared         已清除分类筛选   ← 筛选视图说明条
skills.detail.preset.clearFilter     清除筛选
```

en-US 同键全量翻译。tags 三桶（scenarios/tasks/highlights）存的是 i18n key
（11-24 契约：如 `build-landing-page`）→ 渲染 `t(\`skills.tag.task.${v}\`)`，
**本任务补种子用到的 tag key**（富种子 8 个）；styles 原文不译。

## 6. Mock 种子扩充（AC 依赖）

`skill-handlers.ts` 种子改造（镜像 0003/0004 迁移语义，不改迁移文件）：
- id=2 改造为 **paid** 条目：`price_kind:'paid', price_amount:4.99`
- id=3 改造为 **requires_key** 条目：`price_kind:'requires_key',
  price_note:'需要 ELEVENLABS_API_KEY', requires_api_key:['ELEVENLABS_API_KEY']`
- 富种子（id=1）补 FAQ 式 tag key 所需译文（见 §5）
- 其余条目维持 `withDetailDefaults` 极简态（空壳省略规则 AC 的验证对象）

## 7. 兼容与回滚

- 纯前端增量：无 DB/接口改动；`SkillCard` 的 `href` 为可选 prop，现有调用方
  （marketplace 单处 + 测试）显式更新。
- 回滚点：整任务在 `apps/skills-web` 内，revert 单个提交即可恢复占位页。
- 测试影响面：`agent-page.test.tsx`（占位页断言 → 筛选视图断言）、
  `marketplace.test.tsx`（卡片链接）、`filters.test.ts` 不动。

## 8. 权衡记录

- **筛选视图复用整页 vs 独立精简页**：用户选复用（D6）——不抽公共网格组件，
  MarketplacePage 加 `usePresetFilters` 初始值即可；代价是筛选视图带上侧栏/
  工具栏/页脚（参考站分类页无侧栏），可接受且功能上更强。
- **详情页不建独立数据模型**：`SkillRecord` 直读；日期格式化等展示转换内联，
  避免第二份映射层（record.ts 是列表页关注点）。
- **相似 Skill 再拉一次 list**：无查询缓存库，list 本身轻（mock 200ms）；
  上缓存属过度设计。
- **占位页删除而非保留兜底**：筛选视图覆盖全部 15 个已发 slug + 未知 slug
  静默回落，占位页无剩余场景（i18n 键同步删，避免死键）。
- **paid 购买/安装按钮**：无后端 → toast 提示（复用 iam-web notify 先例；
  skills-web 尚未挂 ToastRegion——本任务在 main.tsx render 处补挂
  `<ToastRegion/>`，独立态本地渲染；集成态无 onNotify 通道 → 独立渲染，
  不扩 props 契约）。
