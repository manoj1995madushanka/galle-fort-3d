import '@fontsource/im-fell-dw-pica/latin-400.css'
import '@fontsource/im-fell-dw-pica/latin-400-italic.css'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/alegreya-sans/latin-800.css'
import './ui/style.css'
import * as THREE from 'three'
import { LANDMARKS, STREET_NOTES, type Landmark } from './content/landmarks'
import { loadLayout, type Layout, type Pt } from './data'
import { loadPassport, savePassport, today } from './play/passport'
import { makePostcard } from './play/postcard'
import { loadPrefs, savePrefs } from './play/prefs'
import { Sound } from './play/sound'
import { landmarkAt, nearestLandmark, nextStop } from './play/tour'
import { Trail } from './play/trail'
import { Walker, type Mode } from './play/walker'
import { ICON } from './ui/icons'
import { Labels } from './ui/labels'
import { mapArt, placesFor, type Filter } from './ui/map'
import { Panel } from './ui/panel'
import { mapSheet, passportSheet, postcardSheet, settingsSheet, storySheet } from './ui/sheets'
import { drawing } from './ui/stamps'
import { segmentDistance } from './world/grid'
import { TIMES, type Time } from './world/sky'
import { COVER, gateFrame, MAIN_GATE, WALK } from './world/terrain'
import { buildWorld, QUALITY, type Quality, type World } from './world/world'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = $<HTMLCanvasElement>('view')
const intro = $('intro')
const loading = $('loading')
const prefs = loadPrefs()
const link = new URLSearchParams(location.search)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

function fail(message: string) {
  intro.classList.remove('gone')
  $('start').hidden = true
  loading.hidden = false
  loading.classList.add('failed')
  loading.setAttribute('role', 'alert')
  loading.querySelector('span')!.textContent = message
}

intro.classList.add('covered')
void start()

async function start() {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return fail('This browser cannot show 3D. Turn on hardware acceleration, or try a recent Chrome, Safari, Firefox or Edge.')
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  const quality = prefs.quality === 'auto' ? guessQuality(renderer) : prefs.quality
  const bar = loading.querySelector('i')!
  const note = loading.querySelector('span')!
  try {
    const layout = await loadLayout(import.meta.env.BASE_URL)
    const world = await buildWorld(layout, renderer, quality, 'sunset', (done, message) => {
      bar.style.width = `${done * 100}%`
      loading.setAttribute('aria-valuenow', String(Math.round(done * 100)))
      note.textContent = message
    })
    run(renderer, world, layout, quality)
  } catch (e) {
    console.error(e)
    fail(e instanceof TypeError || /layer/.test(String(e)) ? 'The map did not arrive. Check your connection and reload the page.' : 'Something went wrong while building the fort. Reload the page to try again.')
  }
}

function guessQuality(renderer: THREE.WebGLRenderer): Quality {
  const gl = renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
  if (/SwiftShader|llvmpipe|Basic Render/i.test(gpu)) return 'low'
  if (matchMedia('(pointer: coarse)').matches || /Intel|Mali|Adreno|PowerVR/i.test(gpu) || (navigator.hardwareConcurrency || 8) <= 4) return 'medium'
  return 'high'
}

interface Goal {
  name: string
  at: Pt
  landmark?: Landmark
}

