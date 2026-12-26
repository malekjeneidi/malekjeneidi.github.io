// "Run the line": four real weeks (units 1,001 to 1,567) on a 3D line. You choose what to check, week by week.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { BG, buildFab, roomLight } from './fab.js'

const D = window.FP, $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion:reduce)').matches
const CHECK = 50, MISS = 900, usd = v => '$' + Math.round(v).toLocaleString('en-US'), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t
const day = (s, add = 0) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + add); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }

/* The rules of the game ------------------------------------------------------------------------- */
const rank = D.ranks[D.summary.model], units = Array.from({ length: D.failed.length - 1000 }, (_, j) => ({ i: j + 1000, bad: D.failed[j + 1000] === '1', alarm: rank[j + 600] < .2, week: D.week[j + 1000] }))
const weekIds = [...new Set(units.map(u => u.week))], weeks = weekIds.map(w => units.filter(u => u.week === w)), PLANS = ['Ship everything', 'Trust the alarm', 'Check everything']
const checks = (u, p) => p === 2 || (p === 1 && u.alarm)
const score = (w, p) => { let n = 0, caught = 0, missed = 0; for (const u of weeks[w]) { const c = checks(u, p); n += c; if (u.bad) c ? caught++ : missed++ } return { n, caught, missed, units: weeks[w].length, cost: n * CHECK + missed * MISS } }
const table = weeks.map((_, w) => [0, 1, 2].map(p => score(w, p))), total = plan => plan.reduce((s, p, w) => s + table[w][p].cost, 0)
const all = []; for (let k = 0; k < 81; k++) { const plan = [k % 3, Math.floor(k / 3) % 3, Math.floor(k / 9) % 3, Math.floor(k / 27)]; all.push({ plan, cost: total(plan) }) } all.sort((a, b) => a.cost - b.cost)
window.__run = { all, table }

