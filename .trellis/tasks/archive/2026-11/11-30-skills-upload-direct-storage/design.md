# Design — skills 上传通道改直传 Storage（fn 签发 token）

## 1. 背景与根因（实测）

11-29 把上传上限压到 100KB，根因判断是「Supabase 网关对大请求体挂起」。2026-11-30 复测
证明该判断不准确——当时 curl 超时（40s/60s）不足以区分「服务端拒绝」与「本机上行慢」。

复测（同机同网、publishable key 直连云端）：

| 请求体 | 通道 | 结果 |
|---|---|---|
| 256KB | Edge Function | 2.4s 抵达（401 = 抵达 fn） |
| 1MB | Edge Function | 121s 传完 body 但零响应（http=000，无响应头） |
| 1MB | Edge Function × 3（multipart 与 raw binary 各测） | 3/3 稳定挂起 |
| 5MB | Storage 直传 | 30-38s 抵达（403 RLS 拒绝 = body 完整送达） |
| 20MB | Storage 直传 | 123s 抵达（403 RLS 拒绝） |
| 25MB | Storage 直传 | 140s 抵达（403 RLS 拒绝） |

本机上行基线：10MB POST Cloudflare = 77s = **130 KB/s**。Storage 直传实测 135-187 KB/s
（满速）；Edge Function 传 1MB 时 speed 骤降到 **8.6 KB/s**（1/13），body 传完仍无响应。

**结论**：瓶颈在 Edge Function 的请求体传输通道（吞吐塌陷 + 不返回响应），不是网关整体，
也不是本机带宽。**Storage 通道能正常承载大 body。**

## 2. 架构与边界

```
┌─────────────┐  ① POST /functions/v1/skills-upload/sign   (无 body / 极小)
│   前端       │     ├ 鉴权 + 权限码(create/update) + 类型/大小校验
│ (skills-web) │     └→ { path, token }
│             │  ② PUT {supabase}/storage/v1/object/upload/sign/
│             │        skill-assets/{path}?token={token}   (body = 文件本体)
│             │     └→ Storage 直存（绕开 fn 请求体通道）
│             │  ③ 回填 { url, name, size } 到表单
└─────────────┘
```

**边界划分**：

| 关注点 | 归属 | 理由 |
|---|---|---|
| 谁能上传（权限码） | fn 签发阶段 | 服务端判定，不可绕过 |
| 什么类型 / 多大 | fn 签发阶段 + 前端预检 | fn 为权威，前端为体验层 |
| 文件字节传输 | Storage 直传 | 绕开 fn 大 body 通道 |
| 对象路径生成 | fn 签发阶段 | 路径策略集中在 fn |

**关键约束**：fn 签发端点**不接收文件 body**——这是整个方案成立的前提。签发请求只带
JSON 元数据（文件名/类型/大小），体积极小，天然避开大 body 通道。

## 3. 契约

### 3.1 fn 签发端点

`POST {apiPrefix}/functions/v1/skills-upload/sign`

请求（JSON，body 极小）：

```json
{ "name": "demo.mp4", "size": 5242880, "type": "video/mp4" }
```

响应（envelope，与既有 fn 同构）：

```json
{
  "code": 0,
  "data": {
    "path": "20261130/a1b2c3d4-demo.mp4",
    "token": "<storage upload token>",
    "url": "https://<ref>.supabase.co/storage/v1/object/skill-assets/20261130/a1b2c3d4-demo.mp4"
  },
  "msg": "ok"
}
```

失败沿用既有 envelope 语义：`1010/401` 未登录、`1011/403` 无权限、`1014` 类型/大小非法。

### 3.2 Storage 直传

`PUT {storageUrl}/storage/v1/object/upload/sign/{bucket}/{path}?token={token}`

- body = 文件本体（`Content-Type` 用文件自身 mime）
- 不带 `Authorization`（token 自身即凭证）
- 成功：200，响应体含 `Key` / `Id` 等
- 失败：4xx/5xx，body 含 `statusCode` / `message`

### 3.3 前端 `uploadFile` 两段式

```ts
uploadFile(file: File): Promise<UploadResult>   // 契约不变，上层零改动
  ① signRequest(file)  → { path, token, url }
  ② storagePut(file, path, token)
  ③ return { url: publicUrl, name: file.name, size: file.size }
```

### 3.4 Storage 上传地址来源

**fn 在签发响应里直接返回完整的绝对直传 URL**（含 origin 与 token）——前端**不需要**知道
Supabase 项目 URL，也**不需要**新增任何配置项或代理规则。

依据（已查证，非推测）：

- Edge Function 运行时内置 `SUPABASE_URL` 环境变量（Supabase 默认 secrets 列表：
  `SUPABASE_URL` / `SUPABASE_DB_URL` / `SUPABASE_PUBLISHABLE_KEYS` /
  `SUPABASE_SECRET_KEYS` / `SUPABASE_JWKS` / `SUPABASE_ANON_KEY` /
  `SUPABASE_SERVICE_ROLE_KEY` / `SB_REGION` …）→ fn 可取到 `https://<ref>.supabase.co`。
