// The yield calculator on the "how it's made" page
(() => {
  const $ = i => document.getElementById(i), Q = [.99, .995, .998, .9985, .999, .9995, .9998, .9999, .99999], order = Array.from({ length: 400 }, (_, i) => i).sort((a, b) => Math.sin(a * 91.7) * 1e4 % 1 - Math.sin(b * 91.7) * 1e4 % 1), rank = []; order.forEach((c, i) => { rank[c] = i })
  let shown = 0, goal = 0, raf = 0
  function draw() {
    shown += (goal - shown) * .16; if (Math.abs(goal - shown) < .1) shown = goal
    const c = $('dies'), w = c.clientWidth, r = Math.min(3, devicePixelRatio || 1), cols = w < 460 ? 25 : 40, s = w / cols, h = Math.ceil(400 / cols) * s; c.style.height = h + 'px'; c.width = w * r; c.height = h * r; const g = c.getContext('2d'); g.scale(r, r)
    for (let i = 0; i < 400; i++) { const ok = rank[i] < shown; g.fillStyle = ok ? '#14110a' : 'rgba(20,17,10,.13)'; g.fillRect(i % cols * s + 1, Math.floor(i / cols) * s + 1, s - 2, s - 2) } raf = shown === goal ? 0 : requestAnimationFrame(draw)
  }
  function update() {
    const n = +$('n').value, q = Q[$('q').value], y = q ** n; $('nOut').textContent = n.toLocaleString('en-US'); $('qOut').textContent = +(q * 100).toFixed(3) + '% of the time'; $('yOut').textContent = y < .001 ? 'Almost none' : y > .1 ? Math.round(y * 100) + '%' : (y * 100).toFixed(1) + '%'; goal = y * 400
    for (const i of ['n', 'q']) $(i).style.setProperty('--p', ($(i).value - $(i).min) / ($(i).max - $(i).min) * 100 + '%'); if (!raf) raf = requestAnimationFrame(draw)
  }
  $('n').oninput = $('q').oninput = update; update(); addEventListener('resize', () => { if (!raf) raf = requestAnimationFrame(draw) })
})()
