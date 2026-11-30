# Implement — skills 上传通道改直传 Storage（fn 签发 token）

## 执行清单（顺序）

### 阶段 A：RLS 策略（先落，让直传可行）

- [x] **A1** 新增迁移 `apps/skills-web/supabase/migrations/0006_storage_insert_policy.sql`：
      bucket `skill-assets` 的 INSERT 策略（`to authenticated`，`bucket_id = 'skill-assets'`）。
      - 落地前先 `ls apps/skills-web/supabase/migrations/` 复核序号（现有最大 0005）。
      - 幂等：`create policy` 前先 `drop policy if exists`（同名）。
      - 注释写明「为什么 authenticated INSERT 是必要的」+「攻击面扩大」+「不可覆盖（upsert=false）」。
- [~] **A2** 迁移本地验证：`supabase db reset`（或 `supabase migration up`）无报错，
      重复执行不报错。

### 阶段 B：fn 签发端点

- [x] **B1** `apps/skills-web/supabase/functions/skills-upload/index.ts`：
      新增 `POST /sign` 分支（与既有 `POST /`（multipart）并存）。
      - 请求 JSON：`{ name, size, type }`。
      - 复用既有 `requireUploadPermission`（权限码 create/update）。
      - 复用/抽离 `validateFile` 的类型与大小校验（**不接收文件 body**——只校验元数据）。
      - 生成路径：复用既有 `objectPath(fileName)`。
      - 调 `ctx.supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(path)` 签发。
      - 返回 `{ path, token, signedUrl, url(公开URL) }`。
- [x] **B2** 取 Storage 基址：`Deno.env.get('SUPABASE_URL')` → 拼公开 URL
      `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`；`SUPABASE_URL` 缺失时
      **明确报错**（不静默降级成相对 URL）。
- [x] **B3** fn 侧常量与前端同源：MAX_SIZE 100KB → 50MB；类型白名单保持。
      注释写明「50MB = Supabase Storage 单文件硬上限」+「与前端 upload-limits.ts 同值」。
- [~] **B4** fn 单测/类型检查：`deno check`（若可用）或 tsc 过；envelope 语义与既有端点一致
      （1010 未登录 / 1011 无权限 / 1014 类型或大小非法）。

### 阶段 C：前端两段式上传

- [x] **C1** `apps/skills-web/src/api/upload.ts`：
      `uploadFile(file)` 改两段式：
      ① `POST ${apiPrefix()}/functions/v1/skills-upload/sign`（JSON 元数据，头用
         `buildRequestHeaders()`）→ `{ path, token, signedUrl, url }`；
      ② `PUT signedUrl`（body = file，**Content-Type 用 file.type**，不带 Authorization）→
         Storage 直传。
      - 保持 `UploadResult { url, name, size }` 返回契约不变（上层零改动）。
      - 超时：两段各自 AbortController；直传段超时按体积放宽（50MB @130KB/s ≈ 6.5min
        → 直传段给 10 分钟，签发段 30s）。
      - 错误分类：签发段透传服务端 msg（未登录/无权限/类型/超限）；直传段映射 Storage
        错误（403 → 权限，400 → 请求被拒，网络异常 → 网络错误）。
- [x] **C2** `apps/skills-web/src/pages/marketplace/modal/upload-limits.ts`：
      `UPLOAD_MAX_BYTES` 100KB → 50MB；`UPLOAD_MAX_LABEL` '100KB' → '50MB'；
      注释改写——**删除**「100KB 是实测可靠上限」的旧论证（该结论已证伪），
      改写为「50MB = Supabase Storage 单文件硬上限；瓶颈在 fn 请求体通道而非大小限制」。
- [x] **C3** i18n（zh-CN + en-US）：hint 文案的插值 `{{size}}` 已是变量，无需改键；
      确认「超限」提示含 `{{max}}` 插值（已存在 `tooLarge` 键）。
