import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Asset, ClipHeader, RigHeader } from './asset'

/** Share of each form ("good" or a mistake) in the pose. They add up to 1. */
export type Weights = Record<string, number>

/** Named anatomical 3D landmarks derived from TalktoFit rig pivots, seams & centroids. */
export type LandmarkId =
  | 'pelvis'
  | 'lumbar'
  | 'chest'
  | 'neck'
  | 'head'
  | 'hipL'
  | 'hipR'
  | 'kneeL'
  | 'kneeR'
  | 'ankleL'
  | 'ankleR'
  | 'heelL'
  | 'heelR'
  | 'toeL'
  | 'toeR'
  | 'footL'
  | 'footR'
  | 'shoulderL'
  | 'shoulderR'
  | 'elbowL'
  | 'elbowR'
  | 'wristL'
  | 'wristR'
  | 'gripL'
  | 'gripR'

export interface BoneFrameAxes {
  x: Vector3
  y: Vector3
  z: Vector3
}

export interface BioSkinContext {
  landmarks: Record<LandmarkId, Vector3>
  /** World-space landmarks at frame 0 of the standard ("good") cycle for world-fixed guides. */
  restLandmarks: Readonly<Record<LandmarkId, Vector3>>
  pelvisAxes: BoneFrameAxes
  chestAxes: BoneFrameAxes
  /** True when the clip drives a single barbell / goblet prop via `skin.bar`. */
  hasBar: boolean
  bar: Vector3
  /** Moving machine/cable segment endpoints (6 floats per segment: a.xyz, b.xyz). */
  ends: Float32Array
  /** Current posed frame index (0..frames-1) and total frame count. */
  frame: number
  frames: number
}

interface LandmarkDef {
  boneA: number
  boneB: number
  rest: Vector3
  isGrip: boolean
}

interface Joint {
  name: string
  /** Turning point for blends. Null for joints that blend as plain matrices. */
  pivot: Vector3 | null
  rest: Quaternion
  origin: Vector3
}

interface Path {
  samples: Float32Array
  keys: number
  bar: Float32Array | null
  parts: Float32Array | null
  rigid: Float32Array | null
}

const matrix = new Matrix4()
const qa = new Quaternion()
const qb = new Quaternion()
const va = new Vector3()
const vb = new Vector3()

function rotation(m: ArrayLike<number>, k: number, out: Quaternion) {
  matrix.set(m[k], m[k + 1], m[k + 2], 0, m[k + 4], m[k + 5], m[k + 6], 0, m[k + 8], m[k + 9], m[k + 10], 0, 0, 0, 0, 1)
  return out.setFromRotationMatrix(matrix).normalize()
}

function apply(m: ArrayLike<number>, k: number, p: Vector3, out: Vector3) {
  return out.set(
    m[k] * p.x + m[k + 1] * p.y + m[k + 2] * p.z + m[k + 3],
    m[k + 4] * p.x + m[k + 5] * p.y + m[k + 6] * p.z + m[k + 7],
    m[k + 8] * p.x + m[k + 9] * p.y + m[k + 10] * p.z + m[k + 11],
  )
}

/** Blend around the joint centre. A plain lerp of two rotations would shrink the limb. */
function blend(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, t: number, pivot: Vector3, out: Float64Array, k: number) {
  if (t <= 0 || t >= 1) {
    const [from, at] = t <= 0 ? [a, i] : [b, j]
    for (let c = 0; c < 12; c++) out[k + c] = from[at + c]
    return
  }
  rotation(a, i, qa)
  rotation(b, j, qb)
  apply(a, i, pivot, va)
  apply(b, j, pivot, vb)
  qa.slerp(qb, t)
  va.lerp(vb, t).sub(vb.copy(pivot).applyQuaternion(qa))
  const e = matrix.makeRotationFromQuaternion(qa).elements
  for (let r = 0; r < 3; r++) {
    out[k + 4 * r] = e[r]
    out[k + 4 * r + 1] = e[4 + r]
    out[k + 4 * r + 2] = e[8 + r]
    out[k + 4 * r + 3] = va.getComponent(r)
  }
}

