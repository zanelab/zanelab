import { afterEach, describe, expect, it } from 'vitest';
import { uploadFile } from './upload';
import { setProps } from '../props';
import { server } from '../mocks/server';
import { http, HttpResponse } from 'msw';

/*
 * 上传两段式的**集成**链路（11-30）：经 MSW node server 跑完整流程——
 * ① POST /skills-upload/sign → ② PUT {signedUrl} → 回填 { url, name, size }。
 *
 * 与 upload.test.ts 的分工：那里 mock fetch 逐段断言（头、方法、body），
 * 这里用**真实 fetch + 真实 mock handler**，验证两侧契约能对上——尤其
 * 「fn 返回的 signedUrl 与 mock 的 Storage PUT handler 路径一致」这件
 * 事，单测 mock fetch 时是绕过的（它自己造 URL），验不到。
 *
 * **MSW 的 onUnhandledRequest: 'error'（见 src/test/setup.ts）**：任何未注册
 * handler 的请求在测试期直接报错——直传端点若没被正确拦截，本用例会失败。
 */

afterEach(() => {
  setProps({});
  localStorage.clear();
});

describe('uploadFile —— 两段式集成链路（11-30）', () => {
  it('签发 → 直传 → 回填：完整跑通', async () => {
    setProps({
      apiKey: 'k',
      token: 'mock-admin', // 裸 token（Bearer 前缀由 buildRequestHeaders 加）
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
        locale: 'zh-CN',
      },
    });

    const file = new File(['hello'], 'demo.mp4', { type: 'video/mp4' });
    const result = await uploadFile(file);

    expect(result.name).toBe('demo.mp4');
    expect(result.size).toBe(file.size);
    // mock 的公开 URL 形态（skill-assets 桶）
    expect(result.url).toContain('/storage/v1/object/skill-assets/');
  });

  it('直传段失败（403）→ 抛出可诊断的权限错误', async () => {
    setProps({ apiKey: 'k', token: 'mock-admin' });

    // 覆盖 Storage PUT handler 模拟直传被拒
    server.use(
      http.put(
        'https://*.supabase.co/storage/v1/object/upload/sign/:bucket/*',
        () => new HttpResponse(null, { status: 403 }),
      ),
    );

    const file = new File(['hello'], 'demo.mp4', { type: 'video/mp4' });
    await expect(uploadFile(file)).rejects.toThrow(/没有上传权限/);
  });

  it('签发段未登录 → 抛「请先登录」，且**不发起直传**', async () => {
    // 无 Authorization → mock 签发 handler 返回 1010
    setProps({ apiKey: 'k' });

    let putCalled = false;
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT') putCalled = true;
    });

    const file = new File(['hello'], 'demo.mp4', { type: 'video/mp4' });
    await expect(uploadFile(file)).rejects.toThrow('请先登录');
    expect(putCalled).toBe(false);
  });
});
