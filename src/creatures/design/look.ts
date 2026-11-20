import * as THREE from 'three'

/**
 * Light on a creature beyond its colour: a rim, camouflage, a contact shadow.
 *
 * - **Rim** — a little warm sky light where the surface turns away from the
 *   eye (a Fresnel term, strength × (1 − n·v)^2.5), so a creature separates
 *   from foliage of its own value. Contrast assist more than doubles it.
 * - **Camouflage** — the surface colour drawn toward a ground tone by
 *   `amount`, after the vertex colours: the body and its pale face both move,
 *   so the face's contrast softens too. A multiply on `material.color` could
 *   only darken; this is a lerp.
 * - **Contact shadow** — a soft dark ellipse under the feet. The sun's
 *   shadow of something a metre tall, at the game's distance, is a few
 *   pixels.
 *
 * One set of uniforms per creature, shared by all its materials, so a frame
 * sets three values, not one per mesh.
 */

export type Look = {
  rim: { value: number }
  camo: { value: number }
  tone: { value: THREE.Color }
}

export const RIM = { normal: 0.3, assist: 0.7 }
const RIM_COLOUR = new THREE.Color('#fff4dc')

export function newLook(): Look {
  return { rim: { value: RIM.normal }, camo: { value: 0 }, tone: { value: new THREE.Color('#6f8f58') } }
}

/** Patches a standard material with the creature's rim and camouflage. */
export function withLook(m: THREE.MeshStandardMaterial, look: Look): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = look.rim
    shader.uniforms.uCamo = look.camo
    shader.uniforms.uTone = look.tone
    shader.uniforms.uRimColour = { value: RIM_COLOUR }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform float uCamo;\nuniform vec3 uTone;\nuniform vec3 uRimColour;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uTone, uCamo);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float facing = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
          totalEmissiveRadiance += uRimColour * uRim * pow(facing, 2.5);
        }`,
      )
  }
  m.customProgramCacheKey = () => 'design-creature-look'
  return m
}

let shadowTexture: THREE.Texture | null = null
function contactShadowTexture(): THREE.Texture {
  if (shadowTexture) return shadowTexture
  if (typeof document === 'undefined') {
    shadowTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 110]), 1, 1)
    shadowTexture.needsUpdate = true
    return shadowTexture
  }
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(18,22,14,1)')
  grad.addColorStop(0.45, 'rgba(18,22,14,0.6)')
  grad.addColorStop(1, 'rgba(18,22,14,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  shadowTexture = new THREE.CanvasTexture(canvas)
  return shadowTexture
}

/** A soft shadow under a creature `width` across; its own material, so it can fade. */
export function contactShadow(width: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const mat = new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const m = new THREE.Mesh(geo, mat)
  m.scale.set(width * 1.15, 1, width * 0.95)
  m.position.y = 0.012
  m.renderOrder = 1
  m.raycast = () => {}
  return m
}
