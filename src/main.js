import './style.css'
import { flight } from './globes.js'
const survey = flight()
import { atlas } from './atlas.js'
import { Vector3, Raycaster, Quaternion, Euler, MathUtils } from 'three'
import { ice, surface, camera, fragments, draw, resize, prepare, mapURL, targets } from './render.js'
import { bodies, systems, byId, wonders, showcase, extendSpace, resolve } from './universe.js'
import { icon } from './icons.js'
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const canvas = $('canvas'),
  panel = $('aside'),
  rail = $('#rail')
document.documentElement.style.setProperty('--rock', 'url(' + mapURL('mercury') + ')')
const clamp = MathUtils.clamp,
  V = (...a) => new Vector3(...a),
  keys = new Set()
for (const i of $$('i[data-i]')) i.outerHTML = icon(i.dataset.i)
for (const el of $$('button[title]')) el.setAttribute('aria-label', el.title)
let selected = byId.earth,
  free = false,
  open = '',
  transition,
  noticeTimer,
  velocity = 1
let scaleFlight = null,
  wide = false,
  wideSurface = false
let terrain = false,
  ground = 0,
  rings = false,
  theta = 0,
  ringR = 1.76,
  ringY = 0.036,
  ringHeading = 0,
  ringPitch = 0
const explorable = (b) =>
  b.id === 'saturn' || b.kind === 'moon' || b.id === 'rogue' || (b.kind === 'planet' && b.r < 3)
const orbitButton = $('#autoOrbit')
const orbitRate = (2 * Math.PI) / 60
let autoOrbit = false,
  orbitRamp = 0

function setAutoOrbit(enabled) {
  if (autoOrbit === enabled) return
  autoOrbit = enabled
  orbitRamp = 0
  orbitButton.setAttribute('aria-pressed', String(enabled))
  orbitButton.title = enabled ? 'Остановить облёт (O)' : 'Начать облёт (O)'
  orbitButton.setAttribute('aria-label', orbitButton.title)
  orbitButton.innerHTML = icon(enabled ? 'pause' : 'rotate')
}
function canOrbit() {
  return !free && !terrain && !rings
}
orbitButton.onclick = () => {
  if (canOrbit()) setAutoOrbit(!autoOrbit)
}
function setWide(value) {
  if (wide === value) return
  wide = value
  document.body.classList.toggle('wide', value)
  $('#whole').title = value ? 'Вернуться к объекту (G)' : 'Вся галактика (G)'
  $('#whole').setAttribute('aria-label', $('#whole').title)
  $('#backHome').textContent = 'Вернуться · ' + selected.name
}
function fullView() {
  if (wide || scaleFlight) {
    const landing = wideSurface
    scaleFlight = {
      from: radius,
      to: landing ? selected.r * (selected.detail ? 1.8 : 1.022) : frameSize(),
      startPitch: pitch,
      endPitch: selected.kind === 'star' ? 0.34 : 0,
      t: 0,
      back: true,
      landing,
    }
    setWide(false)
    return
  }
  wideSurface = terrain
  if (rings || free || transition) {
    travel(selected)
  }
  if (terrain && selected.detail) {
    radius = targetRadius = Math.max(selected.r * 1.001, camera.position.distanceTo(selected.pos))
    const offset = camera.position.clone().sub(selected.pos).normalize()
    yaw = Math.atan2(offset.x, offset.z)
    pitch = Math.asin(offset.y)
  }
  if (terrain) {
    leaveLocal()
    updateUI()
  }
  free = false
  transition = null
  scaleFlight = {
    from: radius,
    to: Math.max(69700, (75000 * innerHeight) / innerWidth),
    startPitch: pitch,
    endPitch: 1.04,
    t: 0,
  }
}
$('#whole').onclick = fullView
$('#backHome').onclick = fullView
function leaveLocal() {
  terrain = rings = false
  camera.up.set(0, 1, 0)
  keys.clear()
  document.body.classList.remove('local')
}
function surfacePlaces() {
  const active = terrain && !!selected.detail
  $('#sites').hidden = !active
  $('#coords').hidden = !active
  if (!active) return
  const places = survey.places[selected.id]
  $('#sites').innerHTML = places
    .map(([name], index) => '<option value="' + index + '">' + name + '</option>')
    .join('')
  $('#sites').value = survey.place
  $('#sites').onchange = () => survey.enter(selected, camera, Number($('#sites').value))
}
function descend() {
  if (terrain || rings) {
    travel(selected)
    return
  }
  if (!explorable(selected)) return
  scaleFlight = null
  close()
  transition = null
  free = false
  if (selected.id === 'saturn') {
    rings = true
    theta = 0
    ringR = 1.76
    ringY = 0.036
    ringHeading = 0
    ringPitch = 0
    const end = ice.point(theta, ringR, ringY)
    const inner = ice.point(theta + 0.48, ringR - 0.52, 0.03)
    const ghost = camera.clone()
    ghost.position.copy(end)
    ghost.up.copy(ice.up)
    ghost.lookAt(inner)
    transition = {
      start: camera.position.clone(),
      end,
      control: camera.position.clone().lerp(end, 0.66).addScaledVector(ice.up, 2),
      rotation: camera.quaternion.clone(),
      destination: ghost.quaternion.clone(),
      progress: 0,
      duration: 1.55,
    }
  } else {
    terrain = true
    if (selected.detail) survey.enter(selected, camera)
    else surface.enter(selected)
    radius = frameSize()
    targetRadius = selected.r * 1.022
  }
  document.body.classList.add('local')
  updateUI()
}
function flyRings(dt) {
  const axis = (a, b) => Number(keys.has('Key' + a)) - Number(keys.has('Key' + b))
  const speed = keys.has('Shift') ? 3 : 1
  theta += (0.016 + axis('W', 'S') * 0.072) * dt * speed
  ringR = clamp(ringR + axis('D', 'A') * dt * 0.16 * speed, 1.28, 2.25)
  ringY = clamp(ringY + axis('E', 'Q') * dt * 0.066, -0.15, 0.22)
  camera.position.copy(ice.point(theta, ringR, ringY))
  camera.up.copy(ice.up)
  camera.lookAt(ice.point(theta + 0.48, ringR - 0.52, 0.03))
  camera.rotateY(ringHeading)
  camera.rotateX(ringPitch)
}
$('#explore').onclick = descend
$('#upOrbit').onclick = () => travel(selected)
$('#night').onclick = () => {
  setAutoOrbit(false)
  scaleFlight = null
  if (transition) transition = null
  if (Math.abs(yaw - selected.viewAngle - 2.59) < 0.001) {
    travel(selected)
    return
  }
  yaw = selected.viewAngle + 2.59
  pitch = -0.39
  radius = targetRadius = frameSize()
}
let detailScale = 1,
  initialAspect = innerWidth / innerHeight