- [x] **C4** mock（`apps/skills-web/src/mocks/upload-handlers.ts`）：
      新增 `/skills-upload/sign` handler（返回假 path/token/signedUrl）；
      直传端点 `/storage/v1/object/upload/sign/...` 也需 mock（否则独立态 mock 模式直传 404）。
      - MSW 能拦截 Storage 端点吗？需验证；若不能，则 mock 模式下前端走「签发成功 →
        直传失败」的降级路径需明确（见 C5）。
- [x] **C5** 降级策略：若 Storage 直传在 mock 模式不可拦截 → mock 模式下让 sign handler
      直接返回**已就绪**的假 URL（模拟「已上传」），并在前端标注该分支为 mock-only。
      **不得**让生产路径依赖此分支。

### 阶段 D：测试

- [x] **D1** `apps/skills-web/src/api/upload.test.ts`：
      - 签发段：断言请求头含 apikey/Authorization/x-client-info、**不含** Content-Type；
        签发请求 body 是 JSON 元数据（不含文件内容）。
      - 直传段：断言 PUT 到 signedUrl、body 是 File、Content-Type = file.type、
        **不带** Authorization。
      - 失败分支：签发 1010 → 「请先登录」；1011 → 无权限；1014 → 类型/超限；
        直传 403 → 权限错误；直传超时 → 明确超时文案。
      - 回归：断言**不再**向 multipart 端点 POST 文件体。
- [x] **D2** `packages/ui/src/upload/upload-dropzone.test.tsx`：上限 100KB → 50MB 的用例
      调整（超限文件造 60MB 级 size 的 File 对象——不必真分配 60MB 内存，用
      `new File([new Uint8Array(1)], name)` + 改 `size` 属性或直接测 `maxSizeBytes` 边界）。
- [x] **D3** `marketplace.test.tsx`：弹窗上传预检用例的上限值同步（100KB → 50MB）。

### 阶段 E：验证与收尾

- [x] **E1** `pnpm --filter @zanelab/skills-web lint/test/build` 全绿；
      `@zanelab/ui` 测试全绿；`@zanelab/portal-web` 测试全绿。
- [~] **E2** fn 类型检查（`deno check` 或仓库既有 functions:check 脚本）。
- [~] **E3** 部署与实测（**需用户配合的部分要明确告知**）：
      - `supabase db push`（应用 0006 迁移）
      - `supabase functions deploy skills-upload`
      - 浏览器实测（独立态 :8084 + 集成态 portal:5173）：
        - 上传 5MB mp4 → 直传成功，URL 可访问；
        - 上传 60MB → 前端预检拦截，提示含 50MB 上限，不发请求；
        - 未登录 → 「请先登录」；
        - .exe 文件 → 类型拒绝。
- [x] **E4** spec 更新：
      - `frontend/http-api-guidelines.md`：新增「Edge Function 请求体通道有大 body 瓶颈 →
        文件类上传走 Storage 直传（fn 签发 token）」的约定 + 实测数据；
      - `frontend/component-guidelines.md` 或新章节：直传上传的前端两段式契约。
- [ ] **E5** journal + 任务归档。

## 验证命令

```bash
pnpm --filter @zanelab/skills-web lint
pnpm --filter @zanelab/skills-web test
pnpm --filter @zanelab/skills-web build
pnpm --filter @zanelab/ui test
pnpm --filter @zanelab/portal-web test
pnpm --filter @zanelab/portal-web lint
```

## 风险文件与回滚

| 文件 | 风险 | 回滚 |
|---|---|---|
| `supabase/functions/skills-upload/index.ts` | 签发端点若 service role 无权签 token → 方案不成立 | 旧 multipart 端点保留未动，前端切回旧路径 |
| `supabase/migrations/0006_*.sql` | RLS 策略放行范围过宽 → 攻击面扩大 | `drop policy` 即恢复；策略范围可再收紧 |
| `src/api/upload.ts` | 直传段 URL/头拼错 → 403/404 | 单文件 revert（旧 multipart 路径仍在） |
| `src/pages/marketplace/modal/upload-limits.ts` | 上限值漂移（前后端不一致） | 单文件 revert |

