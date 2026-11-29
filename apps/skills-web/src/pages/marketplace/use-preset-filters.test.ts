import { describe, expect, it } from 'vitest';
import { presetFiltersFor } from './use-preset-filters';
import {
  AGENT_CODE_BY_SLUG,
  ENTRY_ICON_FILE,
  OUTPUT_KEY_BY_SLUG,
  ROLE_ICON_FILE,
  ROLE_KEY_BY_SLUG,
} from './footer/browse-section';

/**
 * 分类路由 slug → 预置筛选（use-preset-filters 反查纯函数）。
 *
 * 15 个已发 slug 全量断言（4 output + 6 role + 5 agent——浏览区块 BrowseSection
 * 只发这 15 个链接，见 11-27 任务 R5）+ 未知 slug 回落 null。全量放纯函数
 * 用例（快），集成渲染只测代表性路由（agent-page.test.tsx）。
 */
describe('presetFiltersFor —— 分类 slug 反查预置筛选', () => {
  it('output 组：4 slug → 中文数据键', () => {
    expect(presetFiltersFor('output', 'slides')).toEqual({
      output: ['幻灯片'],
    });
    expect(presetFiltersFor('output', 'web')).toEqual({ output: ['网页'] });
    expect(presetFiltersFor('output', 'video')).toEqual({ output: ['视频'] });
    expect(presetFiltersFor('output', 'image')).toEqual({ output: ['图像'] });
  });

  it('role 组：6 slug → 中文数据键', () => {
    expect(presetFiltersFor('role', 'designer')).toEqual({ role: ['设计师'] });
    expect(presetFiltersFor('role', 'marketer')).toEqual({
      role: ['营销人员'],
    });
    expect(presetFiltersFor('role', 'founder')).toEqual({ role: ['创始人'] });
    expect(presetFiltersFor('role', 'content-creator')).toEqual({
      role: ['内容创作者'],
    });
    expect(presetFiltersFor('role', 'consultant')).toEqual({ role: ['顾问'] });
    expect(presetFiltersFor('role', 'educator')).toEqual({ role: ['教师'] });
  });

  it('agent 组：5 slug → 缩写码（可命中 AGENT_LABEL 值域）', () => {
    expect(presetFiltersFor('agent', 'claude-code')).toEqual({ agent: ['CC'] });
    expect(presetFiltersFor('agent', 'codex')).toEqual({ agent: ['CX'] });
    expect(presetFiltersFor('agent', 'cursor')).toEqual({ agent: ['CU'] });
    expect(presetFiltersFor('agent', 'openclaw')).toEqual({ agent: ['OB'] });
    expect(presetFiltersFor('agent', 'antigravity')).toEqual({ agent: ['AG'] });
  });

  it('未知 slug / 未知分组 → null（静默回落市场页）', () => {
    expect(presetFiltersFor('output', 'nonexistent')).toBeNull();
    expect(presetFiltersFor('role', 'nonexistent')).toBeNull();
    expect(presetFiltersFor('agent', 'nonexistent')).toBeNull();
    expect(presetFiltersFor('task', 'anything')).toBeNull();
    expect(presetFiltersFor(undefined, undefined)).toBeNull();
  });

  it('反查表与正向表同源（防漂移：slug 集合 = 正向表值集合）', () => {
    expect(Object.keys(OUTPUT_KEY_BY_SLUG).sort()).toEqual(
      Object.values(ENTRY_ICON_FILE)
        .map((meta) => meta.slug)
        .sort(),
    );
    expect(Object.keys(ROLE_KEY_BY_SLUG).sort()).toEqual(
      Object.values(ROLE_ICON_FILE)
        .map((meta) => meta.slug)
        .sort(),
    );
    // agent 反查表值域 = AGENT_ITEMS 的 slug 集（浏览区块只发这 5 个）
    expect(Object.keys(AGENT_CODE_BY_SLUG).sort()).toEqual([
      'antigravity',
      'claude-code',
      'codex',
      'cursor',
      'openclaw',
    ]);
  });
});