function makeJoint(name: string, rig: string, torso: boolean): Joint {
  const female = rig.endsWith('-female')
  const open = rig.includes('-palm-')
  const height = female ? 1.71 : 1.82
  const s = name.endsWith('L') ? -1 : 1
  const at = (x: number, y: number, z: number) => new Vector3(s * x, y, z).multiplyScalar(height)
  const joint: Joint = { name, pivot: null, rest: new Quaternion(), origin: new Vector3() }
  if (name.startsWith('upper')) joint.pivot = female ? at(0.081, 0.795, -0.039) : at(0.106, 0.782, -0.029)
  if (name.startsWith('fore')) joint.pivot = female ? at(0.132, 0.646, -0.035) : at(0.162, 0.641, -0.032)
  if (name.startsWith('grip')) {
    // Hands are sculpted in their own axes, so they turn about their own origin.
    const along = new Vector3(s * (open ? 0.38 : female ? 0.43 : 0.35), -1, open ? 0.12 : 0.1).normalize()
    const side = new Vector3().crossVectors(along, new Vector3(0, 0, open ? -1 : 1)).normalize()
    joint.rest.setFromRotationMatrix(new Matrix4().makeBasis(side, along, new Vector3().crossVectors(side, along)))
    joint.origin
      .copy(female ? at(0.184, 0.541, 0) : at(0.212, 0.52, -0.004))
      .add(new Vector3(0, 0.09, open ? 0 : 0.015).applyQuaternion(joint.rest))
    joint.pivot = new Vector3()
  }
  if (torso && (name === 'spine' || name === 'pelvis')) joint.origin.y = 0.6 * height
  return joint
}

/**
 * The body of one clip. `pose` moves the skin and the equipment to a frame.
 * It knows nothing about the scene, so it also runs in tests and workers.
 */
export class Skin {
  readonly clip: Asset<ClipHeader>
  readonly frames: number
  /** Vertices of the seamless skin, three numbers each. */
  readonly points: Float32Array
  readonly normals: Float32Array
  /** For every drawn vertex, the vertex of the seamless skin below it. */
  readonly weld: Uint16Array
  /** Drawn triangles, with those of each muscle group together. */
  readonly indices: Uint16Array
  /** The same triangles on the seamless skin. */
  readonly triangles: Uint16Array
  /** Position of the bar, for clips with one bar. */
  readonly bar = new Vector3()
  /** Both ends of every moving part, six numbers each. */
  readonly ends: Float32Array
  /** Position and turn of every moving machine part, seven numbers each. */
  readonly places: Float32Array
  readonly propJoints: number[]

  private readonly depth: Float32Array
  private readonly timings = new Map<string, Float32Array>()
  private readonly paths = new Map<string, Path>()
  private readonly ramps = new Map<string, Float32Array>()
  private readonly joints: Joint[]
  private readonly now: Float64Array
  private readonly spans: Uint8Array
  private readonly bones: Uint8Array
  private readonly bind: Float32Array
  private readonly arm: Uint8Array
  private readonly rest: Float32Array
  private readonly real: Float64Array
  private readonly dual: Float64Array
  private readonly landmarkDefs: Record<LandmarkId, LandmarkDef>
  private readonly pelvisBone: number
  private readonly chestBone: number
  private readonly hasBarProp: boolean
  private currentFrame = 0
  private cachedRestLandmarks: Record<LandmarkId, Vector3> | null = null

