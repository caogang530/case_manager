import { clone, indexTree, newId } from './model.js'

// Only the tree is shared. Execution results belong to their individual plan.
export function compareTrees(from, to) {
  const incoming = indexTree(from)
  const existing = indexTree(to)
  let added = 0
  let updated = 0
  let removed = 0
  for (const [id, { node, parent }] of incoming) {
    const other = existing.get(id)
    if (!other) {
      added++
      continue
    }
    const previous = other.node
    const keys = new Set([...Object.keys(node), ...Object.keys(previous)])
    keys.delete('children')
    const differentField = [...keys].some(key => {
      const a = node[key], b = previous[key]
      return a !== b && (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.some((v, i) => v !== b[i]))
    })
    // An insertion/removal alone is already counted. Compare the order of shared children.
    const shared = node.children.filter(child => existing.get(child.id)?.parent?.id === id)
    const oldOrder = previous.children.filter(child => incoming.get(child.id)?.parent?.id === id)
    if (differentField || parent?.id !== other.parent?.id || shared.some((child, i) => child.id !== oldOrder[i]?.id)) updated++
  }
  for (const id of existing.keys()) if (!incoming.has(id)) removed++
  return { added, updated, removed, count: added + updated + removed }
}

export function linkSnapshot(plan, library) {
  library.treeVersion ??= `initial:${library.id}`
  plan.sourceId = library.id
  plan.sourceVersion = library.treeVersion
  plan.treeVersion = library.treeVersion
}

export function initializeLinks(documents) {
  const libraries = new Map(documents.filter(doc => doc.mode === 'library').map(doc => [doc.id, doc]))
  let changed = false
  for (const plan of documents) {
    const library = libraries.get(plan.sourceId)
    if (plan.mode !== 'plan' || !library || plan.sourceVersion !== undefined) continue
    const different = compareTrees(plan.root, library.root).count > 0
    linkSnapshot(plan, library)
    if (different) {
      // Older documents have no common revision to identify which side changed.
      plan.sourceVersion = null
      plan.treeVersion = `legacy:${plan.id}`
    }
    changed = true
  }
  return changed
}

export function sourceNotice(plan, library) {
  if (!library || plan.mode !== 'plan' || library.id !== plan.sourceId) return ''
  if (plan.sourceVersion === null) return '与用例库有差异'
  return plan.sourceVersion !== library.treeVersion ? '用例库有更新' : ''
}

export function syncTree(plan, library, direction) {
  if (plan?.mode !== 'plan' || library?.mode !== 'library' || plan.sourceId !== library.id) throw new Error('未找到关联用例库')
  if (!['push', 'pull'].includes(direction)) throw new Error('同步方向无效')
  const [from, to] = direction === 'push' ? [plan, library] : [library, plan]
  const different = compareTrees(from.root, to.root).count > 0
  if (different) {
    to.root = clone(from.root)
    to.updatedAt = Date.now()
  }
  // Keep the library revision for a no-op so other plans do not get false alerts.
  if (direction === 'push' && different) library.treeVersion = newId()
  linkSnapshot(plan, library)
}
