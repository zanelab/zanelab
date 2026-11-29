/*
 * skills-web http 兼容封装（独立运行环境兜底）——iam-web utils/http.ts 的
 * 裁剪平移（任务 11-23-skills-crud-mock）。
 *
 * 集成态：透传宿主 props.http（RequestClient 只读代理，拦截器含解包/token/
 * notify/401 单飞——全部由宿主拦截器链承担，本应用零感知）。
 * 独立态：用 @zanelab/utils RequestClient + 最小拦截器链自建（x-client-info
 * lang= + apikey(.env 配置时) + Authorization Bearer(localStorage 有 token 时)
 * + envelope 解包）。
 *
 * **不含 iam 的 401 单飞刷新链路**：技能接口的 401 只出现在写操作（无/过期
 * JWT），无会话轮换语义——写 401 直接把 envelope 的 msg 抛给调用方提示；
 * 独立态后续接真实登录时再按 iam 版补齐（届时刷新端点在 iam 域）。
 *
 * 业务层只 import 本模块的 get/post/put/del，无 props 分支。
 *
 * **头部取值的单一事实源**：`utils/request-headers.ts` 的 `buildRequestHeaders()`
 * ——本文件的拦截器与裸 fetch 场景（multipart 上传，见 api/upload.ts）共用同一
 * 份 apikey/token/lang 读取逻辑。11-29 修复：上传走裸 fetch 绕过了本文件的
 * 拦截器链 → 缺 apikey → 网关 401 MISSING_CREDENTIALS（所有上传都失败）。
 */
import { defaultResponseInterceptor, RequestClient } from '@zanelab/utils';
import { getProps, type HostHttpClient } from '../props';
import { buildRequestHeaders } from './request-headers';

let localHttp: HostHttpClient | null = null;

/** 独立态本地客户端（幂等）：解包 envelope + 语言头 + apikey + Bearer。 */
function getLocalHttp(): HostHttpClient {
  if (localHttp) return localHttp;
  const client = new RequestClient({
    responseReturn: 'data',
  });
  client.addRequestInterceptor({
    fulfilled: (config) => {
      // 公共头与裸 fetch 场景同源（request-headers.ts）：语言头 + apikey + Bearer。
      // 注意：拦截器路径下 Content-Type 由 axios 按 body 类型自行处理，不在此设。
      for (const [key, value] of Object.entries(buildRequestHeaders())) {
        config.headers.set(key, value);
      }
      return config;
    },
  });
  client.addResponseInterceptor(defaultResponseInterceptor({}));
  localHttp = client as unknown as HostHttpClient;
  return localHttp;
}

export async function post(path: string, body?: unknown): Promise<unknown> {
  const hostHttp = getProps().http as HostHttpClient | undefined;
  if (typeof hostHttp?.post === 'function') {
    return hostHttp.post(path, body);
  }
  return getLocalHttp().post(path, body);
}

// ---- get/put/del 与 post 同形（双态分发；集成态走宿主拦截器链） ----

export async function get(path: string): Promise<unknown> {
  const hostHttp = getProps().http as HostHttpClient | undefined;
  if (typeof hostHttp?.get === 'function') {
    return hostHttp.get(path);
  }
  return getLocalHttp().get(path);
}

export async function put(path: string, body?: unknown): Promise<unknown> {
  const hostHttp = getProps().http as HostHttpClient | undefined;
  if (typeof hostHttp?.put === 'function') {
    return hostHttp.put(path, body);
  }
  return getLocalHttp().put(path, body);
}

/** del（非 delete）：delete 是 JS 保留字，与 RequestClient 方法名解耦 */
export async function del(path: string): Promise<unknown> {
  const hostHttp = getProps().http as HostHttpClient | undefined;
  if (typeof hostHttp?.delete === 'function') {
    return hostHttp.delete(path);
  }
  return getLocalHttp().delete(path);
}
