import { useState } from 'react';
import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import type { SkillRecord, SkillRequirements } from '../../api/skills';

/**
 * 「关于此 Skill」区块（参考站 skill-detail-guide）。
 *
 * 两部分：
 * 1. **你说** 气泡：demoExamples[0].prompt 作为用户话术，配成品图（参考站
 *    「YOU SAY」气泡 + 下方成品图同款）。
 * 2. **开始前需要准备什么**：requirements 四段 dt/dd（你需要提供 / 依赖项 /
 *    外部成本 / 最近实测），默认折叠 + 「展开全文」按钮。
 *
 * 两部分皆空 → 整节省略（PRD R2.7：不做空壳）。
 *
 * requirements 的四段值是数组（bring/dependencies/outsideCosts）或字符串
 * （lastTested）；接口的 SkillRequirements 契约如此，这里按「数组 → 列表、
 * 字符串 → 段落」渲染。
 */
export function GuideSection({ skill }: { skill: SkillRecord }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const demo = skill.demoExamples?.[0];
  const req: SkillRequirements = skill.requirements ?? {};
  const bring = req.bring ?? [];
  const dependencies = req.dependencies ?? [];
  const outsideCosts = req.outsideCosts ?? [];
  const lastTested = req.lastTested ?? '';

  const hasRequirements =
    bring.length > 0 ||
    dependencies.length > 0 ||
    outsideCosts.length > 0 ||
    Boolean(lastTested);

  if (!demo && !hasRequirements) return null;

  const row = (label: string, content: React.ReactNode) => (
    <div className="border-base-content/10 grid gap-1 border-t py-3.5 first:border-t-0 sm:grid-cols-[150px_1fr] sm:gap-5">
      <dt className="text-base-content/50 text-xs font-semibold">{label}</dt>
      <dd className="text-base-content/75 text-sm leading-6">{content}</dd>
    </div>
  );

  const list = (items: string[]) => (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item}>· {item}</li>
      ))}
    </ul>
  );

  return (
    <section
      id="about"
      className="border-base-content/10 bg-base-100 rounded-[22px] border p-6 sm:p-8"
    >
      <h2 className="text-base-content/50 text-xs font-semibold tracking-[0.14em] uppercase">
        {t('skills.detail.sectionAbout')}
      </h2>

      {demo ? (
        <figure className="mt-6">
          <div className="flex justify-start">
            <figcaption className="bg-base-200 border-base-content/10 max-w-[85%] rounded-2xl rounded-bl-md border px-4 py-3 text-sm leading-6 sm:max-w-[70%]">
              <span className="text-base-content/45 mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase">
                {t('skills.detail.youSay')}
              </span>
              {demo.prompt}
            </figcaption>
          </div>
          {demo.mediaUrl ? (
            <img
              src={demo.mediaUrl}
              alt={demo.caption ?? ''}
              loading="lazy"
              className="border-base-content/10 mt-4 w-full rounded-2xl border"
            />
          ) : null}
        </figure>
      ) : null}

      {hasRequirements ? (
        <div className="border-base-content/10 mt-8 border-t pt-7">
          <h3 className="text-base-content/50 text-xs font-semibold tracking-[0.14em] uppercase">
            {t('skills.detail.prepare')}
          </h3>
          <dl className="mt-3">
            {bring.length > 0
              ? row(t('skills.detail.requirements.bring'), list(bring))
              : null}
            {dependencies.length > 0
              ? row(
                  t('skills.detail.requirements.dependencies'),
                  list(dependencies),
                )
              : null}
            {outsideCosts.length > 0
              ? row(
                  t('skills.detail.requirements.outsideCosts'),
                  list(outsideCosts),
                )
              : null}
            {lastTested
              ? row(t('skills.detail.requirements.lastTested'), lastTested)
              : null}
          </dl>
        </div>
      ) : null}

      {hasRequirements ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="border-base-content/15 bg-base-100 hover:bg-base-200 mt-5 inline-flex h-9 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors"
        >
          <AppIcon
            name="chevron-down"
            className={`size-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
          />
          {expanded ? t('skills.detail.collapse') : t('skills.detail.expand')}
        </button>
      ) : null}
    </section>
  );
}
