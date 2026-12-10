import path from 'node:path';
import type { DocumentKind } from '../../shared/types';

const textExtensions = new Set([
  '.txt', '.md', '.markdown', '.json', '.yaml', '.yml', '.csv', '.tsv', '.html', '.htm',
  '.xml', '.log', '.sql', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.go',
  '.rs', '.java', '.kt', '.css', '.scss', '.toml', '.ini', '.env.example',
]);

const dataExtensions = new Set(['.json', '.yaml', '.yml', '.csv', '.tsv', '.xml']);

export function classifyFile(filename: string, mimeType: string): DocumentKind {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.md' || ext === '.markdown') return 'markdown';
  if (ext === '.docx') return 'docx';
  if (ext === '.pdf') return 'pdf';
  if (dataExtensions.has(ext)) return 'data';
  if (textExtensions.has(ext) || mimeType.startsWith('text/')) return 'text';
  return 'binary';
}

export async function extractText(
  filename: string,
  mimeType: string,
  buffer: Buffer,
): Promise<{ text: string; kind: DocumentKind }> {
  const kind = classifyFile(filename, mimeType);
  try {
    if (kind === 'docx') {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      return { text: result.value.trim(), kind };
    }
    if (kind === 'pdf') {
      const { extractText: extractPdfText } = await import('unpdf');
      const result = await extractPdfText(new Uint8Array(buffer), { mergePages: true });
      return { text: (result.text ?? '').trim(), kind };
    }
    if (kind === 'text' || kind === 'markdown' || kind === 'data') {
      return { text: buffer.toString('utf8').trim(), kind };
    }
  } catch (error) {
    return {
      text: `[自动文本提取失败：${error instanceof Error ? error.message : '未知错误'}]\n文件名：${filename}`,
      kind,
    };
  }
  return { text: '', kind };
}

export function humanFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