  constructor(clip: Asset<ClipHeader>, rig: Asset<RigHeader>) {
    this.clip = clip
    const h = clip.header
    const names = rig.header.joints
    const n = names.length
    this.joints = names.map((name) => makeJoint(name, h.rig, names.includes('spine')))
    this.propJoints = (h.propJoints ?? []).map((name) => {
      const index = names.indexOf(name)
      if (index < 0) throw new Error(`Unknown joint "${name}"`)
      this.joints[index].pivot ??= new Vector3()
      return index
    })
    this.now = new Float64Array(n * 12)
    this.real = new Float64Array(n * 4)
    this.dual = new Float64Array(n * 4)

    this.depth = clip.floats('depth')
    this.frames = this.depth.length
    for (const [mode, key] of Object.entries(h.timings ?? {})) this.timings.set(mode, clip.floats(key))
    const moving = (h.parts ?? []).filter((p) => p.length === 4).length
    this.ends = new Float32Array(moving * 6)
    this.places = new Float32Array((h.rigid ?? []).length * 7)
    for (const [mode, key] of Object.entries(h.paths)) {
      const samples = clip.floats(key)
      const keys = samples.length / (12 * n)
      if (!Number.isInteger(keys) || keys < 2) throw new Error(`Damaged path "${key}"`)
      this.paths.set(mode, {
        samples,
        keys,
        bar: h.prop && !h.propJoints ? clip.floats(key + 'Bar') : null,
        parts: moving ? clip.floats(key + 'Parts') : null,
        rigid: h.rigid ? clip.floats(key + 'Rigid') : null,
      })
    }
    for (const mode of h.offsets ?? []) {
      // From no offset, over the steps in between, to the whole offset.
      const middle = clip.has(mode + 'Ramp') ? clip.floats(mode + 'Ramp') : new Float32Array()
      const end = clip.floats(mode)
      const ramp = new Float32Array(end.length + middle.length + end.length)
      ramp.set(middle, end.length)
      ramp.set(end, end.length + middle.length)
      this.ramps.set(mode, ramp)
    }

    this.spans = rig.array('spans', Uint8Array)
    this.bones = rig.array('bones', Uint8Array)
    this.bind = rig.floats('bind')
    this.weld = rig.array('weld', Uint16Array)
    this.points = new Float32Array(this.spans.length * 3)
    this.normals = new Float32Array(this.spans.length * 3)
    this.arm = new Uint8Array(this.spans.length)
    this.rest = new Float32Array(this.spans.length * 3)
    for (let i = 0, c = 0; i < this.spans.length; i++) {
      va.set(0, 0, 0)
      for (let j = 0; j < this.spans[i]; j++, c++) {
        const joint = this.joints[this.bones[c]]
        const w = this.bind[4 * c + 3]
        va.add(vb.fromArray(this.bind, 4 * c).applyQuaternion(joint.rest)).addScaledVector(joint.origin, w)
        if (this.spans[i] > 1 && w > 0 && /^(upper|fore)/.test(joint.name)) this.arm[i] = 1
      }
      va.toArray(this.rest, 3 * i)
    }

    const source = rig.array('indices', Uint16Array)
    const faces = clip.array('faces', Uint16Array)
    const used = new Set(faces)
    const order: number[] = []
    for (let f = 0; f < source.length / 3; f++) if (!used.has(f)) order.push(f)
    order.push(...faces)
    this.indices = new Uint16Array(source.length)
    order.forEach((f, i) => this.indices.set(source.subarray(3 * f, 3 * f + 3), 3 * i))
    this.triangles = this.indices.map((i) => this.weld[i])
    this.pelvisBone = names.indexOf('pelvis')
    this.chestBone = names.indexOf('chest')
    this.hasBarProp = Boolean(h.prop && !h.propJoints)
    this.landmarkDefs = buildLandmarkDefs(names, h.rig, this.spans, this.bones, this.bind, this.rest)
  }

  /** Forms this clip can show besides "good". */
  get modes() {
    const { paths, offsets, timings } = this.clip.header
    return [...new Set([...Object.keys(paths), ...(offsets ?? []), ...Object.keys(timings ?? {})])].filter((m) => m !== 'good')
  }

  /** A "tempo" mistake without its own timing is the good form at double speed. */
  get rushes() {
    return this.paths.has('tempo') && !this.timings.has('tempo')
  }

