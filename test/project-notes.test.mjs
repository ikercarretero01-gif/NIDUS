import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveTitleFromFileName,
  getNotePreviewSnippet,
  isSafeExternalUrl,
  isSupportedMarkdownFile,
  slugifyNoteFileName,
  toggleMarkdownTaskLine,
} from '../src/lib/project-notes-utils.ts';

test('Project Notes: Markdown file validation and naming', () => {
  assert.equal(isSupportedMarkdownFile('arquitectura.md'), true);
  assert.equal(isSupportedMarkdownFile('SPEC.MARKDOWN'), true);
  assert.equal(isSupportedMarkdownFile('apuntes.txt'), true);
  assert.equal(isSupportedMarkdownFile('imagen.png'), false);

  assert.equal(deriveTitleFromFileName('roadmap-v2.md'), 'roadmap-v2');
  assert.equal(deriveTitleFromFileName('Notas importantes.markdown'), 'Notas importantes');
  assert.equal(deriveTitleFromFileName('.md'), 'Documento sin título');

  assert.equal(slugifyNoteFileName('Arquitectura API v2!'), 'arquitectura-api-v2.md');
});

test('Project Notes: Safe external URL validation', () => {
  assert.equal(isSafeExternalUrl('https://nidus-two.vercel.app'), true);
  assert.equal(isSafeExternalUrl('http://localhost:3000'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>'), false);
});

test('Project Notes: Interactive Markdown checkbox toggling', () => {
  const md = '# Checklist\n- [ ] Primera tarea\n- [x] Segunda tarea\n- Texto normal';
  const toggledFirst = toggleMarkdownTaskLine(md, 1);
  assert.equal(
    toggledFirst,
    '# Checklist\n- [x] Primera tarea\n- [x] Segunda tarea\n- Texto normal'
  );

  const toggledSecond = toggleMarkdownTaskLine(toggledFirst, 2);
  assert.equal(
    toggledSecond,
    '# Checklist\n- [x] Primera tarea\n- [ ] Segunda tarea\n- Texto normal'
  );
});

test('Project Notes: Preview snippet strips markdown formatting', () => {
  const snippet = getNotePreviewSnippet('## Decisiones\n> **Importante:** Usar `Supabase` y [Vercel](https://vercel.com)');
  assert.equal(snippet, 'Decisiones Importante: Usar Supabase y Vercel');
});

