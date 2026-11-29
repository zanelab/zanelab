import type { SkillItem } from '../marketplace/data';
import { SkillCard } from '../marketplace/skill-card';

/**
 * 相似 Skill 横滑（参考站 skill-similar-rail）。
 *
 * 选取纯函数（pickSimilar，可单测）：outputTypes 交集非空的优先（downloads
 * 降序）→ 同任一输出类型的其它技能补齐 → 排除自身 → 取前 8（11-24 决策：
 * 客户端计算，不建列）。
 *
 * 卡片复用 SkillCard（不复制第二份卡片实现）；横滑容器沿用参考站的
 * snap-x + 隐藏滚动条形态，左右箭头省略（桌面可滚动、触屏可滑）。
 */

/** 相似技能数（参考站 8 张）。 */
const SIMILAR_LIMIT = 8;

export function pickSimilar(current: SkillItem, all: SkillItem[]): SkillItem[] {
  const others = all.filter((skill) => skill.id !== current.id);
  const scored = others.map((skill) => ({
    skill,
    overlap: skill.outputTypes.filter((type) =>
      current.outputTypes.includes(type),
    ).length,
  }));
  // 交集数降序 → 下载量降序；交集为 0 的排最后但仍可能进前 8（补齐语义）
  scored.sort(
    (a, b) => b.overlap - a.overlap || b.skill.downloads - a.skill.downloads,
  );
  return scored.slice(0, SIMILAR_LIMIT).map((entry) => entry.skill);
}

export function SimilarRail({
  similar,
}: {
  similar: Array<Parameters<typeof SkillCard>[0]['skill']>;
}) {
  if (similar.length === 0) return null;

  return (
    <section aria-label="Similar Skills" className="mt-14 min-w-0">
      <div className="relative">
        <div className="flex snap-x snap-proximity [scrollbar-width:none] gap-4 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden">
          {similar.map((skill) => (
            <div
              key={skill.id}
              className="min-w-0 [flex:0_0_82vw] snap-start sm:[flex-basis:calc((100%_-_1rem)/2)] lg:[flex-basis:calc((100%_-_3rem)/4)]"
            >
              <SkillCard skill={skill} href={`/skill/${skill.id}`} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
