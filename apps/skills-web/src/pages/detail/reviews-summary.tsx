import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import type { SkillRecord } from '../../api/skills';

/**
 * 用户评价汇总（参考站 skill-reviews-section 的汇总列）。
 *
 * 本站无评论列表字段（PRD D3）——只渲染均分 + 星条 + 「暂无评价」；
 * score 为 null（无评分）→ 整节省略。
 */
export function ReviewsSummary({ skill }: { skill: SkillRecord }) {
  const { t } = useTranslation();
  const score = skill.score;

  if (score === null || score === undefined) return null;

  return (
    <section className="border-base-content/10 bg-base-100 rounded-[22px] border p-6 sm:p-8">
      <h2 className="text-base-content/50 text-xs font-semibold tracking-[0.14em] uppercase">
        {t('skills.detail.sectionReviews')}
      </h2>
      <div className="mt-5 grid gap-6 min-[900px]:grid-cols-[minmax(0,236px)_minmax(0,1fr)] min-[900px]:gap-10">
        <aside>
          <div className="flex items-end gap-3">
            <span className="text-base-content text-[40px] leading-[0.85] font-semibold tracking-[-0.04em]">
              {score.toFixed(1)}
            </span>
            <span
              role="img"
              aria-label={`${score} / 5`}
              className="text-warning inline-flex items-center gap-0.5 pb-1"
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <AppIcon
                  key={star}
                  name={star <= Math.round(score) ? 'star-filled' : 'star'}
                  className={`size-[18px] ${
                    star <= Math.round(score)
                      ? 'text-warning'
                      : 'text-base-content/25'
                  }`}
                />
              ))}
            </span>
          </div>
          <p className="text-base-content/50 mt-2 text-xs">
            {t('skills.detail.stats.ratingCount', {
              count: skill.reviewsCount ?? 0,
            })}
          </p>
        </aside>
        <div className="text-base-content/55 flex flex-col justify-center gap-1 text-sm">
          <p>{t('skills.detail.reviewsNone')}</p>
          <p>{t('skills.detail.reviewsInvite')}</p>
        </div>
      </div>
    </section>
  );
}
