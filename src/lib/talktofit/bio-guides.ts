import { MathUtils, Vector3 } from 'three'
import type { BioSkinContext, LandmarkId } from './skin'
import {
  bioGuideProfiles,
  getBioGuideProfile,
  type BioAnchorSpec,
  type BioAngleAxisRef,
  type BioGuideProfile,
  type BioSegmentRef,
  type BioVectorKind,
} from './bio-guide-profiles.ts'

export { bioGuideProfiles, getBioGuideProfile }
export type {
  BioAnchorSpec,
  BioAngleAxisRef,
  BioAngleSpec,
  BioGuideLineSpec,
  BioGuideProfile,
  BioSegmentRef,
  BioVectorKind,
  BioVectorSpec,
  Vec3Tuple,
} from './bio-guide-profiles.ts'

export type BioTone = 'neutral' | 'drive' | 'gravity' | 'cable' | 'guide' | 'good' | 'warn'

export interface EvaluatedBioVector {
  id: string
  label: string
  kind: BioVectorKind
  tone: BioTone
  start: Vector3
  end: Vector3
  labelPos: Vector3
  showLabel: boolean
}

export interface EvaluatedBioAngle {
  id: string
  label: string
  /** Compact visible pill text (e.g. "53°", or "53° · 拉幅不足" in wrongForm). */
  text: string
  /** Full Chinese descriptive label for hover title and screen-reader aria-label (e.g. "右肘角 53°"). */
  ariaLabel: string
  degrees: number
  /** Active side when dynamically tracked ('L' | 'R'), otherwise undefined. */
  tone: BioTone
  vertex: Vector3
  dirA: Vector3
  dirB: Vector3
  lenA: number
  lenB: number
  radius: number
  labelPos: Vector3
}

export interface EvaluatedBioGuideLine {
  id: string
  start: Vector3
  end: Vector3
  tone: BioTone
  label?: string
  labelPos?: Vector3
}

export interface EvaluatedBioFrame {
  vectors: EvaluatedBioVector[]
  angles: EvaluatedBioAngle[]
  guides: EvaluatedBioGuideLine[]
}

export interface ProjectedBioLabel {
  id: string
  kind: 'angle' | 'vector' | 'guide'
  tone: BioTone
  text: string
  /** Optional full accessible/tooltip label when visible text is compacted (e.g. "右肘角 53°"). */
  ariaLabel?: string
  /** Screen-space X in CSS pixels relative to the canvas left edge. */
  x: number
  /** Screen-space Y in CSS pixels relative to the canvas top edge. */
  y: number
  /** Projected 3D anchor point before screen-space collision avoidance. */
  anchorX: number
  anchorY: number
  /** True when behind the camera or outside valid NDC depth. */
  clipped: boolean
}

export interface BioLabelBox {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface BioViewportBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

const EPS = 1e-6

function readPartEndpoint(
  ends: Float32Array | undefined,
  partIndex: number,
  end: 'a' | 'b' | 'mid',
  out: Vector3,
): boolean {
  if (!ends) return false
  const o = partIndex * 6
  if (o < 0 || o + 5 >= ends.length) return false
  if (end === 'a') {
    out.set(ends[o], ends[o + 1], ends[o + 2])
  } else if (end === 'b') {
    out.set(ends[o + 3], ends[o + 4], ends[o + 5])
  } else {
    out.set(
      (ends[o] + ends[o + 3]) * 0.5,
      (ends[o + 1] + ends[o + 4]) * 0.5,
      (ends[o + 2] + ends[o + 5]) * 0.5,
    )
  }
  return Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z)
}

function resolveMidfoot(lm: Readonly<Record<LandmarkId, Vector3>>, out: Vector3): Vector3 {
  const pts = [lm.ankleL, lm.ankleR, lm.toeL, lm.toeR].filter(Boolean)
  if (pts.length === 0) return out.set(0, 0, 0)
  out.set(0, 0, 0)
  for (const p of pts) out.add(p)
  out.divideScalar(pts.length)
  // Place vertical plumb base at floor/heel level
  const minY = Math.min(lm.heelL?.y ?? out.y, lm.heelR?.y ?? out.y, lm.ankleL?.y ?? out.y, lm.ankleR?.y ?? out.y)
  out.y = Math.max(0, minY)
  return out
}

