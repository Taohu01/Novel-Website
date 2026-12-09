import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extensions'
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react'

// Rich text editor. `initialContent` is read once: remount with a new `key`
// to load different content. onChange receives (html, editor).
export default function RichEditor({
  initialContent = '',
  onChange,
  placeholder = 'Start writing…',
  variant = 'manuscript',
  editable = true,
  toolbar = true,
  autofocus = false,
  toolbarClassName = '',
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } }),
      Placeholder.configure({ placeholder }),
    ],
    content: initialContent,
    editable,
    autofocus: autofocus ? 'end' : false,
    editorProps: {
      attributes: {
        class: `manuscript ${variant === 'note' ? 'is-note' : ''} min-h-[50vh]`,
        spellcheck: 'true',
        'aria-label': placeholder,
      },
    },
    onUpdate: ({ editor }) => onChange?.(editor.getHTML(), editor),
  })

  return (
    <div>
      {toolbar && editable && editor && <Toolbar editor={editor} className={toolbarClassName} />}
      <EditorContent editor={editor} />
    </div>
  )
}

function Toolbar({ editor, className }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      quote: e.isActive('blockquote'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  })
  const chain = () => editor.chain().focus()

  const buttons = [
    { icon: Undo2, label: 'Undo (Ctrl+Z)', run: () => chain().undo().run(), disabled: !state.canUndo },
    { icon: Redo2, label: 'Redo (Ctrl+Shift+Z)', run: () => chain().redo().run(), disabled: !state.canRedo },
    'divider',
    { icon: Bold, label: 'Bold (Ctrl+B)', run: () => chain().toggleBold().run(), active: state.bold },
    { icon: Italic, label: 'Italic (Ctrl+I)', run: () => chain().toggleItalic().run(), active: state.italic },
    { icon: Underline, label: 'Underline (Ctrl+U)', run: () => chain().toggleUnderline().run(), active: state.underline },
    { icon: Strikethrough, label: 'Strikethrough', run: () => chain().toggleStrike().run(), active: state.strike },
    'divider',
    { icon: Heading2, label: 'Heading', run: () => chain().toggleHeading({ level: 2 }).run(), active: state.h2 },
    { icon: Heading3, label: 'Subheading', run: () => chain().toggleHeading({ level: 3 }).run(), active: state.h3 },
    { icon: Quote, label: 'Quote', run: () => chain().toggleBlockquote().run(), active: state.quote },
    { icon: List, label: 'Bullet list', run: () => chain().toggleBulletList().run(), active: state.bullet },
    { icon: ListOrdered, label: 'Numbered list', run: () => chain().toggleOrderedList().run(), active: state.ordered },
    { icon: Minus, label: 'Scene break', run: () => chain().setHorizontalRule().run() },
  ]

  return (
    <div role="toolbar" aria-label="Formatting" className={`flex flex-wrap items-center gap-0.5 ${className}`}>
      {buttons.map((b, i) =>
        b === 'divider' ? (
          <span key={i} className="mx-1 h-5 w-px bg-line" />
        ) : (
          <button
            key={b.label}
            type="button"
            title={b.label}
            aria-label={b.label}
            aria-pressed={b.active ?? undefined}
            disabled={b.disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={b.run}
            className={`btn-icon size-8 ${b.active ? 'bg-accent-soft text-accent' : ''}`}
          >
            <b.icon size={16} />
          </button>
        ),
      )}
    </div>
  )
}