let yaw = 0,
  pitch = 0,
  radius = 1,
  targetRadius = 1,
  aimX = 0,
  aimY = 0
let settings = { spin: true, labels: true, orbits: false },
  saved = new Set()
try {
  settings = { ...settings, ...JSON.parse(localStorage.astra3Options || '{}') }
  saved = new Set(JSON.parse(localStorage.astra3Saved || '[]'))
  for (const id of saved) resolve(id)
} catch {}
function persist() {
  try {
    localStorage.astra3Options = JSON.stringify(settings)
    localStorage.astra3Saved = JSON.stringify([...saved])
  } catch {}
}
function notify(text) {
  $('#notice').textContent = text
  $('#notice').style.opacity = 1
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => ($('#notice').style.opacity = 0), 2100)
}
const sizes = {
  sun: 34,
  mercury: 22,
  venus: 28,
  earth: 30,
  moon: 24,
  mars: 26,
  jupiter: 37,
  saturn: 28,
  uranus: 29,
  neptune: 29,
  pluto: 21,
  ceres: 20,
}
function thumb(b, stack = false) {
  if (b.fx) return '<span class="thumb cosmos"><i class="' + b.id + '"></i></span>'
  if (b.id === 'vesta' && stack) return '<span class="thumb rocks"><i></i><i></i><i></i></span>'
  const filter =
    b.tint && b.model && b.kind === 'planet'
      ? 'filter:hue-rotate(' + (b.tint[0] - b.tint[2]) * 105 + 'deg)'
      : ''
  return (
    '<span class="thumb"><span class="ball ' +
    (b.rings ? 'ringed ' : b.kind === 'star' ? 'sun ' : b.kind) +
    '" style="--size:' +
    (sizes[b.id] || 28) +
    'px;--angle:' +
    (b.rings ? -21 : b.kind === 'rock' ? 30 : b.id === 'jupiter' ? 6 : 0) +
    'deg;background-image:url(' +
    mapURL(b.texture) +
    ');' +
    filter +
    '"></span></span>'
  )
}
const mainRoute = 'sun mercury venus earth moon mars vesta jupiter saturn uranus neptune pluto'
  .split(' ')
  .map((id) => byId[id])
