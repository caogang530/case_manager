import { mergeWorkspaces } from './workspaceMerge.js'

function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('branch-workspace', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('state')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readWorkspace() {
  const db = await connect()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('state').objectStore('state').get('workspace')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function saveWorkspace(workspace, base, expectedRevision, syncGuard) {
  const db = await connect()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('state', 'readwrite')
      const store = transaction.objectStore('state')
      const read = store.get('workspace')
      let next
      let rebased = false
      read.onsuccess = () => {
        try {
          const stored = read.result
          const revision = stored?.storageRevision || 0
          rebased = revision !== expectedRevision && expectedRevision !== undefined
          if (rebased && syncGuard) {
            for (const id of syncGuard) {
              const prior = base?.docs.find(doc => doc.id === id)
              const current = stored?.docs.find(doc => doc.id === id)
              if (!prior || !current || current.treeVersion !== prior.treeVersion) {
                throw new Error('同步期间导图已在其他标签页更新，请刷新后重新确认同步。')
              }
            }
          }
          next = rebased && stored ? mergeWorkspaces(base, workspace, stored) : workspace
          next.storageRevision = revision + 1
          store.put(next, 'workspace')
        } catch (error) {
          reject(error)
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve({ workspace: next, rebased })
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}