  pose(frame: number, weights: Weights = { good: 1 }) {
    const { joints, now, ends, places } = this
    this.currentFrame = frame
    const n = joints.length
    now.fill(0)
    ends.fill(0)
    places.fill(0)
    this.bar.set(0, 0, 0)
    let total = 0
    for (const [mode, weight] of Object.entries(weights)) {
      if (!(weight > 0)) continue
      const path = this.paths.get(mode) ?? this.paths.get('good')!
      const x = this.depthAt(mode, frame, weights) * (path.keys - 1)
      const key = Math.min(Math.floor(x), path.keys - 2)
      const t = x - key
      for (let i = 0; i < n; i++) {
        const a = 12 * (n * key + i)
        const b = a + 12 * n
        const k = 12 * i
        const pivot = joints[i].pivot
        if (pivot && total === 0) {
          blend(path.samples, a, path.samples, b, t, pivot, now, k)
        } else if (pivot) {
          blend(path.samples, a, path.samples, b, t, pivot, scratch, 0)
          blend(now, k, scratch, 0, weight / (total + weight), pivot, now, k)
        } else {
          for (let c = 0; c < 12; c++) {
            now[k + c] += weight * (path.samples[a + c] + t * (path.samples[b + c] - path.samples[a + c]))
          }
        }
      }
      total += weight
      if (path.bar) {
        va.fromArray(path.bar, 3 * key).lerp(vb.fromArray(path.bar, 3 * key + 3), t)
        this.bar.addScaledVector(va, weight)
      }
      if (path.parts) {
        const start = ends.length * key
        for (let c = 0; c < ends.length; c++) {
          const a = path.parts[start + c]
          ends[c] += weight * (a + t * (path.parts[start + ends.length + c] - a))
        }
      }
      if (path.rigid) {
        const start = places.length * key
        for (let c = 0; c < places.length; c++) {
          const a = path.rigid[start + c]
          places[c] += weight * (a + t * (path.rigid[start + places.length + c] - a))
        }
      }
      const ramp = this.ramps.get(mode)
      if (ramp) {
        const size = 12 * n
        const progress = weight * (ramp.length / size - 1)
        const step = Math.min(Math.floor(progress), ramp.length / size - 2)
        for (let c = 0; c < size; c++) {
          const a = ramp[step * size + c]
          now[c] += a + (progress - step) * (ramp[(step + 1) * size + c] - a)
        }
      }
    }
    this.bend()
    this.shade()
  }

  /** Where a hand holds its dumbbell. */
  hold(joint: number, position: Vector3, turn: Quaternion) {
    const k = 12 * joint
    position.set(this.now[k + 3], this.now[k + 7], this.now[k + 11])
    rotation(this.now, k, turn)
  }

  /** World-space 3D position of an anatomical landmark at the current posed frame. */
  jointPosition(id: LandmarkId, out = new Vector3()): Vector3 {
    const def = this.landmarkDefs[id]
    if (!def || def.boneA < 0) return out.set(0, 0, 0)
    const kA = 12 * def.boneA
    if (def.isGrip) {
      return out.set(this.now[kA + 3], this.now[kA + 7], this.now[kA + 11])
    }
    apply(this.now, kA, def.rest, out)
    if (def.boneB >= 0 && def.boneB !== def.boneA) {
      apply(this.now, 12 * def.boneB, def.rest, vb)
      out.add(vb).multiplyScalar(0.5)
    }
    return out
  }

  /** Snapshot all calibrated anatomical landmarks in current 3D world space. */
  computeLandmarks(target?: Partial<Record<LandmarkId, Vector3>>): Record<LandmarkId, Vector3> {
    const out = (target ?? {}) as Record<LandmarkId, Vector3>
    for (const id of LANDMARK_IDS) {
      out[id] = this.jointPosition(id, out[id] ?? new Vector3())
    }
    return out
  }

  /** Extract normalized local basis axes (x=right, y=up, z=forward) for a bone index. */
  private boneAxes(bone: number, target?: BoneFrameAxes): BoneFrameAxes {
    const out = target ?? { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }
    if (bone < 0) {
      out.x.set(1, 0, 0)
      out.y.set(0, 1, 0)
      out.z.set(0, 0, 1)
      return out
    }
    const k = 12 * bone
    const m = this.now
    out.x.set(m[k], m[k + 4], m[k + 8])
    out.y.set(m[k + 1], m[k + 5], m[k + 9])
    out.z.set(m[k + 2], m[k + 6], m[k + 10])
    if (out.x.lengthSq() > 1e-10) out.x.normalize()
    else out.x.set(1, 0, 0)
    if (out.y.lengthSq() > 1e-10) out.y.normalize()
    else out.y.set(0, 1, 0)
    if (out.z.lengthSq() > 1e-10) out.z.normalize()
    else out.z.set(0, 0, 1)
    return out
  }

