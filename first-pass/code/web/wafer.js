// The 3D scene on the project page: one tile per real unit, moving between four arrangements as you scroll.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const D = window.FP, N = D.failed.length, story = document.querySelector('.story'), pin = story?.querySelector('.pin'), canvas = document.getElementById('wafer')
const still = matchMedia('(prefers-reduced-motion:reduce)').matches
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * t * (t * (6 * t - 15) + 10), mix = (a, b, t) => a + (b - a) * t
const fail = Array.from(D.failed, Number)

function start() {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 900), world = new THREE.Group(); scene.add(world)

  // Light: soft coloured panels, reflected by the tiles
  const room = new THREE.Scene(), panel = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
  room.background = new THREE.Color('#050a1c')
  panel('#3a72f2', 7, -9, 5, 3, 7, 9); panel('#ff7cc6', 6, 9, 3, -2, 5, 8); panel('#ffffff', 9, 0, 10, 1, 9, 1.3); panel('#7a5cff', 6, 2, 6, -9, 14, 3)
  panel('#49c8ff', 4, -5, 9, -5, 5, 3); panel('#ff9ad4', 3, 6, 8, 7, 4, 3)
  panel('#4d7dff', 2.1, -5, 0, 9, 6, 9); panel('#8f7bff', 1.5, 0, 3, 11, 5, 4); panel('#d18be6', 1.5, 5, -1, 9, 4, 8); panel('#ffffff', 3, -2, 6, 8, 6, .7)
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(room, .03).texture
  const key = new THREE.DirectionalLight('#dfe8ff', 1.5); key.position.set(-30, 60, 70); scene.add(key)

  // Tiles
  const geo = new RoundedBoxGeometry(.88, .88, .3, innerWidth < 900 ? 1 : 2, .07), aFail = new THREE.InstancedBufferAttribute(new Float32Array(fail), 1), aDim = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
  aDim.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFail', aFail); geo.setAttribute('aDim', aDim)
  const mat = new THREE.MeshPhysicalMaterial({ color: '#a9b6e6', metalness: .9, roughness: .3, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [260, 260], envMapIntensity: 1.25 })
  const pulse = { value: 1 }, sheen = { value: new THREE.Vector4(1, 0, 25, 0) }   // wafer amount, light angle, radius, sweep
  // Silicon splits light into a fan of colour that swings round as the light moves
  const fan = `uniform vec4 uSheen;varying vec2 vXY;
  vec3 spectrum(float t){t=fract(t);return t<.25?mix(vec3(.42,.12,1.),vec3(.08,.3,1.),t*4.):t<.5?mix(vec3(.08,.3,1.),vec3(.0,.85,.95),t*4.-1.):t<.7?mix(vec3(.0,.85,.95),vec3(.45,.95,.7),t*5.-2.5):mix(vec3(.45,.95,.7),vec3(.42,.12,1.),min(1.,t*3.4-2.38));}
  vec3 fan(){float a=atan(vXY.y,vXY.x),r=length(vXY)/uSheen.z,w=pow(abs(cos(a-uSheen.y)),14.)*.9+pow(abs(cos(a-uSheen.y-1.15)),30.)*.5;
    return spectrum(r*1.15+.28+.1*sin(a*2.))*w*smoothstep(.06,.5,r)*uSheen.x;}`
  mat.onBeforeCompile = s => {
    s.uniforms.uPulse = pulse; s.uniforms.uSheen = sheen
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFail,aDim;varying float vF,vD;varying vec2 vXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aFail;vD=aDim;vXY=(instanceMatrix*vec4(position,1.)).xy;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF,vD;uniform float uPulse;\n' + fan)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.16,.52),vF);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vF*vec3(1.,.085,.4)*uPulse+(1.-vF)*(fan()*.62+vec3(.30,.36,.95)*.34*(1.-uSheen.x)*exp(-pow((vXY.x+vXY.y*.55-uSheen.w)/9.,2.)));')
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(.017,.03,.082),vD);\n#include <opaque_fragment>')
  }
  const tiles = new THREE.InstancedMesh(geo, mat, N); tiles.frustumCulled = false; tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(tiles)

  // A soft glow on each failure
  const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const g = c2.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,120,190,.85)'); gr.addColorStop(.3, 'rgba(255,90,175,.28)'); gr.addColorStop(1, 'rgba(255,80,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64)
  const F = fail.flatMap((f, i) => f ? [i] : []), gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(F.length * 3), 3).setUsage(THREE.DynamicDrawUsage))
  const glow = new THREE.Points(gp, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c2), size: 4.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); glow.frustumCulled = false; world.add(glow)

  /* Arrangements ------------------------------------------------------------------------------- */
  const P = [0, 1, 2, 3].map(() => new Float32Array(N * 3)), dim = [0, 1, 2, 3].map(() => new Float32Array(N))
  const put = (k, i, x, y, z = 0) => P[k].set([x, y, z], i * 3)
  // 0: a wafer, oldest unit in the middle
  const cells = []; for (let x = -24; x <= 24; x++) for (let y = -24; y <= 24; y++) cells.push([x, y, Math.hypot(x, y)])
  cells.sort((a, b) => Math.round(a[2]) - Math.round(b[2]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
  for (let i = 0; i < N; i++) put(0, i, cells[i][0], cells[i][1])
  const R = cells[N - 1][2] + 1.5
  // 1: a tower for each week, failures at the bottom
  const narrow = innerWidth < 900 || innerWidth / innerHeight < 1.05, W = narrow ? 4 : 8, GAP = narrow ? 1.1 : 2.2, floor = narrow ? 25 : 12.5, step = W + GAP, weekX = w => (w - 6.5) * step, tall = [], byWeek = D.weeks.map(() => [[], []])
  D.week.forEach((w, i) => byWeek[w][fail[i] ? 0 : 1].push(i))
  byWeek.forEach((b, w) => { [...b[0], ...b[1]].forEach((i, j) => put(1, i, weekX(w) + (j % W) - (W - 1) / 2, Math.floor(j / W) - floor)); tall[w] = Math.ceil((b[0].length + b[1].length) / W) })
  const gone = new Uint8Array(N)
  // 2: every unit ranked by the shuffled test. 3: the later units ranked by the same model trained only on the past
  const wall = (k, inside, outside, rows) => {
    const a = Math.ceil(inside.length / rows), b = Math.ceil(outside.length / rows), full = a + b + 2.2, x0 = -full / 2 + .5
    inside.forEach((i, j) => put(k, i, x0 + Math.floor(j / rows), rows / 2 - .5 - j % rows, 2.4))
    outside.forEach((i, j) => { put(k, i, x0 + a + 2.2 + Math.floor(j / rows), rows / 2 - .5 - j % rows); if (!fail[i]) dim[k][i] = .5 })
    return { w: full, h: rows, a, x0, rows }
  }
  const o = D.shuffledOrder, A = wall(2, o.slice(0, 313), o.slice(313), 30)
  const later = D.ranks[D.summary.model].map((r, j) => [j + 400, r]).filter(v => v[0] >= 1000).sort((a, b) => a[1] - b[1])
  const B = wall(3, later.filter(v => v[1] < .2).map(v => v[0]), later.filter(v => v[1] >= .2).map(v => v[0]), 18)
  for (let i = 0; i < 1000; i++) { put(3, i, (i % 50 - 24.5) * 2.6, (Math.floor(i / 50) - 9.5) * 2.6, -75); gone[i] = 1 }

  // The disc under the wafer
  const shape = new THREE.Shape(), notch = .16; shape.absarc(0, 0, R, -Math.PI / 2 + notch, Math.PI * 1.5 - notch); shape.closePath()
  const disc = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .35, bevelEnabled: true, bevelSize: .18, bevelThickness: .12, bevelSegments: 3, curveSegments: 160 }), new THREE.MeshPhysicalMaterial({ color: '#26386f', metalness: 1, roughness: .18, iridescence: 1, iridescenceIOR: 2, iridescenceThicknessRange: [420, 420], envMapIntensity: 1.1, transparent: true }))
  disc.material.onBeforeCompile = s => { s.uniforms.uSheen = sheen; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXY=(vec4(position,1.)).xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + fan).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fan()*.8;') }
  disc.position.z = -.75; world.add(disc)
  // The frame around the units that get checked
  const frames = [A, B].map(b => { const w = b.a + 1, h = b.rows + 1, s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath()
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#3a72f2', transparent: true, opacity: 0, depthWrite: false })); m.position.set(b.x0 + (b.a - 1) / 2, 0, 1.7)
    const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(s.getPoints()), new THREE.LineBasicMaterial({ color: '#9dbcff', transparent: true, opacity: 0 })); l.position.z = 1.2; m.add(l); world.add(m); return { m, l } })

  /* Camera poses: tilt, turn, size to fit, and the part of the screen to fit it in (left, top, right, bottom) */
  const wide = [
    { x: -.98, y: 0, z: .0, w: 2 * R + 2, h: 1.25 * R, r: [.385, .12, 1.03, .97] },
    { x: -.42, y: -.3, z: 0, w: 2 * R + 2, h: 2 * R, r: [.4, .09, .99, .97] },
    { x: -.05, y: 0, z: 0, w: 14 * step, h: floor * 2 + 6, r: [.04, .32, .96, .92] },
    { x: -.08, y: .22, z: 0, w: A.w + 4, h: A.h + 5, r: [.37, .15, .97, .92] },
    { x: -.08, y: .22, z: 0, w: B.w + 3, h: B.h + 4, r: [.37, .15, .97, .92] }]
  const small = wide.map((v, i) => ({ ...v, y: v.y * .5, r: [[-.1, .47, 1.1, .99], [.02, .4, .98, .97], [.03, .42, .97, .9], [.03, .46, .97, .9], [.03, .46, .97, .9]][i] }))
  const layoutOf = [0, 0, 1, 2, 3], lift = [.5, 3.2, 0, 0, 0]

  /* Labels -------------------------------------------------------------------------------------- */
  const box = document.getElementById('marks'), labels = [], v3 = new THREE.Vector3()
  const label = (state, html, x, y, z = 0, cls = '') => { const e = document.createElement('span'); e.innerHTML = html; e.className = cls; box.append(e); labels.push({ e, state, x, y, z }) }
  D.weeks.forEach((w, i) => { const d = new Date(w.week_start + 'T12:00'); label(2, `<b>${Math.round(w.fail_rate * 100)}%</b><i>${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</i>`, weekX(i), -floor - 1.4, 0, 'wk' + (i % 2 ? ' odd' : '')) })
  const inA = o.slice(0, 313).filter(i => fail[i]).length, inB = later.filter(v => v[1] < .2 && fail[v[0]]).length, nB = later.filter(v => v[1] < .2).length, fB = later.filter(v => fail[v[0]]).length
  const cap = (s, L, n1, f1, n2, f2) => { label(s, `<b>${f1} caught</b><i>${n1} checked</i>`, L.x0 + (L.a - 1) / 2, L.rows / 2 + .9, 2.4, 'cap'); label(s, `<b>${f2} missed</b><i>${n2.toLocaleString('en-US')} not checked</i>`, L.x0 + L.a + 2.2 + (L.w - L.a - 2.2) / 2, L.rows / 2 + .9, 0, 'cap') }
  cap(3, A, 313, inA, N - 313, F.length - inA); cap(4, B, nB, inB, 567 - nB, fB - inB)

  /* Scroll and drawing -------------------------------------------------------------------------- */
  const steps = [...story.querySelectorAll('.step')], LAST = steps.length - 1
  let vw = 0, vh = 0, now = 0, seen = true, intro = still ? 1 : 0, last = 0, px = 0, py = 0, tx = 0, ty = 0
  const target = () => { const r = story.getBoundingClientRect(), s = clamp(-r.top / (r.height - innerHeight)) * LAST, k = Math.min(LAST - 1, Math.floor(s)); return k + ease(clamp((s - k - .22) / .56)) }
  const size = () => { vw = pin.clientWidth; vh = pin.clientHeight; gl.setPixelRatio(Math.min(devicePixelRatio || 1, vw < 800 ? 2 : 1.75)); gl.setSize(vw, vh, false); cam.aspect = vw / vh; now = target() }
  const pose = i => (vw < 900 || vw / vh < 1.05 ? small : wide)[i]
  const half = Math.tan(cam.fov * Math.PI / 360), M = tiles.instanceMatrix.array, gpos = gp.attributes.position.array, q = [0, 0, 0]
  const rnd = Float32Array.from({ length: N }, (_, i) => (Math.sin(i * 127.1) * 43758.5453 % 1 + 1) % 1)
  const place = (state, i, cs, sn, out) => { const p = P[layoutOf[state]], x = p[i * 3], y = p[i * 3 + 1]; if (layoutOf[state] === 0) { out[0] = x * cs - y * sn; out[1] = x * sn + y * cs; out[2] = fail[i] * lift[state] } else { out[0] = x; out[1] = y; out[2] = p[i * 3 + 2] } }

  function draw(t) {
    const a = Math.min(LAST - 1, Math.floor(now)), b = a + 1, m = now - a, p = pose(a), n = pose(b)
    const spin = still ? .3 : t * .00007, cs = Math.cos(spin), sn = Math.sin(spin), u = [0, 0, 0], v = [0, 0, 0], same = layoutOf[a] === layoutOf[b]
    let f = 0
    for (let i = 0; i < N; i++) {
      place(a, i, cs, sn, u); place(b, i, cs, sn, v)
      const wait = same ? 0 : (rnd[i] * .25 + i / N * .2), k = same ? m : ease(clamp((m - wait) / .55)), arc = same ? 0 : Math.sin(k * Math.PI)
      let x = mix(u[0], v[0], k), y = mix(u[1], v[1], k), z = mix(u[2], v[2], k) + arc * (5 + rnd[i] * 16), s = 1, ang = arc * (rnd[i] - .5) * 2.6
      x += arc * (rnd[(i * 7) % N] - .5) * 9; y += arc * (rnd[(i * 13) % N] - .5) * 9
      if (gone[i]) { const g3 = layoutOf[b] === 3 ? k : 0; s = 1 - g3 }
      if (intro < 1) { const e = clamp(intro * 1.9 - i / N * .9), q2 = 1 - Math.pow(1 - e, 3); z += (1 - q2) * (34 + rnd[i] * 30); s *= q2; ang += (1 - q2) * 3 }
      const c = Math.cos(ang) * s, w = Math.sin(ang) * s, j = i * 16
      M[j] = c; M[j + 1] = 0; M[j + 2] = -w; M[j + 4] = 0; M[j + 5] = s; M[j + 6] = 0; M[j + 8] = w; M[j + 9] = 0; M[j + 10] = c; M[j + 12] = x; M[j + 13] = y; M[j + 14] = z; M[j + 15] = 1
      aDim.array[i] = mix(dim[layoutOf[a]][i], dim[layoutOf[b]][i], k)
      if (fail[i]) { const hide = s < .3 ? 1e4 : 0; gpos[f++] = x + hide; gpos[f++] = y; gpos[f++] = z + .3 }
    }
    tiles.instanceMatrix.needsUpdate = aDim.needsUpdate = gp.attributes.position.needsUpdate = true
    pulse.value = still ? .8 : .8 + .16 * Math.sin(t * .0021); glow.material.opacity = (.72 + .12 * Math.sin(t * .0021)) * clamp(intro * 2 - 1)
    const off = clamp((now - 1.05) * 2.4); disc.visible = off < 1; disc.material.opacity = (1 - off) * clamp(intro * 3); disc.position.z = -.75 - off * 26; disc.rotation.z = spin
    mat.envMapIntensity = 1.25 - .62 * clamp(1 - Math.abs(now - 1)); key.intensity = 1.5 - 1.1 * clamp(1 - Math.abs(now - 1))
    sheen.value.set((1 - off) * (1 - .35 * clamp(now)), 2.2 + px * .7 + Math.sin(t * .00023) * .55 + now * .5, R, still ? -20 : ((t * .011) % 190) - 95)
    frames.forEach(({ m: fr, l }, i) => { const o2 = clamp(1 - Math.abs(now - 3 - i) * 3.2); fr.visible = o2 > 0; fr.material.opacity = .17 * o2; l.material.opacity = .9 * o2 })

    const e = m, w = mix(p.w, n.w, e), h = mix(p.h, n.h, e), r = p.r.map((c, i) => mix(c, n.r[i], e))
    world.rotation.set(mix(p.x, n.x, e) + py * .05, mix(p.y, n.y, e) + px * .09, 0)
    const dist = Math.max(h / (2 * half * (r[3] - r[1])), w / (2 * half * cam.aspect * (r[2] - r[0]))) * 1.04 * (intro < 1 ? 1 + .25 * Math.pow(1 - intro, 3) : 1)
    cam.position.set(0, 0, dist); cam.lookAt(0, 0, 0)
    cam.setViewOffset(vw, vh, -((r[0] + r[2]) / 2 - .5) * vw, -((r[1] + r[3]) / 2 - .5) * vh, vw, vh)
    cam.updateMatrixWorld(); world.updateMatrixWorld()
    for (const L of labels) { const o3 = clamp(1 - Math.abs(now - L.state) * 5); L.e.style.opacity = o3; if (!o3) continue; v3.set(L.x, L.y, L.z).applyMatrix4(world.matrixWorld).project(cam); L.e.style.transform = `translate(${((v3.x + 1) / 2 * vw).toFixed(1)}px,${((1 - v3.y) / 2 * vh).toFixed(1)}px)` }
    steps.forEach((s, i) => { const d = now - i, o4 = clamp(1 - Math.abs(d) * 2.6); s.style.opacity = o4; s.style.transform = `translateY(${(-d * 46).toFixed(1)}px)`; s.style.visibility = o4 ? 'visible' : 'hidden' })
    gl.render(scene, cam)
  }
  function tick(t) {
    const dt = Math.min(60, t - last); last = t
    if (seen && !document.hidden) {
      if (intro < 1) intro = Math.min(1, intro + dt / (now > .3 ? 500 : 2600))
      const to = target(); now = still ? Math.round(to) : now + (to - now) * (1 - Math.exp(-dt / 95)); if (Math.abs(to - now) < 1e-4) now = to
      px += (tx - px) * .05; py += (ty - py) * .05; draw(t)
    }
    requestAnimationFrame(tick)
  }
  new ResizeObserver(size).observe(pin); size()
  new IntersectionObserver(e => { seen = e[0].isIntersecting }).observe(story)
  if (!still && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1 }, { passive: true })
  // A keyboard user who tabs to a hidden step's link is taken to that step
  steps.forEach((s, i) => s.addEventListener('focusin', () => { if (Math.abs(now - i) > .4) scrollTo(0, story.offsetTop + i / LAST * (story.offsetHeight - innerHeight)) }))
  document.documentElement.classList.add('ready'); requestAnimationFrame(t => { last = t; tick(t) })
  window.__wafer = { poses: wide }
}

if (story) try { start() } catch (e) { document.documentElement.classList.add('flat'); console.warn('3D is not available, showing the plain version') }