function route() {
  if (selected.fx) return showcase
  if (selected.instance) return [byId.vesta, byId.ida, selected, byId.gaspra, byId.ceres]
  if (selected.kind === 'rock' || selected.id === 'ceres')
    return ['mars', 'vesta', 'ida', 'gaspra', 'ceres', 'jupiter'].map((id) => byId[id])
  return selected.system === systems[0] ? mainRoute : selected.system.members
}
function subtitle(b) {
  if (b.fx) return b.type + ' <b></b> ' + (b.id === 'galaxy' ? 'Местная группа' : 'Млечный Путь')
  const n = mainRoute.filter((i) => i.kind !== 'rock' && i.kind !== 'moon').indexOf(b)
  if (n > 0 && n < 9) return b.type + ' <b></b> ' + n + '-я планета от Солнца'
  if (b.instance) return 'Астероид <b></b> Модель главного пояса'
  if (b.host) return b.type + ' <b></b> ' + b.host.name
  if (b.system.imaginary) return b.type + ' <b></b> Вымышленная система'
  if (b.kind === 'rock' || b.id === 'ceres') return b.type + ' <b></b> Главный пояс'
  return (
    b.type +
    ' <b></b> ' +
    (b.id === 'pluto' ? 'Пояс Койпера' : b.kind === 'star' ? 'Млечный Путь' : b.system.name)
  )
}
function updateSave() {
  const yes = saved.has(selected.id)
  for (const btn of $$('.save')) {
    btn.classList.toggle('active', yes)
    btn.title = yes ? 'Убрать из избранного' : 'В избранное'
    btn.setAttribute('aria-label', btn.title)
    btn.setAttribute('aria-pressed', yes)
    btn.onclick = () => {
      if (yes) saved.delete(selected.id)
      else saved.add(selected.id)
      updateSave()
      persist()
      notify(yes ? 'Удалено из избранного' : 'Добавлено в избранное')
    }
  }
}
function updateUI() {
  document.body.classList.toggle('free', free)
  $('#explore').hidden = !explorable(selected)
  $('#night').hidden = selected.id !== 'earth'
  $('#explore').innerHTML = icon('down') + (selected.id === 'saturn' ? 'В кольца' : 'К поверхности')
  surfacePlaces()
  $('#localName').textContent =
    selected.name + (rings ? ' · Кольца' : selected.detail ? ' · Поверхность' : ' · Модель рельефа')
  $('#orbit').classList.toggle('active', !free)
  $('#flight').classList.toggle('active', free)
  $('#orbit').setAttribute('aria-pressed', !free)
  $('#flight').setAttribute('aria-pressed', free)
  $('#location span').textContent = selected.fx ? 'Явления Вселенной' : selected.system.name
  $('h1').textContent = selected.name
  $('h1').classList.toggle('long', selected.name.length > 9)
  $('#subtitle').innerHTML = subtitle(selected)
  updateSave()
  const items = route()
  $('#switchRoute').hidden = items === showcase
  rail.innerHTML = items
    .map(
      (b) =>
        '<button class="tile ' +
        (b === (selected.id === 'moon' ? selected : selected.host || selected) ? 'active' : '') +
        '" data-id="' +
        b.id +
        '">' +
        thumb(b, items === mainRoute) +
        (b.id === 'vesta' && items === mainRoute
          ? 'Астероиды'
          : b.fx
            ? {
                hole: 'Чёрная дыра',
                pulsar: 'Пульсар',
                nova: 'Сверхновая',
                nebula: 'Туманность',
                cluster: 'Скопление',
                galaxy: 'Галактика',
                binary: 'Двойная',
                comet: 'Комета',
                rogue: 'Странник',
                remnant: 'Вуаль',
              }[b.id]
            : b.system === systems[0]
              ? b.name
              : b.kind === 'star'
                ? 'Звезда'
                : b.name.split(' ').pop()) +
        '</button>',
    )
    .join('')
  rail.querySelectorAll('button').forEach((el) => (el.onclick = () => travel(byId[el.dataset.id])))
  const active = $('.tile.active')
  if (active)
    rail.scrollTo({
      left: active.offsetLeft - rail.offsetLeft - rail.clientWidth / 2 + active.offsetWidth / 2,
      behavior: 'instant',
    })
  $('#plus').title = rings || terrain ? 'Снизиться' : free ? 'Увеличить скорость' : 'Приблизить'
  $('#minus').title = rings || terrain ? 'Подняться' : free ? 'Уменьшить скорость' : 'Отдалить'
  for (const id of ['plus', 'minus']) $('#' + id).setAttribute('aria-label', $('#' + id).title)
  $('#telemetry').textContent = 'Скорость ×' + velocity
}
function step(n) {
  const items = route()
  travel(
    items[
      (items.indexOf(selected.id === 'moon' ? selected : selected.host || selected) + n + items.length) %
        items.length
    ],
  )
}
$('#switchRoute').onclick = () => travel(byId.hole)
const chart = atlas(travel, () => selected)
function openMap() {
  close()
  open = 'chart'
  panel.hidden = false
  panel.className = 'atlas'
  chart.mount(panel)
  $('#exitMap').onclick = close
}
$('#map').onclick = openMap
$('#prev').onclick = () => step(-1)
$('#next').onclick = () => step(1)
rail.onwheel = (e) => {
  rail.scrollLeft += e.deltaY
}
function frameSize() {
  const k = innerWidth / innerHeight
  if (selected.fx && selected.id !== 'rogue') {
    const [height, width] = {
      hole: [0.153, 0.103],
      comet: [0.255, 0.268],
      pulsar: [0.29, 0.34],
      galaxy: [0.26, 0.261],
    }[selected.id] || [0.229, 0.25]
    return (selected.r * 1.374) / Math.min(height, width * k)
  }
  const portrait = k < 0.9
  const maxWidth = selected.rings ? (k < 1.17 ? 0.45 : innerWidth < 1100 ? 0.325 : 0.345) : 0.32
  const maxHeight = selected.detail
    ? 0.285
    : selected.rings
      ? 0.222
      : selected.kind === 'rock'
        ? 0.214
        : 0.265
  return (
    selected.r *
    Math.hypot(
      1,
      1.374 /
        Math.min(
          maxHeight,
          portrait || selected.rings ? (maxWidth * k) / (selected.rings ? 2.36 : 1) : 0.34 * k,
        ),
    )
  )
}
const view = () => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
function desired() {
  return selected.pos.clone().addScaledVector(view(), radius)
}
function travel(b, instant = false) {
  if (b === selected) setAutoOrbit(false)
  const returning = b === selected && !wide && !free && !b.fx

  close()
  scaleFlight = null
  setWide(false)
  wideSurface = false
  leaveLocal()
  prepare(b)
  free = false
  selected = b
  yaw = b.viewAngle
  pitch = b.kind === 'star' ? 0.34 : 0
  radius = targetRadius = frameSize()
  const end = desired(),
    start = camera.position.clone()
  const distance = start.distanceTo(end)
  if (instant || distance < 0.01) {
    camera.position.copy(end)
    camera.lookAt(b.pos)
    transition = null
  } else {
    const rotation = camera.quaternion.clone()
    const destination = new Quaternion().setFromEuler(new Euler(-pitch, yaw, 0, 'YXZ'))
    const control = start.clone().lerp(end, 0.5)
    control.y += Math.min(155, distance * 0.36)
    const from = start.clone().sub(b.pos)
    const startHeight = from.length() - b.r
    const arc =
      returning && startHeight > 0 ? new Quaternion().setFromUnitVectors(from.normalize(), view()) : null

    transition = {
      start,
      end,
      rotation,
      destination,
      control,
      arc,
      from,
      startHeight,
      endHeight: radius - b.r,
      progress: 0,
      duration: clamp(0.42 + Math.log(1 + distance) * 0.135, 0.48, 1.6),
    }
  }
  updateUI()
}
function fly() {
  if (free) return
  scaleFlight = null
  setWide(false)
  close()
  leaveLocal()
  transition = null
  free = true
  camera.rotation.order = 'YXZ'
  camera.rotation.setFromQuaternion(camera.quaternion, 'YXZ')
  updateUI()
}
$('#flight').onclick = fly
$('#orbit').onclick = () => travel(selected)
$('#logo').onclick = () => travel(byId.sun)
$('#reset').onclick = () => travel(selected)
function zoom(f) {
  scaleFlight = null
  if (terrain) {
    if (selected.detail) survey.zoom(f)
    else surface.zoom(f)
    return
  }
  if (rings) {
    ringY = clamp(ringY + 0.11 * (f - 1), -0.15, 0.22)
    return
  }
  if (free) {
    velocity = clamp(velocity / f, 0.125, 64)
    velocity = +velocity.toFixed(3)
    $('#telemetry').textContent = 'Скорость ×' + velocity.toLocaleString('ru')
  } else
    targetRadius = clamp(
      targetRadius * f,
      selected.r *
        (selected.kind === 'rock'
          ? 1.65
          : selected.id === 'hole'
            ? 1.17
            : selected.fx && selected.id !== 'rogue'
              ? 0.022
              : 1.04),
      wide ? Math.max(120000, radius) : Math.max(frameSize(), 8500),
    )
}
$('#plus').onclick = () => zoom(free ? 0.5 : 0.79)
$('#minus').onclick = () => zoom(free ? 2 : 1.265)
canvas.onwheel = (e) => {
  e.preventDefault()
  zoom(Math.exp(clamp(e.deltaY * 0.0017, -0.5, 0.5)))
}
const pointers = new Map(),
  ray = new Raycaster()
