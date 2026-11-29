import { Link } from 'react-router-dom';
import { AppIcon } from '@zanelab/ui';
import { useTranslation } from 'react-i18next';
import { browseSection } from './content';
import { browseIconUrl } from './browse-icons';
import { AgentAvatarIcon } from '../../agent/agent-icon';
import { AGENT_CATALOG, AGENT_SLUG_BY_CODE } from '../../agent/data';

/**
 * 页脚第 2 段「浏览 Agent Skills 库」（11-27 对齐参考站重做）：
 * 居中段头 + 输出类型四宫格 + 两张大卡（按 Coding Agent / 按职业角色），
 * 版式 1:1 还原 skillry.dev/zh/skills 同区块（规格实测见任务 prd.md）：
 * - tile：52px 圆角图标 + 标题 15px/600 + 副题 12.5px + 右上 arrow-up-right
 *   （hover 右上位移）；tile 本体 hover -translate-y-0.5 + 描边加深 + shadow
 * - 大卡：22px 圆角 p-5，条目 2 列（sm）；agent 条目 30px 白底描边容器内 20px
 *   品牌图标（复用 src/assets/agents/，AgentAvatarIcon 机制）；role 条目 34px
 *   圆角真实图（hover scale-1.05）；agent 卡末位虚线汇总条目（terminal-2 图标）
 * - 色值用本站主题语义（base-content/base-100 透明度映射参考站的 black/white
 *   透明度），明暗两套跟随主题，不照抄参考站固定色（同 agent 页视觉任务先例）
 *
 * 链接语义（11-27 修订原 B3「纯展示无链接」契约）：本区块条目是导航入口——
 * 输出类型宫格 / agent 条目 / role 条目链到应用内筛选路径（<Link>，basename 由
 * BrowserRouter 处理，同 featured-skills.tsx 先例）；汇总条目与 agent 卡头
 * 「全部 N 个 agent」链到 agent 目录页。参考站条目也是 <a>。
 * 图标位：输出类型与角色用 src/assets/browse/ 采集图（browse-icons.ts），
 * 无外链 CDN 引用。
 */

/** 输出类型数据键 → 宫格图标 + 路由 slug（output/:slug，参考站
 *  /zh/skills/output/slides 同款英文路径；key 与 FILTER_GROUPS output 组 /
 *  OutputType 同值域）。导出供测试同源断言（防映射表与路由测试清单漂移）。 */
export const ENTRY_ICON_FILE: Record<string, { file: string; slug: string }> = {
  幻灯片: { file: 'slides.jpg', slug: 'slides' },
  网页: { file: 'web.jpg', slug: 'web' },
  视频: { file: 'video.jpg', slug: 'video' },
  图像: { file: 'image.jpg', slug: 'image' },
};

/** role 值（数据键）→ 角色图标 + 路由 slug（role/:slug，参考站
 *  /zh/skills/role/designer 同款英文路径）。**映射表即渲染白名单**：
 *  参考站 6 个职业有采集插画，本站扩展值（电商卖家/研究人员）无插画，
 *  11-28 用户决定从本区块删除——role 卡只渲染映射表命中的项。 */
export const ROLE_ICON_FILE: Record<string, { file: string; slug: string }> = {
  设计师: { file: 'role-designer.jpg', slug: 'designer' },
  营销人员: { file: 'role-marketer.jpg', slug: 'marketer' },
  创始人: { file: 'role-founder.jpg', slug: 'founder' },
  内容创作者: { file: 'role-content-creator.jpg', slug: 'content-creator' },
  顾问: { file: 'role-consultant.jpg', slug: 'consultant' },
  教师: { file: 'role-educator.jpg', slug: 'educator' },
};

/** agent 卡展示的缩写码 → 路由 slug（agent/:slug，参考站
 *  /zh/skills/agent/claude-code 同款；参考站固定 5 条顺序。缩写码是
 *  AGENT_LABEL 值域契约，全量目录在 agent 页）。
 *  **slug 派生自 AGENT_SLUG_BY_CODE**（agent/data.ts，派生自 AGENT_CATALOG 的
 *  名称 kebab-case）——本表只声明「哪 5 条、按什么顺序」，slug 值不再手写
 *  第二份（11-28 防漂移：agent 改名时两处不会各改各的）。 */
