# Design — skills 卡片操作层与视频上传 bug 修复

## 1. 边界总览

两个缺陷互不相干，分别落在两条链路上：

```
缺陷 1（前端交互）                          缺陷 2（上传链路）
                                          
marketplace.tsx                            skill-form-modal.tsx
  └─ SkillCard(href="/skill/:id")            └─ UploadDropzone(upload=uploadFile)
       └─ <Link> ←─ 按钮被包在里面 ❌              └─ uploadFile() 裸 fetch
          → 按钮移出 Link ✅                        ├─ 缺 apikey/Authorization/lang ❌ → 补齐
                                                    └─ body 超限 → 网关挂起 ❌ → 前端拦截 + 如实上限
```

改动落在 4 处：`packages/ui/src/upload/upload-dropzone.tsx`（共享包，限单位扩展）、
`apps/skills-web/src/api/upload.ts`（头部 + 超时 + 错误分类）、
`apps/skills-web/src/utils/http.ts`（头部取值抽公共函数）、
`apps/skills-web/src/pages/marketplace/skill-card.tsx`（DOM 层级），
外加 `props.ts`（声明 `token`）、Edge Function（`MAX_SIZE`）、语言包。

## 2. 缺陷 1：操作层与 `<Link>` 的 DOM 隔离

### 现状结构

```
<article class="group relative isolate ...">
  <Link to={href}>                      ← ① 整卡可点
    {thumb}                             ← ② thumb 内含 4 个操作按钮
    {titleRow}
  </Link>
</article>
```

`thumb` 是一个绝对定位容器（`relative overflow-hidden rounded-2xl`），操作层是它的
绝对定位子元素（`absolute top-2.5 right-2.5 z-30`）。把 `thumb` 整体放进 Link
= 操作按钮成为 `<a>` 的 DOM 后代 = 点击冒泡触发导航。

### 目标结构

关键约束：**操作层的定位基准必须仍是缩略图**（`absolute` 相对谁，取决于最近的
`position: relative` 祖先）。当前基准是 `thumb` 的 `relative`；若只是把操作层
JSX 移到 `<Link>` 外面而缩略图留在 Link 内，基准会变成 `<article>`——两者尺寸
不同（article 还含标题行），按钮会错位。

因此结构调整为：**缩略图与操作层并列，同处一个 `relative` 容器内**：

```
<article class="group relative isolate ...">
  <div class="relative">                 ← ① 新增：缩略图 + 操作层的共同定位基准
    {thumbContent}                      ← ② 纯缩略图内容（渐变/徽章/圆标/统计条），无按钮
    {actionLayer}                       ← ③ 操作层：absolute top-2.5 right-2.5（基准=①）
  </div>
  <Link to={href} class="...">           ← ④ Link 只包缩略图主体与标题行
    {thumbClickArea}                    ← ⑤ 可点的缩略图区（渐变 + 徽章 + 圆标 + 统计条）
    {titleRow}
  </Link>
</article>
```

**但 ① 与 ④ 会让缩略图内容被渲染两次**（视觉区在 Link 内、定位壳在 Link 外）。
不可接受——徽章/圆标/统计条会重复渲染、渐变背景也会重画。

### 采用方案：单份 DOM，`Link` 用 `absolute` 覆盖层

避免重复渲染的经典做法——**用一个透明 `<Link>` 覆盖整个缩略图**，而不是把内容
包进 Link：

```
<article class="group relative isolate ...">
  <div class="relative overflow-hidden rounded-2xl border ...">   ← 缩略图容器（relative）
    {thumbVisual}                     ← 渐变 + 徽章 + 圆标 + 统计条（纯展示，单份）
    {actionLayer}                     ← 操作层：absolute top-2.5 right-2.5 z-30（基准=缩略图容器）
    {href ? (
      <Link to={href}                 ← 覆盖层：absolute inset-0 z-[25]
            class="..." aria-label={skill.title} />
    ) : null}
  </div>
  {titleRow}                          ← 标题行（标题文本单独包小 Link，见下节）
</article>
```

覆盖层 `<Link>`（`absolute inset-0`）铺满缩略图 → 缩略图主体可点进详情；
操作层 `z-30` 位于覆盖层 `z-[25]` **之上** → 按钮点击命中按钮，不触发覆盖层的
导航。

**关键点**：覆盖层是 `<a>`，但按钮**不是它的 DOM 后代**（按钮是兄弟节点），
所以不存在事件冒泡路径——这是与当前实现的本质区别。

### 标题行的点击：独立的小 `<Link>`（保住「整卡可点」）

覆盖层方案下标题行不在 `<a>` 内 → 标题不可点，与 R1.3 / AC2 冲突。

