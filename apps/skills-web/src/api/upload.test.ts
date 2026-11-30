import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  uploadFile,
  SIGN_TIMEOUT_MS,
  STORAGE_UPLOAD_TIMEOUT_MS,
} from './upload';
import { setProps } from '../props';

/*
 * 上传两段式契约（11-30）。
 *
 * **回归锚点 1（11-29）**：原上传走裸 fetch 且**不带任何头**——绕过 `props.http`
 * 与本地 RequestClient 的拦截器链，也就绕过了 apikey / Authorization /
 * x-client-info 的注入点 → Supabase 网关以 `401 MISSING_CREDENTIALS` 拦截
 * （请求根本到不了 Edge Function，所有大小的文件都传不上去）。
 *
 * **回归锚点 2（11-30）**：原上传把**文件本体** multipart POST 给 fn——实测 fn
 * 的请求体传输通道在大 body 时吞吐塌陷（256KB 正常 2.4s 抵达；1MB 起 body 传完
 * 却零响应，speed 从 111KB/s 掉到 8.6KB/s）。改为两段式：
 *   ① POST /skills-upload/sign（JSON 元数据，**无文件体**）→ 直传凭证
 *   ② PUT {signedUrl}（body = 文件本体）→ Storage 直传
 *
 * 用例覆盖：
 * - ①段三头齐全（apikey / Authorization / x-client-info）、body 是 JSON 元数据
 * - ②段 PUT 到 signedUrl、body 是 File、Content-Type = file.type、**不带** Authorization
 * - **回归断言**：不再向 multipart 端点 POST 文件体
 * - 失败语义：签发段透传服务端 msg；直传段按状态码分类
 * - 超时：两段各自有独立超时
 */

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setProps({});
  localStorage.clear();
  vi.useRealTimers();
});

interface FetchCall {
  url: string;
  init: RequestInit;
}

/**
 * 拦截 fetch 并记录调用（按调用顺序返回 responder 的结果）。
 *
 * responder 收到 (url, init, callIndex)，可分别mock 签发段与直传段。
 */
function stubFetch(
  responder: (
    url: string,
    init: RequestInit,
    index: number,
  ) => Response | Promise<Response>,
): { calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  globalThis.fetch = vi.fn(async (url: unknown, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return responder(String(url), init, calls.length - 1);
  }) as unknown as typeof fetch;
  return { calls };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** 签发段的成功 envelope。 */
const signOk = {
  code: 0,
  data: {
    path: '20261130/abcd1234-x.zip',
    token: 'sign-token',
    signedUrl:
      'https://proj.supabase.co/storage/v1/object/upload/sign/skill-assets/20261130/abcd1234-x.zip?token=sign-token',
    url: 'https://proj.supabase.co/storage/v1/object/skill-assets/20261130/abcd1234-x.zip',
  },
  msg: 'ok',
};

/** 默认 responder：第 0 次调用（签发）返回 envelope，其余（直传）返回 200。 */
function signThenOk() {
  return (_url: string, _init: RequestInit, index: number) =>
    index === 0 ? jsonResponse(signOk) : new Response('', { status: 200 });
}

function zipFile(): File {
  return new File(['x'], 'x.zip', { type: 'application/zip' });
}

describe('uploadFile —— ① 签发段（11-30）', () => {
  it('携带 apikey / Authorization / x-client-info 三头', async () => {
    setProps({
      apiKey: 'sb_publishable_test',
      token: 'jwt-token',
      // SubAppPreferences 全字段必填（宿主快照形态）；本套用例只消费 locale
      preferences: {
        mode: 'light',
        colorPrimary: '',
        colorDestructive: '',
        colorSuccess: '',
        colorWarning: '',
        radius: '0.5',
        fontSize: 14,
        colorGrayMode: false,
        colorWeakMode: false,
        locale: 'en-US',
      },
    });
    const { calls } = stubFetch(signThenOk());

    await uploadFile(zipFile());

    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers['apikey']).toBe('sb_publishable_test');
    expect(headers['Authorization']).toBe('Bearer jwt-token');
    expect(headers['x-client-info']).toBe('lang=en_US');
  });

  it('请求体是 JSON 元数据（不含文件本体）——这是绕开 fn 大 body 通道的关键', async () => {
    setProps({ apiKey: 'k' });
    const { calls } = stubFetch(signThenOk());

    const file = zipFile();
    await uploadFile(file);

    const body = JSON.parse(calls[0].init.body as string);
    expect(body).toEqual({
      name: 'x.zip',
      size: file.size,
      type: 'application/zip',
    });
    // body 是字符串（不是 FormData/File）——fn 收到的是极小请求体
    expect(typeof calls[0].init.body).toBe('string');
  });

  it('不再向 multipart 端点 POST 文件体（11-30 根因回归断言）', async () => {
    setProps({ apiKey: 'k' });
    const { calls } = stubFetch(signThenOk());

    await uploadFile(zipFile());

    // 只有两次调用：签发（POST /sign）+ 直传（PUT）
    expect(calls).toHaveLength(2);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].url).toContain('/skills-upload/sign');
    expect(calls[1].init.method).toBe('PUT');
    // 没有任何调用是 multipart 的文件 POST
    expect(calls.some((c) => c.init.body instanceof FormData)).toBe(false);
  });

  it('不发送 CORS 白名单外的头（Accept-Language / x-lang 等）', async () => {
    setProps({ apiKey: 'k', token: 't' });
    const { calls } = stubFetch(signThenOk());

    await uploadFile(zipFile());

    const headers = calls[0].init.headers as Record<string, string>;
    const allowed = new Set([
      'apikey',
      'authorization',
      'x-client-info',
      'content-type',
    ]);
    expect(
      Object.keys(headers).filter((h) => !allowed.has(h.toLowerCase())),
    ).toEqual([]);
  });
});

