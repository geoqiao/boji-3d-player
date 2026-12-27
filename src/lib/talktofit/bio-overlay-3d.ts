import * as THREE from 'three'
import {
  evaluateBioGuides,
  getBioGuideProfile,
  type BioGuideProfile,
  type BioTone,
  type ProjectedBioLabel,
} from './bio-guides'
import type { BioSkinContext, Skin } from './skin'

const TONE_COLORS: Record<BioTone, number> = {
  neutral: 0x0f766e, // Anatomical teal for calibrated joint-angle arcs
  drive: 0xd95f02,   // Warm coral-orange for human active motion / trajectory cues
  gravity: 0x2e5c8a, // Cool steel-blue for external gravity / load vectors
  cable: 0xb45309,   // Rich amber-gold for external cable / band tension vectors
  guide: 0x64748b,   // Neutral architectural slate for world-fixed reference guides
  good: 0x15803d,    // Forest emerald for verified good-form demonstration
  warn: 0xdc2626,    // Vivid crimson for mistake-form demonstration alert
}

const ARC_SEGMENTS = 28
const RIM_HALF_WIDTH = 0.005
const UP = new THREE.Vector3(0, 1, 0)

interface ArrowPoolItem {
  group: THREE.Group
  shaft: THREE.Mesh
  head: THREE.Mesh
  dot: THREE.Mesh
  material: THREE.MeshStandardMaterial
}

interface AnglePoolItem {
  group: THREE.Group
  fan: THREE.Mesh
  fanGeo: THREE.BufferGeometry
  fanMat: THREE.MeshBasicMaterial
  rim: THREE.Mesh
  rimGeo: THREE.BufferGeometry
  rimMat: THREE.MeshBasicMaterial
  rayA: THREE.Mesh
  rayB: THREE.Mesh
  rayMat: THREE.MeshBasicMaterial
  vertexDot: THREE.Mesh
  endDotA: THREE.Mesh
  endDotB: THREE.Mesh
  dotMat: THREE.MeshBasicMaterial
}

interface GuidePoolItem {
  line: THREE.Line
  geo: THREE.BufferGeometry
  mat: THREE.LineDashedMaterial
}

/**
 * Pure Three.js 3D biomechanical overlay layer (force arrows, live joint angle
 * sector fans + arcs, dashed alignment lines, and 2D projected HUD label anchors).
 * Pooled geometry with zero per-frame allocations.
 */