export function resolveAnchor(
  spec: BioAnchorSpec,
  landmarks: Readonly<Record<LandmarkId, Vector3>>,
  context?: BioSkinContext,
): Vector3 {
  const lm = spec.fixed && context?.restLandmarks ? context.restLandmarks : landmarks
  const out = new Vector3()
  const at = spec.at

  if (at === 'bar') {
    if (context?.hasBar) {
      out.copy(context.bar)
    } else {
      const a = lm.gripL ?? lm.wristL
      const b = lm.gripR ?? lm.wristR
      if (a && b) out.addVectors(a, b).multiplyScalar(0.5)
    }
  } else if (at === 'midfoot') {
    resolveMidfoot(lm, out)
  } else if (typeof at === 'string') {
    const p = lm[at]
    if (p) out.copy(p)
  } else if ('partEnd' in at) {
    if (!readPartEndpoint(context?.ends, at.partEnd, at.end, out) && at.fallback) {
      const fb = resolveAnchor({ at: at.fallback }, lm, context)
      out.copy(fb)
    }
  } else {
    const [idA, idB] = at as readonly [LandmarkId, LandmarkId]
    const a = lm[idA]
    const b = lm[idB]
    if (a && b) out.addVectors(a, b).multiplyScalar(0.5)
  }

  if (spec.offset) {
    out.x += spec.offset[0]
    out.y += spec.offset[1]
    out.z += spec.offset[2]
  }
  return out
}

export function computeThreePointAngleDeg(a: Vector3, vertex: Vector3, c: Vector3): number {
  const u = a.clone().sub(vertex)
  const v = c.clone().sub(vertex)
  const ul = u.length()
  const vl = v.length()
  if (ul < EPS || vl < EPS) return 0
  u.divideScalar(ul)
  v.divideScalar(vl)
  return Math.round(MathUtils.radToDeg(Math.acos(MathUtils.clamp(u.dot(v), -1, 1))))
}

export function computeAxisAngleDeg(
  vertex: Vector3,
  target: Vector3,
  axis: readonly [number, number, number] | Vector3,
): number {
  const u = target.clone().sub(vertex)
  const ul = u.length()
  const ax = axis instanceof Vector3 ? axis.clone() : new Vector3(axis[0], axis[1], axis[2])
  const al = ax.length()
  if (ul < EPS || al < EPS) return 0
  u.divideScalar(ul)
  ax.divideScalar(al)
  return Math.round(MathUtils.radToDeg(Math.acos(MathUtils.clamp(u.dot(ax), -1, 1))))
}

function resolveAxisRef(
  ref: BioAngleAxisRef,
  landmarks: Readonly<Record<LandmarkId, Vector3>>,
  context?: BioSkinContext,
): Vector3 {
  if (typeof ref !== 'string') {
    return new Vector3(ref[0], ref[1], ref[2]).normalize()
  }
  const ch = context?.chestAxes
  const pel = context?.pelvisAxes
  const fallbackTrunkUp = () => {
    const u = landmarks.chest.clone().sub(landmarks.pelvis)
    return u.lengthSq() > EPS ? u.normalize() : new Vector3(0, 1, 0)
  }
  switch (ref) {
    case 'chestUp':
      return ch ? ch.y.clone() : fallbackTrunkUp()
    case 'chestDown':
      return ch ? ch.y.clone().negate() : fallbackTrunkUp().negate()
    case 'chestForward':
      return ch ? ch.z.clone() : new Vector3(0, 0, 1)
    case 'chestRight':
      return ch ? ch.x.clone() : new Vector3(1, 0, 0)
    case 'pelvisUp':
      return pel ? pel.y.clone() : fallbackTrunkUp()
    case 'pelvisForward':
      return pel ? pel.z.clone() : new Vector3(0, 0, 1)
    default:
      return new Vector3(0, 1, 0)
  }
}

