# skills 卡片操作层与视频上传 bug 修复

## Goal

修复两个用户可见缺陷：

1. **SkillCard hover 操作层（喜欢 / 收藏 / 编辑 / 删除）点击后跳转详情路由**，操作全部失效——11-28 加详情页入口时引入的回归。
2. **上传技能包 / 效果媒体时接口报错**（用户在编辑 id=15 的 skill 时上传 `preview-1.mp4` ~ `preview-5.mp4` 复现）——上传请求缺鉴权头，且请求体超过网关承受范围时挂起无响应。

用户价值：卡片操作层是市场页的主交互入口；技能包/效果媒体上传是「补全技能内容」的唯一路径。两者当前都不可用。

## Background（根因调查结论）

### 缺陷 1：操作层点击跳转路由

- **根因**：`apps/skills-web/src/pages/marketplace/skill-card.tsx` 中 `thumb` 变量（含全部 4 个操作按钮）被整体放进 `<Link>` 内部渲染（`skill-card.tsx:207-213` 的 `<Link>…{thumb}…</Link>`）。按钮是 `<a>` 的 DOM 后代，点击时合成事件冒泡至 Link，浏览器执行默认导航 → 路由跳转；`onEdit`/`onDelete` 打开的弹窗随即被卸载，`liked`/`bookmarked` 的同页 state 变化肉眼不可见 → 表现为「四个按钮全部失效，都跳转路由」。
- **与注释矛盾**：`SkillCardProps.href` 的文档注释（`skill-card.tsx:47-53`）明确写着「操作层（喜欢/收藏/编辑/删除）在 `<Link>` **之外**——按钮点击不得触发导航」，实现没有兑现该承诺。注释与实现不一致本身是缺陷的一部分。
- **回归来源**：`98a3c5a`（11-28 之前）的卡片无 `<Link>`，4 个按钮直接挂在 `<article>` 下，不存在冒泡路径。11-28 的 `0ce54e4` 引入 `href` prop 时把 `thumb` 整体包进 Link。
- **已排除**：不是权限问题（`Permission` 正常渲染按钮）；不是 z-index / pointer-events 问题（`group-hover:pointer-events-auto` 生效，否则按钮根本点不到）。

### 缺陷 2：上传接口报错

用户现象：编辑 id=15 的 skill，上传 `preview-1.mp4`~`preview-5.mp4`（各 ~940KB–1.1MB）时报错。

实测证据（浏览器内复刻 `uploadFile` 的裸 fetch + curl 直连 Supabase，绕过 vite proxy）：

**缺陷 2a：请求头缺失（所有上传都失败）**

- `apps/skills-web/src/api/upload.ts:27-40` 的 `uploadFile` 用裸 `fetch`，**不带任何头**——而 `apikey` / `Authorization` / `x-client-info` 三者正是由宿主 axios 拦截器链（`apps/portal-web/src/utils/http.ts` → `buildLegacyHeaders()`，`apps/portal-web/src/utils/session-headers.ts:30-58`）注入的。`uploadFile` 绕开了 `props.http`，也就绕开了全部注入点。
- 浏览器实测：裸 fetch → HTTP 401 `{"source":"@supabase/server","code":"MISSING_CREDENTIALS"}`（请求在**网关层**就被拦，根本到不了 Edge Function）。
- 三个头均在 Supabase 网关 CORS 白名单内（`authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage`），补齐不会触发预检拒绝。

**缺陷 2b：请求体过大时网关挂起（无响应，非报错）**

补上 `apikey` 后继续实测（10 次/档，命中即返回 401 = 请求成功抵达函数）：

| body 大小 | 成功率 | 现象 |
|---|---|---|
| 50 KB | 10/10 | 正常返回 |
| 100 KB | 10/10 | 正常返回 |
| 150 KB | 9/10 | 偶发挂起 |
| 200 KB | 7/10 | 频繁挂起 |
| 250 KB | 4/10 | 多数挂起 |
| 400 KB | 4/10 | 多数挂起 |
| 600 KB | 0/10 | 全部挂起 |
| 940 KB（用户实际文件） | 0/10 | 全部挂起 |

- 挂起形态：`curl`/浏览器均在 8–20 秒超时后得到 **0 字节**，无状态码、无响应体；不是 4xx/5xx 错误。
- **与文件类型无关**：1 MB 的 zip / png / mp4、400 KB 的 JSON body 同样挂起（0/8）——排除「视频 mime 被拒」「multipart 解析失败」。
- **与函数实现无关**：同样条件下 `skills` fn 的小 PUT 5/5 稳定、GET 5/5 稳定；Edge Function 源码的 mp4 白名单（`apps/skills-web/supabase/functions/skills-upload/index.ts` `ALLOWED` 表）自 `61b8911` 起已含 `mp4: ['video/mp4']` / `webm`；`uploadFile` 自 `61b8911` 起未改动。故障点在 **Supabase 网关层对请求体大小的承受**，不在应用代码。
- 与用户文件对照：`/Users/zane/Downloads/preview-{1..4}.mp4` 实为 938KB–1.1MB（`preview-5.mp4` 不存在），全部落在 0/10 区间 → 与用户报错现象一致。