export class BioOverlay3D {
  readonly group = new THREE.Group()
  private enabled = false
  private profile: BioGuideProfile | null = null
  private readonly bioCtx: Partial<BioSkinContext> = {}
  private readonly arrows: ArrowPoolItem[] = []
  private readonly angles: AnglePoolItem[] = []
  private readonly guides: GuidePoolItem[] = []
  private readonly shaftGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 12)
  private readonly rayRodGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 1, 10)
  private readonly headGeo = new THREE.ConeGeometry(0.027, 0.076, 16)
  private readonly dotGeo = new THREE.SphereGeometry(0.013, 12, 10)
  private readonly tmpDir = new THREE.Vector3()
  private readonly tmpMid = new THREE.Vector3()
  private readonly tmpProj = new THREE.Vector3()
  private readonly tmpNormal = new THREE.Vector3()
  private readonly tmpOrtho = new THREE.Vector3()

  constructor() {
    this.group.visible = false
    this.group.renderOrder = 8
  }

  get active() {
    return this.enabled
  }

  setEnabled(next: boolean) {
    this.enabled = next
    if (!next) this.hideAll()
    this.group.visible = next && Boolean(this.profile)
  }

  setClip(clipId: string | null) {
    this.hideAll()
    this.profile = clipId ? getBioGuideProfile(clipId) : null
    this.group.visible = this.enabled && Boolean(this.profile)
  }

  update(
    skin: Skin | null,
    camera: THREE.Camera,
    viewport: { width: number; height: number; insetTop: number; insetBottom: number },
    activeMistakeId: string | null,
    wrongForm: boolean,
  ): ProjectedBioLabel[] {
    if (!this.enabled || !this.profile || !skin) {
      this.group.visible = false
      return []
    }
    this.group.visible = true

    const ctx = skin.computeBioContext(this.bioCtx)
    this.bioCtx.landmarks = ctx.landmarks
    this.bioCtx.pelvisAxes = ctx.pelvisAxes
    this.bioCtx.chestAxes = ctx.chestAxes
    this.bioCtx.bar = ctx.bar
    const frame = evaluateBioGuides(this.profile, ctx.landmarks, activeMistakeId, wrongForm, ctx)
    const labels: ProjectedBioLabel[] = []

    const maxInset = Math.max(0, viewport.height - 40)
    const bottom = Math.min(viewport.insetBottom, maxInset)
    const top = Math.min(viewport.insetTop, Math.max(0, maxInset - bottom))
    const visH = Math.max(40, viewport.height - top - bottom)

    const project = (
      worldPos: THREE.Vector3,
      anchorWorld: THREE.Vector3,
      id: string,
      kind: 'angle' | 'vector' | 'guide',
      tone: BioTone,
      text: string,
      ariaLabel?: string,
    ) => {
      if (viewport.width <= 0 || visH <= 0) return
      this.tmpProj.copy(worldPos).project(camera)
      const clipped = this.tmpProj.z < -1 || this.tmpProj.z > 1
      const x = (this.tmpProj.x * 0.5 + 0.5) * viewport.width
      const y = top + (1 - (this.tmpProj.y * 0.5 + 0.5)) * visH

      this.tmpProj.copy(anchorWorld).project(camera)
      const anchorX = (this.tmpProj.x * 0.5 + 0.5) * viewport.width
      const anchorY = top + (1 - (this.tmpProj.y * 0.5 + 0.5)) * visH

      labels.push({
        id,
        kind,
        tone,
        text,
        ...(ariaLabel ? { ariaLabel } : {}),
        x,
        y,
        anchorX,
        anchorY,
        clipped,
      })
    }

    // 1. Update 3D force arrows
    for (let i = 0; i < frame.vectors.length; i++) {
      const v = frame.vectors[i]
      const item = this.ensureArrow(i)
      item.group.visible = true
      item.material.color.setHex(TONE_COLORS[v.tone])

      this.tmpDir.subVectors(v.end, v.start)
      const totalLen = this.tmpDir.length()
      if (totalLen < 0.04) {
        item.group.visible = false
        continue
      }
      this.tmpDir.divideScalar(totalLen)
      const headLen = Math.min(0.072, totalLen * 0.36)
      const shaftLen = Math.max(0.01, totalLen - headLen)

      item.dot.position.copy(v.start)
      this.tmpMid.copy(v.start).addScaledVector(this.tmpDir, shaftLen * 0.5)
      item.shaft.position.copy(this.tmpMid)
      item.shaft.scale.set(1, shaftLen, 1)
      item.shaft.quaternion.setFromUnitVectors(UP, this.tmpDir)

      this.tmpMid.copy(v.start).addScaledVector(this.tmpDir, shaftLen + headLen * 0.5)
      item.head.position.copy(this.tmpMid)
      item.head.quaternion.setFromUnitVectors(UP, this.tmpDir)

      // Show pill when marked visible or alerted so distinct physical cues stay legible
      if (v.showLabel || v.tone === 'warn') {
        project(v.labelPos, v.end, `vec-${v.id}`, 'vector', v.tone, v.label)
      }
    }
    for (let i = frame.vectors.length; i < this.arrows.length; i++) {
      this.arrows[i].group.visible = false
    }

    // 2. Update 3D joint angle goniometers (2 volumetric skeletal reference rods + curved ribbon arc + translucent sector)
    for (let i = 0; i < frame.angles.length; i++) {
      const a = frame.angles[i]
      const item = this.ensureAngle(i)
      item.group.visible = true
      const hex = TONE_COLORS[a.tone]
      item.fanMat.color.setHex(hex)
      item.fanMat.opacity = a.tone === 'warn' ? 0.25 : 0.16
      item.rimMat.color.setHex(hex)
      item.rayMat.color.setHex(hex)
      item.dotMat.color.setHex(hex)
      item.vertexDot.position.copy(a.vertex)

      // Build orthonormal basis in the angle plane: (dirA, ortho)
      this.tmpNormal.crossVectors(a.dirA, a.dirB)
      if (this.tmpNormal.lengthSq() < 1e-6) {
        this.tmpNormal.set(0, 0, 1).cross(a.dirA)
        if (this.tmpNormal.lengthSq() < 1e-6) this.tmpNormal.set(1, 0, 0)
      }
      this.tmpNormal.normalize()
      this.tmpOrtho.crossVectors(this.tmpNormal, a.dirA).normalize()

      const rad = THREE.MathUtils.degToRad(Math.max(2, Math.min(178, a.degrees)))
      const innerR = Math.max(0.02, a.radius - RIM_HALF_WIDTH)
      const outerR = a.radius + RIM_HALF_WIDTH
      const fanPos = item.fanGeo.getAttribute('position') as THREE.BufferAttribute
      const rimPos = item.rimGeo.getAttribute('position') as THREE.BufferAttribute

      for (let s = 0; s < ARC_SEGMENTS; s++) {
        const t0 = (s / ARC_SEGMENTS) * rad
        const t1 = ((s + 1) / ARC_SEGMENTS) * rad
        const cos0 = Math.cos(t0)
        const sin0 = Math.sin(t0)
        const cos1 = Math.cos(t1)
        const sin1 = Math.sin(t1)

        const ux0 = a.dirA.x * cos0 + this.tmpOrtho.x * sin0
        const uy0 = a.dirA.y * cos0 + this.tmpOrtho.y * sin0
        const uz0 = a.dirA.z * cos0 + this.tmpOrtho.z * sin0
        const ux1 = a.dirA.x * cos1 + this.tmpOrtho.x * sin1
        const uy1 = a.dirA.y * cos1 + this.tmpOrtho.y * sin1
        const uz1 = a.dirA.z * cos1 + this.tmpOrtho.z * sin1

        const i0x = a.vertex.x + ux0 * innerR
        const i0y = a.vertex.y + uy0 * innerR
        const i0z = a.vertex.z + uz0 * innerR
        const i1x = a.vertex.x + ux1 * innerR
        const i1y = a.vertex.y + uy1 * innerR
        const i1z = a.vertex.z + uz1 * innerR

        const o0x = a.vertex.x + ux0 * outerR
        const o0y = a.vertex.y + uy0 * outerR
        const o0z = a.vertex.z + uz0 * outerR
        const o1x = a.vertex.x + ux1 * outerR
        const o1y = a.vertex.y + uy1 * outerR
        const o1z = a.vertex.z + uz1 * outerR

        // Translucent sector fan triangle
        const fvi = s * 3
        fanPos.setXYZ(fvi, a.vertex.x, a.vertex.y, a.vertex.z)
        fanPos.setXYZ(fvi + 1, i0x, i0y, i0z)
        fanPos.setXYZ(fvi + 2, i1x, i1y, i1z)

        // Crisp 3D curved ribbon arc (2 triangles per segment)
        const rvi = s * 6
        rimPos.setXYZ(rvi, i0x, i0y, i0z)
        rimPos.setXYZ(rvi + 1, o0x, o0y, o0z)
        rimPos.setXYZ(rvi + 2, o1x, o1y, o1z)
        rimPos.setXYZ(rvi + 3, i0x, i0y, i0z)
        rimPos.setXYZ(rvi + 4, o1x, o1y, o1z)
        rimPos.setXYZ(rvi + 5, i1x, i1y, i1z)
      }
      fanPos.needsUpdate = true
      rimPos.needsUpdate = true

      // Two crisp 3D skeletal reference rods + endpoint node spheres
      this.tmpMid.copy(a.vertex).addScaledVector(a.dirA, a.lenA * 0.5)
      item.rayA.position.copy(this.tmpMid)
      item.rayA.scale.set(1, a.lenA, 1)
      item.rayA.quaternion.setFromUnitVectors(UP, a.dirA)
      item.endDotA.position.copy(a.vertex).addScaledVector(a.dirA, a.lenA)

      this.tmpMid.copy(a.vertex).addScaledVector(a.dirB, a.lenB * 0.5)
      item.rayB.position.copy(this.tmpMid)
      item.rayB.scale.set(1, a.lenB, 1)
      item.rayB.quaternion.setFromUnitVectors(UP, a.dirB)
      item.endDotB.position.copy(a.vertex).addScaledVector(a.dirB, a.lenB)

      project(a.labelPos, a.vertex, `ang-${a.id}`, 'angle', a.tone, a.text, a.ariaLabel)
    }
    for (let i = frame.angles.length; i < this.angles.length; i++) {
      this.angles[i].group.visible = false
    }

    // 3. Update world-fixed dashed alignment reference guides
    for (let i = 0; i < frame.guides.length; i++) {
      const g = frame.guides[i]
      const item = this.ensureGuide(i)
      item.line.visible = true
      item.mat.color.setHex(TONE_COLORS[g.tone])
      item.mat.opacity = g.tone === 'warn' ? 0.85 : g.tone === 'good' ? 0.78 : 0.62
      const pos = item.geo.getAttribute('position') as THREE.BufferAttribute
      pos.setXYZ(0, g.start.x, g.start.y, g.start.z)
      pos.setXYZ(1, g.end.x, g.end.y, g.end.z)
      pos.needsUpdate = true
      item.line.computeLineDistances()
      if (g.label && g.labelPos) {
        project(g.labelPos, g.labelPos, `guide-${g.id}`, 'guide', g.tone, g.label)
      }
    }
    for (let i = frame.guides.length; i < this.guides.length; i++) {
      this.guides[i].line.visible = false
    }

    return labels
  }

  dispose() {
    this.shaftGeo.dispose()
    this.rayRodGeo.dispose()
    this.headGeo.dispose()
    this.dotGeo.dispose()
    for (const a of this.arrows) a.material.dispose()
    for (const ang of this.angles) {
      ang.fanGeo.dispose()
      ang.fanMat.dispose()
      ang.rimGeo.dispose()
      ang.rimMat.dispose()
      ang.rayMat.dispose()
      ang.dotMat.dispose()
    }
    for (const g of this.guides) {
      g.geo.dispose()
      g.mat.dispose()
    }
    this.arrows.length = 0
    this.angles.length = 0
    this.guides.length = 0
    this.group.clear()
  }

  private hideAll() {
    for (const a of this.arrows) a.group.visible = false
    for (const ang of this.angles) ang.group.visible = false
    for (const g of this.guides) g.line.visible = false
  }

  private ensureArrow(index: number): ArrowPoolItem {
    if (this.arrows[index]) return this.arrows[index]
    const group = new THREE.Group()
    const material = new THREE.MeshStandardMaterial({
      color: TONE_COLORS.drive,
      roughness: 0.35,
      metalness: 0.05,
      transparent: true,
      opacity: 0.94,
    })
    const shaft = new THREE.Mesh(this.shaftGeo, material)
    const head = new THREE.Mesh(this.headGeo, material)
    const dot = new THREE.Mesh(this.dotGeo, material)
    shaft.renderOrder = head.renderOrder = dot.renderOrder = 10
    group.add(shaft, head, dot)
    this.group.add(group)
    const item = { group, shaft, head, dot, material }
    this.arrows[index] = item
    return item
  }

  private ensureAngle(index: number): AnglePoolItem {
    if (this.angles[index]) return this.angles[index]
    const group = new THREE.Group()

    const fanGeo = new THREE.BufferGeometry()
    fanGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_SEGMENTS * 3 * 3), 3))
    const fanMat = new THREE.MeshBasicMaterial({
      color: TONE_COLORS.neutral,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
    const fan = new THREE.Mesh(fanGeo, fanMat)
    fan.frustumCulled = false
    fan.renderOrder = 18

    const rimGeo = new THREE.BufferGeometry()
    rimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_SEGMENTS * 6 * 3), 3))
    const rimMat = new THREE.MeshBasicMaterial({
      color: TONE_COLORS.neutral,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
    const rim = new THREE.Mesh(rimGeo, rimMat)
    rim.frustumCulled = false
    rim.renderOrder = 21

    const rayMat = new THREE.MeshBasicMaterial({
      color: TONE_COLORS.neutral,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
    })
    const rayA = new THREE.Mesh(this.rayRodGeo, rayMat)
    const rayB = new THREE.Mesh(this.rayRodGeo, rayMat)
    rayA.renderOrder = rayB.renderOrder = 20

    const dotMat = new THREE.MeshBasicMaterial({
      color: TONE_COLORS.neutral,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    })
    const vertexDot = new THREE.Mesh(this.dotGeo, dotMat)
    vertexDot.scale.setScalar(1.0)
    const endDotA = new THREE.Mesh(this.dotGeo, dotMat)
    endDotA.scale.setScalar(0.72)
    const endDotB = new THREE.Mesh(this.dotGeo, dotMat)
    endDotB.scale.setScalar(0.72)
    vertexDot.renderOrder = endDotA.renderOrder = endDotB.renderOrder = 22

    group.add(fan, rayA, rayB, rim, vertexDot, endDotA, endDotB)
    this.group.add(group)
    const item = {
      group,
      fan,
      fanGeo,
      fanMat,
      rim,
      rimGeo,
      rimMat,
      rayA,
      rayB,
      rayMat,
      vertexDot,
      endDotA,
      endDotB,
      dotMat,
    }
    this.angles[index] = item
    return item
  }

  private ensureGuide(index: number): GuidePoolItem {
    if (this.guides[index]) return this.guides[index]
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    const mat = new THREE.LineDashedMaterial({
      color: 0x57534e,
      dashSize: 0.036,
      gapSize: 0.024,
      transparent: true,
      opacity: 0.56,
    })
    const line = new THREE.Line(geo, mat)
    line.frustumCulled = false
    line.renderOrder = 7
    this.group.add(line)
    const item = { line, geo, mat }
    this.guides[index] = item
    return item
  }
}