let moved = 0,
  pinch = 0
function hit(x, y) {
  ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera)
  const result = ray.intersectObjects(
    targets.filter((m) => m.visible && m.parent.visible),
    false,
  )[0]
  if (!result) return
  const data = result.object.userData
  return data.object || data.fragments?.[result.instanceId]
}
const dist = () =>
  Math.hypot(
    ...['clientX', 'clientY'].map((k) => [...pointers.values()][0][k] - [...pointers.values()][1][k]),
  )
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, e)
  moved = 0
  if (pointers.size === 2) pinch = dist()
}
canvas.onpointermove = (e) => {
  const last = pointers.get(e.pointerId)
  if (!last) return
  pointers.set(e.pointerId, e)
  const dx = e.clientX - last.clientX,
    dy = e.clientY - last.clientY
  moved += Math.abs(dx) + Math.abs(dy)
  if (pointers.size === 2) {
    const d = dist()
    if (d > 0 && pinch > 0) zoom(pinch / d)
    pinch = d
    moved = 100
  } else if (!transition) {
    if (terrain) {
      if (selected.detail) survey.look(dx, dy)
      else if (surface.height > 900) {
        yaw -= dx * 0.005
        pitch = clamp(pitch + dy * 0.005, -1.566, 1.566)
      } else surface.look(dx, dy)
      return
    }
    if (rings) {
      ringHeading -= dx * 0.004
      ringPitch = clamp(ringPitch - dy * 0.004, -1.45, 1.45)
      return
    }
    if (free) {
      camera.rotation.y -= dx * 0.004
      camera.rotation.x = clamp(camera.rotation.x - dy * 0.004, -1.565, 1.565)
    } else {
      if (moved > 5 && pointers.size === 1) setAutoOrbit(false)
      yaw -= dx * 0.005
      pitch = clamp(pitch + dy * 0.005, -1.566, 1.566)
    }
  }
}
canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId)
  if (moved > 5 || pointers.size || rings || terrain || wide) return
  const b = hit(e.clientX, e.clientY)
  if (open === 'details' && (!b || b === selected)) close()
  else if (b === selected && !free) details()
  else if (b) travel(b)
}
const motion = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyQ']
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (open) close()
    else if (autoOrbit) setAutoOrbit(false)
    else if (free || terrain || rings || wide || scaleFlight) travel(selected)
    return
  }
  if (open) return
  if (e.target === $('#sites') && e.code.startsWith('Arrow')) return
  if (motion.includes(e.code)) {
    if (!free && !terrain && !rings) fly()
    keys.add(e.code)
  }
  if (e.shiftKey) keys.add('Shift')
  if (e.repeat) return
  if (e.code === 'KeyK' || e.code === 'Slash') {
    e.preventDefault()
    catalog()
  }
  if (e.code === 'KeyO' && !e.metaKey && !e.ctrlKey && !e.altKey) orbitButton.click()
  if (e.code === 'KeyG') fullView()
  if (e.code === 'KeyM') openMap()
  if (e.code === 'KeyF') free || rings || terrain ? travel(selected) : fly()
  if (e.code === 'KeyR') travel(selected)
  if (e.code === 'KeyI' && !wide && !free && !terrain && !rings && !scaleFlight) details()
  if (e.code === 'KeyL' && !free && !wide && !scaleFlight) descend()
  if (e.code === 'Equal') $('#plus').click()
  if (e.code === 'Minus') $('#minus').click()
  if (e.code === 'ArrowRight') step(1)
  if (e.code === 'ArrowLeft') step(-1)
})
addEventListener('keyup', (e) => {
  keys.delete(e.code)
  if (!e.shiftKey) keys.delete('Shift')
})
addEventListener('blur', () => keys.clear())
for (const [code, label] of [
  ['KeyQ', '−'],
  ['KeyW', icon('up')],
  ['KeyE', '+'],
  ['KeyA', icon('left')],
  ['KeyS', icon('down')],
  ['KeyD', icon('right')],
]) {
  const btn = document.createElement('button')
  btn.innerHTML = label
  btn.onpointerdown = (e) => {
    btn.setPointerCapture(e.pointerId)
    keys.add(code)
  }
  btn.onpointerup = btn.onpointercancel = () => keys.delete(code)
  $('#pad').append(btn)
}
function move(dt) {
  const axis = (a, b) => Number(keys.has('Key' + a)) - Number(keys.has('Key' + b))
  const delta = V(axis('D', 'A'), 0, axis('S', 'W')).applyQuaternion(camera.quaternion)
  delta.y += axis('E', 'Q')
  if (delta.lengthSq() === 0) return
  let nearest = selected.instance ? camera.position.distanceTo(selected.pos) - selected.r : 400
  for (const b of bodies) nearest = Math.min(nearest, camera.position.distanceTo(b.pos) - (b.fx ? 0 : b.r))
  const speed = clamp((nearest + 0.18) * 1.3, 0.27, 270) * velocity * (keys.has('Shift') ? 5 : 1)
  camera.position.addScaledVector(delta.normalize(), dt * speed)
  extendSpace(camera.position)
  if (systems.length > 165) {
    const pinned = new Set([selected.system, ...chart.pinned(), ...[...saved].map((id) => byId[id]?.system)])
    for (const s of systems.slice()) {
      if (!s.star?.procedural || pinned.has(s) || s.pos.distanceTo(camera.position) < 4000) continue
      systems.splice(systems.indexOf(s), 1)
      for (const b of s.members) {
        bodies.splice(bodies.indexOf(b), 1)
        delete byId[b.id]
        if (!b.group) continue
        b.group.removeFromParent()
        b.group.traverse((obj) => {
          if (obj.material) obj.material.dispose()
          const k = targets.indexOf(obj)
          if (k !== -1) targets.splice(k, 1)
        })
      }
    }
  }
  for (const b of selected.instance ? [...bodies, selected] : bodies) {
    if ((!b.fx || b.id === 'rogue' || b.id === 'hole') && b.pos.distanceTo(camera.position) < b.r * 1.04)
      camera.position
        .sub(b.pos)
        .setLength(b.r * 1.04)
        .add(b.pos)
  }
}
function close() {
  if (open === 'chart') chart.unmount()
  open = ''
  panel.hidden = $('#backdrop').hidden = true
  document.body.classList.remove('detail')
  panel.innerHTML = ''
  keys.clear()
}
$('#backdrop').onclick = close
function show(name, title, content) {
  close()
  open = name
  panel.className = 'glass ' + name
  panel.hidden = false
  if (name === 'details') document.body.classList.add('detail')
  else $('#backdrop').hidden = false
  panel.innerHTML =
    '<div class="top"><h2>' +
    title +
    '</h2><button class="close" aria-label="Закрыть">' +
    icon('close') +
    '</button></div>' +
    content
  panel.scrollTop = 0
  $('.close').onclick = close
}
function row(b) {
  return (
    '<button class="row ' +
    (b === selected ? 'current' : '') +
    '" data-id="' +
    b.id +
    '">' +
    thumb(b) +
    '<span><strong>' +
    b.name +
    '</strong><small>' +
    b.type +
    (b.host ? ' · ' + b.host.name : '') +
    '</small></span>' +
    icon('right') +
    '</button>'
  )
}
function rows() {
  $$('.row').forEach((el) => (el.onclick = () => travel(byId[el.dataset.id])))
}
function details() {
  const b = selected
  const related = b.host
    ? [b.host]
    : b.kind === 'star'
      ? b.system.members.filter((i) => i.kind === 'planet')
      : b.kind === 'rock'
        ? b.system.members.filter((i) => i.kind === 'rock' && i !== b)
        : bodies.filter((i) => i.host === b)
  show(
    'details',
    b.name,
    '<h3>' +
      b.type +
      '</h3><p>' +
      b.desc +
      '</p>' +
      Object.entries(b.stats)
        .map(
          ([label, value]) =>
            '<div class="line"><span>' + label + '</span><strong>' + value + '</strong></div>',
        )
        .join('') +
      (b.instance
        ? '<small>Смоделированный объект. Номер, размер и форма условны.</small>'
        : b.system.imaginary
          ? '<small>Вымышленная система. Параметры и внешний вид созданы для исследования.</small>'
          : b.model
            ? '<small>Внешний вид показан условно.</small>'
            : '') +
      (related.length
        ? '<h3>' +
          (b.host
            ? 'Планета'
            : b.kind === 'star'
              ? 'Планеты'
              : b.kind === 'rock'
                ? 'Другие астероиды'
                : 'Спутники') +
          '</h3>' +
          related.map(row).join('')
        : ''),
  )
  rows()
}
$('#details').onclick = details
function catalog(scope) {
  let category = 'all'
  const cats = {
    all: 'Все',
    phenomenon: 'Явления',
    planet: 'Планеты',
    moon: 'Спутники',
    rock: 'Астероиды',
    star: 'Звёзды',
    saved: 'Избранное',
  }
  show(
    'catalog',
    scope?.name || 'Каталог',
    '<label class="searchbox">' +
      icon('search') +
      '<input type="search" placeholder="Найти объект или систему" aria-label="Поиск по каталогу"></label><div class="filters">' +
      Object.entries(cats)
        .map(([key, title]) => '<button data-cat="' + key + '">' + title + '</button>')
        .join('') +
      '</div><div id="results"></div><button id="shuffle">' +
      icon('shuffle') +
      'Случайный объект</button>',
  )
  const input = $('.searchbox input')
  const normalize = (s) =>
    s
      .toLowerCase()
      .replaceAll('ё', 'е')
      .trim()
      .replace(/^а-(?=[0-9])/, 'a-')
  function filter() {
    const q = normalize(input.value)
    if (q.startsWith('s')) resolve(q)
    const source = scope ? scope.members : [...wonders, ...bodies.filter((b) => !b.fx)]
    const extra =
      scope && scope !== systems[0]
        ? []
        : fragments.filter((b) => saved.has(b.id) || (q.length >= 3 && b.id.toLowerCase().includes(q)))
    const list = source
      .concat(extra)
      .filter(
        (b) =>
          (category === 'all' || category === b.kind || (category === 'saved' && saved.has(b.id))) &&
          normalize([b.name, b.system.name, b.type, b.host?.name, b.id, cats[b.kind]].join(' ')).includes(q),
      )
    let last = null
    $('#results').innerHTML =
      list
        .map((b) => {
          let title = ''
          if (b.system !== last) {
            title = '<h3>' + b.system.name + (b.system.imaginary ? ' · вымышленная' : '') + '</h3>'
            last = b.system
          }
          return title + row(b)
        })
        .join('') ||
      '<p>' +
        (category === 'saved' && !saved.size
          ? 'Чтобы сохранить объект, нажмите на закладку рядом с кнопкой «Подробнее».'
          : 'Объектов не найдено') +
        '</p>'
    $('#results').scrollTop = 0
    $$('.filters button').forEach((btn) => btn.classList.toggle('active', btn.dataset.cat === category))
    rows()
  }
  $$('.filters button').forEach(
    (btn) =>
      (btn.onclick = () => {
        category = btn.dataset.cat
        filter()
      }),
  )
  input.oninput = filter
  input.onkeydown = (e) => {
    if (e.code === 'Enter') $('.row')?.click()
  }
  $('#shuffle').onclick = () => {
    const options = $$('.row').filter((btn) => btn.dataset.id !== selected.id)
    if (options.length) options[Math.floor(Math.random() * options.length)].click()
    else notify('Выберите другую категорию')
  }
  filter()
  if (innerWidth > 740) input.focus()
}
$('#catalog').onclick = () => catalog()
$('#location').onclick = () =>
  catalog(selected.fx ? { members: wonders, name: 'Явления Вселенной' } : selected.system)
