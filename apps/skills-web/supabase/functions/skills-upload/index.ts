// skills-upload: Edge Function — 技能资源上传
//
// 任务 11-25-skills-form-upload：技能包（单文件 zip）与效果展示（多文件
// 图片/视频）的上传端点。骨架（envelope/鉴权/CORS）复制自 functions/skills
// （同款 requirePermission 模式，来源注释见彼处）。
//
// 契约：
//   POST /skills-upload        multipart/form-data，字段名 file
//     → requirePermission('skills:skill:create' 或 'skills:skill:update'
//       —— 两码任一持有即可上传（新建前无 update 场景）
//     → 类型白名单（扩展名 + mime 双校验）+ 50MB 上限 → 1014
//     → service role 转存 Storage skill-assets/<yyyyMMdd>/<random>-<filename>
//     → { url: <public URL> }
//
//   POST /skills-upload/sign   JSON 元数据（**不含文件 body**）
//     → 同款鉴权 + 同款类型/大小校验（按元数据判定）
//     → service role 签发 Storage upload token
//     → { path, token, signedUrl, url }
//
// 为什么新增 /sign（任务 11-30-skills-upload-direct-storage）：实测 fn 的**请求体
// 传输通道**在大 body 时吞吐塌陷——256KB 正常 2.4s 抵达，1MB 起 body 传完却
// 零响应（http=000，连响应头都没有），speed 从 111KB/s 掉到 8.6KB/s；而同样
// 大小的文件走 Storage 直传通道（5MB/20MB/25MB）均正常抵达。瓶颈在 fn 通道，
// 不在网关整体。
//
// /sign 的设计要点：**签发请求体积极小**（只传 name/size/type），天然避开大
// body 通道；文件本体走 Storage 直传，不经过 fn。写权限仍由本 fn 控制
// （类型白名单/大小/权限码都在签发阶段校验），代价是桶需一条 authenticated
// INSERT 策略（见 migrations/0006_storage_insert_policy.sql）。
//
// 旧 multipart 端点保留未动，作为过渡期回退路径。
// @ts-expect-error jsr module — resolved by Deno runtime
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

// @ts-expect-error jsr module — resolved by Deno runtime
import { withSupabase } from 'jsr:@supabase/server@^1';

// @ts-expect-error jsr module — resolved by Deno runtime
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

// ==================== i18n（msg 双语，同 skills fn） ====================

const t: Record<string, Record<string, string>> = {
  'zh-CN': {
    ok: 'ok',
    invalidBody: '请求格式错误',
    fileRequired: '缺少上传文件（字段名 file）',
    typeNotAllowed: '不支持的文件类型',
    tooLarge: '文件超过 50MB 上限',
    internalError: '服务器内部错误',
    unauthorized: '请先登录',
    forbidden: '没有执行此操作的权限',
  },
  'en-US': {
    ok: 'ok',
    invalidBody: 'Invalid request body',
    fileRequired: 'Missing file field (name: file)',
    typeNotAllowed: 'File type not allowed',
    tooLarge: 'File exceeds the 50MB limit',
    internalError: 'Internal server error',
    unauthorized: 'Please sign in first',
    forbidden: 'You do not have permission to perform this action',
  },
};

function msg(lang: string, key: string): string {
  return t[lang]?.[key] ?? t['zh-CN'][key] ?? key;
}

/** 语言识别（skills fn detectLang 同实现）。 */
function detectLang(req: Request): string {
  const clientInfo = req.headers.get('x-client-info') ?? '';
  const langPair = clientInfo
    .split(',')
    .map((kv) => kv.trim())
    .find((kv) => kv.startsWith('lang='));
  if (langPair) return /zh/i.test(langPair) ? 'zh-CN' : 'en-US';
  const h = req.headers.get('accept-language') ?? '';
  return /zh/i.test(h) ? 'zh-CN' : 'en-US';
}

// ==================== 响应工具（同 skills fn） ====================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  // x-client-info 在白名单内——语言头靠它传（11-29 起前端必发；平台网关会
  // 覆盖这组头，但本地 `supabase functions serve` 用的是 fn 自设的这组，
  // 漏了它本地跨域预检会失败）。
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info, accept-language',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, PATCH, DELETE, OPTIONS',
};

