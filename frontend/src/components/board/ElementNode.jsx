import { Handle, NodeResizer, Position } from '@xyflow/react'
import { Link2, Lock, MessageSquare } from 'lucide-react'
import { memo, useContext, useLayoutEffect, useRef, useState } from 'react'
import { ELEMENT_NAME, isLink, LIMITS, MIN_SIZE, SIDES } from '../../lib/board'
import { BoardContext } from './context'

// One element on the board, as drawn in the small view on the page and in the full-screen editor.
// Text is always rendered as text: nothing typed on the board is ever read as HTML.

const POSITION = { t: Position.Top, r: Position.Right, b: Position.Bottom, l: Position.Left }
const HINT = { text: 'Text', frame: 'Frame' }

// The text of an element while it is being typed. `oneLine` is for a frame's title.
function Field({ el, oneLine }) {
  const editor = useContext(BoardContext)
  const ref = useRef(null)

  useLayoutEffect(() => {
    const field = ref.current
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }, [])

  // Text that no longer fits makes the element taller instead of being cut off.
  useLayoutEffect(() => {
    const body = ref.current.closest('.board-body')
    const over = body ? body.scrollHeight - body.clientHeight : 0
    if (over > 0) editor.grow(el.id, el.h + over)
  }, [editor, el.id, el.text, el.w, el.h, el.size])

  return (
    <textarea
      ref={ref}
      rows={1}
      value={el.text}
      maxLength={LIMITS.text}
      aria-label={`${ELEMENT_NAME[el.type]} text`}
      className="board-field nodrag nopan nowheel"
      onChange={(e) => editor.write(el.id, oneLine ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onBlur={editor.endEdit}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape' || (e.key === 'Enter' && (oneLine || e.ctrlKey || e.metaKey))) {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
    />
  )
}

function Words({ el, editing, oneLine }) {
  if (editing) return <Field el={el} oneLine={oneLine} />
  return <span className={`board-words ${el.text ? '' : 'is-hint'}`}>{el.text || HINT[el.type]}</span>
}

function Picture({ url, alt = '' }) {
  const [missing, setMissing] = useState(false)
  if (missing) return <div className="board-missing">Picture not found</div>
  return <img src={url} alt={alt} draggable={false} onError={() => setMissing(true)} />
}

function Inside({ el, editing }) {
  if (el.type === 'image') return <Picture url={el.url} alt={el.alt} />
  if (el.type === 'frame')
    return (
      <>
        <div className="board-fill" />
        <svg className="board-frame-edge" aria-hidden="true">
          <rect width="100%" height="100%" rx="10" />
        </svg>
        <div className={`board-frame-title ${editing ? 'nodrag' : ''}`}>
          <Words el={el} editing={editing} oneLine />
        </div>
      </>
    )
  return (
    <>
      {el.type === 'shape' &&
        (el.shape === 'diamond' ? (
          <svg className="board-fill" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon points="50,0 100,50 50,100 0,50" />
          </svg>
        ) : (
          <div className="board-fill" />
        ))}
      <div className="board-body">
        <Words el={el} editing={editing} />
      </div>
    </>
  )
}

// The small marks on an element's top edge: locked (shown while it is selected), a comment, a link.
// In the editor the comment opens and the link is followed; in the small view they are only pictures.
// The corner grips and connection dots stay on top of them (board.css).
function Badges({ el, editor }) {
  const link = isLink(el.link) ? el.link : null
  if (!el.locked && !el.comment && !link) return null
  return (
    <div className="board-badges nodrag nopan">
      {el.locked && (
        <span className="board-badge board-lock" role="img" aria-label="Locked" title="Locked">
          <Lock size={12} />
        </span>
      )}
      {el.comment &&
        (editor ? (
          <button type="button" className="board-badge" aria-label="Open the comment" title={el.comment} onClick={() => editor.note(el.id, 'comment')}>
            <MessageSquare size={12} />
          </button>
        ) : (
          <span className="board-badge">
            <MessageSquare size={12} />
          </span>
        ))}
      {link &&
        (editor ? (
          <a className="board-badge" href={link} target="_blank" rel="noopener noreferrer" draggable={false} aria-label={`Open the link: ${link}`} title={link}>
            <Link2 size={12} />
          </a>
        ) : (
          <span className="board-badge">
            <Link2 size={12} />
          </span>
        ))}
    </div>
  )
}

export default memo(function ElementNode({ data }) {
  const { el, editing, solo } = data
  const editor = useContext(BoardContext)
  return (
    <div className={`board-el board-${el.type}`} data-color={el.color} data-size={el.size} data-shape={el.shape} data-solo={solo ? '' : undefined}>
      <Inside el={el} editing={Boolean(editor) && editing} />
      <Badges el={el} editor={editor} />
      {editor && solo && !el.locked && (
        <NodeResizer
          minWidth={MIN_SIZE}
          minHeight={MIN_SIZE}
          maxWidth={LIMITS.maxSize}
          maxHeight={LIMITS.maxSize}
          keepAspectRatio={el.type === 'image'}
          onResizeEnd={editor.commit}
        />
      )}
      {SIDES.map((side) => (
        <Handle key={side} id={side} type="source" position={POSITION[side]} isConnectable={Boolean(editor)} />
      ))}
    </div>
  )
})