function resolveSegmentRef(
  ref: BioSegmentRef,
  landmarks: Readonly<Record<LandmarkId, Vector3>>,
  context?: BioSkinContext,
): Vector3 {
  if (typeof ref !== 'string' && 'from' in ref) {
    const from = landmarks[ref.from]
    const to = landmarks[ref.to]
    if (!from || !to) return new Vector3(0, 1, 0)
    const v = to.clone().sub(from)
    return v.lengthSq() > EPS ? v.normalize() : new Vector3(0, 1, 0)
  }
  return resolveAxisRef(ref, landmarks, context)
}

/**
 * Pure 3D biomechanical evaluator: computes all force/motion arrows, live joint angle
 * sectors, and world-fixed alignment dashed lines from the current frame's 3D skeleton.
 */
export function evaluateBioGuides(
  profile: BioGuideProfile,
  landmarks: Readonly<Record<LandmarkId, Vector3>>,
  activeMistakeId: string | null = null,
  wrongForm = false,
  context?: BioSkinContext,
): EvaluatedBioFrame {
  const vectors: EvaluatedBioVector[] = []
  for (let vi = 0; vi < profile.vectors.length; vi++) {
    const spec = profile.vectors[vi]
    const start = resolveAnchor(spec.from, landmarks, context)
    const dir = new Vector3()
    let baseLabel = spec.label

    if (spec.phaseCue && context && context.frames > 1) {
      const ratio = (context.frame % context.frames) / context.frames
      const seg =
        spec.phaseCue.find((p) => ratio >= p.startRatio && ratio < p.endRatio) ??
        spec.phaseCue[spec.phaseCue.length - 1]
      dir.set(seg.direction[0], seg.direction[1], seg.direction[2])
      baseLabel = seg.label
    } else if ('partEnd' in spec.direction) {
      const a = new Vector3()
      const b = new Vector3()
      const okA = readPartEndpoint(context?.ends, spec.direction.partEnd, spec.direction.fromEnd, a)
      const okB = readPartEndpoint(context?.ends, spec.direction.partEnd, spec.direction.toEnd, b)
      if (okA && okB) {
        dir.subVectors(b, a)
      } else {
        const fb = spec.direction.fallback
        dir.set(fb[0], fb[1], fb[2])
      }
    } else if ('from' in spec.direction) {
      const fromPt = landmarks[spec.direction.from]
      const toPt = landmarks[spec.direction.to]
      if (fromPt && toPt) dir.subVectors(toPt, fromPt)
    } else {
      dir.set(spec.direction[0], spec.direction[1], spec.direction[2])
    }

    if (dir.lengthSq() < EPS) dir.set(0, 1, 0)
    else dir.normalize()

    const end = start.clone().addScaledVector(dir, spec.length)
    const perMistakeAlert = activeMistakeId ? spec.mistakeAlerts?.[activeMistakeId] : undefined
    const legacyAlerted = Boolean(activeMistakeId && spec.alertMistakes?.includes(activeMistakeId))
    const isAlerted = Boolean(perMistakeAlert || legacyAlerted)
    const tone: BioTone = isAlerted ? (wrongForm ? 'warn' : 'good') : spec.kind
    const alertText = perMistakeAlert ?? spec.alertLabel
    const label = isAlerted && wrongForm && alertText ? `${baseLabel} · ${alertText}` : baseLabel
    const labelPos = end.clone().addScaledVector(dir, 0.088)
    const showLabel = spec.showLabel ?? (vi === 0 || isAlerted)
    vectors.push({ id: spec.id, label, kind: spec.kind, tone, start, end, labelPos, showLabel })
  }

  const angles: EvaluatedBioAngle[] = []
  for (const spec of profile.angles) {
    let resolvedLabel = spec.label
    const vertexSpec: BioAnchorSpec = { at: spec.vertex, offset: spec.offset }

    const rawVertex = resolveAnchor({ at: vertexSpec.at }, landmarks, context)
    const vertex = resolveAnchor(vertexSpec, landmarks, context)
    const dirA = new Vector3()
    const dirB = new Vector3()
    let lenA = 0.26
    let lenB = 0.26
    let degrees = 0

    if (spec.kind === 'threePoint') {
      const a = landmarks[spec.a]
      const c = landmarks[spec.c]
      if (!a || !c) continue
      // Strictly follow the two real skeletal bones (vertex -> proximal, vertex -> distal)
      // so the angle rods and shaded fan always sit inside the true anatomical joint angle (180° = straight).
      dirA.subVectors(a, rawVertex)
      dirB.subVectors(c, rawVertex)
      lenA = Math.min(dirA.length() * 0.88, 0.38)
      lenB = Math.min(dirB.length() * 0.88, 0.38)
      degrees = computeThreePointAngleDeg(a, rawVertex, c)
    } else if (spec.kind === 'axis') {
      const target = landmarks[spec.target]
      if (!target) continue
      const ax = resolveAxisRef(spec.axis, landmarks, context)
      dirA.copy(ax)
      dirB.subVectors(target, rawVertex)
      lenA = 0.28
      lenB = MathUtils.clamp(dirB.length() * 0.85, 0.2, 0.38)
      degrees = computeAxisAngleDeg(rawVertex, target, ax)
    } else if (spec.kind === 'segmentAngle') {
      dirA.copy(resolveSegmentRef(spec.vecA, landmarks, context))
      dirB.copy(resolveSegmentRef(spec.vecB, landmarks, context))
      lenA = 0.28
      lenB = 0.28
      if (dirA.lengthSq() < EPS || dirB.lengthSq() < EPS) continue
      dirA.normalize()
      dirB.normalize()
      degrees = Math.round(MathUtils.radToDeg(Math.acos(MathUtils.clamp(dirA.dot(dirB), -1, 1))))
      if (spec.signedPitch && context) {
        const chY = context.chestAxes.y
        const chZ = context.chestAxes.z
        const fwdHoriz = new Vector3(chZ.x, 0, chZ.z)
        if (fwdHoriz.lengthSq() > EPS) {
          fwdHoriz.normalize()
          const signed = Math.round(MathUtils.radToDeg(Math.atan2(chY.dot(fwdHoriz), chY.y)))
          degrees = Math.abs(signed)
          if (signed <= -2) resolvedLabel = '躯干后仰'
          else if (signed >= 2) resolvedLabel = '躯干前倾'
          else resolvedLabel = '躯干竖直'
        }
      }
    } else {
      // planeAngle: project vecA and vecB onto plane orthogonal to planeNormal
      const normal = resolveAxisRef(spec.planeNormal, landmarks, context).normalize()
      const va = resolveSegmentRef(spec.vecA, landmarks, context)
      const vb = resolveSegmentRef(spec.vecB, landmarks, context)
      dirA.copy(va).addScaledVector(normal, -va.dot(normal))
      dirB.copy(vb).addScaledVector(normal, -vb.dot(normal))
      lenA = 0.26
      lenB = 0.26
      if (dirA.lengthSq() < EPS || dirB.lengthSq() < EPS) {
        degrees = 0
        dirA.copy(va).normalize()
        dirB.copy(dirA)
      } else {
        dirA.normalize()
        dirB.normalize()
        degrees = Math.round(MathUtils.radToDeg(Math.acos(MathUtils.clamp(dirA.dot(dirB), -1, 1))))
      }
    }

    if (dirA.lengthSq() < EPS || dirB.lengthSq() < EPS) continue
    dirA.normalize()
    dirB.normalize()

    const radius = Math.min(spec.radius ?? 0.16, Math.min(lenA, lenB) * 0.78)
    const bisector = dirA.clone().add(dirB)
    if (bisector.lengthSq() < 1e-4) {
      bisector.set(0.7, 0.15, 0.7).cross(dirA)
      if (bisector.lengthSq() < 1e-4) bisector.set(1, 0, 0)
    }
    bisector.normalize()

    const cue = activeMistakeId ? spec.mistakeCues?.[activeMistakeId] : undefined
    const tone: BioTone = cue ? (wrongForm ? 'warn' : 'good') : 'neutral'
    const fullLabel = `${resolvedLabel} ${degrees}°`
    const ariaLabel = cue && wrongForm ? `${fullLabel} · ${cue}` : fullLabel
    const text = cue && wrongForm ? `${degrees}° · ${cue}` : `${degrees}°`

    const push = radius * (spec.labelPush ?? 1.18)
    const labelPos = vertex.clone().addScaledVector(bisector, push)

    angles.push({
      id: spec.id,
      label: resolvedLabel,
      text,
      ariaLabel,
      degrees,
      tone,
      vertex,
      dirA,
      dirB,
      lenA,
      lenB,
      radius,
      labelPos,
    })
  }

  const guides: EvaluatedBioGuideLine[] = []
  for (const spec of profile.guides ?? []) {
    const start = resolveAnchor(spec.from, landmarks, context)
    let end: Vector3
    if ('direction' in spec.to) {
      const d = new Vector3(spec.to.direction[0], spec.to.direction[1], spec.to.direction[2])
      if (d.lengthSq() < EPS) d.set(0, 1, 0)
      else d.normalize()
      end = start.clone().addScaledVector(d, spec.to.length)
    } else {
      end = resolveAnchor(spec.to, landmarks, context)
    }
    const alertText = activeMistakeId ? spec.mistakeAlerts?.[activeMistakeId] : undefined
    const isAlerted = Boolean(alertText)
    const tone: BioTone = isAlerted ? (wrongForm ? 'warn' : 'good') : 'guide'
    const label =
      isAlerted && wrongForm && alertText
        ? spec.label
          ? `${spec.label} · ${alertText}`
          : alertText
        : spec.label
    const labelPos = label ? start.clone().lerp(end, 0.5).add(new Vector3(0, 0.08, 0)) : undefined
    guides.push({ id: spec.id, start, end, tone, label, labelPos })
  }

  return { vectors, angles, guides }
}