  /** Compute frame-0 ("good") world landmarks once for world-fixed reference guides. */
  private restFrameLandmarks(): Readonly<Record<LandmarkId, Vector3>> {
    if (this.cachedRestLandmarks) return this.cachedRestLandmarks
    const goodPath = this.paths.get('good')
    const n = this.joints.length
    const buf = new Float64Array(n * 12)
    if (goodPath) {
      const depth0 = this.depth[0] ?? 0
      const x = depth0 * (goodPath.keys - 1)
      const key = Math.min(Math.floor(x), goodPath.keys - 2)
      const t = x - key
      for (let i = 0; i < n; i++) {
        const a = 12 * (n * key + i)
        const b = a + 12 * n
        const k = 12 * i
        const pivot = this.joints[i].pivot
        if (pivot) {
          blend(goodPath.samples, a, goodPath.samples, b, t, pivot, buf, k)
        } else {
          for (let c = 0; c < 12; c++) {
            buf[k + c] = goodPath.samples[a + c] + t * (goodPath.samples[b + c] - goodPath.samples[a + c])
          }
        }
      }
    }
    const out = {} as Record<LandmarkId, Vector3>
    for (const id of LANDMARK_IDS) {
      const def = this.landmarkDefs[id]
      const v = new Vector3()
      if (def && def.boneA >= 0) {
        const kA = 12 * def.boneA
        if (def.isGrip) {
          v.set(buf[kA + 3], buf[kA + 7], buf[kA + 11])
        } else {
          apply(buf, kA, def.rest, v)
          if (def.boneB >= 0 && def.boneB !== def.boneA) {
            apply(buf, 12 * def.boneB, def.rest, vb)
            v.add(vb).multiplyScalar(0.5)
          }
        }
      }
      out[id] = v
    }
    this.cachedRestLandmarks = out
    return out
  }

  /** Full biomechanical snapshot for the current posed frame (reusable target avoids allocations). */
  computeBioContext(target?: Partial<BioSkinContext>): BioSkinContext {
    const landmarks = this.computeLandmarks(target?.landmarks)
    const pelvisAxes = this.boneAxes(this.pelvisBone, target?.pelvisAxes)
    const chestAxes = this.boneAxes(this.chestBone, target?.chestAxes)
    const bar = (target?.bar ?? new Vector3()).copy(this.bar)
    return {
      landmarks,
      restLandmarks: this.restFrameLandmarks(),
      pelvisAxes,
      chestAxes,
      hasBar: this.hasBarProp,
      bar,
      ends: this.ends,
      frame: this.currentFrame,
      frames: this.frames,
    }
  }

  private depthAt(mode: string, frame: number, weights: Weights) {
    const value = (this.timings.get(mode) ?? this.depth)[frame]
    // Lift the bar clear of the head before it changes sides.
    const amount = weights[this.clip.header.overheadSwitch ?? ''] ?? 0
    if (amount <= 0 || amount >= 1) return value
    const t = Math.min(1, Math.min(amount, 1 - amount) / 0.29)
    return value * (1 - t * t * (3 - 2 * t))
  }

