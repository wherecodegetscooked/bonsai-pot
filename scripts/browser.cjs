// Optional smoke test. Provide Playwright and serve public/ on a local HTTP port.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const base = process.argv[2] || 'http://127.0.0.1:8000/';
    await page.goto(base + '#air-pruning');
    assert.equal(await page.isVisible('#air-stl'), false);
    assert.equal(await page.textContent('#format'), '3MF');
    await page.click('label:has([value=rectangle])');
    await page.click('label:has([value=coarse])');
    await page.fill('#width', '230');
    await page.fill('#length', '180');
    await page.fill('#height', '95');
    await page.waitForFunction(() => document.querySelector('#air-summary').textContent.includes('4 plates'));
    await page.click('#laid-out');
    await page.selectOption('#plate-view', '0');
    // The plate selector must tolerate a temporarily missing plan.
    await page.fill('#width', '');
    await page.waitForSelector('#validation:visible');
    assert.equal(await page.isDisabled('#download'), true);
    await page.fill('#width', '230');
    await page.waitForSelector('#validation', { state: 'hidden' });
    await page.click('#projects');
    await page.fill('#project-name', 'Test');
    await page.click('#save-project');
    await page.waitForSelector('#project-list strong');
    await page.reload();
    await page.click('#projects');
    await page.click('#project-list strong');
    assert.equal(await page.inputValue('#width'), '230');
    assert.equal(await page.isChecked('[name=grade][value=coarse]'), true);
    await page.click('#expert summary');
    await page.selectOption('#machine', 'A1M');
    assert.equal(await page.isDisabled('#download'), true);
    assert.equal(await page.isEnabled('#air-stl'), true);
    await page.selectOption('#machine', 'A1');
    await page.selectOption('#material', 'esun');
    await page.click('#expert summary');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
    assert.match(file.suggestedFilename(), /230x180x95mm-coarse-A1-esun\.3mf$/);
    assert.equal(await file.failure(), null);
    await page.click('#reset');
    await page.click('#expert summary');
    await page.selectOption('#preset', 'style:Flush rim');
    await page.waitForSelector('#legacy-note:visible');
    await page.click('#convert');
    await page.waitForSelector('#air-summary:visible');
    for (const type of ['ceramic', 'tray', 'drainage']) {
      await page.goto(base + '#' + type);
      await page.waitForFunction(() => document.querySelector('#format').textContent === 'STL');
      assert.equal(await page.isVisible('#expert'), false);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
