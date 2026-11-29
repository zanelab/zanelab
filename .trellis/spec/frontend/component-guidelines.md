# 组件规范

> 函数组件 + Hooks；样式与组件一律用 **Tailwind CSS 4 + daisyUI 5** 类名。本项目最关键的组件模式是「路由守卫」和「按钮级权限」。

## 强约束（写 JSX 前必读）

- **写任何 JSX/HTML 之前，先加载 `daisyui` 技能**（已安装到项目 skills），按其 SKILL.md 的「组件发现协议」选组件，并读目标组件的组件指南拿到准确类名；不确定时读多个候选再选。
- 只使用当前 daisyUI 类名 + Tailwind 工具类；daisyUI 没有的组件用 Tailwind 拼，能不用自定义 CSS 就不用（daisyui usage 规则）。
- 颜色只用 daisyUI **语义色**（`primary`、`base-100`、`text-base-content` 等），不要在 daisyUI 颜色上用 `dark:`，也不要用 Tailwind 固定色当文字色——主题由 `data-theme` 驱动（daisyui colors 规则）。
- 用默认变体：没要求就不要 `btn btn-primary`；`primary` 每页只用于最重要的一个元素（usage 规则 12）。
- 图标体系已下沉共享包（11-06-app-icon-shared）：渲染器 `<AppIcon>`（`packages/ui/src/icon/app-icon.tsx`）、内置表 `BUILTIN_ICONS` 与 `IconPicker`（`packages/ui/src/icon/`）、运行时注册表（`packages/ui/src/icon/icon-store.ts`）都由 `@zanelab/ui` 导出，portal/iam 两 app 共用，app 内不要再建 icons 组件目录。后端菜单 `icon` 字段只是**标识符**：一律经单一入口 `<AppIcon name={...}/>` 解析，不要直接把字符串当图标渲染。解析顺序：运行时注册表（config.js `icons` / `iconPackUrl` JSON / `window.__registerIcons`）→ 内置表（`BUILTIN_ICONS`）→ `svg:` 前缀直通（标识符即 path data，多段用 `|` 分隔）→ null（未命中无图标）。**只收 path-data（`{ viewBox?, paths: string[] }`），永不收任意 SVG 文本**（XSS 边界）。菜单组件的双态 icon 用 `renderMenuIcon(icon, className)`（string 解析 / ReactNode 原样）；增改图标改配置或远端 JSON 即可，免重编译。
- **新增 UI 图标一律入 `BUILTIN_ICONS` 经 `<AppIcon name/>` 渲染，不留内联 SVG**（09-08-icon-consolidation）。图标本身需要交互（如 tabbar 关闭/图钉）用 AppIcon 的 `onClick` 透传；尺寸用 `size-N` className，不用 width/height 属性。近形字形刻意不合并（`home`≠`home-outline`、`moon`≠`moon-star`、`system`≠`sun-moon`、`pin`≠`pin-filled`、`pin-off`≠`pin-off-filled`、`refresh`≠`rotate-cw`）。**保留内联 SVG 白名单**（机制无法表达，勿收拢）：`packages/ui/src/icon/app-icon.tsx`（渲染器本体）、portal-web `theme-toggle/theme-button.tsx`（mask+CSS 动画）、`preferences/icons/` 8 个布局预览插画（多色 104×66）、`authentication/` brand/slogan 品牌插画、`tabs-chrome.tsx` 装饰角（7×7 fill 过渡）、`color-toggle.tsx`（实心色点/Radix 勾）、`menu/menu.tsx` 横三点（fill 实心）。

## 通用约定

- 全部函数组件 + Hooks；不用 class 组件。
- 给用户的提示用 daisyUI `alert`，错误类提示置于 `.toast` 定位（见 [HTTP 与数据请求](./http-api-guidelines.md) 的 notify 约定）。
- 组件需要配置值时通过 `useConfig()`（见 [Hook 规范](./hook-guidelines.md)），不要直接读 `window.__APP_CONFIG__`。
- **分隔线/描边色必须与其所在底色有可见对比**：同底同色的描边等于不存在。把某个容器的底色换成另一个 `base-*` 后，**要回头检查它内部所有 `border-*`**——11-14 实测踩过：侧栏底色由 `base-100` 改为 `base-200` 后，分组分隔线的 `border-base-200` 与底色同色而整体消失（`base-200` 底上用 `base-300`）。

