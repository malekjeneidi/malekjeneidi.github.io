// The replay dashboard. Every number comes from data.js and sensors.js.
(() => {
  const D = window.FP, S = window.FPS, N = D.failed.length, $ = i => document.getElementById(i), fail = Array.from(D.failed, Number), still = matchMedia('(prefers-reduced-motion:reduce)').matches
  const day = s => new Date(s.slice(0, 10) + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), usd = v => '$' + Math.round(v).toLocaleString('en-US'), num = v => v.toLocaleString('en-US')
  const t0 = new Date(D.start.replace(' ', 'T')).getTime(), dateOf = i => new Date(t0 + D.minute[i] * 6e4).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TEST = 1000
  const chosen = D.summary.model
  const st = { t: N, model: chosen, share: .2, check: 50, miss: 600, sensor: '469', play: false }

  // Which batch is each unit in, and how many of that batch get checked?
  const batch = new Int32Array(N).fill(-1); D.blocks.forEach(([a, b], k) => { for (let i = a; i < b; i++) batch[i] = k })
  const rank = i => D.ranks[st.model][i - 400], checked = i => { if (batch[i] < 0) return false; const [a, b] = D.blocks[batch[i]]; return rank(i) < Math.round((b - a) * st.share) / (b - a) }
  const y = Float32Array.from({ length: N }, (_, i) => i < 400 ? (Math.sin(i * 91.7) * 9871.31 % 1 + 1) % 1 : rank(i)), goal = Float32Array.from(y)
  const count = to => { let n = 0, c = 0, f = 0; for (let i = TEST; i < to; i++) { f += fail[i]; if (checked(i)) { n++; c += fail[i] } } return { n, c, f } }

  // Canvas setup shared by the four charts
  const ctx = {}, fit = id => { const c = $(id), w = c.clientWidth, h = c.clientHeight, r = Math.min(3, devicePixelRatio || 1); if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r) } const g = ctx[id] = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.font = '500 14px Mona,Arial,sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; return [g, w, h] }
  const L = 46, R = 8, X = (i, w) => L + i / N * (w - L - R)
  const text = (g, s, x, yy, a = 'left', c = '#a9b6d6') => { g.fillStyle = c; g.textAlign = a; g.fillText(s, x, yy) }
  const head = (g, w, h, top = 0) => { if (st.t >= N) return; const x = X(st.t, w); g.fillStyle = 'rgba(7,11,24,.0)'; const l = g.createLinearGradient(x - 60, 0, x, 0); l.addColorStop(0, 'rgba(143,177,255,0)'); l.addColorStop(1, 'rgba(143,177,255,.2)'); g.fillStyle = l; g.fillRect(x - 60, top, 60, h - top); g.fillStyle = '#dfe9ff'; g.fillRect(x - .75, top, 1.5, h - top) }

  function river() {
    const [g, w, h] = fit('river'), T = 26, B = 24, H = h - T - B, sm = w < 560, Y = v => T + v * H
    g.fillStyle = 'rgba(95,139,238,.05)'; g.fillRect(L, T, X(400, w) - L, H)
    if (st.share > 0) { D.blocks.forEach(([a, b]) => { const k = Math.round((b - a) * st.share) / (b - a); g.fillStyle = a >= TEST ? 'rgba(95,139,238,.24)' : 'rgba(95,139,238,.12)'; g.fillRect(X(a, w), T, X(b, w) - X(a, w), k * H) }); g.fillStyle = '#7fa6ff'; g.fillRect(X(400, w), Y(st.share) - .5, X(N, w) - X(400, w), 1) }
    g.fillStyle = '#51639f'; for (const i of [400, TEST]) g.fillRect(X(i, w), 6, 1, h - B - 6)
    text(g, sm ? 'Learning' : 'First 400 units teach the model', L + 4, 17); text(g, sm ? 'Choosing' : 'Units used to choose a model', X(400, w) + 8, 17); text(g, sm ? 'Final test' : 'Final test: units it has never seen', X(TEST, w) + 8, 17, 'left', '#edf2ff')
    text(g, 'Risky', L - 8, T + 12, 'right'); text(g, 'Safe', L - 8, T + H, 'right')
    const r = sm ? 1.7 : 2.5
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < Math.min(N, Math.ceil(st.t)); i++) {
      if (fail[i] !== pass) continue
      const age = clamp((st.t - i) / 9), pop = 1 - Math.pow(1 - age, 3), x = X(i + .5, w), yy = Y(y[i] * .97 + .015) - (1 - pop) * 30, learn = i < 400
      if (!pass) { g.globalAlpha = (learn ? .32 : checked(i) ? .95 : .55) * pop; g.fillStyle = checked(i) ? '#86a8ff' : '#4469cf'; g.beginPath(); g.arc(x, yy, r, 0, 7); g.fill() }
      else { const c = checked(i), q = (sm ? 3.4 : 5) * (1 + (1 - pop) * 1.6); g.globalAlpha = (learn ? .5 : 1) * pop; g.beginPath(); g.arc(x, yy, q, 0, 7); if (c || learn) { g.fillStyle = '#ff9ad4'; g.fill() } else { g.fillStyle = '#070b18'; g.fill(); g.strokeStyle = '#ff9ad4'; g.lineWidth = 2; g.stroke() } if (c) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, yy, q + 2.4, 0, 7); g.stroke() } }
    }
    g.globalAlpha = 1; head(g, w, h - B, 0)
    dates(g, w, h)
  }
  const ticks = [0, 250, 500, 750, 1000, 1250, 1500]
  const dates = (g, w, h) => ticks.forEach((i, k) => { if (w < 560 && k % 2) return; text(g, dateOf(i), X(i, w) > w - 34 ? w - 2 : X(i, w), h - 5, X(i, w) > w - 34 ? 'right' : i ? 'center' : 'left') })
  const edge = [0]; D.weeks.forEach((d, i) => edge.push(edge[i] + d.units))
  function weeks() {
    const [g, w, h] = fit('weeks'), T = 8, B = 24, max = .48, Y = v => h - B - v / max * (h - T - B)
    for (const v of [0, .2, .4]) { g.fillStyle = '#18224a'; g.fillRect(L, Y(v), w - L - R, 1); text(g, v * 100 + '%', L - 8, Y(v) + 5, 'right') }
    D.weeks.forEach((d, i) => { const a = X(edge[i], w), b = X(edge[i + 1], w); g.globalAlpha = st.t >= edge[i] ? 1 : .3; g.fillStyle = 'rgba(58,114,242,.22)'; g.fillRect(a, Y(d.staged_high), b - a, Y(d.staged_low) - Y(d.staged_high)); g.fillStyle = '#7fa0f0'; g.fillRect(a, Y(d.staged_centre) - .75, b - a, 1.5) })
    g.globalAlpha = 1; const pts = []
    D.weeks.forEach((d, i) => { if (st.t <= edge[i]) return; const e = Math.min(st.t, edge[i + 1]), full = e === edge[i + 1]; let f = 0; for (let k = edge[i]; k < Math.floor(e); k++) f += fail[k]; if (e - edge[i] < 12 && !full) return; pts.push([(X(edge[i], w) + X(e, w)) / 2, Y(Math.min(max, f / Math.max(1, Math.floor(e) - edge[i])))]) })
    g.strokeStyle = '#edf2ff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); pts.forEach(p => { g.beginPath(); g.arc(...p, 4.5, 0, 7); g.fillStyle = '#edf2ff'; g.fill(); g.strokeStyle = '#070b18'; g.lineWidth = 2; g.stroke() })
    head(g, w, h - B); dates(g, w, h)
  }

  // Heat map: painted once at one pixel per reading, then stretched
  const mean = a => { const b = a.filter(v => v != null); return b.length ? b.reduce((x, v) => x + clamp(v, -8, 8), 0) / b.length : 0 }
  const rows = Object.keys(S.sensors).sort((a, b) => mean(S.sensors[b].z.slice(-15)) - mean(S.sensors[a].z.slice(-15)))
  const img = document.createElement('canvas'); img.width = 62; img.height = rows.length
  { const g = img.getContext('2d'), px = g.createImageData(62, rows.length), mid = [13, 19, 43], lo = [63, 123, 255], hi = [255, 143, 203]
    rows.forEach((id, r) => S.sensors[id].z.forEach((v, c) => { const k = v == null ? 0 : Math.pow(clamp(Math.abs(v) / 7), .8), to = v < 0 ? lo : hi, o = (r * 62 + c) * 4; for (let j = 0; j < 3; j++) px.data[o + j] = mid[j] + (to[j] - mid[j]) * k; px.data[o + 3] = 255 })); g.putImageData(px, 0, 0) }
  function heat() {
    const [g, w, h] = fit('heat'), T = 5, H = h - 24 - T, x1 = X(st.t, w)
    g.imageSmoothingEnabled = false; const full = X(N, w) - L, a = X(1525, w) - L
    // the last point covers 42 units, the other 61 cover 25 each
    g.save(); g.beginPath(); g.rect(L, T, x1 - L, H); g.clip(); g.drawImage(img, 0, 0, 61, rows.length, L, T, a, H); g.drawImage(img, 61, 0, 1, rows.length, L + a, T, full - a, H); g.restore()
    g.strokeStyle = '#18224a'; g.strokeRect(L + .5, T + .5, full - 1, H - 1)
    const r = rows.indexOf(st.sensor), yy = (r + .5) / rows.length * H + T; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(L - 1, yy - 2.5, full + 2, 5); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(L - 4, yy); g.lineTo(L - 12, yy - 5); g.lineTo(L - 12, yy + 5); g.fill()
    head(g, w, H + T, T); dates(g, w, h)
  }

  function one() {
    const s = S.sensors[st.sensor], [g, w, h] = fit('one'), B = 24, T = 10, z = s.z.map(v => v == null ? null : clamp(v, -32, 32)), m = Math.max(9, ...z.map(v => Math.abs(v || 0))) * 1.08, Y = v => T + (1 - (v + m) / (2 * m)) * (h - T - B), P = i => X(Math.min(i * 25 + 12.5, N - 21), w)
    g.fillStyle = 'rgba(58,114,242,.16)'; g.fillRect(X(400, w), Y(s.lim), X(N, w) - X(400, w), Y(-s.lim) - Y(s.lim)); g.fillStyle = 'rgba(95,139,238,.06)'; g.fillRect(L, T, X(400, w) - L, h - T - B)
    g.fillStyle = '#2b3a6c'; g.fillRect(L, Y(0), w - L - R, 1); for (const v of [s.lim, -s.lim]) { g.fillStyle = '#7fa6ff'; g.fillRect(X(400, w), Y(v), X(N, w) - X(400, w), 1) }
    text(g, 'Outside the band counts as a move', X(400, w) + 8, Y(-s.lim) + 18); text(g, '0', L - 10, Y(0) + 5, 'right'); text(g, '+' + s.lim.toFixed(1), L - 6, Y(s.lim) + 5, 'right'); text(g, '−' + s.lim.toFixed(1), L - 6, Y(-s.lim) + 5, 'right')
    g.strokeStyle = '#8fb1ff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); let on = false; z.forEach((v, i) => { if (v == null) { on = false; return } on ? g.lineTo(P(i), Y(v)) : g.moveTo(P(i), Y(v)); on = true }); g.stroke()
    z.forEach((v, i) => { if (v != null && i > 15 && Math.abs(v) > s.lim) { g.beginPath(); g.arc(P(i), Y(v), 5, 0, 7); g.fillStyle = '#ff9ad4'; g.fill(); g.strokeStyle = '#070b18'; g.lineWidth = 2; g.stroke() } })
    dates(g, w, h); $('sName').textContent = 'Sensor ' + st.sensor
    $('sNote').textContent = s.moved != null ? `Moved ${s.dir} on ${day(s.on)}, two points in a row outside the limits. Measured in standard deviations from the first 400 units.` : 'Never went outside the limits twice in a row. Measured in standard deviations from the first 400 units.'
  }

  function tiles() {
    const t = Math.max(1, Math.floor(st.t)), w = D.week[t - 1], from = edge[w]; let f = 0, wf = 0; for (let i = 0; i < t; i++) { f += fail[i]; if (i >= from) wf += fail[i] }
    const r = count(t), out = D.points.out[Math.min(61, Math.floor((t - 1) / 25))], early = t <= TEST
    $('tiles').innerHTML = [[num(t), 'units tested'], [f, 'failed so far', 1], [(wf / (t - from) * 100).toFixed(1) + '%', 'failed this week'], [t <= 400 ? '0' : out, 'sensors outside limits now'], [early ? '–' : num(r.n), early ? 'checks start with the final test' : 'checked in the final test'], [early ? '–' : `${r.c} of ${r.f}`, early ? 'from unit 1,001' : 'failures caught in the final test', 1]].map(([b, s, p]) => `<div${p ? ' class="p"' : ''}><b>${b}</b><span>${s}</span></div>`).join('')
    $('when').textContent = dateOf(t - 1) + ', 2008'; $('time').value = t; $('time').style.setProperty('--p', (t - 1) / (N - 1) * 100 + '%'); $('time').setAttribute('aria-valuetext', `Unit ${t}, ${dateOf(t - 1)}`)
  }
  function costs() {
    const r = count(N), units = N - TEST, rows = [['Check nothing', 0, 0], [`Check ${Math.round(st.share * 100)}%, your setting`, r.n, r.c], ['Check everything', units, r.f]].map(([n, k, c]) => ({ n, k, m: r.f - c, a: k * st.check, b: (r.f - c) * st.miss })), top = Math.max(...rows.map(x => x.a + x.b)) || 1, best = Math.min(...rows.map(x => x.a + x.b))
    $('cost').innerHTML = rows.map(x => `<div class="cost"><b>${x.n}${x.a + x.b === best ? ' <em>Lowest</em>' : ''}</b><b>${usd(x.a + x.b)}</b><div><i style="width:${x.a / top * 100}%"></i><i style="width:${x.b / top * 100}%"></i></div><small>${usd(x.a)} on ${num(x.k)} checks</small><small>${usd(x.b)} on ${x.m} missed</small></div>`).join('')
    const exp = (r.n / units * r.f).toFixed(1), even = units / r.f, q = st.miss / st.check
    $('costNote').textContent = `Checking the same number at random would catch about ${exp} of ${r.f}. Your setting catches ${r.c}. A miss costs ${q < 10 ? q.toFixed(1) : Math.round(q)} checks here, and checking everything pays above about ${Math.round(even)}.`
    $('shareOut').textContent = Math.round(st.share * 100) + '%'; $('share').style.setProperty('--p', st.share * 100 + '%')
    const m = D.models.find(v => v.model === st.model)
    $('modelNote').textContent = m.chosen ? 'This is the model the rules picked before the final test.' : 'The rules did not pick this model. Its result here is a look back, not a fair test.'
  }
  const M = D.models.slice().sort((a, b) => b.chosen - a.chosen || b.shuffled_auc - a.shuffled_auc), pc = v => Math.round(v * 100) + '%'
  function models() {
    const el = $('models'), w = el.clientWidth, sm = w < 640, l = sm ? 0 : 300, rh = sm ? 64 : 46, h = M.length * rh + 34, x = v => l + 14 + (v - .4) / .4 * (w - l - 40), f = 'font-family="Mona"'
    let o = `<svg width="${w}" height="${h}" role="img" aria-label="Scores for seven models. All the numbers are in the table below.">`
    for (const v of [.4, .5, .6, .7, .8]) o += `<line x1="${x(v)}" x2="${x(v)}" y1="0" y2="${h - 28}" stroke="${v === .5 ? '#6c7fba' : '#18224a'}"/><text x="${x(v)}" y="${h - 6}" text-anchor="middle">${v === .5 ? (sm ? '50%' : '50%, coin flip') : pc(v)}</text>`
    M.forEach((m, i) => { const y0 = i * rh + (sm ? 46 : 24); o += `<text x="0" y="${sm ? y0 - 20 : y0 + 5}" class="${m.chosen ? 'hi' : ''}">${m.model}${m.chosen ? ', picked' : ''}</text><line x1="${x(Math.max(.4, m.later_low))}" x2="${x(m.later_high)}" y1="${y0}" y2="${y0}" stroke="#ff9ad4" stroke-width="3" stroke-linecap="round" opacity=".4"/><circle cx="${x(m.shuffled_auc)}" cy="${y0}" r="6.5" fill="#070b18" stroke="#8fb1ff" stroke-width="2.5"/><circle cx="${x(m.later_auc)}" cy="${y0}" r="7" fill="#ff9ad4" stroke="#070b18" stroke-width="2"/>` })
    el.innerHTML = o + '</svg>'
  }
  $('table').innerHTML = '<tr><th>Model</th><th>Usual test</th><th>Choosing units</th><th>Later units</th><th>Likely range</th><th>Caught, checking 20%</th></tr>' + M.map(m => `<tr><td>${m.model}${m.chosen ? ' (picked)' : ''}</td><td>${(m.shuffled_auc * 100).toFixed(1)}%</td><td>${(m.choose_auc * 100).toFixed(1)}%</td><td>${(m.later_auc * 100).toFixed(1)}%</td><td>${pc(m.later_low)} to ${pc(m.later_high)}</td><td>${m.later_caught} of 28</td></tr>`).join('')

  // Moving parts
  let raf = 0, last = 0, busy = false
  const paint = () => { river(); weeks(); heat(); tiles() }
  function frame(t) {
    const dt = Math.min(50, t - last); last = t; busy = false
    if (st.play) { st.t = Math.min(N, st.t + dt * N / 38000); if (st.t >= N) setPlay(false) }
    for (let i = 400; i < N; i++) { const d = goal[i] - y[i]; if (Math.abs(d) > .0008) { y[i] += still ? d : d * (1 - Math.exp(-dt / 130)); busy = true } else y[i] = goal[i] }
    paint(); if (st.play || busy) raf = requestAnimationFrame(frame); else raf = 0
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame) } }
  const setPlay = v => { st.play = v; $('play').textContent = v ? 'Pause' : st.t >= N ? 'Play' : 'Continue'; if (v) wake() }
  $('play').onclick = () => { if (!st.play && st.t >= N) st.t = 1; setPlay(!st.play) }
  $('time').oninput = e => { st.t = +e.target.value; setPlay(false); wake() }
  $('share').oninput = e => { st.share = e.target.value / 100; costs(); wake() }
  $('model').innerHTML = M.map(m => `<option value="${m.model}">${m.model}${m.chosen ? ' (picked)' : ''}</option>`).join(''); $('model').onchange = e => { st.model = e.target.value; for (let i = 400; i < N; i++) goal[i] = rank(i); costs(); wake() }
  for (const [id, k] of [['cCheck', 'check'], ['cMiss', 'miss']]) $(id).oninput = e => { const v = +e.target.value; if (v > 0) { st[k] = v; costs() } }
  const ids = Object.keys(S.sensors).sort((a, b) => a - b), mv = ids.filter(i => S.sensors[i].moved != null)
  $('sensor').innerHTML = `<optgroup label="Moved">${mv.map(i => `<option>${i}</option>`).join('')}</optgroup><optgroup label="Did not move">${ids.filter(i => !mv.includes(i)).map(i => `<option>${i}</option>`).join('')}</optgroup>`
  const pick = id => { st.sensor = id; $('sensor').value = id; one(); wake() }; $('sensor').onchange = e => pick(e.target.value)
  const rowAt = e => rows[clamp(Math.floor((e.offsetY - 5) / ($('heat').clientHeight - 29) * rows.length), 0, rows.length - 1)]
  $('heat').onclick = e => pick(rowAt(e)); $('heat').onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); pick(rows[clamp(rows.indexOf(st.sensor) + d, 0, rows.length - 1)]) } }

  const tip = $('tip'), hover = (id, f) => { const c = $(id); c.addEventListener('pointermove', e => { const w = c.clientWidth, i = Math.floor((e.offsetX - L) / (w - L - R) * N), t = i >= 0 && i < N && f(i, e, w, c.clientHeight); tip.hidden = !t; if (t) { tip.textContent = t; const b = tip.getBoundingClientRect(); tip.style.left = clamp(e.clientX + 16, 8, innerWidth - b.width - 8) + 'px'; tip.style.top = Math.max(8, e.clientY - b.height - 14) + 'px' } }); c.addEventListener('pointerleave', () => { tip.hidden = true }) }
  hover('river', (i, e, w, h) => { let b = -1, bd = 170; for (let k = Math.max(0, i - 25); k < Math.min(st.t, i + 25); k++) { const d = (X(k + .5, w) - e.offsetX) ** 2 + (26 + (y[k] * .97 + .015) * (h - 50) - e.offsetY) ** 2 - fail[k] * 30; if (d < bd) { bd = d; b = k } } return b >= 0 && `Unit ${num(b + 1)}, ${dateOf(b)}\n${fail[b] ? 'Failed' : 'Passed'}${b >= 400 ? (checked(b) ? ', checked' : ', not checked') + `\nRiskier than ${Math.round((1 - rank(b)) * 100)}% of its batch` : ''}` })
  hover('weeks', i => { const d = D.weeks[D.week[i]]; return i < st.t && `Week of ${day(d.week_start)}\n${d.failures} of ${d.units} failed (${(d.fail_rate * 100).toFixed(1)}%)\nChance allows ${(d.staged_low * 100).toFixed(1)}% to ${(d.staged_high * 100).toFixed(1)}%` })
  hover('heat', (i, e) => { const id = rowAt(e), p = Math.min(61, Math.floor(i / 25)), v = S.sensors[id].z[p]; return i < st.t && `Sensor ${id}, ${day(D.points.date[p])}\n${v == null ? 'No reading' : `${Math.abs(v)} standard deviations ${v < 0 ? 'below' : 'above'} normal`}` })
  hover('one', i => { const p = Math.min(61, Math.floor(i / 25)), v = S.sensors[st.sensor].z[p]; return `${day(D.points.date[p])}\n${v == null ? 'No reading' : `${Math.abs(v)} standard deviations ${v < 0 ? 'below' : 'above'} normal`}` })

  const all = () => { costs(); one(); models(); wake() }
  $('sensor').value = st.sensor; all(); addEventListener('resize', all); document.fonts?.ready.then(all)
  // In the window, the replay runs once by itself so the page never looks static
  if (!still) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); setTimeout(() => { if (st.t >= N && !st.play) { st.t = 1; setPlay(true) } }, 700) } }, { threshold: .15 }).observe($('replay'))
})()
