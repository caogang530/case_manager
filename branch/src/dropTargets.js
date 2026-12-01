const SIDE_TOLERANCE_PX = 22
const END_TOLERANCE_PX = 20

function belongsToBranch(entry, id) {
  for (let ancestor = entry; ancestor; ancestor = ancestor.parent) {
    if (ancestor.node.id === id) return true
  }
  return false
}

export function siblingDropLanes(entries, sourceId, placeholder) {
  const groups = new Map()
  for (const entry of placeholder ? [...entries, placeholder] : entries) {
    const parent = entry.parent
    if (!parent || belongsToBranch(parent, sourceId)) continue
    if (!groups.has(parent.node.id)) groups.set(parent.node.id, [])
    groups.get(parent.node.id).push(entry)
  }
  return [...groups.values()].map((siblings) => siblings.sort((a, b) => a.y - b.y))
}

export function findGapTarget(lanes, x, y, scale, sourceId, placeholder, currentTarget) {
  const sideTolerance = SIDE_TOLERANCE_PX / scale
  const endTolerance = END_TOLERANCE_PX / scale
  let best = null

  for (const siblings of lanes) {
    for (let i = 0; i <= siblings.length; i++) {
      const above = siblings[i - 1]
      const below = siblings[i]
      const top = above ? above.y + above.height : below.y - endTolerance
      const bottom = below ? below.y : top + endTolerance
      if (y < top || y > bottom) continue

      const left = Math.min(above?.x ?? below.x, below?.x ?? above.x)
      const right = Math.max(above ? above.x + above.width : left, below ? below.x + below.width : left)
      const horizontalDistance = Math.max(left - x, x - right, 0)
      if (horizontalDistance > sideTolerance) continue

      const verticalDistance = Math.min(above ? y - top : Infinity, below ? bottom - y : Infinity)
      if (best && (horizontalDistance > best.horizontalDistance ||
        (horizontalDistance === best.horizontalDistance && verticalDistance >= best.verticalDistance))) continue

      // Both sides of the inserted card still refer to the same insertion slot.
      let target = null
      if (placeholder && (above === placeholder || below === placeholder)) target = currentTarget
      else if (below && below.node.id !== sourceId) target = { id: below.node.id, placement: 'before' }
      else if (above && above.node.id !== sourceId) target = { id: above.node.id, placement: 'after' }
      best = { horizontalDistance, verticalDistance, target }
    }
  }
  return best?.target ?? null
}
