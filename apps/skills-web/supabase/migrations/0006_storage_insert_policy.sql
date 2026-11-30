-- 0006: skill-assets 桶的 INSERT 策略 —— 前端直传 Storage 的前置条件（任务
--    11-30-skills-upload-direct-storage）
--
-- 背景：原上传走 Edge Function 转存（fn 用 service role 绕 RLS 写桶）。实测
-- （2026-11-30）fn 的**请求体传输通道**在大 body 时吞吐塌陷：256KB 正常 2.4s
-- 抵达，1MB 起 body 传完却零响应（http=000，无响应头），speed 从 111KB/s 掉到
-- 8.6KB/s；而同样大小的文件走 Storage 直传通道 5MB/20MB/25MB 均正常抵达。
-- 瓶颈在 fn 通道，不在网关整体 —— 故改为「fn 只签发上传凭证（体积极小）+ 前端
-- 直传 Storage」。
--
-- 为什么必须加这条策略：桶当前**没有** INSERT 策略，直传会被 RLS 拒绝
-- （实测 403 "new row violates row-level security policy"）。fn 用 service role
-- 签发的 upload token，其实际写入主体是**登录用户**（authenticated），
-- 因此策略至少要放行 authenticated 用户对 skill-assets 桶的 INSERT。
--
-- ⚠️ 安全代价（如实记录，已获用户确认）：本策略意味着**任何登录用户**都能往
-- skill-assets 桶写对象——相比现状（写权限仅在 fn 内）攻击面扩大。缓解：
--   ① 对象路径由 fn 统一生成（<yyyyMMdd>/<random>-<filename>），不可预测；
--   ② 直传一律 upsert=false（不可覆盖既有对象）；
--   ③ 类型白名单与大小上限在 fn 签发阶段校验（注意：绕过 fn 直接调 Storage
--      端点可跳过该校验 —— 这是本方案接受的取舍）；
--   ④ 桶本就 public read，孤儿文件本就可被公开访问（见 PRD 决策 D3：
--      不做孤儿对象清理，与原 fn 转存路径的性质一致）。
--
-- 幂等：drop policy if exists + create policy，重复执行不报错。

-- ---------- 策略：authenticated 可向 skill-assets 插入对象 ----------

drop policy if exists "Allow authenticated insert on skill-assets"
  on storage.objects;

create policy "Allow authenticated insert on skill-assets"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'skill-assets');