**结论**：缺陷 2 = 2a（缺头，必然失败）+ 2b（body 超限，挂起）叠加。前者让「小文件也传不上去」，后者让「大文件连报错都等不到」（表现成一直转圈/超时）。

### 附带发现

- `UploadDropzone` 已有 `maxSizeMB` 前端预检（`packages/ui/src/upload/upload-dropzone.tsx:29`、`:89-92`），但默认 50MB，与网关实际承受范围（~150KB 起不可靠）严重脱节 → 用户永远看不到前置提示，只会等到上传卡死。
- Edge Function 侧 `MAX_SIZE = 50MB`（`supabase/functions/skills-upload/index.ts`）同样高于网关实际承受范围。

## Requirements

### R1 操作层与导航隔离（缺陷 1）

- R1.1 SkillCard 的 4 个操作按钮（喜欢 / 收藏 / 编辑 / 删除）必须位于 `<Link>` 之外——按钮点击不得触发路由导航。
- R1.2 保持现有视觉形态不变：按钮仍在缩略图右上角、hover/focus-within 浮出、绝对定位相对缩略图、media type 圆标 hover 时隐去。
- R1.3 缩略图主体与标题行仍是详情页入口（点击进 `/skill/:id`）。
- R1.4 修复必须覆盖「有 `href`」与「无 `href`」两种形态（无 `href` 时无 Link，按钮行为不得回归）。
- R1.5 按钮语义不变：喜欢/收藏是页内本地状态（`aria-pressed` 如实反映）；编辑/删除仍经 `onEdit`/`onDelete` 回调 + `Permission` 码控制显隐。

### R2 上传请求头补齐（缺陷 2a）

- R2.1 `uploadFile` 发送的请求必须携带 `apikey`（集成态取宿主配置、独立态取 `.env` `VITE_API_KEY`）。
- R2.2 必须携带 `Authorization: Bearer <token>`（集成态取宿主 token，独立态取 `localStorage.iam_token`），token 为空时按「无会话」语义处理（不带头，由服务端返回 401 并如实提示）。
- R2.3 必须携带 `x-client-info: lang=<locale>`（语言主通道，Edge Function `detectLang` 解析）。
- R2.4 头部取值必须复用既有的单一事实源，不得另建第二份 apikey/token 读取逻辑——独立态的 apikey/token 读取已在 `apps/skills-web/src/utils/http.ts:33-36` 与 `:26-31` 存在，本任务应抽取复用而非复制。
- R2.4a 集成态的 `Authorization` 凭据来源：宿主 `register.ts:183-185` 以 **getter** 向所有子应用下发 `token`（`useAuthStore.getState().token`），但 `SkillsProps`（`apps/skills-web/src/props.ts:34-63`）**未声明 `token` 字段**（`main.tsx:16` 的注释亦停留在「本应用不消费 token」的旧认知）。本任务需在 `SkillsProps` 中显式声明 `token?: string`（getter 语义：每次读取最新值，不做值快照），并在上传请求中消费之。
- R2.5 不得发送 CORS 白名单外的头（`x-lang` / `X-Requested-With` / `Accept-Language` 等——线上已踩坑，见 `session-headers.ts` 头注释）。
- R2.6 multipart 上传的 `Content-Type` **不得手动设置**（必须带浏览器自动生成的 boundary）。

### R3 上传大小上限如实反映 + 前端拦截（缺陷 2b）

- R3.1 前端预检上限必须下调到网关实际可靠承受的范围，按实测取 **100 KB**（10/10 可靠；150 KB 起已出现偶发失败）。
- R3.1a 上限单位为 KB（非 MB）——现有 `UploadDropzone.maxSizeMB`（`packages/ui/src/upload/upload-dropzone.tsx:31`、`:60`、`:85-87`）是整数 MB 粒度，无法表达 100KB。需扩展为支持 KB 粒度（如 `maxSizeBytes` 字节数原语，或新增 `maxSizeKB`），且**保持既有 `maxSizeMB` 调用方兼容**（`packages/ui` 是共享包，portal/iam 亦可能消费）。
- R3.1b 超限提示文案须用文件实际单位（KB/MB）表达，不得把 100KB 上限写成「0.1MB」这类难读数值。
- R3.2 超过上限的文件必须在**上传前**被拦截，并给出明确的中文/英文提示（含文件名与上限值），不得发出请求。
- R3.3 Edge Function 侧 `MAX_SIZE` 同步下调到与前端一致的值，避免两端口径漂移。
- R3.4 上传提示文案（drop 区 hint）需反映真实上限，不得继续宣称 50MB。
- R3.5 前端拦截的提示必须是用户可理解的原因（不是笼统的「上传失败」），并说明当前可接受的文件大小。

