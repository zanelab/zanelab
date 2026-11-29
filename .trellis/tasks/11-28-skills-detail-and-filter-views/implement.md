# Implement — skills 详情页与筛选视图

## 执行清单（顺序）

### 阶段 A：筛选视图（先短后长，先验证复用路径）

- [x] A1 `browse-section.tsx`：导出 `OUTPUT_SLUG_BY_KEY` / `ROLE_SLUG_BY_KEY`
  反查表（`Object.fromEntries` 派生自既有正向表）；新增 `AGENT_SLUG_BY_CODE`
  （code → slug，覆盖 AGENT_LABEL 全部 10 码，`agentSlug(name)` kebab 纯函数
  放 `src/pages/agent/data.ts` 导出）。
- [x] A2 新建 `src/pages/marketplace/use-preset-filters.ts`：读 useParams →
  返回 `ActiveFilters | null`（未知 slug → null）；纯函数可测（反查逻辑不进
  hook 内联）。
- [x] A3 `marketplace.tsx`：接 `usePresetFilters` 初始化 `active`；slug 命中时
  渲染分类说明条（图标 + 筛选值 + 「清除筛选」→ setActive({})）；传
  `href` 给 SkillCard（此步可与 B 阶段互换）。
- [x] A4 `App.tsx`：三个动态段路由 element 从 BrowsePlaceholderPage 换成
  MarketplacePage；删除 browse-placeholder.tsx 与 `skills.placeholder.*`
  键（zh + en）。
- [x] A5 测试：`agent-page.test.tsx` 占位页断言 → 筛选视图断言（15 slug +
  未知 slug 回落市场页 + 映射表同源断言保留）；`use-preset-filters` 单测。

### 阶段 B：详情页

- [x] B1 `skill-card.tsx`：加可选 `href` prop，Link 包裹缩略图 + 标题行；
  `marketplace.test.tsx` 补「点卡片导航到 /skill/:id」断言。
- [x] B2 i18n key：`skills.detail.*` 两语言包全量键（design §5）；富种子
  tag key（`skills.tag.task.*` 等）补齐。
- [x] B3 `main.tsx`：render 处挂 `<ToastRegion/>`（notify toast 出口）。
- [x] B4 mock 种子：id=2 → paid、id=3 → requires_key（design §6）。
- [x] B5 `src/pages/detail/` 组件逐个落地（依赖序）：
  1. `media-gallery.tsx` + skill-card 导出 TONE_CLASS（占位复用）
  2. `acquisition-card.tsx`（价格三态/统计/安装行/职业胶囊）
  3. `works-with.tsx`
  4. `offer-grid.tsx`（三列 + 标签云）
  5. `guide-section.tsx`（你说气泡 + 可折叠准备事项）
  6. `reviews-summary.tsx`
  7. `similar-rail.tsx`（pickSimilar 纯函数 + SkillCard 复用）
  8. `skill-detail-page.tsx`（装配 + loading/error/404 + 面包屑）
- [x] B6 `App.tsx` 加 `skill/:id` 路由。
- [x] B7 `detail-page.test.tsx`：富种子（id=1）全区块断言 / 极简种子（id=5）
  空壳省略断言 / 404 态 / 价格三分支（paid/requires_key 构造行）/ 相似横滑
  含自身排除 / 面包屑链接。

### 阶段 C：收尾

- [x] C1 lint + test 全绿；`pnpm --filter @zanelab/skills-web build` 通过。
- [x] C2 手动冒烟（vite dev）：市场页点卡 → 详情 → 面包屑回筛选视图 →
  切 en-US 文案随动；暗色主题过一遍。
- [x] C3 spec 更新（trellis-update-spec：详情页目录约定 + slug 映射单一
  事实源约束，若有沉淀价值）；journal 记录。

## 验证命令

```bash
pnpm --filter @zanelab/skills-web lint
pnpm --filter @zanelab/skills-web test
pnpm --filter @zanelab/skills-web build
# 冒烟
pnpm --filter @zanelab/skills-web dev   # :8084，VITE_USE_MOCK=true
```

## 风险文件与回滚

- `marketplace.tsx` / `App.tsx`：改动面最大（路由 element 替换 + 初始筛选）——
  A3 与 A4 分开提交语义，回滚可单退。
- `agent-page.test.tsx`：占位页 → 筛选视图断言重写，是 A 阶段验收锚点。
- 全部改动限于 `apps/skills-web/`；回滚 = revert 提交（无 DB/宿主改动）。

## task.py start 前检查

- [x] prd.md 收敛（无未决 Open Questions——D6/D7 用户已答，Q1→D7、Q2/Q3 证据关闭、Q4 并入 R2.6 降级规则）
- [x] design.md / implement.md 就位
- [x] 用户对最终规划摘要的显式批准（下一步）
## 冒烟记录（C2，2026-11-29）

dev server: :8084 实跑（VITE_USE_MOCK=false → 直连 Supabase，只有 1 条真实数据）；
价格三分支的 paid / requires_key 需种子覆盖 → 另起 :8085 `VITE_USE_MOCK=true` 复验。

验证通过项：
- 筛选视图：output/slides（预置 幻灯片）、agent/claude-code（14 卡，全卡 href `/skill/:id`）、
  role/designer（6 卡）、output/does-not-exist（无说明条，回落全量 14）；
  说明条含图标 + 当前分类值 + 「清除筛选」。
- 详情页：id=1 富种子全区块（画廊/运行于/你说气泡/可折叠准备事项/外部成本/适合·不适合/
  标签云/评价 5.0/相似横滑排除自身）；id=12 极简种子只留核心（可选区块全省略）；
  id=9999 → 404 态；id=11 paid → $4.99 + 立即购买；id=12 requires_key → 需要
  ELEVENLABS_API_KEY + 仍可安装。
- 面包屑 Skills / 分类 / 标题，分类段回链筛选视图。
- 暗色主题（data-theme=dark）截图，明暗两版均正常。
- i18n：zh/en 键集 263 = 263，零漂移（脚本对比）；placeholder 键与 browse-placeholder.tsx 已无残留。

**收尾会话发现并修复的缺陷**（C1 全绿后浏览器冒烟才暴露，回归测试已固化）：
分类视图「清除筛选」导航回 `/` 后筛选残留（badge 挂 1、结果列空态），
以及分类页之间切换串筛选。根因：原实现依据的前提「换路由会重挂载
MarketplacePage」是错的——三条分类路由的 element 都是同一个
`<MarketplacePage/>`，React Router 复用组件实例，`useState` 初值只在首次生效。
修复 = preset 变化时显式同步 active（marketplace.tsx useEffect + 
use-preset-filters.ts 把 preset 按 kind/slug memo 化）。回归测试见
marketplace.test.tsx 「分类视图预置筛选」5 例（已验证：撤掉修复即 2 例失败）。
