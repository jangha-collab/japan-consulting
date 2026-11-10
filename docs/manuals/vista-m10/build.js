const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('console', m => console.log('console:', m.text()));
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/manual.html');
  await p.waitForFunction(() => window.__done, null, { timeout: 60000 });
  console.log('pages', await p.evaluate(() => window.__done));
  await p.pdf({ path: process.argv[2] || 'out.pdf', preferCSSPageSize: true, printBackground: true });
  await b.close();
})();
