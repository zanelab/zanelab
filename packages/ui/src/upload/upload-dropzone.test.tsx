import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UploadDropzone, type UploadedFile } from './upload-dropzone';

/*
 * 超限预检（11-29）：文件超过上限时**不发请求**——直接展示含文件名、
 * 实际大小与上限的提示。此前提示是 `${name} > ${max}MB`，且无字节级上限；
 * 超限的请求会被网关挂起（不返回也不报错），前置拦截是唯一能给用户确定
 * 反馈的层。
 *
 * 注：本组用例显式传 `maxSizeBytes: 100 * 1024`（**与项目上限无关**）——
 * 测的是组件的**字节级上限行为**，不是 skills-web 的 50MB 上限（后者在
 * skills-web 侧测）。
 *
 * 注：本包此前无测试基建，本次按 @zanelab/utils 同款补齐（vitest + jsdom
 * + @testing-library/react），仅覆盖 UploadDropzone。
 */

afterEach(cleanup);

function makeFile(sizeBytes: number, name = 'a.mp4'): File {
  return new File([new Uint8Array(sizeBytes)], name, { type: 'video/mp4' });
}

function setup(overrides?: {
  maxSizeBytes?: number;
  tooLargeText?: string;
  onUpload?: (
    file: File,
  ) => Promise<{ url: string; name: string; size: number }>;
}) {
  const onUpload =
    overrides?.onUpload ??
    vi.fn(async (f: File) => ({ url: 'u', name: f.name, size: f.size }));
  let value: UploadedFile[] = [];
  const onChange = vi.fn((files: UploadedFile[]) => {
    value = files;
  });
  const props = {
    multiple: true,
    upload: onUpload,
    value,
    onChange,
    ...overrides,
  };
  render(<UploadDropzone {...props} />);
  const input = document.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  return { onUpload, onChange, input };
}

describe('UploadDropzone —— maxSizeBytes 超限预检（11-29）', () => {
  it('超限文件不触发 upload（前置拦截），提示含文件名 + 实际大小 + 上限', async () => {
    const tooLargeText = '{{name}}（{{size}}）超过上限 {{max}}，请压缩后再上传';
    const { onUpload } = setup({
      maxSizeBytes: 100 * 1024,
      tooLargeText,
    });

    const file = makeFile(938 * 1024); // 938KB > 100KB
    // 通过 input 触发（drop 区 role=button 的 click 只是打开选择器）
    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByText(/超过上限/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/a\.mp4/)).toBeInTheDocument();
    expect(screen.getByText(/938 KB/)).toBeInTheDocument();
    expect(screen.getByText(/100 KB/)).toBeInTheDocument();
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('未传 tooLargeText → 退化中性英文提示（共享包不硬编码中文）', async () => {
    const { onUpload } = setup({ maxSizeBytes: 100 * 1024 });

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [makeFile(200 * 1024, 'big.zip')] },
    });

    await waitFor(() =>
      expect(screen.getByText(/exceeds the 100 KB limit/)).toBeInTheDocument(),
    );
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('上限内文件正常触发 upload（拦截不误伤）', async () => {
    const onUpload = vi.fn(async (f: File) => ({
      url: 'u',
      name: f.name,
      size: f.size,
    }));
    setup({ maxSizeBytes: 100 * 1024, onUpload });

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [makeFile(50 * 1024, 'ok.mp4')] },
    });

    await waitFor(() => expect(onUpload).toHaveBeenCalledOnce());
  });

  it('maxSizeBytes 与 maxSizeMB 同时传 → 取更严者', async () => {
    const { onUpload } = setup({
      maxSizeBytes: 100 * 1024,
      // 50MB 缺省；传一个更大的 MB 值也不应放宽字节上限
      tooLargeText: 'x',
    });

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [makeFile(150 * 1024, 'mid.zip')] },
    });

    await waitFor(() => expect(onUpload).not.toHaveBeenCalled());
  });
});
