import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LIMITS, readLink } from '../../lib/board'
import { replay } from '../../lib/motion'

// The small box beside an element for its link, its comment or a picture's alternative text.
// Enter saves, Esc leaves it as it was; pressing anywhere else saves what can be saved.
// What is typed is kept and shown as text only.

const KINDS = {
  link: { title: 'Link', hint: 'Opens in a new tab.', placeholder: 'example.com' },
  comment: { title: 'Comment', hint: 'Enter saves, Shift + Enter starts a new line.', placeholder: 'Write a comment' },
  alt: { title: 'Alternative text', hint: 'Read out in place of the picture.', placeholder: 'What the picture shows' },
}
const EDGE = 8
const GAP = 10

export default function BoardPopover({ note, onSave, onClose }) {
  const { kind, rect } = note
  const { title, hint, placeholder } = KINDS[kind]
  const box = useRef(null)
  const field = useRef(null)
  const [value, setValue] = useState(note.value)
  const [bad, setBad] = useState(false)
  const Field = kind === 'comment' ? 'textarea' : 'input'

  // Under the element, above it when there is no room, and always whole on screen.
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = box.current
    const top = rect.bottom + GAP + h <= innerHeight - EDGE ? rect.bottom + GAP : rect.top - GAP - h
    box.current.style.left = `${Math.max(EDGE, Math.min(rect.left, innerWidth - EDGE - w))}px`
    box.current.style.top = `${Math.max(EDGE, Math.min(top, innerHeight - EDGE - h))}px`
    field.current.focus({ preventScroll: true })
    // A link is replaced by typing over it; a comment or a description is added to.
    if (kind === 'link') field.current.select()
    else field.current.setSelectionRange(field.current.value.length, field.current.value.length)
  }, [rect, kind])

  // false when what is typed cannot be kept (a link that is not a web address).
  function save(shown = true) {
    const next = kind === 'link' ? readLink(value) : value.trim()
    if (next === null) {
      setBad(true)
      if (shown) replay(box.current, 'shake')
      return false
    }
    onSave(next)
    return true
  }

  const latest = useRef(null)
  useEffect(() => {
    latest.current = () => save(false) || onClose(false)
  })
  useEffect(() => {
    const outside = (e) => !box.current.contains(e.target) && latest.current()
    const away = () => latest.current()
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('wheel', outside, { capture: true, passive: true })
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('wheel', outside, { capture: true })
      window.removeEventListener('resize', away)
    }
  }, [])

  function onKeyDown(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') onClose()
    else if (e.key === 'Enter' && !e.shiftKey && e.target === field.current) save()
    else return
    e.preventDefault()
  }

  return (
    <form
      ref={box}
      role="dialog"
      aria-label={title}
      className="board-panel board-popover"
      onKeyDown={onKeyDown}
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <label htmlFor="board-note" className="block text-sm font-medium">
        {title}
      </label>
      <Field
        ref={field}
        id="board-note"
        value={value}
        maxLength={note.max}
        rows={kind === 'comment' ? 3 : undefined}
        inputMode={kind === 'link' ? 'url' : undefined}
        autoComplete="off"
        spellCheck={kind !== 'link'}
        placeholder={placeholder}
        aria-invalid={bad || undefined}
        aria-describedby="board-note-hint"
        className="input mt-2 resize-none"
        onChange={(e) => {
          setValue(e.target.value)
          setBad(false)
        }}
      />
      <p id="board-note-hint" role={bad ? 'alert' : undefined} className={`mt-1.5 text-xs ${bad ? 'text-danger' : 'text-muted'}`}>
        {bad ? `Not a web address. Only http and https links of up to ${LIMITS.link} characters can be kept.` : hint}
      </p>
      <div className="mt-3 flex items-center gap-2">
        {note.value && (
          <button type="button" onClick={() => onSave('')} className="btn btn-danger">
            Remove
          </button>
        )}
        <span className="ml-auto" />
        <button type="button" onClick={() => onClose()} className="btn btn-ghost">
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          Save
        </button>
      </div>
    </form>
  )
}