function json<T>(
  lang: string,
  data: T,
  key = 'ok',
  code = 0,
  status = 200,
): Response {
  return new Response(JSON.stringify({ code, data, msg: msg(lang, key) }), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}

function error(
  lang: string,
  code: number,
  msgKey: string,
  status = 400,
): Response {
  return new Response(
    JSON.stringify({ code, data: null, msg: msg(lang, msgKey) }),
    { status, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  );
}

// ==================== 鉴权（skills fn resolveUser / userPermissions 同实现） ====================

async function resolveUser(
  ctx: { supabase: SupabaseClient },
  authHeader: string | null,
): Promise<{ id: string } | null> {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const { data, error } = await ctx.supabase.auth.getUser(token);
  return error || !data?.user ? null : { id: data.user.id };
}

async function userPermissions(
  ctx: { supabaseAdmin: SupabaseClient },
  userId: string,
): Promise<string[]> {
  const { data: roleRows, error: roleErr } = await ctx.supabaseAdmin
    .from('user_roles')
    .select('role_id')
    .eq('user_id', userId);
  if (roleErr || !roleRows?.length) return [];

  const roleIds = roleRows.map((r: { role_id: number }) => r.role_id);
  const { data: permRows, error: permErr } = await ctx.supabaseAdmin
    .from('role_permissions')
    .select('permission')
    .in('role_id', roleIds);
  if (permErr) return [];

  return (permRows ?? []).map((p: { permission: string }) => p.permission);
}

/** 上传权限：create 或 update 任一持有即可（新建技能前无 update 场景）。 */
async function requireUploadPermission(
  ctx: { supabase: SupabaseClient; supabaseAdmin: SupabaseClient },
  req: Request,
  lang: string,
): Promise<{ id: string } | Response> {
  const user = await resolveUser(ctx, req.headers.get('authorization'));
  if (!user) return error(lang, 1010, 'unauthorized', 401);
  const perms = await userPermissions(ctx, user.id);
  if (perms.includes('*')) return user;
  if (
    !perms.includes('skills:skill:create') &&
    !perms.includes('skills:skill:update')
  ) {
    return error(lang, 1011, 'forbidden', 403);
  }
  return user;
}

// ==================== 校验 ====================

const BUCKET = 'skill-assets';
/**
 * 大小上限（11-30：100KB → 50MB）。
 *
 * **为什么是 50MB**：Supabase **Storage 单文件硬上限**就是 50MB —— 取该上限，
 * 不再人为收紧。
 *
 * **更正 11-29 的错误结论**：11-29 记录「网关对 >150KB 请求体挂起」，据此把
 * 上限压到 100KB。复测（2026-11-30）证明该判断不成立——当时的 curl 超时
 * （40s/60s）不足以区分「服务端拒绝」与「本机上行慢」。真实根因是 **fn 的
 * 请求体传输通道**在大 body 时吞吐塌陷（256KB 正常 2.4s 抵达；1MB 起 body
 * 传完却零响应，speed 从 111KB/s 掉到 8.6KB/s），而同样大小的文件走 Storage
 * 直传通道（5MB/20MB/25MB）均正常抵达。**瓶颈在 fn 通道，不在网关整体，
 * 也不是文件大小限制。**
 *
 * 因此真正的修法是「/sign 签发 + 前端直传 Storage」（见文件头注释），
 * 而非缩小上限。旧 multipart 端点受 fn 通道限制，大文件仍会失败——它是
 * 过渡期回退路径，仅对小文件有意义。
 *
 * 与前端同源：apps/skills-web/src/pages/marketplace/modal/upload-limits.ts
 * 的 UPLOAD_MAX_BYTES（前端预检的真正生效点）。两处改一侧必须同步另一侧。
 */
const MAX_SIZE = 50 * 1024 * 1024; // 50MB = Supabase Storage 单文件硬上限

/** 扩展名 → 允许的 mime 前缀（扩展名 + mime 双校验）。 */
const ALLOWED: Record<string, string[]> = {
  zip: [
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream',
  ],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  mp4: ['video/mp4'],
  webm: ['video/webm'],
};

/**
 * 类型 + 大小校验（**基于元数据**，不依赖文件本体）。
 *
 * 抽成本函数的原因：multipart 端点拿到的是 File 对象，/sign 端点只有
 * name/size/type 三元组——两者共用同一套判定规则，避免两处漂移。
 */
function validateMeta(meta: {
  name: string;
  size: number;
  type: string;
}): string | null {
  const ext = meta.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(ext in ALLOWED)) return 'typeNotAllowed';
  if (!ALLOWED[ext].includes(meta.type) && meta.type !== '') {
    return 'typeNotAllowed';
  }
  if (meta.size > MAX_SIZE) return 'tooLarge';
  return null;
}

/** multipart 端点的文件校验（转调元数据校验）。 */
function validateFile(file: File): string | null {
  return validateMeta({
    name: file.name,
    size: file.size,
    type: file.type,
  });
}

/** Storage 对象路径：<yyyyMMdd>/<random>-<filename>（日期分桶便于清理）。 */
function objectPath(filename: string): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomUUID().slice(0, 8);
  const safe = filename.replace(/[^\w.\-]+/g, '_');
  return `${day}/${rand}-${safe}`;
}

