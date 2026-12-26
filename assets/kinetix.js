// The Kinetix scroll scene: a measured hand, then two hands holding a controller that reshapes to fit them.
// app.js calls window.KinetixScene(scene, renderer, T), where T holds the three.js classes and hand helpers it needs.
(() => {
  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  const RAD = Math.PI / 180;
  const HAND_LENGTH = 189.7, HAND_WIDTH = 82; // the 3D hand's own size, in mm
  const BACKDROP = 0x05070f;

  // Each finger: [knuckle bend, finger bend, spread], in degrees.
  const POSES = {
    calm: { thumb: [-4, 14, 8], index: [7, 14, 6], middle: [13, 20, 1], ring: [17, 26, -5], pinky: [19, 27, -11] },
    open: { thumb: [-6, 2, 14], index: [-2, 3, 9], middle: [-2, 3, 1], ring: [-1, 4, -6], pinky: [0, 5, -13] },
    fist: { thumb: [30, 44, -14], index: [62, 78, 0], middle: [66, 80, 0], ring: [68, 82, 0], pinky: [68, 82, 0] },
    near: { thumb: [-22, 12, 34], index: [-8, 34, 0], middle: [16, 26, 0], ring: [26, 30, 2], pinky: [32, 36, 3] },
  };

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // Zero speed and zero acceleration at both ends, so moves start and land softly.
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };

  // One smooth curve through all the keys (monotone cubic). It keeps moving through a key instead of
  // stopping there, and never overshoots one.
  const curves = new WeakMap();
  function path(at, keys) {
    let m = curves.get(keys);
    const n = keys.length;
    if (!m) {
      const d = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
      m = keys.map((_, i) => {
        if (!i || i === n - 1 || d[i - 1] * d[i] <= 0) return 0;
        const a = keys[i][0] - keys[i - 1][0], b = keys[i + 1][0] - keys[i][0];
        return (3 * (a + b)) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
      });
      curves.set(keys, m);
    }
    if (at <= keys[0][0]) return keys[0][1];
    if (at >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 1;
    while (at > keys[i][0]) i++;
    const [x0, y0] = keys[i - 1], [x1, y1] = keys[i], h = x1 - x0, t = (at - x0) / h, u = 1 - t;
    return (1 + 2 * t) * u * u * y0 + t * u * u * h * m[i - 1] + t * t * (3 - 2 * t) * y1 - t * t * u * h * m[i];
  }

  // A critically damped spring: follows its target smoothly and never bounces.
  class Spring {
    constructor(speed) { this.w = speed; this.v = 0; this.x = null; }
    to(target, dt) {
      if (this.x === null || dt <= 0) { this.x = target; this.v = 0; return target; }
      const e = Math.exp(-this.w * dt), d = this.x - target, k = (this.v + this.w * d) * dt;
      this.x = target + (d + k) * e;
      this.v = (this.v - this.w * k) * e;
      return this.x;
    }
  }

  // Keyframes along the scroll, from 0 to 1.
  const KEYS = {
    size: [[.745, 0], [.82, -1], [.93, 1], [1, 0]],
    padTilt: [[.39, -1.2], [.62, -.36], [.76, -.24], [.88, -.36], [1, -.22]],
    padTurn: [[.39, .9], [.62, -.2], [.77, .19], [.9, -.2], [1, .1]],
    padShift: [[.56, 0], [.70, -5], [.86, 5], [1, -2]],
    padLift: [[.62, 0], [.78, 4], [.92, -3], [1, 2]],
    handTurn: [[0, -1.25], [.14, -.04], [.24, .10], [.35, -.42], [.52, -.2]],
    handRise: [[0, -70], [.13, 0], [.24, 3], [.34, -5], [.45, 0]],
  };

  const NOISE = `
float kHash(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float kNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(kHash(i),kHash(i+vec3(1,0,0)),f.x),mix(kHash(i+vec3(0,1,0)),kHash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(kHash(i+vec3(0,0,1)),kHash(i+vec3(1,0,1)),f.x),mix(kHash(i+vec3(0,1,1)),kHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
// Tilts a normal by a height field, in screen space.
vec3 kBump(vec3 n,vec3 eye,float h){vec3 sx=dFdx(eye),sy=dFdy(eye),r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);
return normalize(abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));}
float kBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
`;

  const swap = (src, pairs) => pairs.reduce((s, [find, put]) => {
    if (!s.includes(find)) console.warn('Kinetix shader: missing', find);
    return s.replace(find, () => put);
  }, src);
  const after = (name, code) => [`#include <${name}>`, `#include <${name}>\n${code}`];

  // ---------------------------------------------------------------- skin

  async function skinMaterial(T) {
    const [color, normal, rough] = await T.skinMaps();
    const m = new T.MeshPhysicalMaterial({ roughness: 1, metalness: 0, normalMap: normal, sheen: .1, sheenRoughness: .55, specularIntensity: .75 });
    m.normalScale.set(.95, .95);
    m.color.set('#b48468');
    m.sheenColor.set('#ff9a78');
    m.defines = { ...m.defines, KX_FULL: 1 };
    m.envMapIntensity = .55;
    m.userData.maps = [normal, color, rough];
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uSkin: { value: color }, uRough: { value: rough } });
      s.vertexShader = swap(s.vertexShader, [
        after('common', 'attribute vec4 nail; varying vec4 vNail;'),
        // Tuck the wrist inside the sleeve, so a bent hand never pokes through the cloth.
        after('begin_vertex', 'vNail = nail; { vec2 mid = vec2(.0027, -.0016); transformed.xy = mid + (transformed.xy - mid) * (1. - .2 * smoothstep(.0065, .0135, position.z)); }'),
      ]);
      s.fragmentShader = swap(s.fragmentShader, [
        after('common', `varying vec4 vNail; uniform sampler2D uSkin, uRough; vec3 kxMap, kxSmooth, kxShade; float kxNail;${NOISE}`),
        // The bundle's own light response for skin: red light spreads further under the surface than blue.
        ['#include <lights_physical_pars_fragment>', T.skinLights],
        after('color_fragment', `
vec3 sk = texture2D(uSkin, vNormalMapUv).rgb * 2.; kxMap = texture2D(uRough, vNormalMapUv).rgb; kxNail = kxMap.g;
float cave = kxMap.b * kxMap.b, grey = dot(sk, vec3(.3, .59, .11));
sk = mix(vec3(grey), sk, 1.3) * vec3(.97, 1., 1.03);
// Blood sits unevenly under real skin: soft red and pale patches, wide and small.
float blot = kNoise(vec3(vNormalMapUv * vec2(26., 14.), 1.)) * .6 + kNoise(vec3(vNormalMapUv * vec2(90., 48.), 7.)) * .4 - .5;
vec3 flesh = diffuseColor.rgb * mix(vec3(1.), vec3(1.22, 1.10, 1.06), vNail.z) * sk;
flesh *= 1. + blot * vec3(.10, .24, .22);
vec3 plate = mix(diffuseColor.rgb, vec3(.78, .47, .39), .52) * mix(vec3(1.), sk, .6);
diffuseColor.rgb = mix(flesh, plate, kxNail) * mix(vec3(.78, .55, .48), vec3(1.), cave);
kxShade = pow(vec3(vNail.w), vec3(.72, 1.05, 1.2));`),
        ['#include <roughnessmap_fragment>', `
float roughnessFactor = mix(clamp(kxMap.r * .98 + .04, .3, 1.), .26, kxNail);`],
        ['#include <normal_fragment_maps>', `
kxSmooth = normal;
vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.;
// The scan's broad folds look lumpy once the hand is bent, so keep the fine lines and ease off the folds.
vec3 broad = texture2D(normalMap, vNormalMapUv, 5.).xyz * 2. - 1.;
mapN.xy = (mapN.xy * 1.12 - broad.xy * .72) * normalScale * (1. - .6 * kxNail) * (1. - .38 * vNail.z);
normal = normalize(tbn * mapN);
float pore = kNoise(vec3(vNormalMapUv * vec2(900., 480.), 3.));
normal = kBump(normal, -vViewPosition, pore * .0008 * (1. - kxNail));`],
        ['#include <aomap_fragment>', `
reflectedLight.indirectDiffuse *= kxShade * mix(.55, 1., cave); reflectedLight.indirectSpecular *= kxShade.g * cave;
reflectedLight.directSpecular *= mix(.35, 1., cave) * mix(1., kxShade.g, .6);`],
      ]);
    };
    m.customProgramCacheKey = () => 'kinetix-skin';
    return m;
  }

  // ---------------------------------------------------------------- sleeve

  // A knit cuff and a sleeve that fades into the backdrop, so the arm never ends in a cut.
  function sleeveGeometry(T, cuff) {
    const around = 96, cx = .0027, cy = -.0016;
    const ring = Array.from({ length: around }, (_, i) => [cuff.p[i * 3] - cx, cuff.p[i * 3 + 1] - cy]);
    // [how far down the arm in m, how wide compared with the wrist]
    const rows = [[.030, .90], [.018, .95], [.0105, .985], [.0085, 1.02], [.0085, 1.065], [.0105, 1.09], [.016, 1.095], [.024, 1.085], [.032, 1.085], [.038, 1.10],
      [.0415, 1.15], [.046, 1.235], [.053, 1.30], [.062, 1.33], [.074, 1.35], [.088, 1.37], [.104, 1.39], [.122, 1.41], [.142, 1.43]];
    const pos = [], knit = [], index = [];
    rows.forEach(([z, wide], r) => {
      for (let a = 0; a <= around; a++) {
        const [x, y] = ring[a % around], turn = (a / around) * Math.PI * 2, loose = ease(.040, .062, z);
        // Forearms are rounder than wrists, and loose cloth folds.
        const round = lerp(1, .0262 / Math.hypot(x, y), loose * .5);
        const fold = 1 + loose * (.022 * Math.sin(turn * 3 + z * 95) + .016 * Math.sin(turn * 5 - z * 150 + 1));
        pos.push(cx + x * wide * round * fold, cy + y * wide * round * fold, z + loose * .0025 * Math.sin(turn * 2 + 1));
        knit.push(turn, z);
        if (r && a) {
          const w = around + 1, p = r * w + a;
          index.push(p - w - 1, p - w, p - 1, p - 1, p - w, p);
        }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('knit', new T.BufferAttribute(new Float32Array(knit), 2));
    g.setIndex(index);
    g.computeVertexNormals();
    // Close the seam where the loop meets itself.
    const n = g.attributes.normal;
    for (let r = 0; r < rows.length; r++) {
      const a = r * (around + 1), b = a + around, v = new T.Vector3().fromBufferAttribute(n, a).add(new T.Vector3().fromBufferAttribute(n, b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
    return g;
  }

  function sleeveMaterial(T, trim) {
    const m = new T.MeshPhysicalMaterial({ color: 0x1b2233, roughness: .92, metalness: 0, sheen: .5, sheenRoughness: .5, sheenColor: 0x5f74a8, envMapIntensity: .5, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTrim = { value: new T.Color(trim) };
      s.uniforms.uBack = { value: new T.Color(BACKDROP) };
      s.vertexShader = swap(s.vertexShader, [
        after('common', 'attribute vec2 knit; varying vec2 vKnit; varying vec3 vAt;'),
        after('begin_vertex', 'vKnit = knit; vAt = position;'),
      ]);
      s.fragmentShader = swap(s.fragmentShader, [
        after('common', `varying vec2 vKnit; varying vec3 vAt; uniform vec3 uTrim, uBack; float kLine;${NOISE}`),
        after('color_fragment', `
float cuffed = 1. - smoothstep(.0385, .0405, vKnit.y);
float rib = cos(vKnit.x * 58.) * smoothstep(1.6, .5, fwidth(vKnit.x * 58.)), yarn = kNoise(vAt * 2600.);
float cloth = kNoise(vAt * vec3(1500., 1500., 1900.));
kLine = smoothstep(.0150, .0154, vKnit.y) * smoothstep(.0186, .0182, vKnit.y);
diffuseColor.rgb *= .72 + .5 * yarn;
diffuseColor.rgb *= mix(1., .62 + .38 * smoothstep(-.9, .5, rib), cuffed);
diffuseColor.rgb = mix(diffuseColor.rgb, uTrim * (.55 + .3 * yarn) * (.7 + .3 * smoothstep(-.9, .5, rib)), kLine);`),
        after('normal_fragment_maps', `
normal = kBump(normal, -vViewPosition, mix(cloth * .0014, rib * .0065 + yarn * .0015, cuffed));`),
        after('emissivemap_fragment', 'totalEmissiveRadiance += uTrim * kLine * .06;'),
        after('opaque_fragment', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uBack, smoothstep(.050, .118, vKnit.y));'),
      ]);
    };
    m.customProgramCacheKey = () => 'kinetix-sleeve';
    return m;
  }

  // ---------------------------------------------------------------- controller

  // Where things sit on the front of the controller, in mm.
  const LAYOUT = `
float kButtons(vec2 p){vec2 b=p-vec2(53.6,21.2);return min(length(vec2(abs(b.x)-10.3,b.y)),length(vec2(b.x,abs(b.y)-10.3)))-5.;}
float kPad(vec2 p){vec2 c=p+vec2(53.6,-21.2);return min(kBox(c,vec2(12.1,4.2),1.),kBox(c,vec2(4.2,12.1),1.));}
float kSticks(vec2 p){return length(vec2(abs(p.x)-28.,p.y-.2))-12.4;}
float kPills(vec2 p){return kBox(vec2(abs(p.x)-33.7,p.y-41.),vec2(2.7,5.2),2.6);}
float kTouch(vec2 p){return kBox(p-vec2(0.,31.8),vec2(22.1,12.1),2.6);}
float kHome(vec2 p){return length(p-vec2(0.,-.8))-5.8;}
`;

  function shellMaterial(T, reach) {
    const m = new T.MeshPhysicalMaterial({ color: 0xb4b7bf, roughness: .5, metalness: 0, clearcoat: .1, clearcoatRoughness: .45, envMapIntensity: .62 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uReach = reach;
      s.vertexShader = swap(s.vertexShader, [
        after('common', 'attribute vec2 reach; varying vec2 vReach; varying vec3 vAt, vOut;'),
        after('begin_vertex', 'vReach = reach; vAt = position; vOut = normal;'),
      ]);
      s.fragmentShader = swap(s.fragmentShader, [
        after('common', `uniform float uReach; varying vec2 vReach; varying vec3 vAt, vOut; vec3 kGlow; float kDark, kGroove;${NOISE}${LAYOUT}`),
        after('color_fragment', `
vec2 p = vAt.xy; float mm = max(length(dFdx(vAt)), length(dFdy(vAt))), front = smoothstep(.0, .25, vOut.z);
// Dark centre piece around the sticks, like the two-tone shell of a real controller.
float mid = kBox(p - vec2(0., 1.5), vec2(45.5, 18.4), 17.);
kDark = smoothstep(mm, -mm, mid) * front;
// The two halves of the shell meet in a thin line around the side.
float slope = length(vec2(dFdx(vOut.z), dFdy(vOut.z))) / max(mm, 1e-4), seam = abs(vOut.z + .12) / max(slope, .004);
kGroove = max(1. - smoothstep(.18, .18 + mm * 1.5, seam), (1. - smoothstep(.16, .16 + mm * 1.5, abs(mid))) * front);
vec3 shell = mix(diffuseColor.rgb, vec3(.018, .020, .026), kDark);
// Parts sit in the shell, so the shell darkens right next to them.
float near = min(min(min(kButtons(p), kPad(p)), min(kSticks(p), kPills(p))), min(kTouch(p), kHome(p)));
float touching = 1. - .62 * exp(-max(near, 0.) / 1.5) * front;
// Speaker holes under the touchpad.
vec2 g = p - vec2(0., 12.6), cell = vec2(1.9, 1.7); vec2 q = vec2(g.x - cell.x * .5 * mod(floor(g.y / cell.y + .5), 2.), g.y);
vec2 id = floor(q / cell + .5); float hole = length(q - id * cell) - .42;
hole = (1. - smoothstep(-mm * .7, mm * .7, hole)) * step(abs(id.y), 1.5) * step(abs(g.x), 9.6) * front;
// What each hand can reach, growing out from the thumbs and fading softly at the edge.
float grow = uReach * 150.;
vec2 far = vec2(distance(vAt, vec3(-58., 4., 10.)), distance(vAt, vec3(58., 4., 10.)));
vec2 on = smoothstep(vec2(.05), vec2(.72), vReach) * (1. - smoothstep(vec2(grow - 34.), vec2(grow), far)) * step(.001, uReach);
on *= on * (3. - 2. * on) * .35 + .65;
vec2 rim = exp(-pow((far - grow + 20.) / 11., vec2(2.))) * smoothstep(vec2(.05), vec2(.6), vReach);
vec3 pk = vec3(.93, .20, .47), bl = vec3(.075, .27, .95);
float sum = on.x + on.y; vec3 tint = (pk * on.x + bl * on.y) / max(sum, 1e-3); sum = min(sum, 1.);
shell = mix(shell, tint * mix(1., .30, kDark), sum * .84);
kGlow = tint * sum * mix(.07, .09, kDark) + (pk * rim.x + bl * rim.y) * .35 * (1. - smoothstep(.7, 1., uReach)) * step(.001, uReach);
// Light bar beside the touchpad.
float bar = abs(kTouch(p) - .75) - .32; bar = (1. - smoothstep(-mm, mm, bar)) * smoothstep(20.5, 21.6, abs(p.x)) * smoothstep(21., 24., p.y) * front;
float halo = exp(-max(kTouch(p) - 1., 0.) / 2.2) * smoothstep(17., 22., abs(p.x)) * smoothstep(19., 25., p.y) * front;
vec3 lamp = vec3(.16, .42, 1.); kGlow += lamp * (bar * 1.5 + halo * .10);
diffuseColor.rgb = shell * touching * (1. - .85 * hole) * (1. - .8 * kGroove);
kGlow *= 1. - .7 * kGroove;`),
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .46, kDark) + .10 * (kNoise(vAt * 3.2) - .5);'],
        after('normal_fragment_maps', `
// Fine moulded grain, fading out before it can shimmer.
float grain = kNoise(vAt * 2.6) * smoothstep(.45, .12, mm) * (1. - kDark);
normal = kBump(normal, -vViewPosition, grain * .001);`),
        after('emissivemap_fragment', 'totalEmissiveRadiance += kGlow;'),
        ['#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= (1. - .8 * kGroove) * touching * (1. - .62 * kDark); reflectedLight.directSpecular *= 1. - .5 * kDark; reflectedLight.indirectDiffuse *= touching;'],
      ]);
    };
    m.customProgramCacheKey = () => 'kinetix-shell';
    return m;
  }

  // Buttons, sticks, triggers and touchpad share one material and pick their look by part number.
  // 0 D-pad, 1 face buttons, 2 and 3 sticks, 4 and 5 triggers, 6 and 7 bumpers, 8 touchpad, 9 and 10 pills, 11 home.
  function partsMaterial(T, kind, tilt, set) {
    const m = new T.MeshPhysicalMaterial({ roughness: .5, metalness: 0, clearcoat: .3, clearcoatRoughness: .35, envMapIntensity: .75, ...set });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTilt = tilt;
      s.vertexShader = swap(s.vertexShader, [
        after('common', 'attribute float part, stick; uniform vec2 uTilt; varying float vPart; varying vec3 vAt, vOut;'),
        after('begin_vertex', `vPart = part; vAt = position; vOut = normal;
if (stick != 0.) { vec2 lean = uTilt * vec2(stick, 1.), c = position.xy - vec2(28.35 * stick, -2.);
  transformed.xy += lean * (position.z - 11.); transformed.z -= dot(lean, c); }`),
      ]);
      s.fragmentShader = swap(s.fragmentShader, [
        after('common', `varying float vPart; varying vec3 vAt, vOut; float kRough, kCoat, kHigh;${NOISE}${LAYOUT}`),
        after('color_fragment', `
float id = floor(vPart + .5), mm = max(length(dFdx(vAt)), length(dFdy(vAt))); kRough = roughness; kCoat = clearcoat; kHigh = 0.;
${kind === 'cap' ? `
vec3 dark = vec3(.020, .022, .028); diffuseColor.rgb = dark;
if (id < 1.5) { kRough = .42; kCoat = .22; }
else if (id < 3.5) {
  // Rubber stick: smooth dish on top, fine grip teeth round the edge.
  vec2 c = vAt.xy - vec2(id < 2.5 ? -28.35 : 28.35, -2.); float r = length(c), a = atan(c.y, c.x);
  float edge = smoothstep(6.7, 7.2, r); kRough = mix(.62, .8, edge); kCoat = 0.;
  kHigh = edge * cos(a * 64.) * .10 + (1. - edge) * kNoise(vAt * 4.) * .03 - smoothstep(.35, .0, abs(r - 6.8)) * .12;
  diffuseColor.rgb = vec3(.024, .025, .030) * (1. - .35 * smoothstep(.5, .1, abs(r - 6.8)));
}
else if (id < 5.5) { kRough = .5; kCoat = .1; kHigh = kNoise(vAt * 2.4) * .05; }
else if (id < 7.5) { kRough = .3; kCoat = .45; }
else if (id < 8.5) {
  // Touchpad: same white as the shell, with tiny raised marks.
  vec2 q = mod(vAt.xy + vec2(0., .8), 1.6) - .8, h = mod(vAt.xy + vec2(.8, 0.), 1.6) - .8; float dots = 1. - smoothstep(.22, .22 + mm, min(length(q), length(h)));
  dots *= smoothstep(.34, .14, mm);
  diffuseColor.rgb = vec3(.40, .415, .45) * (1. - .16 * dots); kRough = .55; kCoat = 0.; kHigh = dots * .05;
  float rim = kTouch(vAt.xy); diffuseColor.rgb *= 1. - .5 * smoothstep(-.7, .0, rim);
}
else if (id < 10.5) { diffuseColor.rgb = vec3(.05, .053, .062); kRough = .4; }
else { kRough = .28; kCoat = .6; diffuseColor.rgb = dark * 1.2; }` : kind === 'mark' ? `
// Button symbols in their familiar colours, all a little muted.
if (id < .5) diffuseColor.rgb = vec3(.42, .45, .52);
else { vec2 b = vAt.xy - vec2(53.6, 21.2); diffuseColor.rgb = abs(b.y) > abs(b.x) ? (b.y > 0. ? vec3(.10, .62, .42) : vec3(.20, .40, .92)) : (b.x > 0. ? vec3(.88, .16, .20) : vec3(.86, .34, .66)); }` : ''}`),
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;'],
        after('normal_fragment_maps', 'normal = kBump(normal, -vViewPosition, kHigh * .02);'),
        after('lights_physical_fragment', 'material.clearcoat = kCoat;'),
        after('emissivemap_fragment', kind === 'mark' ? 'totalEmissiveRadiance += diffuseColor.rgb * .16;' : ''),
      ]);
    };
    m.customProgramCacheKey = () => 'kinetix-parts-' + kind;
    return m;
  }

  // Averages each point with its neighbours. The stored reach is close to on or off per point,
  // which is what made the colour edges look chopped up.
  function soften(values, index, rounds) {
    const n = values.length / 2, near = new Float32Array(n), sum = new Float32Array(n * 2);
    for (let k = 0; k < index.length; k++) near[index[k]] += 2;
    for (let r = 0; r < rounds; r++) {
      sum.fill(0);
      for (let k = 0; k < index.length; k += 3) {
        const a = index[k], b = index[k + 1], c = index[k + 2];
        for (let h = 0; h < 2; h++) {
          const A = values[a * 2 + h], B = values[b * 2 + h], C = values[c * 2 + h];
          sum[a * 2 + h] += B + C; sum[b * 2 + h] += A + C; sum[c * 2 + h] += A + B;
        }
      }
      for (let i = 0; i < n; i++) for (let h = 0; h < 2; h++) if (near[i]) values[i * 2 + h] = lerp(values[i * 2 + h], sum[i * 2 + h] / near[i], .7);
    }
    return values;
  }

  // Photo-studio lighting: big soft boxes for clean highlights, pink from the left hand's side and blue from the right's.
  function studio(T, renderer) {
    const room = new T.Scene();
    room.background = new T.Color(0x07080c);
    const box = (color, power, w, h, at) => {
      const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
      p.position.set(...at); p.lookAt(0, 0, 0); room.add(p);
    };
    box(0xfff8f0, 7, 8, 3.4, [-1, 6, 2.5]);
    box(0xfff4ea, 2.4, 4.5, 5, [-5, 2.5, 5.5]);
    box(0xe9f0ff, 1.8, 4, 3, [4.5, 1.5, 6]);
    box(0x5f8dff, 7, 1.6, 7, [7, 1.5, -1]);
    box(0xff7fc0, 5, 1.3, 6, [-7, 0, -1.5]);
    box(0x8fb0ff, 2.5, 6, 1.2, [0, -5, 3]);
    box(0xffffff, 5, 7, 1, [0, 3.5, -7]);
    const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, .045).texture;
    maker.dispose();
    return map;
  }

  // ---------------------------------------------------------------- scene

  window.KinetixScene = (scene, renderer, T) => {
    const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
    const root = new T.Group(), pad = new T.Group(), right = new T.Group(), left = new T.Group(), rightHand = new T.Group(), leftHand = new T.Group();
    root.scale.setScalar(.02);
    root.add(pad, right, left);
    right.add(rightHand);
    left.add(leftHand);
    for (const g of [right, left, rightHand, leftHand]) g.matrixAutoUpdate = false;
    scene.add(root);

    const key = new T.DirectionalLight(0xfff6f0, 2.35);
    key.position.set(-4.2, 6, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -5e-4;
    key.shadow.normalBias = .018;
    Object.assign(key.shadow.camera, { left: -4.8, right: 4.8, top: 4.8, bottom: -4.8, near: 2, far: 18 });
    const blue = new T.DirectionalLight(0x5a86ff, 2.3), pink = new T.DirectionalLight(0xff8cc4, 1.3);
    blue.position.set(6, 2.5, -5);
    pink.position.set(-6, .5, -4.5);
    scene.add(key, blue, pink);

    const kin = { root, ready: false, born: 0, load, update, flow, path, spot: {} };
    const morphs = [], tilt = { value: { x: 0, y: 0 } }, reach = { value: 0 };
    let info, hand, bones, rest, pose, tipX = 0, tipY = 0;

    // Scroll arrives in steps. This turns it into one continuous glide.
    const scroll = new Spring(10);
    function flow(at, dt, still) {
      if (still || scroll.x === null || Math.abs(at - scroll.x) > .4) { scroll.x = at; scroll.v = 0; return at; }
      return scroll.to(at, dt);
    }

    async function load(rest_) {
      const file = T.unzip('assets/hand/controller.gz'), skinReady = skinMaterial(T), data = await file;
      const head = new DataView(data).getUint32(0, true);
      info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head)));
      const types = { i2: Int16Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array };
      const part = (name) => { const [t, count, at] = info.parts[name]; return new types[t](data.slice(4 + head + at, 4 + head + at + count * types[t].BYTES_PER_ELEMENT)); };
      const inMm = (list) => Float32Array.from(list, (v) => v / 100);
      const attr = (list, size, norm) => new T.BufferAttribute(list, size, norm);
      const minus = (a, b) => { for (let i = 0; i < a.length; i++) a[i] -= b[i]; return a; };

      // Shell, with its small, large and unshaped versions as morph targets.
      const shell = new T.BufferGeometry(), index = part('body.i'), base = inMm(part('body.p.avg'));
      const normals = (points) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', attr(points, 3)); g.setIndex(attr(index, 1)); g.computeVertexNormals();
        return g.attributes.normal.array;
      };
      const flat = normals(base), others = ['block', 'small', 'large'].map((n) => inMm(part('body.p.' + n)));
      shell.setAttribute('position', attr(base, 3));
      shell.setAttribute('normal', attr(flat, 3));
      shell.setAttribute('reach', attr(soften(Float32Array.from(part('body.reach'), (v) => v / 255), index, 44), 2));
      shell.setIndex(attr(index, 1));
      shell.morphAttributes.normal = others.map((o) => attr(minus(normals(o), flat), 3));
      shell.morphAttributes.position = others.map((o) => attr(minus(o, base), 3));
      shell.morphTargetsRelative = true;
      let sum = 0, count = 0;
      for (let i = 0; i < base.length; i += 3) {
        tipY = Math.min(tipY, base[i + 1]);
        if (base[i] > 0 && base[i + 1] < -34) { sum += base[i]; count++; }
      }
      tipX = sum / count;
      await rest_();

      const shellSkin = shellMaterial(T, reach), body = new T.Mesh(shell, shellSkin);
      body.castShadow = body.receiveShadow = true;
      body.frustumCulled = false;
      pad.add(body);
      morphs.push(body);

      const plain = (set) => new T.MeshPhysicalMaterial(set);
      const looks = {
        a: partsMaterial(T, 'cap', tilt),
        d: partsMaterial(T, 'well', tilt, { color: 0x0b0d12, roughness: .55, clearcoat: .2 }),
        w: partsMaterial(T, 'mark', tilt, { roughness: .45 }),
        k: plain({ color: 0x0b0e18, roughness: .6 }),
        m: plain({ color: 0x3a3f4c, metalness: .9, roughness: .34 }),
        g: plain({ color: 0x9fc0ff, emissive: 0x3f78f5, emissiveIntensity: 1.2 }),
      };
      for (const name of Object.keys(looks)) {
        if (!info.parts[name + '.p']) continue;
        const g = new T.BufferGeometry(), at = inMm(part(name + '.p')), ids = part(name + '.part');
        g.setAttribute('position', attr(at, 3));
        g.setAttribute('normal', attr(Float32Array.from(part(name + '.n'), (v) => v / 127), 3));
        g.setAttribute('part', attr(Float32Array.from(ids), 1));
        // Only the cap and stem of a stick lean, not the well around it.
        g.setAttribute('stick', attr(Float32Array.from(ids, (id, i) => {
          if (id !== 2 && id !== 3) return 0;
          const side = id === 2 ? -1 : 1;
          return name === 'a' || (name === 'd' && at[i * 3 + 2] > 18.5 && Math.hypot(at[i * 3] - 28.35 * side, at[i * 3 + 1] + 2) < 9.5) ? side : 0;
        }), 1));
        g.setIndex(attr(part(name + '.i'), 1));
        g.morphAttributes.position = [0, 1, 2].map((k) => {
          const move = new Float32Array(at.length);
          for (let i = 0; i < ids.length; i++) for (let c = 0; c < 3; c++) move[i * 3 + c] = info.move[ids[i]][k][c];
          return attr(move, 3);
        });
        g.morphTargetsRelative = true;
        const mesh = new T.Mesh(g, looks[name]);
        mesh.castShadow = name === 'a' || name === 'd';
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        pad.add(mesh);
        morphs.push(mesh);
      }
      await rest_();

      // Finger bones, and the hand skinned onto them.
      bones = {};
      rest = new Map();
      for (const f of FINGERS) {
        let up = null;
        bones[f] = info.rest[f].map(([p, q, s]) => {
          const b = new T.Object3D();
          b.position.fromArray(p); b.quaternion.fromArray(q); b.scale.fromArray(s); b.updateMatrix();
          rest.set(b, { q: b.quaternion.clone(), p: b.position.clone() });
          up?.add(b);
          return (up = b);
        });
      }
      const skin = await skinReady;
      await rest_();
      hand = await T.Hand.make(bones, rest, skin);
      rightHand.add(hand.mesh);
      const twin = new T.Mesh(hand.geo, skin);
      twin.frustumCulled = false;
      twin.castShadow = twin.receiveShadow = true;
      leftHand.add(twin);
      await rest_();

      const sleeve = sleeveGeometry(T, info.cuff);
      for (const [group, trim] of [[rightHand, 0x3f78ff], [leftHand, 0xff6db4]]) {
        const s = new T.Mesh(sleeve, sleeveMaterial(T, trim));
        s.frustumCulled = false;
        s.receiveShadow = true;
        group.add(s);
      }

      pose = Object.fromEntries(Object.entries(info.pose).map(([name, p]) => {
        const at = V(), q = new T.Quaternion(), s = V();
        new T.Matrix4().fromArray(p.m).decompose(at, q, s);
        return [name, { p: at, q, s, a: p.q }];
      }));
      scene.environment = studio(T, renderer);
      kin.info = info;
      kin.materials = [skin, shellSkin];
      kin.maps = skin.userData.maps;
      setFingers(POSES.calm);
      hand.update();
      kin.ready = true;
      return kin;
    }

    function bend(finger, [knuckle, curl, spread]) {
      const chain = finger === 'thumb' ? bones[finger] : bones[finger].slice(1);
      const turn = (b, x, y = 0) => {
        b.quaternion.copy(rest.get(b).q);
        if (y) b.rotateY(y * RAD);
        if (x) b.rotateX(-x * RAD);
        b.updateMatrix();
      };
      turn(chain[0], knuckle, spread);
      turn(chain[1], curl);
      turn(chain[2], curl * (finger === 'thumb' ? .85 : .6));
    }
    const setFingers = (p) => FINGERS.forEach((f) => bend(f, p[f]));
    const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
    const chainEnd = new T.Matrix4();
    const thumbTip = (out) => { chainEnd.identity(); for (const b of bones.thumb) chainEnd.multiply(b.matrix); return out.setFromMatrixPosition(chainEnd); };

    // Each finger follows on its own spring, the little finger last, so they never move as one block.
    const springs = Object.fromEntries(FINGERS.map((f, i) => [f, [0, 1, 2].map(() => new Spring(26 - i * 2.5))]));

    const facing = (() => {
      const a = 92 * RAD, up = V(Math.cos(a), Math.sin(a), 0), z = up.clone().negate(), y = V(0, 0, 1).applyAxisAngle(up, 10 * RAD);
      return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z));
    })();
    const padM = new T.Matrix4(), hold = new T.Matrix4(), mirror = new T.Matrix4().makeScale(-1, 1, 1), one = V(1, 1, 1);
    const turnE = new T.Euler(), freeQ = new T.Quaternion(), gripQ = new T.Quaternion(), freeP = V(), gripP = V(), size3 = V(), at3 = V(), s3 = V(), tipA = V(), tipB = V();
    let last = null;

    // at: scroll position 0 to 1. time: seconds. still: the visitor asked for reduced motion.
    function update(at, time, still) {
      const dt = still || last === null ? 0 : clamp(time - last, 0, .05), life = still ? 0 : 1;
      last = time;
      const size = path(at, KEYS.size), big = Math.abs(size), end = size < 0 ? pose.small : pose.large;
      const shaped = ease(.57, .70, at), meet = ease(.37, .64, at), apart = 1 - ease(.50, .70, at), free = 1 - ease(.36, .5, at), held = ease(.7, .78, at) * life;

      let lean = null;
      FINGERS.forEach((f, i) => {
        const late = (4 - i) * .012, order = i * .009;
        const fist = ease(.235 + late, .315 + late, at) * (1 - ease(.34 + late, .43 + late, at));
        let p = mix(POSES.calm[f], POSES.open[f], ease(.02, .14, at));
        p = mix(p, POSES.fist[f], fist);
        p = mix(p, POSES.near[f], ease(.41, .58, at));
        p = mix(p, mix(pose.avg.a[f], end.a[f], big), ease(.60 + order, .70 + order, at));
        const breath = Math.sin(time * 1.25 - i * .38) * life * free * (1 - fist);
        p[0] += breath * 1.7; p[1] += breath * 2.3; p[2] -= breath * .5;
        p = p.map((v, k) => springs[f][k].to(v, dt));
        if (f === 'thumb' && held > .01) {
          // The thumbs roll the sticks a little, and the sticks lean by exactly as much as the thumb tips move.
          bend(f, p); thumbTip(tipA);
          p[0] += held * (1.5 * Math.sin(time * .83) + .7 * Math.sin(time * 1.71 + 1));
          p[2] += held * (2.0 * Math.sin(time * .67 + .8) + .9 * Math.sin(time * 1.43));
          bend(f, p); lean = thumbTip(tipB).sub(tipA);
        } else bend(f, p);
      });
      kin.moved = hand.update();

      pad.visible = left.visible = at > .39;
      const rise = ease(.38, .65, at), shift = path(at, KEYS.padShift), lift = 10 + path(at, KEYS.padLift);
      const bob = Math.sin(time * .9) * 1.3 * life * rise;
      pad.position.set(shift, lerp(-270, lift, rise) + bob, lerp(-70, 0, rise));
      pad.rotation.set(
        path(at, KEYS.padTilt) + Math.sin(time * .61 + 1) * .014 * life,
        path(at, KEYS.padTurn) + Math.sin(time * .47) * .028 * life,
        Math.sin(time * .39 + 2) * .010 * life);
      pad.updateMatrix();
      padM.compose(at3.set(shift, lift + bob, 0), pad.quaternion, one); // where the controller settles
      for (const m of morphs) {
        m.morphTargetInfluences[0] = 1 - shaped;
        m.morphTargetInfluences[1] = Math.max(0, -size) * shaped;
        m.morphTargetInfluences[2] = Math.max(0, size) * shaped;
      }
      reach.value = ease(.655, .80, at);

      // The right hand on its own, being measured.
      const [long, wide] = info.hands.avg;
      turnE.set(Math.sin(time * .7) * .02 * life * free, path(at, KEYS.handTurn) + Math.sin(time * .42) * .04 * life * free, Math.sin(time * .53) * .012 * life * free);
      freeQ.setFromEuler(turnE).multiply(facing);
      freeP.set(3, -8, (-78 * long) / HAND_LENGTH).applyQuaternion(freeQ).negate();
      freeP.y += path(at, KEYS.handRise) + Math.sin(time * 1.1) * 2 * life * free;
      size3.set((1e3 * wide) / HAND_WIDTH, (1e3 * long) / HAND_LENGTH, (1e3 * long) / HAND_LENGTH);

      // The same hand on the controller, sized to match.
      gripP.copy(pose.avg.p).lerp(end.p, big).add(at3.set(62 * apart, -14 * apart, 10 * apart));
      hold.compose(gripP, pose.avg.q, s3.copy(pose.avg.s).lerp(end.s, big));
      if (lean) {
        const e = hold.elements;
        tilt.value.x = clamp((e[0] * lean.x + e[4] * lean.y + e[8] * lean.z) / 17, -.3, .3);
        tilt.value.y = clamp((e[1] * lean.x + e[5] * lean.y + e[9] * lean.z) / 17, -.3, .3);
      } else tilt.value.x = tilt.value.y = 0;
      const other = hold.clone();
      hold.premultiply(padM).decompose(at3, gripQ, s3);
      rightHand.matrix.compose(freeP.lerp(at3, meet), freeQ.slerp(gripQ, meet), size3.lerp(s3, meet));

      // The left hand comes up beside the controller.
      const away = 1 - ease(.40, .66, at);
      other.elements[12] += 70 * away;
      other.elements[13] -= 330 * away;
      leftHand.matrix.copy(pad.matrix).multiply(mirror).multiply(other);
      right.matrixWorldNeedsUpdate = rightHand.matrixWorldNeedsUpdate = leftHand.matrixWorldNeedsUpdate = true;
      root.updateMatrixWorld(true);

      const to = size < 0 ? info.hands.small : info.hands.large, grip = size < 0 ? info.d.small.grip : info.d.large.grip;
      kin.size = size;
      kin.hand = [Math.round(lerp(long, to[0], big)), Math.round(lerp(wide, to[1], big))];
      kin.grip = lerp(info.d.block.grip, lerp(info.d.avg.grip, grip, big), shaped);
      kin.grow = shaped;
    }

    kin.joint = (i, out) => out.setFromMatrixPosition(hand.at[i]).applyMatrix4(rightHand.matrixWorld);
    kin.links = () => hand.links;
    kin.onHand = (x, y, z, out) => out.set(x / 1e3, y / 1e3, z / 1e3).applyMatrix4(rightHand.matrixWorld);
    kin.onPad = (x, y, z, out) => out.set(x, y, z).applyMatrix4(pad.matrixWorld);
    kin.tip = () => [tipX, tipY];
    return kin;
  };
})();
