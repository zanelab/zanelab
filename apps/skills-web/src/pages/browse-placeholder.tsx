import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@zanelab/ui';

/**
 * 浏览区块条目占位页（output/role/agent 三组路径路由的落点，任务
 * 11-27-skills-browse-section-align R5）。参考站同位置是筛选视图
 * （/zh/skills/output/slides 等），本站先建**占位空页**、筛选视图后续任务实现
 * （11-28 用户决定）。
 *
 * 版式沿用 agent 页页面语言（通栏 + 内容定宽居中，圆角随 --page-radius
 * 主题联动契约），从简：胶囊小标题 + 标题 + 描述 + 返回市场页链接。
 * slug 由路由参数透传（BrowseSection 的映射表保证只发英文 slug；未知 slug
 * 直接落同款占位页，不需要校验）。
 */
export function BrowsePlaceholderPage() {
  const { t } = useTranslation();

  return (
    <main className="bg-base-200 flex min-h-dvh flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex max-w-[720px] flex-col items-center gap-4">
        <span className="border-base-content/10 bg-base-100 text-base-content inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold">
          <AppIcon
            name="svg:M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0 -20|M12 8v4|M12 16v.01"
            className="size-3.5 shrink-0"
          />
          {t('skills.placeholder.badge')}
        </span>
        <h1 className="text-base-content text-[28px] leading-[36px] font-semibold tracking-[-0.035em] sm:text-[36px] sm:leading-[44px]">
          {t('skills.placeholder.title')}
        </h1>
        <p className="text-base-content/60 text-[15px] leading-[24px]">
          {t('skills.placeholder.description')}
        </p>
        <Link
          to="/"
          className="border-base-content/10 bg-base-100 text-base-content hover:bg-base-100/70 inline-flex h-11 w-fit items-center gap-2 rounded-full border px-5 text-[14px] font-semibold transition-colors dark:border-white/15 dark:bg-white/[0.04]"
        >
          <AppIcon
            name="svg:M20 12l-14 0|M11 18l-6 -6|M11 6l6 6"
            className="size-4 shrink-0"
          />
          {t('skills.placeholder.backToMarket')}
        </Link>
      </div>
    </main>
  );
}
