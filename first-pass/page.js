// The charts below the 3D story. Every number comes from data.js and sensors.js.
(() => {
  const D = window.FP, S = window.FPS, $ = id => document.getElementById(id), pct = v => Math.round(v * 100) + '%'
  const day = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const phone = () => innerWidth < 640

  // How good is each alarm?
  const model = D.models.find(m => m.chosen), at = v => (v - .5) * 200
  $('auc').innerHTML = [['The model, in the usual test', D.why.shuffled_auc, 'var(--mark)'], ['The date alone, in the usual test', D.why.clock_only_auc, '#c3cdea'], ['The model, on later units', model.later_auc, 'var(--pink)', model.later_low, model.later_high]]
    .map(([n, v, c, lo, hi]) => `<div class="row"><span>${n}</span><b>${pct(v)}</b><div class="bar" style="--w:${at(v)}%;--c:${c}">${lo ? `<s style="left:0;width:${at(hi)}%"></s>` : ''}<i></i><u></u></div></div>`).join('') + '<div class="ends"><span>50%, a coin flip</span><span>100%, always right</span></div>'
  new IntersectionObserver((e, o) => e.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); o.disconnect() } }), { threshold: .4 }).observe($('auc'))

  // Is checking worth it?
  const s = D.summary, plans = [['Check nothing', 0, 0], ['Check the 20% the model picks', s.model_checked / s.test_units, s.model_caught / s.test_units], ['Check everything', 1, s.test_fail_rate]]
  const range = $('ratio'), pay = $('payChart'), LO = -100, HI = 100, X = v => (v - LO) / (HI - LO) * 100
  pay.innerHTML = plans.map(p => `<div class="pay"><span>${p[0]}</span><div style="--z:${X(0)}%"><i></i><b></b></div></div>`).join('')
  const update = () => {
    const r = +range.value, worth = plans.map(p => 100 * (p[2] * r - p[1])), even = 1 / s.test_fail_rate
    range.style.setProperty('--p', (r - 2) / 38 * 100 + '%'); $('ratioOut').innerHTML = `<b>${r}</b> checks`
    $('verdict').textContent = Math.abs(r - even) < 1.5 ? 'Too close to call' : r < even ? 'Check nothing' : 'Check everything'
    const caught = (s.test_fail_rate * 100).toFixed(1), value = Math.round(s.test_fail_rate * 100 * r)
    $('because').textContent = `Checking 100 units finds about ${caught} failures. Catching them is worth ${value} checks, and it takes 100.` + (r > s.breakeven_model && r < 21.6 ? ' The model’s picks edge ahead here, but only by one or two failures, which luck explains.' : '')
    pay.querySelectorAll('.pay div').forEach((d, i) => { const v = worth[i], [a, b] = d.children, x = Math.min(X(v), X(0)), w = Math.abs(X(v) - X(0)); a.style.cssText = `left:${x}%;width:${w}%;background:${v < 0 ? 'var(--pink)' : 'var(--mark)'}`; b.textContent = Math.round(v) === 0 ? '0' : (v > 0 ? '+' : '−') + Math.abs(Math.round(v)); b.style.left = `calc(${v < 0 ? X(0) : x + w}% + 10px)` })
  }
  range.addEventListener('input', update); update()

  // Tooltips
  const tip = $('tip'), show = (e, t) => { tip.textContent = t; tip.hidden = false; const b = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - b.width - 8, Math.max(8, e.clientX + 16)) + 'px'; tip.style.top = Math.max(8, e.clientY - b.height - 14) + 'px' }
  const hover = (svg, f) => { svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), t = f(e.clientX - r.left, e.clientY - r.top); t ? show(e, t) : tip.hidden = true }); svg.addEventListener('pointerleave', () => { tip.hidden = true }) }

  // The nine sensors that moved
  const moved = Object.entries(S.sensors).filter(([, v]) => v.moved != null).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.moved - b.moved || a.id - b.id)
  function drawMoves() {
    const el = $('moves'), W = el.clientWidth, sm = phone(), L = sm ? 0 : 130, R = sm ? 8 : 150, h = sm ? 78 : 62, T = 44, H = T + moved.length * h + 34, n = 62, x = i => L + 14 + i / (n - 1) * (W - L - R - 28)
    let o = `<svg width="${W}" height="${H}" role="img" aria-label="Nine sensor charts. The first to move was sensor ${moved[0].id} on ${day(moved[0].on)}."><defs><linearGradient id="fade" x1="0" x2="1"><stop stop-color="#3a72f2" stop-opacity=".16"/><stop offset="1" stop-color="#3a72f2" stop-opacity=".05"/></linearGradient></defs><rect x="${L}" y="${T - 14}" width="${x(15.5) - L}" height="${H - T - 6}" fill="url(#fade)" rx="8"/><text x="${L + 12}" y="${T - 22}">${sm ? 'Sets normal' : 'First 400 units set what is normal'}</text>`
    moved.forEach((m, k) => {
      const mid = T + k * h + h / 2 + (sm ? 10 : 0), a = (sm ? 26 : h / 2 - 6), top = 30, y = z => mid - Math.sign(z) * Math.min(1, Math.sqrt(Math.abs(z) / top)) * a, p = m.z.map((z, i) => z == null ? null : [x(i), y(z), z])
      o += `<line x1="${L}" x2="${W - R}" y1="${T + (k + 1) * h}" y2="${T + (k + 1) * h}" stroke="#141d3f"/>`
      const seg = p.reduce((q, c, i) => c ? q + (q && p[i - 1] ? 'L' : 'M') + c[0].toFixed(1) + ' ' + c[1].toFixed(1) : q, '')
      o += `<path d="${seg}" fill="none" stroke="#5f8bee" stroke-width="1.6" stroke-linejoin="round" opacity=".85"/>`
      p.forEach((c, i) => { if (c && i > 15 && Math.abs(c[2]) > m.lim) o += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="4.5" fill="#ff9ad4" stroke="#05070f" stroke-width="1.5"/>` })
      o += sm ? `<text class="hi" x="2" y="${T + k * h + 16}">Sensor ${m.id}</text><text x="${W - 4}" y="${T + k * h + 16}" text-anchor="end">${day(m.on)}, ${m.dir}</text>` : `<text class="hi" x="0" y="${mid + 5}">Sensor ${m.id}</text><text x="${W - R + 16}" y="${mid + 5}">${day(m.on)}, ${m.dir}</text>`
    })
    for (let i = 0; i < n; i += sm ? 20 : 10) o += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i ? 'middle' : 'start'}">${day(D.points.date[i])}</text>`
    el.innerHTML = o + '</svg>'
    hover(el.firstChild, (mx, my) => { const k = Math.floor((my - T) / h), i = Math.round((mx - x(0)) / (x(1) - x(0))), m = moved[k]; if (!m || i < 0 || i > 61 || m.z[i] == null) return; return `Sensor ${m.id}, ${day(D.points.date[i])}\n${Math.abs(m.z[i])} standard deviations ${m.z[i] < 0 ? 'below' : 'above'} normal\nLimit: ${m.lim.toFixed(1)}` })
  }

  // Weekly failures with control limits
  function drawP() {
    const el = $('pchart'), W = el.clientWidth, H = Math.min(430, Math.max(300, W * .62)), L = 44, B = 34, T = 14, w = D.weeks, x = i => L + (i + .5) / w.length * (W - L - 6), max = .48, y = v => H - B - v / max * (H - B - T), bw = (W - L - 6) / w.length
    let o = `<svg width="${W}" height="${H}" role="img" aria-label="Weekly failure rate. The week of September 29 reached 8.9%, inside its limit of 9.5%.">`
    for (const g of [0, .1, .2, .3, .4]) o += `<line x1="${L}" x2="${W}" y1="${y(g)}" y2="${y(g)}" stroke="#18224a"/><text x="${L - 10}" y="${y(g) + 5}" text-anchor="end">${g * 100}%</text>`
    w.forEach((d, i) => { o += `<rect x="${x(i) - bw / 2}" width="${bw + .5}" y="${y(d.staged_high)}" height="${y(d.staged_low) - y(d.staged_high)}" fill="#3a72f2" opacity=".2"/><line x1="${x(i) - bw / 2}" x2="${x(i) + bw / 2}" y1="${y(d.staged_centre)}" y2="${y(d.staged_centre)}" stroke="#7fa0f0" stroke-width="1.5"/>` })
    o += `<path d="${w.map((d, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(d.fail_rate)).join('')}" fill="none" stroke="#edf2ff" stroke-width="2" stroke-linejoin="round"/>`
    w.forEach((d, i) => { const hot = d.week_start === '2008-09-29'; o += `<circle cx="${x(i)}" cy="${y(d.fail_rate)}" r="${hot ? 7 : 4.5}" fill="${hot ? '#ff9ad4' : '#edf2ff'}" stroke="#05070f" stroke-width="2"/>`; if (hot) o += `<text class="hi" x="${x(i)}" y="${y(d.fail_rate) - 40}" text-anchor="middle">8.9%</text><line x1="${x(i)}" x2="${x(i)}" y1="${y(d.fail_rate) - 32}" y2="${y(d.fail_rate) - 10}" stroke="#ff9ad4"/>`; if (i % (W < 520 ? 4 : 3) === 0) o += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${day(d.week_start)}</text>` })
    el.innerHTML = o + '</svg>'
    hover(el.firstChild, mx => { const d = w[Math.floor((mx - L) / bw)]; return d && `Week of ${day(d.week_start)}\n${d.failures} of ${d.units} units failed (${(d.fail_rate * 100).toFixed(1)}%)\nChance alone allows ${(d.staged_low * 100).toFixed(1)}% to ${(d.staged_high * 100).toFixed(1)}%` })
  }
  let last = 0; const all = () => { if (innerWidth !== last) { last = innerWidth; drawMoves(); drawP() } }
  all(); addEventListener('resize', all); document.fonts?.ready.then(() => { last = 0; all() })
})()
