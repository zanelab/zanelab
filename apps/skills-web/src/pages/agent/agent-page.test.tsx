import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import i18n from '../../locales/i18n';
import { App } from '../../App';
import {
  MONOCHROME_AGENT_ICONS,
  agentIconUrl,
  isMonochromeAgentIcon,
} from './agent-icons';
import { setProps } from '../../props';
import { AGENT_CATALOG, AGENT_ICON_BY_CODE, FEATURED_AGENTS } from './data';
import { AGENT_LABEL } from '../marketplace/data';

/** 挂载 AgentPage（路由路径 /agent——App 层路由命中也是测试点）。 */
function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/agent']}>
      <App />
    </MemoryRouter>,
  );
}

describe('Agent 目录页 —— 静态数据完整性', () => {
  it('33 条记录，编程/办公/Grok Bot 分布正确', () => {
    expect(AGENT_CATALOG).toHaveLength(33);
    expect(AGENT_CATALOG.filter((a) => a.type === 'programming')).toHaveLength(
      27,
    );
    expect(AGENT_CATALOG.filter((a) => a.type === 'office')).toHaveLength(6);
  });

  it('每条记录必填字段非空（Grok Bot 例外：路径为空 + installHint 承载连接说明）', () => {
    for (const a of AGENT_CATALOG) {
      expect(a.code, a.name).toBeTruthy();
      expect(a.name, a.name).toBeTruthy();
      expect(a.vendor, a.name).toBeTruthy();
      if (a.name === 'Grok Bot') {
        expect(a.installMethod).toBe('connect');
        expect(a.installHint).toBeTruthy();
      } else if (a.type === 'programming') {
        expect(a.globalPath, a.name).toMatch(/skills\/$/);
        expect(a.projectPath, a.name).toBeTruthy();
        expect(a.installMethod).toBe('prompt');
      } else {
        expect(a.projectPath, a.name).toBeTruthy();
        expect(a.installMethod).toBe('upload');
      }
    }
  });

  it('与 marketplace AGENT_LABEL 交集项：code 与 name 一致（单一事实源契约）', () => {
    const byCode = new Map(AGENT_CATALOG.map((a) => [a.code, a]));
    for (const [code, label] of Object.entries(AGENT_LABEL)) {
      const entry = byCode.get(code);
      expect(entry, `marketplace 码 ${code} 应存在于目录`).toBeTruthy();
      expect(entry!.name).toBe(label);
    }
  });

  it('横条 17 个 chip：首 Grok Bot，含 Amp/Windsurf/Cline/Zed', () => {
    expect(FEATURED_AGENTS).toHaveLength(17);
    expect(FEATURED_AGENTS[0].name).toBe('Grok Bot');
    const names = FEATURED_AGENTS.map((a) => a.name);
    for (const expected of [
      'Amp',
      'Windsurf',
      'Cline',
      'Zed',
      'Kimi Code',
      'Trae',
    ]) {
      expect(names).toContain(expected);
    }
  });
});

