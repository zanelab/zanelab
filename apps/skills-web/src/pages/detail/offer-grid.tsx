import { Link } from 'react-router-dom';
import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import type { SkillRecord, SkillTags } from '../../api/skills';
import { FILTER_GROUPS } from '../marketplace/data';

/**
 * 交付/适用性网格 + 标签云（参考站 skill-offer-grid + skill-detail-tags）。
 *
 * - 三列：你将获得（deliverables）/ 适合（goodFit）/ 不适合（notFor）。
 *   空列整列省略；三列全空 → 整节省略（PRD R2.6）。
 * - 标签云四桶（11-24 i18n 契约）：
 *   - scenarios：值命中本站 scenes 值域才链到市场页，否则纯胶囊（降级路径，
 *     PRD R2.6）；scenes 值域从 FILTER_GROUPS scene 组取（单一事实源）。
 *   - tasks / highlights：纯展示胶囊。
 *   - styles：**保留原文不译**（11-24 决策）。
 *   - 标签值是 i18n key；t() 解析结果 === key 时说明语言包没这个键 → 跳过
 *     （不把裸 key 渲染给用户）。
 */

/** 本站 scenes 值域（FILTER_GROUPS scene 组，单一事实源）。 */
const SCENE_VALUES = new Set(
  (FILTER_GROUPS.find((group) => group.id === 'scene')?.options ?? []).map(
    (option) => option.value,
  ),
);

type Translate = (key: string, opts?: Record<string, unknown>) => string;

interface TagBucketProps {
  values: string[] | undefined;
  /** i18n key 前缀（skills.tag.task.* / skills.tag.highlight.* …） */
  keyPrefix?: string;
  /** 桶内值的备用 i18n 键前缀（数据值兜底，见 resolveTagLabel） */
  fallbackPrefix?: string;
  /** 场景桶：命中本站 scenes 值域才可链 */
  linkable?: boolean;
  t: Translate;
}

/**
 * 标签文案解析（三级兜底）：
 * 1. `${keyPrefix}.${value}` —— 11-24 契约：scenarios/tasks/highlights 存 i18n key
 * 2. `${fallbackPrefix}.${value}` —— **数据值兜底**：mock/旧数据的桶值可能是
 *    scenes/roles 的中文数据键（如 '客户汇报'），不是 i18n key。此时走既有的
 *    `skills.option.scene.*` / `skills.option.role.*` 文案（en-US 下同样有译文）
 * 3. 都没有 → 跳过该标签（不渲染裸 key）
 *
 * styles 桶不传 keyPrefix → 直接用原文（11-24 决策：风格标签不译）。
 */
function resolveTagLabel(
  value: string,
  keyPrefix: string | undefined,
  fallbackPrefix: string | undefined,
  t: Translate,
): string | null {
  if (!keyPrefix) return value;
  const primary = t(`${keyPrefix}.${value}`);
  if (primary !== `${keyPrefix}.${value}`) return primary;
  if (fallbackPrefix) {
    const fallback = t(`${fallbackPrefix}.${value}`);
    if (fallback !== `${fallbackPrefix}.${value}`) return fallback;
  }
  return null;
}

function TagBucket({
  values,
  keyPrefix,
  fallbackPrefix,
  linkable,
  t,
}: TagBucketProps) {
  if (!values || values.length === 0) return null;
  const items = values
    .map((value) => {
      const label = resolveTagLabel(value, keyPrefix, fallbackPrefix, t);
      return label === null ? null : { value, label };
    })
    .filter((item): item is { value: string; label: string } => item !== null);
  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => {
        // 场景桶：值命中本站 scenes 值域才链（降级：未命中 → 纯胶囊）
        const linkableScene = linkable && SCENE_VALUES.has(item.value);
        const cls =
          'border-base-content/10 bg-base-100 rounded-full border px-3 py-1 text-xs font-medium';
        return linkableScene ? (
          <Link key={item.value} to="/" className={cls}>
            {item.label}
          </Link>
        ) : (
          <span key={item.value} className={cls}>
            {item.label}
          </span>
        );
      })}
    </>
  );
}

export function OfferGrid({ skill }: { skill: SkillRecord }) {
  const { t } = useTranslation();

  const deliverables = skill.deliverables ?? [];
  const goodFit = skill.goodFit ?? [];
  const notFor = skill.notFor ?? [];
  const tags: SkillTags = skill.tags ?? {};

  const columns = [
    { title: t('skills.detail.sectionGet'), items: deliverables, tone: 'ok' },
    { title: t('skills.detail.sectionGoodFit'), items: goodFit, tone: 'ok' },
    { title: t('skills.detail.sectionNotFor'), items: notFor, tone: 'x' },
  ].filter((col) => col.items.length > 0);

  const hasTags =
    (tags.scenarios?.length ?? 0) +
      (tags.tasks?.length ?? 0) +
      (tags.highlights?.length ?? 0) +
      (tags.styles?.length ?? 0) >
    0;

  if (columns.length === 0 && !hasTags) return null;

  return (
    <section
      id="skill-what-you-get"
      className="border-base-content/10 bg-base-100 rounded-[22px] border px-6 py-7 sm:px-8"
    >
      {columns.length > 0 ? (
        <div className="grid gap-8 min-[900px]:grid-cols-3 min-[900px]:gap-10">
          {columns.map((col) => (
            <div key={col.title}>
              <h2 className="text-base-content/50 text-xs font-semibold tracking-[0.14em] uppercase">
                {col.title}
              </h2>
              <ul className="mt-4 space-y-3">
                {col.items.map((item) => (
                  <li
                    key={item}
                    className="text-base-content/75 flex items-start gap-2.5 text-sm leading-[22px]"
                  >
                    <AppIcon
                      name={col.tone === 'ok' ? 'circle-check-big' : 'circle-x'}
                      className={`mt-1 size-[15px] shrink-0 ${
                        col.tone === 'ok'
                          ? 'text-success'
                          : 'text-base-content/35'
                      }`}
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}

      {hasTags ? (
        <div className="border-base-content/10 mt-6 flex flex-wrap gap-2 border-t pt-5">
          <TagBucket
            values={tags.scenarios}
            keyPrefix="skills.tag.scenario"
            fallbackPrefix="skills.option.scene"
            linkable
            t={t}
          />
          <TagBucket
            values={tags.tasks}
            keyPrefix="skills.tag.task"
            fallbackPrefix="skills.option.role"
            t={t}
          />
          <TagBucket
            values={tags.highlights}
            keyPrefix="skills.tag.highlight"
            t={t}
          />
          {/* styles：原文不译（11-24 决策），不挂 i18n 前缀 */}
          <TagBucket values={tags.styles} t={t} />
        </div>
      ) : null}
    </section>
  );
}