- 签发 URL 可由 `createSignedUploadUrl` 返回的 `signedUrl` 直接给出（storage-js 的
  `createSignedUploadUrl` 返回 `{ signedUrl, path, token }`，其中 `signedUrl` 已含
  `?token=`）。

**为什么不让前端自己拼**：前端当前只知同源相对路径 `/functions/v1/...`（开发期靠 vite
proxy，生产靠部署侧同源转发），**不知道 Supabase 项目 URL**——宿主 `config.js` 只有
`api.publishableKey`，无 baseUrl；独立态只有 `VITE_PROXY_TARGET`。若让前端拼 Storage
绝对 URL，就得新增前端配置项 + dev proxy 的 `/storage/v1` 规则 + 生产部署侧同源转发
规则（三处联动，且 `vite.config.ts` 按项目约定是**用户本地文件**，我无法单方面改）。
让 fn 返回完整 URL 可完全绕开这三处。

**fn 侧取 URL 的具体方式**：`Deno.env.get('SUPABASE_URL')`（需在 fn 的 `--allow-env`
范围内；Supabase 平台默认已注入）。若平台环境不可用，退路是用请求的 `Origin` 头推导
——但**不可靠**（跨域时 Origin 与项目 URL 无关），仅作兜底。

## 4. RLS 策略（新增迁移 0006）

bucket `skill-assets` 需要一条 INSERT 策略，否则直传被 403（实测）。策略设计：

```sql
insert into storage.objects ...
create policy "skill-assets authenticated insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'skill-assets');
```

**为什么不能更严**：fn 用 service role 签发 token 时，token 的实际写入主体是**登录用户**
（`to authenticated` 生效），因此策略至少要放行 authenticated 用户对 skill-assets 桶
的 INSERT。

**风险与取舍**：该策略意味着「任何登录用户都能往 skill-assets 写对象」。这是相比现状
（写权限仅在 fn）的**攻击面扩大**。缓解手段：

- 路径由 fn 统一生成（`<yyyyMMdd>/<random>-<filename>`），不可预测、不可覆盖（upsert=false）
- 类型/大小由 fn 在签发阶段校验（但注意：直传路径下，攻击者若直接调 Storage 端点
  可绕过 fn 校验 → 需要接受这一取舍，或改用更严的路径前缀策略）

**可选加固（需用户取舍）**：若不接受「登录用户可直写桶」，则需要 fn 签发后由 fn 侧
service role 完成最终落盘（即回到大 body 问题）——无解。故本设计接受该取舍，
并依赖「桶公开读」这一既有事实（孤儿文件本就可被公开访问，见 PRD 决策 A）。

## 5. 迁移与部署

- 新增迁移 `apps/skills-web/supabase/migrations/0006_storage_insert_policy.sql`
  （序号取现有最大 0005 + 1，符合「先查目录再定号」约定）
- fn 新增签发端点 → 需 `supabase functions deploy skills-upload`
- 前端切换 → 需重新构建部署

**部署顺序**（避免中间态不可用）：先上迁移 + fn（新增端点，旧端点保留），再上前端。
旧 multipart 端点在过渡期保留（PRD R5.1），前端可回退。

## 6. 兼容与回退

- 旧端点 `POST /functions/v1/skills-upload`（multipart）**保留不动**，作为回退路径。
- 前端 `uploadFile` 改为两段式；若直传失败（如 Storage 端点异常），可选择回退旧端点
  ——但旧端点对 >100KB 会挂起，故回退仅对 ≤100KB 文件有意义。实现上**不做自动回退**
  （避免双写），保留代码路径供人工切换。
- 上限常量从 `upload-limits.ts` 移到与 fn 共享的位置或保持双份 + 注释同源要求。

## 7. 关键取舍记录

| 取舍 | 选择 | 理由 |
|---|---|---|
| 直传 vs fn 转存 | 直传 | fn 大 body 通道实测不可用 |
| 谁做类型/大小校验 | fn（权威）+ 前端（体验） | 前端可绕过，服务端不可绕 |
| RLS 策略粒度 | 桶级 authenticated INSERT | 更严的路径前缀策略会与 fn 生成的路径耦合，且 token 主体是用户 JWT，路径策略在服务端无法强制 |
| 孤儿对象清理 | 不做 | 与现状一致（现有 fn 转存同样产生孤儿），见 PRD 决策 |
| 进度条 | 不做 | 本任务不改 UI 形态 |
| 分片上传 | 不做 | 整传在本机实测可用（受上行带宽限制，非服务端限制） |

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| service role 签发 upload token 在云端行为与本地不同 | 方案不成立 | 部署后立即用真实 token 验证；保留旧端点回退 |
| RLS 策略放行后未校验类型的文件被写入 | 桶内出现非预期文件 | 路径不可预测 + 类型白名单在 fn；接受攻击面扩大（见 §4） |
| 本机上行 130KB/s 时 50MB 需 ~6.5 分钟 | 用户等待久 | 属本机网络限制，用户网络更快；前端已有超时与错误提示 |
| 迁移序号撞号 | 迁移被静默跳过 | 取 0005+1，落地前 `ls migrations/` 复核 |