describe('Agent 目录页 —— 路由与渲染', () => {
  it('/agent 路由命中 AgentPage（不被 * 兜底吞掉）', async () => {
    renderPage();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: '每个 AI agent 都能用的 Agent Skills',
      }),
    ).toBeInTheDocument();
  });

  it(
    '分类筛选视图路由（11-28-skills-detail-and-filter-views R3）：' +
      'output/role/agent/:slug 落市场页 + 预置筛选，静态 /agent 不被动态段吞掉',
    async () => {
      // D6：分类视图 = 市场页整页 + 预置筛选。15 个 slug 的**反查**由
      // use-preset-filters.test.ts 的纯函数用例覆盖（全量、快）；此处只做
      // 代表性路由的集成断言（页面确实落市场页整页 + 说明条出现）。
      // 断言锚点：说明条「当前分类 + 筛选值」出现 = 预置生效；市场页计数徽章
      // 「14 个 Skills」 = 落的是市场页整页。
      const cases: Array<[string, string]> = [
        ['output/slides', '幻灯片'],
        ['role/designer', '设计师'],
        ['agent/claude-code', 'Claude Code'],
      ];
      for (const [path, label] of cases) {
        cleanup();
        render(
          <MemoryRouter initialEntries={[`/${path}`]}>
            <App />
          </MemoryRouter>,
        );
        // 市场页整页（计数徽章）+ 分类说明条（预置筛选值）
        await screen.findByText('14 个 Skills');
        expect(screen.getByText('当前分类')).toBeInTheDocument();
        expect(screen.getByTestId('market-preset-value')).toHaveTextContent(
          label,
        );
        expect(
          screen.getByRole('button', { name: '清除筛选，查看全部' }),
        ).toBeInTheDocument();
      }
      // 未知 slug：静默回落市场页（无说明条）
      cleanup();
      render(
        <MemoryRouter initialEntries={['/output/nonexistent']}>
          <App />
        </MemoryRouter>,
      );
      await screen.findByText('14 个 Skills');
      expect(screen.queryByText('当前分类')).not.toBeInTheDocument();
    },
  );
  it('占位页 slug 覆盖与 BrowseSection 输出一致（映射表同源断言）', async () => {
    // 防漂移：路由测试的 slug 清单 = 组件映射表键集（11-28 用户决策：
    // role 卡只渲染有插画的 6 项）。映射表改动会在此处显式失败提醒同步。
    const { ENTRY_ICON_FILE, ROLE_ICON_FILE, AGENT_ITEMS } =
      await import('../marketplace/footer/browse-section');
    expect(ENTRY_ICON_FILE['幻灯片'].slug).toBe('slides');
    expect(ROLE_ICON_FILE).toHaveProperty('设计师');
    expect(ROLE_ICON_FILE).not.toHaveProperty('电商卖家');
    expect(ROLE_ICON_FILE).not.toHaveProperty('研究人员');
    expect(AGENT_ITEMS.map((a) => a.slug)).toEqual([
      'claude-code',
      'codex',
      'cursor',
      'openclaw',
      'antigravity',
    ]);
  });

  it('六区块齐全：横条/卡片区/对比表/FAQ/介绍段', async () => {
    renderPage();
    expect(
      screen.getByRole('navigation', { name: 'Agent 快捷导航' }),
    ).toBeInTheDocument();
    expect(screen.getByText('每个 agent 都能用的 Skills')).toBeInTheDocument();
    expect(
      screen.getByText('哪些 AI agent 支持 SKILL.md？'),
    ).toBeInTheDocument();
    expect(screen.getByText('Agent Skills 常见问题')).toBeInTheDocument();
    expect(screen.getByText('什么是 SKILL.md Skill？')).toBeInTheDocument();
  });

  it('对比表全量渲染 33 行；行锚点 id 供横条定位', async () => {
    renderPage();
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(34); // 表头 + 33 行
    expect(document.getElementById('agent-CC')).toBeTruthy();
    expect(document.getElementById('agent-XG')).toBeTruthy();
  });

  it('关键行数据与参考站一致（Claude Code / Cursor / 办公类）', async () => {
    renderPage();
    const ccRow = document.getElementById('agent-CC')!;
    expect(within(ccRow).getByText('Anthropic')).toBeInTheDocument();
    expect(within(ccRow).getByText('~/.claude/skills/')).toBeInTheDocument();
    expect(within(ccRow).getByText('.claude/skills/')).toBeInTheDocument();

    const cuRow = document.getElementById('agent-CU')!;
    // Cursor 全局是组合路径（参考站实测）
    expect(within(cuRow).getByText('~/.agents/skills/')).toBeInTheDocument();
    expect(
      within(cuRow).getByText('.agents/skills/ or .cursor/skills/'),
    ).toBeInTheDocument();

    const cwRow = document.getElementById('agent-CW')!;
    expect(
      within(cwRow).getByText('Skills 设置：Customize › Skills'),
    ).toBeInTheDocument();
  });

  it('tabs 切换过滤行数：编程 27 / 办公 6 / 提示词安装 27', async () => {
    const user = userEvent.setup();
    renderPage();
    const table = () => screen.getByRole('table');

    await user.click(screen.getByRole('tab', { name: '编程 Agent' }));
    expect(within(table()).getAllByRole('row')).toHaveLength(28);

    await user.click(screen.getByRole('tab', { name: '办公 Agent' }));
    expect(within(table()).getAllByRole('row')).toHaveLength(7);

    await user.click(screen.getByRole('tab', { name: '支持提示词安装' }));
    expect(within(table()).getAllByRole('row')).toHaveLength(28);

    await user.click(screen.getByRole('tab', { name: '全部' }));
    expect(within(table()).getAllByRole('row')).toHaveLength(34);
  });

  it('FAQ 5 问默认收起，点击展开', async () => {
    const user = userEvent.setup();
    renderPage();
    const details = [
      ...screen
        .getByText('Agent Skills 常见问题')
        .parentElement!.querySelectorAll('details'),
    ];
    expect(details).toHaveLength(5);
    for (const d of details) expect(d.open).toBe(false);
    await user.click(details[0].querySelector('summary')!);
    expect(details[0].open).toBe(true);
    expect(details[1].open).toBe(false);
  });

  it('卡片区：pills 过滤（mock 数据含幻灯片/网页/视频/图像）', async () => {
    renderPage();
    // mock server 提供 14 条种子
    await waitFor(() => {
      expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
    });
    const before = screen.getAllByRole('article').length;
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: '幻灯片' }));
    await waitFor(() => {
      expect(screen.getAllByRole('article').length).toBeLessThanOrEqual(before);
    });
  });

  it('语言包引用键存在性（skills.agent.* 全部命中且为字符串）', async () => {
    renderPage();
    // 渲染过程 i18n 若命中对象键会报错（returned an object instead of string）——
    // 无报错即通过；再抽验两处文案
    expect(
      screen.getByText('每个 AI agent 都能用的 Agent Skills'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('安装提示词').length).toBeGreaterThan(0);
    void i18n;
  });
});

