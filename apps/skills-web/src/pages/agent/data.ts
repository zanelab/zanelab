/**
 * Agent 目录静态数据（任务 11-26-skills-agent-page）。
 *
 * **为什么静态**：agent 的安装路径/接入方式是低频变更的事实型内容（参考站也
 * 是内容站硬编码），不走接口不入库——零迁移零端点。
 *
 * 数据源：skillry.dev/zh/skills/agent 页面表格实测抓取（33 行：编程 27 +
 * 办公 5 + Grok Bot）。底稿与抓取脚本产物见任务 research/。
 *
 * **与 marketplace `AGENT_LABEL` 的关系**：marketplace 只认 10 码（筛选值域
 * 契约），目录页覆盖全部 33 个。两者的 code/name 不合并——合并会让筛选值域
 * 随目录页漂移；一致性由测试守住（交集项 name 逐条相等）。
 *
 * 字段：
 * - code：本库缩写码（数据键；marketplace 同名项用同码）
 * - name/vendor：品牌名与厂商（数据非 UI 文案，不入语言包）
 * - type：'programming'（编程）/ 'office'（办公）
 * - globalPath：全局 Skills 目录（office 为空——办公 agent 走上传 ZIP）
 * - projectPath：项目目录（office 存设置路径，如 'Skills › + Add › Upload a skill'）
 * - installMethod：prompt（安装提示词）/ upload（上传 ZIP）/ connect（连接指令）
 * - installHint：安装方式补充说明（仅 Grok Bot 用：远程 MCP 说明）
 * - featured：是否出现在顶部 logo 横条
 */

/** agent 目录条目。 */
export interface AgentCatalogEntry {
  code: string;
  name: string;
  vendor: string;
  type: 'programming' | 'office';
  globalPath: string;
  projectPath: string;
  installMethod: 'prompt' | 'upload' | 'connect';
  installHint?: string;
  /** 出现在顶部 agent logo 横条 */
  featured: boolean;
  /** 图标文件名（public/images/agents/ 下；无图标时省略 → 回退首字母方块） */
  icon?: string;
}

