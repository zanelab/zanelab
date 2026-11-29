# Implement — skills 卡片操作层与视频上传 bug 修复

## 执行清单（顺序）

### 阶段 A：卡片操作层（缺陷 1，独立可验收）

- [x] **A1** `skill-card.tsx`：DOM 结构调整（见 design §2「采用方案」）：
      - 缩略图容器保持 `relative`，内部并列渲染：视觉层（渐变/徽章/圆标/统计条）、
        **操作层**（`absolute top-2.5 right-2.5 z-30`）、**覆盖层 `<Link>`**
        （`absolute inset-0 z-[25]`，无 `href` 时不渲染）。
      - 操作层**不是** `<a>` 的 DOM 后代 → 点击不冒泡导航（根因修复）。
      - 视觉层只渲染**一份**（不把内容包进 Link，避免重复渲染）。
- [x] **A1b** `skill-card.tsx`：标题行——标题文本单独包小 `<Link>`（头像组是兄弟
      节点、不在 Link 内）→ 保住「整卡可点」（R1.3 / AC2），且无交互子元素、无冒泡路径。
- [x] **A2** `skill-card.tsx`：注释同步——`href` prop 的文档注释改为描述覆盖层方案
      （原文承诺的「操作层在 Link 之外」在覆盖层方案下成立：操作层与 `<a>` 是兄弟）。
- [x] **A3** 单测：`marketplace.test.tsx` 补
      - 点击「喜欢」→ `aria-pressed` 翻转且**未发生导航**（`location.pathname` 不变）；
      - 点击「编辑」→ 弹窗打开且未导航；
      - 点击「删除」→ 确认弹窗打开且未导航；
      - 点击缩略图（覆盖层）→ 导航到 `/skill/:id`；
      - `href` 缺省时按钮行为一致（不导航、状态翻转）。
      - 断言导航需在 `MemoryRouter` 内观察：渲染探针组件读 `useLocation()`。

### 阶段 B：上传链路（缺陷 2）

- [x] **B1** `apps/skills-web/src/utils/request-headers.ts`（新建）：抽公共头函数
      `buildRequestHeaders()`——`x-client-info`（lang）+ `apikey` + `Authorization`
      （token 非空才带）；`utils/http.ts` 的拦截器改为调用它（单一事实源，R2.4）。
      - token 来源：集成态 `props.token`（宿主 getter），独立态 `localStorage.iam_token`。
      - apikey 来源：集成态 `props.apiKey`，独立态 `import.meta.env.VITE_API_KEY`。
- [x] **B2** `apps/skills-web/src/props.ts`：`SkillsProps` 显式声明 `token?: string`
      与 `apiKey?: string`（getter 语义注释）。
- [x] **B3** `apps/portal-web/src/micro/register.ts`：props 补 `apiKey` getter
      （`appConfig.api.publishableKey`）；确认 `token` getter 已对全部子应用下发。
- [x] **B4** `apps/skills-web/src/api/upload.ts`：
      - 改用 `buildRequestHeaders()` 补三头；**不设** `Content-Type`（保留 boundary）；
      - 加 `AbortController` 超时（30s）→ 超时抛明确错误；
      - 错误分类：服务端 `msg` 透传（未登录/无权限可诊断）；网络异常与超时分文案。
- [x] **B5** `packages/ui/src/upload/upload-dropzone.tsx`：新增 `maxSizeBytes?: number`
      （与 `maxSizeMB` 共存，取更严者）；超限提示用 KB/MB 友好格式
      （复用既有 `formatSize`），文案含文件名 + 实际大小 + 上限。
- [x] **B6** `apps/skills-web/src/pages/marketplace/modal/skill-form-modal.tsx`：
      技能包上传与媒体上传两处 `UploadDropzone` 均传 `maxSizeBytes`（上限常量）。
      上限常量放 `src/api/upload.ts` 或新建 `src/pages/marketplace/modal/upload-limits.ts`
      （单一来源，Edge Function 与前端文案同源）。
- [x] **B7** i18n（zh-CN + en-US）：
      - `skills.form.upload.packageHint` / `mediaHint` 改为带上限插值（`{{size}}`）；
      - 新增「未登录」「超时」「超限」三类可区分文案键；
      - 数值不硬编进语言包（用插值传 `100KB`）。