## 本项目 antd → daisyUI 速查

| 原 antd 用法 | 现在用 daisyUI |
|------|------|
| 侧边栏 `Menu`（SidebarMenu） | `menu` 组件，放在 `drawer`（或 `navbar`）里 |
| `message.error(...)` | `alert alert-error`，放进 `.toast` 定位 |
| `Spin`（路由懒加载/按钮加载） | `loading loading-spinner loading-*` |
| `Button` | `btn`（可用在 `<button>/<a>/<input>`） |
| 主题 `dark/light`（config） | `<html data-theme="dark">` 等 daisyUI 主题名 |
| 带图标的菜单项 | `menu` 里 `<li><a>`/`<button>` 前放图标 |

## 页面级权限：路由守卫

从菜单生成的动态路由，每个元素都用 `<RouteGuard>` 包裹，`permission` 来自菜单项（§7.1、§7.2）。

```tsx
<RouteGuard permission={menu.permission}>{loadComponent(menu)}</RouteGuard>
```

守卫语义（`RouteGuard.tsx`，对应 §7.2，与 UI 库无关）：

- `!token` → `<Navigate to={`${loginPath}?from=${encodeURIComponent(pathname+search)}`} replace />`（路径来自 `appConfig.auth.loginPath`，登录后由登录页读 `from` 回跳）。
- **防御（09-07-guard-from-hardening）**：守卫若已在 `loginPath` 上（被误挂载到登录页），跳**裸 `loginPath` 不带 `from`**——否则每次重定向把登录页 URL（含 `from`）再编码进 `from`，指数嵌套直至请求超限（431）。认证页必须渲染在守卫外（`App.tsx`），本防御只是兜底。
- 有 `permission` 但不在权限列表 → `<Navigate to={forbiddenPath} replace />`。
- 否则渲染 children。

## 按钮级权限：Permission

隐藏 / 禁用两种模式不变（§7.4）：

```tsx
interface PermissionProps {
  permission: string;
  children: React.ReactElement;
  fallback?: React.ReactNode;   // mode='hide' 时无权限的替代
  mode?: 'hide' | 'disabled';   // 默认 'hide'
}
```

- `mode='hide'`：无权限渲染 `fallback`（默认 null）。
- `mode='disabled'`：无权限时 `React.cloneElement(children, { disabled: true })`。目标元素是带 `btn` 的原生 `<button>/<a>`；具体禁用实现（原生 `disabled` 属性 / `btn-disabled` 类 / `aria-disabled`）按 daisyui `button` 指南执行。
- 判断依据是 `state.menu.permissions`（后端菜单提取 + 外部合并的权限码，见 [状态管理](./state-management.md)）；无 `permission`（空）视为放行。

### 权限码同源（RBAC 任务 11-06）

