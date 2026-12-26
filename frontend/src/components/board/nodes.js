import { MarkerType } from '@xyflow/react'
import { ELEMENT_NAME, LIMITS } from '../../lib/board'
import ElementNode from './ElementNode'

// The board's elements and connectors as the graph library wants them.

export const nodeTypes = { el: ElementNode }

// Frames lie under everything else; within each group the order on the board is the order in the list.
export function toNode(el, index, { selected = false, editing = false, solo = false } = {}) {
  const name = (el.type === 'image' ? el.alt : el.text) || ''
  return {
    id: el.id,
    type: 'el',
    position: { x: el.x, y: el.y },
    width: el.w,
    height: el.h,
    zIndex: el.type === 'frame' ? index : index + LIMITS.elements,
    selected,
    draggable: !editing && !el.locked,
    data: { el, editing, solo },
    ariaLabel: `${ELEMENT_NAME[el.type]}${name && `: ${name.slice(0, 80)}`}${el.locked ? ', locked' : ''}`,
    // A frame is only held by its title and its edge (board.css), so what lies inside it can be clicked.
    ...(el.type === 'frame' ? { style: { pointerEvents: 'none' } } : {}),
  }
}

// The library draws again only the nodes whose object changed, so an element that did not change keeps its node.
const drawn = new WeakMap()

export function editorNode(el, index, selected, editing, solo) {
  const old = drawn.get(el)
  if (old && old.index === index && old.selected === selected && old.editing === editing && old.solo === solo) return old.node
  const node = toNode(el, index, { selected, editing, solo })
  drawn.set(el, { index, selected, editing, solo, node })
  return node
}

const HEAD = { type: MarkerType.ArrowClosed, width: 16, height: 16 }
const HEAD_SELECTED = { ...HEAD, color: 'var(--color-accent)' }

export function toEdge(c, selected = false) {
  const head = selected ? HEAD_SELECTED : HEAD
  return {
    id: c.id,
    source: c.from,
    target: c.to,
    sourceHandle: c.fromSide,
    targetHandle: c.toSide,
    label: c.label || undefined,
    markerEnd: c.arrow === 'none' ? undefined : head,
    markerStart: c.arrow === 'both' ? head : undefined,
    selected,
    interactionWidth: 28,
    labelBgPadding: [6, 3],
    labelBgBorderRadius: 6,
    ariaLabel: c.label ? `Connector: ${c.label}` : 'Connector',
  }
}
