import assert from 'node:assert/strict'
import test from 'node:test'
import { clone, demoWorkspace, makeNode, newId, countStatuses } from '../src/model.js'
import { compareTrees, initializeLinks, linkSnapshot, sourceNotice, syncTree } from '../src/planSync.js'
import { mergeWorkspaces } from '../src/workspaceMerge.js'

function setup() {
  const workspace = demoWorkspace()
  initializeLinks(workspace.docs)
  return workspace.docs
}

test('pull preserves all execution records across moves, renames, removals and additions', () => {
  const [library, plan] = setup()
  const before = clone(plan.results)
  const [login, search] = library.root.children
  const moved = login.children.splice(0, 1)[0]
  moved.title = '调整后的标题'
  search.children.push(moved)
  const removed = login.children.shift()
  const fresh = makeNode(removed.title)
  login.children.push(fresh)
  library.treeVersion = newId()
  assert.equal(sourceNotice(plan, library), '用例库有更新')
  assert.deepEqual(compareTrees(library.root, plan.root), { added: 1, updated: 1, removed: 1, count: 3 })
  syncTree(plan, library, 'pull')
  assert.deepEqual(plan.root, library.root)
  assert.notEqual(plan.root, library.root)
  assert.deepEqual(plan.results, before)
  assert.equal(plan.results[fresh.id], undefined)
  assert.equal(countStatuses(plan).failed, 0)
  assert.equal(sourceNotice(plan, library), '')
})

test('push notifies other linked snapshots and keeps results exclusive to each plan', () => {
  const [library, first] = setup()
  const second = clone(first)
  second.id = newId()
  second.results = { 'demo-case-2': 'passed' }
  linkSnapshot(second, library)
  const before = clone(first.results)
  const otherTree = clone(second.root)
  first.root.children.reverse()
  first.root.children[0].children[0].note = '补充验证步骤'
  first.treeVersion = newId()
  assert.equal(sourceNotice(first, library), '')
  syncTree(first, library, 'push')
  assert.deepEqual(first.results, before)
  assert.deepEqual(library.results, {})
  assert.deepEqual(second.root, otherTree)
  assert.equal(sourceNotice(second, library), '用例库有更新')
  assert.equal(sourceNotice(first, library), '')
  syncTree(second, library, 'pull')
  assert.deepEqual(second.results, { 'demo-case-2': 'passed' })
  assert.deepEqual(second.root, first.root)
  const version = library.treeVersion
  first.results['demo-case-2'] = 'blocked'
  syncTree(first, library, 'push')
  assert.equal(library.treeVersion, version)
  assert.equal(sourceNotice(second, library), '')
})

test('older divergent snapshots are marked for review without overwriting either side', () => {
  const docs = demoWorkspace().docs
  const [library, plan] = docs
  plan.root.title = '独立改动'
  const original = clone(plan.root)
  assert.equal(initializeLinks(docs), true)
  assert.equal(initializeLinks(docs), false)
  assert.equal(sourceNotice(plan, library), '与用例库有差异')
  assert.deepEqual(plan.root, original)
  assert.throws(() => syncTree(plan, { ...library, id: 'unrelated' }, 'push'))
  assert.throws(() => syncTree(plan, undefined, 'pull'))
})

test('concurrent content sync and execution updates preserve each result', () => {
  const base = { docs: setup() }
  const local = clone(base)
  const stored = clone(base)
  stored.docs[1].results['demo-case-2'] = 'passed'
  local.docs[0].root.children.reverse()
  local.docs[0].treeVersion = newId()
  syncTree(local.docs[1], local.docs[0], 'pull')
  const merged = mergeWorkspaces(base, local, stored)
  assert.deepEqual(merged.docs[1].results, stored.docs[1].results)
  assert.deepEqual(merged.docs[1].root, local.docs[0].root)
  stored.docs[1].root.title = '另一个标签页的导图'
  assert.throws(() => mergeWorkspaces(base, local, stored), /其他标签页/)
})
