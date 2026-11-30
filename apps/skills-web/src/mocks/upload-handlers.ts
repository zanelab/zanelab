import { delay, http, HttpResponse } from 'msw';
import { INTEGRATION_PREFIX } from '../api/endpoints';
import { SKILLS_UPLOAD_PATH, SKILLS_UPLOAD_SIGN_PATH } from '../api/upload';
import { can, resolvePermissions } from './auth';

/*
 * skills-web 上传 mock handler（任务 11-25 建；11-30 改为两段式直传契约）。
 *
 * 契约 = skills-upload Edge Fn（apps/skills-web/supabase/functions/
 * skills-upload/index.ts）：
 * - POST /skills-upload/sign  JSON 元数据 { name, size, type }
 *   → envelope { code, data: { path, token, signedUrl, url }, msg }
 * - PUT  {signedUrl}          Storage 直传（body = 文件本体）
 *   → 200 成功
 * - 无 JWT → 1010/401；无 create/update 码 → 1011/403
 * - 类型不符 / 超限 → 1014（msg 与 fn 文案对齐）
 *
 * **直传端点为什么必须 mock**：fn 返回的 signedUrl 是指向云 Supabase 的**绝对
 * URL**（https://<ref>.supabase.co/storage/v1/object/upload/sign/...）。mock 模式下
 * 若不注册该 handler，MSW 的 onUnhandledRequest: 'bypass' 会让请求**真的发到
 * 云端**——被 RLS 拒绝（403），mock 模式下的上传链路直接断掉。故用通配 host
 * 拦截 Storage 上传路径。
 *
 * mock 不做真实类型/大小校验的数据面检查（MSW 里文件对象是占位）——行为覆盖：
 * 签发成功返回假凭证、直传成功、无权限两条门控路径。
 */

const pagePaths = (p: string) => [p, `${INTEGRATION_PREFIX}${p}`];

const ok = (data: unknown) => HttpResponse.json({ code: 0, data, msg: 'ok' });
const fail = (code: number, msg: string, status = 400) =>
  HttpResponse.json({ code, data: null, msg }, { status });

/** mock 桶名与对象前缀（与 fn 的 BUCKET 一致）。 */
const MOCK_BUCKET = 'skill-assets';

/** 签发端点（JSON 元数据 → 直传凭证）。 */
export const uploadSignHandlers = pagePaths(SKILLS_UPLOAD_SIGN_PATH).map(
  (path) =>
    http.post(path, async ({ request }) => {
      await delay(150);
      // 权限：create 或 update 任一（与 fn requireUploadPermission 同语义）
      const perms = resolvePermissions(request);
      if (
        !can(perms, 'skills:skill:create') &&
        !can(perms, 'skills:skill:update')
      ) {
        const auth = request.headers.get('authorization');
        return auth
          ? fail(1011, '没有执行此操作的权限', 403)
          : fail(1010, '请先登录', 401);
      }

      // 元数据解析（fn 同款：缺 name / 负数 size → invalidBody）
      let meta: { name?: string; size?: number; type?: string } = {};
      try {
        const parsed: unknown = await request.json();
        if (parsed && typeof parsed === 'object') {
          meta = parsed as { name?: string; size?: number; type?: string };
        }
      } catch {
        return fail(1001, '请求格式错误');
      }
      const name = typeof meta.name === 'string' ? meta.name : '';
      const size = typeof meta.size === 'number' ? meta.size : -1;
      if (!name || size < 0) return fail(1001, '请求格式错误');

      // 假路径（形如 fn 的 <yyyyMMdd>/<random>-<filename>）
      const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const rand = Math.random().toString(16).slice(2, 10);
      const safe = name.replace(/[^\w.-]+/g, '_');
      const objectPath = `${day}/${rand}-${safe}`;

      // 假直传 URL（指向 mock 域；由 storageUploadHandlers 拦截）
      const signedUrl = `https://mock.supabase.co/storage/v1/object/upload/sign/${MOCK_BUCKET}/${objectPath}?token=mock-token`;

      return ok({
        path: objectPath,
        token: 'mock-token',
        signedUrl,
        url: `https://mock.supabase.co/storage/v1/object/${MOCK_BUCKET}/${objectPath}`,
      });
    }),
);

/**
 * Storage 直传端点（PUT）——拦截任意 Supabase host 的上传路径。
 *
 * host 用通配 `*.supabase.co`：fn 返回的 signedUrl 指向真实项目 ref（云端），
 * mock 模式下不应真发出去。路径形态：
 * /storage/v1/object/upload/sign/{bucket}/{path}
 */
export const storageUploadHandlers = [
  http.put(
    'https://*.supabase.co/storage/v1/object/upload/sign/:bucket/*',
    async () => {
      await delay(300);
      return new HttpResponse(null, { status: 200 });
    },
  ),
  // 本地 mock 域（签发 handler 返回的 mock.supabase.co）
  http.put(
    'https://mock.supabase.co/storage/v1/object/upload/sign/:bucket/*',
    async () => {
      await delay(300);
      return new HttpResponse(null, { status: 200 });
    },
  ),
];

/** 旧 multipart 端点（过渡期回退路径，11-30 保留）。 */
export const uploadHandlers = pagePaths(SKILLS_UPLOAD_PATH).map((path) =>
  http.post(path, async ({ request }) => {
    await delay(300);
    // 权限：create 或 update 任一（与 fn requireUploadPermission 同语义）
    const perms = resolvePermissions(request);
    if (
      !can(perms, 'skills:skill:create') &&
      !can(perms, 'skills:skill:update')
    ) {
      const auth = request.headers.get('authorization');
      return auth
        ? fail(1011, '没有执行此操作的权限', 403)
        : fail(1010, '请先登录', 401);
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File))
      return fail(1014, '缺少上传文件（字段名 file）');
    // 假 URL（mock 无 Storage）；保留扩展名便于前端按 kind 推断
    const name = file.name || 'upload.bin';
    return ok({
      url: `https://mock.storage/skill-assets/mock/${encodeURIComponent(name)}`,
      name,
      size: file.size,
    });
  }),
);