let picks = [], phase = 'choose', money = 0
const panel = $('panel'), before = D.weeks[weekIds[0] - 1]
function choose() {
  phase = 'choose'; const w = picks.length, last = w ? table[w - 1][picks[w - 1]] : null, d = D.weeks[weekIds[w]], rate = w ? D.weeks[weekIds[w - 1]].fail_rate : before.fail_rate
  $('week').innerHTML = `Week ${w + 1} of 4<i>${day(d.week_start)} to ${day(d.week_start, w === 3 ? 4 : 6)}, 2008</i>`
  panel.innerHTML = (last ? `<div class="told"><h2>${last.missed ? `Customers sent back ${last.missed}` : 'Nothing came back'}</h2><p>You ran ${last.n} ${last.n === 1 ? 'check' : 'checks'}, caught ${last.caught} and missed ${last.missed}. Week ${w} cost <b>${usd(last.cost)}</b>.</p></div>`
    : `<div class="told"><h1>Run the line</h1><p>You are in charge of quality for four real weeks. A check costs <b>$${CHECK}</b>. A bad unit that reaches a customer costs <b>$${MISS}</b>. Spend as little as you can.</p></div>`)
    + `<div class="ask2"><h3 id="choose">Last week ${(rate * 100).toFixed(1)}% failed. This week’s ${d.units} units are ready.</h3><div class="picks">${[['Ship everything', 'No checks. Hope for the best.'], ['Trust the alarm', `Check the ${table[w][1].n} it calls riskiest.`], ['Check everything', `${d.units} checks, ${usd(d.units * CHECK)}.`]].map(([b, t], p) => `<button type="button" data-p="${p}"><b>${b}</b>${t}</button>`).join('')}</div></div>`
  panel.querySelectorAll('[data-p]').forEach(b => b.onclick = () => run(+b.dataset.p)); panel.classList.remove('quiet'); if (w) panel.querySelector('[data-p]').focus({ preventScroll: true })
}
function run(p) {
  picks.push(p); phase = 'run'; const w = picks.length - 1
  panel.classList.add('quiet'); panel.innerHTML = `<div class="live"><p><b id="n1">0</b>shipped</p><p><b id="n2">0</b>checked</p><p class="r"><b id="n3">0</b>caught</p><button type="button" class="btn" id="skip">Skip ahead</button></div>`
  $('skip').onclick = () => line?.skip(); line ? line.run(w, p) : setTimeout(() => done(w, p), 300)
}
function done(w, p) { money += table[w][p].cost; $('money').textContent = usd(money); picks.length < 4 ? choose() : finish() }
function finish() {
  phase = 'end'; const mine = total(picks), better = all.filter(a => a.cost < mine).length, best = all[0], W = 520, H = 150, lo = all[0].cost, hi = all[80].cost, bins = 20, h = Array(bins).fill(0), bin = c => Math.min(bins - 1, Math.floor((c - lo) / (hi - lo) * bins)); all.forEach(a => h[bin(a.cost)]++); const top = Math.max(...h), me = bin(mine)
  const row = (n, c, me) => `<li${me ? ' class="me"' : ''}><span>${n}</span><b>${usd(c)}</b></li>`, place = better + 1
  $('week').innerHTML = 'Four weeks done<i>Sep 22 to Oct 17, 2008</i>'
  panel.innerHTML = `<div class="end"><div><h2>${place === 1 ? 'The best plan there was' : `You beat ${all.filter(a => a.cost > mine).length} of 80 other plans`}</h2><p>You spent <b>${usd(mine)}</b>. There are 81 ways to play these four weeks, and the cheapest cost ${usd(best.cost)}.</p>
  <ul class="table">${row('You', mine, 1)}${row('Ship everything, every week', total([0, 0, 0, 0]))}${row('Trust the alarm, every week', total([1, 1, 1, 1]))}${row('Check everything, every week', total([2, 2, 2, 2]))}${row('Perfect hindsight', best.cost)}</ul></div>
  <div><h3>All 81 plans, by cost</h3><svg viewBox="0 0 ${W} ${H + 26}" role="img" aria-label="Costs of all 81 plans. Yours is number ${place}.">${h.map((v, i) => `<rect x="${i * W / bins + 1.5}" width="${W / bins - 3}" y="${H - v / top * (H - 26)}" height="${v / top * (H - 26)}" fill="${i === me ? '#ffd21f' : '#5b5542'}"/>`).join('')}<text class="hi" x="${clamp((me + .5) * W / bins, 20, W - 20)}" y="${H - h[me] / top * (H - 26) - 8}" text-anchor="middle">You</text><text x="0" y="${H + 20}">${usd(lo)}</text><text x="${W}" y="${H + 20}" text-anchor="end">${usd(hi)}</text></svg>
  <p>${mine === best.cost ? 'Well played, but some of that was luck.' : `The cheapest plan was to ${best.plan.map((v, i) => `${['ship', 'trust the alarm', 'check everything'][v]} in week ${i + 1}`).join(', ').replace(/,([^,]*)$/, ' and$1')}.`} Nobody could have known that in advance. That is why the real answer is a rule, not a guess: a miss costs 18 checks here, and checking everything pays at about 20.</p>
  <p>Trusting the alarm every week beats shipping by ${usd(total([0, 0, 0, 0]) - total([1, 1, 1, 1]))}, less than the cost of one miss. Luck alone can do that.</p>
  <div class="btns"><button type="button" class="btn full" id="again">Play again</button><button type="button" class="btn" id="copy">Copy my result</button><a class="btn" href="index.html#pay">See the rule</a></div></div></div>`
  panel.classList.remove('quiet'); panel.scrollTop = 0
  $('again').onclick = () => { picks = []; money = 0; $('money').textContent = '$0'; line?.clear(); choose() }
  $('copy').onclick = e => { const b = e.target, t = `I ran a chip factory for four weeks and spent ${usd(mine)}, plan ${place} of 81. Try it: https://malekjeneidi.github.io/first-pass/run.html`; navigator.clipboard?.writeText(t).then(() => { b.textContent = 'Copied' }).catch(() => { b.textContent = 'Couldn’t copy' }) }
}