/** 全部 agent（33 条，顺序 = 参考站表格顺序：Grok Bot 另列，其余按类型分组）。 */
export const AGENT_CATALOG: AgentCatalogEntry[] = [
  {
    code: 'XG',
    name: 'Grok Bot',
    icon: 'grok.svg',
    vendor: 'xAI',
    type: 'office',
    globalPath: '',
    projectPath: '',
    installMethod: 'connect',
    installHint: '远程 MCP，在它的云电脑上运行',
    featured: true,
  },
  {
    code: 'CC',
    name: 'Claude Code',
    icon: 'claudecode.svg',
    vendor: 'Anthropic',
    type: 'programming',
    globalPath: '~/.claude/skills/',
    projectPath: '.claude/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'CX',
    name: 'Codex',
    icon: 'codex.svg',
    vendor: 'OpenAI',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'CU',
    name: 'Cursor',
    icon: 'cursor.svg',
    vendor: 'Anysphere',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/ or .cursor/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'GH',
    name: 'GitHub Copilot',
    icon: 'githubcopilot.svg',
    vendor: 'GitHub',
    type: 'programming',
    globalPath: '~/.copilot/skills/ or ~/.agents/skills/',
    projectPath: '.github/skills/ or .agents/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'GC',
    name: 'Gemini CLI',
    icon: 'geminicli.svg',
    vendor: 'Google',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/ or .gemini/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'OC',
    name: 'OpenCode',
    icon: 'opencode.svg',
    vendor: 'Open source',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/ or .opencode/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'AG',
    name: 'Antigravity',
    icon: 'antigravity.svg',
    vendor: 'Google',
    type: 'programming',
    globalPath: '~/.gemini/config/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'OB',
    name: 'OpenClaw',
    icon: 'openclaw.svg',
    vendor: 'Open source',
    type: 'programming',
    globalPath: '~/.openclaw/skills/ or ~/.agents/skills/',
    projectPath: 'skills/ (in a workspace)',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'HA',
    name: 'Hermes Agent',
    icon: 'hermesagent.svg',
    vendor: 'Nous Research',
    type: 'programming',
    globalPath: '~/.hermes/skills/',
    projectPath: '.hermes/skills/ (trusted repos)',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'KI',
    name: 'Kiro',
    icon: 'kiro.svg',
    vendor: 'AWS',
    type: 'programming',
    globalPath: '~/.kiro/skills/',
    projectPath: '.kiro/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'WS',
    name: 'Windsurf',
    icon: 'windsurf.svg',
    vendor: 'Cognition',
    type: 'programming',
    globalPath: '~/.agents/skills/ or ~/.config/devin/skills/',
    projectPath: '.agents/skills/ or .devin/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'CL',
    name: 'Cline',
    icon: 'cline.svg',
    vendor: 'Cline',
    type: 'programming',
    globalPath: '~/.cline/skills/',
    projectPath: '.cline/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'ZD',
    name: 'Zed',
    icon: 'zai.svg',
    vendor: 'Zed Industries',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'AM',
    name: 'Amp',
    icon: 'amp.svg',
    vendor: 'Amp',
    type: 'programming',
    globalPath: '~/.config/agents/skills/ or ~/.agents/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'KL',
    name: 'Kilo Code',
    icon: 'kilocode.svg',
    vendor: 'Kilo Code',
    type: 'programming',
    globalPath: '~/.kilo/skills/ or ~/.agents/skills/',
    projectPath: '.kilo/skills/ or .agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'GS',
    name: 'Goose',
    icon: 'goose.svg',
    vendor: 'Agentic AI Foundation',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'JN',
    name: 'Junie',
    icon: 'junie.svg',
    vendor: 'JetBrains',
    type: 'programming',
    globalPath: '~/.junie/skills/ or ~/.agents/skills/',
    projectPath: '.junie/skills/ or .agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'OH',
    name: 'OpenHands',
    icon: 'openhands.svg',
    vendor: 'All Hands AI',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'GB',
    name: 'Grok Build',
    icon: 'grok.svg',
    vendor: 'xAI',
    type: 'programming',
    globalPath: '~/.grok/skills/ or ~/.agents/skills/',
    projectPath: '.grok/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'MV',
    name: 'Mistral Vibe',
    icon: 'mistral.svg',
    vendor: 'Mistral AI',
    type: 'programming',
    globalPath: '~/.vibe/skills/ or ~/.agents/skills/',
    projectPath: '.vibe/skills/ or .agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'KM',
    name: 'Kimi Code',
    icon: 'kimi.svg',
    vendor: 'Moonshot AI',
    type: 'programming',
    globalPath: '~/.agents/skills/',
    projectPath: '.agents/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'TR',
    name: 'Trae',
    icon: 'trae.svg',
    vendor: 'ByteDance',
    type: 'programming',
    globalPath: '~/.trae/skills/',
    projectPath: '.trae/skills/',
    installMethod: 'prompt',
    featured: true,
  },
  {
    code: 'QD',
    name: 'Qoder',
    icon: 'qoder.svg',
    vendor: 'Alibaba',
    type: 'programming',
    globalPath: '~/.qoder/skills/',
    projectPath: '.qoder/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'CB',
    name: 'CodeBuddy',
    icon: 'codebuddy.svg',
    vendor: 'Tencent',
    type: 'programming',
    globalPath: '~/.codebuddy/skills/',
    projectPath: '.codebuddy/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'ZC',
    name: 'ZCode',
    icon: 'zai.svg',
    vendor: 'Z.ai',
    type: 'programming',
    globalPath: '~/.zcode/skills/ or ~/.agents/skills/',
    projectPath: '.zcode/skills/ or .agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'QW',
    name: 'Qwen Code',
    icon: 'qwen.svg',
    vendor: 'Alibaba · Qwen',
    type: 'programming',
    globalPath: '~/.qwen/skills/',
    projectPath: '.qwen/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'MM',
    name: 'MiniMax Code',
    icon: 'minimax.svg',
    vendor: 'MiniMax',
    type: 'programming',
    globalPath: '~/.minimax/skills/ or ~/.agents/skills/',
    projectPath: '.minimax/skills/ or .agents/skills/',
    installMethod: 'prompt',
    featured: false,
  },
  {
    code: 'CW',
    name: 'Claude Cowork',
    icon: 'claude.svg',
    vendor: 'Anthropic',
    type: 'office',
    globalPath: '',
    projectPath: 'Customize › Skills',
    installMethod: 'upload',
    featured: false,
  },
  {
    code: 'MN',
    name: 'Manus',
    icon: 'manus.svg',
    vendor: 'Manus',
    type: 'office',
    globalPath: '',
    projectPath: 'Skills › + Add › Upload a skill',
    installMethod: 'upload',
    featured: false,
  },
  {
    code: 'PX',
    name: 'Perplexity Computer',
    icon: 'perplexity.svg',
    vendor: 'Perplexity',
    type: 'office',
    globalPath: '',
    projectPath: 'Skills › Create skill › Upload a skill',
    installMethod: 'upload',
    featured: false,
  },
  {
    code: 'WB',
    name: 'WorkBuddy',
    icon: 'workbuddy.png',
    vendor: 'Tencent',
    type: 'office',
    globalPath: '',
    projectPath: '技能 › 添加技能 › 上传技能',
    installMethod: 'upload',
    featured: false,
  },
  {
    code: 'CZ',
    name: 'Coze',
    icon: 'coze.svg',
    vendor: 'ByteDance',
    type: 'office',
    globalPath: '',
    projectPath: '扣子编程 › 技能 › 上传技能包',
    installMethod: 'upload',
    featured: false,
  },
];

