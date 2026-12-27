import './style.css'
import { ExercisePlayer, layoutBioLabels, type ProjectedBioLabel } from './lib/talktofit'

const clip = 'barbell-bench-press'
const mistake = { id: 'flare', region: 'elbows' }
const canvas = document.querySelector<HTMLCanvasElement>('#viewer')!
const controls = document.querySelector<HTMLFieldSetElement>('#controls')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const previous = document.querySelector<HTMLButtonElement>('#previous')!
const next = document.querySelector<HTMLButtonElement>('#next')!
const speed = document.querySelector<HTMLSelectElement>('#speed')!
const seek = document.querySelector<HTMLInputElement>('#seek')!
const frame = document.querySelector<HTMLElement>('#frame')!
const good = document.querySelector<HTMLButtonElement>('#good')!
const wrong = document.querySelector<HTMLButtonElement>('#wrong')!
const formNote = document.querySelector<HTMLElement>('#form-note')!
const bio = document.querySelector<HTMLButtonElement>('#bio')!
const legend = document.querySelector<HTMLElement>('#legend')!
const labels = document.querySelector<HTMLElement>('#labels')!
const loading = document.querySelector<HTMLElement>('#loading')!
const error = document.querySelector<HTMLElement>('#error')!
const muscles = [...document.querySelectorAll<HTMLButtonElement>('[data-muscle]')]
const pills = new Map<string, HTMLSpanElement>()

function renderLabels(projected: ProjectedBioLabel[]) {
  const visible = projected.filter((label) => !label.clipped)
  labels.hidden = visible.length === 0
  if (!visible.length) {
    pills.clear()
    labels.replaceChildren()
    return
  }

  const activeIds = new Set(visible.map((label) => label.id))
  for (const [id, pill] of pills) {
    if (activeIds.has(id)) continue
    pill.remove()
    pills.delete(id)
  }

  for (const label of visible) {
    let pill = pills.get(label.id)
    if (!pill) {
      pill = document.createElement('span')
      labels.append(pill)
      pills.set(label.id, pill)
    }
    pill.dataset.kind = label.kind
    pill.dataset.tone = label.tone
    if (pill.textContent !== label.text) pill.textContent = label.text
    const description = label.ariaLabel ?? label.text
    pill.title = description
    pill.setAttribute('aria-label', description)
  }

  const boxes = visible.map(({ id, x, y }) => {
    const pill = pills.get(id)!
    return { id, x, y, width: pill.offsetWidth, height: pill.offsetHeight }
  })
  const bounds = { minX: 8, maxX: canvas.clientWidth - 8, minY: 8, maxY: canvas.clientHeight - 8 }
  for (const { id, x, y, width, height } of layoutBioLabels(boxes, bounds, 6)) {
    pills.get(id)!.style.transform = 'translate(' + (x - width / 2) + 'px,' + (y - height / 2) + 'px)'
  }
}

async function start() {
  let selected = 0
  let comparing = false
  const player = new ExercisePlayer(canvas, {
    data: import.meta.env.BASE_URL + 'media/talktofit',
    background: null,
    accent: 0xed795e,
    autoRotate: false,
    onFrame(current) {
      seek.value = String(current)
      seek.setAttribute('aria-valuetext', (current + 1) + ' / ' + (Number(seek.max) + 1))
      frame.textContent = (current + 1) + ' / ' + (Number(seek.max) + 1)
    },
    onMuscle(hit) { selectMuscle(hit === selected ? 0 : hit) },
    onBioLabels: renderLabels,
  })

  function selectMuscle(muscle: number) {
    selected = muscle
    player.select(muscle)
    muscles.forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.muscle) === muscle)))
  }

  function setPlaying(running: boolean) {
    if (running) player.play()
    else player.pause()
    play.textContent = running ? '暂停' : '播放'
  }

  function setForm(isWrong: boolean) {
    if (wrong.getAttribute('aria-pressed') === String(isWrong)) return
    comparing ||= isWrong
    if (isWrong) selectMuscle(0)
    player.compare(comparing ? mistake : null, isWrong)
    good.setAttribute('aria-pressed', String(!isWrong))
    wrong.setAttribute('aria-pressed', String(isWrong))
    formNote.textContent = isWrong ? '观察肘部向两侧张开时，肩和上臂的位置变化。' : '肘部沿自然角度下放，避免向两侧过度张开。'
  }

  function step(amount: number) {
    setPlaying(false)
    player.seek(player.frame + amount)
  }

  canvas.addEventListener('keydown', (event) => {
    const angles: Record<string, [number, number]> = {
      ArrowLeft: [0.16, 0], ArrowRight: [-0.16, 0],
      ArrowUp: [0, 0.12], ArrowDown: [0, -0.12],
    }
    const direction = angles[event.key]
    if (!direction) return
    event.preventDefault()
    player.orbit(...direction)
  })
  play.onclick = () => setPlaying(!player.playing)
  previous.onclick = () => step(-1)
  next.onclick = () => step(1)
  seek.oninput = () => {
    setPlaying(false)
    player.seek(Number(seek.value))
  }
  speed.onchange = () => { player.speed = Number(speed.value) }
  good.onclick = () => setForm(false)
  wrong.onclick = () => setForm(true)
  bio.onclick = () => {
    const enabled = !player.bioOverlay
    bio.setAttribute('aria-pressed', String(enabled))
    legend.hidden = !enabled
    player.setBioOverlay(enabled)
  }
  muscles.forEach((button) => {
    button.onclick = () => selectMuscle(Number(button.dataset.muscle))
  })
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) player.dispose()
  })

  try {
    player.pause()
    if (!(await player.load(clip, 'male', [1, 0.6, 0.6]))) return
    seek.max = String(player.frames - 1)
    player.seek(0)
    controls.disabled = false
    setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    loading.hidden = true
  } catch (cause) {
    player.dispose()
    throw cause
  }
}

void start().catch(() => {
  loading.hidden = true
  error.textContent = '无法加载 3D。请检查 WebGL 2 支持，或重新加载页面。'
  error.hidden = false
})