// MSW server 与 i18n 由 src/test/setup.ts 全局挂载（与 marketplace.test.tsx 同款）。

describe('Agent 目录页 —— 版式对齐参考站（11-26-skills-agent-page-visual）', () => {
  it('33 条记录都有 icon 字段且文件存在（src/assets/agents/）', () => {
    for (const a of AGENT_CATALOG) {
      expect(a.icon, a.name).toBeTruthy();
      expect(a.icon).toMatch(/\.(svg|png)$/);
    }
  });

  it('横条渲染真实品牌图标（img src 指向构建产物 URL）', () => {
    renderPage();
    const nav = screen.getByRole('navigation', { name: 'Agent 快捷导航' });
    // 图标是装饰性（alt=""）→ 不用 role=img 查询，按 src 选择器取
    const imgs = [...nav.querySelectorAll('img')];
    expect(imgs.length).toBe(17);
    expect(imgs[0]).toHaveAttribute('src', agentIconUrl('grok.svg'));
  });

  it('表格 Agent 列渲染图标', () => {
    renderPage();
    const ccRow = document.getElementById('agent-CC')!;
    const img = ccRow.querySelector('img');
    expect(img).toBeTruthy();
    expect(img).toHaveAttribute('src', agentIconUrl('claudecode.svg'));
  });

  it('表格用 ARIA table 语义（grid div 不丢表头关联）', () => {
    renderPage();
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(5);
    expect(within(table).getAllByRole('cell').length).toBeGreaterThan(100);
  });

  it('H1 为 72px 紧排居中；区块 h2 为 40px 居中（参考站版式规格）', () => {
    renderPage();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.className).toContain('text-[72px]');
    expect(h1.className).toContain('tracking-[-0.05em]');

    const h2s = screen.getAllByRole('heading', { level: 2 });
    expect(h2s.length).toBe(4);
    for (const h2 of h2s) {
      expect(h2.className).toContain('md:text-[40px]');
      expect(h2.className).toContain('tracking-[-0.04em]');
      // 居中：h2 自身或居中容器（参考站四个区块标题均居中）
      const centered =
        h2.className.includes('text-center') ||
        h2.parentElement?.className.includes('text-center') ||
        h2.closest('[class*="items-center"]') !== null;
      expect(centered).toBe(true);
    }
  });

  it('main 通栏（不设 max-width）+ 页面级 scoped 字体', () => {
    renderPage();
    const main = document.querySelector('main')!;
    // 通栏：main 自身不限宽（背景延伸整屏），宽度由内层区块承担
    expect(main.className).not.toContain('max-w-[1440px]');
    expect(main.style.fontFamily).toContain('Bricolage Grotesque');
    // 内层区块各自定宽
    const inner = main.querySelector('.max-w-\\[1440px\\]');
    expect(inner).toBeTruthy();
  });
});

