'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { isSafeExternalUrl } from '@/lib/project-notes-utils';

interface MarkdownViewerProps {
  content: string;
  onToggleTaskLine?: (lineIndex: number) => void;
  className?: string;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern =
    /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `md-inline-${keyCounter++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={key}
          className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--foreground)] border border-[var(--border)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key} className="font-semibold text-[var(--foreground)]">
          {renderInline(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      tokens.push(
        <del key={key} className="line-through text-[var(--muted-foreground)]">
          {renderInline(token.slice(2, -2))}
        </del>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        if (isSafeExternalUrl(href)) {
          tokens.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:opacity-80"
            >
              {label}
            </a>
          );
        } else {
          tokens.push(<span key={key}>{label}</span>);
        }
      } else {
        tokens.push(token);
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export function MarkdownViewer({
  content,
  onToggleTaskLine,
  className,
}: MarkdownViewerProps) {
  if (!content.trim()) {
    return (
      <div className={cn('text-xs text-[var(--muted-foreground)] italic py-6 text-center', className)}>
        Sin contenido todavía. Cambia a &quot;Editar&quot; para empezar a escribir o arrastra un archivo .md.
      </div>
    );
  }

  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing ```
      elements.push(
        <div
          key={`code-${i}`}
          className="my-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--accent)]/60"
        >
          {lang && (
            <div className="border-b border-[var(--border)] px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--foreground)]">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Blank line
    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr-${i}`} className="my-4 border-[var(--border)]" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClasses = [
        '',
        'text-lg font-bold tracking-tight mt-4 mb-2 text-[var(--foreground)]',
        'text-base font-semibold tracking-tight mt-4 mb-1.5 text-[var(--foreground)] border-b border-[var(--border)]/60 pb-1',
        'text-sm font-semibold mt-3 mb-1 text-[var(--foreground)]',
        'text-xs font-semibold uppercase tracking-wider mt-3 mb-1 text-[var(--muted-foreground)]',
      ][level];

      elements.push(
        <div key={`h-${i}`} className={headingClasses}>
          {renderInline(text)}
        </div>
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <blockquote
          key={`quote-${i}`}
          className="my-2.5 rounded-r-xl border-l-2 border-amber-500 bg-amber-500/5 px-3.5 py-2 text-xs leading-relaxed text-[var(--foreground)] space-y-1"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInline(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Task checklist item or unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const listItems: { lineIndex: number; text: string; isTask: boolean; checked: boolean }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const cur = lines[i];
        const taskMatch = /^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/.exec(cur);
        if (taskMatch) {
          listItems.push({
            lineIndex: i,
            text: taskMatch[2],
            isTask: true,
            checked: taskMatch[1].toLowerCase() === 'x',
          });
        } else {
          listItems.push({
            lineIndex: i,
            text: cur.replace(/^\s*[-*+]\s+/, ''),
            isTask: false,
            checked: false,
          });
        }
        i++;
      }

      elements.push(
        <ul key={`ul-${i}`} className="my-2 space-y-1.5 pl-1">
          {listItems.map((item) =>
            item.isTask ? (
              <li key={item.lineIndex} className="flex items-start gap-2 text-xs leading-relaxed">
                <button
                  type="button"
                  onClick={() => onToggleTaskLine?.(item.lineIndex)}
                  disabled={!onToggleTaskLine}
                  className={cn(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-default',
                    item.checked
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--foreground)]',
                    onToggleTaskLine ? 'cursor-pointer' : 'cursor-default'
                  )}
                  aria-label={item.checked ? 'Desmarcar elemento' : 'Marcar elemento'}
                >
                  {item.checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </button>
                <span
                  className={cn(
                    'flex-1',
                    item.checked && 'line-through text-[var(--muted-foreground)]'
                  )}
                >
                  {renderInline(item.text)}
                </span>
              </li>
            ) : (
              <li
                key={item.lineIndex}
                className="flex items-start gap-2 text-xs leading-relaxed text-[var(--foreground)]"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--muted-foreground)]/70" />
                <span className="flex-1">{renderInline(item.text)}</span>
              </li>
            )
          )}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const orderedItems: { idx: number; text: string }[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        orderedItems.push({
          idx: i,
          text: lines[i].replace(/^\s*\d+\.\s+/, ''),
        });
        i++;
      }
      elements.push(
        <ol key={`ol-${i}`} className="my-2 list-decimal pl-5 space-y-1 text-xs leading-relaxed text-[var(--foreground)]">
          {orderedItems.map((item) => (
            <li key={item.idx}>{renderInline(item.text)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Markdown table (simple header + separator + rows)
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|/.test(lines[i + 1].trim())
    ) {
      const parseRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(line);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      elements.push(
        <div key={`tbl-${i}`} className="my-3 overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--accent)]/60 border-b border-[var(--border)]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-semibold text-[var(--foreground)]">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-[var(--muted-foreground)]">
                      {renderInline(r[cIdx] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('```') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    elements.push(
      <p key={`p-${i}`} className="my-2 text-xs leading-relaxed text-[var(--foreground)]/90">
        {renderInline(paraLines.join(' '))}
      </p>
    );
  }

  return <div className={cn('space-y-0.5 break-words', className)}>{elements}</div>;
}

