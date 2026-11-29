import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import { pickSimilar } from './similar-rail';
import type { SkillItem } from '../marketplace/data';

/**
 * 技能详情页（11-28-skills-detail-and-filter-views R2）。
 *
 * 数据走 MSW mock 种子：
 * - id=1 富条目（版本号/用途句/价格 free/统计/媒体/清单/适用性/准备事项/标签）
 * - id=11 paid（$4.99）
 * - id=12 requires_key（需要 ELEVENLABS_API_KEY）
 * - id=5 极简条目（withDetailDefaults 补的空壳字段）→ 空壳省略断言
 */

function renderDetail(id: string | number) {
  return render(
    <MemoryRouter initialEntries={[`/skill/${id}`]}>
      <App />
    </MemoryRouter>,
  );
}

describe('技能详情页 —— 数据加载与区块渲染', () => {
  it('富条目（id=1）渲染版本号、用途句、统计、画廊、清单、准备事项、标签云', async () => {
    renderDetail(1);
    // 标题 + 版本号
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('薄荷暗夜软件产品官网');
    expect(heading).toHaveTextContent('v1.0.1');
    // 一句话用途
    expect(
      screen.getByText('使用这个 Skill：制作落地页。'),
    ).toBeInTheDocument();
    // 四统计（sr-only 文案）
    expect(screen.getByText('340 次下载')).toBeInTheDocument();
    expect(screen.getByText('20 次喜欢')).toBeInTheDocument();
    // 价格 free（采集卡的大字价格 + 卡片徽章可能同文案 → 用 data-testid 锚定）
    expect(screen.getByTestId('skill-detail-price')).toHaveTextContent('免费');
    // 区块标题
    expect(screen.getByText('你将获得')).toBeInTheDocument();
    expect(screen.getByText('适合')).toBeInTheDocument();
    expect(screen.getByText('不适合')).toBeInTheDocument();
    expect(screen.getByText('关于此 Skill')).toBeInTheDocument();
    expect(screen.getByText('开始前需要准备什么')).toBeInTheDocument();
    // 准备事项四段
    expect(screen.getByText('你需要提供')).toBeInTheDocument();
    expect(screen.getByText('依赖项')).toBeInTheDocument();
    expect(screen.getByText('外部成本')).toBeInTheDocument();
    expect(screen.getByText('最近实测')).toBeInTheDocument();
    // 「你说」气泡
    expect(screen.getByText('你说')).toBeInTheDocument();
    // 标签云（styles 原文不译 → 原样出现）
    expect(screen.getByText('Bento Grid')).toBeInTheDocument();
  });

  it('面包屑：输出类型链到分类视图', async () => {
    renderDetail(1);
    await screen.findByRole('heading', { level: 1 });
    const link = screen.getByRole('link', { name: '网页' });
    expect(link).toHaveAttribute('href', '/output/web');
  });

  it('价格 paid 分支：金额 + 立即购买按钮', async () => {
    renderDetail(11);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('$4.99')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '立即购买' }),
    ).toBeInTheDocument();
  });

  it('价格 requires_key 分支：API Key 徽章', async () => {
    renderDetail(12);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('需要 ELEVENLABS_API_KEY')).toBeInTheDocument();
  });

  it('极简条目：空壳区块省略（无清单/无准备事项/无评价）', async () => {
    renderDetail(5);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('你将获得')).not.toBeInTheDocument();
    expect(screen.queryByText('关于此 Skill')).not.toBeInTheDocument();
    expect(screen.queryByText('用户评价')).not.toBeInTheDocument();
    // 但标题/用途/价格仍在（不整页崩）
    expect(screen.getByTestId('skill-detail-price')).toHaveTextContent('免费');
  });

  it('不存在的 id → 「没有找到这个 Skill」+ 返回市场页链接', async () => {
    renderDetail(9999);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '没有找到这个 Skill',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '返回 Agent Skills 市场' }),
    ).toHaveAttribute('href', '/');
  });

  it('非法 id（非数字）→ 同样落「不存在」态', async () => {
    renderDetail('abc');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '没有找到这个 Skill',
      }),
    ).toBeInTheDocument();
  });

  it('相似 Skill 横滑：排除自身，含其它技能卡片链接', async () => {
    renderDetail(1);
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => {
      const rail = screen.getByLabelText('Similar Skills');
      expect(rail.querySelectorAll('article').length).toBeGreaterThan(0);
    });
    // 自身不出现在横滑里（横滑卡片链接指向别的 id）
    const rail = screen.getByLabelText('Similar Skills');
    const links = Array.from(rail.querySelectorAll('a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(links.every((href) => href !== '/skill/1')).toBe(true);
  });
});

describe('pickSimilar —— 相似技能选取（纯函数）', () => {
  const item = (
    id: number,
    outputTypes: string[],
    downloads: number,
  ): SkillItem =>
    ({
      id,
      title: `skill-${id}`,
      free: true,
      featured: false,
      outputTypes,
      roles: [],
      scenes: [],
      downloads,
      bookmarks: 0,
      rating: 5,
      updatedAt: '2026-11-01',
      tone: 'primary',
      agents: [],
    }) as SkillItem;

  it('输出类型交集优先，其次按下载量降序', () => {
    const current = item(1, ['网页'], 10);
    const all = [
      item(2, ['视频'], 900),
      item(3, ['网页'], 100),
      item(4, ['网页'], 300),
    ];
    const similar = pickSimilar(current, all);
    expect(similar.map((s) => s.id)).toEqual([4, 3, 2]);
  });

  it('排除自身，最多 8 条', () => {
    const current = item(1, ['网页'], 10);
    const all = Array.from({ length: 12 }, (_, i) => item(i + 2, ['网页'], i));
    const similar = pickSimilar(current, all);
    expect(similar).toHaveLength(8);
    expect(similar.map((s) => s.id)).not.toContain(1);
  });

  it('空列表 → 空数组', () => {
    expect(pickSimilar(item(1, ['网页'], 10), [])).toEqual([]);
  });
});