- **权限码 = 接口鉴权锚点**：菜单节点上的 `permission`（语义码 `模块:资源:操作`，如 `system:user:list`）既是后端 `requirePermission(perm)` 的比对值，也是前端 `Permission`/路由守卫的显隐依据——**前端隐藏与后端强制用同一份码**，禁止前端另造一套码集合。
- **菜单节点挂 permission**：目录/菜单节点 = 进入权限、按钮节点 = 操作权限、`permission` 空 = 公开（所有登录用户可见）；admin 通配 `*`。值域是数据（菜单节点的字段值），不是代码常量表——新增操作 = 建一个 button 节点填 permission，不改鉴权代码。
- **前端只是体验优化，后端才强制**：`Permission` 隐藏按钮不替代后端 `requirePermission`；独立态（宿主未注入 permissions）一律渲染，写操作靠接口 403 兜底。
- **前端 permissions = 菜单派生 ∪ 角色权限并集（任务 11-21）**：菜单树派生码（`flattenPermissions`）之外，登录/恢复会话时经 `GET /auth/permissions`（Edge Fn，返回当前用户角色权限码并集，admin 即 `['*']`）拉取并 `mergePermissions` 合并——**没有这一步，admin 的 `*` 永远进不了前端**（role_permissions 表不是菜单树），子应用按钮对 admin 也隐藏。合并失败仅 warn 不阻塞（菜单派生码兜底）；登出 `clearMenus` 一并清空。新增按钮级权限码时：菜单树补 button 节点（供非 admin 授权可见 + 菜单管理展示），后端 `requirePermission` 用同一码。
- iam 子应用自建 `src/components/Permission.tsx`（`<Permission code mode="hide|disabled">`，读 `props.permissions`），与基座 `Permission`（读 `state.menu.permissions`）同语义、不同数据源——跨应用不互引，按各自 props/store 取码。
- skills 子应用同构 iam（任务 11-20）：`src/components/permission.tsx` + `src/props.ts` 的 `getProps().permissions`，**纯快照、无订阅**。不要给子应用权限加 `useSyncExternalStore`/`onHostStateChange` 订阅内核：宿主 `bootstrapSession` 先 `fetchMenus` 入库再 `setupMicroApps` 注册，mount 时 `props.permissions` getter 已是真值，订阅防的「挂载早于菜单加载」竞态在注册时序下不存在；宿主权限变更后不 remount 子应用属接受行为（后端 403 兜底）。`getProps` 必须抽独立 `props.ts`（不得从 main.tsx 导出）——main.tsx 顶层有独立态 `render()` 副作用，组件测试 import 链会连带执行入口（iam/skills 两处 props.ts 头注释同因）。
- disabled 模式的两种实现并存是有意的：基座/iam 用 `cloneElement` 安放 `disabled`（要求子元素是单个可接 disabled 的元素，**Fragment 子元素会把 props 弄丢**）；skills 用 span 包裹（任意 children 安全）。新子应用二选一，勿再造第三种。

## 侧边栏与布局

用 daisyUI `drawer` 组装：桌面常驻 `lg:drawer-open`，小屏通过 `drawer-toggle` 复选框切换（daisyui `drawer` 指南）。`drawer-content` 里放 navbar 与内容区：

```tsx
<div className="drawer lg:drawer-open">
  <input id="app-drawer" type="checkbox" className="drawer-toggle" />
  <div className="drawer-content">{/* navbar + <Outlet/> 内容 */}</div>
  <div className="drawer-side">
    <label htmlFor="app-drawer" aria-label="关闭侧边栏" className="drawer-overlay" />
    <SidebarMenu />
  </div>
</div>
```

`SidebarMenu` 由 store 的 `state.menu.menus` 递归渲染 `menu`：有 `children` 的项用 `<details>` 做可折叠子菜单，叶子项用 `<li><a>`（onClick 里 `preventDefault()` + `useNavigate()(path)`），当前路径加 `menu-active`。按 daisyui `menu` 指南取类名与结构。

### `drawer-side` 的四条硬约束（11-14-listing-area 实测）

daisyUI 的 `drawer-side` 在两种模式下的布局契约（查编译后 CSS 得到，非推测）：

| 模式 | 规则 | 含义 |
|---|---|---|
| 小屏（默认） | `.drawer-side{position:fixed;width:100%;display:grid;grid-template-columns:1fr}`；子元素 `translate:-100%` | 面板是覆盖层，**宽度由子元素自身决定** |
| `lg:drawer-open` | `.drawer-open>.drawer-toggle~.drawer-side{width:auto;display:block;position:sticky}` | 变成 sticky 块，**列宽同样由子元素自身决定** |

**1）宽度只写一层，不要在 `drawer-side` 里再套一层 `aside`。** `drawer-side` 不承担撑宽职责。套两层会同时产生两个 `aside` landmark，并把宽度/内边距/背景/描边/sticky 声明两遍——外层 `lg:w-60`(240px) 扣掉自身 `px-4`(32px) 后可用宽 208px，内层再声明 `lg:w-60`(240px)，子元素比容器宽 32px，**表现为页面横向滚动条**。注意 `min-w-0` 解决不了这个问题：它管的是 flex/grid 子项的收缩，管不了「显式宽度 > 容器可用宽度」。

```tsx
// 坏：drawer-side 里再套一层 aside，宽度声明两遍
<div className="drawer-side">
  <label className="drawer-overlay" />
  <aside className="w-72 px-4 lg:w-60">      {/* ← 多余 */}
    <FilterSidebar />                        {/* 内部根节点又是 <aside> */}
  </aside>
</div>

// 好：drawer-side 直接子元素就是唯一的 aside
<div className="drawer-side">
  <label htmlFor="filter-drawer" aria-label="关闭筛选" className="drawer-overlay" />
  <FilterSidebar />
</div>
```

