import { useState } from 'react';
import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import type { SkillMedia } from '../../api/skills';
import { TONE_CLASS } from '../marketplace/skill-card';
import type { SkillItem } from '../marketplace/data';

/**
 * 详情页媒体画廊（参考站 skill-detail-gallery）：主媒体 + 缩略媒体卡。
 *
 * - 主媒体：视频走 <video controls>，图片走 <img>；无媒体时用 skill-card 的
 *   语义色渐变占位（同一套 tone 调色，不另建占位样式）。
 * - 缩略卡：网格 3 列（小屏）/ 5 列（sm+），选中项描边高亮；视频卡带播放角标。
 * - 媒体顺序按 `order` 升序（后端保证小的在前，视频可排首位）。
 *
 * 状态：activeIndex 本地持有（详情页内切换预览，不写回后端）。
 */

export function MediaGallery({
  media,
  tone,
  title,
}: {
  media: SkillMedia[];
  tone: SkillItem['tone'];
  title: string;
}) {
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const items = [...media].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const active = items[activeIndex];
  const kindLabel = (kind: SkillMedia['kind']) =>
    t(`skills.detail.media.${kind}`);

  return (
    <section aria-label={t('skills.detail.sectionPreview')} className="min-w-0">
      <h2 className="sr-only">{t('skills.detail.sectionPreview')}</h2>
      <div className="flex flex-col gap-4">
        <figure className="border-base-content/10 bg-base-100 relative aspect-video w-full overflow-hidden rounded-[20px] border">
          {active ? (
            active.kind === 'video' ? (
              <video
                key={active.url}
                src={active.url}
                poster={active.url}
                controls
                playsInline
                muted
                loop
                aria-label={active.alt || title}
                className="size-full object-cover"
              />
            ) : (
              <img
                key={active.url}
                src={active.url}
                alt={active.alt || title}
                loading="lazy"
                className="size-full object-cover"
              />
            )
          ) : (
            // 无媒体：语义色渐变占位（与列表卡片同一 tone 调色）
            <div
              aria-hidden
              className={`size-full bg-gradient-to-br ${TONE_CLASS[tone]}`}
            />
          )}
        </figure>

        {items.length > 1 ? (
          <fieldset className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            <legend className="sr-only">
              {t('skills.detail.sectionPreview')}
            </legend>
            {items.map((item, index) => (
              <button
                key={`${item.url}-${index}`}
                type="button"
                aria-pressed={index === activeIndex}
                aria-label={`${kindLabel(item.kind)} ${index + 1}`}
                onClick={() => setActiveIndex(index)}
                className={`group border-base-content/10 bg-base-100 group focus-visible:ring-primary overflow-hidden rounded-xl border text-start transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:outline-none ${
                  index === activeIndex
                    ? 'border-primary ring-primary/35 ring-2'
                    : ''
                }`}
              >
                <span className="bg-base-300/40 relative block aspect-video overflow-hidden">
                  <img
                    src={item.url}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                  {item.kind === 'video' ? (
                    <span className="bg-base-content/65 text-base-100 absolute bottom-1.5 left-1.5 grid size-5 place-items-center rounded-full">
                      <AppIcon name="arrow-up-right" className="size-2.5" />
                    </span>
                  ) : null}
                </span>
                <span className="text-base-content/75 block truncate px-2 py-1 text-[11px] font-medium">
                  {kindLabel(item.kind)} {index + 1}
                </span>
              </button>
            ))}
          </fieldset>
        ) : null}
      </div>
    </section>
  );
}
