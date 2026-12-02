'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Plus,
  Pin,
  Trash2,
  Upload,
  Download,
  Search,
  FileText,
  FileCode2,
  Eye,
  PencilLine,
  Columns2,
  Check,
  Sparkles,
  Bold,
  Heading2,
  List,
  CheckSquare,
  Quote,
  Code2,
  ChevronLeft,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Project, ProjectNote } from '@/types';
import { useProjectStore } from '@/store/project-store';
import { cn } from '@/lib/cn';
import {
  MAX_MARKDOWN_FILE_BYTES,
  deriveTitleFromFileName,
  getNotePreviewSnippet,
  isSupportedMarkdownFile,
  slugifyNoteFileName,
  toggleMarkdownTaskLine,
} from '@/lib/project-notes-utils';
import { MarkdownViewer } from './markdown-viewer';

interface ProjectNotesModalProps {
  project: Project;
  initialNoteId?: string | null;
  startWithNewNote?: boolean;
  onClose: () => void;
}

type ViewMode = 'edit' | 'split' | 'preview';

const QUICK_TEMPLATES: { label: string; title: string; content: string }[] = [
  {
    label: '📌 Puntos clave',
    title: 'Puntos clave del proyecto',
    content:
      '## Resumen e Ideas Principales\n\n> **Importante:** Resume aquí lo que no se puede perder de vista.\n\n- Objetivo principal:\n- Restricciones o dependencias:\n- Próximos pasos:\n',
  },
  {
    label: '🧠 Decisiones',
    title: 'Registro de decisiones',
    content:
      '## Decisiones Técnicas / Estratégicas\n\n- **Decisión:** \n  - Motivo: \n  - Alternativas descartadas: \n',
  },
  {
    label: '✅ Checklist',
    title: 'Checklist de entrega',
    content:
      '## Checklist\n\n- [ ] Definir alcance mínimo\n- [ ] Revisar detalles críticos\n- [ ] Validar resultado final\n',
  },
];

