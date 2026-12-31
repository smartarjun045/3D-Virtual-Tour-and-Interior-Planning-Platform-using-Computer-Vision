import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const code = ts.transpileModule(readFileSync(new URL('../src/wallSegments.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
}).outputText
const { wallSegments } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const area = segments => segments.reduce((sum, s) => sum + s.width * s.height, 0)
assert.equal(area(wallSegments(10, 3, [])), 30)
assert.equal(area(wallSegments(10, 3, [{ center: 5, width: 2, bottom: 0, top: 2 }])), 26)
assert.equal(area(wallSegments(10, 3, [
  { center: 5, width: 2, bottom: 0, top: 2 },
  { center: 5, width: 2, bottom: 1, top: 3 }
])), 24)
assert.equal(area(wallSegments(10, 3, [{ center: 0, width: 2, bottom: 0, top: 2 }])), 28)
console.log('Wall geometry: solid wall, doorway, overlapping holes, edge-clipped opening passed.')