/* The 3D line ----------------------------------------------------------------------------------- */
let line = null
function build() {
  const canvas = $('scene'), gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.setClearColor(BG)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .1, 90); scene.environment = roomLight(gl); scene.fog = new THREE.FogExp2(BG, .042)
  const key = new THREE.DirectionalLight('#ffe9ae', 1.5); key.position.set(-3, 9, 6); scene.add(key)
  const narrow = innerWidth < 900, { fab, move, mats } = buildFab({ half: 4.5, length: 40, carsUntil: 1.2, mirror: !narrow }); fab.position.z = -4; scene.add(fab)
  const add = (g, m, x, y, z, into = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); into.add(o); return o }, lit = c => new THREE.MeshBasicMaterial({ color: c })

  // Belt, legs and the scanning gate
  const Z0 = -17, Z1 = 2.6, GATE = -3.4, beltTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#211f18'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#37332a'; for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 64, 3); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 44); t.anisotropy = 8; return t })()
  const belt = add(new THREE.PlaneGeometry(.62, Z1 - Z0), new THREE.MeshStandardMaterial({ map: beltTex, roughness: .5, metalness: .4 }), 0, .93, (Z0 + Z1) / 2); belt.rotation.x = -Math.PI / 2
  add(new RoundedBoxGeometry(.86, .2, Z1 - Z0 + .1, 3, .03), mats.white, 0, .815, (Z0 + Z1) / 2); for (const x of [-.39, .39]) { add(new THREE.BoxGeometry(.07, .06, Z1 - Z0), mats.steel, x, .95, (Z0 + Z1) / 2); add(new THREE.BoxGeometry(.012, .02, Z1 - Z0), lit('#ffd21f'), x * 1.12, .84, (Z0 + Z1) / 2) }
  for (let z = Z0 + 1; z < Z1; z += 2.2) for (const x of [-.32, .32]) add(new THREE.BoxGeometry(.08, .8, .08), mats.dark, x, .4, z)
  const gate = new THREE.Group(); gate.position.set(0, 0, GATE); scene.add(gate)
  for (const x of [-.78, .78]) add(new RoundedBoxGeometry(.36, 2.1, .9, 4, .05), mats.white, x, 1.05, 0, gate); add(new RoundedBoxGeometry(1.92, .5, .9, 4, .06), mats.white, 0, 2.14, 0, gate); add(new THREE.BoxGeometry(1.94, .06, .92), mats.dark, 0, 1.86, 0, gate)
  const lamp = lit('#ffd21f'); add(new THREE.BoxGeometry(1.1, .05, .05), lamp, 0, 1.84, .44, gate); for (const x of [-.6, .6]) add(new THREE.BoxGeometry(.03, .7, .05), lamp, x, 1.3, .45, gate)
  const beamM = new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: 2 }), beam = add(new THREE.PlaneGeometry(1.16, .86), beamM, 0, 1.38, 0, gate), spot = new THREE.PointLight('#ffc21a', 0, 4); spot.position.set(0, 1.5, 0); gate.add(spot)
  { const c = document.createElement('canvas'); c.width = 512; c.height = 110; const g = c.getContext('2d'); g.fillStyle = '#0d0c09'; g.fillRect(0, 0, 512, 110); g.fillStyle = '#ffd21f'; g.font = '800 74px Saira, Arial Narrow, Arial'; g.textAlign = 'center'; g.fillText('TEST GATE', 256, 81); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = add(new THREE.PlaneGeometry(1.5, .32), new THREE.MeshBasicMaterial({ map: t }), 0, 2.15, .456, gate) }

  // Racks: shipped on the right, caught on the left
  const cols = 27, gap = narrow ? .064 : .108, rows = Math.ceil(567 / cols), RX = narrow ? .74 : 2.72, RZ = narrow ? -1.5 : -1.5, turn = narrow ? 0 : .34, rack = (x, w, h, ry, y = 1.72) => { const r = new THREE.Group(); r.position.set(x, y, RZ); r.rotation.y = ry; scene.add(r); add(new RoundedBoxGeometry(w + .22, h + .22, .08, 3, .03), mats.dark, 0, 0, -.07, r); const f = lit(x > 0 ? '#6d6447' : '#ff4f3a'); add(new THREE.BoxGeometry(w + .24, .022, .03), f, 0, h / 2 + .11, 0, r); add(new THREE.BoxGeometry(w + .24, .022, .03), f, 0, -h / 2 - .11, 0, r); r.updateMatrixWorld(); return r }
  const ry = narrow ? 3.0 : 1.72, ship = rack(RX, cols * gap, rows * gap, -turn, ry), LW = narrow ? .8 : 1.9, LH = narrow ? 1.344 : 2.27, bin = rack(narrow ? -1.02 : -2.5, LW, LH, turn, ry), LC = 5, LG = LW / LC
  // Wafers
  const M = 567, geo = new THREE.CylinderGeometry(.155, .155, .022, 40), badA = new THREE.InstancedBufferAttribute(new Float32Array(M), 1), litA = new THREE.InstancedBufferAttribute(new Float32Array(M), 1); badA.setUsage(THREE.DynamicDrawUsage); litA.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aBad', badA); geo.setAttribute('aLit', litA)
  const mat = new THREE.MeshPhysicalMaterial({ color: '#a4a9a8', metalness: .92, roughness: .2, clearcoat: .6 })
  mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBad,aLit;varying vec3 vS;varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=vec3(aBad,aLit,normal.y);vL=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vS;varying vec3 vL;')
    .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 g=abs(fract(vL.xz/.034)-.5);float grid=smoothstep(.42,.47,max(g.x,g.y))*step(.5,vS.z)*step(length(vL.xz),.145);diffuseColor.rgb*=1.-grid*.75;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.04,.015)*(1.-grid*.7),vS.x);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat an=atan(vL.z,vL.x);totalEmissiveRadiance+=vS.x*(1.-grid*.8)*vec3(1.,.04,.015)*.4+(1.-vS.x)*(1.-grid)*(mix(vec3(.9,.55,.05),vec3(.2,.5,.5),length(vL.xz)/.155)*pow(abs(cos(an-.7)),10.)*.4+vS.y*vec3(1.,.62,.05)*.9);') }
  const mesh = new THREE.InstancedMesh(geo, mat, M); mesh.frustumCulled = false; scene.add(mesh)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), a = new THREE.Vector3(), sc = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0)

  // Every wafer's position is worked out from the clock, so the motion is smooth at any frame rate
  const SPEED = 3.7, items = Array(M).fill(null); let shipN = 0, binN = 0, week = -1, plan = 0, clock = 0, end = 0, busy = false, fast = 1, revealAt = 0, time = 0
  const slot = (it, out) => { if (it.caught) { const c = it.slot % LC, r = Math.floor(it.slot / LC); out.set((c + .5) * LG - LW / 2, LH / 2 - (r + .5) * LG, .02).applyMatrix4(bin.matrixWorld); return [turn, LG * 2.5] } const c = it.slot % cols, r = Math.floor(it.slot / cols); out.set((c + .5) * gap - cols * gap / 2, rows * gap / 2 - (r + .5) * gap, .02).applyMatrix4(ship.matrixWorld); return [-turn, gap * 2.85] }
  function draw(dt, paint = true) {
    time += dt; clock += dt * fast; let shipped = 0, checkedN = 0, caught = 0, near = 0
    for (let j = 0; j < M; j++) {
      const it = items[j]; if (!it) { mesh.setMatrixAt(j, zero); continue }
      const t = it.old ? 99 : clock - it.at, z = Z0 + t * SPEED; let bad = 0, glow = 0
      if (t < 0) { mesh.setMatrixAt(j, zero); continue }
      const leave = it.caught ? GATE + .9 : Z1 - .5, zc = Math.min(z, leave), fly = clamp((z - leave) / SPEED / .8), k = ease(fly), pass = z > GATE
      if (it.check) { glow = Math.exp(-Math.pow((z - GATE) / .55, 2)); near = Math.max(near, glow) }
      const [ry2, s2] = slot(it, a); p.set(0, .965, zc).lerp(a, k); p.y += Math.sin(k * Math.PI) * (it.caught ? .75 : .55)
      q.setFromEuler(e.set(0, t * .4, 0)); qa.setFromEuler(e.set(Math.PI / 2, 0, 0)); qa.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry2)); q.slerp(qa, k); let s = mix(1, s2, k)
      if (it.caught && pass) bad = clamp((z - GATE) / .25)
      if (it.bad && !it.caught) { const r = it.old ? 1 : revealAt ? clamp((time - revealAt - it.order * .09) / .35) : 0; bad = r; if (r > 0 && !it.old) { const pop = Math.sin(clamp((time - revealAt - it.order * .09) / .6) * Math.PI); s *= 1 + pop * 1.3; p.z += pop * .25 } }
      m4.compose(p, q, sc.set(s, s, s)); mesh.setMatrixAt(j, m4); badA.array[j] = bad; litA.array[j] = glow
      if (it.week === week && !it.old) { if (it.check && pass) checkedN++; if (it.caught && pass) caught++; if (!it.caught && z > leave) shipped++ }
    }
    mesh.instanceMatrix.needsUpdate = badA.needsUpdate = litA.needsUpdate = true
    beamM.opacity = mix(beamM.opacity, near * .5, .3); spot.intensity = beamM.opacity * 26; beam.position.z = 0; lamp.color.set(plan ? '#ffd21f' : '#6d5a16'); if (busy && !still) beltTex.offset.y = -(clock * SPEED / (Z1 - Z0) * 44) % 1
    if (busy) { if ($('n1')) { $('n1').textContent = shipped; $('n2').textContent = checkedN; $('n3').textContent = caught }
      if (!revealAt && clock > end) { revealAt = time; fast = 1; const miss = table[week][plan].missed; say(miss ? 'The customers find out' : 'Every bad unit was caught') }
      if (revealAt && time > revealAt + 1.5 + table[week][plan].missed * .09) { busy = false; items.forEach(i => { if (i) i.old = true }); say(''); const w = week; revealAt = 0; done(w, plan) } }
    move(time); place(paint)
  }
  const say = t => { $('say').textContent = t; $('say').classList.toggle('on', !!t) }
  // Camera drifts slowly and leans with the pointer
  let quality = 1, slow = 0, vw = 1, vh = 1, tx = 0, px = 0; const look = new THREE.Vector3(), v = new THREE.Vector3()
  function place(paint) {
    px += (tx - px) * .04; const sway = still ? 0 : Math.sin(time * .16) * .16, tall = vw / vh < 1
    cam.position.set(px * .5 + sway, tall ? 2.3 : 2.35, tall ? 6.6 : 5.7); look.set(px * .1, tall ? 1.3 : 1.36, -2.4); cam.fov = tall ? 52 : 44; cam.aspect = vw / vh; cam.lookAt(look); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    for (const [id, r, y] of [['lShip', ship, rows * gap / 2 + .16], ['lBin', bin, LH / 2 + .16]]) { v.set(0, y, 0).applyMatrix4(r.matrixWorld).project(cam); $(id).style.transform = `translate(${((v.x + 1) / 2 * vw).toFixed(1)}px,${((1 - v.y) / 2 * vh).toFixed(1)}px)` }
    const s = items.filter(i => i && !i.caught && (i.old || clock - i.at > (Z1 - .5 - Z0) / SPEED)), c = items.filter(i => i && i.caught && (i.old || clock - i.at > (GATE - Z0) / SPEED)); $('lShip').firstChild.textContent = s.length; $('lBin').firstChild.textContent = c.length
    if (paint) gl.render(scene, cam)
  }
  const size = () => { vw = canvas.clientWidth; vh = canvas.clientHeight; gl.setPixelRatio(Math.min(devicePixelRatio || 1, narrow ? 2 : 1.75) * quality); gl.setSize(vw, vh, false) }
  new ResizeObserver(size).observe(canvas); size(); if (matchMedia('(hover:hover)').matches && !still) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1 }, { passive: true })
  let last = 0; const tick = t => { const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; slow = dt > .026 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && quality > .5) { quality *= .75; slow = 0; size() } if (!window.__run.film && !document.hidden) draw(dt); requestAnimationFrame(tick) }; requestAnimationFrame(tick)
  line = {
    run(w, pl) { week = w; plan = pl; clock = 0; busy = true; fast = still ? 40 : 1; revealAt = 0; let order = 0; const n = weeks[w].length, dtt = 10.5 / n; weeks[w].forEach((u, k) => { const check = checks(u, pl), caught = check && u.bad; items[u.i - 1000] = { week: w, at: k * dtt, bad: u.bad, check, caught, slot: caught ? binN++ : shipN++, order: u.bad && !caught ? order++ : 0 } }); end = n * dtt + (Z1 - Z0) / SPEED + .9 },
    skip() { fast = 12 }, clear() { items.fill(null); shipN = binN = 0; badA.array.fill(0) }
  }
  window.__run.draw = draw
}
document.fonts?.load('800 74px Saira').catch(() => { }).then(() => { try { build() } catch (e) { document.documentElement.classList.add('flat'); console.warn('3D is not available. The game still works without it.', e.message) } })
choose()
