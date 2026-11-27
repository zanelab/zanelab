# 市场页页脚「浏览 Agent Skills 库」区块对齐参考站 + 图标本地采集

## Goal

页脚第 2 段（BrowseSection）从「渐变占位 + 无箭头」升级为 skillry.dev/zh/skills 同区块
（xpath `/html/body/skillry-app/main/div/div/div/div/main/section/div/div[2]`）的 1:1 还原：
真实图标（采集到项目本地）+ 参考站版式 + 箭头 + hover 微交互。沿用本站 daisyUI 主题语义色
（不照抄参考站色值，同 agent 页视觉任务先例）。

## 参考站实测规格（2026-11-27 抓取）

结构三层（`flex flex-col items-center gap-7`）：

1. **段头**（max-w-720 居中）：h2 30px/600/-0.035em + 描述 15-16px
2. **输出类型宫格**：`grid-cols-1 sm:2 lg:4 gap-3.5`；tile = 52px 圆角 18px 真实图
   （rounded-xl ring-1）+ 标题 15px/600 + 副题 12.5px line-clamp-1 + 右上箭头
   arrow-up-right（hover 位移 +y-0.5 → x+0.5）；tile 圆角 22px p-3.5，
   hover -translate-y-0.5 + border 加深 + shadow-sm；**tile 是 <a>**
3. **两张大卡**（lg:grid-cols-2 gap-5）：圆角 22px p-5 卡头 12px uppercase tracking-0.1em；
   agent 卡右上有「全部 30+ 个 agent」链接；条目 2 列（sm）gap-2.5：
   - agent 条目：30px 白底圆角 9px 描边容器内 20px 品牌图标 + 标签 14px/500 + 箭头
   - role 条目：34px 圆角 9px 真实图（ring-1，hover scale-1.05）+ 标签 + 箭头
   - agent 卡末位虚线边框汇总条目「所有支持 SKILL.md 的 agent」（terminal-2 图标）

内容事实（zh）：
- 宫格：幻灯片→「PPT 与演示文稿/融资演讲、发布会与汇报」；网页→「网站与前端设计/落地页、
  产品界面与作品集」；视频→「视频与动态图形/产品宣传片与动态解说视频」；图片→「图片与视觉
  生成/社论插画、海报与社交卡片」
- agent 卡：Claude Code Skills / OpenAI Codex Skills / Cursor Skills / OpenClaw Skills /
  Antigravity Skills（5 条目 + 汇总条目）
- role 卡：设计师 / 市场营销 / 创始人 / 内容创作者 / 咨询顾问 / 教育工作者（6 条目）
- 英文版文案已抓取（Browse the Agent Skills library / Slides and PPT / …）

## Requirements

- R1 图标本地化：4 张输出类型 + 6 张角色图下载到 `src/assets/browse/`
  （参考站 CDN `format=auto` 协商，实采为 128px **JPEG**，非 webp；
  走 Vite `?url` import + subAppAssetUrl 解析，同 agent-icons.ts 机制——不用
  public/，理由见 agent-icons.ts 头注）
- R2 agent 条目图标复用 `src/assets/agents/` 品牌图标（AGENT_ICON_BY_CODE /
  AgentAvatarIcon 机制），不新采集；汇总条目用 terminal 图标（AppIcon 内置或补）
- R3 版式对齐：圆角/内边距/字号/间距/箭头/hover 按实测规格；色值用本站主题语义
  （border-base-content/8、bg-base-100/75 等映射，明暗两套）
- R4 文案对齐参考站（中英语言包同步改 skills.footer.browse.*），品牌无残留检查沿用
- R5 链接语义修订（11-28 用户决策：跟参考站一样走路径路由）：原「B3 纯展示无链接」
  契约修订为**条目级路径路由**，对齐参考站（其条目指向 /zh/skills/output/slides 等
  筛选页）：
  - 宫格 → `output/:slug`（幻灯片→slides、网页→web、视频→video、图像→image）
  - role 条目 → `role/:slug`（designer/marketer/founder/content-creator/
    consultant/educator，参考站同款 6 项）
  - agent 条目 → `agent/:slug`（claude-code/codex/cursor/openclaw/antigravity，
    参考站同款）
  - 汇总条目与卡头「全部 N 个 agent」→ 既有 agent 目录页（相对路径 agent）
  路由页**先只建占位空页**（11-28 用户决定，筛选视图后续任务实现）：App.tsx 新增
  三条参数路由指向通用占位页组件（coming-soon 文案 + 返回市场链接，
  skills.placeholder.* 中英键）；slug 全英文，映射表与图标映射同置 browse-section.tsx。
  工具栏「Agent 目录」入口已于 11-28 移除（用户决定），失效 skills.market.agentDir
  键与过时测试同步清理；计数口径 = 目的地目录全量 AGENT_CATALOG.length（33），
  同参考站「全部 30+ 个 agent」语义，不用市场筛选值域的 AGENT_LABEL（10）；
  测试同步修订
- R6 数据单一事实源：agent 条目从 AGENT_CATALOG/AGENT_LABEL 取前 5 条（含图标文件名）；
  role 条目只渲染**有采集插画的 6 项**（11-28 用户决策：无插画的电商卖家/研究人员
  从本区块删除、不设回退占位块，与参考站 role 卡 6 项完全一致），标签仍走
  skills.option.role.* 译文、roleValue 与 FILTER_GROUPS role 组同值域；
  不硬编码第二份清单

## Acceptance Criteria

- [x] AC1 三层结构与参考站一致：段头 + 4 宫格 + 2 大卡（agent 5+1 条、role 6 条）
- [x] AC2 10 张 jpg 图标落 `src/assets/browse/`，构建后无外链 media.skillry.dev 引用
- [x] AC3 明暗两套主题下图标均可见（自带配色位图不反色；tile/条目 hover 按规格）
- [x] AC4 中英文案与参考站等价（无 Skillry 品牌残留）；key 树双语一致
- [x] AC5 测试全绿：17 个应用内 <a>（4 宫格 + agent 卡 7 + role 卡 6，href 为
      output/role/agent 路径形态、无外链）+ 6 个 role slug 映射断言 +
      占位页路由测试；tsc/lint/prettier 全绿
- [x] AC6 浏览器实测截图对齐（独立态 :8084）
- [x] AC7 `output/:slug`、`role/:slug`、`agent/:slug` 三组路由可达占位页
      （R5 的 15 个英文 slug 全覆盖，未知 slug 同样落占位页）；
      既有 /agent 目录页与市场页路由不受影响
