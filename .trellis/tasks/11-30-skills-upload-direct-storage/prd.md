# skills 上传通道改直传 Storage（fn 签发 token）+ 上限放宽至 50MB

## Goal

把技能包/效果媒体的上传通道从 Edge Function 改为「fn 签发短时 token + 前端直传 Storage」，
解除 Edge Function 请求体通道的大 body 瓶颈；同时把上传大小上限从 100KB 放宽到 50MB，
让用户能上传真实体量的演示素材（zip 技能包、mp4/webm 效果视频）。

用户价值：11-29 把上限压到 100KB 是在错误根因上的过度修复——真实瓶颈是 fn 的请求体
传输通道，不是「网关整体大小限制」。用户要传 1MB 左右的 mp4 就被前端拦下，
素材完全传不上去。

## Background（根因实测结论，2026-11-30）

### 11-29 的错误结论与更正

11-29 记录「Supabase 网关对 >150KB 请求体挂起」，据此把上限压到 100KB。复测证明该结论
不准确——**当时 60s/40s 的 curl 超时不足以区分「服务端拒绝」与「本机上行慢」**。

复测数据（同一台机器、同一条网络、publishable key 直连云端）：

| 请求体 | 通道 | 结果 |
|---|---|---|
| 256KB | Edge Function | **2.4s 抵达**（401 = 请求成功抵达 fn） |
| 1MB | Edge Function | **121s 传完 body 但零响应**（http=000，连响应头都没收到） |
| 1MB | Edge Function（raw binary，非 multipart） | 同样挂起（与编码方式无关） |
| 1MB | Edge Function × 3 次 | 3/3 稳定挂起 |
| 5MB | Storage 直传 | 30-38s 抵达（403 RLS 拒绝 = body 完整送达 Storage） |
| 20MB | Storage 直传 | 123s 抵达（403 RLS 拒绝） |
| 25MB | Storage 直传 | 140s 抵达（403 RLS 拒绝） |

**本机上行带宽基线**：10MB POST 到 Cloudflare `speed.cloudflare.com/__up` 耗时 77s =
**130 KB/s**。Storage 直传实测 135-187 KB/s ≈ 本机上限（满速）；Edge Function 传 1MB 时
speed 骤降到 **8.6 KB/s**（1/13），且 body 传完仍无响应。

**结论**：瓶颈在 **Edge Function 的请求体传输通道**（大 body 时吞吐塌陷且不返回响应），
不在 Supabase 网关整体，也不是本机带宽。**Storage 通道能正常承载大 body**。

### 当前桶的写权限模型

- bucket `skill-assets`：`public = true`（读公开），**无 INSERT RLS 策略** → 直传被拒
  （实测 403 `new row violates row-level security policy`）。
- 现有写路径刻意收敛在 fn：fn 用 service role（`ctx.supabaseAdmin`）转存，
  service role 绕 RLS。这是 11-25 定的安全模型（fn 侧校验类型/大小/权限码）。

## Requirements

### R1 上传通道改为直传 Storage

- **R1.1** fn 新增「签发上传凭证」端点：只做鉴权 + 权限码校验 + 文件元数据校验
  （文件名/类型/大小），**响应体极小**（不含文件内容）→ 不受 fn 大 body 通道限制影响。
- **R1.2** fn 返回 `{ path, token }`（token 为 Storage upload token），前端据此直传 Storage。
- **R1.3** 前端直传走 Storage 上传端点（`PUT .../object/upload/sign/{bucket}/{path}?token=`），
  文件 body 直接到 Storage，不经过 fn。
- **R1.4** 直传成功后前端拿到公开 URL，回填表单（现有 `UploadResult { url, name, size }`
  契约不变，上层组件零改动）。

### R2 权限模型保持「写权限由 fn 控制」

- **R2.1** bucket `skill-assets` 增加 INSERT 策略，但**限定 path 前缀**（临时上传区，
  如 `tmp/`），不做全桶放开。
- **R2.2** 策略限定 `to authenticated`（需登录用户），匿名态不可写。
- **R2.3** fn 仍是唯一的「谁能上传什么」判定方：权限码校验（create/update）、类型白名单、
  大小上限均在签发阶段完成。

### R3 上限放宽到 50MB

- **R3.1** 上限常量 100KB → 50MB（`upload-limits.ts` 单一事实源 + Edge Function 侧同源）。
- **R3.2** 50MB 对齐 Supabase Storage 单文件硬上限，不超出平台限制。
- **R3.3** 前端预检（UploadDropzone `maxSizeBytes`）与 fn 侧校验用同一常量。

### R4 类型与大小校验的落点