/**
 * Deterministic 2D screen-space layout solver for projected HUD pills.
 * Ensures zero bounding-box overlap between pills and strict clamping inside
 * the supplied viewport margins.
 */
export function layoutBioLabels(
  inputs: readonly BioLabelBox[],
  bounds: BioViewportBounds,
  gap = 6,
): BioLabelBox[] {
  const clampBox = (box: BioLabelBox) => {
    const halfW = box.width * 0.5
    const halfH = box.height * 0.5
    const minX = Math.min(bounds.minX + halfW, bounds.maxX - halfW)
    const maxX = Math.max(bounds.minX + halfW, bounds.maxX - halfW)
    const minY = Math.min(bounds.minY + halfH, bounds.maxY - halfH)
    const maxY = Math.max(bounds.minY + halfH, bounds.maxY - halfH)
    box.x = MathUtils.clamp(box.x, minX, maxX)
    box.y = MathUtils.clamp(box.y, minY, maxY)
  }

  const boxes = inputs.map((b) => ({ ...b }))
  for (const b of boxes) clampBox(b)

  for (let iter = 0; iter < 12; iter++) {
    let moved = false
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]
        const b = boxes[j]
        const reqX = (a.width + b.width) * 0.5 + gap
        const reqY = (a.height + b.height) * 0.5 + gap
        const dx = b.x - a.x
        const dy = b.y - a.y
        const overlapX = reqX - Math.abs(dx)
        const overlapY = reqY - Math.abs(dy)
        if (overlapX > 0 && overlapY > 0) {
          moved = true
          // Prefer vertical separation to keep horizontal alignment near the joint
          if (overlapY <= overlapX + 12) {
            const sign = dy === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dy)
            const shift = overlapY * 0.52 + 0.5
            a.y -= sign * shift
            b.y += sign * shift
          } else {
            const sign = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx)
            const shift = overlapX * 0.52 + 0.5
            a.x -= sign * shift
            b.x += sign * shift
          }
          clampBox(a)
          clampBox(b)
        }
      }
    }
    if (!moved) break
  }

  // Final strict vertical stack pass if tight mobile viewport still forced contact
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      const reqX = (a.width + b.width) * 0.5 + gap
      const reqY = (a.height + b.height) * 0.5 + gap
      if (Math.abs(b.x - a.x) < reqX && Math.abs(b.y - a.y) < reqY) {
        const below = a.y + reqY
        const above = a.y - reqY
        if (below + b.height * 0.5 <= bounds.maxY) b.y = below
        else if (above - b.height * 0.5 >= bounds.minY) b.y = above
        clampBox(b)
      }
    }
  }

  return boxes
}
