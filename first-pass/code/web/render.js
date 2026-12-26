// Makes the PDFs, still pictures and film frames. Serve the site root on port 8765 first.
//   node render.js pdf | stills | film <part> <parts> <folder>
const { chromium } = require('playwright'), path = require('path'), root = path.join(__dirname, '../../'), url = 'http://localhost:8765/first-pass/', [, , what, part, parts, dir] = process.argv
const FPS = 30, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * t * (t * (6 * t - 15) + 10)
const STOPS = [[0, 8.2], [1, 13], [2, 18.2], [3, 24], [4, 29.6], [5, 35.4], [6, 41.4]], END = 47            // scene, and when it starts to leave
const stateAt = s => { for (let i = 0; i < STOPS.length - 1; i++) { if (s < STOPS[i][1]) return i; if (s < STOPS[i][1] + 1.9) return i + ease((s - STOPS[i][1]) / 1.9) } return 6 }
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const open = async (w, h, css = '') => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(url + 'index.html'); await p.waitForFunction('window.__story', null, { timeout: 60000 }); await p.addStyleTag({ content: '.top,#dots,.cue,.btns{display:none!important}' + css }); return p }
  const at = (p, s, i, ms) => p.evaluate(([s, i, ms]) => __story.frame(s, i, ms), [s, i, ms])
  if (what === 'pdf') for (const [html, pdf] of [['case-study', 'case-study'], ['report', 'engineering-report']]) { const p = await b.newPage(); await p.goto(url + `code/web/${html}.html`); await p.waitForTimeout(900); await p.pdf({ path: root + pdf + '.pdf', preferCSSPageSize: true, printBackground: true, tagged: true }); await p.close() }
  if (what === 'stills') {
    let p = await open(1440, 810, '.step{display:none!important}'); const wide = await p.evaluate(() => __story.poses[0].r.slice())
    await p.evaluate(() => { __story.poses[0].r = [.2, .58, .8, .84] }); await at(p, 0, 1, 9000); await p.screenshot({ path: '/tmp/fp_cover.png' })
    await p.evaluate(() => { __story.poses[0].r = [.3, .58, .96, .84] }); await at(p, 0, 1, 9000); await p.screenshot({ path: '/tmp/fp_aisle.png' }); await p.close()
    p = await open(1200, 630, '.hero .lead{font-size:24px!important}'); await at(p, 0, 1, 9000); await p.screenshot({ path: '/tmp/fp_preview.png' }); await p.close()
    p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.goto(url + 'run.html'); await p.waitForFunction('window.__run.draw', null, { timeout: 60000 }); await p.addStyleTag({ content: '.top,#panel,.hud,main:after,.tag{display:none!important}' }); await p.click('[data-p="2"]', { force: true }).catch(() => p.evaluate(() => document.querySelector('[data-p="2"]').click()))
    await p.evaluate(() => { __run.film = 1; for (let i = 0; i < 95; i++) __run.draw(.1, i === 94) }); await p.screenshot({ path: '/tmp/fp_run.png' }); await p.close()
    p = await b.newPage({ viewport: { width: 1280, height: 1500 } }); await p.goto(url + 'lab.html'); await p.waitForFunction("!document.getElementById('many').disabled"); await p.click('#many'); await p.waitForFunction('__lab.tries.length>39', null, { timeout: 60000 }); await p.waitForTimeout(800); await (await p.$('#plane')).screenshot({ path: '/tmp/fp_lab.png' }); await p.close()
    p = await b.newPage({ viewport: { width: 1280, height: 900 } }); await p.goto(url + 'dashboard.html'); await p.waitForTimeout(2500); await p.evaluate(() => { const t = document.getElementById('time'); t.value = 1567; t.dispatchEvent(new Event('input')) }); await p.waitForTimeout(700); await (await p.$('#heat')).screenshot({ path: '/tmp/fp_heat.png' })
  }
  if (what === 'film') {
    const p = await open(1920, 1080, ':root{--pad:84px!important}.story .lead{font-size:29px!important;line-height:1.42!important}.js:not(.flat) .story .step:not(.wide):not(.hero){width:590px!important}.js:not(.flat) .story .hero{width:760px!important}#marks .cap i,#marks .wk i{font-size:20px!important}#end{position:fixed;inset:0;z-index:50;background:#ffd21f;color:#14110a;display:grid;align-content:center;padding:0 7vw;clip-path:inset(0 100% 0 0)}#end h1{font-size:300px}#end p{font:600 44px/1.3 var(--body);margin-top:44px;max-width:22em}#end small{font:500 26px var(--body);margin-top:60px}')
    await p.evaluate(() => { const e = document.createElement('div'); e.id = 'end'; e.innerHTML = '<h1>First Pass</h1><p>Don’t trust the alarm until it works on tomorrow’s units.</p><p>malekjeneidi.github.io</p><small>Real data: McCann and Johnston (2008), SECOM, CC BY 4.0. The factory is an illustration. Built with AI assistance.</small>'; document.body.append(e) })
    for (let f = +part; f < (process.argv[6] || END) * FPS; f += +parts) { const s = f / FPS; await at(p, stateAt(s), clamp(s / 5.2), 4000 + s * 1000); await p.evaluate(q => { document.getElementById('end').style.clipPath = `inset(0 ${(100 - q * 100).toFixed(2)}% 0 0)` }, ease(clamp((s - 41.6) / .9))); await p.screenshot({ path: `${dir}/${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 }) }
  }
  await b.close()
})()
