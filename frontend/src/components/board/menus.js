import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowDown,
  ArrowUp,
  BringToFront,
  Captions,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Layers,
  Link2,
  Lock,
  LockOpen,
  MessageSquare,
  Minus,
  MoveRight,
  PaintBucket,
  Paintbrush,
  Scan,
  SendToBack,
  Spline,
  SquareDashedMousePointer,
  StickyNote,
  Tag,
  Trash2,
} from 'lucide-react'
import { frameAround } from '../../lib/board'

// What the right-click menu offers (BoardMenu.jsx draws it). `act` is what the editor can do; every
// shortcut named here is one the editor answers to (onKeyDown in BoardEditor.jsx).

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
const RULE = { rule: true }

export const ARROW_CHOICES = [
  { value: 'none', label: 'No arrow head', icon: Minus },
  { value: 'end', label: 'Arrow at the end', icon: MoveRight },
  { value: 'both', label: 'Arrows at both ends', icon: Spline },
]

// One or several elements (connectors selected with them are deleted with them).
// `at` is where on the board the menu was opened; null from the keyboard.
export function elementMenu({ doc, els, cons, style, at, act }) {
  const one = els.length === 1 ? els[0] : null
  const fixed = els.every((e) => e.locked) // nothing here can be moved or changed
  const frame = one && frameAround(doc.elements, one)
  const line = (label, icon, how) => ({ label, icon, run: () => act.align(how) })
  return [
    { label: 'Copy', icon: Copy, keys: `${MOD}+C`, run: act.copy },
    one && { label: 'Copy style', icon: Paintbrush, keys: `${MOD}+Alt+C`, run: act.copyStyle, disabled: one.type === 'image' },
    { label: 'Paste', icon: ClipboardPaste, keys: `${MOD}+V`, run: () => act.paste(at) },
    style && { label: 'Paste style', icon: PaintBucket, keys: `${MOD}+Alt+V`, run: act.pasteStyle, disabled: fixed },
    { label: 'Duplicate', icon: CopyPlus, keys: `${MOD}+D`, run: act.duplicate },
    { label: 'Delete', icon: Trash2, keys: 'Del', run: act.remove, disabled: fixed && !cons.length, danger: true },
    RULE,
    {
      label: 'Layer',
      icon: Layers,
      disabled: fixed,
      items: [
        { label: 'Bring to front', icon: BringToFront, keys: `${MOD}+Alt+]`, run: () => act.stack('front') },
        { label: 'Bring forward', icon: ArrowUp, keys: `${MOD}+]`, run: () => act.stack('forward') },
        { label: 'Send backward', icon: ArrowDown, keys: `${MOD}+[`, run: () => act.stack('backward') },
        { label: 'Send to back', icon: SendToBack, keys: `${MOD}+Alt+[`, run: () => act.stack('back') },
      ],
    },
    {
      // The board has no page: one element is lined up within the frame it sits in.
      label: one ? 'Align in frame' : 'Align',
      icon: AlignCenterVertical,
      disabled: fixed || (one && !frame),
      hint: one && !frame && !fixed ? 'Not in a frame' : undefined,
      items: [
        line('Left', AlignStartVertical, 'left'),
        line('Centre', AlignCenterVertical, 'centre'),
        line('Right', AlignEndVertical, 'right'),
        line('Top', AlignStartHorizontal, 'top'),
        line('Middle', AlignCenterHorizontal, 'middle'),
        line('Bottom', AlignEndHorizontal, 'bottom'),
        ...(els.length > 2
          ? [RULE, line('Distribute horizontally', AlignHorizontalSpaceAround, 'across'), line('Distribute vertically', AlignVerticalSpaceAround, 'down')]
          : []),
      ],
    },
    RULE,
    one && { label: one.comment ? 'Edit comment' : 'Comment', icon: MessageSquare, keys: `${MOD}+Alt+N`, run: () => act.note('comment') },
    { label: fixed ? 'Unlock' : 'Lock', icon: fixed ? LockOpen : Lock, keys: 'Alt+Shift+L', run: act.lock },
    one && { label: one.link ? 'Edit link' : 'Add link', icon: Link2, keys: `${MOD}+K`, run: () => act.note('link'), disabled: fixed },
    one?.type === 'image' && { label: 'Alternative text', icon: Captions, run: () => act.note('alt'), disabled: fixed },
  ].filter(Boolean)
}

export function connectorMenu({ cons, act }) {
  const arrow = cons.every((c) => c.arrow === cons[0].arrow) ? cons[0].arrow : null
  return [
    ...ARROW_CHOICES.map(({ value, label, icon }) => ({ label, icon, checked: arrow === value, run: () => act.arrow(value) })),
    RULE,
    cons.length === 1 && { label: cons[0].label ? 'Edit label' : 'Add label', icon: Tag, run: act.label },
    { label: 'Delete', icon: Trash2, keys: 'Del', run: act.remove, danger: true },
  ].filter(Boolean)
}

export function boardMenu({ doc, at, act }) {
  const empty = doc.elements.length === 0
  return [
    { label: 'Paste', icon: ClipboardPaste, keys: `${MOD}+V`, run: () => act.paste(at) },
    { label: 'Add sticky note', icon: StickyNote, run: () => act.sticky(at) },
    RULE,
    { label: 'Select all', icon: SquareDashedMousePointer, keys: `${MOD}+A`, run: act.selectAll, disabled: empty },
    { label: 'Fit everything on screen', icon: Scan, run: act.fit, disabled: empty },
  ]
}
