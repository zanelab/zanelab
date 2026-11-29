import { Link } from 'react-router-dom';
import { useState } from 'react';
import { AppIcon } from '@zanelab/ui';
import { notify } from '@zanelab/utils';
import { useTranslation } from 'react-i18next';
import i18n from '../../locales/i18n';
import type { SkillRecord } from '../../api/skills';
import { AGENT_LABEL } from '../marketplace/data';
import { ROLE_ICON_FILE } from '../marketplace/footer/browse-section';

/**
 * 采集卡（详情页 hero 右栏，参考站 skill-acquisition-card）。
 *
 * 内容序（实测）：推荐徽章 → 标题+版本号 → 一句话用途 → 热门徽章 → 四统计 →
 * 特性图标 → 价格三态 → 订阅横幅 → 安装/下载 → 描述 → 职业胶囊 → 更新日期。
 *
 * 本站差异（均为 Out of Scope 的显式取舍）：
 * - **无订阅横幅**：本站没有订阅体系，不做假入口。
 * - **购买/安装按钮点击 → toast「未接入」**：没有后端时不做假跳转。
 * - 统计用四个（评分/下载/喜欢/收藏），参考站三个（多一个用户均分）。
 *
 * 缺省即省略：版本号、热门徽章、描述、职业胶囊都按「有值才渲染」处理，
 * 不渲染空壳（PRD R2.2）。
 */

