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
            if (request.isNavigationRequest() && [url, url + '?native=1'].includes(request.url()))
                return request.respond({ status: 200, contentType: 'text/html', body: html });
            return request.abort();
        });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const checkPage = async () => {
            await page.waitForFunction(() => document.documentElement.dataset.smoke, { timeout: 60_000 });
            const [result, title, overflow] = await page.evaluate(() =>
                [document.documentElement.dataset.smoke, document.title, document.documentElement.scrollWidth - innerWidth]);
            if (result !== 'passed' || overflow > 0 || errors.length)
                throw Error([title, overflow > 0 && 'Horizontal overflow', ...errors].filter(Boolean).join(' · '));
        };
        await page.goto(url);
        await checkPage();
        if (suite === 'inspector') {
            for (const [index, label] of [[1, 'Backpack'], [3, 'Gear'], [0, 'Plan']]) {
                await page.evaluate((index, label) => {
                    const desk = document.querySelector('fleet-roster').shadowRoot;
                    desk.querySelector('[data-act="tab:' + index + '"]').click();
                    sessionStorage.setItem('smoke-expected-tab', label);
                }, index, label);
                await page.reload();
                await checkPage();
            }
            await page.evaluate(() => sessionStorage.setItem('fleet-roster-tab', 'invalid-tab'));
            await page.reload();
            await checkPage();
        }
        if (suite === 'items' && width === 1366) {
            // Exercise an actual Chromium mouse drag as well as the synthetic event
            // regressions in the fixture. The production review must open, not send.
            await page.goto(url + '?native=1');
            await checkPage();
            const positions = await page.waitForFunction(() => {
                const desk = document.querySelector('fleet-roster').shadowRoot;
                const slot = desk.querySelector('.bagitem[draggable=true]');
                if (!slot) return false;
                desk.querySelector('#content').scrollTop = 0;
                const center = node => {
                    const r = node.getBoundingClientRect();
                    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
                };
                return [center(slot), center(desk.querySelector('[data-act="tab:2"]')), orders.length];
            }, { timeout: 5000 });
            const [start, destination, before] = await positions.jsonValue();
            await page.setDragInterception(true);
            let timer;
            try {
                await Promise.race([
                    page.mouse.dragAndDrop(start, destination, { delay: 100 }),
                    new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Native drag timed out')), 5000); }),
                ]);
            } finally { clearTimeout(timer); }
            await page.waitForFunction(() => {
                const host = document.querySelector('#item-desk');
                return host.open && host.firstElementChild.shadowRoot.querySelector('#modal').textContent.includes('1 × Yew logs');
            }, { timeout: 10000 });
            const reviewReady = await page.evaluate(() => !document.querySelector('#item-desk').firstElementChild.shadowRoot.querySelector('[data-a="run"]').disabled);
            if (!reviewReady) throw Error('Native drag opened a blocked review');
            await page.evaluate(() => document.querySelector('#item-desk').close());
            const unchanged = await page.evaluate(before => orders.length === before, before);
            if (!unchanged) throw Error('Native drag issued a command without review');
            console.log('PASS native mouse drag');
        }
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
