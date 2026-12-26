// The charts below the 3D story. Every number comes from data.js and sensors.js.
(() => {
  const D = window.FP, S = window.FPS, $ = id => document.getElementById(id), pct = v => Math.round(v * 100) + '%'
  const day = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const phone = () => innerWidth < 640

  // How good is each alarm?
  const model = D.models.find(m => m.chosen), at = v => (v - .5) * 200
  $('auc').innerHTML = [['The model, in the usual test', D.why.shuffled_auc, '#14110a'], ['The date alone, in the usual test', D.why.clock_only_auc, '#14110a'], ['The model, on later units', model.later_auc, '#c3200f', model.later_low, model.later_high]]
    .map(([n, v, c, lo, hi]) => `<div class="row"><span>${n}</span><b>${pct(v)}</b><div class="bar" style="--w:${at(v)}%;--c:${c}"><i></i>${lo ? `<s style="left:0;width:${at(hi)}%"></s>` : ''}</div></div>`).join('') + '<div class="ends"><span>50%, a coin flip</span><span>100%, always right</span></div>'
  new IntersectionObserver((e, o) => e.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); o.disconnect() } }), { threshold: .4 }).observe($('auc'))

  // Everyday products, same rule
  const rate = D.summary.test_fail_rate, usd = v => '$' + Math.round(v).toLocaleString('en-US')
  const art = { bulb: '<path d="M24 46c-8-6-12-12-12-20a20 20 0 0 1 40 0c0 8-4 14-12 20zM25 52h14M27 58h10M27 46l-3-16 8 5 8-5-3 16"/>', fan: '<rect x="8" y="8" width="48" height="48" rx="5"/><circle cx="32" cy="32" r="5"/><path d="M32 27c-6-12 8-14 8-7 0 4-4 6-8 7zM37 32c12-6 14 8 7 8-4 0-6-4-7-8zM32 37c6 12-8 14-8 7 0-4 4-6 8-7zM27 32c-12 6-14-8-7-8 4 0 6 4 7 8z"/>', phone: '<rect x="17" y="5" width="30" height="54" rx="5"/><path d="M28 11h8"/><rect x="25" y="25" width="14" height="14"/><path d="M29 21v4M35 21v4M29 39v4M35 39v4M21 29h4M21 35h4M39 29h4M39 35h4"/>', car: '<path d="M6 42v-9l8-3 7-11h20l9 11 8 3v9h-6M20 42h24M6 42h4"/><circle cx="15" cy="43" r="5"/><circle cx="49" cy="43" r="5"/><circle cx="33" cy="29" r="3"/><path d="M27 23a9 9 0 0 1 12 0"/>' }
  $('goods').innerHTML = [['bulb', 'LED bulb', .5, 4, 'send a new one'], ['fan', 'Laptop fan', 1, 20, 'swap it'], ['phone', 'Phone chip', 2, 300, 'repair the phone'], ['car', 'Airbag sensor', 5, 1000, 'recall the car']].map(([k, n, c, m, why]) => {
    const r = m / c, win = 1000 * (rate * m - c), mid = Math.abs(rate * r - 1) < .15
    return `<div style="--c:${mid ? 'var(--ink)' : win > 0 ? 'var(--y)' : 'var(--steel)'}"><svg viewBox="0 0 64 64" aria-hidden="true">${art[k]}</svg><h3>${n}</h3><p>$${c < 1 ? c.toFixed(2) : c} to check, ${usd(m)} to ${why}</p><b>${mid ? 'Too close to call' : win > 0 ? 'Check them all' : 'Just ship'}</b><p>${mid ? 'Either choice costs about the same.' : `Saves ${usd(Math.abs(win))} per 1,000.`}</p></div>` }).join('')

  // Is checking worth it? The chance that it pays, from the failure rate's probability curve
  const range = $('ratio'), pays = D.prob.pays, even = 1 / rate
  function drawPay() {
    const el = $('payChart'), W = el.clientWidth, H = Math.max(250, Math.min(340, W * .5)), L = 46, B = 34, T = 24, x = v => L + (v - 2) / 38 * (W - L - 10), y = v => H - B - v * (H - B - T), r = +range.value, now = pays[r - 1], c = now > .95 ? '#ffd21f' : now < .05 ? '#8d979e' : '#f8f4e8'
    let o = `<svg width="${W}" height="${H}" role="img" aria-label="At ${r} checks per miss, the chance that checking everything pays is ${Math.round(now * 100)}%">`
    o += `<rect x="${x(15)}" y="${T}" width="${x(28) - x(15)}" height="${H - B - T}" fill="#ffd21f" opacity=".09"/>`
    for (const g of [0, .5, 1]) o += `<line x1="${L}" x2="${W - 10}" y1="${y(g)}" y2="${y(g)}" stroke="#322d20"/><text x="${L - 9}" y="${y(g) + 5}" text-anchor="end">${g * 100}%</text>`
    o += `<path d="${pays.slice(1, 40).map((v, i) => (i ? 'L' : 'M') + x(i + 2).toFixed(1) + ' ' + y(v).toFixed(1)).join('')}" fill="none" stroke="#ffd21f" stroke-width="3" stroke-linejoin="round"/>`
    for (const g of [2, 10, 20, 30, 40]) o += `<text x="${x(g)}" y="${H - 9}" text-anchor="${g === 2 ? 'start' : g === 40 ? 'end' : 'middle'}">${g}${g === 40 && W > 420 ? ' checks' : ''}</text>`
    const px = x(r), right = now > .5 && px < W - 130
    o += `<line x1="${px}" x2="${px}" y1="${T}" y2="${H - B}" stroke="${c}" stroke-width="1.5"/><circle cx="${px}" cy="${y(now)}" r="8" fill="${c}" stroke="#15130e" stroke-width="3"/><text class="big" x="${px + (right ? 14 : -14)}" y="${now > .5 ? Math.max(T + 34, y(now) + 34) : Math.min(H - B - 26, y(now) - 20)}" text-anchor="${right ? 'start' : 'end'}">${now > .99 ? 'over 99%' : now < .01 ? 'under 1%' : Math.round(now * 100) + '%'}</text>`
    el.innerHTML = o + '</svg>'
  }
  const update = () => {
    const r = +range.value, p = pays[r - 1]; range.style.setProperty('--p', (r - 2) / 38 * 100 + '%'); $('ratioOut').innerHTML = `<b>${r}</b> checks`
    $('verdict').textContent = p < .05 ? 'Ship without checking' : p > .95 ? 'Check everything' : p < .5 ? 'Probably ship' : 'Probably check everything'
    $('because').textContent = `Checking 100 units finds about ${(rate * 100).toFixed(1)} failures. Catching them is worth ${Math.round(rate * 100 * r)} checks, and it takes 100.` + (p >= .05 && p <= .95 ? ' It’s close enough that more data could change the answer.' : ''); drawPay()
  }
  range.addEventListener('input', update)

  // Tooltips
  const tip = $('tip'), show = (e, t) => { tip.textContent = t; tip.hidden = false; const b = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - b.width - 8, Math.max(8, e.clientX + 16)) + 'px'; tip.style.top = Math.max(8, e.clientY - b.height - 14) + 'px' }
  const hover = (svg, f) => { svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), t = f(e.clientX - r.left, e.clientY - r.top); t ? show(e, t) : tip.hidden = true }); svg.addEventListener('pointerleave', () => { tip.hidden = true }) }

  // The nine sensors that moved
  const moved = Object.entries(S.sensors).filter(([, v]) => v.moved != null).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.moved - b.moved || a.id - b.id)
  function drawMoves() {
    const el = $('moves'), W = el.clientWidth, sm = phone(), L = sm ? 0 : 130, R = sm ? 8 : 150, h = sm ? 78 : 62, T = 44, H = T + moved.length * h + 34, n = 62, x = i => L + 14 + i / (n - 1) * (W - L - R - 28)
    let o = `<svg width="${W}" height="${H}" role="img" aria-label="Nine sensor charts. The first to move was sensor ${moved[0].id} on ${day(moved[0].on)}."><defs><linearGradient id="fade" x1="0" x2="1"><stop stop-color="#ffd21f" stop-opacity=".12"/><stop offset="1" stop-color="#ffd21f" stop-opacity=".03"/></linearGradient></defs><rect x="${L}" y="${T - 14}" width="${x(15.5) - L}" height="${H - T - 6}" fill="url(#fade)" rx="8"/><text x="${L + 12}" y="${T - 22}">${sm ? 'Sets normal' : 'First 400 units set what is normal'}</text>`
    moved.forEach((m, k) => {
      const mid = T + k * h + h / 2 + (sm ? 10 : 0), a = (sm ? 26 : h / 2 - 6), top = 30, y = z => mid - Math.sign(z) * Math.min(1, Math.sqrt(Math.abs(z) / top)) * a, p = m.z.map((z, i) => z == null ? null : [x(i), y(z), z])
      o += `<line x1="${L}" x2="${W - R}" y1="${T + (k + 1) * h}" y2="${T + (k + 1) * h}" stroke="#262217"/>`
      const seg = p.reduce((q, c, i) => c ? q + (q && p[i - 1] ? 'L' : 'M') + c[0].toFixed(1) + ' ' + c[1].toFixed(1) : q, '')
      o += `<path d="${seg}" fill="none" stroke="#b9b29c" stroke-width="1.7" stroke-linejoin="round" opacity=".85"/>`
      p.forEach((c, i) => { if (c && i > 15 && Math.abs(c[2]) > m.lim) o += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="4.5" fill="#ff4f3a" stroke="#0c0b09" stroke-width="1.5"/>` })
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
    for (const g of [0, .1, .2, .3, .4]) o += `<line x1="${L}" x2="${W}" y1="${y(g)}" y2="${y(g)}" stroke="#322d20"/><text x="${L - 10}" y="${y(g) + 5}" text-anchor="end">${g * 100}%</text>`
    w.forEach((d, i) => { o += `<rect x="${x(i) - bw / 2}" width="${bw + .5}" y="${y(d.staged_high)}" height="${y(d.staged_low) - y(d.staged_high)}" fill="#ffd21f" opacity=".15"/><line x1="${x(i) - bw / 2}" x2="${x(i) + bw / 2}" y1="${y(d.staged_centre)}" y2="${y(d.staged_centre)}" stroke="#ffd21f" stroke-width="1.5"/>` })
    o += `<path d="${w.map((d, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(d.fail_rate)).join('')}" fill="none" stroke="#f8f4e8" stroke-width="2" stroke-linejoin="round"/>`
    w.forEach((d, i) => { const hot = d.week_start === '2008-09-29'; o += `<circle cx="${x(i)}" cy="${y(d.fail_rate)}" r="${hot ? 7 : 4.5}" fill="${hot ? '#ff4f3a' : '#f8f4e8'}" stroke="#0c0b09" stroke-width="2"/>`; if (hot) o += `<text class="hi" x="${x(i)}" y="${y(d.fail_rate) - 40}" text-anchor="middle">8.9%</text><line x1="${x(i)}" x2="${x(i)}" y1="${y(d.fail_rate) - 32}" y2="${y(d.fail_rate) - 10}" stroke="#ff4f3a"/>`; if (i % (W < 520 ? 4 : 3) === 0) o += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${day(d.week_start)}</text>` })
    el.innerHTML = o + '</svg>'
    hover(el.firstChild, mx => { const d = w[Math.floor((mx - L) / bw)]; return d && `Week of ${day(d.week_start)}\n${d.failures} of ${d.units} units failed (${(d.fail_rate * 100).toFixed(1)}%)\nChance alone allows ${(d.staged_low * 100).toFixed(1)}% to ${(d.staged_high * 100).toFixed(1)}%` })
  }
  // The faster chart: a CUSUM updated after every unit, drawn as a share of its alarm line
  function drawC() {
    const el = $('cusum'), W = el.clientWidth, H = 210, L = 50, B = 30, T = 26, P = D.live.path, x = u => L + u / 1567 * (W - L - 6), y = v => H - B - Math.min(v, 1.12) / 1.12 * (H - B - T), sig = D.live.signals
    let o = `<svg width="${W}" height="${H}" role="img" aria-label="${sig.map(s => `Rang on ${day(s.date.slice(0, 10))}: ${s.direction}`).join('. ')}">`, from = 1
    for (const s of sig) { o += `<rect x="${x(from)}" y="${T}" width="${x(Math.min(1567, from + 199)) - x(from)}" height="${H - B - T}" fill="#f8f4e8" opacity=".05"/>`; from = s.unit + 1 }
    o += `<line x1="${L}" x2="${W - 6}" y1="${y(0)}" y2="${y(0)}" stroke="#322d20"/><line x1="${L}" x2="${W - 6}" y1="${y(1)}" y2="${y(1)}" stroke="#f8f4e8" stroke-width="1.2"/><text x="${L - 8}" y="${y(1) + 5}" text-anchor="end">Rings</text>`
    for (const [k, c] of [[1, '#ffd21f'], [2, '#ff4f3a']]) o += `<path d="${P.map((p, i) => (i && p[0] === P[i - 1][0] + 1 ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[k]).toFixed(1)).join('')}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`
    sig.forEach((s, i) => { const c = s.direction === 'worse' ? '#ff4f3a' : '#ffd21f', end = i === sig.length - 1; o += `<circle cx="${x(s.unit)}" cy="${y(1)}" r="6" fill="${c}" stroke="#0c0b09" stroke-width="2"/><text class="hi" x="${x(s.unit) + (end ? 4 : 0)}" y="16" text-anchor="${end ? 'end' : 'middle'}">${end && W < 480 ? '' : day(s.date.slice(0, 10))}</text>` })
    ;[1, 500, 1000, 1500].forEach(u => { o += `<text x="${x(u)}" y="${H - 6}" text-anchor="${u === 1 ? 'start' : 'middle'}">${u === 1 ? 'Unit 1' : u.toLocaleString('en-US')}</text>` })
    el.innerHTML = o + '</svg><div class="key"><span><i style="background:#ff4f3a"></i>Getting worse</span><span><i style="background:#ffd21f"></i>Getting better</span><span><i style="background:#f8f4e8;opacity:.18"></i>Learning what is normal</span></div>'
  }
  let last = 0; const all = () => { if (innerWidth !== last) { last = innerWidth; drawMoves(); drawP(); drawC(); update() } }
  all(); addEventListener('resize', all); document.fonts?.ready.then(() => { last = 0; all() })
})()
