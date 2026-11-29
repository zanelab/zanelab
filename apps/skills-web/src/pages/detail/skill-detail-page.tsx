import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import { skillsApi, type SkillRecord } from '../../api/skills';
import { toSkillItem } from '../marketplace/record';
import type { SkillItem } from '../marketplace/data';
import { ENTRY_ICON_FILE } from '../marketplace/footer/browse-section';
import { AcquisitionCard } from './acquisition-card';
import { MediaGallery } from './media-gallery';
import { WorksWith } from './works-with';
import { OfferGrid } from './offer-grid';
import { GuideSection } from './guide-section';
import { ReviewsSummary } from './reviews-summary';
import { pickSimilar, SimilarRail } from './similar-rail';

/**
 * 技能详情页（参考站 /zh/skills/<slug> 的信息架构）。
 *
 * 结构（实测顺序）：面包屑 → 双栏 hero（画廊 | 采集卡）→ 适配卡 → 相似横滑
 * → 交付/适用性 + 标签云 → 关于此 Skill → 用户评价。
 *
 * 数据：skillsApi.get(id, locale)——详情接口按 locale 取译文，命中覆盖、
 * 缺失回落基线（11-24 契约）。相似 Skill 再拉一次 list（本站无查询缓存库，
 * list 轻量——见 design §8 权衡）。
 *
 * 路由用数字 id（skills 表无 slug 列，见任务 prd D1）；非法 id / 404 → 「不
 * 存在」态 + 返回市场页链接。
 */
export function SkillDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const numericId = Number(id);

  const [skill, setSkill] = useState<SkillRecord | null>(null);
  const [all, setAll] = useState<SkillItem[]>([]);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setNotFound(true);
      setSkill(null);
      return;
    }
    let alive = true;
    setSkill(null);
    setError('');
    setNotFound(false);
    skillsApi
      .get(numericId, skillsApi.currentLocale())
      .then((row) => {
        if (alive) setSkill(row);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        const message = (e as Error).message || '';
        // mock 的「技能不存在」用 404 + msg「技能不存在」；独立判 404 状态码
        if (message.includes('不存在')) setNotFound(true);
        else setError(message || t('skills.detail.loadError'));
      });
    return () => {
      alive = false;
    };
  }, [numericId, reloadKey, t]);

  // 相似 Skill 的候选池（列表）
  useEffect(() => {
    let alive = true;
    skillsApi
      .list()
      .then((rows) => {
        if (alive) setAll(rows.map(toSkillItem));
      })
      .catch(() => {
        // 候选池拉不到不影响详情页本身（相似区静默为空）
        if (alive) setAll([]);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  if (notFound) {
    return (
      <main className="bg-base-200 flex min-h-dvh flex-col items-center justify-center px-4 py-16 text-center">
        <div className="flex max-w-[720px] flex-col items-center gap-4">
          <h1 className="text-base-content text-[28px] leading-[36px] font-semibold tracking-[-0.035em] sm:text-[36px] sm:leading-[44px]">
            {t('skills.detail.notFound.title')}
          </h1>
          <Link
            to="/"
            className="border-base-content/10 bg-base-100 text-base-content hover:bg-base-100/70 inline-flex h-11 w-fit items-center gap-2 rounded-full border px-5 text-[14px] font-semibold transition-colors"
          >
            <AppIcon name="arrow-up-right" className="size-4 shrink-0" />
            {t('skills.detail.notFound.back')}
          </Link>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="bg-base-200 flex min-h-dvh flex-col items-center justify-center px-4 py-16 text-center">
        <div role="alert" className="flex flex-col items-center gap-3 text-sm">
          <span className="text-error">{error}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            {t('skills.detail.retry')}
          </button>
        </div>
      </main>
    );
  }

  if (!skill) {
    return (
      <main
        role="status"
        className="text-base-content/50 flex min-h-dvh items-center justify-center gap-2 text-sm"
      >
        <span className="loading loading-spinner loading-sm" />
        {t('skills.detail.loading')}
      </main>
    );
  }

  const outputType = skill.outputTypes?.[0] ?? '';
  const outputSlug = outputType ? ENTRY_ICON_FILE[outputType]?.slug : undefined;
  const item = toSkillItem(skill);
  const similar = pickSimilar(item, all);

  return (
    <main className="bg-base-200 min-h-dvh">
      <div className="mx-auto max-w-[1450px] px-4 pt-5 pb-12 sm:px-6 lg:px-8">
        {/* 面包屑：Skills / 输出类型 / 名称 */}
        <nav
          aria-label={t('skills.detail.sectionPreview')}
          className="text-base-content/45 mb-5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs"
        >
          <Link to="/" className="hover:text-base-content transition-colors">
            {t('skills.detail.breadcrumbHome')}
          </Link>
          <span aria-hidden className="text-base-content/25">
            /
          </span>
          {outputSlug ? (
            <Link
              to={`/output/${outputSlug}`}
              className="hover:text-base-content transition-colors"
            >
              {t(`skills.outputType.${outputType}`)}
            </Link>
          ) : (
            <span>
              {outputType ? t(`skills.outputType.${outputType}`) : ''}
            </span>
          )}
          <span aria-hidden className="text-base-content/25">
            /
          </span>
          <span className="text-base-content/75 min-w-0 truncate">
            {skill.title}
          </span>
        </nav>

        {/* hero：左画廊 / 右采集卡 */}
        <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
          <div className="flex min-w-0 flex-col gap-6">
            <MediaGallery
              media={skill.media ?? []}
              tone={item.tone}
              title={skill.title}
            />
            <WorksWith skill={skill} />
          </div>
          <AcquisitionCard skill={skill} />
        </div>

        <SimilarRail similar={similar} />

        <div className="mt-12 flex flex-col gap-6">
          <OfferGrid skill={skill} />
          <GuideSection skill={skill} />
          <ReviewsSummary skill={skill} />
        </div>
      </div>
    </main>
  );
}
