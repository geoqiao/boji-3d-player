import type { LandmarkId } from './skin'

export type Vec3Tuple = readonly [number, number, number]
export type BioVectorKind = 'drive' | 'gravity' | 'cable'

export type BioAnchorTarget =
  | LandmarkId
  | readonly [LandmarkId, LandmarkId]
  | 'bar'
  | 'midfoot'
  | { partEnd: number; end: 'a' | 'b' | 'mid'; fallback?: LandmarkId | readonly [LandmarkId, LandmarkId] }

export interface BioAnchorSpec {
  /** Single landmark, midpoint, barbell/goblet center ('bar'), midfoot, or equipment part endpoint. */
  at: BioAnchorTarget
  /** When true, resolves against static frame-0 world coordinates (never drifts with moving joints). */
  fixed?: boolean
  /** World-space offset (meters) so arrows/labels float cleanly beside the body. */
  offset?: Vec3Tuple
}

export interface BioVectorPhaseCue {
  startRatio: number
  endRatio: number
  label: string
  direction: Vec3Tuple
}

export interface BioVectorSpec {
  id: string
  label: string
  kind: BioVectorKind
  from: BioAnchorSpec
  /** Fixed world direction, live landmark-to-landmark vector, or physical equipment cable vector. */
  direction:
    | Vec3Tuple
    | { from: LandmarkId; to: LandmarkId }
    | { partEnd: number; fromEnd: 'a' | 'b'; toEnd: 'a' | 'b'; fallback: Vec3Tuple }
  /** Optional cycle-phase cues. */
  phaseCue?: readonly BioVectorPhaseCue[]
  /** Arrow length in meters. */
  length: number
  /** Whether to show a projected HUD pill in normal form (always shown on alerted mistakes). */
  showLabel?: boolean
  /** Per-mistake honest alert labels (takes precedence over legacy alertMistakes/alertLabel). */
  mistakeAlerts?: Readonly<Record<string, string>>
  /** Legacy fallback mistake IDs. */
  alertMistakes?: readonly string[]
  /** Legacy fallback concise note. */
  alertLabel?: string
}

export type BioAngleAxisRef =
  | Vec3Tuple
  | 'chestUp'
  | 'chestDown'
  | 'chestForward'
  | 'chestRight'
  | 'pelvisUp'
  | 'pelvisForward'

export type BioSegmentRef = BioAngleAxisRef | { from: LandmarkId; to: LandmarkId }

interface BioAngleBase {
  id: string
  label: string
  radius?: number
  /** World-space offset applied to arc + rays so it clears the skin mesh. */
  offset?: Vec3Tuple
  /** Extra multiplier pushing the 2D HUD pill outside the limb. */
  labelPush?: number
  /** Short Chinese cue shown ONLY when wrongForm matches a mistake ID. */
  mistakeCues?: Readonly<Record<string, string>>
}

export type BioAngleSpec =
  | (BioAngleBase & {
      kind: 'threePoint'
      a: LandmarkId
      vertex: LandmarkId
      c: LandmarkId
    })
  | (BioAngleBase & {
      kind: 'axis'
      vertex: LandmarkId
      target: LandmarkId
      axis: BioAngleAxisRef
    })
  | (BioAngleBase & {
      kind: 'segmentAngle'
      vertex: LandmarkId | readonly [LandmarkId, LandmarkId]
      vecA: BioSegmentRef
      vecB: BioSegmentRef
      /** When true, prefixes sagittal lean with 躯干后仰 / 躯干前倾 / 躯干竖直. */
      signedPitch?: boolean
    })
  | (BioAngleBase & {
      kind: 'planeAngle'
      vertex: LandmarkId | readonly [LandmarkId, LandmarkId]
      vecA: BioSegmentRef
      vecB: BioSegmentRef
      planeNormal: BioAngleAxisRef
    })

export interface BioGuideLineSpec {
  id: string
  from: BioAnchorSpec
  /** Either another anchor or a fixed world direction + length. */
  to: BioAnchorSpec | { direction: Vec3Tuple; length: number }
  /** Optional concise reference pill label. */
  label?: string
  /** Optional per-mistake honest alert labels attached to this reference guide. */
  mistakeAlerts?: Readonly<Record<string, string>>
}

export interface BioGuideProfile {
  clipId: string
  vectors: readonly BioVectorSpec[]
  angles: readonly BioAngleSpec[]
  guides?: readonly BioGuideLineSpec[]
}

/** Biomechanical teaching overlays for the included bench-press clip. */
export const bioGuideProfiles: Readonly<Record<string, BioGuideProfile>> = {
  'barbell-bench-press': {
    clipId: 'barbell-bench-press',
    vectors: [
      {
        id: 'press',
        label: '杠铃推起轨迹',
        kind: 'drive',
        from: { at: 'bar', offset: [0.16, 0.04, 0] },
        direction: [0, 0.93, -0.36],
        length: 0.34,
        showLabel: true,
        mistakeAlerts: {
          half: '下放不够深',
          hips: '臀部离凳借力',
          flare: '手肘过度外展',
        },
      },
      {
        id: 'gravity',
        label: '杠铃重力',
        kind: 'gravity',
        from: { at: 'bar' },
        direction: [0, -1, 0],
        length: 0.28,
        showLabel: true,
      },
    ],
    angles: [
      {
        id: 'elbow',
        label: '右肘角',
        kind: 'threePoint',
        a: 'shoulderR',
        vertex: 'elbowR',
        c: 'wristR',
        radius: 0.15,
        offset: [0.06, 0.02, 0.04],
        mistakeCues: { half: '下放不足' },
      },
      {
        id: 'shoulder',
        label: '右肩外展角',
        kind: 'planeAngle',
        vertex: 'shoulderR',
        vecA: 'chestDown',
        vecB: { from: 'shoulderR', to: 'elbowR' },
        planeNormal: 'chestForward',
        radius: 0.16,
        offset: [0.05, 0.05, 0.04],
        mistakeCues: { flare: '肘过度外展' },
      },
    ],
    guides: [
      {
        id: 'bench-plumb',
        from: { at: 'shoulderR', fixed: true, offset: [0.36, -0.14, -0.06] },
        to: { direction: [0, 1, 0], length: 0.67 },
      },
    ],
  },
}

export function getBioGuideProfile(clipId: string): BioGuideProfile | null {
  return Object.hasOwn(bioGuideProfiles, clipId) ? bioGuideProfiles[clipId] : null
}