function run(renderer: THREE.WebGLRenderer, world: World, layout: Layout, quality: Quality) {
  const { terrain, router, sky, scene } = world
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000)
  const walker = new Walker(camera, terrain, canvas, (p) => router.nearest(p))
  const trail = new Trail(terrain)
  const sound = new Sound()
  const panel = new Panel($('panel'))
  const labels = new Labels($('labels'), terrain, (l) => openStory(l))
  const passport = loadPassport()
  const hud = $('hud')
  scene.add(trail.mesh)
  sound.on = prefs.sound
  labels.on = prefs.names
  walker.calm = trail.still = calm

  let playing = false
  let touring = false
  let goal: Goal | null = null
  let here: Landmark | null = null
  let elapsed = 0

  // ---- picture size, lowered when the device cannot keep up ----
  const cap = Math.min(devicePixelRatio || 1, QUALITY[quality].pixels)
  let scale = 1
  let raised = 0
  const fit = () => {
    const [w, h] = [innerWidth, innerHeight]
    camera.aspect = w / h
    camera.fov = w >= h ? 60 : Math.min(76, THREE.MathUtils.radToDeg(2 * Math.atan(0.46 / camera.aspect)))
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(cap * scale)
    renderer.setSize(w, h, false)
  }
  addEventListener('resize', fit)
  fit()
  let frames = 0
  let spent = 0
  const tune = (dt: number) => {
    frames++
    spent += dt
    if (frames < 45) return
    const ms = (spent / frames) * 1000
    frames = spent = 0
    if (ms > 27 && scale > 0.5) scale = Math.max(0.5, scale * 0.84)
    else if (ms < 17.5 && scale < 1 && raised < 3) {
      scale = Math.min(1, scale * 1.12)
      raised++
    } else return
    fit()
  }

  // ---- where to go ----
  const eye = (l: Landmark) => {
    const [x, z] = l.look ?? l.at
    return new THREE.Vector3(x, terrain.standAt(x, z) + (l.aim ?? 2), z)
  }
  const route = () => {
    const path = goal && router.find([walker.x, walker.z], goal.landmark?.visit ?? goal.at)
    trail.set(path)
    return path
  }
  const setGoal = (g: Goal | null) => {
    goal = g
    route()
  }
  const toLandmark = (l: Landmark): Goal => ({ name: l.name, at: l.visit, landmark: l })
  const walkTo = (g: Goal) => {
    if (walker.mode === 'fly') setMode('walk')
    goal = g
    const path = route()
    if (path) walker.follow(path)
    else say('No way through', 'There is no path to that place from here.')
    panel.close()
  }
  const jumpTo = (g: Goal) => {
    panel.close()
    $('fade').classList.add('on')
    setTimeout(() => {
      const l = g.landmark
      const beyond = l ? eye(l) : new THREE.Vector3(g.at[0], 0, g.at[1])
      walker.place(l?.visit ?? g.at, beyond)
      if (!l) walker.face(new THREE.Vector3(g.at[0], walker.y, g.at[1]))
      drawModes()
      if (goal) route()
      $('fade').classList.remove('on')
    }, 300)
  }
  const advance = (after?: string) => {
    const l = nextStop(passport, after)
    setGoal(l && toLandmark(l))
    return l
  }
  walker.onArrive = () => {
    if (!goal) return
    if (goal.landmark) walker.turnTo(eye(goal.landmark))
    else walker.turnTo(new THREE.Vector3(goal.at[0], walker.y, goal.at[1]))
  }

  // ---- panels ----
  function openStory(l: Landmark) {
    const stamping = here === l && !passport.stamps[l.id]
    if (stamping) {
      passport.stamps[l.id] = today()
      savePassport(passport)
      drawCount()
      setTimeout(() => sound.stamp(), calm ? 0 : 160)
    }
    if (here === l && goal?.landmark === l) {
      if (touring) advance(l.id)
      else setGoal(null)
    }
    const next = nextStop(passport, l.id)
    history.replaceState(null, '', `?at=${l.id}`)
    panel.open(`story-${l.id}`, storySheet(l, { day: passport.stamps[l.id], fresh: stamping, here: here === l, next }), (act) => {
      if (act === 'walk') walkTo(toLandmark(l))
      if (act === 'jump') jumpTo(toLandmark(l))
      if (act === 'next' && next) walkTo(toLandmark(next))
      if (act === 'passport') openPassport()
    })
  }
  function openPassport(sure = false) {
    panel.open('passport', passportSheet(passport, sure), (act, data) => {
      if (act === 'story') openStory(LANDMARKS.find((l) => l.id === data.id)!)
      if (act === 'ask-clear') openPassport(true)
      if (act === 'clear') {
        passport.stamps = {}
        savePassport(passport)
        drawCount()
        openPassport()
      }
      if (act === 'tour') {
        touring = true
        const l = goal?.landmark && !passport.stamps[goal.landmark.id] ? goal.landmark : advance()
        if (l) setGoal(toLandmark(l))
        panel.close()
      }
    })
  }
  const art = mapArt(layout, terrain)
  let filter: Filter = 'see'
  function openMap(selected: string | null = null) {
    const places = placesFor(filter, layout, terrain)
    panel.open('map', mapSheet({ art, filter, places, selected, you: walker, passport }), (act, data) => {
      if (act === 'filter') {
        filter = data.id as Filter
        return openMap()
      }
      if (act === 'place') return openMap(data.place)
      const p = places.find((q) => q.id === selected)
      if (!p) return
      const landmark = LANDMARKS.find((l) => l.id === p.id)
      if (act === 'story' && landmark) return openStory(landmark)
      const g = landmark ? toLandmark(landmark) : { name: p.name, at: p.at }
      if (act === 'walk') walkTo(g)
      if (act === 'jump') jumpTo(g)
    })
  }
  function openSettings() {
    panel.open('settings', settingsSheet(prefs), (act, data) => {
      if (act === 'names') labels.on = prefs.names = data.id === 'on'
      if (act === 'quality') prefs.quality = data.id as Quality
      savePrefs(prefs)
      if (act === 'quality') {
        try {
          sessionStorage.setItem('galle-fort.return', JSON.stringify([walker.x, walker.z, walker.yaw, walker.pitch, touring]))
        } catch {
          /* private mode: start from the title instead */
        }
        location.reload()
      } else openSettings()
    })
  }
  let card = ''
  async function openPostcard() {
    hud.classList.add('quiet')
    trail.mesh.visible = false
    // Draw one frame at postcard shape, whatever the shape of the screen.
    camera.aspect = 1432 / 932
    camera.fov = 56
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(1)
    renderer.setSize(1432, 932, false)
    renderer.render(scene, camera)
    const near = nearestLandmark(walker.x, walker.z)
    const made = makePostcard(canvas, walker.mode === 'fly' ? 'Seen from the air' : (here?.name ?? streetName() ?? near.name), near.kind)
    fit()
    renderer.render(scene, camera)
    route()
    try {
      const blob = await made
      if (card) URL.revokeObjectURL(card)
      card = URL.createObjectURL(blob)
      const file = new File([blob], 'galle-fort-postcard.jpg', { type: blob.type })
      panel.open('postcard', postcardSheet(card, !!navigator.canShare?.({ files: [file] })), (act) => {
        if (act === 'share') navigator.share({ files: [file], title: 'Galle Fort' }).catch(() => {}) // closed without sharing
        if (act === 'again') panel.close()
      })
    } catch (e) {
      console.error(e)
      say('No postcard this time', 'The picture could not be made. Try again.')
    }
    hud.classList.remove('quiet')
  }

  // ---- things on the screen ----
  const drawCount = () => {
    const n = LANDMARKS.filter((l) => passport.stamps[l.id]).length
    $('b-passport').innerHTML = `${ICON.passport}${n} / ${LANDMARKS.length}`
    $('b-passport').setAttribute('aria-label', `Passport, ${n} of ${LANDMARKS.length} stamps`)
  }
  const MODES: [Mode, string][] = [['walk', 'Walk'], ['run', 'Run'], ['fly', 'Fly']]
  const drawModes = () => {
    $('modes').innerHTML = MODES.map(([m, name]) => `<button type="button" data-mode="${m}" aria-pressed="${walker.mode === m}" aria-label="${name}" title="${name}">${ICON[m]}</button>`).join('')
    $('lift').hidden = walker.mode !== 'fly'
  }
  const setMode = (m: Mode) => {
    const was = walker.mode
    walker.setMode(m)
    if (m === 'fly' && was !== 'fly') say('Flying', matchMedia('(pointer: coarse)').matches ? 'Push the stick and use the arrows for height' : 'W to go, E for up, Q for down')
    if (was === 'fly' && m !== 'fly' && goal) route()
    drawModes()
  }
  const drawTime = () => {
    const t = sky.time
    const b = $('b-time')
    b.innerHTML = ICON[t]
    b.title = `Time of day: ${t}`
    b.setAttribute('aria-label', `Time of day: ${t}. Press for the next.`)
  }
  const SAY: Record<Time, string> = { morning: 'The sun is over the harbour side', midday: 'High sun, short shadows', sunset: 'Best from the western walls', night: 'The lighthouse is lit' }
  const setTime = (t: Time) => {
    sky.set(t, calm)
    prefs.time = t
    savePrefs(prefs)
    drawTime()
  }
  const drawSound = () => {
    const b = $('b-sound')
    b.innerHTML = prefs.sound ? ICON.soundOn : ICON.soundOff
    b.title = prefs.sound ? 'Turn sound off' : 'Turn sound on'
    b.setAttribute('aria-label', b.title)
  }

  // The line at the top: the street you are in, or a short message.
  const place = $('place')
  let shown = ''
  let sayUntil = 0
  let noteUntil = 0
  const write = (title: string, text = '') => {
    shown = title
    place.innerHTML = title ? `<b></b><span></span>` : ''
    if (!title) return
    place.firstElementChild!.textContent = title
    place.lastElementChild!.textContent = text
    noteUntil = elapsed + 9
  }
  const say = (title: string, text = '') => {
    write(title, text)
    sayUntil = elapsed + 3.2
  }
  const named = layout.roads.filter((r) => r.name && !r.area)
  function streetName() {
    const { x, z } = walker
    const [along, side] = gateFrame(MAIN_GATE, x, z)
    if (along > -12 && along < MAIN_GATE.depth && Math.abs(side) < 5.5) return 'Main Gate'
    if (terrain.inFort(x, z) && terrain.wallDistance(x, z) < WALK + 0.5) return 'The ramparts'
    let best = 7
    let name: string | null = null
    for (const r of named) {
      for (let i = 0; i + 1 < r.path.length; i++) {
        const d = segmentDistance(x, z, r.path[i]!, r.path[i + 1]!)
        if (d < best) {
          best = d
          name = r.name
        }
      }
    }
    return name
  }

  const guide = $('guide')
  let cardKey = ''
  const drawGuide = () => {
    const atStop = here && (!passport.stamps[here.id] || goal?.landmark === here) ? here : null
    const key = atStop ? `here ${atStop.id}` : goal ? `go ${goal.name} ${walker.auto} ${touring}` : ''
    if (key === cardKey) return
    cardKey = key
    if (atStop) {
      guide.innerHTML = `<div class="way here">${drawing(atStop.kind)}</div><div class="what"><small>${passport.stamps[atStop.id] ? 'You are at' : 'Stamp waiting at'}</small><strong>${atStop.name}</strong></div><button type="button" data-do="story">Read the story</button>`
    } else if (goal) {
      const n = goal.landmark ? LANDMARKS.indexOf(goal.landmark) + 1 : 0
      guide.innerHTML = `<div class="way">${ICON.arrow}</div><div class="what"><small>${touring && n ? `Stop ${n} of ${LANDMARKS.length}, ` : ''}<span class="far"></span></small><strong></strong></div><button type="button" data-do="auto">${walker.auto ? 'Stop' : 'Walk there'}</button><button type="button" class="drop" data-do="drop" aria-label="${touring ? 'Leave the guided walk' : 'Stop guiding me here'}">${ICON.close}</button>`
      guide.querySelector('strong')!.textContent = goal.name
    } else guide.innerHTML = ''
  }
  guide.addEventListener('click', (e) => {
    const what = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do
    if (what === 'story' && here) openStory(here)
    if (what === 'auto') {
      if (walker.auto) walker.halt()
      else if (goal) walkTo(goal)
    }
    if (what === 'drop') {
      if (touring) say('Guided walk paused', 'Open your passport to carry on.')
      touring = false
      walker.halt()
      setGoal(null)
    }
    drawGuide()
  })

  $('b-passport').onclick = () => (panel.showing === 'passport' ? panel.close() : openPassport())
  $('b-map').innerHTML = `${ICON.map}Map`
  $('b-map').onclick = () => (panel.showing === 'map' ? panel.close() : openMap())
  $('b-photo').innerHTML = ICON.photo
  $('b-photo').onclick = () => void openPostcard()
  $('b-settings').innerHTML = ICON.settings
  $('b-settings').onclick = () => (panel.showing === 'settings' ? panel.close() : openSettings())
  const nextTime = () => {
    setTime(TIMES[(TIMES.indexOf(sky.time) + 1) % TIMES.length]!)
    say(sky.time[0]!.toUpperCase() + sky.time.slice(1), SAY[sky.time])
  }
  $('b-time').onclick = nextTime
  $('b-sound').onclick = () => {
    prefs.sound = !prefs.sound
    sound.toggle(prefs.sound)
    savePrefs(prefs)
    drawSound()
  }
  $('modes').onclick = (e) => {
    const m = (e.target as Element).closest<HTMLElement>('[data-mode]')?.dataset.mode as Mode | undefined
    if (m) setMode(m)
  }
  for (const b of $('lift').querySelectorAll<HTMLElement>('button')) {
    b.innerHTML = b.dataset.lift === '1' ? ICON.up : ICON.down
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      walker.lift = Number(b.dataset.lift)
    }
    b.onpointerup = b.onpointercancel = () => (walker.lift = 0)
  }
  addEventListener('keydown', (e) => {
    if (!playing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'KeyM') $('b-map').click()
    if (e.code === 'KeyP') $('b-passport').click()
    if (e.code === 'KeyT') nextTime()
    if (e.code === 'KeyF') setMode(walker.mode === 'fly' ? 'walk' : 'fly')
    if (e.code === 'Escape' && !panel.showing) walker.halt()
  })

  const stick = $('stick')
  const knob = stick.firstElementChild as HTMLElement
  let thumb = -1
  const push = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect()
    let [x, y] = [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5].map((v) => v * 2.6) as Pt
    const d = Math.hypot(x, y)
    if (d > 1) [x, y] = [x / d, y / d]
    walker.stick = [x, y]
    knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`
  }
  stick.onpointerdown = (e) => {
    thumb = e.pointerId
    stick.setPointerCapture(thumb)
    push(e)
  }
  stick.onpointermove = (e) => e.pointerId === thumb && push(e)
  stick.onpointerup = stick.onpointercancel = () => {
    thumb = -1
    walker.stick = [0, 0]
    knob.style.transform = ''
  }

  // ---- beginning ----
  const begin = (tour: boolean, at: Landmark) => {
    playing = true
    camera.clearViewOffset()
    touring = tour
    walker.place(at.visit, eye(at))
    walker.enabled = true
    hud.hidden = false
    intro.classList.add('gone')
    intro.inert = true
    drawCount()
    drawModes()
    drawSound()
    drawTime()
    if (tour) advance()
  }
  const opening = (tour: boolean) => {
    sound.start()
    $('fade').classList.add('on')
    setTimeout(() => {
      // Carry on from the last stamp rather than from the gate.
      const last = LANDMARKS.reduce<Landmark | null>((a, l) => (passport.stamps[l.id] ? l : a), null)
      begin(tour, (tour && last && nextStop(passport) ? last : null) ?? LANDMARKS[0]!)
      setTime(prefs.time)
      sky.set(prefs.time, true)
      $('fade').classList.remove('on')
    }, 300)
  }
  $('b-tour').onclick = () => opening(true)
  $('b-free').onclick = () => opening(false)

  const wanted = TIMES.find((t) => t === link.get('time'))
  const linked = LANDMARKS.find((l) => l.id === link.get('at'))
  let back: [number, number, number, number, boolean] | null = null
  try {
    back = JSON.parse(sessionStorage.getItem('galle-fort.return') ?? 'null')
    sessionStorage.removeItem('galle-fort.return')
  } catch {
    /* nothing to go back to */
  }
  if (back || linked) {
    sky.set(wanted ?? prefs.time, true)
    begin(back?.[4] ?? false, linked ?? LANDMARKS[0]!)
    if (back) {
      ;[walker.x, walker.z, walker.yaw, walker.pitch] = back
      walker.y = terrain.standAt(walker.x, walker.z) + 1.66
      if (goal) route()
    }
    addEventListener('pointerdown', () => sound.start(), { once: true })
    addEventListener('keydown', () => sound.start(), { once: true })
  } else {
    if (wanted) prefs.time = wanted
    loading.hidden = true
    $('start').hidden = false
  }
  intro.classList.remove('covered')

  // ---- every frame ----
  let last = performance.now()
  let slow = 0
  let reroute = 0
  const heading = new THREE.Vector3()
  const frame = (now: number) => {
    const real = (now - last) / 1000
    const dt = Math.min(0.1, real)
    last = now
    elapsed += dt
    if (playing) {
      walker.update(dt)
      const way = trail.update(walker.x, walker.z, elapsed)
      if (elapsed > slow) {
        slow = elapsed + 0.2
        here = walker.mode === 'fly' ? null : landmarkAt(walker.x, walker.z)
        if (goal && !goal.landmark && Math.hypot(goal.at[0] - walker.x, goal.at[1] - walker.z) < 5 && walker.mode !== 'fly') {
          say(goal.name, 'You have arrived')
          touring ? advance() : setGoal(null)
        }
        drawGuide()
        if (elapsed > sayUntil) {
          const name = walker.mode === 'fly' ? '' : (streetName() ?? '')
          if (name !== shown) write(name, STREET_NOTES[name] ?? '')
        }
        if (elapsed > noteUntil) place.lastElementChild?.classList.add('old')
        const far = guide.querySelector('.far')
        if (far && goal) far.textContent = `${Math.round(walker.mode === 'fly' || !way ? Math.hypot(goal.at[0] - walker.x, goal.at[1] - walker.z) : way.left)} m`
        if (way && way.astray > 7 && !walker.auto && walker.mode !== 'fly' && elapsed > reroute) {
          reroute = elapsed + 1.5
          route()
        }
      }
      const arrow = guide.querySelector<SVGElement>('.way:not(.here) svg')
      if (arrow && goal) {
        const to = way && walker.mode !== 'fly' ? way.ahead : goal.at
        const turn = walker.yaw - Math.atan2(-(to[0] - walker.x), -(to[1] - walker.z))
        arrow.style.rotate = `${Math.atan2(Math.sin(turn), Math.cos(turn))}rad`
      }
      const soft = ([COVER.grass, COVER.beach, COVER.forest, COVER.garden] as number[]).includes(terrain.cover.near(walker.x, walker.z, 0))
      sound.update(elapsed, terrain.shore.at(walker.x, walker.z), walker.y, walker.mode === 'fly' ? 0 : walker.stride, soft, sky.time)
      labels.update(dt, camera, goal?.landmark?.id, here?.id, walker.mode === 'fly')
    } else {
      const a = 0.62 + (calm ? 0 : elapsed * 0.012)
      const r = 560 * Math.max(1, 0.8 / camera.aspect)
      camera.position.set(Math.cos(a) * r, 150, Math.sin(a) * r)
      camera.lookAt(heading.set(0, camera.aspect > 1 ? -40 : -120, 0))
      // Leave the title its own corner.
      if (camera.aspect > 1.2) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.14, innerHeight * 0.07, innerWidth, innerHeight)
    }
    world.update(dt, camera)
    if (real < 0.4) tune(real) // ignore pauses, such as a hidden tab
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    hud.hidden = true
    intro.inert = false
    fail('The 3D view stopped. Reload the page to carry on; your stamps are saved.')
  })
  if (import.meta.env.DEV) Object.assign(window, { fort: { camera, walker, world, renderer, sky, passport, terrain, router, THREE, stats: () => ({ scale, quality }), at: () => ({ goal, here, touring }) } })
}
