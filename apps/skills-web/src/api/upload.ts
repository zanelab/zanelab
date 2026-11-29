/*
 * skills-web 上传域 api —— `/functions/v1/skills-upload` 调用（任务
 * 11-25-skills-form-upload）。
 *
 * 契约：POST multipart/form-data（字段名 file）→ envelope { code, data, msg }
 * → data: { url, name, size }。失败统一上抛 Error(msg)（toError 语义同 skills.ts）。
 *
 * **不用 RequestClient 传 multipart**：FileUploader/FormData 走裸 fetch——
 * axios 层的 envelope 解包拦截器对 FormData 上传同样可用，但此处响应处理
 * 简单（单字段），直接 fetch + 手动解包更直观。
 *
 * **但裸 fetch 必须自带请求头**（11-29 修复）：裸 fetch 绕过 `props.http`
 * 与本地 RequestClient 的**拦截器链**——apikey / Authorization / x-client-info
 * 三者全由那条链注入，绕过后一个都带不上 → Supabase 网关以
 * `401 MISSING_CREDENTIALS` 拦截（请求根本到不了 Edge Function，所有大小的
 * 文件都传不上去）。头部的取值与装配收敛在 `utils/request-headers.ts`
 * （与 `utils/http.ts` 的拦截器同源，单一事实源）。
 *
 * **Content-Type 不手动设置**：multipart 的 Content-Type 必须由浏览器生成
 * 并带 boundary——手动设会丢掉 boundary，服务端无法解析。
 */
import { apiPrefix } from './prefix';
import { toError } from './skills';
import { buildRequestHeaders } from '../utils/request-headers';

/** 上传响应 data。 */
export interface UploadResult {
  url: string;
  name: string;
  size: number;
}

export const SKILLS_UPLOAD_PATH = '/functions/v1/skills-upload';

/**
 * 上传超时（毫秒）。
 *
 * **为什么需要**：裸 fetch 无超时。实测（11-29）Supabase 网关对超过 ~150KB
 * 的请求体存在挂起行为——请求既不返回也不报错，浏览器会一直等下去（实测
 * 20s+ 仍无响应）。没有超时保护 = 用户界面永远转圈。
 */
export const UPLOAD_TIMEOUT_MS = 30_000;

/** 上传单文件 → { url, name, size }。 */
export async function uploadFile(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file);

  // 超时保护：AbortController + 定时器（fetch 本身不超时）
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);

  let res: unknown;
  try {
    const resp = await fetch(`${apiPrefix()}${SKILLS_UPLOAD_PATH}`, {
      method: 'POST',
      body: form,
      headers: buildRequestHeaders(),
      signal: controller.signal,
    });
    res = await resp.json();
  } catch (e) {
    // AbortError = 触发了上面的超时定时器（主动中止），不是网络错误
    if ((e as Error)?.name === 'AbortError') {
      throw new Error(`上传超时（${UPLOAD_TIMEOUT_MS / 1000}s）`);
    }
    throw toError(e);
  } finally {
    clearTimeout(timer);
  }

  const envelope = res as { code?: number; data?: UploadResult; msg?: string };
  if (envelope?.code === 0 && envelope.data?.url) return envelope.data;
  // 服务端 msg 透传：「请先登录」/「没有执行此操作的权限」/「不支持的文件类型」
  // 等语义已可诊断，不压成笼统的「上传失败」
  throw new Error(envelope?.msg || undefined);
}
