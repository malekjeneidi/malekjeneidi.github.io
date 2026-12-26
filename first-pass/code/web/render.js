// Makes the PDF and the still pictures. Serve the site root on port 8765 first.
const { chromium } = require('playwright'), root = __dirname + '/../../', url = 'http://localhost:8765/first-pass/'
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), what = process.argv[2]
  if (what === 'pdf') { const p = await b.newPage(); await p.goto(url + 'code/web/case-study.html'); await p.waitForTimeout(500); console.log('height', await p.evaluate(() => document.body.scrollHeight)); await p.pdf({ path: root + 'case-study.pdf', preferCSSPageSize: true, printBackground: true, tagged: true }) }
  else {
    const [w, h, r, css] = { cover: [1440, 810, [.04, .02, .96, .87], '.step,nav{display:none!important}'], preview: [1200, 630, [.38, .06, 1.04, .9], 'nav,.btns,.cue{display:none!important}.lead{font-size:23px!important}'], flat: [1400, 820, [.04, .02, .96, .87], '.step,nav{display:none!important}body,html,.pin{background:none!important}'] }[what]
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(url + 'index.html'); await p.addStyleTag({ content: css }); await p.evaluate(r => { __wafer.poses[0].r = r }, r); await p.waitForTimeout(9000)
    await p.screenshot({ path: process.argv[3], omitBackground: what === 'flat' })
  }
  await b.close()
})()