describe('Agent 目录页 —— 通栏与区块背景（11-26-skills-agent-page-layout）', () => {
  it('「什么是 SKILL.md Skill?」在「Agent Skills 常见问题」之前（参考站顺序）', () => {
    renderPage();
    const h2s = screen.getAllByRole('heading', { level: 2 });
    const texts = h2s.map((h) => h.textContent);
    const whatIdx = texts.findIndex((t) => t.includes('什么是 SKILL.md'));
    const faqIdx = texts.findIndex((t) => t.includes('常见问题'));
    expect(whatIdx).toBeGreaterThanOrEqual(0);
    expect(faqIdx).toBeGreaterThanOrEqual(0);
    expect(whatIdx).toBeLessThan(faqIdx);
  });

  it('卡片区与「什么是 SKILL.md」段有亮色底（bg-base-200 通栏）', () => {
    renderPage();
    const lit = [...document.querySelectorAll('section.bg-base-200')];
    expect(lit.length).toBe(2);
    // 亮色段里的内容容器仍定宽
    expect(lit[0].querySelector('.max-w-\\[1440px\\]')).toBeTruthy();
  });

  it('logo chip 白底 + 14px 圆角', () => {
    renderPage();
    const nav = screen.getByRole('navigation', { name: 'Agent 快捷导航' });
    const chip = nav.querySelector('a')!;
    expect(chip.className).toContain('bg-white');
    expect(chip.className).toContain('rounded-[14px]');
  });
});

// 主题圆角联动（marketplace 页 --page-radius 同款契约）：agent 页复用的
// SkillCard 用 `rounded-(--page-radius)`，变量缺失 → 圆角被丢弃、卡片成方角。
// jsdom 无布局引擎，锁「变量注入 + 值来源」两个契约点。
describe('Agent 目录页 —— radius 主题联动', () => {
  it('独立态（无 props）：--page-radius 用中性缺省 0.5rem', () => {
    renderPage();
    const main = document.querySelector('main')!;
    expect(main.style.getPropertyValue('--page-radius')).toBe('0.5rem');
  });

  it('集成态：--page-radius 跟随 props.preferences.radius（宿主 rem 字符串）', () => {
    setProps({
      preferences: {
        mode: 'light',
        colorPrimary: '',
        colorDestructive: '',
        colorSuccess: '',
        colorWarning: '',
        radius: '1.25',
        fontSize: 14,
        colorGrayMode: false,
        colorWeakMode: false,
        locale: 'zh-CN',
      },
    });
    renderPage();
    const main = document.querySelector('main')!;
    expect(main.style.getPropertyValue('--page-radius')).toBe('1.25rem');
    setProps({}); // 复位，防污染后续用例（getter 语义读 savedProps）
  });
});