**2）`drawer-open` ≠ `lg:drawer-open`，不要按状态给容器追加裸 `drawer-open`。** 前者是**强制开启**，会命中 `.drawer-open>.drawer-toggle~.drawer-side`，把 `.drawer-side` 从覆盖层翻成**内联列**；后者是**响应式常驻**。小屏开合只能交给受控的 `drawer-toggle` 复选框（`checked` + `onChange`），daisyUI 的 `.drawer-toggle:checked~.drawer-side` 本就负责显出覆盖层。

```tsx
// 坏：小屏开抽屉时内容被挤成窄列、遮罩变全透明、320/375 宽下横向溢出
<div className={`drawer lg:drawer-open ${open ? 'drawer-open' : ''}`}>

// 好：容器只保留静态的响应式常驻类
<div className="drawer lg:drawer-open">
```

**3）桌面收起 = 摘掉容器的 `lg:drawer-open`。** 此时 `.drawer-side` 回到覆盖层模式（`position:fixed`，不占布局宽度），复选框未被勾选故 daisyUI 保持其 `visibility:hidden; opacity:0`，侧栏不可见且不占宽；展开即恢复该类名。比「条件渲染 `SidebarMenu`」好——只切一个类名，小屏路径零影响。

```tsx
<div className={`drawer ${collapsed ? '' : 'lg:drawer-open'}`}>
```

**4）内容区带 z-index 的浮层必须被自己的层叠上下文收束（`isolate`）。** daisyUI 的 `.drawer` 是 `position:relative` + `z-index:auto`，**不建立层叠上下文**；`.drawer-side` 只有 `z-index:10`。因此卡片等组件内部的 `z-15/z-20/z-30` 若其所在元素未建立层叠上下文（`relative` 但无 `z-index`、且无 `transform`/`isolation`），就会逃逸到根层叠上下文，**盖到小屏抽屉之上**——表现为筛选面板上浮出卡片徽章与统计数字。

```tsx
// 好：卡片自持层叠上下文，内部浮层的 z 值不再参与页面级竞争
<article className="group relative isolate flex flex-col …">
  <span className="… z-20">免费</span>
</article>
```

> 这三条的验证都不能靠读计算样式（`position`/`display`/`opacity` 都会是对的）。第 1 条读 `scrollWidth` vs `clientWidth`；第 4 条用 `document.elementFromPoint()` 在面板范围内打点，确认命中的都是面板自身元素而非卡片浮层。


## 子应用挂载容器

菜单项 `appName` 非 `portal`（也不为空）时渲染**纯容器 `div`**，由 qiankun 挂子应用（§4.5）；本地代码不要 import 子应用：

```tsx
const microAppConfig = appConfig.microApps[menu.appName];
const containerId = microAppConfig?.container?.replace('#', '') || `subapp-${menu.appName}`;
return <div id={containerId} style={{ width: '100%', height: '100%' }} />;
```

## 路由与懒加载

- 本地页面用 `lazy(() => import('../pages/${componentPath}'))` 包裹 `<Suspense>`，fallback 用 daisyUI `loading`：`<span className="loading loading-spinner loading-lg" />`（§7.1）。
- 兜底路由由动态路由生成追加：`config.route.forbiddenPath`、404 兜底 `*`，首页 `'/'` 重定向 `config.route.homePath`（§7.1）。

### Convention: 列表 key 用稳定契约身份，不用展示文案（11-28 实测）

**What**：`.map()` 渲染列表时，`key` 取该条目的**稳定契约身份**——路由 slug、
数据键、数据库 id；绝不用 i18n 展示标签（`entry.title` / `item.label`）或数组下标。

**Why**：展示标签是 i18n 文案，改文案 = 全列表重挂载（丢焦点/动画/滚动位置）；
数据键可能是中文实现细节（如 FILTER_GROUPS 的 `'设计师'`），slug 才是对外路由契约。
11-27-skills-browse-section-align 中条目路由化后，key 从 `entry.title` 迁移到
`output/${slug}` 的 slug，正是这个差异的实例。

**Example**：

