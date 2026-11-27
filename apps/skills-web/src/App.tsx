import { Route, Routes } from 'react-router-dom';
import { MarketplacePage } from './pages/marketplace/marketplace';
import { AgentPage } from './pages/agent/agent-page';
import { BrowsePlaceholderPage } from './pages/browse-placeholder';

// skills 首页 = Agent Skills 市场；另有 agent 目录页 /agent；
// 浏览区块条目占位页 output/role/agent/:slug（11-27-skills-browse-section-align
// R5：先占位、筛选视图后续任务）；未知路径回落市场页。
// **路由顺序**：静态段（agent）优先于动态段（agent/:slug）由 React Router
// 排名保证，但 `agent` 目录页必须显式排在 `agent/:slug` 之前、`*` 之前，
// 否则被兜底路由吞掉。
export function App() {
  return (
    <Routes>
      <Route index element={<MarketplacePage />} />
      <Route path="agent" element={<AgentPage />} />
      <Route path="output/:slug" element={<BrowsePlaceholderPage />} />
      <Route path="role/:slug" element={<BrowsePlaceholderPage />} />
      <Route path="agent/:slug" element={<BrowsePlaceholderPage />} />
      <Route path="*" element={<MarketplacePage />} />
    </Routes>
  );
}