export function ProjectNotesModal({
  project,
  initialNoteId = null,
  startWithNewNote = false,
  onClose,
}: ProjectNotesModalProps) {
  const allNotes = useProjectStore((s) => s.notes || []);
  const addNote = useProjectStore((s) => s.addNote);
  const updateNote = useProjectStore((s) => s.updateNote);
  const deleteNote = useProjectStore((s) => s.deleteNote);

  const projectNotes = useMemo(() => {
    return allNotes
      .filter((n) => n.projectId === project.id)
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
          return a.isPinned ? -1 : 1;
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [allNotes, project.id]);

  const [activeNoteId, setActiveNoteId] = useState<string | null>(() => {
    if (startWithNewNote) return null;
    if (initialNoteId && projectNotes.some((n) => n.id === initialNoteId)) {
      return initialNoteId;
    }
    return projectNotes[0]?.id || null;
  });

  const activeNote = useMemo(
    () => projectNotes.find((n) => n.id === activeNoteId) || null,
    [projectNotes, activeNoteId]
  );

  const [draftTitle, setDraftTitle] = useState(activeNote?.title || '');
  const [draftContent, setDraftContent] = useState(activeNote?.content || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [mobileShowEditor, setMobileShowEditor] = useState<boolean>(
    Boolean(startWithNewNote || initialNoteId || projectNotes.length === 0)
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refs para acceder siempre al último estado al hacer flush sin re-render loops
  const latestDraftRef = useRef({ activeNoteId, draftTitle, draftContent });
  latestDraftRef.current = { activeNoteId, draftTitle, draftContent };

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Sincronizar campos locales cuando cambia la nota seleccionada
  useEffect(() => {
    if (activeNote) {
      setDraftTitle(activeNote.title);
      setDraftContent(activeNote.content);
    } else {
      setDraftTitle('');
      setDraftContent('');
    }
    setConfirmDeleteId(null);
  }, [activeNote?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-focus en título al abrir en modo nueva nota
  useEffect(() => {
    if (startWithNewNote || projectNotes.length === 0) {
      setTimeout(() => titleInputRef.current?.focus(), 60);
    }
  }, [startWithNewNote, projectNotes.length]);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const { activeNoteId: curId, draftTitle: curTitle, draftContent: curContent } =
      latestDraftRef.current;

    if (curId) {
      const existing = useProjectStore
        .getState()
        .notes.find((n) => n.id === curId);
      if (
        existing &&
        (existing.title !== (curTitle.trim() || 'Nota sin título') ||
          existing.content !== curContent)
      ) {
        updateNote(curId, {
          title: curTitle.trim() || 'Nota sin título',
          content: curContent,
        });
      }
      return curId;
    }

    // Si es borrador nuevo y tiene texto, crearlo al hacer flush
    if (curTitle.trim() || curContent.trim()) {
      const created = addNote({
        projectId: project.id,
        title: curTitle.trim() || 'Nota sin título',
        content: curContent,
        sourceType: 'note',
        isPinned: false,
      });
      setActiveNoteId(created.id);
      return created.id;
    }

    return null;
  }, [addNote, project.id, updateNote]);

  // Guardar con debounce mientras escribe en una nota existente
  useEffect(() => {
    if (!activeNoteId) return;
    const existing = projectNotes.find((n) => n.id === activeNoteId);
    if (!existing) return;

    const normalizedTitle = draftTitle.trim() || 'Nota sin título';
    if (existing.title === normalizedTitle && existing.content === draftContent) {
      return;
    }

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      updateNote(activeNoteId, {
        title: normalizedTitle,
        content: draftContent,
      });
      showNotice('Guardado');
    }, 450);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [activeNoteId, draftTitle, draftContent, projectNotes, updateNote, showNotice]);

  // Atajo Ctrl+S / Cmd+S y Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const savedId = flushPendingSave();
        if (savedId) showNotice('Nota guardada');
      } else if (e.key === 'Escape') {
        flushPendingSave();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flushPendingSave, onClose, showNotice]);

  const handleClose = () => {
    flushPendingSave();
    onClose();
  };

  const handleSelectNote = (note: ProjectNote) => {
    flushPendingSave();
    setActiveNoteId(note.id);
    setMobileShowEditor(true);
  };

  const handleCreateNewDraft = () => {
    flushPendingSave();
    setActiveNoteId(null);
    setDraftTitle('');
    setDraftContent('');
    setViewMode('edit');
    setMobileShowEditor(true);
    setTimeout(() => titleInputRef.current?.focus(), 40);
  };

  const handleSaveNewNote = () => {
    if (!draftTitle.trim() && !draftContent.trim()) return;
    const created = addNote({
      projectId: project.id,
      title: draftTitle.trim() || 'Nota sin título',
      content: draftContent,
      sourceType: 'note',
      isPinned: false,
    });
    setActiveNoteId(created.id);
    showNotice('Nota creada y guardada');
  };

  const handleApplyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    if (!draftTitle.trim()) {
      setDraftTitle(tpl.title);
    }
    setDraftContent((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${tpl.content}` : tpl.content));
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleInsertMarkdown = (snippet: string, cursorBack = 0) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftContent((prev) => `${prev}${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = draftContent.slice(0, start) + snippet + draftContent.slice(end);
    setDraftContent(next);
    setTimeout(() => {
      el.focus();
      const pos = start + snippet.length - cursorBack;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleImportFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    flushPendingSave();
    let importedCount = 0;
    let lastCreated: ProjectNote | null = null;

    for (const file of list) {
      if (!isSupportedMarkdownFile(file.name)) {
        showNotice(`"${file.name}" no es .md o .txt`);
        continue;
      }
      if (file.size > MAX_MARKDOWN_FILE_BYTES) {
        showNotice(`"${file.name}" supera el límite de 1 MB`);
        continue;
      }
      try {
        const text = await file.text();
        const title = deriveTitleFromFileName(file.name);
        const created = addNote({
          projectId: project.id,
          title,
          content: text,
          sourceType: 'markdown',
          fileName: file.name,
          isPinned: false,
        });
        lastCreated = created;
        importedCount++;
      } catch {
        showNotice(`No se pudo leer "${file.name}"`);
      }
    }

    if (lastCreated) {
      setActiveNoteId(lastCreated.id);
      setMobileShowEditor(true);
      if (importedCount === 1) {
        showNotice(`Archivo "${lastCreated.fileName}" añadido — puedes renombrarlo arriba`);
        setTimeout(() => {
          titleInputRef.current?.focus();
          titleInputRef.current?.select();
        }, 60);
      } else {
        showNotice(`${importedCount} archivos .md importados al proyecto`);
      }
    }
  };

  const handleTogglePin = () => {
    if (!activeNote) {
      const created = addNote({
        projectId: project.id,
        title: draftTitle.trim() || 'Nota importante',
        content: draftContent,
        sourceType: 'note',
        isPinned: true,
      });
      setActiveNoteId(created.id);
      showNotice('Nota fijada');
      return;
    }
    const nextPinned = !activeNote.isPinned;
    updateNote(activeNote.id, { isPinned: nextPinned });
    showNotice(nextPinned ? 'Nota fijada arriba' : 'Nota desfijada');
  };

  const handleDownloadMd = () => {
    const title = draftTitle.trim() || activeNote?.title || 'nota-proyecto';
    const blob = new Blob([draftContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slugifyNoteFileName(title);
    a.click();
    URL.revokeObjectURL(url);
    showNotice(`Descargado ${slugifyNoteFileName(title)}`);
  };

  const handleDeleteNote = (id: string) => {
    deleteNote(id);
    setConfirmDeleteId(null);
    if (activeNoteId === id) {
      const remaining = projectNotes.filter((n) => n.id !== id);
      setActiveNoteId(remaining[0]?.id || null);
      if (remaining.length === 0) {
        setDraftTitle('');
        setDraftContent('');
      }
    }
    showNotice('Nota eliminada');
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projectNotes;
    return projectNotes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.fileName && n.fileName.toLowerCase().includes(q))
    );
  }, [projectNotes, searchQuery]);

  const wordCount = useMemo(() => {
    const trimmed = draftContent.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [draftContent]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDraggingFile(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          if (e.dataTransfer.files?.length) {
            handleImportFiles(e.dataTransfer.files);
          }
        }}
        className="relative flex flex-col w-full max-w-5xl h-[92vh] sm:h-[85vh] rounded-t-3xl sm:rounded-2xl border border-[var(--border)] bg-[var(--background)] shadow-2xl overflow-hidden"
      >
        {/* Franja de color del proyecto */}
        <div className="h-1 w-full shrink-0" style={{ backgroundColor: project.color }} />

        {/* Overlay de Drag & Drop para archivos .md */}
        {isDraggingFile && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[var(--background)]/92 backdrop-blur-sm border-2 border-dashed border-[var(--foreground)] m-3 rounded-2xl pointer-events-none animate-fade-in">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)] mb-3">
              <FileCode2 className="h-7 w-7 text-[var(--foreground)]" />
            </div>
            <p className="text-sm font-semibold text-[var(--foreground)]">
              Suelta aquí tus archivos .md
            </p>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Se añadirán directamente a &quot;{project.name}&quot; y podrás nombrarlos como quieras
            </p>
          </div>
        )}

        {/* Cabecera superior de la ventana */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[var(--border)] bg-[var(--card)]/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {mobileShowEditor && (
              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  setMobileShowEditor(false);
                }}
                className="md:hidden flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Notas</span>
              </button>
            )}

            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: project.color }}
            />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--foreground)] truncate">
                Cuaderno de Proyecto · {project.name}
              </h3>
              <p className="text-[11px] text-[var(--muted-foreground)] hidden sm:block">
                Apunta decisiones clave, ideas o arrastra archivos <code className="font-mono">.md</code> para guardarlos aquí
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusNotice && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 animate-fade-in">
                <Check className="h-3 w-3" />
                <span>{statusNotice}</span>
              </span>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  handleImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
              title="Subir uno o varios archivos .md"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Importar .md</span>
              <span className="sm:hidden">.md</span>
            </button>

            <button
              type="button"
              onClick={handleCreateNewDraft}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--foreground)] px-3 py-1.5 text-xs font-semibold text-[var(--background)] hover:opacity-90 transition-default cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nueva Nota</span>
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] transition-default cursor-pointer"
              title="Cerrar ventana"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Cuerpo dividido: Explorador de notas + Editor/Visor */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Panel Izquierdo: Lista de notas y .md del proyecto */}
          <aside
            className={cn(
              'w-full md:w-72 border-r border-[var(--border)] bg-[var(--card)]/40 flex flex-col min-h-0 shrink-0',
              mobileShowEditor ? 'hidden md:flex' : 'flex'
            )}
          >
            <div className="p-3 border-b border-[var(--border)] space-y-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--muted-foreground)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar notas o .md..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-8 pr-3 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--foreground)]"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)] px-0.5">
                <span>{projectNotes.length} {projectNotes.length === 1 ? 'documento' : 'documentos'}</span>
                <span className="font-mono text-[10px] opacity-75">Arrastra .md</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {/* Indicador de borrador nuevo sin guardar */}
              {activeNoteId === null && (
                <div className="rounded-xl border border-[var(--foreground)] bg-[var(--background)] p-3 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{draftTitle.trim() || 'Nueva nota en curso...'}</span>
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-1 line-clamp-1">
                    {draftContent.trim() ? getNotePreviewSnippet(draftContent, 70) : 'Escribe a la derecha para crearla'}
                  </p>
                </div>
              )}

              {filteredNotes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 px-4 text-center text-[var(--muted-foreground)]">
                  <FileText className="h-7 w-7 opacity-35 mb-2" />
                  <p className="text-xs font-medium">
                    {searchQuery ? 'Sin resultados para tu búsqueda' : 'Aún no hay notas guardadas'}
                  </p>
                  <p className="text-[11px] opacity-75 mt-1">
                    Crea una nota o importa un archivo <code className="font-mono">.md</code>
                  </p>
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const isSelected = activeNoteId === note.id;
                  const isMd = note.sourceType === 'markdown';

                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => handleSelectNote(note)}
                      className={cn(
                        'w-full text-left rounded-xl border p-3 transition-default cursor-pointer group',
                        isSelected
                          ? 'border-[var(--foreground)] bg-[var(--background)] shadow-xs'
                          : 'border-transparent hover:border-[var(--border)] hover:bg-[var(--background)]/70'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isMd ? (
                            <FileCode2 className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 text-[var(--muted-foreground)] shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                            {note.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {note.isPinned && (
                            <Pin className="h-3 w-3 text-amber-500 fill-amber-500" />
                          )}
                          {isMd && (
                            <span className="rounded bg-blue-500/10 border border-blue-500/20 px-1 py-0.2 text-[9px] font-mono font-semibold text-blue-600 dark:text-blue-400">
                              .md
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-[var(--muted-foreground)] mt-1 line-clamp-2 leading-relaxed">
                        {getNotePreviewSnippet(note.content, 90)}
                      </p>

                      <div className="flex items-center justify-between mt-2 text-[10px] text-[var(--muted-foreground)]/80">
                        <span>
                          {format(new Date(note.updatedAt), 'd MMM, HH:mm', { locale: es })}
                        </span>
                        {note.fileName && (
                          <span className="font-mono truncate max-w-[110px]" title={note.fileName}>
                            {note.fileName}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Panel Derecho: Editor & Vista Previa Markdown */}
          <main
            className={cn(
              'flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--background)]',
              !mobileShowEditor ? 'hidden md:flex' : 'flex'
            )}
          >
            {/* Cabecera del documento: Nombre editable + acciones */}
            <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-[var(--border)] space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <input
                    ref={titleInputRef}
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Nombra esta nota o documento .md..."
                    className="w-full bg-transparent text-base sm:text-lg font-bold tracking-tight text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/60 outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--muted-foreground)]">
                    <span className="font-mono">{wordCount} palabras</span>
                    {activeNote?.fileName && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] text-blue-600 dark:text-blue-400">
                          <FileCode2 className="h-2.5 w-2.5" />
                          {activeNote.fileName}
                        </span>
                      </>
                    )}
                    {activeNote && (
                      <>
                        <span>•</span>
                        <span>
                          Actualizado {format(new Date(activeNote.updatedAt), "d 'de' MMM, HH:mm", { locale: es })}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Acciones de nota */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleTogglePin}
                    className={cn(
                      'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-default cursor-pointer',
                      activeNote?.isPinned
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)]'
                    )}
                    title={activeNote?.isPinned ? 'Quitar de fijadas' : 'Fijar como nota importante'}
                  >
                    <Pin className={cn('h-3.5 w-3.5', activeNote?.isPinned && 'fill-current')} />
                    <span className="hidden sm:inline">{activeNote?.isPinned ? 'Fijada' : 'Fijar'}</span>
                  </button>

                  {draftContent.trim() && (
                    <button
                      type="button"
                      onClick={handleDownloadMd}
                      className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                      title="Descargar como archivo .md"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {activeNote && (
                    confirmDeleteId === activeNote.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(activeNote.id)}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                        >
                          Borrar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[var(--border)] px-2 py-1.5 text-[11px] text-[var(--muted-foreground)] cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeNote.id)}
                        className="flex items-center justify-center rounded-lg border border-[var(--border)] p-1.5 text-[var(--muted-foreground)] hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/10 transition-default cursor-pointer"
                        title="Eliminar nota"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Barra de herramientas Markdown + Selector de Modo */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Botones rápidos de formato */}
                <div className="flex items-center gap-1 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => handleInsertMarkdown('\n## Título\n')}
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    title="Añadir subtítulo (##)"
                  >
                    <Heading2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertMarkdown('**texto**', 2)}
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    title="Negrita"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertMarkdown('\n- ')}
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    title="Lista de puntos"
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertMarkdown('\n- [ ] ')}
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    title="Checklist interactiva"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertMarkdown('\n> **Importante:** ')}
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    title="Destacado importante"
                  >
                    <Quote className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertMarkdown('\n```\n\n```\n', 5)}
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    title="Bloque de código"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Selector Editar / Dividido / Vista Previa */}
                <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('edit')}
                    className={cn(
                      'flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-default cursor-pointer',
                      viewMode === 'edit'
                        ? 'bg-[var(--foreground)] text-[var(--background)]'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    )}
                  >
                    <PencilLine className="h-3 w-3" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('split')}
                    className={cn(
                      'hidden sm:flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-default cursor-pointer',
                      viewMode === 'split'
                        ? 'bg-[var(--foreground)] text-[var(--background)]'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    )}
                  >
                    <Columns2 className="h-3 w-3" />
                    <span>Dividido</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={cn(
                      'flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-default cursor-pointer',
                      viewMode === 'preview'
                        ? 'bg-[var(--foreground)] text-[var(--background)]'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    )}
                  >
                    <Eye className="h-3 w-3" />
                    <span>Vista .md</span>
                  </button>
                </div>
              </div>

              {/* Plantillas rápidas cuando la nota está en blanco */}
              {!draftContent.trim() && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[var(--muted-foreground)] mr-1">
                    Plantillas rápidas:
                  </span>
                  {QUICK_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--accent)] transition-default cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Zona de Edición / Preview */}
            <div
              className={cn(
                'flex-1 min-h-0 grid',
                viewMode === 'split' ? 'grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]' : 'grid-cols-1'
              )}
            >
              {(viewMode === 'edit' || viewMode === 'split') && (
                <div className="flex flex-col min-h-0 h-full">
                  <textarea
                    ref={textareaRef}
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    placeholder={`Escribe aquí notas relevantes de "${project.name}"...\n\nSoporta Markdown: # Títulos, **negrita**, - [ ] checklists, > citas importantes o bloques \`\`\`código\`\`\`.\nTambién puedes arrastrar archivos .md directamente sobre esta ventana.`}
                    className="flex-1 w-full resize-none bg-transparent p-4 sm:p-5 text-xs sm:text-sm font-mono leading-relaxed text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/60 outline-none"
                  />
                </div>
              )}

              {(viewMode === 'preview' || viewMode === 'split') && (
                <div className="overflow-y-auto p-4 sm:p-5 bg-[var(--card)]/25 min-h-0">
                  <MarkdownViewer
                    content={draftContent}
                    onToggleTaskLine={(lineIndex) =>
                      setDraftContent((prev) => toggleMarkdownTaskLine(prev, lineIndex))
                    }
                  />
                </div>
              )}
            </div>

            {/* Footer contextual cuando es un borrador nuevo */}
            {activeNoteId === null && (
              <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-[var(--border)] bg-[var(--card)]/70 shrink-0">
                <span className="text-[11px] text-[var(--muted-foreground)]">
                  Ponle un nombre arriba y guarda esta nota en tu proyecto (también con Ctrl+S).
                </span>
                <button
                  type="button"
                  disabled={!draftTitle.trim() && !draftContent.trim()}
                  onClick={handleSaveNewNote}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--foreground)] px-4 py-2 text-xs font-semibold text-[var(--background)] hover:opacity-90 transition-default disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Guardar Nota</span>
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

