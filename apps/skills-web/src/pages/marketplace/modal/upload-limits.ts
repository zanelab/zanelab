/*
 * 上传大小上限 —— 单一事实源（11-30 更新）。
 *
 * **为什么是 50MB**：Supabase **Storage 单文件硬上限**就是 50MB —— 取该上限，
 * 不再人为收紧。
 *
 * **更正 11-29 的错误结论（重要）**：11-29 记录「Supabase 网关对请求体大小存在
 * 挂起行为——实测 50KB/100KB 10/10 正常，150KB 9/10，250KB 4/10，600KB 起
 * 0/10」，据此把上限从 50MB 压到 100KB。复测（2026-11-30）证明该结论**不成立**：
 *
 *   ① 当时的 curl 超时（40s/60s）不足以区分「服务端拒绝」与「本机上行慢」——
 *      样本量小（每档 10 次）且超时判据选错。
 *   ② 真实根因是 **Edge Function 的请求体传输通道**在大 body 时吞吐塌陷：
 *      256KB 正常 2.4s 抵达；1MB 起 body 传完却**零响应**（http=000，连响应头
 *      都没有），speed 从 111KB/s 掉到 **8.6KB/s**（1/13）。
 *   ③ 同样大小的文件走 **Storage 直传通道**（5MB/20MB/25MB）均**正常抵达**
 *      （RLS 拒绝证明 body 完整送达）。
 *   ④ 本机上行基线仅 130KB/s（10MB POST Cloudflare 实测 77s）——所谓「挂起」
 *      里混入了本机带宽慢这一因素。
 *
 * **真正的修法不是缩小上限，而是换通道**：11-30 改为「fn 只签发上传凭证
 * （体积极小，天然避开大 body 通道）+ 前端直传 Storage」（见
 * apps/skills-web/src/api/upload.ts 与 fn 的 /skills-upload/sign 端点）。
 * 上限因此可以如实回到平台硬上限 50MB。
 *
 * 两端口径必须一致：本文件（前端预检的真正生效点）与 Edge Function 的
 * MAX_SIZE（supabase/functions/skills-upload/index.ts）用同一个值。
 * 改一侧必须同步另一侧。
 */

/** 上传大小上限（字节）= 50MB = Supabase Storage 单文件硬上限。 */
export const UPLOAD_MAX_BYTES = 50 * 1024 * 1024;

/** 上传大小上限的可读文本（供 hint 文案与提示复用；「50MB」而非「50.0MB」）。 */
export const UPLOAD_MAX_LABEL = '50MB';
