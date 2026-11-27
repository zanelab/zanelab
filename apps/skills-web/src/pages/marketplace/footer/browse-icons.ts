/**
 * 「浏览 Agent Skills 库」区块图标资源（src/assets/browse/）。
 *
 * 从参考站 media CDN 采集的位图图标（128px JPEG，自带配色不透明底——
 * 暗色主题**不反色**，反色会破坏插画配色；与单色 SVG 的 dark:invert 不同）。
 *
 * 复用 agent-icons.ts 的同款机制：`?url` 经 Vite 处理哈希/内联，
 * 出口统一过 subAppAssetUrl 重写 qiankun 集成态 origin（防裂图，见 asset-url.ts）。
 */

import { subAppAssetUrl } from '../../agent/asset-url';

/** 文件名 → 构建后 URL（?url 由 Vite 处理：<4KB 内联 data URI，>=4KB 外链）。
 *  本模块在 src/pages/marketplace/footer/——上溯**三级**才到 src/assets/
 *  （agent-icons.ts 在 src/pages/agent/ 只需两级，平移时易错点）。 */
const urlModules = import.meta.glob<string>('../../../assets/browse/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
});

const URLS: Record<string, string> = Object.fromEntries(
  Object.entries(urlModules).map(([path, url]) => [
    path.split('/').pop() as string,
    url,
  ]),
);

/** 按文件名取图标 URL（已按 qiankun 集成态重写 origin）；无此文件返回 undefined。 */
export function browseIconUrl(fileName: string): string | undefined {
  const url = URLS[fileName];
  return url ? subAppAssetUrl(url) : undefined;
}
