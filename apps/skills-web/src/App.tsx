import { Route, Routes } from 'react-router-dom';
import { MarketplacePage } from './pages/marketplace/marketplace';
import { AgentPage } from './pages/agent/agent-page';
import { SkillDetailPage } from './pages/detail/skill-detail-page';

/**
 * skills 首页 = Agent Skills 市场；另有 agent 目录页 /agent；
 * 分类视图 output/:slug、role/:slug、agent/:slug = 市场页整页 + 预置筛选
 * （11-28-skills-detail-and-filter-views D6：复用市场页，不新建精简版）；
 * 技能详情页 /skill/:id（数字 id——skills 表无 slug 列，见任务 prd D1）；
 * 未知路径回落市场页。
 * **路由顺序**：静态段（agent）优先于动态段（agent/:slug）由 React Router
 * 排名保证，但 `agent` 目录页必须显式排在 `agent/:slug` 之前、`*` 之前，
 * 否则被兜底路由吞掉。
 */
export function App() {
  return (
    <Routes>
      <Route index element={<MarketplacePage />} />
      <Route path="agent" element={<AgentPage />} />
      <Route path="output/:slug" element={<MarketplacePage />} />
      <Route path="role/:slug" element={<MarketplacePage />} />
      <Route path="agent/:slug" element={<MarketplacePage />} />
      <Route path="skill/:id" element={<SkillDetailPage />} />
      <Route path="*" element={<MarketplacePage />} />
    </Routes>
  );
}
