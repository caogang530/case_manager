import { palette, projectTree } from './model.js'

const ROW_GAP = 14
const GROUP_GAP = 18
const COLUMN_GAP = 84
const HEIGHT = { root: 73, module: 42, case: 35 }
const ESTIMATED_WIDTH = { root: 158, module: 144, case: 200 }

export function mapLayout(tree, collapsed = new Set(), sizes = new Map()) {
  const entries = []
  const edges = []
  function measure(item, depth) {
    const kind = depth === 0 ? 'root' : item.node.kind
    const { width, height, reservedSpan = 0 } = sizes.get(item.node.id) || { width: ESTIMATED_WIDTH[kind], height: HEIGHT[kind] }
    const visible = depth && collapsed.has(item.node.id) ? [] : item.children
    const children = visible.map((child) => measure(child, depth + 1))
    const spacing = depth === 0 ? GROUP_GAP : 0
    const span = children.reduce((sum, child) => sum + child.span, 0) + Math.max(0, children.length - 1) * spacing
    return { ...item, children, kind, width, height, span: Math.max(reservedSpan, height + ROW_GAP, span), spacing }
  }
  const measured = measure(tree, 0)
  function place(item, x, top, depth, branch, parent = null) {
    const { kind, width, height } = item
    const color = item.node.color || (depth > 1 ? parent.color : palette[branch % palette.length])
    const entry = { node: item.node, parent, x, y: top + (item.span - height) / 2, width, height, depth, color, kind, span: item.span }
    entries.push(entry)
    if (parent) edges.push({ from: parent, to: entry })
    const childrenSpan = item.children.reduce((sum, child) => sum + child.span, 0) + Math.max(0, item.children.length - 1) * item.spacing
    let cursor = top + (item.span - childrenSpan) / 2
    item.children.forEach((child) => {
      place(child, x + width + COLUMN_GAP, cursor, depth + 1, depth ? branch : child.ordinal, entry)
      cursor += child.span + item.spacing
    })
  }
  place(measured, 0, 0, 0, 0)
  return { entries, edges, width: Math.max(...entries.map((entry) => entry.x + entry.width)), height: measured.span }
}

const insertionId = Symbol('insertion-preview')

export function mapInsertionPreview(root, collapsed, sizes, source, move) {
  const placeholder = { ...source.node, id: insertionId, children: [] }
  const children = [...move.parent.children]
  const sourceIndex = children.findIndex((node) => node.id === source.node.id)
  const position = move.sameParent && sourceIndex < move.position ? move.position + 1 : move.position
  children.splice(position, 0, placeholder)

  const expanded = new Set(collapsed)
  expanded.delete(move.parent.id)
  const measuredSizes = new Map(sizes)
  measuredSizes.set(insertionId, { width: source.width, height: source.height, reservedSpan: source.span })
  const tree = projectTree(root, null, new Map([[move.parent.id, children]]))
  const preview = mapLayout(tree, expanded, measuredSizes)
  const sourcePosition = preview.entries.find((entry) => entry.node.id === source.node.id)
  const insertion = preview.entries.find((entry) => entry.node.id === insertionId)
  const offsetX = source.x - sourcePosition.x
  const offsetY = source.y - sourcePosition.y
  for (const entry of preview.entries) {
    entry.x += offsetX
    entry.y += offsetY
  }
  return { entries: preview.entries.filter((entry) => entry !== insertion), edges: preview.edges, insertion }
}