$('#settings').onclick = () => {
  show(
    'settings',
    'Настройки',
    Object.entries({
      labels: 'Названия объектов',
      orbits: 'Орбиты Солнечной системы',
      spin: 'Вращение небесных тел',
    })
      .map(
        ([k, v]) =>
          '<button class="line switch" role="switch" aria-checked="' +
          settings[k] +
          '" data-key="' +
          k +
          '">' +
          v +
          '<b></b></button>',
      )
      .join('') +
      '<h3>О модели</h3><small>Положение тел, освещение, размеры и расстояния в сцене условны. Высоты Земли и Луны основаны на картах <a href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/" target="_blank" rel="noopener">NASA Blue Marble</a> и <a href="https://svs.gsfc.nasa.gov/4720/" target="_blank" rel="noopener">NASA SVS / Ernie Wright, LOLA</a>. Мелкие детали, погода и местность других тел смоделированы. Линзирование и рассеяние света приближённые. Космические явления показаны на вымышленных примерах. В карточках реальных объектов указаны округлённые научные данные. Для газовых гигантов приведена температура в верхних слоях атмосферы.</small><small>Данные — <a href="https://science.nasa.gov/solar-system/" target="_blank" rel="noopener">NASA</a> и <a href="https://ssd.jpl.nasa.gov/sats/phys_par/" target="_blank" rel="noopener">JPL</a>. Текстуры с изменёнными цветами и освещением — <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>). Плутон — NASA/JHUAPL/SwRI. Энцелад — NASA/JPL/Space Science Institute.</small>',
  )
  $$('.switch').forEach(
    (el) =>
      (el.onclick = () => {
        const k = el.dataset.key
        settings[k] = !settings[k]
        el.setAttribute('aria-checked', settings[k])
        persist()
      }),
  )
}
$('#help').onclick = () =>
  show(
    'help',
    'Управление',
    '<p>Перетаскивайте звёздное небо, чтобы осмотреться. Меняйте масштаб колёсиком или двумя пальцами. Нажмите на небесное тело или его подпись, чтобы подлететь ближе.</p><p>Кнопка с круговой стрелкой справа запускает облёт любого объекта в режиме «Обзор», включая чёрную дыру и галактики. Масштаб можно менять на ходу. Для остановки нажмите значок паузы или перетащите изображение.</p><p>«К поверхности» включает полёт над местностью. Для Земли и Луны можно выбрать район в списке слева. Отдаляйтесь до вида целой планеты и приближайтесь обратно. Для выхода нажмите «На орбиту» или Esc.</p><h3>Обзор</h3>' +
      [
        ['Каталог', 'K'],
        ['Карта и маршрут', 'M'],
        ['Облёт и пауза', 'O'],
        ['Вид галактики', 'G'],
        ['Спуск и взлёт', 'L'],
        ['Сменить объект', '← →'],
        ['Подробнее', 'I'],
        ['Вернуть камеру', 'R'],
        ['Свободный полёт', 'F'],
      ]
        .map(([a, b]) => '<div class="line">' + a + '<kbd>' + b + '</kbd></div>')
        .join('') +
      '<h3>Свободный полёт</h3><p>Летите клавишами W A S D, меняйте высоту при помощи Q и E. Удерживайте Shift для ускорения. На сенсорном экране используйте стрелки и кнопки высоты слева. Кнопки справа меняют скорость.</p><small>Нажмите Esc для возврата к объекту. На карте выберите цель и нажмите «В маршрут». Добавьте другие объекты, затем нажмите «Начать полёт». На каждой остановке кнопка «Далее» ведёт к следующей цели. Адрес новой системы можно ввести в поиск, например S8:0:2.</small>',
  )
