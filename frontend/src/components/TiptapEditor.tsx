import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';

interface TiptapEditorProps {
  topicId: string;
  initialHtml: string;
  externalRevision?: number;
  onSave: (html: string) => Promise<void>;
  onCreateFlashcard: () => void;
}

export function TiptapEditor({ topicId, initialHtml, externalRevision = 0, onSave, onCreateFlashcard }: TiptapEditorProps) {
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTopicRef = useRef(topicId);
  const lastRevisionRef = useRef(externalRevision);

  const editor = useEditor({
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: 'Escreva suas anotações em Markdown ou rich-text...',
      }),
    ],
    content: initialHtml,
    onUpdate: ({ editor: ed }) => {
      setSaveState('saving');
      if (timerRef.current) clearTimeout(timerRef.current);
      const html = ed.getHTML();
      timerRef.current = setTimeout(async () => {
        await onSave(html);
        setSaveState('saved');
      }, 650);
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (lastTopicRef.current !== topicId || lastRevisionRef.current !== externalRevision) {
      lastTopicRef.current = topicId;
      lastRevisionRef.current = externalRevision;
      editor.commands.setContent(initialHtml, false);
      setSaveState('saved');
    }
  }, [editor, topicId, initialHtml, externalRevision]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!editor) return null;

  return (
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
      <div className="h-11 px-4 sm:px-5 border-b ax-hairline flex items-center justify-between gap-2 text-xs shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`h-7 px-2.5 rounded-full transition-colors ${
              editor.isActive('heading', { level: 2 }) ? 'ax-nav-link is-active' : 'ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)]'
            }`}
          >
            Subtítulo
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            className={`h-7 px-2.5 rounded-full transition-colors ${
              editor.isActive('codeBlock') ? 'ax-nav-link is-active' : 'ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)]'
            }`}
          >
            Código
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={`h-7 px-2.5 rounded-full transition-colors ${
              editor.isActive('blockquote') ? 'ax-nav-link is-active' : 'ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)]'
            }`}
          >
            Citação
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={`h-7 px-2.5 rounded-full transition-colors ${
              editor.isActive('taskList') ? 'ax-nav-link is-active' : 'ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)]'
            }`}
          >
            Checklist
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono-code text-[11px] ax-text-faint hidden sm:inline">
            {saveState === 'saving' ? 'Salvando...' : 'Salvo'}
          </span>
          <button type="button" onClick={onCreateFlashcard} className="ax-pill-ghost h-7 px-3 text-xs whitespace-nowrap">
            + Flashcard
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 sm:px-8 md:px-14 py-7">
        <div className="tiptap-wrap max-w-[660px] mx-auto">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