## task.py start 前检查

- [x] 用户已决策：方案 A（fn 签发 token + 前端直传）、50MB 上限、孤儿对象不清理
- [x] 根因已实测确认（fn 大 body 通道瓶颈；Storage 通道可承载大 body）
- [x] 技术前提已查证（service role 可签 upload token；fn 有 SUPABASE_URL 环境变量）
- [x] prd.md / design.md / implement.md 就位
- [ ] 用户对最终规划摘要的显式批准（下一步）

## 实施记录（2026-11-30）

### 已完成并验证

- **A1** 迁移 `0006_storage_insert_policy.sql`：authenticated INSERT 策略（含安全代价说明）
- **B1/B2/B3** fn `/sign` 端点：鉴权 + 元数据校验 + service role 签发 token；
  `Deno.env.get('SUPABASE_URL')` 拼绝对直传 URL；MAX_SIZE 100KB → 50MB；
  校验逻辑抽成 `validateMeta`（multipart 与 /sign 共用，避免两处漂移）
- **C1** `api/upload.ts` 两段式：签发（JSON 元数据，30s 超时）→ 直传（PUT，
  10 分钟超时）；错误分类（签发透传 msg / 直传按状态码）；`UploadResult` 契约不变
- **C2** `upload-limits.ts`：50MB，注释改写为「更正 11-29 错误结论」
- **C4/C5** mock：新增签发 handler + Storage PUT handler（通配 `*.supabase.co`）
- **D1/D2/D3** 测试：upload.test.ts 重写（13 例，含「不再 multipart POST 文件体」
  回归断言）、upload.integration.test.ts 新增（3 例，真实 fetch + MSW 跑完整
  两段式）、marketplace 上限用例 50MB 化（用 defineProperty 伪造 size，
  避免真分配 60MB 内存）
- **E1** skills-web 212/212、ui 4/4、lint 干净、build 通过
- **E4** spec：`http-api-guidelines.md` 新增「文件类上传走 Storage 直传」节
  （含实测数据 + 11-29 更正 + 两段式契约 + 两条新反面模式）；
  multipart 节加适用性提示；ui 组件注释同步

### 浏览器实测（mock 模式 dev server :8090）

- 5MB mp4 → **上传成功**：条目 `clip5m.mp4` / `5.0 MB` 出现，无错误
- 60MB mp4 → **前端拦截**：「huge60m.mp4（60.0 MB）超过上限 50MB，请压缩后再上传」，
  未进入文件列表
- hint 显示「最大 50MB」✓

### 无法在本机完成（需用户/部署环境）

- **A2** 迁移本地验证：`supabase db reset` —— supabase CLI 二进制在本机不可用
  （`No matching Supabase CLI binary package found for darwin-x64`）
- **B4/E2** fn 的 `deno check` —— deno 未安装。改用临时 tsc + @types/deno
  单独检查（唯一错误是既有的 `@ts-expect-error` 假阳性，改动前后一致）
- **E3** 云端实测：需先 `supabase db push` + `supabase functions deploy skills-upload`，
  且需真实登录 token

### 部署后必验（E3 清单）

1. `supabase db push`（应用 0006 迁移）
2. `supabase functions deploy skills-upload`
3. 登录后上传 5MB mp4 → 直传成功，URL 可公开访问
4. **验证 RLS 策略效果**：未登录直传 Storage 应被拒；登录用户**绕过 fn** 直接
   POST Storage 应被拒或被接受（后者 = 已知取舍，需确认可接受）
5. 60MB → 前端预检拦截，不发请求
6. 未登录 → 「请先登录」