export const AGENT_ITEMS: Array<{ code: string; slug: string }> = [
  'CC',
  'CX',
  'CU',
  'OB',
  'AG',
].map((code) => ({ code, slug: AGENT_SLUG_BY_CODE[code] }));

/**
 * 路由 slug → 筛选数据键（反查表，派生自上方正向表——单一事实源）。
 *
 * 筛选视图（output/:slug、role/:slug、agent/:slug）要拿 slug 反查「本站
 * 筛选值域里的键」：输出类型/角色是中文键（'幻灯片'/'设计师'），agent 是
 * 缩写码（'CC'）。反向表一律由正向表 `Object.fromEntries` 派生——手写第二份
 * 反向清单会与正向表漂移（加一个输出类型忘了加反查 = 该分类页 404 式空白）。
 *
 * agent 反查走 AGENT_ITEMS（区块固定的 5 条）而非 AGENT_SLUG_BY_CODE 全量：
 * 筛选视图的 agent 入口只有这 5 个（浏览区块也只发这 5 个链接）。
 */
export const OUTPUT_KEY_BY_SLUG: Record<string, string> = Object.fromEntries(
  Object.entries(ENTRY_ICON_FILE).map(([key, meta]) => [meta.slug, key]),
);

export const ROLE_KEY_BY_SLUG: Record<string, string> = Object.fromEntries(
  Object.entries(ROLE_ICON_FILE).map(([key, meta]) => [meta.slug, key]),
);

export const AGENT_CODE_BY_SLUG: Record<string, string> = Object.fromEntries(
  AGENT_ITEMS.map((item) => [item.slug, item.code]),
);

/** 条目通用类（agent / role 两个大卡内共用，参考站同款） */ const CARD_ITEM_CLASS =
  'group border-base-content/8 bg-base-100/85 hover:border-base-content/15 hover:bg-base-100 dark:border-white/10 dark:bg-white/[0.05] dark:hover:bg-white/[0.09] flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all';

/** 条目右上箭头（参考站同款：hover 右上位移） */
function ItemArrow({ className = 'size-3.5' }: { className?: string }) {
  return (
    <AppIcon
      name="arrow-up-right"
      className={`text-base-content/35 group-hover:text-base-content/70 shrink-0 transition-colors transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-white/40 dark:group-hover:text-white ${className}`}
    />
  );
}