describe('uploadFile —— ② 直传段（11-30）', () => {
  it('PUT 到 signedUrl，body 是文件本体，Content-Type 用文件 mime', async () => {
    setProps({ apiKey: 'k' });
    const { calls } = stubFetch(signThenOk());

    const file = zipFile();
    await uploadFile(file);

    expect(calls[1].url).toBe(signOk.data.signedUrl);
    expect(calls[1].init.method).toBe('PUT');
    expect(calls[1].init.body).toBe(file);
    const headers = calls[1].init.headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/zip');
  });

  it('直传段不带 Authorization（token 自身即凭证）', async () => {
    setProps({ apiKey: 'k', token: 'jwt' });
    const { calls } = stubFetch(signThenOk());

    await uploadFile(zipFile());

    const headers = calls[1].init.headers as Record<string, string>;
    expect(headers['Authorization']).toBeUndefined();
    expect(headers['apikey']).toBeUndefined();
  });

  it('返回 { url, name, size }（对外契约不变）', async () => {
    setProps({ apiKey: 'k' });
    stubFetch(signThenOk());

    const file = zipFile();
    const result = await uploadFile(file);

    expect(result).toEqual({
      url: signOk.data.url,
      name: 'x.zip',
      size: file.size,
    });
  });
});

describe('uploadFile —— 失败语义（11-30）', () => {
  it('签发段 envelope 非成功 → 抛服务端 msg（未登录等语义如实透传）', async () => {
    setProps({ apiKey: 'k' });
    stubFetch(() => jsonResponse({ code: 1010, data: null, msg: '请先登录' }));

    await expect(uploadFile(zipFile())).rejects.toThrow('请先登录');
  });

  it('签发段类型/大小非法 → 抛服务端 msg', async () => {
    setProps({ apiKey: 'k' });
    stubFetch(() =>
      jsonResponse({ code: 1014, data: null, msg: '文件超过 50MB 上限' }),
    );

    await expect(uploadFile(zipFile())).rejects.toThrow('文件超过 50MB 上限');
  });

  it('直传 403 → 权限类错误（可诊断）', async () => {
    setProps({ apiKey: 'k' });
    stubFetch((_url, _init, index) =>
      index === 0
        ? jsonResponse(signOk)
        : jsonResponse({ statusCode: 403, message: 'denied' }, 403),
    );

    await expect(uploadFile(zipFile())).rejects.toThrow(/没有上传权限/);
  });

  it('直传 400 → 请求被拒（类型/大小类）', async () => {
    setProps({ apiKey: 'k' });
    stubFetch((_url, _init, index) =>
      index === 0 ? jsonResponse(signOk) : new Response('', { status: 400 }),
    );

    await expect(uploadFile(zipFile())).rejects.toThrow(/上传请求被拒绝/);
  });

  it('签发段挂起 → 超时后抛明确的超时错误（不无限等待）', async () => {
    setProps({ apiKey: 'k' });
    globalThis.fetch = vi.fn(
      (_url: unknown, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    ) as unknown as typeof fetch;

    vi.useFakeTimers();
    const promise = uploadFile(zipFile());
    const assertion = expect(promise).rejects.toThrow(/超时/);
    await vi.advanceTimersByTimeAsync(SIGN_TIMEOUT_MS + 10);
    await assertion;
  });

  it('直传段挂起 → 超时后抛明确的超时错误（超时窗口按大文件放宽）', async () => {
    setProps({ apiKey: 'k' });
    // 第 0 次调用（签发）正常返回；之后（直传）挂起直到 abort
    let callCount = 0;
    globalThis.fetch = vi.fn(
      (_url: unknown, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          if (callCount++ === 0) {
            resolve(jsonResponse(signOk));
            return;
          }
          init.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    ) as unknown as typeof fetch;

    vi.useFakeTimers();
    const promise = uploadFile(zipFile());
    const assertion = expect(promise).rejects.toThrow(/超时/);
    await vi.advanceTimersByTimeAsync(STORAGE_UPLOAD_TIMEOUT_MS + 10);
    await assertion;
  });
});