```tsx
// Good：slug 是路由契约（/output/:slug），唯一且稳定
{entries.map((e) => <Link key={SLUG_MAP[e.value].slug} to={`output/${SLUG_MAP[e.value].slug}`}>...)}

// Bad：title 是 i18n 文案，改文案即重挂载
{entries.map((e) => <Link key={e.title} ...>)}
```

**Related**：条目路由 + 占位页模式见
`apps/skills-web/src/pages/marketplace/footer/browse-section.tsx`（映射表导出供
测试同源断言，防路由测试清单与映射表漂移）。

### Convention: slug 映射表只有一份，反查表由正向表派生（11-28 实测）

**What**：路由 slug 与本站数据键之间的映射**只声明一次**（正向表
`数据键 → { slug, … }`）；任何反向查询（slug → 数据键，详情页/预置筛选要的）
一律 `Object.fromEntries` 从正向表派生，不手写第二份清单。派生出来的反查表
与正向常量同文件导出，供单测做同源断言。

**Why**：正/反两张表各自维护时，新增一个条目只改正向表 = 该 slug 的页面静默
404（无编译错误、无类型报错，只在运行时表现为空白）。这类漂移**测试也不必然
发现**——正向表测的是渲染，反查表测的是路由命中，两边断言各自成立。
11-28 时输出类型/角色/agent 三组都出现过两份手写表的写法，收拢为派生。

**Example**：

```tsx
// Good：反向表派生，agent slug 也从目录数据的 kebab-case 派生，不手写
export const ENTRY_FILE: Record<string, { file: string; slug: string }> = { 幻灯片: { file: 'slides.jpg', slug: 'slides' }, … };
export const KEY_BY_SLUG = Object.fromEntries(
  Object.entries(ENTRY_FILE).map(([key, meta]) => [meta.slug, key]),
);
```

```tsx
// Bad：两份手写表
const ENTRY_FILE = { 幻灯片: { slug: 'slides' }, … };   // 渲染用
const SLUG_TO_KEY = { slides: '幻灯片', … };            // 反查用，各改各的
```

**Related**：未知 slug 一律回落市场页全量（不建 404 路由体系，静默回落比跳走稳），
见 `apps/skills-web/src/pages/marketplace/use-preset-filters.ts` 的
`presetFiltersFor()`：`kind`/`slug` 无条件求值后再进 `useMemo`——早期 return
会让依赖这些值的 `useMemo` 变成条件调用。

### Convention: 内容页按「区块可选」组织，无数据的区块整体不渲染（11-28 实测）

**What**：详情/概览这类富内容页，按区块拆分文件（`src/pages/<page>/` 一区块
一文件，装配页只做组装），每个区块自己判空——**字段缺失时整个区块不渲染**，
不留「标题 + 空列表」的空壳。

**Why**：种子/接口数据稀疏度差异很大（11-28 的 mock：富条目 30+ 字段，极简条目
只有标题/描述/统计）。空壳区块比完全没有更难读，且每个区块的判空分支散在装配层
会让装配页膨胀成第二个判空层。区块自己判空，装配层只需排顺序。

**Example**：

```tsx
// 区块：空数据整体省略（极简条目不渲染整个「关于」区块）
export function AboutSection({ body }: { body?: string }) {
  if (!body) return null;
  return <section>…</section>;
}
```

**Related**：技能详情页实践见 `apps/skills-web/src/pages/detail/`（9 个区块 +
`skill-detail-page.tsx` 装配）；区块可复用组件跨页共用的常量（卡片色板
`TONE_CLASS`）从原组件导出，不在新页面复制一份。

## 弹层：受控开合的四相位与焦点归还（11-16-marketplace-toolbar 实测）

daisyUI `dropdown` / `modal` 用**受控**开合（本项目不用 `<details>`：条目点击后要程序化关闭）。
弹层本体若带进出场过渡，需四相位状态机，而不是 `open ? <Panel/> : null`：

```
closed ──open──> entering ──(layout effect 翻转)──> open ──close──> closing ──350ms──> closed
```

- `entering` / `closing` 相位**保持挂载**（过渡需要），`closed` 才卸载；`closing` 相位挂 `inert`
  + `pointer-events-none`，防止出场途中被再次点击改写状态。
