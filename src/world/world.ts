import * as THREE from 'three'
import type { Layout } from '../data'
import { farLand, groundMesh, rampartMesh, roadMesh, rockMesh } from './ground'
import { random } from './grid'
import { landmarkMeshes } from './landmarks3d'
import { lifeMeshes } from './life'
import { plantMeshes } from './plants'
import { Router } from './route'
import { seaMesh } from './sea'
import { Sky, type Time } from './sky'
import { buildTerrain } from './terrain'
import { makeMaterials } from './textures'
import { townMesh } from './town'

export type Quality = 'low' | 'medium' | 'high'
export const QUALITY = {
  low: { pixels: 1, shadow: 1024, plants: 0.45, people: 16 },
  medium: { pixels: 1.5, shadow: 2048, plants: 0.75, people: 32 },
  high: { pixels: 2, shadow: 4096, plants: 1, people: 46 },
} as const

export type World = Awaited<ReturnType<typeof buildWorld>>

/** Builds the whole scene in steps, handing the browser a frame between them so the loading bar moves. */
export async function buildWorld(layout: Layout, renderer: THREE.WebGLRenderer, quality: Quality, time: Time, onStep: (done: number, message: string) => void) {
  const q = QUALITY[quality]
  const scene = new THREE.Scene()
  const rnd = random(1663)
  let n = 0
  const step = async <T,>(message: string, work: () => T): Promise<T> => {
    onStep(n++ / 9, message)
    await new Promise((r) => setTimeout(r, 16))
    return work()
  }

  const materials = await step('Mixing limewash…', makeMaterials)
  const terrain = await step('Raising the peninsula…', () => buildTerrain(layout))
  const sky = new Sky(scene, renderer, time, q.shadow)
  scene.add(sky.group)
  scene.add(await step('Building the ramparts…', () => new THREE.Group().add(groundMesh(terrain, materials), rampartMesh(terrain, materials), farLand(layout, materials, rnd), rockMesh(terrain, materials, rnd))))
  const sea = seaMesh(terrain, sky)
  scene.add(sea.mesh)
  scene.add(await step('Laying the streets…', () => roadMesh(layout, terrain, materials)))
  scene.add(await step('Tiling 560 roofs…', () => townMesh(layout, terrain, materials)))
  const landmarks = await step('Lighting the lighthouse…', () => landmarkMeshes(terrain, materials))
  scene.add(landmarks.group)
  const router = await step('Finding the ways round…', () => new Router(terrain, layout))
  const plants = await step('Planting palms…', () => plantMeshes(layout, terrain, materials, rnd, q.plants))
  scene.add(plants.group)
  const life = await step('Opening the gates…', () => lifeMeshes(layout, terrain, materials, rnd, q.people))
  scene.add(life.group)
  onStep(1, 'Ready')

  let elapsed = 0
  return {
    scene, terrain, router, sky,
    update(dt: number, camera: THREE.Camera) {
      elapsed += dt
      sky.update(dt, elapsed)
      sea.update(elapsed)
      const night = sky.now.night
      materials.litWindows.emissiveIntensity = night * 1.25
      landmarks.update(elapsed, night)
      plants.update(elapsed)
      life.update(dt, elapsed, camera, night)
    },
  }
}
