import type { Editor } from '@tiptap/react';
import {
  Bold,
  Code,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Underline,
  Undo2,
} from 'lucide-react';

interface EditorToolbarProps {
  editor: Editor | null;
  readOnly: boolean;
}

export function EditorToolbar({ editor, readOnly }: EditorToolbarProps) {
  if (!editor) return null;

  const currentHeading = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
      ? 'h2'
      : editor.isActive('heading', { level: 3 })
        ? 'h3'
        : 'paragraph';

  function handleBlockTypeChange(value: string) {
    if (!editor || readOnly) return;
    if (value === 'paragraph') {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = Number(value.replace('h', '')) as 1 | 2 | 3;
      editor.chain().focus().toggleHeading({ level }).run();
    }
  }

  function ToolbarBtn({
    active,
    disabled,
    onClick,
    title,
    children,
  }: {
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) {
    return (
      <button
        type="button"
        disabled={readOnly || disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        title={title}
        aria-label={title}
        aria-pressed={active}
        className={`flex h-8 w-8 items-center justify-center rounded-md text-sm transition ${
          active
            ? 'bg-blue-100 text-blue-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        } disabled:cursor-not-allowed disabled:opacity-40`}
      >
        {children}
      </button>
    );
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-4 py-1.5">
      <ToolbarBtn
        title="Undo (Ctrl/Cmd+Z)"
        disabled={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Redo (Ctrl/Cmd+Shift+Z)"
        disabled={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" />
      </ToolbarBtn>

      <div className="mx-1 h-5 w-px bg-slate-200" />

      <select
        value={currentHeading}
        disabled={readOnly}
        onChange={(e) => handleBlockTypeChange(e.target.value)}
        aria-label="Text style"
        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-blue-500 disabled:opacity-50"
      >
        <option value="paragraph">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>

      <div className="mx-1 h-5 w-px bg-slate-200" />

      <ToolbarBtn
        title="Bold (Ctrl/Cmd+B)"
        active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Italic (Ctrl/Cmd+I)"
        active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Underline (Ctrl/Cmd+U)"
        active={editor.isActive('underline')}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Inline Code"
        active={editor.isActive('code')}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <Code className="h-4 w-4" />
      </ToolbarBtn>

      <div className="mx-1 h-5 w-px bg-slate-200" />

      <ToolbarBtn
        title="Bulleted list"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Numbered list"
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Blockquote"
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="h-4 w-4" />
      </ToolbarBtn>

      <div className="mx-1 h-5 w-px bg-slate-200" />

      <ToolbarBtn
        title="Clear formatting"
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
      >
        <RemoveFormatting className="h-4 w-4" />
      </ToolbarBtn>
    </div>
  );
}