但标题行是**可安全链接化**的：`<h3>` 内只有纯文本（`skill.title`），头像组
（`shownAgents` 圆片）是它的**兄弟节点**（`ms-auto` 靠右），不在 `<h3>` 内。
因此把 `<Link>` 放进 `<h3>` **内部**（`<h3>` 保持为标题元素——既有测试以
`getByRole('heading', {level: 3})` 定位卡片标题，不能改成纯 `<Link>`）：

```
<div class="mt-1.5 flex h-6 items-center gap-2">
  <h3 class="text-base-content/70 min-w-0 truncate text-[13px] ...">
    {href ? (
      <Link to={href} class="hover:underline">{skill.title}</Link>    ← Link 在 h3 内
    ) : (
      skill.title
    )}
  </h3>
  <span class="ms-auto ...">{头像组}</span>                            ← 不在 Link 内
</div>
```

`<Link>` 内无任何交互子元素 → 无冒泡路径 → 安全。头像组不被链接覆盖（用户仍可
悬停查看 agent 全称）。`<h3>` 元素身份不变 → 既有测试的 heading 查询不受影响。

**结论**：可点区 = 缩略图覆盖层（`absolute inset-0`）+ 标题文本（`<h3>` 内的小
Link），操作层是二者的兄弟节点而非后代。R1.3 / AC2 得以保留。

### 交互态保持

- 操作层的 `group-hover` / `group-focus-within` 依赖 `<article>` 上的 `group` 类，
  保持不变（操作层仍在 article 内 → hover 仍触发）。
- **z 序清单**（实测自 `skill-card.tsx:75/83/92/93/109`）：圆标 `z-10`、底部渐变
  `z-[15]`、徽章 `z-20`、统计条 `z-20`、操作层 `z-30`。
- **覆盖层取 `z-[25]`**：高于徽章/统计条（z-20）与圆标（z-10），低于操作层（z-30）。
  - 徽章/统计条/圆标在覆盖层**之下** → 指针命中它们时会继续命中覆盖层 → 导航
    （符合「缩略图主体可点」，徽章/统计条本身无交互语义）。
  - 操作层在覆盖层**之上** → 指针命中按钮 → 走按钮的 onClick，**不导航**
    （操作层不是 `<a>` 的后代，无冒泡路径）。

### 无 `href` 形态

不渲染覆盖层 `<Link>`，其余 DOM 完全一致 → 行为与现状相同（纯展示卡片）。

## 3. 缺陷 2：上传链路

### 3.1 头部补齐（R2）

**问题**：`uploadFile` 用裸 `fetch`，绕过 `props.http`（宿主拦截器链正是注入三头的
地方）→ 网关层 `MISSING_CREDENTIALS` 401。

**方案**：保留裸 fetch（FormData 走 axios 要手动处理 boundary 删 `Content-Type`，
复杂度不抵收益），但**头部的取值与装配抽到与 `utils/http.ts` 同源的公共函数**。

新增 `apps/skills-web/src/utils/request-headers.ts`：

```ts
/** 上传/裸 fetch 场景的请求头（与 utils/http.ts 的拦截器同源取值）。 */
export function buildRequestHeaders(): Record<string, string> {
  const props = getProps();
  const headers: Record<string, string> = {};

  // 语言：与 http.ts 拦截器同格式（edge fn detectLang 解析 lang= 字段）
  const locale = (props.preferences?.locale as string) ?? 'zh-CN';
  headers['x-client-info'] = `lang=${locale.replace('-', '_')}`;

  // apikey：集成态取宿主 config（props.apiKey？），独立态取 .env
  const apiKey = readApiKey();
  if (apiKey) headers['apikey'] = apiKey;

  // Authorization：集成态取宿主 getter 下发的 token，独立态取 localStorage
  const token = readToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  return headers;
}
```

`utils/http.ts` 的拦截器改为调用同一函数 → apikey/token/lang 三处读取收敛到一处
（R2.4 的「单一事实源」要求）。

**集成态 apikey 来源**：`SkillsProps` 当前没有 `apiKey` 字段。宿主 `register.ts`
下发的是 `http` / `token` / `permissions` / `locale` / `preferences`，**没有 apikey**
——宿主 axios 实例内部注入 apikey（`appConfig.api.publishableKey`），子应用看不到。

因此集成态的 apikey 有三条路：
- (a) 宿主在 props 中补下发 `apiKey`（改 `register.ts` + `SkillsProps`）——跨应用
  契约变更，影响面超出本任务，但语义最正。
- (b) 子应用独立读 `import.meta.env.VITE_API_KEY`——集成态下 `.env` 的值是**云
  Supabase 的 publishable key**（`apps/skills-web/.env` 里就是），且集成态请求经
  portal vite proxy 转发到同一个云项目 → key 一致 → 可用。但生产部署时子应用的
  `.env` 未必带 key（构建期注入，部署 config.js 才带）→ 生产会缺 apikey。
