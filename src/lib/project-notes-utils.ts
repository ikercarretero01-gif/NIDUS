export const MAX_MARKDOWN_FILE_BYTES = 1024 * 1024; // 1 MB

export function isSupportedMarkdownFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt');
}

export function deriveTitleFromFileName(fileName: string): string {
  const cleaned = fileName
    .trim()
    .replace(/\.(md|markdown|txt)$/i, '')
    .trim();
  return cleaned || 'Documento sin título';
}

export function slugifyNoteFileName(title: string): string {
  const base = title
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'nota-proyecto'}.md`;
}

export function isSafeExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export function toggleMarkdownTaskLine(content: string, lineIndex: number): string {
  const lines = content.split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return content;

  const line = lines[lineIndex];
  if (/^(\s*[-*]\s+)\[ \](.*)$/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[ \](.*)$/, '$1[x]$2');
  } else if (/^(\s*[-*]\s+)\[[xX]\](.*)$/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[[xX]\](.*)$/, '$1[ ]$2');
  }

  return lines.join('\n');
}

export function getNotePreviewSnippet(content: string, maxLength = 140): string {
  const plain = content
    .replace(/```[\s\S]*?```/g, ' [código] ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '☑ ')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/[*_`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) return 'Nota vacía — haz clic para empezar a escribir...';
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trimEnd()}…`;
}

