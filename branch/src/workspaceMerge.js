// Only used when a different tab has committed since this tab read its snapshot.
function equal(a, b) {
  return a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))
}

export function mergeWorkspaces(base, local, stored) {
  const byId = docs => new Map(docs.map(doc => [doc.id, doc]))
  const original = byId(base?.docs || [])
  const latest = byId(stored.docs)
  const desired = byId(local.docs)
  const docs = []
  function conflict() { throw new Error('其他标签页同时修改了相同内容，请导出本页改动后刷新。') }
  function mergeFields(before, incoming, current) {
    const merged = { ...current }
    for (const key of new Set([...Object.keys(before), ...Object.keys(incoming)])) {
      if (equal(before[key], incoming[key])) continue
      if (key === 'updatedAt') merged[key] = Math.max(incoming[key] || 0, current[key] || 0)
      else if (key === 'results') merged.results = mergeFields(before.results || {}, incoming.results || {}, current.results || {})
      else {
        if (!equal(current[key], before[key]) && !equal(current[key], incoming[key])) conflict()
        if (Object.hasOwn(incoming, key)) merged[key] = incoming[key]
        else delete merged[key]
      }
    }
    return merged
  }
  for (const item of local.docs) {
    const before = original.get(item.id)
    const current = latest.get(item.id)
    if (!before) {
      if (current && !equal(current, item)) conflict()
      docs.push(item)
    } else if (current) docs.push(mergeFields(before, item, current))
    else if (!equal(before, item)) conflict()
  }
  for (const item of stored.docs) {
    if (desired.has(item.id)) continue
    const before = original.get(item.id)
    if (!before) docs.push(item)
    else if (!equal(before, item)) conflict()
  }
  return { ...local, docs }
}