export function BrowseSection() {
  const { t } = useTranslation();
  const section = browseSection(t);

  // agent 条目：按参考站固定 5 条（AGENT_ITEMS）经 AGENT_CATALOG 取
  // name/icon——不硬编码第二份 name/icon 清单；key 与链接都用 slug（路由契约）
  const agentItems = AGENT_ITEMS.map(({ code, slug }) => ({
    slug,
    ...AGENT_CATALOG.find((a) => a.code === code)!,
  }));

  return (
    <div className="flex flex-col items-center gap-7">
      <div className="mx-auto flex max-w-[720px] flex-col items-center gap-2.5 text-center">
        <h2 className="text-base-content text-center text-[24px] leading-[32px] font-semibold tracking-[-0.035em] text-balance sm:text-[30px] sm:leading-[38px]">
          {section.title}
        </h2>
        <p className="text-base-content/60 text-[15px] leading-[24px] sm:text-[16px]">
          {section.description}
        </p>
      </div>

      {/* 输出类型四宫格（sm 2 列 / lg 4 列，参考站同款） */}
      <div className="grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {section.entries.map((entry) => {
          const meta = ENTRY_ICON_FILE[entry.outputValue];
          return (
            <Link
              key={meta?.slug ?? entry.outputValue}
              to={`/output/${meta?.slug ?? ''}`}
              className="group border-base-content/8 bg-base-100/75 hover:border-base-content/15 hover:bg-base-100 flex items-center gap-3.5 rounded-2xl border p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-sm dark:border-white/12 dark:bg-white/[0.05] dark:hover:bg-white/[0.08]"
            >
              <img
                src={browseIconUrl(meta?.file ?? '')}
                alt=""
                width={52}
                height={52}
                loading="lazy"
                decoding="async"
                className="ring-base-content/6 size-[52px] shrink-0 rounded-xl object-cover ring-1 transition-transform group-hover:scale-[1.05] dark:ring-white/10"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base-content truncate text-[15px] font-semibold">
                  {entry.title}
                </span>
                <span className="text-base-content/55 line-clamp-1 text-[12.5px]">
                  {entry.description}
                </span>
              </div>
              <ItemArrow className="size-4" />
            </Link>
          );
        })}
      </div>

      {/* 两张大卡（按 Coding Agent / 按职业角色） */}
      <div className="grid w-full gap-5 lg:grid-cols-2">
        {/* 按 Coding Agent */}
        <div className="border-base-content/8 bg-base-100/60 flex flex-col gap-3.5 rounded-2xl border p-5 dark:border-white/12 dark:bg-white/[0.04]">
          <div className="flex items-center justify-between">
            <p className="text-base-content/50 text-[12px] font-semibold tracking-[0.1em] uppercase">
              {section.cards[0].heading}
            </p>
            <Link
              to="/agent"
              className="text-base-content/60 hover:text-base-content inline-flex items-center gap-1 text-[13px] font-medium dark:text-white/60 dark:hover:text-white"
            >
              {t('skills.footer.browse.cards.agent.viewAll', {
                // 计数口径 = 目的地（agent 目录页）的目录条目数，
                // 同参考站「全部 30+ 个 agent」——不是市场筛选值域的 10 码
                count: AGENT_CATALOG.length,
              })}
              <AppIcon name="arrow-up-right" className="size-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {agentItems.map((agent) => (
              <Link
                key={agent.slug}
                to={`/agent/${agent.slug}`}
                className={CARD_ITEM_CLASS}
              >
                <span className="border-base-content/6 bg-base-100 grid size-[30px] shrink-0 place-items-center rounded-[9px] border p-1 dark:border-white/10 dark:bg-white/10">
                  <AgentAvatarIcon code={agent.code} size={20} />
                </span>
                <span className="text-base-content min-w-0 flex-1 truncate text-[14px] font-medium">
                  {agent.name} Skills
                </span>
                <ItemArrow />
              </Link>
            ))}
            {/* 汇总条目（虚线边框，参考站同款）→ agent 目录页 */}
            <Link
              to="/agent"
              className="group border-base-content/15 bg-base-100/50 hover:border-base-content/25 hover:bg-base-100 flex items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 transition-all dark:border-white/15 dark:bg-white/[0.03] dark:hover:bg-white/[0.07]"
            >
              <span className="border-base-content/6 bg-base-100 text-base-content/70 grid size-[30px] shrink-0 place-items-center rounded-[9px] border dark:border-white/10 dark:bg-white/10 dark:text-white/70">
                <AppIcon name="terminal-2" className="size-4" />
              </span>
              <span className="text-base-content min-w-0 flex-1 truncate text-[14px] font-medium">
                {t('skills.footer.browse.cards.agent.allAgents')}
              </span>
              <ItemArrow />
            </Link>
          </div>
        </div>

        {/* 按职业角色 */}
        <div className="border-base-content/8 bg-base-100/60 flex flex-col gap-3.5 rounded-2xl border p-5 dark:border-white/12 dark:bg-white/[0.04]">
          <div className="flex items-center justify-between">
            <p className="text-base-content/50 text-[12px] font-semibold tracking-[0.1em] uppercase">
              {section.cards[1].heading}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {section.cards[1].items
              .map((item) => ({
                item,
                meta: ROLE_ICON_FILE[item.roleValue ?? ''],
              }))
              .filter(({ meta }) => Boolean(meta))
              .map(({ item, meta }) => (
                <Link
                  key={meta.slug}
                  to={`/role/${meta.slug}`}
                  className={CARD_ITEM_CLASS}
                >
                  <img
                    src={browseIconUrl(meta.file)}
                    alt=""
                    width={34}
                    height={34}
                    loading="lazy"
                    decoding="async"
                    className="ring-base-content/6 size-[34px] shrink-0 rounded-[9px] object-cover ring-1 transition-transform group-hover:scale-[1.05] dark:ring-white/10"
                  />
                  <span className="text-base-content min-w-0 flex-1 truncate text-[14px] font-medium">
                    {item.label}
                  </span>
                  <ItemArrow />
                </Link>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