- 进场翻转用 `useLayoutEffect` 读一次 `getBoundingClientRect()` 强制浏览器结算 start 态样式，
  再翻终态类——挂载即终态或同帧改类都**不会**触发 CSS transition。
- daisyUI 的 `@starting-style`（`scale:.95`）会抢跑一条过渡、把进场起点劫持成 `.95`；
  用 `transition-none` + `animate-none` 分别堵住 `@starting-style` 与 daisyUI 自带的
  0.2s `dropdown` keyframe（CSS animation 优先级高于 transition，会劫持 opacity）。

### 焦点归还是硬契约（AC15）

**弹层卸载时若不干预，焦点会掉到 `body`**——键盘用户失去位置锚点，Tab 从页首重新开始。
所有关闭路径（点条目 / 点遮罩 / Esc / 点外部）都必须把焦点还给**触发器**：

```tsx
const triggerRef = useRef<HTMLButtonElement>(null);

// 在弹层真正卸载的那一刻归还焦点（此刻面板已从 DOM 移除，
// 焦点不会被仍挂载的 inert 容器截走）
useEffect(() => {
  if (phase !== 'closed') return;
  triggerRef.current?.focus();
}, [phase]);
```

> **Common Mistake**：在 `onOpenChange(false)` 里直接 `focus()`。此时弹层**仍在 DOM**
> （`closing` 相位），焦点会被仍挂载的面板截走或随后被卸载吞掉——看起来"有时生效"。
> 必须等到 `phase` 转 `closed`（面板已移除）再归还。
>
> **测试要求**：三条关闭路径各断言一次 `expect(trigger).toHaveFocus()`。
> 只测"弹层消失"测不出焦点丢失——DOM 断言与焦点断言是两回事。

## Modal 包组件（11-24-skills-modal-package）

模态弹窗优先消费 `@zanelab/ui` 的 `Modal`（`packages/ui/src/modal/`，daisyUI `dialog.modal-open` 手拼壳的替代）；表单弹窗配套原语 `Field` / `ChipGroup` / `ModalActions`（`packages/ui/src/form/`）。

- **受控语义（硬契约）**：`open` + `onOpenChange`；组件**绝不自行卸载或内藏提交逻辑**——scrim 点击 / Escape / 关闭钮只回调 `onOpenChange(false)`，「异步提交成功才关、失败留弹窗」由调用方成功后才改 state 保证。`open=false` 直接不挂载（无 closing 过渡相位——业务表单弹窗不需要它，需要过渡动画的轻弹层才走上面的四相位模式）。
- **createPortal 到 `document.body`**：qiankun 集成态下弹窗留在子应用容器内会被容器的 stacking context / overflow 裁剪；挂 body 才是真全屏浮层（先例：portal preferences-button）。
- **层级阶梯（z 值选定依据，新增浮层前先查这张表）**：宿主布局基准 `preferences.app.zIndex` **默认 200**（header/sidebar ≈ 200±1，可经 config 调）→ 业务模态 `z-[500]`（@zanelab/ui Modal）→ global-search `z-999` → 锁屏 `z-2000` → 偏好抽屉 `z-9999`。业务弹窗低于宿主全局浮层是有意设计。
- **样式 token**：scrim `bg-black/40 + backdrop-blur-sm`、卡片 `bg-base-100` + `shadow-pop`、圆角 `rounded-(--page-radius)`（子应用跟随宿主 radius；组件内联 22px 兜底）。keyframes/shadow 定义在包内 `modal.css`，消费方 `import '@zanelab/ui/modal.css'` 一次（skills-web 独立态入口与 portal 宿主入口**两处都要 import**——集成态样式由宿主注入）。
- **可达性**：卡片 `role=dialog` + `aria-modal` + `aria-labelledby`（title h2 的 id）；jsdom 有显式 role 即可 `getByRole`。**Field 的纵向布局用 `<label>` 包裹 children**（HTML 隐式关联给控件可访问名——byRole name 查询依赖它；横向布局给不了，需可访问名时调用方自加 aria-label）。测试定位器锚 `aria-labelledby` id + `closest('[role="dialog"]')`。

## 长表单：按类型动态分节（11-24-skills-detail-schema）

表单字段随「类型多选」动态增减时（技能表单按输出类型出专属分节），固定三条约定：

