import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { Box3, Texture, Vector3 } from 'three'

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  const { segments, clearPath } = await server.ssrLoadModule('/src/interior.ts')
  const { recognizeFloorPlanWithAi } = await server.ssrLoadModule(
    '/src/floorPlanAiRecognizer.ts',
  )
  const { furnish } = await server.ssrLoadModule('/src/furnish.ts')
  const source = await readFile(
    new URL('./metric-plan.json', import.meta.url),
    'utf8',
  )
  const { rawBlueprint } = await recognizeFloorPlanWithAi({
    name: 'home.json',
    text: async () => source,
  })
  assert.equal(rawBlueprint.rooms.length, 2)
  const walls = segments(rawBlueprint)
  assert.equal(walls[4].holes[0].at, 2)
  assert.equal(walls[0].holes[0].door, false)
  assert.equal(walls[0].holes[0].at, 7)
  const diagonal = segments({
    walls: [{ start: [0, 0], end: [3, 4] }],
    doors: [{ position: [1.5, 2] }],
  })
  assert.equal(diagonal[0].holes[0].at, 2.5)
  const obstacle = { x: 0, z: 0, w: 4, d: 0.2, cos: 0.6, sin: 0.8 }
  assert.equal(clearPath(0.6, 0.8, [obstacle]), false)
  assert.equal(clearPath(-0.8, 0.6, [obstacle]), true)
  const size = (style) =>
    new Box3()
      .setFromObject(
        furnish(
          { category: 'bed', name: 'Bed' },
          { style },
          new Texture(),
          new Texture(),
        ),
      )
      .getSize(new Vector3())
  assert(size('King').x > size('Single').x)
  assert(size('Canopy').y > size('Queen').y)
  await assert.rejects(
    recognizeFloorPlanWithAi({ name: 'bad.json', text: async () => '{}' }),
    /complete floor plan/,
  )
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () =>
      new Response('{"detail":"Recognition unavailable"}', { status: 503 })
    await assert.rejects(
      recognizeFloorPlanWithAi(new Blob(['plan'])),
      /Recognition unavailable/,
    )
  } finally {
    globalThis.fetch = original
  }
  console.log('Interior geometry, variants, and import checks passed.')
} finally {
  await server.close()
}