/**
 * Supabase 项目基址（如 https://<ref>.supabase.co）。
 *
 * Edge Function 运行时由平台注入该环境变量（Supabase 默认 secrets 列表含
 * SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY 等；本项目
 * iam fn 亦用同款 `Deno.env.get('SUPABASE_URL')`）。
 *
 * **为什么 fn 需要它**：/sign 要返回**完整的绝对直传 URL**——前端只知道同源
 * 相对路径（/functions/v1/...，dev 靠 vite proxy、生产靠部署侧同源转发），
 * 并不知道 Supabase 项目 URL。若让前端自己拼，就得新增前端配置项 + dev
 * proxy 的 /storage/v1 规则 + 生产转发规则三处联动（且 vite.config.ts 按
 * 项目约定是用户本地文件，无法单方面改）。让 fn 返回完整 URL 可完全绕开。
 */
function projectUrl(): string | null {
  const url = Deno.env.get('SUPABASE_URL');
  return url ? url.replace(/\/$/, '') : null;
}

/**
 * /sign 端点：校验元数据 + 签发 Storage upload token（**不接收文件 body**）。
 *
 * 返回 { path, token, signedUrl, url }：
 * - path：对象路径（fn 生成，不可预测）
 * - token / signedUrl：Storage 上传凭证（前端 PUT 到 signedUrl 即可直传）
 * - url：公开访问 URL（前端回填表单用）
 */
async function signUpload(
  ctx: { supabaseAdmin: SupabaseClient },
  lang: string,
  meta: { name: string; size: number; type: string },
): Promise<Response> {
  const invalid = validateMeta(meta);
  if (invalid) return error(lang, 1014, invalid);

  const base = projectUrl();
  if (!base) {
    // 缺 SUPABASE_URL → 无法构造直传 URL。明确报错，不静默降级成相对 URL
    // （前端无法据此拼出 Storage 端点）。
    console.error('[skills-upload] SUPABASE_URL env missing');
    return error(lang, 500, 'internalError');
  }

  const path = objectPath(meta.name);
  const { data, error: signErr } = await ctx.supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUploadUrl(path);
  if (signErr || !data?.token) {
    console.error('[skills-upload] sign failed:', signErr?.message);
    return error(lang, 500, 'internalError');
  }

  return json(lang, {
    path,
    token: data.token,
    signedUrl: data.signedUrl,
    url: `${base}/storage/v1/object/${BUCKET}/${path}`,
  });
}

/** 解析 /sign 的 JSON 请求体（体积极小——这正是该端点存在的意义）。 */
async function readSignBody(req: Request): Promise<{
  name: string;
  size: number;
  type: string;
} | null> {
  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name : '';
    const size = typeof body?.size === 'number' ? body.size : -1;
    const type = typeof body?.type === 'string' ? body.type : '';
    if (!name || size < 0) return null;
    return { name, size, type };
  } catch {
    return null;
  }
}

export default {
  fetch: withSupabase(
    { auth: ['publishable', 'secret'] },
    async (
      req: Request,
      ctx: { supabase: SupabaseClient; supabaseAdmin: SupabaseClient },
    ) => {
      if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
      }

      const lang = detectLang(req);
      const isSign = new URL(req.url).pathname.endsWith('/sign');

      try {
        if (req.method !== 'POST') return error(lang, 404, 'invalidBody', 404);

        const auth = await requireUploadPermission(ctx, req, lang);
        if (auth instanceof Response) return auth;

        // /sign：只收元数据（体积极小，绕开 fn 大 body 通道的瓶颈）
        if (isSign) {
          const meta = await readSignBody(req);
          if (!meta) return error(lang, 1001, 'invalidBody');
          return await signUpload(ctx, lang, meta);
        }

        let form: FormData;
        try {
          form = await req.formData();
        } catch {
          return error(lang, 1001, 'invalidBody');
        }
        const file = form.get('file');
        if (!(file instanceof File)) return error(lang, 1014, 'fileRequired');

        const invalid = validateFile(file);
        if (invalid) return error(lang, 1014, invalid);

        const path = objectPath(file.name);
        const { error: upErr } = await ctx.supabaseAdmin.storage
          .from(BUCKET)
          .upload(path, file, {
            contentType: file.type || 'application/octet-stream',
            upsert: false,
          });
        if (upErr) {
          console.error('[skills-upload] storage failed:', upErr.message);
          return error(lang, 500, 'internalError');
        }

        const { data: pub } = ctx.supabaseAdmin.storage
          .from(BUCKET)
          .getPublicUrl(path);
        return json(lang, {
          url: pub.publicUrl,
          name: file.name,
          size: file.size,
        });
      } catch (e) {
        console.error('[skills-upload] unhandled:', e);
        return error(lang, 500, 'internalError');
      }
    },
  ),
};