let audio, gain
$('#sound').onclick = async () => {
  if (!audio) {
    audio = new AudioContext()
    gain = audio.createGain()
    gain.gain.value = 0
    gain.connect(audio.destination)
    for (const f of [55, 82.41, 110, 110.18, 164.81, 220.12, 277.18, 329.63]) {
      const osc = audio.createOscillator(),
        amp = audio.createGain(),
        mod = audio.createOscillator(),
        depth = audio.createGain()
      osc.frequency.value = f
      mod.frequency.value = 0.022 + Math.random() * 0.07
      amp.gain.value = 4 / f
      depth.gain.value = 3.8 / f
      mod.connect(depth).connect(amp.gain)
      osc.connect(amp).connect(gain)
      osc.start()
      mod.start()
    }
  }
  await audio.resume()
  const playing = $('#sound').classList.toggle('active')
  gain.gain.setTargetAtTime(playing ? 0.46 : 0, audio.currentTime, 0.25)
  $('#sound').innerHTML = icon(playing ? 'sound' : 'muted')
  $('#sound').title = playing ? 'Выключить звук' : 'Включить звук'
  $('#sound').setAttribute('aria-label', $('#sound').title)
}
$('#expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notify('Полный экран недоступен в этом браузере')
  }
}
document.onfullscreenchange = () => {
  $('#expand').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')
  $('#expand').title = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'На весь экран'
  $('#expand').setAttribute('aria-label', $('#expand').title)
}
const markers = new Map()
function distanceTooFar(b) {
  return camera.position.distanceTo(b.pos) > 7400 || (b.fx && !b.group?.visible)
}
function labels() {
  const show = !terrain && !rings && settings.labels && !transition && open !== 'details'
  const used = []
  const visible = new Set()
  const distant = camera.position.distanceTo(selected.pos) > selected.r * 13
  const candidates =
    !free && distant && !wide && !scaleFlight
      ? [selected, ...bodies.filter((b) => b !== selected)]
      : free || distant
        ? bodies
        : selected.kind === 'star'
          ? selected.system.members
          : selected.kind === 'rock'
            ? bodies.filter((b) => b.kind === 'rock')
            : bodies.filter((b) => b.host === selected || b === selected.host)
  if (show)
    for (const b of candidates) {
      const tracked = b === selected && !free
      if (tracked ? wide || scaleFlight || !distant : distanceTooFar(b) || (selected.fx && !free && !distant))
        continue
      const distance = camera.position.distanceTo(b.pos)
      if (
        !tracked &&
        ((distance > 600 && b.kind !== 'star') || (distance > 45 && b.host && b.host !== selected))
      )
        continue
      if (b.kind === 'star' && b.system !== selected.system && !free && !distant) continue
      const p = b.pos.clone().project(camera)
      if (p.z > 1 || p.z < 0 || p.x < -1 || p.x > 1 || p.y < -1 || p.y > 1) continue
      const x = ((p.x + 1) * innerWidth) / 2,
        y = ((1 - p.y) * innerHeight) / 2
      const size = (b.r * innerHeight * 1.374) / distance
      const far = size < 3
      const padding = innerWidth < 741 ? 18 : 35
      let left = x + size + (far ? 7 : padding)
      const flip = !far && left + b.name.length * 7 + 14 > innerWidth - 12
      if (flip) left = x - size - padding
      if (
        (!flip && left + b.name.length * 7 + 14 > innerWidth) ||
        y < (innerWidth > 740 ? 95 : 125) ||
        y > innerHeight - (free ? 75 : 118)
      )
        continue
      if (!free && x < 300 && y > innerHeight * 0.54) continue
      const textX = left + (flip ? -1 : 1) * (b.name.length * 3.9 + 6)
      if (
        used.some(
          ([u, v, tx]) =>
            (Math.abs(u - x) < 55 ||
              Math.abs(tx - textX) < 119 ||
              Math.abs(tx - x) < 64 ||
              Math.abs(textX - u) < 64) &&
            Math.abs(v - y) < 32,
        )
      )
        continue
      const dir = b.pos.clone().sub(camera.position).normalize()
      if (
        !tracked &&
        b.system.members.some((other) => {
          if (other === b) return false
          const rel = other.pos.clone().sub(camera.position)
          const length = rel.dot(dir)
          return length > 0 && length < distance && rel.lengthSq() - length * length < other.r * other.r
        })
      )
        continue
      used.push([x, y, textX])
      let el = markers.get(b)
      if (!el) {
        el = document.createElement('button')
        el.textContent = b.name
        el.onclick = () => travel(b)
        $('#labels').append(el)
        markers.set(b, el)
      }
      el.className = 'marker' + (far ? ' far' : flip ? ' flip' : '')
      el.style.transform =
        'translate(' +
        Math.round(left) +
        'px,calc(' +
        Math.round(y) +
        'px - 50%))' +
        (flip ? ' translateX(-100%)' : '')
      visible.add(b)
    }
  for (const [b, el] of markers) {
    if (b.procedural && !byId[b.id]) {
      el.remove()
      markers.delete(b)
    } else el.hidden = !visible.has(b)
  }
}
let lastTime = performance.now()
function tick(now) {
  const dt = Math.min(0.085, Math.max(0, (now - lastTime) / 1000))
  lastTime = now
  if (open === 'chart') {
    requestAnimationFrame(tick)
    return
  }
  const w = innerWidth,
    h = innerHeight,
    mobile = w < 741
  const detail = open === 'details' && !free
  const dx =
    free || terrain || rings ? 0 : detail ? (mobile ? 0 : -218) : mobile || w / h < 1.17 ? 0 : w * 0.05
  const dy =
    free || rings || terrain
      ? 0
      : detail
        ? mobile
          ? -panel.offsetHeight * 0.5
          : 0
        : w / h < 1.17
          ? -0.115 * h
          : selected.detail
            ? -0.055 * h
            : -0.082 * h
  const smooth = 1 - Math.exp(-dt * 9)
  aimX += (dx - aimX) * smooth
  aimY += (dy - aimY) * smooth
  const fit = detail
    ? Math.min(
        1,
        mobile ? (h - panel.offsetHeight) / (0.72 * h) : (w - 465) / (w * (selected.rings ? 0.73 : 0.51)),
      )
    : 1
  detailScale += (Math.max(0.35, fit) - detailScale) * smooth
  camera.zoom = detailScale
  camera.setViewOffset(w, h, -aimX, -aimY, w, h)
  if (scaleFlight) {
    const f = scaleFlight
    f.t = Math.min(1, f.t + dt / 4.7)
    const t = MathUtils.smoothstep(f.t, 0, 1)
    targetRadius = radius = Math.exp(Math.log(f.from) * (1 - t) + Math.log(f.to) * t)
    pitch = f.startPitch + (f.endPitch - f.startPitch) * t
    if (f.t >= 1) {
      setWide(!f.back)
      scaleFlight = null
      if (f.landing) {
        terrain = true
        if (selected.detail) survey.enter(selected, camera, survey.place)
        document.body.classList.add('local')
        updateUI()
      }
    }
  }
  const hideOrbit = !canOrbit()
  if (hideOrbit && autoOrbit) setAutoOrbit(false)
  if (orbitButton.hidden !== hideOrbit) orbitButton.hidden = hideOrbit
  const surveying = terrain && selected.detail
  if (!surveying) camera.fov += (40 - camera.fov) * smooth
  if (transition) {
    const t = transition
    t.progress += dt / t.duration
    const u = MathUtils.smootherstep(t.progress, 0, 1)
    if (t.arc) {
      const orbit = new Quaternion().slerp(t.arc, u)
      const h = Math.exp(Math.log(t.startHeight) * (1 - u) + Math.log(t.endHeight) * u)
      camera.position
        .copy(t.from)
        .applyQuaternion(orbit)
        .multiplyScalar(selected.r + h)
        .add(selected.pos)
      const endLocal = t.destination.clone().premultiply(t.arc.clone().invert())
      camera.quaternion.slerpQuaternions(t.rotation, endLocal, u).premultiply(orbit)
    } else {
      camera.position
        .copy(t.start)
        .multiplyScalar((1 - u) ** 2)
        .addScaledVector(t.control, 2 * u * (1 - u))
        .addScaledVector(t.end, u * u)
      camera.quaternion.slerpQuaternions(t.rotation, t.destination, u)
    }
    if (u >= 1) transition = null
  } else if (rings) flyRings(dt)
  else if (free) move(dt)
  else if (surveying) {
    const height = survey.move(camera, dt, keys)
    $('#telemetry').textContent =
      'Высота · ' + height.toLocaleString('ru', { maximumFractionDigits: 1 }) + ' км'
    $('#coords').textContent = survey.coordinates()
  } else {
    if (terrain) {
      surface.updateHeight(dt, keys)
      const high = MathUtils.smoothstep(surface.height, 620, 1050)
      yaw += high * dt * (Number(keys.has('KeyA')) - Number(keys.has('KeyD')))
      pitch = clamp(pitch + high * dt * (Number(keys.has('KeyW')) - Number(keys.has('KeyS'))), -1.566, 1.566)
      targetRadius = selected.r * (1.022 + Math.max(0, surface.height - 620) / 940)
    }
    if (autoOrbit) {
      orbitRamp = Math.min(1, orbitRamp + dt)
      yaw -= orbitRate * dt * MathUtils.smoothstep(orbitRamp, 0, 1)
    }
    radius += (targetRadius - radius) * smooth
    const k =
      !wide && !scaleFlight
        ? 0
        : selected.id === 'galaxy'
          ? MathUtils.smoothstep(radius, 23000, 59000)
          : MathUtils.smoothstep(radius, 9000, 52500)
    const center = selected.pos.clone().lerp(V(3120, 0, -2270), k)
    camera.position.copy(center).addScaledVector(view(), radius)
    camera.lookAt(center)
    if (scaleFlight) setWide(k > 0.24)
  }
  ground = clamp(ground + (terrain && !surveying ? dt * 0.68 : -dt * 1.45), 0, 1)
  if ((terrain && !surveying) || rings)
    $('#telemetry').textContent = terrain
      ? 'Высота · ' + Math.round(surface.height) + ' усл. м'
      : 'Радиус · ' + ringR.toFixed(2) + ' R'
  if (!surveying)
    camera.near = rings
      ? 0.002
      : transition?.arc
        ? clamp((camera.position.distanceTo(selected.pos) - selected.r) * 0.02, 0.000003, 1.5)
        : free || transition
          ? 0.015
          : Math.min(20, Math.max(0.0005, (radius - selected.r) * 0.003))
  camera.updateProjectionMatrix()
  const opacity = ground * (1 - MathUtils.smoothstep(surface.height, 600, 1150))
  draw(dt, settings, selected, free, opacity, keys, surveying)
  labels()
  requestAnimationFrame(tick)
}
addEventListener('resize', () => {
  const previous = initialAspect
  initialAspect = innerWidth / innerHeight
  resize()
  if (
    !free &&
    !wide &&
    !terrain &&
    !rings &&
    !scaleFlight &&
    Math.abs(previous - initialAspect) > 0.04 &&
    radius < selected.r * 9
  )
    targetRadius = frameSize()
})
resize()
travel(selected, true)
requestAnimationFrame(tick)