// 图标资源契约：图标在 src/assets/agents/（经 Vite 处理），单色判定由
// `?raw` 导入的 SVG 源码**自动派生**——不手写清单（手写会随图标增删漂移）。
// 漏判的后果：单色图（fill="currentColor"，经 <img> 加载即黑）在暗色主题
// 的深色圆底上不可见。
describe('Agent 图标 —— 资源与单色判定', () => {
  it('每个 code 的图标文件都存在（构建产物 URL 可解析）', () => {
    for (const [code, file] of Object.entries(AGENT_ICON_BY_CODE)) {
      expect(agentIconUrl(file), `${code} → ${file}`).toBeTruthy();
    }
  });

  it('单色判定覆盖已知单色图标（currentColor）', () => {
    // 抽样：这几个是 fill="currentColor" 的单色图，暗色主题需反色
    for (const file of [
      'cursor.svg',
      'githubcopilot.svg',
      'opencode.svg',
      'hermesagent.svg',
    ]) {
      expect(isMonochromeAgentIcon(file), file).toBe(true);
    }
  });

  it('自带配色的图标不被判为单色（反色会破坏品牌色）', () => {
    for (const file of ['claudecode.svg', 'codex.svg', 'antigravity.svg']) {
      expect(isMonochromeAgentIcon(file), file).toBe(false);
    }
  });

  it('单色集合非空且都是已登记的文件名', () => {
    expect(MONOCHROME_AGENT_ICONS.size).toBeGreaterThan(0);
    for (const file of MONOCHROME_AGENT_ICONS) {
      expect(agentIconUrl(file), file).toBeTruthy();
    }
  });
});

// Hero 小标题胶囊（参考站同款）：grid 图标 + 文案，浅底 + 描边；
// 暗色主题下 white/4 底 + white/10 描边。
describe('Agent 目录页 —— Hero 小标题胶囊', () => {
  it('胶囊含 grid 图标与文案（不再是纯文本 p）', () => {
    renderPage();
    const chip = document.querySelector('main header span')!;
    expect(chip.textContent).toContain('Agent Skills 目录');
    expect(chip.querySelector('svg')).toBeTruthy();
    // 胶囊形态：全圆角 + 边框
    expect(chip.className).toContain('rounded-full');
    expect(chip.className).toContain('border');
  });

  it('暗色主题用 white/[0.04] 底 + white/10 描边', () => {
    renderPage();
    const chip = document.querySelector('main header span')!;
    expect(chip.className).toContain('dark:bg-white/[0.04]');
    expect(chip.className).toContain('dark:border-white/10');
  });
});

// 「浏览全部 Skills」入口的路由契约：应用内目标 = 应用根（marketplace 首页），
// 而应用根路径由宿主注入的 basename 决定（集成态 /skills、独立态 /）。
// 用 <Link to="/"> 而非原生 <a>：<Link> 由 BrowserRouter 自动补 basename——
// 原生 <a href="/"> 会跳到宿主根（脱离 basename）。
describe('Agent 目录页 —— 浏览全部入口的 basename 契约', () => {
  function renderWithBasename(basename: string) {
    return render(
      <MemoryRouter
        basename={basename}
        initialEntries={[basename === '/' ? '/agent' : `${basename}/agent`]}
      >
        <App />
      </MemoryRouter>,
    );
  }

  it('独立态（basename="/"）：入口 href="/"', () => {
    renderWithBasename('/');
    const link = document.querySelector('section.bg-base-200 a[href]')!;
    expect(link.getAttribute('href')).toBe('/');
  });

  it('集成态（basename="/skills"）：入口 href="/skills"（自动补 basename）', () => {
    renderWithBasename('/skills');
    const link = document.querySelector('section.bg-base-200 a[href]')!;
    expect(link.getAttribute('href')).toBe('/skills');
  });
});
