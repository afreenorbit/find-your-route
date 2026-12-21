// Drive the real Expo web upload through Chromium, with no extension or test adapter in the app.
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const [fixtures, resultFile, imageFile] = process.argv.slice(2);
const APP_URL = process.env.ROUTE_BENCH_WEB_URL || 'http://127.0.0.1:18761';
const LIMIT = 48 * 1024;
const cases = [
  ['clear', 'indiranagar', 'trinity'],
  ['small_print', 'hoodi', 'kundalahalli'],
  ['skewed', 'cubbon park', 'vidhana soudha'],
  ['blurred', 'kengeri', 'challaghatta'],
  ['compressed', 'trinity', 'indiranagar'],
  ['small_and_skewed', 'trinity', 'cubbon park'],
  ['photo_background', 'indiranagar', 'trinity'],
];

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  return (ordered[Math.floor((ordered.length - 1) / 2)] + ordered[Math.floor(ordered.length / 2)]) / 2;
}

async function main() {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_BINARY ? undefined : 'chrome',
    executablePath: process.env.BROWSER_BINARY,
    headless: true,
  });
  try {
    const page = await browser.newPage({viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2});
    await page.goto(APP_URL, {waitUntil: 'domcontentloaded', timeout: 120_000});
    const uploadHeading = page.getByText('Metro ticket upload', {exact: true});
    const launch = page.getByText('Launch application', {exact: true});
    for (let attempt = 0; attempt < 15 && !await uploadHeading.isVisible(); attempt++) {
      if (await launch.isVisible()) await launch.click();
      await uploadHeading.waitFor({timeout: 3_000}).catch(() => undefined);
    }
    await uploadHeading.waitFor();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: LIMIT,
    });
    const records = [];
    async function upload([name, source, destination], original) {
      const toggle = page.getByRole('switch', {name: 'Send original image'});
      if (await page.getByText('Original image on', {exact: true}).isVisible() !== original) await toggle.click();
      await page.getByText(original ? 'Original image on' : 'Send original image', {exact: true}).waitFor();
      const choose = page.getByText(/^(Select ticket image|Change ticket)$/);
      const responses = [];
      const track = (response) => {
        if (response.url().endsWith('/route/image') && response.request().method() === 'POST') {
          responses.push(response);
        }
      };
      page.on('response', track);
      try {
        const fileChooser = page.waitForEvent('filechooser');
        await choose.click();
        const dialog = await fileChooser;
        const started = Date.now();
        const firstReply = page.waitForResponse(response =>
          response.url().endsWith('/route/image') && response.request().method() === 'POST',
          {timeout: 90_000},
        );
        await dialog.setFiles(path.join(fixtures, name + '.jpg'));
        await firstReply;
        await page.getByText(/^(Resized before upload|Original upload|Original image uploaded|Resized scan could not resolve)/).waitFor({timeout: 90_000});
        if (!responses.length) throw new Error('No route upload was recorded');
        const attempts = [];
        for (const response of responses) {
          if (!response.ok()) throw new Error('Upload failed with HTTP ' + response.status());
          const body = await response.json();
          attempts.push({
            body_ms: Number(await response.headerValue('x-bench-body-ms')),
            multipart_bytes: Number(await response.headerValue('x-bench-body-bytes')),
            source: body.source ?? null, destination: body.destination ?? null,
            ocr_ms: body.metrics ? body.metrics.ocr_time_sec * 1000 : null,
          });
        }
        const first = attempts[0];
        const final = attempts.at(-1);
        const originalBytes = (await fs.stat(path.join(fixtures, name + '.jpg'))).size;
        if (original && (first.multipart_bytes < originalBytes || first.multipart_bytes > originalBytes + 512)) {
          throw new Error(`Original upload did not contain the selected file (${name})`);
        }
        return {
          ticket: name, variant: original ? 'original' : 'resize_preferred',
          expected: {source, destination}, attempts, elapsed_ms: Date.now() - started,
          first_attempt_correct: first.source === source && first.destination === destination,
          correct: final.source === source && final.destination === destination,
          body_ms: attempts.reduce((sum, attempt) => sum + attempt.body_ms, 0),
          multipart_bytes: attempts.reduce((sum, attempt) => sum + attempt.multipart_bytes, 0),
        };
      } finally {
        page.off('response', track);
      }
    }
    if (process.env.ROUTE_BENCH_SCREENSHOT_ONLY === '1') {
      const result = await upload(cases.at(-1), false);
      if (!result.correct) throw new Error('The screenshot requires a correctly recognized route');
      await uploadHeading.scrollIntoViewIfNeeded();
      await page.screenshot({path: imageFile, animations: 'disabled'});
      return;
    }
    if (process.env.ROUTE_BENCH_RETRY_ONLY === '1') {
      let failedOnce = false;
      await page.route('**/route/image', async route => {
        if (failedOnce || route.request().method() !== 'POST') return route.continue();
        failedOnce = true;
        await route.fulfill({
          json: { error: 'No route found.' },
          headers: {
            'access-control-allow-origin': new URL(APP_URL).origin,
            'x-bench-body-ms': '0', 'x-bench-body-bytes': '0',
          },
        });
      });
      const result = await upload(cases[0], false);
      const originalBytes = (await fs.stat(path.join(fixtures, 'clear.jpg'))).size;
      if (result.attempts.length !== 2 || !result.correct
          || result.attempts[1].multipart_bytes < originalBytes) {
        throw new Error('The simulated OCR miss did not retry the full original');
      }
      console.log('Full-image retry verified through the live uploader.');
      return;
    }
    await upload(cases[0], true);
    for (const [index, testCase] of cases.entries()) {
      for (const original of index % 2 ? [false, true] : [true, false]) {
        const row = await upload(testCase, original);
        records.push(row);
        console.log(JSON.stringify(row));
        if (imageFile && testCase[0] === 'photo_background' && !original) {
          await page.getByText('Metro ticket upload', {exact: true}).scrollIntoViewIfNeeded();
          await page.screenshot({path: imageFile, animations: 'disabled'});
        }
      }
    }
    const summary = {};
    for (const variant of ['original', 'resize_preferred']) {
      const rows = records.filter(row => row.variant === variant);
      summary[variant] = {
        correct: rows.filter(row => row.correct).length,
        first_attempt_correct: rows.filter(row => row.first_attempt_correct).length,
        retries: rows.filter(row => row.attempts.length > 1).length,
        median_multipart_bytes: median(rows.map(row => row.multipart_bytes)),
        median_server_body_ms: median(rows.map(row => row.body_ms)),
        median_elapsed_ms: median(rows.map(row => row.elapsed_ms)),
      };
    }
    const report = { chromium: browser.version(), upload_bytes_per_second: LIMIT, summary, records };
    await fs.writeFile(resultFile, JSON.stringify(report, null, 2) + '\n');
    console.log(summary);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
