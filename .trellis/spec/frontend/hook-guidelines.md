# Hook 规范

> 项目里自定义 Hook 不多，核心是「读配置」「订阅全局状态」，不要为了抽象而造 Hook。

## 访问运行时配置：useConfig

`config.js` 的配置通过 Context 下发（§3.2），在 `main.tsx` 里 `<ConfigProvider>` 包裹 `<App/>`：

```tsx
// contexts/ConfigContext.tsx
const ConfigContext = createContext<AppConfig>(appConfig);
export const ConfigProvider = ({ children }) => (
  <ConfigContext.Provider value={appConfig}>{children}</ConfigContext.Provider>
);
export const useConfig = () => useContext(ConfigContext);
```

组件/守卫里一律用 `useConfig()` 取配置；不要直接读 `window.__APP_CONFIG__`，也不要到处 `import { appConfig }`（会绕过类型检查入口的 Context 层级）。

## 读全局状态（zustand）

- React 组件用 store hook + selector 直取字段，如 `useAuthStore(s => s.token)`、`useMenuStore(s => s.permissions)`、`useMenuStore(s => s.menus)`。
- selector 只订阅所需最小字段，别把整个 state 订阅下来引起无关重渲染；zustand 默认 `Object.is` 比较，选基础字段即可，无需 shallow 比较（§12 的性能要求）。
- 非 React 模块（http 拦截器、qiankun 注册等）用 `useXxxStore.getState()` 直读写，例：登出时 `useAuthStore.getState().logout()` / `useMenuStore.getState().clearMenus()`（见 §5.3）。

## 导航

- 组件内跳转用 `useNavigate`；`SidebarMenu` 点击菜单项 `navigate(key)`（§7.3）。
- 拿当前路径用 `useLocation`；侧边栏高亮取 `location.pathname` 作为 `selectedKeys`。
- **「路由参数驱动的初始 state」不要指望换路由重挂载**：React Router 只在
  `element` 的元素类型/`key` 变化时才卸载重建。多条路由共用同一个
  `<Page />`（如 `output/:slug` / `role/:slug` / `agent/:slug` 都用
  `MarketplacePage`）时组件实例**复用不重建**，`useState(params ?? fallback)`
  的初值只在首次生效——后续路由切换、或在页内 `navigate('/')` 清掉参数，
  state 都会留着上一次的值。要同步必须在 effect 里显式派发：

  ```tsx
  // 反例：slug 变了 state 不动，页内清参数也不清 state
  const [active, setActive] = useState(usePreset() ?? {});
  // 正解：参数值变化 → 覆盖；参数值本身要 memo 化，否则每次渲染都是新引用
  useEffect(() => setActive(preset ?? {}), [preset]);
  ```

  参数派生值进 effect 依赖前先做引用稳定化（`useMemo`）：`useParams()` 的
  对象可直接进依赖（字段是原始值），自建的派生对象要 memo——否则 effect
  每次渲染都跑，把用户的页内修改（本例：手动增删的筛选项）反复覆盖掉。
  11-28-skills-detail-and-filter-views 实测踩坑：站点按参考站做了三条
  `:slug` 分类路由，全部指向同一个市场页，浏览器冒烟才发现「清除筛选」
  之后筛选残留（badge 挂 1、结果列空态）。

## 全局事件监听

主应用根组件要监听 `global-logout` 事件并在清理时移除（§5.3 / App.tsx）：

```tsx
useEffect(() => {
  const handleLogout = () => navigate(config.auth.loginPath, { replace: true });
  window.addEventListener('global-logout', handleLogout);
  return () => window.removeEventListener('global-logout', handleLogout);
}, []);
```

原则：在 React 里监听的全局事件（`window` / qiankun `onGlobalStateChange`）必须在 effect 的 cleanup 中移除，避免重复触发。

## 命名与放置

- 以 `use` 开头的自定义 Hook 放在 `src/hooks/`（若产生）；有 JSX 返回值的叫组件，不叫 Hook。
- 单一用途：每个 Hook 只做一件事；若某个 Hook 超过一个关注点（配置 + 请求 + 权限），拆开。
- 纯逻辑（无 Hook 依赖）放 `src/utils/`，不要伪装成 Hook。

## 反面模式

- 自建「读取配置」的新途径（全局变量、别的 Context），导致配置源分裂。
- 在 zustand selector 里返回新对象/新数组字面量造成无限重渲染。
- 忘记在 effect cleanup 里移除 `global-logout` / qiankun 全局状态监听。
