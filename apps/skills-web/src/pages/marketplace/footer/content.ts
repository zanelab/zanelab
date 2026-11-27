/**
 * 页脚营销区文案与派生数据（footer 三个 section 的唯一内容承载，组件零文案）。
 *
 * i18n（任务 11-23-skills-i18n-radius）：文案全部在语言包（skills.footer.*），
 * 本模块改为**工厂函数**——各 section 组件在渲染期传 t() 调用，切语言后
 * useTranslation 触发重渲染时重新取译文（模块顶层常量会把语言冻结在首次
 * import，i18n 规范「模块顶层不落带文案的数据」）。
 *
 * 文案口径：以参考站 skillry.dev/zh/skills 页脚为底稿改写（任务决策 B2）——
 * 凡涉及 Skillry 品牌、会员计划、CLI/ZIP 安装、"采集站对比"的表述按本项目实际改写；
 * 数字从拉取后的列表派生（overviewSection 入参，总数 / 免费数 / agent 数），不写死
 * 第二份事实源。分类入口与大卡条目均为纯展示（决策 B3）：不挂路由、不触发筛选、无箭头。
 */

import type { TFunction } from 'i18next';
import {
  AGENT_LABEL,
  FILTER_GROUPS,
  type OutputType,
  type SkillItem,
} from '../data';

/** 第 1 段派生计数（skillsApi.list() 的入参派生，11-23-skills-crud-mock：
 *  数字随拉取数据走，不再模块顶层落静态种子——「模块顶层不落数据」同款约束）。 */
export function overviewStats(skills: SkillItem[]) {
  return {
    total: skills.length,
    freeCount: skills.filter((skill) => skill.free).length,
    agentCount: Object.keys(AGENT_LABEL).length,
  };
}

export interface OverviewFeature {
  icon: string;
  title: string;
  description: string;
}

export interface BrowseEntry {
  icon: string;
  title: string;
  description: string;
  /** 宫格入口的筛选值（'幻灯片' 等数据键，Link 查询参数用）——与 FILTER_GROUPS
   *  output 组同值域；icon 字段保留（11-27 起真实图标经 browse-icons.ts 映射） */
  outputValue: OutputType;
}

export interface BrowseCard {
  heading: string;
  /** 条目主标签；role 条目附 roleValue（数据键，Link 查询参数用） */
  items: Array<{ label: string; sublabel?: string; roleValue?: string }>;
}

export interface FaqItem {
  question: string;
  answer: string;
}

/** 第 1 段：什么是 Agent Skills 市场？（数字入参：拉取后的列表派生，见 overviewStats） */
export function overviewSection(
  t: TFunction,
  stats: ReturnType<typeof overviewStats>,
) {
  const { total, freeCount, agentCount } = stats;
  return {
    title: t('skills.footer.overview.title'),
    description: t('skills.footer.overview.description'),
    features: [
      {
        icon: 'table',
        // 「共」前缀避开与页首计数徽章「N 个 Skills」的精确文本碰撞：
        // 既有测试用 getByText 唯一性断言，页脚必须不产生同名文本
        title: t('skills.footer.overview.features.total.title', {
          count: total,
        }),
        description: t('skills.footer.overview.features.total.description'),
      },
      {
        icon: 'download',
        title: t('skills.footer.overview.features.free.title', {
          count: freeCount,
        }),
        description: t('skills.footer.overview.features.free.description'),
      },
      {
        icon: 'components',
        title: t('skills.footer.overview.features.agent.title', {
          count: agentCount,
        }),
        description: t('skills.footer.overview.features.agent.description'),
      },
      {
        icon: 'corner-down-left',
        title: t('skills.footer.overview.features.manage.title'),
        description: t('skills.footer.overview.features.manage.description'),
      },
    ] satisfies OverviewFeature[],
  };
}

/** 第 2 段：浏览 Agent Skills 库。
 *  agent 卡条目由组件直接消费 AGENT_CATALOG（含图标文件名，content.ts 不重复）；
 *  宫格 entries 的 outputValue 与 output 组值域同源（OutputType 契约）。 */
export function browseSection(t: TFunction) {
  return {
    title: t('skills.footer.browse.title'),
    description: t('skills.footer.browse.description'),
    entries: [
      {
        icon: 'presentation',
        outputValue: '幻灯片' satisfies OutputType,
        title: t('skills.footer.browse.entries.slides.title'),
        description: t('skills.footer.browse.entries.slides.description'),
      },
      {
        icon: 'monitor',
        outputValue: '网页' satisfies OutputType,
        title: t('skills.footer.browse.entries.web.title'),
        description: t('skills.footer.browse.entries.web.description'),
      },
      {
        icon: 'video',
        outputValue: '视频' satisfies OutputType,
        title: t('skills.footer.browse.entries.video.title'),
        description: t('skills.footer.browse.entries.video.description'),
      },
      {
        icon: 'photo',
        outputValue: '图像' satisfies OutputType,
        title: t('skills.footer.browse.entries.image.title'),
        description: t('skills.footer.browse.entries.image.description'),
      },
    ] satisfies BrowseEntry[],
    cards: [
      {
        heading: t('skills.footer.browse.cards.agent.heading'),
        // 条目在组件里从 AGENT_CATALOG 取（含图标）；此卡 items 不再承载——
        // 保留 heading 供卡头与「全部 N 个 agent」链接渲染
        items: [],
      },
      {
        heading: t('skills.footer.browse.cards.role.heading'),
        // 值域复用 FILTER_GROUPS 的 role 组选项，不新造
        // （label 渲染期解析：role 组中文值是数据键，走 skills.option.role.* 译文；
        //  roleValue = 数据键原值，Link 查询参数用）
        items: (
          FILTER_GROUPS.find((group) => group.id === 'role')?.options ?? []
        ).map((option) => ({
          label: t(`skills.option.role.${option.value}`),
          roleValue: option.value,
        })),
      },
    ] satisfies BrowseCard[],
  };
}

/** 第 3 段：Agent Skills 市场常见问题（5 条） */
export function faqSection(t: TFunction) {
  return {
    title: t('skills.footer.faq.title'),
    items: ['what', 'free', 'install', 'agents', 'contribute'].map((key) => ({
      question: t(`skills.footer.faq.items.${key}.question`),
      answer: t(`skills.footer.faq.items.${key}.answer`),
    })) satisfies FaqItem[],
  };
}