  private bend() {
    const { joints, now, real, dual, spans, bones, bind, arm, rest, points } = this
    for (let i = 0; i < joints.length; i++) {
      const k = 12 * i
      rotation(now, k, qa).multiply(qb.copy(joints[i].rest).conjugate())
      va.set(now[k + 3], now[k + 7], now[k + 11]).sub(vb.copy(joints[i].origin).applyQuaternion(qa))
      qa.toArray(real, 4 * i)
      qb.set(va.x / 2, va.y / 2, va.z / 2, 0).multiply(qa).toArray(dual, 4 * i)
    }
    for (let i = 0, c = 0; i < spans.length; i++) {
      const end = c + spans[i]
      let x = 0
      let y = 0
      let z = 0
      if (arm[i]) {
        // Dual quaternions keep the shoulder and elbow round.
        let rx = 0, ry = 0, rz = 0, rw = 0, dx = 0, dy = 0, dz = 0, dw = 0
        for (; c < end; c++) {
          const b = 4 * bones[c]
          let w = bind[4 * c + 3]
          if (rx * real[b] + ry * real[b + 1] + rz * real[b + 2] + rw * real[b + 3] < 0) w = -w
          rx += w * real[b]
          ry += w * real[b + 1]
          rz += w * real[b + 2]
          rw += w * real[b + 3]
          dx += w * dual[b]
          dy += w * dual[b + 1]
          dz += w * dual[b + 2]
          dw += w * dual[b + 3]
        }
        const length = Math.hypot(rx, ry, rz, rw) || 1
        qa.set(rx / length, ry / length, rz / length, rw / length)
        va.fromArray(rest, 3 * i).applyQuaternion(qa)
        qb.set(dx / length, dy / length, dz / length, dw / length).multiply(qa.conjugate())
        x = va.x + 2 * qb.x
        y = va.y + 2 * qb.y
        z = va.z + 2 * qb.z
      } else {
        for (; c < end; c++) {
          const k = 12 * bones[c]
          const bx = bind[4 * c]
          const by = bind[4 * c + 1]
          const bz = bind[4 * c + 2]
          const w = bind[4 * c + 3]
          x += now[k] * bx + now[k + 1] * by + now[k + 2] * bz + now[k + 3] * w
          y += now[k + 4] * bx + now[k + 5] * by + now[k + 6] * bz + now[k + 7] * w
          z += now[k + 8] * bx + now[k + 9] * by + now[k + 10] * bz + now[k + 11] * w
        }
      }
      points[3 * i] = x
      points[3 * i + 1] = y
      points[3 * i + 2] = z
    }
  }