- (c) 子应用经 `props.http` 发请求（宿主 axios 补齐一切头）→ 但 FormData 走
  axios 需处理 boundary。

**采用 (a) + (b) 兜底**：宿主 props 补 `apiKey`（集成态权威来源），独立态读
`.env`。这是唯一能同时覆盖「集成态生产」与「独立态」的组合。

**独立态 token**：`localStorage.iam_token`（`utils/http.ts` 现有约定）。集成态
用 `props.token`（宿主 getter，每次读最新值）。

### 3.2 大小上限（R3）

**实测**：≤100KB 10/10 可靠；150KB 起偶发；≥600KB 0/10。

**取 100KB** 为上限（保守：宁可拒绝也不让用户等 20 秒超时）。

**单位问题**：`UploadDropzone.maxSizeMB` 是整数 MB，表达不了 100KB。

**方案**：新增字节级原语 `maxSizeBytes?: number`，`maxSizeMB` 保留并与其共存
（两者都传时取更严者；只传 `maxSizeMB` 时按 `maxSizeMB * 1024 * 1024` 换算）。
共享包向后兼容，其他消费方（当前仅 skills-web，但 `packages/ui` 是共享包）零影响。

**提示文案**：`formatSize` 已有 KB/MB 格式化能力 → 超限提示用「文件名 + 实际大小 +
上限」，且上限值用 KB 表达（`100KB` 而非 `0.1MB`）。

**hint 文案**：现为「支持图片 / 视频，可多选，最大 50MB」→ 改为如实上限。i18n
键需要带上限值 → 用插值（`{{size}}`），避免把数值硬编进语言包（数值会变）。

**Edge Function `MAX_SIZE`**：50MB → 100KB，保持两端口径一致（R3.7）。

> 注：Edge Function 的 `MAX_SIZE` 实际上永远不会生效（网关先挂起），但保持一致
> 避免「文档说 100KB、代码说 50MB」的口径漂移。

### 3.3 失败分类与超时（R4）

`uploadFile` 当前的错误处理：`catch (e) → toError(e)`；envelope 非成功 → `throw new
Error(envelope.msg)`。三类失败会得到三种不同表现：

| 失败 | 现状表现 | 目标表现 |
|---|---|---|
| 401 未登录 | `Error('请先登录')` | 保留（服务端 msg 已可诊断） |
| body 超限 | 网关挂起 → 浏览器 fetch 无限等待 | **前端拦截**（不发请求）+ 明确提示 |
| 网络/服务端异常 | `Error('...')` 或 TypeError | 保留 + 超时保护 |

**超时保护**：裸 `fetch` 无超时。挂起时浏览器会等很久（实测 20s+）。加
`AbortController` + 定时器（建议 30s）→ 超时抛明确错误「上传超时」。

**错误分类**：`uploadFile` 抛出的 Error 需带可判别的信息，供 UI 区分展示：
- 保留服务端 `msg`（未登录/无权限 → 直接展示，语义已清晰）。
- 超限 → 前端拦截，根本不调用 `uploadFile`（在 `UploadDropzone` 层）。
- 超时 → 明确的超时文案。

## 4. 契约与兼容性

| 变更 | 兼容性 |
|---|---|
| `UploadDropzone` 新增 `maxSizeBytes` | 向后兼容（可选 prop；`maxSizeMB` 保留） |
| `utils/http.ts` 抽公共头函数 | 内部重构，外部行为不变 |
| `SkillsProps` 新增 `token` / `apiKey` | 可选字段；`[key: string]: unknown` 索引签名已容纳 |
| 宿主 `register.ts` 新增 `apiKey` 下发 | 新增 getter，不影响其他子应用 |
| Edge Function `MAX_SIZE` 50MB→100KB | 收紧限制；需重新部署函数 |
| SkillCard DOM 结构调整 | 视觉不变；`href` 缺省时行为不变 |

## 5. 风险与回滚

| 风险 | 缓解 | 回滚 |
|---|---|---|
| 覆盖层 `z` 序算错 → 徽章挡住可点区 | 浏览器实测 hover/click 各区域 | 单文件回滚 `skill-card.tsx` |
| 标题文本包 Link 后截断/头像组错位 | 标题文本在 `<h3>` 内单独成 Link，头像组留在外；浏览器实测 | 单文件 revert |
| 100KB 上限过严 → 正常小图也传不上 | 上限可配置（常量），实测 100KB 10/10 | 调大常量（但用户会遇挂起） |
| 宿主新增 `apiKey` props 影响其他子应用 | 仅新增 getter，不改既有字段 | 移除该 getter |
| Edge Function 需部署 | 部署后前端限制才真正双端生效 | 保留旧函数（前端已拦截） |

**回滚粒度**：两个缺陷分属两个文件组（`skill-card.tsx` / 上传链路），可独立回滚。