- [x] **B8** `apps/skills-web/supabase/functions/skills-upload/index.ts`：`MAX_SIZE`
      50MB → 与前端一致（100KB），注释写明「网关实测可靠上限，非函数层限制」。
- [x] **B9** 单测：
      - `upload.ts`：mock fetch，断言请求头含 `apikey` / `Authorization` / `x-client-info`，
        且**不含**手写的 `Content-Type`；超时路径抛超时错误。
      - `upload-dropzone`：超限文件**不触发** `upload` 调用（前置拦截），提示文案含上限。
      - `skill-form-modal`：≤上限的文件触发上传；>上限的文件被拦截。

### 阶段 C：验证与收尾

- [x] **C1** `pnpm --filter @zanelab/skills-web lint` / `test` / `build` 全绿；
      `packages/ui` 改动后其消费方（portal/iam）测试仍全绿。
- [x] **C2** 浏览器实测（vite dev，集成态 portal:5173 优先——`apiKey`/`token` 走宿主
      props；独立态 skills:8084 亦验一次）：
      - 市场页卡片：4 个操作按钮逐一点击 → 不跳转、状态/弹窗正确；缩略图点击 → 进详情；
      - 编辑 id=15 → 上传 5 个 mp4（938KB+）→ **前端拦截**、提示含上限与文件名；
      - 上传一个小文件（≤100KB）→ 走真实上传链路（会 401 未登录，如实提示「请先登录」，
        证明请求已抵达函数而非网关拦截）。
- [ ] **C3** spec 更新（如有沉淀价值）：
      - `frontend/component-guidelines.md`：卡片可点区与操作层共存的结构约定
        （覆盖层 `<a>` + 兄弟节点操作层，而非把交互元素塞进 `<a>`）；
      - `frontend/http-api-guidelines.md`：裸 fetch（multipart）场景必须自行补
        `apikey`/`Authorization`/`x-client-info`，绕过 `props.http` 即绕过拦截器链。
- [ ] **C4** journal 记录 + 任务归档。

## 验证命令

```bash
pnpm --filter @zanelab/skills-web lint
pnpm --filter @zanelab/skills-web test
pnpm --filter @zanelab/skills-web build
pnpm --filter @zanelab/ui test          # 共享包改动后
pnpm --filter @zanelab/portal-web test  # 宿主 props 改动后
pnpm --filter @zanelab/portal-web lint
```

## 风险文件与回滚

| 文件 | 风险 | 回滚 |
|---|---|---|
| `skill-card.tsx` | 覆盖层 z 序算错 → 徽章挡住可点区 / 按钮被覆盖 | 单文件 revert |
| `packages/ui/src/upload/upload-dropzone.tsx` | 共享包，改 prop 影响其他消费方 | 新增 prop 为可选，revert 即恢复 |
| `apps/portal-web/src/micro/register.ts` | 新增 props 影响其他子应用 | 仅新增 getter，移除即恢复 |
| `api/upload.ts` | 头补错 → 网关 401；超时过短 → 误杀正常上传 | 单文件 revert |
| Edge Function `index.ts` | 需重新部署；旧部署与新前端上限不一致 | 前端已拦截，不阻塞 |

## task.py start 前检查

- [x] prd.md 收敛（根因与实测数据齐全；用户已决策「如实反映上限 + 前端拦截 + 头部补齐」）
- [x] design.md / implement.md 就位
- [ ] 用户对最终规划摘要的显式批准（下一步）

## C2 实测记录（2026-11-30，独立态 skills:8084 + MSW）

- 卡片 4 操作按钮（喜欢/收藏/编辑/删除）逐一点击 → 路径均为 `/`，状态/弹窗正确；
  缩略图覆盖层点击 → `/skill/15` ✓
- 编辑 id=15 → 上传 938KB mp4 → 前端拦截，提示「big.mp4（938 KB）超过上限 100KB，
  请压缩后再上传」，hint 显示「最大 100KB」✓
- 上传 50KB mp4 → 走真实链路抵达 Edge Function，如实报「请先登录」（fn 层 1010，
  非网关 MISSING_CREDENTIALS）→ 证明三头补齐、请求穿越网关 ✓
- 局限：集成态 portal:5173 登录页第三方登录「即将开放」、验证码按钮禁用，无法登录
  实测；props getter（apiKey/token）链路由单测覆盖（upload.test.ts 三头断言）。
