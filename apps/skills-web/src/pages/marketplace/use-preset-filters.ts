import { useMemo } from 'react';
import { useMatch } from 'react-router-dom';
import {
  AGENT_CODE_BY_SLUG,
  OUTPUT_KEY_BY_SLUG,
  ROLE_KEY_BY_SLUG,
} from './footer/browse-section';
import type { ActiveFilters } from './filters';

/**
 * 分类路由 → 预置筛选（output/:slug、role/:slug、agent/:slug）。
 *
 * 分类视图 = 市场页整页 + 预置筛选（11-28 用户决策 D6）：路由命中时把对应
 * 筛选值作为市场页 `active` 的初始值，用户可继续增删筛选项。
 *
 * 反查走 browse-section.tsx 的派生反查表（单一事实源）：输出类型/角色反查
 * 出中文数据键，agent 反查出缩写码——三者都是 filters.ts 的筛选值域。
 *
 * **未知 slug 返回 null**（= 无预置，按普通市场页渲染）：本站没有 404 路由
 * 体系，静默回落比跳转到别处稳（参考站未知 slug 是服务端 404）。
 */

/** 反查纯函数（可单测；hook 只做 useParams 接线）。 */
export function presetFiltersFor(
  kind: string | undefined,
  slug: string | undefined,
): ActiveFilters | null {
  if (!kind || !slug) return null;
  if (kind === 'output') {
    const key = OUTPUT_KEY_BY_SLUG[slug];
    return key ? { output: [key] } : null;
  }
  if (kind === 'role') {
    const key = ROLE_KEY_BY_SLUG[slug];
    return key ? { role: [key] } : null;
  }
  if (kind === 'agent') {
    const code = AGENT_CODE_BY_SLUG[slug];
    return code ? { agent: [code] } : null;
  }
  return null;
}

/**
 * 读路由参数生成预置筛选。返回 null = 无分类预置。
 *
 * 用 `useMatch` 而非 `useParams`：市场页路由是 `output/:slug` 三条并列的
 * 独立路由，`useParams()` 会拿到**全部**匹配段的参数（slug 三条同名，后者
 * 覆盖前者）——必须按段名分别取。useMatch 按模式精确匹配某一条，不会串。
 *
 * **按 kind/slug 原始串 memo 化**：调用方要把 preset 同步进页面 state（见
 * marketplace.tsx 的分类清除逻辑），而三个路由的 element 都是同一个
 * `<MarketplacePage/>`——React Router 复用组件实例不重挂载，若每次渲染都发
 * 新对象，同步 effect 的依赖就永远不相等、无法区分「换了分类预置」与
 * 「同分类重渲染」，进而丢帧或反复覆盖用户改动。依赖收敛到 kind/slug 两个
 * 原始串后，仅当预置真的变化时才出新引用，页内增删筛选不会触发同步。
 */
export function usePresetFilters(): ActiveFilters | null {
  const output = useMatch('/output/:slug');
  const role = useMatch('/role/:slug');
  const agent = useMatch('/agent/:slug');

  // kind / slug 无条件求值后再进 useMemo：早期 return 会让 useMemo 变成
  // 条件调用（hooks 规则），且依赖是原始串、可直接比较。
  const match = output ?? role ?? agent;
  const kind = output ? 'output' : role ? 'role' : agent ? 'agent' : null;
  const slug = match ? match.params['slug'] : undefined;

  return useMemo(
    () => (kind && slug ? presetFiltersFor(kind, slug) : null),
    [kind, slug],
  );
}
