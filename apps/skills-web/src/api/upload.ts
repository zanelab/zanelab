/*
 * skills-web 上传域 api —— 技能包/效果媒体上传（任务 11-25 建，11-30 改直传）。
 *
 * ## 契约（两段式）
 *
 *   ① POST {apiPrefix}/functions/v1/skills-upload/sign   JSON 元数据（无文件体）
 *      → envelope { code, data: { path, token, signedUrl, url }, msg }
 *   ② PUT  {signedUrl}                                    body = 文件本体
 *      → Storage 直传（200 = 成功）
 *   ③ 返回 UploadResult { url, name, size }（**契约不变**，上层组件零改动）
 *
 * ## 为什么是直传而不是 multipart 传给 fn（11-30 实测）
 *
 * Edge Function 的**请求体传输通道**在大 body 时吞吐塌陷：256KB 正常 2.4s 抵达；
 * 1MB 起 body 传完却零响应（http=000，连响应头都没有），speed 从 111KB/s 掉到
 * 8.6KB/s；而同样大小的文件走 Storage 直传通道（5MB/20MB/25MB）均正常抵达。
 * **瓶颈在 fn 通道，不在网关整体，也不是文件大小限制**——所以修法是换通道，
 * 而不是缩小上限（11-29 曾误压到 100KB，11-30 已更正回 50MB = Storage 硬上限）。
 *
 * ①的签发请求**体积极小**（只传 name/size/type），天然避开大 body 通道；文件本体
 * 直接给 Storage，不经过 fn。
 *
 * ## 头部
 *
 * - ①段用 `buildRequestHeaders()`（apikey / Authorization / x-client-info）——裸 fetch
 *   绕过 `props.http` 与本地 RequestClient 的**拦截器链**，三头必须自带，否则被
 *   Supabase 网关以 401 MISSING_CREDENTIALS 拦截（请求到不了函数）。
 * - ②段**不带** Authorization——upload token 自身即凭证；只带 Content-Type（文件自身
 *   的 mime）。
 */
import { apiPrefix } from './prefix';
import { toError } from './skills';
import { buildRequestHeaders } from '../utils/request-headers';

/** 上传响应 data（**对外契约，勿改**）。 */
export interface UploadResult {
  url: string;
  name: string;
  size: number;
}

/** 签发端点（fn 侧只收元数据）。 */
export const SKILLS_UPLOAD_PATH = '/functions/v1/skills-upload';
export const SKILLS_UPLOAD_SIGN_PATH = `${SKILLS_UPLOAD_PATH}/sign`;

/**
 * 签发段超时（毫秒）。
 *
 * 签发请求体积极小（name/size/type），理应秒回——30s 是宽松兜底。
 */
export const SIGN_TIMEOUT_MS = 30_000;

/**
 * 直传段超时（毫秒）。
 *
 * **为什么比签发段长得多**：直传的是文件本体（最大 50MB）。实测本机上行仅
 * 130KB/s（10MB POST Cloudflare = 77s）——50MB 在慢网络下需数分钟。30s 的超时
 * 会把「正常的大文件上传」误杀成超时错误。
 *
 * 10 分钟是权衡：足够覆盖极慢网络（50MB @ ~90KB/s），又不至于让失败请求无限
 * 占用连接。超时后错误文案明确说明是超时而非失败。
 */
export const STORAGE_UPLOAD_TIMEOUT_MS = 10 * 60_000;

/** 签发端点返回的 data。 */
interface SignResult {
  path: string;
  token: string;
  signedUrl: string;
  url: string;
}

/** ① 签发：校验权限 + 类型/大小，拿到直传凭证。 */
async function signUpload(file: File): Promise<SignResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SIGN_TIMEOUT_MS);

  let res: unknown;
  try {
    const resp = await fetch(`${apiPrefix()}${SKILLS_UPLOAD_SIGN_PATH}`, {
      method: 'POST',
      headers: {
        ...buildRequestHeaders(),
        'Content-Type': 'application/json',
      },
      // 只传元数据——**不含文件本体**（这正是该端点存在的意义）
      body: JSON.stringify({
        name: file.name,
        size: file.size,
        type: file.type,
      }),
      signal: controller.signal,
    });
    res = await resp.json();
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') {
      throw new Error(`上传超时（${SIGN_TIMEOUT_MS / 1000}s）`);
    }
    throw toError(e);
  } finally {
    clearTimeout(timer);
  }

  const envelope = res as { code?: number; data?: SignResult; msg?: string };
  if (envelope?.code === 0 && envelope.data?.signedUrl) return envelope.data;
  // 服务端 msg 透传：「请先登录」/「没有执行此操作的权限」/「不支持的文件类型」
  // /「文件超过 50MB 上限」等语义已可诊断，不压成笼统的「上传失败」
  throw new Error(envelope?.msg || undefined);
}

/** ② 直传：把文件本体 PUT 到 Storage 的签名端点。 */
async function putToStorage(file: File, signedUrl: string): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), STORAGE_UPLOAD_TIMEOUT_MS);

  try {
    const resp = await fetch(signedUrl, {
      method: 'PUT',
      body: file,
      // Content-Type 用文件自身 mime（浏览器不再自动生成——此处是裸 PUT 非 FormData）
      headers: file.type ? { 'Content-Type': file.type } : undefined,
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(storageErrorMessage(resp.status));
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') {
      throw new Error(
        `上传超时（${STORAGE_UPLOAD_TIMEOUT_MS / 60000} 分钟）——文件可能过大或网络过慢`,
      );
    }
    throw toError(e);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Storage 直传失败的错误文案（按状态码分类，可诊断）。
 *
 * Storage 与 fn 的错误体不同（{ statusCode, error, message }），不套 envelope 语义。
 */
function storageErrorMessage(status: number): string {
  if (status === 401 || status === 403) {
    return '没有上传权限（请重新登录后再试）';
  }
  if (status === 400) {
    return '上传请求被拒绝（文件类型或大小不符合要求）';
  }
  if (status === 409) {
    return '同名文件已存在，请重试';
  }
  return `上传失败（HTTP ${status}）`;
}

/** 上传单文件 → { url, name, size }。 */
export async function uploadFile(file: File): Promise<UploadResult> {
  const signed = await signUpload(file);
  await putToStorage(file, signed.signedUrl);
  return {
    url: signed.url,
    name: file.name,
    size: file.size,
  };
}