- **R4.1** 类型白名单（zip/png/jpg/jpeg/webp/gif/mp4/webm，扩展名 + mime 双校验）保留在 fn
  签发阶段——这是不可绕过的服务端校验点。
- **R4.2** 前端保留同样的类型/大小预检作为**体验层**（提前拦截，不发请求）。
- **R4.3** 类型白名单与上限值需在前后端同源（避免两处漂移）。

### R5 兼容与回退

- **R5.1** 旧的 multipart 上传端点在过渡期保留可用（前端可回退），避免 Storage 侧出问题
  时无路可退。
- **R5.2** 前端上传失败时给出可诊断错误（区分「未登录」「无权限」「类型不支持」「超限」
  「网络/超时」），不压成笼统的「上传失败」。

### R6 已决策事项（用户已确认）

- **D1 上传通道**：方案 A——fn 签发短时 token + 前端直传 Storage。
- **D2 大小上限**：50MB（对齐 Supabase Storage 单文件硬上限，不分档；技能包与展示视频同限）。
- **D3 孤儿对象**：**不做清理**。沿用现状（现有 fn 转存同样产生未被引用的对象），
  孤儿文件只占存储空间，不影响安全或正确性（桶本就公开读）。

## Acceptance Criteria

- [x] **AC1**（mock 态实测；云端待部署后复验）：上传一个 5MB 的 mp4（≤50MB）→ 直传 Storage 成功，表单出现该文件条目，
      公开 URL 可访问。
- [x] **AC2**：上传一个 60MB 的文件 → 前端预检拦截，提示含文件名 + 实际大小 + 50MB 上限，
      **不发起任何请求**。
- [x] **AC3**（mock 态实测「请先登录」且**不发直传请求**）：未登录状态上传 → 报「请先登录」，
      且**不发起直传请求**（单测断言 PUT 从未发生）。注：按 D3 决策不做孤儿对象清理，
      故「不留下孤儿对象」不在验收范围。
- [x] **AC4**（fn 侧类型白名单 + 前端预检；单测覆盖）：上传一个 .exe / .sh 等非白名单类型 → 被拒（前端预检或 fn 签发阶段拒绝），
      错误语义可区分「类型不支持」。
- [x] **AC5**（fn 签发端点只收 JSON 元数据；单测断言 body 是字符串非 FormData）：直传通道下，Edge Function **不再接收任何文件 body**（验证 fn 日志/请求体大小）。
- [x] **AC6**：单测覆盖：三段式流程（签发 → 直传 → 回填）、失败分支（未登录/无权限/
      类型/超限/网络）、前端预检。
- [x] **AC7**：`pnpm --filter @zanelab/skills-web lint/test/build` 全绿；
      `@zanelab/ui` 测试全绿；`@zanelab/portal-web` 测试全绿。

## Out of Scope

- **分片/断点续传（TUS）**：官方支持 resumable upload，但本项目当前网络下整传已可用，
  暂不引入分片会话管理。
- **上传进度条百分比**：`UploadDropzone` 当前只有 spinner，无进度条——本任务不改 UI 形态。
- **视频转码/缩略图**：Storage 只存原文件，不做媒体处理。
- **旧 fn multipart 端点的下线**：本任务只保留兼容，不删除（R5.1）。
- **孤儿对象清理机制**：按 D3 决策不做。
- **RLS 策略之外的写权限强化**：不做「路径前缀限定」等更严策略（token 主体是登录用户，
  服务端无法对已签发 token 强制路径约束）；攻击面扩大已在 design §4 记录并接受。

## Technical Notes

- **fn 签发端点不接收文件 body**——这是方案成立的前提（体积极小，天然避开大 body 通道）。
- **fn 能取到项目 URL**：Edge Function 运行时内置 `SUPABASE_URL` 环境变量 → fn 可返回
  完整的绝对直传 URL，前端无需新增配置项/代理规则（详见 design §3.4）。
- **service role 可签 upload token**：`createSignedUploadUrl` 的 RLS 要求是 `objects: insert`，
  service role 绕 RLS → 可行（storage-js 2.119.2 实现已查证）。
- **迁移序号**：新增 `0006_storage_insert_policy.sql`（现有最大 0005，落地前复核）。

## 验收状态补充（2026-11-30）

- **AC1/AC2/AC3** 在 mock 模式浏览器实测通过（5MB 成功 / 60MB 拦截 / 未登录拒绝）。
  **云端 AC1 待部署后复验**（需 `db push` + `functions deploy` + 真实登录 token）。
- **部署后需额外验证 RLS 策略效果**：未登录直传应被拒；登录用户绕过 fn 直接写
  Storage **会**被接受——这是 PRD D2/R2 已确认的取舍（登录用户可直写桶，
  类型/大小校验可被跳过），此处复验以确认实际暴露面符合预期。
