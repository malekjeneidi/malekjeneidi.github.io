// A chip factory aisle built from simple shapes, in metres. It is an illustration: the data says nothing about the real building.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const BG = '#0c0b09'
const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (rep) t.repeat.set(...rep); return t }

// Yellow room light, as reflections for every shiny surface
export function roomLight(gl) {
  const room = new THREE.Scene(), panel = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
  room.background = new THREE.Color('#15130c')
  for (const x of [-7, -2.4, 2.4, 7]) panel('#ffcf3a', 7, x, 8, -1, 1.3, 13)
  panel('#fff3c4', 5, 0, 9, 5, 9, 1); panel('#ffb400', 2.2, -10, 1.5, 2, 5, 7); panel('#dfeaf2', 1.8, 10, 2, 1, 5, 7); panel('#ffd84a', 1.5, -4, 0, 10, 6, 5); panel('#aebfcc', 1.6, 4, 1, 10, 6, 6); panel('#fff0b8', 3, 0, 4.5, 9, 8, .6)
  return new THREE.PMREMGenerator(gl).fromScene(room, .025).texture
}

export function buildFab({ length = 44, tools = true, mirror = true, half = 2.15, carsUntil = 1e9 } = {}) {
  const fab = new THREE.Group(), solid = new THREE.Group(), n = Math.floor(length / 2.2), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1)
  const white = new THREE.MeshStandardMaterial({ color: '#b9b3a1', metalness: .35, roughness: .4 }), steel = new THREE.MeshStandardMaterial({ color: '#8e8c84', metalness: .9, roughness: .3 }), dark = new THREE.MeshStandardMaterial({ color: '#191813', metalness: .6, roughness: .25 })
  const pod = new THREE.MeshPhysicalMaterial({ color: '#f0b400', metalness: .1, roughness: .22, clearcoat: 1, clearcoatRoughness: .2 }), glow = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c) })
  const inst = (geo, mat, list, into = solid) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, ry = 0, s], i) => m.setMatrixAt(i, M4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s || one))); m.frustumCulled = false; into.add(m); return m }
  const at = f => { const o = []; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const r = f(length * .28 - i * 2.2, s, i); Array.isArray(r[0]) ? o.push(...r) : o.push(r) } return o }
  if (tools) {
    const X = half + 1.05
    // one drawn panel for every machine: doors, seams, vents, labels and shading
    const skin = tex(512, 576, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#d2ccb9'); a.addColorStop(.55, '#a8a290'); a.addColorStop(1, '#5c5849'); g.fillStyle = a; g.fillRect(0, 0, w, h)
      const line = (x, y, x2, y2) => { g.strokeStyle = 'rgba(30,27,18,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); g.strokeStyle = 'rgba(255,250,225,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 2.5, y + 2.5); g.lineTo(x2 + 2.5, y2 + 2.5); g.stroke() }
      line(0, 70, w, 70); line(0, 395, w, 395); line(256, 395, 256, h); line(330, 70, 330, 395); g.strokeStyle = 'rgba(30,27,18,.6)'; g.lineWidth = 3; g.strokeRect(20, 412, 216, 140); g.strokeRect(276, 412, 216, 140)
      g.fillStyle = 'rgba(28,25,16,.8)'; for (let i = 0; i < 9; i++) { g.fillRect(44, 436 + i * 11, 168, 5); g.fillRect(300, 436 + i * 11, 168, 5) } for (let i = 0; i < 22; i++) g.fillRect(350 + i * 6.4, 20, 3, 32)
      g.fillStyle = '#e8b300'; g.fillRect(24, 26, 62, 20); g.fillStyle = '#26221a'; g.font = '700 15px sans-serif'; g.fillText('CAUTION', 98, 42); g.fillStyle = 'rgba(28,25,16,.7)'; for (const y of [92, 372]) for (const x of [12, 318, 342, 500]) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill() }
      g.fillStyle = 'rgba(20,18,10,.32)'; g.fillRect(0, 0, 12, h); g.fillRect(w - 12, 0, 12, h) })
    inst(new THREE.BoxGeometry(2.1, 2.35, 2.08), new THREE.MeshStandardMaterial({ map: skin, metalness: .3, roughness: .38 }), at((z, s) => [s * X, 1.175, z]))
    inst(new THREE.BoxGeometry(2.12, .05, 2.1), dark, at((z, s) => [[s * X, .74, z], [s * X, 2.02, z]]))
    inst(new THREE.BoxGeometry(2.14, .16, 2.1), dark, at((z, s) => [s * X, .08, z]))
    // windows, screens and the slots where pods dock
    const win = tex(256, 160, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#ffcf3a'); a.addColorStop(1, '#a96f00'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(20,14,0,.62)'; g.fillRect(0, h * .62, w, h * .38); g.beginPath(); g.arc(w * .36, h * .58, 34, 0, 7); g.fill(); g.fillRect(w * .52, h * .22, 20, h * .5); g.fillRect(w * .52, h * .22, 74, 13); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(12, 12, w - 24, 5) })
    inst(new THREE.PlaneGeometry(1.05, .62), new THREE.MeshBasicMaterial({ map: win, color: '#d8c79a' }), at((z, s) => [s * (half - .003), 1.52, z - .36, -s * Math.PI / 2]))
    const scr = tex(128, 160, (g, w, h) => { g.fillStyle = '#0c0b08'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd21f'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 12; i++) g.lineTo(10 + i * 10, 54 + Math.sin(i * 2.1) * 16); g.stroke(); g.fillStyle = '#ffd21f'; for (let i = 0; i < 4; i++) g.fillRect(12, 94 + i * 14, 40 + (i * 37) % 60, 5) })
    inst(new THREE.PlaneGeometry(.34, .44), new THREE.MeshBasicMaterial({ map: scr }), at((z, s) => [s * (half - .004), 1.5, z + .58, -s * Math.PI / 2]))
    inst(new THREE.BoxGeometry(.42, .05, .46), steel, at((z, s) => [[s * (half - .2), .82, z - .62], [s * (half - .2), .82, z - .06]]))
    inst(new RoundedBoxGeometry(.33, .32, .38, 3, .05), pod, at((z, s, i) => (i * 7 + s) % 3 ? [[s * (half - .2), 1.01, z - .62], ...((i + s) % 2 ? [[s * (half - .2), 1.01, z - .06]] : [])] : [[s * (half - .2), 1.01, z - .06]]))
    // status lights
    inst(new THREE.CylinderGeometry(.018, .018, .3, 8), steel, at((z, s) => [s * (half + .3), 2.5, z + .8]))
    inst(new THREE.CylinderGeometry(.035, .035, .09, 12), glow('#ffe26a'), at((z, s) => [s * (half + .3), 2.62, z + .8]))
    inst(new THREE.CylinderGeometry(.035, .035, .09, 12), glow('#57f0a0'), at((z, s) => [s * (half + .3), 2.52, z + .8]))
  }
  // ceiling: filters, light strips and rails
  const Hc = 3.75, W = half * 2 + 4.4, zc = length * .28 - length / 2 + 1
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, length), new THREE.MeshStandardMaterial({ map: tex(128, 128, (g, w, h) => { g.fillStyle = '#6b654f'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a4636'; for (let i = 6; i < 122; i += 6) for (let j = 6; j < 122; j += 6) g.fillRect(i, j, 2, 2); g.strokeStyle = '#231f14'; g.lineWidth = 6; g.strokeRect(0, 0, w, h) }, [W / 1.2, length / 1.2]), roughness: .9 })); roof.rotation.x = Math.PI / 2; roof.position.set(0, Hc, zc); solid.add(roof)
  const strips = []; for (let i = 0; i < length / 2.4; i++) for (const x of [-half - 1, -half * .42, half * .42, half + 1]) strips.push([x, Hc - .02, length * .28 - i * 2.4 + 1])
  inst(new THREE.BoxGeometry(.2, .03, 1.9), glow('#ffd75a'), strips)
  for (const x of [-half * .62, half * .62]) { const r = new THREE.Mesh(new THREE.BoxGeometry(.12, .1, length), steel); r.position.set(x, 3.2, zc); solid.add(r) }
  // hanging carriers that move along the rails
  const cars = 9, carA = inst(new RoundedBoxGeometry(.4, .16, .62, 2, .04), white, Array.from({ length: cars }, () => [0, 0, 0])), carB = inst(new RoundedBoxGeometry(.33, .32, .38, 3, .05), pod, Array.from({ length: cars }, () => [0, 0, 0])), carC = inst(new THREE.BoxGeometry(.02, .3, .02), steel, Array.from({ length: cars * 2 }, () => [0, 0, 0])), sets = [[carA, carB, carC]]
  fab.add(solid)
  if (mirror) { const r = solid.clone(true); r.scale.y = -1; fab.add(r); const got = []; r.traverse(o => { if (o.isInstancedMesh) got.push(o) }); sets.push(got.slice(-3)) }
  // glossy floor over the mirrored room
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, length), new THREE.MeshStandardMaterial({ transparent: true, opacity: .84, metalness: .5, roughness: .3, color: '#77705a', map: tex(256, 256, (g, w, h) => { g.fillStyle = '#4c4739'; g.fillRect(0, 0, w, h); g.fillStyle = '#26231a'; for (let i = 22; i < 240; i += 15) for (let j = 22; j < 240; j += 15) { g.beginPath(); g.arc(i, j, 3.4, 0, 7); g.fill() } g.strokeStyle = '#15130d'; g.lineWidth = 7; g.strokeRect(0, 0, w, h) }, [W / .6, length / .6]) })); floor.rotation.x = -Math.PI / 2; floor.position.z = zc; fab.add(floor)
  if (tools) for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.07, length), glow('#c99b00')); l.rotation.x = -Math.PI / 2; l.position.set(s * (half - .5), .004, zc); fab.add(l) }
  const move = t => { for (const [a, b, c] of sets) { for (let i = 0; i < cars; i++) { const s = i % 2 ? 1 : -1, z = length * .28 - ((i * length / cars + t * (.9 + (i % 3) * .22) * (s > 0 ? 1 : .8)) % length), x = s * half * .62, zz = s > 0 ? z : length * .28 - length + (length * .28 - z); if (zz > carsUntil) { M4.makeScale(0, 0, 0); a.setMatrixAt(i, M4); b.setMatrixAt(i, M4); c.setMatrixAt(i * 2, M4); c.setMatrixAt(i * 2 + 1, M4); continue } a.setMatrixAt(i, M4.makeTranslation(x, 3.08, zz)); b.setMatrixAt(i, M4.makeTranslation(x, 2.68, zz)); for (const k of [0, 1]) c.setMatrixAt(i * 2 + k, M4.makeTranslation(x + (k ? .1 : -.1), 2.92, zz)) } a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = c.instanceMatrix.needsUpdate = true } }
  move(0)
  return { fab, move, mats: { white, steel, dark, pod } }
}

// Light passing over silicon splits into bands of colour. Under yellow light they run steel, gold and pale green.
export const FAN = `uniform vec4 uSheen;varying vec2 vXY;
vec3 spectrum(float t){t=fract(t);return t<.25?mix(vec3(.16,.24,.34),vec3(1.,.62,.05),t*4.):t<.5?mix(vec3(1.,.62,.05),vec3(1.,.9,.42),t*4.-1.):t<.75?mix(vec3(1.,.9,.42),vec3(.32,.72,.62),t*4.-2.):mix(vec3(.32,.72,.62),vec3(.16,.24,.34),t*4.-3.);}
vec3 fan(){float a=atan(vXY.y,vXY.x),r=length(vXY)/uSheen.z,w=pow(abs(cos(a-uSheen.y)),14.)*.9+pow(abs(cos(a-uSheen.y-1.15)),30.)*.55;return spectrum(r*1.25+.2+.1*sin(a*2.))*w*smoothstep(.06,.5,r)*uSheen.x;}`
