import { bodies, systems, wonders, random, byId, resolve, generate, sectorSize } from './universe.js'
import { icon } from './icons.js'
const $ = (q) => document.querySelector(q),
  $all = (q) => [...document.querySelectorAll(q)]
const rand = random(991),
  stars = []
for (let i = 0; i < 14800; i++) {
  const r = rand() ** 0.88 * 19400
  const a =
    (i % 4) * 1.571 + Math.log(0.15 + r / 13200) * 3.9 + 0.8 + (rand() + rand() - 1) * (0.35 + rand() ** 3)
  stars.push([3120 + r * Math.sin(a), -2270 + r * Math.cos(a), rand() ** 4])
}
export function atlas(travel, current) {
  let queue = [],
    chosen,
    origin,
    dispose = () => {},
    next
  const journey = $('#journey')
  function updateJourney() {
    journey.hidden = !queue.length
    if (queue.length) {
      journey.innerHTML =
        '<button id="continue">' +
        icon('fly') +
        'Далее · ' +
        queue[0].name +
        '</button><button id="abort" title="Снять маршрут">' +
        icon('close') +
        '</button>'
      $('#continue').onclick = next
      $('#abort').onclick = () => {
        queue = []
        updateJourney()
      }
    }
  }
  next = () => {
    const dest = queue.shift()
    if (dest) travel(dest)
    updateJourney()
  }
  function mount(container) {
    origin = current()
    chosen = queue.at(-1) || origin
    container.innerHTML =
      '<canvas id="chart" aria-label="Карта Вселенной"></canvas><div class="mapBox glass"><div class="top"><h2>Карта Вселенной</h2><button class="close" id="exitMap" aria-label="Закрыть">' +
      icon('close') +
      '</button></div><label class="searchbox">' +
      icon('search') +
      '<input autocomplete="off" type="search" placeholder="Объект или адрес сектора"></label><div id="find"></div><div id="plan"></div><div id="place"></div><button id="newSystem">' +
      icon('shuffle') +
      'Новая система</button></div><div id="mapZoom" class="glass zoom"><button id="mapPlus" title="Приблизить">' +
      icon('plus') +
      '</button><button id="mapMinus" title="Отдалить">' +
      icon('minus') +
      '</button></div><div id="mapScale">Млечный Путь</div>'
    const canvas = $('#chart'),
      ctx = canvas.getContext('2d')
    const input = $('#find').previousElementSibling.querySelector('input')
    let cx = 0,
      cz = 0,
      unit = 1,
      points = [],
      drag,
      dx = 0
    function fit() {
      unit = Math.min((innerWidth - (innerWidth > 740 ? 362 : 0)) / 9000, innerHeight / 8000)
      cx = cz = 0
    }
    function paint() {
      const w = innerWidth,
        h = innerHeight,
        mobile = w < 741,
        dpr = Math.min(devicePixelRatio, 2)
      const ox = mobile ? w / 2 : w / 2 + 184,
        oy = mobile ? h * 0.65 : h / 2
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.scale(dpr, dpr)
      const proj = (p) => [ox + (p.x - cx) * unit, oy + (p.z - cz) * unit]
      const dot = (x, y, r, c) => {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = c
        ctx.fill()
      }
      ctx.fillStyle = '#030713'
      ctx.fillRect(0, 0, w, h)
      const dust = ctx.createRadialGradient(
        ...proj({ x: 3120, z: -2270 }),
        0,
        ...proj({ x: 3120, z: -2270 }),
        14000 * unit,
      )
      dust.addColorStop(0, '#ffb07542')
      dust.addColorStop(0.21, '#537dc22c')
      dust.addColorStop(1, '#24306f00')
      ctx.fillStyle = dust
      ctx.fillRect(0, 0, w, h)
      for (const [x, z, k] of stars) {
        const u = ox + (x - cx) * unit,
          v = oy + (z - cz) * unit
        if (u < 0 || u > w || v < 0 || v > h) continue
        ctx.fillStyle = k > 0.75 ? '#accafa98' : '#789bde47'
        const d = Math.min(2.6, 0.72 + unit * 5 + k * 0.92)
        ctx.fillRect(u, v, d, d)
      }
      const step = 2 ** Math.ceil(Math.log2(105 / unit))
      ctx.lineWidth = 1
      ctx.strokeStyle = '#a5bdd412'
      ctx.beginPath()
      for (let x = (ox - cx * unit) % (unit * step); x < w; x += step * unit) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
      }
      for (let y = (oy - cz * unit) % (unit * step); y < h; y += step * unit) {
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
      }
      ctx.stroke()
      const stops = [origin, ...queue, ...(queue.at(-1) === chosen ? [] : [chosen])]
      ctx.beginPath()
      for (const [i, b] of stops.entries()) {
        const [x, y] = proj(b.pos)
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.setLineDash([6, 6])
      ctx.strokeStyle = '#ffd994'
      ctx.lineWidth = 1.6
      ctx.stroke()
      ctx.setLineDash([])
      const grid = []
      if (unit > 0.052) {
        for (let i = -5; i <= 5; i++)
          for (let j = -4; j <= 4; j++) {
            const x = i + Math.round(cx / sectorSize),
              z = j + Math.round(cz / sectorSize)
            if (Math.hypot(x, z) < 4.4) continue
            const id = 'S' + x + ':0:' + z
            const gen = random(
              [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261),
            )
            const ax = x + (gen() - 0.5) * 0.51
            gen()
            grid.push({
              id,
              name: id,
              pos: { x: ax * sectorSize, z: (z + (gen() - 0.5) * 0.51) * sectorSize },
              kind: 'star',
              procedural: true,
            })
          }
      }
      const list = new Map()
      for (const b of [
        chosen,
        origin,
        ...queue,
        ...wonders,
        byId.sun,
        ...systems.map((s) => s.star),
        ...grid,
        ...(unit > 0.38
          ? bodies.filter((b) => b.system === chosen.system || b.system === origin.system)
          : []),
      ]) {
        if (!b || list.has(b.id)) continue
        const [x, y] = proj(b.pos)
        if (x < -10 || x > w + 10 || y < -10 || y > h + 10) continue
        list.set(b.id, { x, y, b })
      }
      points = [...list.values()]
      const occupied = []
      ctx.font = '600 12px Manrope, sans-serif'
      points.forEach(({ x, y, b }) => {
        const highlight = stops.includes(b),
          c = highlight ? '#ffda99' : b.fx ? '#bcadff' : b.procedural ? '#6fd3eb' : '#d7e6ff'
        const size = highlight ? 5 : b.fx ? 4 : 2.5
        dot(x, y, size * 3, c + '19')
        dot(x, y, size, c)
        if (highlight) {
          ctx.beginPath()
          ctx.arc(x, y, 10, 0, Math.PI * 2)
          ctx.strokeStyle = c
          ctx.stroke()
        }
        const width = ctx.measureText(b.name).width
        if (occupied.some(([u, v, end]) => Math.abs(v - y) < 21 && end > x && u < x + width + 28)) return
        occupied.push([x, y, x + width + 28])
        ctx.fillStyle = c
        ctx.fillText(b.name, x + 14, y + 4)
      })
      $('#mapScale').textContent = 'Шаг сетки ' + step.toLocaleString('ru') + ' усл. ед.  ·  Вид сверху'
    }
    function zoom(f) {
      unit = Math.min(32, Math.max(0.009, unit * f))
      paint()
    }
    function choose(b, focus = true) {
      chosen = b
      if (focus) {
        const from = queue.at(-1) || origin
        const x = b.pos.x - from.pos.x,
          z = b.pos.z - from.pos.z
        cx = from.pos.x + x * 0.5
        cz = from.pos.z + z * 0.5
        unit = Math.min(
          8,
          ((innerWidth - (innerWidth > 740 ? 370 : 0)) * 0.63) / Math.max(1, Math.abs(x)),
          (innerHeight * 0.45) / Math.max(1, Math.abs(z)),
        )
        if (b === from) unit = 0.125
      }
      input.value = ''
      $('#find').innerHTML = ''
      refresh()
    }
    function refresh() {
      $('#plan').innerHTML = queue.length
        ? '<h3>Маршрут</h3>' +
          queue
            .map(
              (b, i) =>
                '<button data-remove="' + i + '">' + (i + 1) + '. ' + b.name + icon('close') + '</button>',
            )
            .join('')
        : ''
      $all('[data-remove]').forEach(
        (btn) =>
          (btn.onclick = () => {
            queue.splice(+btn.dataset.remove, 1)
            chosen = queue.at(-1) || origin
            refresh()
          }),
      )
      const same = chosen === (queue.at(-1) || origin)
      $('#place').innerHTML =
        '<div><strong>' +
        chosen.name +
        '</strong><small>' +
        chosen.type +
        ' · ' +
        (chosen.system.imaginary ? 'Модель' : chosen.system.name) +
        '</small></div><div class="cluster">' +
        (!same ? '<button class="glass pill" id="append">В маршрут</button>' : '') +
        '<button class="primary pill" id="start">' +
        (queue.length ? 'Начать полёт' : 'Лететь') +
        icon('fly') +
        '</button></div>'
      if (!same)
        $('#append').onclick = () => {
          queue.push(chosen)
          refresh()
        }
      $('#start').onclick = () => {
        if (!same || queue.length === 0) queue.push(chosen)
        next()
      }
      paint()
    }
    input.oninput = () => {
      const q = input.value.toLowerCase().trim().replaceAll('ё', 'е')
      if (q.startsWith('s')) resolve(q)
      const found = q
        ? bodies
            .filter((b) =>
              [b.name, b.type, b.system.name, b.id].join(' ').toLowerCase().replaceAll('ё', 'е').includes(q),
            )
            .slice(0, 9)
        : []
      $('#find').innerHTML =
        found
          .map((b) => '<button data-go="' + b.id + '">' + b.name + '<small>' + b.type + '</small></button>')
          .join('') || (q ? '<small>Попробуйте S8:0:2 или «Земля»</small>' : '')
      $all('[data-go]').forEach((btn) => (btn.onclick = () => choose(byId[btn.dataset.go])))
    }
    input.onkeydown = (e) => {
      if (e.key === 'Enter') $('#find button')?.click()
    }
    $('#mapPlus').onclick = () => zoom(1.7)
    $('#mapMinus').onclick = () => zoom(1 / 1.7)
    $('#newSystem').onclick = () => {
      const n = () => Math.floor((Math.random() - 0.5) * 30)
      choose(generate(n(), n(), n()))
    }
    canvas.onwheel = (e) => {
      e.preventDefault()
      zoom(Math.exp(Math.max(-0.45, Math.min(0.45, -e.deltaY * 0.002))))
    }
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      drag = e
      dx = 0
    }
    canvas.onpointermove = (e) => {
      if (!drag) return
      dx += Math.abs(drag.clientX - e.clientX) + Math.abs(drag.clientY - e.clientY)
      cx += (drag.clientX - e.clientX) / unit
      cz += (drag.clientY - e.clientY) / unit
      drag = e
      paint()
    }
    canvas.onpointerup = (e) => {
      drag = null
      if (dx > 5) return
      const entry =
        points.find(({ x, y }) => Math.hypot(x - e.clientX, y - e.clientY) < 15) ||
        points.find(
          ({ x, y, b }) =>
            Math.abs(y - e.clientY) < 10 &&
            e.clientX > x &&
            e.clientX < x + ctx.measureText(b.name).width + 14,
        )
      if (entry) choose(resolve(entry.b.id), false)
    }
    canvas.onpointercancel = () => {
      drag = null
    }
    fit()
    if (origin.pos.length() > 4300 || queue.length) choose(chosen)
    else refresh()
    addEventListener('resize', paint)
    dispose = () => {
      removeEventListener('resize', paint)
      updateJourney()
    }
  }
  return { mount, unmount: () => dispose(), pinned: () => queue.map((b) => b.system) }
}
