import { useNavigate } from 'react-router-dom';
import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import { AGENT_LABEL } from './data';
import type { ActiveFilters } from './filters';

/**
 * 分类视图说明条（output/:slug、role/:slug、agent/:slug 预置筛选时显示）。
 *
 * 分类视图 = 市场页整页 + 预置筛选（11-28 D6），因此标题区下方补一条
 * 「当前分类 + 清除筛选」的说明条，让用户知道结果为何被收窄、以及怎么回到
 * 全量。参考站的分类页有独立的 SEO 标题区，本站不做独立版式（Out of Scope），
 * 只用这一条把语义说清楚。
 *
 * 标签取自既有 i18n 键（输出类型 → skills.outputType.*、角色 →
 * skills.option.role.*、agent → AGENT_LABEL 全称），不新增第二份文案表。
 */

/** 预置筛选 → 展示标签（数据键 → 文案）。仅本条横幅消费，不影响筛选值域。 */
export function presetLabel(
  active: ActiveFilters,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string | null {
  const output = active['output']?.[0];
  if (output) return t(`skills.outputType.${output}`);
  const role = active['role']?.[0];
  if (role) return t(`skills.option.role.${role}`);
  const agent = active['agent']?.[0];
  if (agent) return AGENT_LABEL[agent] ?? agent;
  return null;
}

export function PresetBanner({ active }: { active: ActiveFilters }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const label = presetLabel(active, t);
  if (!label) return null;

  return (
    <div
      data-testid="market-preset-banner"
      className="border-base-content/10 bg-base-100 mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-full border px-3.5 py-1.5 text-[13px]"
    >
      <AppIcon
        name="layout-sidebar-expand"
        className="text-base-content/45 size-3.5 shrink-0"
      />
      <span className="text-base-content/50">
        {t('skills.market.preset.label')}
      </span>
      <span
        data-testid="market-preset-value"
        className="text-base-content font-semibold"
      >
        {label}
      </span>
      {/* 清除 = 回市场页全量（分类路由只表达「有预置」，无「无预置」形态——
          留在 /output/slides 且不勾任何筛选会让 URL 与内容语义脱节） */}
      <button
        type="button"
        onClick={() => navigate('/')}
        className="text-base-content/55 hover:text-base-content ml-auto inline-flex items-center gap-1 font-medium transition-colors"
      >
        <AppIcon name="close" className="size-3" />
        {t('skills.market.preset.clear')}
      </button>
    </div>
  );
}
