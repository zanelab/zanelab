import { useTranslation } from 'react-i18next';
import type { SkillRecord } from '../../api/skills';
import { AgentAvatarIcon } from '../agent/agent-icon';
import { AGENT_LABEL } from '../marketplace/data';

/**
 * 适配卡（参考站 skill-works-with）：运行于 / 生成模型 / 使用工具。
 *
 * 三行都是「标签左、内容右」的两列 dl（参考站同款）。内容为空的行整行省略
 * ——不留空标签。三行全空时整节省略（PRD R2.4）。
 *
 * agent 芯片复用 AgentAvatarIcon（真实品牌图标 + 单色图暗色反色，与市场页
 * 卡片头像组同源）；模型/工具无本地图标资源，只渲染文本胶囊（不采集新资源）。
 */
export function WorksWith({ skill }: { skill: SkillRecord }) {
  const { t } = useTranslation();

  const agents = skill.agents ?? [];
  const generates = skill.generatesWith ?? [];
  const tools = skill.usesTools ?? [];

  if (agents.length === 0 && generates.length === 0 && tools.length === 0) {
    return null;
  }

  const row = (label: string, content: React.ReactNode) => (
    <div className="grid gap-1.5 sm:grid-cols-[150px_1fr] sm:gap-5">
      <dt className="text-base-content/50 text-xs font-semibold">{label}</dt>
      <dd className="min-w-0">{content}</dd>
    </div>
  );

  return (
    <section className="border-base-content/10 bg-base-100 flex flex-col gap-3.5 rounded-[20px] border px-5 py-4">
      {agents.length > 0
        ? row(
            t('skills.detail.worksWith.runsOn'),
            <span className="flex flex-wrap items-center gap-2">
              {agents.map((code) => (
                <span
                  key={code}
                  title={AGENT_LABEL[code] ?? code}
                  className="border-base-content/10 bg-base-200 inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium"
                >
                  <AgentAvatarIcon code={code} size={14} />
                  {AGENT_LABEL[code] ?? code}
                </span>
              ))}
            </span>,
          )
        : null}
      {generates.length > 0
        ? row(
            t('skills.detail.worksWith.generates'),
            <span className="flex flex-wrap gap-2">
              {generates.map((model) => (
                <span
                  key={model}
                  className="border-base-content/10 bg-base-200 rounded-full border px-2.5 py-1 text-xs font-medium"
                >
                  {model}
                </span>
              ))}
            </span>,
          )
        : null}
      {tools.length > 0
        ? row(
            t('skills.detail.worksWith.tools'),
            <span className="flex flex-wrap gap-2">
              {tools.map((tool) => (
                <span
                  key={tool}
                  className="border-base-content/10 bg-base-200 rounded-full border px-2.5 py-1 text-xs font-medium"
                >
                  {tool}
                </span>
              ))}
            </span>,
          )
        : null}
    </section>
  );
}