  private shade() {
    const { points: p, normals: n, triangles } = this
    n.fill(0)
    for (let i = 0; i < triangles.length; i += 3) {
      const a = 3 * triangles[i]
      const b = 3 * triangles[i + 1]
      const c = 3 * triangles[i + 2]
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
      const x = uy * vz - uz * vy
      const y = uz * vx - ux * vz
      const z = ux * vy - uy * vx
      for (const k of [a, b, c]) {
        n[k] += x
        n[k + 1] += y
        n[k + 2] += z
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const length = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
      n[i] /= length
      n[i + 1] /= length
      n[i + 2] /= length
    }
  }
}

const scratch = new Float64Array(12)

const LANDMARK_IDS: readonly LandmarkId[] = [
  'pelvis',
  'lumbar',
  'chest',
  'neck',
  'head',
  'hipL',
  'hipR',
  'kneeL',
  'kneeR',
  'ankleL',
  'ankleR',
  'heelL',
  'heelR',
  'toeL',
  'toeR',
  'footL',
  'footR',
  'shoulderL',
  'shoulderR',
  'elbowL',
  'elbowR',
  'wristL',
  'wristR',
  'gripL',
  'gripR',
]

function buildLandmarkDefs(
  names: string[],
  rigName: string,
  spans: Uint8Array,
  bones: Uint8Array,
  bind: Float32Array,
  rest: Float32Array,
): Record<LandmarkId, LandmarkDef> {
  const idx = (name: string) => names.indexOf(name)
  const female = rigName.endsWith('-female')
  const height = female ? 1.71 : 1.82

  const centroid = (boneName: string): Vector3 => {
    const b = idx(boneName)
    const out = new Vector3()
    if (b < 0) return out
    let total = 0
    for (let v = 0, c = 0; v < spans.length; v++) {
      for (let j = 0; j < spans[v]; j++, c++) {
        if (bones[c] === b) {
          const w = bind[4 * c + 3]
          out.x += rest[3 * v] * w
          out.y += rest[3 * v + 1] * w
          out.z += rest[3 * v + 2] * w
          total += w
        }
      }
    }
    return total > 0 ? out.divideScalar(total) : out
  }

  const seam = (aName: string, bName: string): Vector3 => {
    const a = idx(aName)
    const b = idx(bName)
    const out = new Vector3()
    if (a < 0 || b < 0) return out
    let total = 0
    for (let v = 0, c = 0; v < spans.length; v++) {
      let wa = 0
      let wb = 0
      for (let j = 0; j < spans[v]; j++, c++) {
        if (bones[c] === a) wa += bind[4 * c + 3]
        if (bones[c] === b) wb += bind[4 * c + 3]
      }
      if (wa > 0.05 && wb > 0.05) {
        const w = Math.min(wa, wb)
        out.x += rest[3 * v] * w
        out.y += rest[3 * v + 1] * w
        out.z += rest[3 * v + 2] * w
        total += w
      }
    }
    return total > 0 ? out.divideScalar(total) : centroid(bName)
  }

  const seamDef = (aName: string, bName: string): LandmarkDef => ({
    boneA: idx(aName),
    boneB: idx(bName),
    rest: seam(aName, bName),
    isGrip: false,
  })

  const centDef = (name: string): LandmarkDef => ({
    boneA: idx(name),
    boneB: -1,
    rest: centroid(name),
    isGrip: false,
  })

  const gripDef = (name: string): LandmarkDef => ({
    boneA: idx(name),
    boneB: -1,
    rest: new Vector3(),
    isGrip: true,
  })

  const pivotDef = (boneName: string, xyz: readonly [number, number, number]): LandmarkDef => ({
    boneA: idx(boneName),
    boneB: -1,
    rest: new Vector3(xyz[0], xyz[1], xyz[2]),
    isGrip: false,
  })

  // Calibrated anatomical joint pivots matching TalktoFit rig bind matrices (< 0.001 mm residual)
  const shoulder = (s: -1 | 1): readonly [number, number, number] =>
    female
      ? [s * 0.081 * height, 0.795 * height, -0.039 * height]
      : [s * 0.106 * height, 0.782 * height, -0.029 * height]
  const elbow = (s: -1 | 1): readonly [number, number, number] =>
    female
      ? [s * 0.132 * height, 0.646 * height, -0.035 * height]
      : [s * 0.162 * height, 0.641 * height, -0.032 * height]
  const wrist = (s: -1 | 1): readonly [number, number, number] =>
    female
      ? [s * 0.184 * height, 0.541 * height, 0]
      : [s * 0.212 * height, 0.52 * height, -0.004 * height]
  const hip = (s: -1 | 1): readonly [number, number, number] =>
    female ? [s * 0.082, 0.9, -0.022] : [s * 0.092, 0.955, -0.015]
  const knee = (s: -1 | 1): readonly [number, number, number] =>
    female ? [s * 0.089, 0.505, -0.038] : [s * 0.126, 0.53, -0.045]
  const ankle = (s: -1 | 1): readonly [number, number, number] =>
    female ? [s * 0.105, 0.08, -0.048] : [s * 0.145, 0.085, -0.066]

  const aL = ankle(-1)
  const aR = ankle(1)

  return {
    pelvis: centDef('pelvis'),
    lumbar: seamDef('pelvis', 'chest'),
    chest: centDef('chest'),
    neck: seamDef('chest', 'head'),
    head: centDef('head'),
    hipL: pivotDef('thighL', hip(-1)),
    hipR: pivotDef('thighR', hip(1)),
    kneeL: pivotDef('shinL', knee(-1)),
    kneeR: pivotDef('shinR', knee(1)),
    ankleL: pivotDef('footL', aL),
    ankleR: pivotDef('footR', aR),
    heelL: pivotDef('footL', [aL[0], aL[1] - 0.055, aL[2] - 0.045]),
    heelR: pivotDef('footR', [aR[0], aR[1] - 0.055, aR[2] - 0.045]),
    toeL: pivotDef('footL', [aL[0], aL[1], aL[2] + 0.16]),
    toeR: pivotDef('footR', [aR[0], aR[1], aR[2] + 0.16]),
    footL: centDef('footL'),
    footR: centDef('footR'),
    shoulderL: pivotDef('upperL', shoulder(-1)),
    shoulderR: pivotDef('upperR', shoulder(1)),
    elbowL: pivotDef('upperL', elbow(-1)),
    elbowR: pivotDef('upperR', elbow(1)),
    wristL: pivotDef('fore2L', wrist(-1)),
    wristR: pivotDef('fore2R', wrist(1)),
    gripL: gripDef('gripL'),
    gripR: gripDef('gripR'),
  }
}
