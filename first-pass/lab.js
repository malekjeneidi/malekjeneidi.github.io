// Train a failure alarm in the browser: logistic regression on real readings, scored two ways.
(() => {
  // This part runs in a background worker so the page stays smooth
  const worker = () => {
    let X, y, N, S, week
    const auc = (idx, s) => { const o = idx.slice().sort((a, b) => s[a] - s[b]); let r = 0, p = 0; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && s[o[j]] === s[o[i]]) j++; const m = (i + j + 1) / 2; for (; i < j; i++) if (y[o[i]]) { r += m; p++ } } const q = o.length - p; return p && q ? [(r - p * (p + 1) / 2) / (p * q), p * q] : [0, 0] }
    const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
    function rank(tr, use) {                                      // how differently does each sensor read for failures (t test, training units only)?
      const n1 = tr.filter(i => y[i]).length, n0 = tr.length - n1
      return use.map(j => { let a = 0, b = 0, aa = 0, bb = 0; for (const i of tr) { const v = X[i * S + j]; if (y[i]) { a += v; aa += v * v } else { b += v; bb += v * v } } a /= n1; b /= n0; const va = aa / n1 - a * a, vb = bb / n0 - b * b; return [j, (a - b) ** 2 / (va / n1 + vb / n0 + 1e-6)] }).sort((p, q) => q[1] - p[1])
    }
    function fit(tr, te, cfg, out, onEpoch) {
      const use = cfg.sensors ? cfg.sensors : rank(tr, Array.from({ length: S }, (_, j) => j)).slice(0, cfg.k).map(p => p[0]), K = use.length, n = tr.length, mu = new Float64Array(K), sd = new Float64Array(K)
      for (const i of tr) for (let k = 0; k < K; k++) { const v = X[i * S + use[k]]; mu[k] += v; sd[k] += v * v }
      for (let k = 0; k < K; k++) { mu[k] /= n; sd[k] = Math.sqrt(sd[k] / n - mu[k] ** 2) || 1 }
      const Z = new Float32Array(n * K); tr.forEach((i, a) => { for (let k = 0; k < K; k++) Z[a * K + k] = (X[i * S + use[k]] - mu[k]) / sd[k] })
      const pos = tr.filter(i => y[i]).length, w1 = n / 2 / pos, w0 = n / 2 / (n - pos), w = new Float64Array(K), vel = new Float64Array(K), g = new Float64Array(K), l2 = 1 / cfg.c / n; let b = 0, vb = 0
      const lr = 1 / (.25 * (K > 60 ? 26 : 10) + l2), E = cfg.epochs                          // plain gradient descent with momentum
      for (let e = 0; e < E; e++) { g.fill(0); let gb = 0, loss = 0
        for (let a = 0; a < n; a++) { let s = b; const r = a * K; for (let k = 0; k < K; k++) s += w[k] * Z[r + k]; const t = y[tr[a]], p = 1 / (1 + Math.exp(-s)), d = (p - t) * (t ? w1 : w0); loss -= (t ? w1 : w0) * Math.log(Math.max(1e-9, t ? p : 1 - p)); gb += d; for (let k = 0; k < K; k++) g[k] += d * Z[r + k] }
        for (let k = 0; k < K; k++) { vel[k] = .9 * vel[k] - lr * .25 * (g[k] / n + l2 * w[k]); w[k] += vel[k] } vb = .9 * vb - lr * .25 * gb / n; b += vb; if (onEpoch && e % 6 === 0) onEpoch(e / E, loss / n) }
      for (const i of te) { let s = b; for (let k = 0; k < K; k++) s += w[k] * (X[i * S + use[k]] - mu[k]) / sd[k]; out[i] = s }
      return use.map((j, k) => [j, w[k]])
    }
    const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i)
    function trial(cfg, say) {
      const all = range(0, N), r = rng(cfg.seed), pos = all.filter(i => y[i]), neg = all.filter(i => !y[i]), mixUp = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }, fold = new Int8Array(N)
      mixUp(pos).forEach((i, k) => { fold[i] = k % 5 }); mixUp(neg).forEach((i, k) => { fold[i] = k % 5 })
      let sum = 0; const s = new Float64Array(N), parts = cfg.blocks.length + 5
      for (let f = 0; f < 5; f++) { const te = all.filter(i => fold[i] === f); fit(all.filter(i => fold[i] !== f), te, cfg, s); sum += auc(te, s)[0]; say && say({ step: (f + 1) / parts, usual: sum / (f + 1) }) }
      let t = 0, m = 0, last; const late = new Float64Array(N); let caught = 0, checked = 0
      cfg.blocks.forEach(([a, b], q) => { const te = range(a, b); last = fit(range(0, a), te, cfg, late); const [u, h] = auc(te, late); t += u * h; m += h; const n = Math.round((b - a) * .2); te.slice().sort((p, v) => late[v] - late[p]).slice(0, n).forEach(i => { caught += y[i] }); checked += n; say && say({ step: (6 + q) / parts, usual: sum / 5, later: m ? t / m : null }) })
      return { usual: sum / 5, later: t / m, caught, checked, top: last.sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 8) }
    }
    onmessage = ({ data: d }) => {
      if (d.init) { X = d.X; y = d.y; N = y.length; S = X.length / N; for (let j = 0; j < S; j++) { const c = []; for (let i = 0; i < N; i++) if (X[i * S + j]) c.push(X[i * S + j]); c.sort((a, b) => a - b); const med = c[c.length >> 1]; for (let i = 0; i < N; i++) if (!X[i * S + j]) X[i * S + j] = med } postMessage({ ready: 1, strength: rank(range(0, N), range(0, S)) }); return }
      postMessage({ id: d.cfg.id, done: 1, ...trial(d.cfg, d.quiet ? null : p => postMessage({ id: d.cfg.id, ...p })) })
    }
  }

  const D = window.FP, R = window.FPR, $ = i => document.getElementById(i), pc = v => Math.round(v * 100) + '%', still = matchMedia('(prefers-reduced-motion:reduce)').matches
  const raw = atob(R.bytes), X = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) X[i] = raw.charCodeAt(i)
  const S = R.sensors.length, y = Uint8Array.from(D.failed, Number), blocks = D.blocks.filter(b => b[0] >= 1000)
  const pool = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Worker(URL.createObjectURL(new Blob(['(' + worker + ')()'], { type: 'text/javascript' }))))
  let ready = 0, strength = [], tries = [], own = new Set(), busy = false, id = 0; const wait = {}
  pool.forEach(w => { w.postMessage({ init: 1, X, y }); w.onmessage = ({ data: m }) => { if (m.ready) { if (!ready++) { strength = m.strength; grid() } if (ready === 1) { $('go').disabled = $('many').disabled = false } return } wait[m.id]?.(m) } })
  const train = (cfg, w, on) => new Promise(ok => { cfg.id = ++id; wait[cfg.id] = m => { if (m.done) { delete wait[cfg.id]; ok(m) } else on?.(m) }; w.postMessage({ cfg, quiet: !on }) })
  const ks = [3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 300, S], cs = [.003, .01, .03, .05, .1, .3, 1]
  const config = () => ({ k: ks[$('k').value], c: cs[$('c').value], sensors: own.size ? [...own] : null, seed: 1 + Math.floor(Math.random() * 1e9), epochs: 160, blocks })
  const knobs = () => { $('kOut').textContent = own.size ? `${own.size} you picked` : ks[$('k').value]; $('k').disabled = own.size > 0; $('cOut').textContent = ['Very strict', 'Strict', 'Fairly strict', 'Balanced', 'Fairly loose', 'Loose', 'Very loose'][$('c').value]; for (const i of ['k', 'c']) $(i).style.setProperty('--p', ($(i).value - $(i).min) / ($(i).max - $(i).min) * 100 + '%') }
  $('k').oninput = $('c').oninput = knobs; knobs()

  // The chart: usual test across, later units up. A test you can trust would put every dot on the diagonal
  const cv = $('plane'), LO = .35, HI = .85; let live = null, t0 = 0, raf = 0
  function draw(t) {
    const w = cv.clientWidth, h = cv.clientHeight, q = Math.min(3, devicePixelRatio || 1); if (cv.width !== Math.round(w * q)) cv.width = Math.round(w * q); if (cv.height !== Math.round(h * q)) cv.height = Math.round(h * q)
    const g = cv.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h); const L = 48, B = 46, T = 14, Rr = 14, x = v => L + (v - LO) / (HI - LO) * (w - L - Rr), Y = v => h - B - (v - LO) / (HI - LO) * (h - B - T), font = (s, b) => { g.font = `${b ? 650 : 400} ${s}px Instrument,Arial,sans-serif` }
    g.fillStyle = 'rgba(255,79,58,.07)'; g.fillRect(x(LO), Y(.5), x(HI) - x(LO), Y(LO) - Y(.5)); g.strokeStyle = '#2a261b'; g.lineWidth = 1; font(14)
    for (let v = .4; v < HI; v += .1) { g.beginPath(); g.moveTo(x(v), T); g.lineTo(x(v), h - B); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); g.fillStyle = '#aba38d'; g.textAlign = 'center'; g.fillText(pc(v), x(v), h - B + 20); g.textAlign = 'right'; g.fillText(pc(v), L - 8, Y(v) + 5) }
    g.strokeStyle = '#8f866a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x(LO), Y(LO)); g.lineTo(x(HI), Y(HI)); g.stroke(); g.save(); g.translate(x(.44), Y(.44) + 20); g.rotate(-Math.atan2(Y(LO) - Y(HI), x(HI) - x(LO))); g.fillStyle = '#d9d2bf'; g.textAlign = 'center'; g.fillText('The two tests agree', 0, 0); g.restore()
    g.textAlign = 'left'; g.fillStyle = '#ff8672'; g.fillText('No better than a coin flip', L + 10, Y(.5) + 20); g.fillStyle = '#f8f4e8'; font(15, 1); g.textAlign = 'right'; g.fillText('Score in the usual test', w - Rr, h - 6); g.textAlign = 'left'; g.fillText('Score on later units', L + 10, T + 14)
    for (const m of D.models) { g.beginPath(); g.arc(x(m.shuffled_auc), Y(m.later_auc), 6, 0, 7); g.strokeStyle = m.chosen ? '#fff' : '#8d979e'; g.lineWidth = 2.2; g.stroke(); if (m.chosen) { font(14); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('My model', x(m.shuffled_auc), Y(m.later_auc) + 23) } }
    const best = tries.reduce((a, b) => !a || b.later > a.later ? b : a, null); let moving = false
    for (const r of tries) { const a = still ? 1 : Math.min(1, (t - r.at) / 500), e = 1 - (1 - a) ** 3; if (a < 1) moving = true; g.globalAlpha = r.auto ? .75 : 1; g.beginPath(); g.arc(x(r.usual), Y(.5 + (r.later - .5) * e), (r.auto ? 4.5 : 8) * (2 - e), 0, 7); g.fillStyle = r === best && tries.length > 9 ? '#fff' : '#ffd21f'; g.fill() } g.globalAlpha = 1
    if (best && tries.length > 9) { g.beginPath(); g.arc(x(best.usual), Y(best.later), 13, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); font(14, 1); g.fillStyle = '#fff'; const right = x(best.usual) < w - 150; g.textAlign = right ? 'left' : 'right'; g.fillText(`Luckiest of ${tries.length}`, x(best.usual) + (right ? 19 : -19), Y(best.later) + 5) }
    if (live) { moving = true; const p = 1 + .25 * Math.sin(t * .012), lx = x(live.usual ?? .5), ly = Y(live.later ?? .5); if (live.later == null) { g.strokeStyle = '#ffd21f'; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, T); g.lineTo(lx, h - B); g.stroke() } else { g.beginPath(); g.arc(lx, ly, 9 * p, 0, 7); g.fillStyle = '#ffd21f'; g.fill(); g.globalAlpha = .3; g.beginPath(); g.arc(lx, ly, 20 * p, 0, 7); g.fill(); g.globalAlpha = 1 } }
    raf = moving ? requestAnimationFrame(draw) : 0
  }
  const paint = () => { if (!raf) raf = requestAnimationFrame(draw) }
  const tell = r => {
    $('s1').textContent = pc(r.usual); $('s2').textContent = pc(r.later); $('bar').style.width = '0'
    $('luck').textContent = `Checking its riskiest 20% catches ${r.caught} of 28 failures. Picking at random catches 5 or 6.`
    $('said').textContent = r.later >= .6 && r.usual - r.later < .05 ? 'That one held up. Was it skill or luck?' : r.later < .55 ? 'It fell to a coin flip' : r.usual - r.later > .04 ? 'It lost ground on later units' : 'Not strong either way'
    $('uses').innerHTML = 'It leaned most on ' + r.top.slice(0, 5).map(p => `sensor ${R.sensors[p[0]]}`).join(', ') + '.'
  }
  const sum = () => { const n = tries.length, below = tries.filter(r => r.later < r.usual).length, best = Math.max(...tries.map(r => r.later)); $('count').innerHTML = n < 2 ? 'Each dot you add is one alarm. Try a few.' : `You have trained <b>${n}</b> alarms. <b>${below}</b> scored lower on later units than in the usual test. ${n > 9 ? `The typical one gets ${pc(tries.map(r => r.later).sort((a, b) => a - b)[n >> 1])} on later units: a hint of a signal, not an alarm. The best got ${pc(best)}, but try enough and one will look good by luck. That is why I had to pick mine before seeing the answers.` : ''}` }
  async function go() {
    if (busy) return; busy = true; $('go').disabled = $('many').disabled = true; $('go').textContent = 'Training…'; live = {}; $('s1').textContent = $('s2').textContent = '…'; $('said').textContent = 'Shuffling old and new units together'; paint()
    const r = await train(config(), pool[0], m => { live = { usual: m.usual, later: m.later }; $('bar').style.width = m.step * 100 + '%'; $('s1').textContent = pc(m.usual); if (m.later != null) { $('s2').textContent = pc(m.later); $('said').textContent = 'Now units it has never seen' } })
    live = null; tries.push({ ...r, at: performance.now() }); tell(r); sum(); busy = false; $('go').disabled = $('many').disabled = false; $('go').textContent = 'Train another'; paint()
  }
  async function many() {
    if (busy) return; busy = true; $('go').disabled = $('many').disabled = true; let left = 40; const total = left; $('said').textContent = 'Training 40 random alarms'
    await Promise.all(pool.map(async w => { while (left > 0) { left--; const k = ks[Math.floor(Math.random() * 9)], few = Math.random() < .5; const r = await train({ k, c: cs[Math.floor(Math.random() * 7)], sensors: few ? Array.from(new Set(Array.from({ length: k }, () => Math.floor(Math.random() * S)))) : null, seed: Math.floor(Math.random() * 1e9), epochs: 90, blocks }, w); tries.push({ ...r, auto: 1, at: performance.now() }); $('bar').style.width = (tries.filter(t => t.auto).length % total || total) / total * 100 + '%'; sum(); paint() } }))
    const best = tries.reduce((a, b) => b.later > a.later ? b : a); tell(best); $('said').textContent = 'The luckiest one is circled'; busy = false; $('go').disabled = $('many').disabled = false; paint()
  }
  $('go').onclick = go; $('many').onclick = many

  // Pick your own sensors: every square is a sensor, brighter when failures read differently on it
  function grid() {
    const top = strength[0][1], by = Object.fromEntries(strength); $('grid').innerHTML = R.sensors.map((s, j) => `<button type="button" data-j="${j}" aria-pressed="false" aria-label="Sensor ${s}" style="--a:${(.1 + .9 * Math.sqrt(by[j] / top)).toFixed(2)}"></button>`).join('')
    $('grid').onclick = e => { const j = e.target.dataset.j; if (j == null) return; own.has(+j) ? own.delete(+j) : own.add(+j); e.target.setAttribute('aria-pressed', own.has(+j)); $('clear').hidden = !own.size; knobs() }
    $('grid').onpointermove = e => { const j = e.target.dataset?.j, tip = $('tip'); tip.hidden = j == null; if (j != null) { tip.textContent = `Sensor ${R.sensors[j]}\nNumber ${strength.findIndex(p => p[0] === +j) + 1} of ${S} for telling failures apart`; tip.style.left = Math.min(innerWidth - 250, e.clientX + 14) + 'px'; tip.style.top = e.clientY - 66 + 'px' } }; $('grid').onpointerleave = () => { $('tip').hidden = true }
  }
  $('clear').onclick = () => { own.clear(); $('grid').querySelectorAll('[aria-pressed=true]').forEach(b => b.setAttribute('aria-pressed', false)); $('clear').hidden = true; knobs() }
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = 0; paint() }).observe(cv); document.fonts?.ready.then(paint)
  window.__lab = { train: c => train({ ...config(), ...c }, pool[0]), tries }
})()