/** 顶部 logo 横条的 agent（参考站 17 个 chip，顺序同参考站）。 */
export const FEATURED_AGENTS = AGENT_CATALOG.filter((a) => a.featured);

/**
 * agent 缩写码 → 图标文件名（派生自 AGENT_CATALOG，单一事实源）。
 *
 * 供 marketplace 页的 SkillCard 头像组用：卡片上的 agent 值是缩写码
 * （'CC'/'CX'/…），要渲染真实品牌图标得从目录数据反查图标名——不在
 * marketplace 侧另存一份映射，避免两处漂移。
 */
export const AGENT_ICON_BY_CODE: Record<string, string> = Object.fromEntries(
  AGENT_CATALOG.filter((a) => a.icon).map((a) => [a.code, a.icon as string]),
);

/**
 * agent 名称 → 路由 slug（kebab-case，参考站同款英文路径）。
 *
 * 参考站的 agent 详情路径是 `/zh/skills/agent/<slug>`（claude-code / codex /
 * cursor / openclaw / antigravity / kimi-code / github-copilot…）。本站目录
 * 条目只有 `name`（'Claude Code' / 'GitHub Copilot'），没有 slug 列——按名称
 * 派生 kebab-case 即可与参考站路径对齐，且不新增第二份手写映射清单。
 *
 * 派生规则：空格 → 连字符，其余字符小写。品牌名本身不含连字符/斜杠，
 * 派生结果与参考站 slug 一致（抽样核对：Claude Code→claude-code、
 * GitHub Copilot→github-copilot、Kimi Code→kimi-code、OpenClaw→openclaw）。
 */
export function agentSlug(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

/**
 * agent 缩写码 → 路由 slug（派生自 AGENT_CATALOG，单一事实源）。
 *
 * 供「浏览 Agent Skills 库」区块的 agent 条目路由（agent/:slug）与筛选视图
 * 的 slug 反查共用。AGENT_ITEMS（区块固定 5 条）由本表按参考站顺序取值，
 * 不再手写第二份 code→slug 清单（11-28 防漂移：映射表改动只在一处）。
 */
export const AGENT_SLUG_BY_CODE: Record<string, string> = Object.fromEntries(
  AGENT_CATALOG.map((a) => [a.code, agentSlug(a.name)]),
);