- **state 归主组件，分节组件纯受控**：分节只渲染 + 回调 `onChange`，不持有内部 state——切换类型时值保留、提交时统一裁剪。分节拆独立文件（`modal/form-sections.tsx`），主文件只编排（`modal/form-state.ts` 持有类型与载荷装配）。
- **切换不清值、提交才裁剪**：类型切换后旧类型的字段值留在 state（误触不丢数据），但**提交载荷按激活分节裁剪**——未激活类型的专属字段不落库（否则残留值会污染新条目）。裁剪逻辑集中在 `toSkillInput`（单一判定处）。
- **表单结构与载荷装配分层**：`form-state.ts`（纯函数：类型 ↔ 分节映射、文本→数组解析、state→载荷）单独成文件并配单测——分节渲染难测，裁剪/解析规则好测且是契约所在。

**通用载荷形态**：清单类字段用「每行一条」文本录入 → 提交前 split 成数组（`splitList`：逗号/中文逗号/换行分隔、去空去重）；URL 列表用 `kind|url` 形式（`image|https://…`）解析成媒体项。

## 整卡可点 + 卡内操作层共存：覆盖层 `<a>` + 兄弟操作层（11-29 实测）

**症状**：把含操作按钮的整块卡片包进 `<Link>` 后，卡内所有按钮（喜欢/收藏/编辑/删除）点击失效且跳路由。

**根因**：按钮成为 `<a>` 的 DOM 后代 → 点击时合成事件冒泡至 Link → 浏览器执行默认导航。React 的 `e.preventDefault()`/`e.stopPropagation()` 在按钮上不能可靠阻断（合成事件与原生默认行为的时序），**结构上不让按钮出现在 `<a>` 里才是根修**。

**正确结构**（`skill-card.tsx` 参考实现）——缩略图容器 `relative`，三者为**兄弟**：

```tsx
<div className="relative">                    {/* 定位基准 */}
  {/* ① 视觉层：只渲染一份（不把内容包进 Link 复制一遍） */}
  {/* ② 操作层 absolute top-2.5 right-2.5 z-30 */}
  {/* ③ 覆盖层 <Link> absolute inset-0 z-[25]，无 href 时不渲染 */}
</div>
```

- **z 序**：覆盖层（z-25）高于纯展示浮层（徽章/统计条 z-20、圆标 z-10）——指针命中它们仍命中覆盖层，缩略图任意处可点；低于操作层（z-30）——按钮在最上层，命中按钮本身。
- **标题另包小 `<Link>`**（`<h3>` 内只放纯文本）：保住标题可点与 heading role 测试；无交互子元素 → 无冒泡路径。头像组等展示元素是 h3 的兄弟，不进 Link。
- **卡片根加 `isolate`**（`isolation: isolate`）：把卡内浮层 z-index 收束进卡片自己的层叠上下文，避免与页面级浮层（如小屏 `drawer-side`）竞争 z 值——浮层多时这是隐形坑。
- **可达性**：覆盖层 Link 用 `aria-label={标题}`（空内容 `<a>` 无可访问名）；操作按钮各自 `aria-label`。测试断言「点击按钮不导航」需 `MemoryRouter` + `useLocation` 探针组件（DOM 状态翻转与路由变化是两件事）。

**反面**：把交互元素（button/input/link）塞进 `<a>`/`<Link>` 的 children；用 `stopPropagation` 修补冒泡。

## 主题

- 主题由 daisyUI 主题系统提供：按项目 CSS（见 [目录结构](./directory-structure.md)）启用的主题，在 `<html data-theme="...">` 上切换；默认随 `config.layout.theme`（如 `dark`/`light`）。
- 需要用户手动切主题时用 daisyUI `theme-controller`（checkbox 的 `value` = 主题名）；不用自己写一套暗色变量。