### R4 失败可诊断

- R4.1 上传失败时，错误提示必须能让用户区分「未登录/无权限」与「文件过大」与「网络/服务端异常」三类原因——不得把 401、超时、413 一律压成同一句文案。
- R4.2 挂起类失败（无响应）必须有超时保护，不得无限等待。

## Out of Scope

- **不做上传通道改造**：不改走 Supabase Storage 直传、不引入分片上传、不改 Edge Function 架构。当前只如实反映上限并拦截。（用户决策：如实反映上限 + 前端拦截 + 头部补齐）
- **不追求「视频能传上去」**：网关层 body 限制不在应用代码可控范围；本任务不承诺大视频上传成功。
- 不改 `skills-upload` 的鉴权模型（create/update 任一权限码放行）。
- 不改技能详情页、市场页其他区块、agent 页。
- 不做上传的历史文件清理、缩略图生成、转码。

## Acceptance Criteria

- [ ] **AC1**：市场页卡片 hover 出操作层后，依次点击「喜欢 / 收藏 / 编辑 / 删除」——均不发生路由跳转；喜欢/收藏的 `aria-pressed` 正确翻转，编辑/删除弹窗正常打开。
- [ ] **AC2**：点击卡片缩略图主体或标题行 → 跳转 `/skill/:id` 正常。
- [ ] **AC3**：`href` 缺省时（无 Link 形态）四个按钮行为与 AC1 一致。
- [ ] **AC4**：上传一个 ≤100KB 的文件，请求实际携带 `apikey`、`Authorization`（有 token 时）、`x-client-info` 三头，且 `Content-Type` 为带 boundary 的 multipart（不手动设置）。
- [ ] **AC5**：上传一个 >100KB 的文件（如 `preview-1.mp4` 938KB）——**不发出请求**，界面出现含文件名与上限值的明确提示。
- [ ] **AC6**：drop 区 hint 文案显示真实上限（不再宣称 50MB），中英双语键齐全。
- [ ] **AC7**：Edge Function `MAX_SIZE` 与前端上限一致。
- [ ] **AC8**：401（未登录）与超限两类失败的提示文案可区分；挂起场景在超时后给出可诊断的错误而非无限等待。
- [ ] **AC9**：`pnpm --filter @zanelab/skills-web lint` / `test` / `build` 全绿；新增回归测试覆盖 AC1（按钮不触发导航）与 AC5（超限前置拦截）。
- [ ] **AC10**：浏览器实测——编辑 id=15 的 skill，上传 5 个 mp4 均被前端拦截并给出正确提示，不再出现接口报错/长时间挂起。

## Technical Notes

- 缺陷 1 的修复方式：**覆盖层 `<Link>`**（`absolute inset-0 z-[25]` 铺满缩略图）
  + 标题文本单独包小 `<Link>`；操作层作为缩略图容器的**兄弟节点**（`z-30`，高于
  覆盖层）而非 `<a>` 的后代 → 结构上消除事件冒泡路径（比事后 `stopPropagation`
  可靠）。视觉内容（渐变/徽章/圆标/统计条）只渲染一份，不包进 Link。
  - z 序依据：圆标 z-10、渐变 z-[15]、徽章/统计条 z-20、操作层 z-30 → 覆盖层取
    z-[25]（高于徽章统计条、低于操作层）。
- 缺陷 2a 的修复方式：`uploadFile` 复用 `utils/http.ts` 的头部来源，但**保留裸
  fetch**（FormData 走 axios 需额外处理 boundary 与 `Content-Type` 删除，收益不抵
  复杂度）；头部的取值逻辑抽成可复用函数，`utils/http.ts` 的拦截器与 `upload.ts`
  同源读取。
  - 集成态 apikey 需宿主在 props 中补下发（宿主 axios 实例内部注入 apikey，
    子应用看不到该值）→ `register.ts` 新增 `apiKey` getter；独立态读 `.env`。
- 缺陷 2b 的上限是**实测经验值**，非文档化保证；前端拦截是「宁可拒绝也不要让用户
  等超时」的取舍。100KB 是 10/10 可靠的最大档位。
- 独立态无 token 时上传必然 401——这是真实状态（独立运行态无登录），提示应说清
  「请先登录」而非「上传失败」。
- 上传链路在集成态走 portal vite proxy 的 `/skills/functions/v1` 规则（剥 `/skills`
  前缀转发），独立态走 skills dev server 的同名规则 → 两条链路的 URL 前缀不同，
  由 `apiPrefix()` 统一解析（现有逻辑不变）。
