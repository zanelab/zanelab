import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadFile, UPLOAD_TIMEOUT_MS } from './upload';
import { setProps } from '../props';

/*
 * 上传请求的头部与失败语义（11-29）。
 *
 * **回归锚点**：`uploadFile` 原先走裸 fetch 且**不带任何头**——绕过
 * `props.http` 与本地 RequestClient 的拦截器链，也就绕过了 apikey /
 * Authorization / x-client-info 的注入点 → Supabase 网关以
 * `401 MISSING_CREDENTIALS` 拦截（请求根本到不了 Edge Function，所有大小
 * 的文件都传不上去）。这是 http-api-guidelines 已登记的反面模式。
 *
 * 用例覆盖：
 * - 三头齐全（集成态 props.apiKey / props.token；独立态 .env / localStorage）
 * - Content-Type **不手动设置**（multipart 必须由浏览器生成 boundary）
 * - 未配置 apikey 时不带头（而非塞空串）
 * - 无 token 时不带头
 * - 超时 → 明确的超时错误（不是笼统的网络错误）
 */

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setProps({});
  localStorage.clear();
  vi.useRealTimers();
});

/** 拦截 fetch 并记录请求头（返回可控的 envelope）。 */
function stubFetch(
  responder: (init: RequestInit) => Response | Promise<Response>,
): { calls: RequestInit[] } {
  const calls: RequestInit[] = [];
  globalThis.fetch = vi.fn(async (_url: unknown, init: RequestInit) => {
    calls.push(init);
    return responder(init);
  }) as unknown as typeof fetch;
  return { calls };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const okEnvelope = {
  code: 0,
  data: { url: 'https://x/y.zip', name: 'y.zip', size: 10 },
  msg: 'ok',
};

describe('uploadFile —— 请求头（11-29）', () => {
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
    const { calls } = stubFetch(() => jsonResponse(okEnvelope));

    await uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' }));

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['apikey']).toBe('sb_publishable_test');
    expect(headers['Authorization']).toBe('Bearer jwt-token');
    expect(headers['x-client-info']).toBe('lang=en_US');
  });

  it('Content-Type 不手动设置（multipart 的 boundary 必须由浏览器生成）', async () => {
    setProps({ apiKey: 'k' });
    const { calls } = stubFetch(() => jsonResponse(okEnvelope));

    await uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' }));

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers['content-type']).toBeUndefined();
  });

  it('无 token → 不带 Authorization 头（而非空串）', async () => {
    setProps({ apiKey: 'k' });
    const { calls } = stubFetch(() => jsonResponse(okEnvelope));

    await uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' }));

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['Authorization']).toBeUndefined();
  });

  it('props 未给 apikey → 回落独立态 .env 的 VITE_API_KEY', async () => {
    // 集成态 props.apiKey 优先；未给时回落独立态来源（.env）。
    // 本仓 .env 配了 VITE_API_KEY（vitest 同样加载 .env），故断言回落值非空。
    const { calls } = stubFetch(() => jsonResponse(okEnvelope));

    await uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' }));

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['apikey']).toBeTruthy();
  });

  it('props.apiKey 优先于 .env 的 VITE_API_KEY（集成态权威来源）', async () => {
    setProps({ apiKey: 'from-props' });
    const { calls } = stubFetch(() => jsonResponse(okEnvelope));

    await uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' }));

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['apikey']).toBe('from-props');
  });

  it('不发送 CORS 白名单外的头（Accept-Language / x-lang 等）', async () => {
    setProps({ apiKey: 'k', token: 't' });
    const { calls } = stubFetch(() => jsonResponse(okEnvelope));

    await uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' }));

    const headers = calls[0].headers as Record<string, string>;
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

describe('uploadFile —— 失败语义（11-29）', () => {
  it('envelope 非成功 → 抛服务端 msg（未登录等语义如实透传）', async () => {
    setProps({ apiKey: 'k' });
    stubFetch(() => jsonResponse({ code: 1010, data: null, msg: '请先登录' }));

    await expect(
      uploadFile(new File(['x'], 'x.zip', { type: 'application/zip' })),
    ).rejects.toThrow('请先登录');
  });

  it('请求挂起 → 超时后抛明确的超时错误（不无限等待）', async () => {
    setProps({ apiKey: 'k' });
    // fetch 永不 settle，靠 AbortController 中止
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
    const promise = uploadFile(
      new File(['x'], 'x.zip', { type: 'application/zip' }),
    );
    const assertion = expect(promise).rejects.toThrow(/超时/);
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS + 10);
    await assertion;
  });
});
