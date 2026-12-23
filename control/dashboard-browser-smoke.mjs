// From the repo root run node control/dashboard-browser-smoke.mjs.
// Set PUPPETEER_EXECUTABLE_PATH to use an existing Chrome installation.
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer';

const url = 'https://fixture.invalid/';
const sizes = [[1366, 900], [768, 1024], [390, 844], [320, 568]];
const browser = await puppeteer.launch({ pipe: true });

async function run(suite, html, [width, height]) {
    const context = await browser.createBrowserContext();
    try {
        const page = await context.newPage();
        await page.setViewport({ width, height, isMobile: width <= 880, hasTouch: width <= 880 });
        await page.setRequestInterception(true);
        page.on('request', request => {
            if (request.isNavigationRequest() && request.url() === url)
                return request.respond({ status: 200, contentType: 'text/html', body: html });
            return request.abort();
        });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url);
        await page.waitForFunction(() => document.documentElement.dataset.smoke, { timeout: 60_000 });
        const [result, title, overflow] = await page.evaluate(() =>
            [document.documentElement.dataset.smoke, document.title, document.documentElement.scrollWidth - innerWidth]);
        if (result !== 'passed' || overflow > 0 || errors.length)
            throw Error([title, overflow > 0 && 'Horizontal overflow', ...errors].filter(Boolean).join(' · '));
        console.log('PASS', suite, width, height);
    } catch (error) {
        console.error('FAIL', suite, width, height, error.message);
        process.exitCode = 1;
    } finally {
        await context.close();
    }
}

try {
    for (const suite of ['fleet', 'inspector', 'items']) {
        const html = execFileSync('bun', ['control/dashboard-' + suite + '-smoke.ts'], { maxBuffer: 8 * 1024 * 1024 });
        await Promise.all(sizes.map(size => run(suite, html, size)));
    }
} finally {
    await browser.close();
}
