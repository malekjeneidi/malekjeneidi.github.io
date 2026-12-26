// The 3D story: a flight down a chip factory aisle to a wafer made of 1,567 real units, which then rearrange as you scroll.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { BG, FAN, buildFab, roomLight } from './fab.js'

const D = window.FP, N = D.failed.length, story = document.querySelector('.story'), pin = story?.querySelector('.pin'), canvas = document.getElementById('scene')
const still = matchMedia('(prefers-reduced-motion:reduce)').matches, html = document.documentElement
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * t * (t * (6 * t - 15) + 10), mix = (a, b, t) => a + (b - a) * t, near = (now, s, w = 1) => clamp(1 - Math.abs(now - s) / w)
const fail = Array.from(D.failed, Number)

async function start() {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  await Promise.race([document.fonts?.load('800 100px Saira'), new Promise(r => setTimeout(r, 1500))])
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.setClearColor(BG)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 2, 9000), world = new THREE.Group(); scene.add(world)
  scene.environment = roomLight(gl); scene.fog = new THREE.FogExp2(BG, .00025)
  const key = new THREE.DirectionalLight('#ffe9ae', 1.6); key.position.set(-30, 80, 60); scene.add(key)

  // The factory, 150 units to the metre, with the wafer on a stage one metre up
  const M = 150, narrow = innerWidth < 900 || innerWidth / innerHeight < 1.05, { fab, move, mats } = buildFab({ mirror: !narrow, length: narrow ? 30 : 44 })
  fab.rotation.x = Math.PI / 2; fab.scale.setScalar(M); fab.position.z = -1.02 * M; world.add(fab)
  const stage = new THREE.Group(); world.add(stage)
  const add = (g, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; stage.add(o); return o }
  add(new THREE.CylinderGeometry(15, 17, 6, 64), mats.steel, 0, 0, -5, Math.PI / 2); add(new THREE.CylinderGeometry(9, 9, 60, 48), mats.dark, 0, 0, -36, Math.PI / 2)
  add(new RoundedBoxGeometry(74, 62, 90, 4, 3), mats.white, 0, 0, -108); add(new RoundedBoxGeometry(76, 64, 5, 3, 1.5), mats.dark, 0, 0, -62)
  const arm = new THREE.Group(); stage.add(arm)
  const armPart = (g, m, x, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, 0, z); arm.add(o) }
  armPart(new RoundedBoxGeometry(66, 6, 5, 3, 1), mats.steel, 0, 13); for (const x of [-31, 31]) armPart(new RoundedBoxGeometry(4, 6, 76, 3, 1), mats.steel, x, -25); armPart(new THREE.BoxGeometry(54, 1.2, .6), new THREE.MeshBasicMaterial({ color: '#fff1b8' }), 0, 10.3); arm.position.y = 29

  // Tiles
  const geo = new RoundedBoxGeometry(.88, .88, .3, narrow ? 1 : 2, .07), attr = (n, v) => { const a = new THREE.InstancedBufferAttribute(v || new Float32Array(N), 1); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a.array }
  attr('aFail', new Float32Array(fail)); const aDim = attr('aDim'), aPick = attr('aPick'); attr('aDate', Float32Array.from({ length: N }, (_, i) => i / N))
  const mat = new THREE.MeshPhysicalMaterial({ color: '#8f979d', metalness: .88, roughness: .32, clearcoat: .5, clearcoatRoughness: .2, envMapIntensity: 1, fog: false })
  const U = { uSheen: { value: new THREE.Vector4(1, 0, 25, 0) }, uMode: { value: new THREE.Vector4(1, 0, 0, 0) } }      // uMode: failure glow, date colours, scan amount, scan position
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFail,aDim,aPick,aDate;varying vec4 vA;varying vec2 vXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=vec4(aFail,aDim,aPick,aDate);vXY=(instanceMatrix*vec4(position,1.)).xy;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vA;uniform vec4 uMode;\n' + FAN)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bad=vA.x*uMode.x;vec3 old=mix(vec3(.10,.12,.15),vec3(.95,.62,.05),smoothstep(.05,.95,vA.w));
        diffuseColor.rgb=mix(diffuseColor.rgb,old,uMode.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.56,.0),vA.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.04,.015),bad);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=bad*vec3(1.,.03,.012)*.8+(1.-bad)*(fan()*.5+vA.z*vec3(.95,.5,.0)*.55+old*uMode.y*.5+vec3(.6,.5,.3)*.22*(1.-uSheen.x)*exp(-pow((vXY.x+vXY.y*.55-uSheen.w)/9.,2.)))+uMode.z*vec3(1.,.78,.3)*1.5*exp(-pow((vXY.y-uMode.w)/.9,2.));`)
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(.05,.047,.04),vA.y);\n#include <opaque_fragment>')
  }
  const tiles = new THREE.InstancedMesh(geo, mat, N); tiles.frustumCulled = false; tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(tiles)

  const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const g2 = c2.getContext('2d'), gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,90,60,.8)'); gr.addColorStop(.3, 'rgba(255,60,40,.25)'); gr.addColorStop(1, 'rgba(255,50,30,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64)
  const F = fail.flatMap((f, i) => f ? [i] : []), gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(F.length * 3), 3).setUsage(THREE.DynamicDrawUsage))
  const glow = new THREE.Points(gp, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c2), size: 4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); glow.frustumCulled = false; world.add(glow)

  /* Arrangements: 0 wafer, 1 weeks, 2 sensor map, 3 usual test, 4 later units, 5 the number 67% ---- */
  const six = f => [0, 1, 2, 3, 4, 5].map(f), P = six(() => new Float32Array(N * 3)), dim = six(() => new Float32Array(N)), picked = six(() => new Float32Array(N)), gone = new Uint8Array(N)
  const put = (k, i, x, y, z = 0) => P[k].set([x, y, z], i * 3)
  const cells = []; for (let x = -24; x <= 24; x++) for (let y = -24; y <= 24; y++) cells.push([x, y, Math.hypot(x, y)])
  cells.sort((a, b) => Math.round(a[2]) - Math.round(b[2]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
  for (let i = 0; i < N; i++) put(0, i, cells[i][0], cells[i][1])
  const R = cells[N - 1][2] + 1.5

  const W = narrow ? 4 : 8, GAP = narrow ? 1.1 : 2.2, base = narrow ? 25 : 12.5, step = W + GAP, weekX = w => (w - 6.5) * step, byWeek = D.weeks.map(() => [[], []])
  D.week.forEach((w, i) => byWeek[w][fail[i] ? 0 : 1].push(i)); byWeek.forEach((b, w) => [...b[0], ...b[1]].forEach((i, j) => put(1, i, weekX(w) + (j % W) - (W - 1) / 2, Math.floor(j / W) - base)))

  for (let i = 0; i < N; i++) { let [x, y, z] = D.map.slice(i * 3, i * 3 + 3); if (x < -600) x += 755; put(2, i, (x - 10) * .115, (y + 30) * .115, z * .115) }     // the far island is moved closer so it fits

  const wall = (k, inside, outside, rows) => {
    const a = Math.ceil(inside.length / rows), b = Math.ceil(outside.length / rows), full = a + b + 2.2, x0 = -full / 2 + .5
    inside.forEach((i, j) => { put(k, i, x0 + Math.floor(j / rows), rows / 2 - .5 - j % rows, 2.4); picked[k][i] = 1 })
    outside.forEach((i, j) => { put(k, i, x0 + a + 2.2 + Math.floor(j / rows), rows / 2 - .5 - j % rows); if (!fail[i]) dim[k][i] = .35 })
    return { w: full, h: rows, a, x0, rows }
  }
  const o = D.shuffledOrder, A = wall(3, o.slice(0, 313), o.slice(313), 30)
  const later = D.ranks[D.summary.model].map((r, j) => [j + 400, r]).filter(v => v[0] >= 1000).sort((a, b) => a[1] - b[1])
  const B = wall(4, later.filter(v => v[1] < .2).map(v => v[0]), later.filter(v => v[1] >= .2).map(v => v[0]), 18)
  for (let i = 0; i < 1000; i++) { put(4, i, (i % 50 - 24.5) * 2.6, (Math.floor(i / 50) - 9.5) * 2.6, -75); gone[i] = 1 }

  { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), text = Math.round(D.why.clock_only_auc * 100) + '%'; let pts = [], size = 40
    for (; pts.length < N && size < 90; size++) { c.width = size * 2.4; c.height = size * 1.1; g.font = `800 ${size}px Saira, Arial Narrow, Arial, sans-serif`; g.textBaseline = 'middle'; g.fillText(text, 1, size * .56); const d = g.getImageData(0, 0, c.width, c.height).data; pts = []; for (let x = 0; x < c.width; x++) for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3] > 120) pts.push([x, y]) }
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2; P.digits = { w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 }
    for (let i = 0; i < N; i++) { const p = pts[Math.floor(i * pts.length / N)]; put(5, i, p[0] - cx, cy - p[1], 0); picked[5][i] = 1 } }

  const shape = new THREE.Shape(); shape.absarc(0, 0, R, -Math.PI / 2 + .16, Math.PI * 1.5 - .16); shape.closePath()
  const disc = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .35, bevelEnabled: true, bevelSize: .18, bevelThickness: .12, bevelSegments: 3, curveSegments: 160 }), new THREE.MeshPhysicalMaterial({ color: '#55554e', metalness: 1, roughness: .16, envMapIntensity: 1, transparent: true, fog: false }))
  disc.material.onBeforeCompile = s => { s.uniforms.uSheen = U.uSheen; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXY=position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FAN).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fan()*.6;') }
  disc.position.z = -.75; world.add(disc)
  const frames = [A, B].map(b => { const w = b.a + 1, h = b.rows + 1, p = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(v => new THREE.Vector3(...v, 0)), l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: '#ffd21f', transparent: true, fog: false })); l.position.set(b.x0 + (b.a - 1) / 2, 0, 2.9); world.add(l); return l })

  /* Camera poses: tilt, turn, lens, size to fit, part of the screen to fit it in (left, top, right, bottom) */
  const dg = P.digits, wide = [
    { x: -1.19, y: 0, f: 40, w: 2 * R + 2, h: .1, r: [.42, .58, 1.0, .84] },
    { x: -.42, y: -.3, f: 28, w: 2 * R + 2, h: 2 * R, r: [.4, .11, .99, .97] },
    { x: -.05, y: 0, f: 28, w: 14 * step, h: base * 2 + 6, r: [.04, .33, .96, .92] },
    { x: -.12, y: 0, f: 34, w: 74, h: 54, r: [.36, .1, 1, .97] },
    { x: -.08, y: .22, f: 28, w: A.w + 4, h: A.h + 5, r: [.37, .17, .97, .93] },
    { x: -.08, y: .22, f: 28, w: B.w + 3, h: B.h + 4, r: [.37, .17, .97, .93] },
    { x: -.06, y: .16, f: 28, w: dg.w + 4, h: dg.h + 4, r: [.39, .12, .97, .92] }]
  const small = wide.map((v, i) => ({ ...v, y: v.y * .5, r: [[-.12, .7, 1.12, .84], [.02, .42, .98, .97], [.03, .42, .97, .9], [0, .42, 1, .95], [.03, .47, .97, .9], [.03, .47, .97, .9], [.05, .44, .95, .92]][i] }))
  small[0].x = -1.2
  const layoutOf = [0, 0, 1, 2, 3, 4, 5], lift = [.5, 3.2]

  const box = document.getElementById('marks'), labels = [], v3 = new THREE.Vector3()
  const label = (state, h, x, y, z = 0, cls = '') => { const e = document.createElement('span'); e.innerHTML = h; e.className = cls; box.append(e); labels.push({ e, state, x, y, z }) }
  D.weeks.forEach((w, i) => { const d = new Date(w.week_start + 'T12:00'); label(2, `<b>${Math.round(w.fail_rate * 100)}%</b><i>${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</i>`, weekX(i), -base - 1.4, 0, 'wk') })
  const inA = o.slice(0, 313).filter(i => fail[i]).length, inB = later.filter(v => v[1] < .2 && fail[v[0]]).length, nB = later.filter(v => v[1] < .2).length, fB = later.filter(v => fail[v[0]]).length
  const cap = (s, L, n1, f1, n2, f2) => { label(s, `<b>${f1} caught</b><i>${n1} checked</i>`, L.x0 + (L.a - 1) / 2, L.rows / 2 + .9, 2.4, 'cap y'); label(s, `<b>${f2} missed</b><i>${n2.toLocaleString('en-US')} not checked</i>`, L.x0 + L.a + 2.2 + (L.w - L.a - 2.2) / 2, L.rows / 2 + .9, 0, 'cap') }
  cap(4, A, 313, inA, N - 313, F.length - inA); cap(5, B, nB, inB, 567 - nB, fB - inB)

  /* Scroll and drawing -------------------------------------------------------------------------- */
  const steps = [...story.querySelectorAll('.step')], LAST = steps.length - 1, dots = document.getElementById('dots')
  if (dots) { dots.innerHTML = steps.map((s, i) => `<button type="button" aria-label="${s.querySelector('h1,h2').textContent}"></button>`).join(''); [...dots.children].forEach((b, i) => b.onclick = () => scrollTo({ top: story.offsetTop + i / LAST * (story.offsetHeight - innerHeight), behavior: still ? 'auto' : 'smooth' })) }
  let vw = 0, vh = 0, now = 0, seen = true, intro = still || scrollY > 200 ? 1 : 0, last = 0, px = 0, py = 0, tx = 0, ty = 0, film = null, shown = -1, quality = 1, slow = 0
  const target = () => { const r = story.getBoundingClientRect(), s = clamp(-r.top / (r.height - innerHeight)) * LAST, k = Math.min(LAST - 1, Math.floor(s)); return k + ease(clamp((s - k - .22) / .56)) }
  const size = () => { vw = pin.clientWidth; vh = pin.clientHeight; gl.setPixelRatio(film ? 1 : Math.min(devicePixelRatio || 1, narrow ? 2 : 1.75) * quality); gl.setSize(vw, vh, false); if (!film) now = target() }
  const pose = i => (vw < 900 || vw / vh < 1.05 ? small : wide)[i], half = f => Math.tan(f * Math.PI / 360), T = tiles.instanceMatrix.array, gpos = gp.attributes.position.array
  const rnd = Float32Array.from({ length: N }, (_, i) => (Math.sin(i * 127.1) * 43758.5453 % 1 + 1) % 1)
  const place = (state, i, S, out) => { const k = layoutOf[state], p = P[k], x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]
    if (k === 0) { out[0] = x * S.c - y * S.s; out[1] = x * S.s + y * S.c; out[2] = fail[i] * lift[state] } else if (k === 2) { out[0] = x * S.c2 + z * S.s2; out[1] = y; out[2] = z * S.c2 - x * S.s2 } else { out[0] = x; out[1] = y; out[2] = z } }

  function draw(t) {
    const a = Math.min(LAST - 1, Math.floor(now)), b = a + 1, m = now - a, p = pose(a), n = pose(b), spin = still ? .3 : t * .00007, turn = 2.75 + (still ? 0 : .5 * Math.sin(t * .00022)), S = { c: Math.cos(spin), s: Math.sin(spin), c2: Math.cos(turn), s2: Math.sin(turn) }, u = [0, 0, 0], v = [0, 0, 0], la = layoutOf[a], lb = layoutOf[b], same = la === lb
    let f = 0
    for (let i = 0; i < N; i++) {
      place(a, i, S, u); place(b, i, S, v)
      const wait = same ? 0 : rnd[i] * .25 + i / N * .2, k = same ? m : ease(clamp((m - wait) / .55)), arc = same ? 0 : Math.sin(k * Math.PI)
      let z = mix(u[2], v[2], k) + arc * (5 + rnd[i] * 16), s = 1, ang = arc * (rnd[i] - .5) * 2.6
      const x = mix(u[0], v[0], k) + arc * (rnd[(i * 7) % N] - .5) * 9, y = mix(u[1], v[1], k) + arc * (rnd[(i * 13) % N] - .5) * 9
      if (gone[i]) s = 1 - (lb === 4 ? k : la === 4 ? 1 - k : 0)
      if (intro < 1) { const e = clamp((intro - .45) * 3 - i / N * .65), g = 1 - Math.pow(1 - e, 3); z += (1 - g) * (20 + rnd[i] * 24); s *= g; ang += (1 - g) * 2 }
      const c = Math.cos(ang) * s, w = Math.sin(ang) * s, j = i * 16
      T[j] = c; T[j + 1] = 0; T[j + 2] = -w; T[j + 4] = 0; T[j + 5] = s; T[j + 6] = 0; T[j + 8] = w; T[j + 9] = 0; T[j + 10] = c; T[j + 12] = x; T[j + 13] = y; T[j + 14] = z; T[j + 15] = 1
      aDim[i] = mix(dim[la][i], dim[lb][i], k); aPick[i] = mix(picked[la][i], picked[lb][i], k)
      if (fail[i]) { gpos[f++] = x + (s < .3 ? 1e4 : 0); gpos[f++] = y; gpos[f++] = z + .3 }
    }
    tiles.instanceMatrix.needsUpdate = geo.attributes.aDim.needsUpdate = geo.attributes.aPick.needsUpdate = gp.attributes.position.needsUpdate = true
    const bad = 1 - clamp((now - 5.3) * 2), off = clamp((now - 1.05) * 2.4), scan = still ? -99 : 27 * Math.sin(t * .00055), dark = clamp(now * 1.7)
    U.uMode.value.set(bad, near(now, 3, .75), (1 - clamp(now * 1.6)) * clamp(intro * 4 - 3), scan); glow.material.opacity = .7 * bad * clamp(intro * 3 - 2)
    mat.envMapIntensity = 1.05 - .35 * near(now, 1); key.intensity = 1.5 - .9 * near(now, 1)
    U.uSheen.value.set((1 - off) * (.85 - .2 * clamp(now)), 2.2 + px * .7 + Math.sin(t * .00023) * .55 + now * .5, R, still ? -20 : ((t * .011) % 190) - 95)
    disc.visible = off < 1; disc.material.opacity = 1 - off; disc.position.z = -.75 - off * 26; disc.rotation.z = spin
    fab.visible = stage.visible = dark < 1; scene.fog.density = .00022 + Math.pow(dark, 3) * .018; if (fab.visible) move(t * .001)
    stage.position.z = -dark * dark * 60
    frames.forEach((l, i) => { const q = clamp(1 - Math.abs(now - 4 - i) * 3.2); l.visible = q > 0; l.material.opacity = q })

    const go = (1 - ease(clamp(intro / .92))) * (1 - clamp(now * 2)), fov = mix(p.f, n.f, m) + go * 14, w = mix(p.w, n.w, m), h = mix(p.h, n.h, m), r = p.r.map((c, i) => mix(c, n.r[i], m)), hf = half(fov), asp = vw / vh
    world.rotation.set(mix(mix(p.x, n.x, m), -1.512, go * (1 - m)) + py * .03, mix(p.y, n.y, m) + px * .06 + go * .05, 0)
    const dist = Math.max(h / (2 * hf * (r[3] - r[1])), w / (2 * hf * asp * (r[2] - r[0]))) * 1.04 + go * 1750 * (1 - m)
    cam.fov = fov; cam.aspect = asp; cam.position.set(0, 0, dist); cam.lookAt(0, 0, 0)
    cam.setViewOffset(vw, vh, -((r[0] + r[2]) / 2 - .5) * vw * (1 - go * .8), -((r[1] + r[3]) / 2 - .5) * vh * (1 - go * .6), vw, vh)
    cam.updateMatrixWorld(); world.updateMatrixWorld()
    for (const L of labels) { const q = clamp(1 - Math.abs(now - L.state) * 5); L.e.style.opacity = q; if (!q) continue; v3.set(L.x, L.y, L.z).applyMatrix4(world.matrixWorld).project(cam); L.e.style.transform = `translate(${((v3.x + 1) / 2 * vw).toFixed(1)}px,${((1 - v3.y) / 2 * vh).toFixed(1)}px)` }
    steps.forEach((s, i) => { const d = now - i, q = clamp(1 - Math.abs(d) * 2.6) * (i ? 1 : clamp(intro * 4 - 2.6)); s.style.opacity = q; s.style.transform = `translateY(${(-d * 46).toFixed(1)}px)`; s.style.visibility = q ? 'visible' : 'hidden' })
    const cur = Math.round(now); if (cur !== shown && dots) { shown = cur;[...dots.children].forEach((b, i) => b.setAttribute('aria-current', i === cur)) }
    gl.render(scene, cam)
  }
  function tick(t) {
    const dt = Math.min(60, t - last); last = t
    if (film) return
    // Slow computer? Draw fewer pixels, so the motion stays smooth
    slow = dt > 26 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && quality > .5) { quality *= .75; slow = 0; const k = now; size(); now = k }
    if (seen && !document.hidden) {
      if (intro < 1) intro = now > .9 ? 1 : Math.min(1, intro + dt / (now > .15 ? 700 : 4600))
      const to = target(); now = still ? Math.round(to) : now + (to - now) * (1 - Math.exp(-dt / 95)); if (Math.abs(to - now) < 1e-4) now = to
      px += (tx - px) * .05; py += (ty - py) * .05; draw(t)
    }
    requestAnimationFrame(tick)
  }
  new ResizeObserver(size).observe(pin); size()
  new IntersectionObserver(e => { seen = e[0].isIntersecting }).observe(story)
  if (!still && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1 }, { passive: true })
  steps.forEach((s, i) => s.addEventListener('focusin', () => { if (Math.abs(now - i) > .4) scrollTo(0, story.offsetTop + i / LAST * (story.offsetHeight - innerHeight)) }))
  html.classList.add('ready'); requestAnimationFrame(t => { last = t; tick(t) })
  // Used by render.js to make the film and the still pictures, one exact frame at a time
  window.__story = { poses: wide, frame: (state, introAt, ms) => { film = 1; if (gl.getPixelRatio() !== 1) size(); now = state; intro = introAt; draw(ms) } }
}
if (story) start().catch(e => { html.classList.add('flat'); console.warn('3D is not available, showing the plain version', e.message) })