> **Warning（嵌套 `.dark` 遮蔽运行时选色，09-08 修复）**：`usePreferencesRuntime` 把运行时可配置的变量（`--primary` + ramp、`--success/--warning/--destructive`、`--radius`、`--font-size-base`）内联写在 `<html>` 上；这些变量的默认值只定义在**根锚点**（light 块的 `:root` 与 `index.css` 的 `:root.dark` 块），**不能**放进 `.dark` 块——认证页（`authentication.tsx`）和半暗侧栏（`sidebar.tsx`）会在子树挂嵌套 `.dark` 类，CSS 自定义属性取最近祖先声明，嵌套块会用静态默认值遮蔽 `<html>` 上的内联值，表现为「亮色跟色、暗色无效」。给嵌套 `.dark` 区域新增 token 时，运行时管理的动态变量一律走 `:root(.dark)`。
> 另注：daisyUI 组件圆角不消费 `--radius`（那是 Tailwind `rounded-*` 的源），而是 `--radius-field/-selector/-box`——`usePreferencesRuntime` 已做同步映射（field = radius/2，其余 = radius），改圆角逻辑时两边都要动。

> **Warning（小尺寸控件被 `--radius-selector` 放大成近圆，11-14 实测）**：`--radius-selector` 被映射为 `--radius`（0.5rem = 8px），而它管的是 **checkbox / toggle / badge** 的圆角。8px 作用在 `checkbox-xs` 这类小尺寸上，渲染结果**近似圆形**——容易被误判成"daisyUI 的 checkbox 天生是圆的"。
> 要方角不要手写方块 + 视觉隐藏 input（daisyUI 已有 `checkbox`，规范要求能不用自定义 CSS 就不用），加 Tailwind 工具类覆盖即可：`checkbox checkbox-xs rounded-[5px]`。**无需 `!`**：`.checkbox` 的 `border-radius:var(--radius-selector)` 在 `@layer utilities/daisyui.*`，而 `rounded-[5px]` 在 `@layer utilities` 的隐式末位子层，层序已压过。

> **Warning（深色验证必须同时给 `data-theme` 和 `.dark` 类，11-14 实测）**：宿主 `theme-provider.tsx` 同时做 `setAttribute('data-theme', resolved)` **和** `classList.add(resolved)`。**只给 `data-theme="dark"` 会得到错误的解析值**——产物 CSS 里 `:root,.light,…`（浅色，含 `--color-base-300: #e8eaed`）与 `[data-theme=dark]`（daisyUI 深色）**同特异性**，但 `:root` 那条位置靠后因而胜出；而 `.dark,…` 块在更后面，同时加类时才由它给出深色值 `#44474b`。
> 后果：用 `data-theme=dark` 单开验证，会看到**深色主题下侧栏分隔线是浅色的**（对比度 13.9:1 的亮线），据此得出"深色对比度有缺陷"的结论——实测证明那是**假象**（真实深色态下为 `rgb(68,71,75)`，与底色对比度 1.076 的细线）。
> 验证深色时同时设二者，并把 `colorScheme` 一起设上。

### 子应用主题联动：--page-radius 模式（11-23-skills-i18n-radius）

qiankun 子应用消费宿主圆角偏好的**固定模式**（iam 管理页与 skills 市场页两处落地）：

```tsx
// 派生：props.preferences.radius（rem 字符串）→ 中性缺省兜底 → 根 div 内联变量
const prefs = { radius: '0.5', ...(props.preferences as Record<string, unknown> | undefined) } as { radius?: string };
<div style={{ '--page-radius': `${prefs.radius}rem` } as CSSProperties}>...</div>
// 消费：大圆角容器 rounded-2xl/3xl/[20px] → rounded-(--page-radius)
```

- **变量声明 ≠ 联动生效**：只内联变量、不改容器类名，宿主改 radius 不会有任何可见变化——
  「找齐消费点」是本模式的完整步骤（11-23 check 阶段实测漏掉过）。实施时 grep
  `rounded-(2xl|3xl|\[2[0-9]px\])` 逐处判定。
- **不跟随的圆角**：胶囊控件（`rounded-full`，功能性外形）与小装饰圆角
  （`rounded-[9px]`/`rounded-xl` 图标块、行条目——联动会让小元素变形）。
- 子应用独立态（无 props.preferences）：中性缺省 `'0.5'`，不崩。

## 反面模式

- 组件里硬编码权限码集合，而不是读 `state.menu.permissions`。
- 引入另一套组件库或自造「样式组件」包装（daisyUI 是类名，不是需要二次封装的 React API）。
- 用 `dark:` 前缀或 Tailwind 固定色（`text-gray-800`）做文字颜色，破坏深色主题可读性。
- 在无权限 `disabled` 场景直接改 children 内部状态绕过禁用。
