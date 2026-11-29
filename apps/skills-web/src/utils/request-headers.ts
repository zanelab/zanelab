/*
 * 请求头装配 —— 裸 fetch 场景的唯一头部来源（11-29）。
 *
 * **为什么需要**：本应用的常规请求走 `utils/http.ts` 的兼容层（集成态透传
 * `props.http`，独立态自建 RequestClient），两态都经**拦截器链**注入
 * `apikey` / `Authorization` / `x-client-info`。但 multipart 上传走裸
 * `fetch`（FormData 的 Content-Type 必须由浏览器生成、不能手动设置，走 axios
 * 需额外处理 boundary 删除，复杂度不抵收益）——裸 fetch **绕过拦截器链**，
 * 也就绕过了全部头部注入点。
 *
 * 后果（11-29 实测）：上传请求不带 `apikey` → 被 Supabase 网关以
 * `401 MISSING_CREDENTIALS` 拦截（请求根本到不了 Edge Function，所有大小
 * 的文件都传不上去）。这是 http-api-guidelines「反面模式」里已登记的坑：
 * 「手写裸 fetch 调 Supabase 端点不带 apikey」。
 *
 * **取值来源与 `utils/http.ts` 拦截器同源**（同一份 apikey/token/lang 读取逻辑，
 * 单一事实源——两个文件各读一遍必然漂移）：
 * - `x-client-info: lang=<locale>`：语言主通道（Edge Function `detectLang`
 *   解析 `lang=` 字段）。**不能用 `Accept-Language`**——它在网关 CORS 白名单外，
 *   线上已踩坑（见 portal `session-headers.ts` 头注释）。
 * - `apikey`：集成态取宿主下发的 `props.apiKey`（宿主 axios 实例内部注入的
 *   publishable key 子应用看不到，需 register.ts 显式下发）；独立态取 `.env`
 *   的 `VITE_API_KEY`。
 * - `Authorization: Bearer <token>`：集成态取宿主 getter 下发的 `props.token`；
 *   独立态取 `localStorage.iam_token`。token 为空则**不带头**（logout 后的
 *   fire-and-forget 请求不附带；服务端会如实返回未登录）。
 *
 * **只发网关 CORS 白名单内的头**：authorization / x-client-info / apikey /
 * content-type。白名单外的头会让预检被平台网关拒绝。
 */
import { getProps } from '../props';

/** 独立态 apikey（.env VITE_API_KEY；与本地客户端请求拦截器同源，单点读取） */
export function readApiKey(): string | undefined {
  return import.meta.env.VITE_API_KEY as string | undefined;
}

/** 独立态本地会话 token key（与 iam 独立态 localStorage.iam_token 同名约定） */
const STANDALONE_TOKEN_KEY = 'iam_token';

/** 独立态本地会话 token（无则 null）。 */
export function readToken(): string | null {
  try {
    return localStorage.getItem(STANDALONE_TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * 当前请求应携带的公共头（apikey / Authorization / x-client-info）。
 *
 * **不含 Content-Type**：multipart 上传必须让浏览器自己生成带 boundary 的
 * Content-Type——手动设置会丢掉 boundary，服务端无法解析。
 */
export function buildRequestHeaders(): Record<string, string> {
  const props = getProps();
  const headers: Record<string, string> = {};

  // 语言：与 http.ts 拦截器同格式（edge fn detectLang 对 lang= 值做 /zh/i
  // 包含检测，'zh-CN'/'zh_CN' 两种都命中）
  const locale = (props.preferences?.locale as string) ?? 'zh-CN';
  headers['x-client-info'] = `lang=${locale.replace('-', '_')}`;

  // apikey：集成态取宿主下发值，独立态取 .env（配置了才带）
  const apiKey = (props.apiKey as string | undefined) ?? readApiKey();
  if (apiKey) headers['apikey'] = apiKey;

  // 会话凭据：集成态取宿主 token getter，独立态取 localStorage；空则不带头
  const token = (props.token as string | undefined) ?? readToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  return headers;
}