/** 金额格式化（美元固定小数位；非美元场景后续再扩）。 */
function formatPrice(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/** ISO 日期 → 站点语言的长日期（「2026年11月28日」/ "November 28, 2026"）。
 *  **必须传当前 i18n 语言**：不传则 toLocaleDateString 用浏览器 locale——独立
 *  态浏览器是中文时，en-US 界面会混进「2026年11月28日」（集成态宿主与浏览器
 *  语言可能不同，同样会错）。 */
export function formatUpdatedDate(iso: string, locale: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function AcquisitionCard({ skill }: { skill: SkillRecord }) {
  const { t } = useTranslation();
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  const score = skill.score ?? null;
  const roles = (skill.roles ?? []).slice(0, 3);
  const description = skill.description || skill.summary || '';
  const requiresKey =
    skill.priceKind === 'requires_key'
      ? skill.priceNote || skill.requiresApiKey?.join(' / ') || ''
      : '';

  return (
    <section className="border-base-content/10 bg-base-100 min-w-0 rounded-[20px] border p-6 shadow-sm lg:sticky lg:top-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-base-content text-[28px] leading-[1.1] font-semibold tracking-[-0.04em] text-pretty sm:text-[34px]">
            {skill.title}
            {skill.version ? (
              <span className="text-base-content/45 ms-2 inline-block align-middle text-[13px] font-medium tracking-normal">
                v{skill.version}
              </span>
            ) : null}
          </h1>
          {skill.taskExpression ? (
            <p className="text-base-content/70 mt-2 max-w-[46ch] text-[15px] leading-6">
              {skill.taskExpression}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {/* 喜欢/收藏：与市场页卡片同款——无后端，本地状态（aria-pressed 如实
              反映，不当已持久化）。 */}
          <button
            type="button"
            aria-label={t('skills.detail.like', { title: skill.title })}
            aria-pressed={liked}
            onClick={() => setLiked((v) => !v)}
            className={`btn btn-circle btn-sm btn-ghost ${
              liked ? 'text-base-content' : 'text-base-content/55'
            }`}
          >
            <AppIcon name="heart" className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t('skills.detail.bookmark', { title: skill.title })}
            aria-pressed={bookmarked}
            onClick={() => setBookmarked((v) => !v)}
            className={`btn btn-circle btn-sm btn-ghost ${
              bookmarked ? 'text-base-content' : 'text-base-content/55'
            }`}
          >
            <AppIcon name="bookmark" className="size-4" />
          </button>
        </div>
      </header>

      {skill.featured ? (
        <span className="badge badge-primary badge-sm mt-3 font-semibold">
          {t('skills.detail.pickBadge')}
        </span>
      ) : null}

      {/* 四统计（评分/下载/喜欢/收藏）——数字为 aria-hidden，语义走 sr-only 文案 */}
      <div className="text-base-content/60 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        {score !== null ? (
          <span className="inline-flex items-center gap-1.5">
            <AppIcon name="star-filled" className="text-warning size-4" />
            <span className="text-base-content font-semibold tabular-nums">
              {score.toFixed(1)}
            </span>
            <span className="sr-only">
              {t('skills.detail.stats.ratingCount', {
                count: skill.reviewsCount ?? 0,
              })}
            </span>
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
          <AppIcon name="download" className="size-4" />
          <span aria-hidden>{skill.downloads}</span>
          <span className="sr-only">
            {t('skills.detail.stats.downloads', { count: skill.downloads })}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
          <AppIcon name="heart" className="size-4" />
          <span aria-hidden>{skill.likes ?? 0}</span>
          <span className="sr-only">
            {t('skills.detail.stats.likes', { count: skill.likes ?? 0 })}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
          <AppIcon name="bookmark" className="size-4" />
          <span aria-hidden>{skill.bookmarks}</span>
          <span className="sr-only">
            {t('skills.detail.stats.bookmarks', { count: skill.bookmarks })}
          </span>
        </span>
      </div>

      {/* 价格三态 */}
      <div className="mt-6" data-testid="skill-detail-price">
        {skill.priceKind === 'paid' && skill.priceAmount ? (
          <>
            <p className="text-base-content text-4xl leading-none font-bold tracking-[-0.035em]">
              {formatPrice(skill.priceAmount)}
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block mt-3"
              onClick={() =>
                notify.info(t('skills.detail.price.buyNotAvailable'))
              }
            >
              {t('skills.detail.price.buy')}
            </button>
          </>
        ) : skill.priceKind === 'requires_key' ? (
          <>
            <span className="badge badge-warning badge-sm font-semibold">
              {requiresKey || t('skills.detail.price.requiresKey')}
            </span>
            <button
              type="button"
              className="btn btn-block mt-3"
              onClick={() =>
                notify.info(t('skills.detail.installNotAvailable'))
              }
            >
              {t('skills.detail.install')}
            </button>
          </>
        ) : (
          <>
            <p className="text-base-content text-4xl leading-none font-bold tracking-[-0.035em]">
              {t('skills.detail.price.free')}
            </p>
            <button
              type="button"
              className="btn btn-block mt-3"
              onClick={() =>
                notify.info(t('skills.detail.installNotAvailable'))
              }
            >
              {t('skills.detail.install')}
            </button>
          </>
        )}
      </div>

      {/* 下载 ZIP：packageUrl 有值才可点 */}
      {skill.packageUrl ? (
        <a
          href={skill.packageUrl}
          download
          className="btn btn-block mt-2.5"
          aria-label={t('skills.detail.downloadZip')}
        >
          <AppIcon name="download" className="size-4" />
          {t('skills.detail.downloadZip')}
        </a>
      ) : (
        <span
          className="btn btn-block mt-2.5"
          aria-disabled="true"
          title={t('skills.detail.zipUnavailable')}
        >
          <AppIcon name="download" className="size-4" />
          {t('skills.detail.downloadZip')}
        </span>
      )}

      {/* 描述段 */}
      {description ? (
        <p className="text-base-content/70 mt-5 text-sm leading-6 text-pretty">
          {description}
        </p>
      ) : null}

      {/* 最常被这些职业选择 */}
      {roles.length > 0 ? (
        <div className="border-base-content/10 mt-5 border-t pt-4">
          <p className="text-base-content/50 text-xs">
            {t('skills.detail.pickedByRoles')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.map((role) => {
              const meta = ROLE_ICON_FILE[role];
              // 角色是**中文数据键**（'创始人'），文案走 i18n 的
              // skills.option.role.* —— en-US 下显示 Founder，不显示中文原值
              const label = t(`skills.option.role.${role}`);
              const chip = (
                <span className="border-base-content/10 bg-base-200 rounded-full border px-3 py-1 text-xs font-medium">
                  {label}
                </span>
              );
              return meta ? (
                <Link
                  key={role}
                  to={`/role/${meta.slug}`}
                  className="border-base-content/10 bg-base-200 hover:bg-base-300 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                >
                  {label}
                </Link>
              ) : (
                <span key={role}>{chip}</span>
              );
            })}
          </div>
        </div>
      ) : null}

      {skill.updatedAt ? (
        <p className="text-base-content/45 mt-5 text-xs">
          {t('skills.detail.updated', {
            date: formatUpdatedDate(skill.updatedAt, i18n.language),
          })}
        </p>
      ) : null}
    </section>
  );
}

/** 兼容 Agent 全称（详情页「运行于」行的 sr-only 提示）。 */
export function agentFullName(code: string): string {
  return AGENT_LABEL[code] ?? code;
}
