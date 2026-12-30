"""Playwright browser check for public guests against the real packaged Arena."""
import argparse
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
SERVER = r"""
import {publicPvpHandler} from './control/dashboard-public-pvp.ts';
import {pvpHandler} from './control/dashboard-pvp.ts';
const archive = process.env.TEST_ARENA_HISTORY;
const guests = publicPvpHandler(archive);
const authenticate = async req => req.headers.get('Cookie')==='local-admin=1' ? 'local' : undefined;
const admin = pvpHandler(authenticate, archive);
const source = await Bun.file('control/public-status-controls.js').text();
const monitor = source.slice(source.indexOf('function arenaMonitor(dialog)'));
const server = Bun.serve({hostname:'127.0.0.1',port:0,idleTimeout:30,maxRequestBodySize:16384,fetch(req){
    if (new URL(req.url).pathname === '/monitor') return new Response(
        '<dialog open><div class="monitor-aws"></div></dialog><script>'+monitor+
        ';arenaMonitor(document.querySelector("dialog"))()</script>', {headers:{'Content-Type':'text/html'}});
    if (new URL(req.url).pathname === '/pvp') {
        // Model the trusted reverse proxy in this loopback-only test server.
        const headers = new Headers(req.headers);
        headers.set('X-RS-PvP-Client-IP', '127.0.0.1');
        return guests(new Request(req,{headers}));
    }
    if (new URL(req.url).pathname === '/bots/activity') {
        if (new URL(req.url).searchParams.get('op')?.startsWith('public-'))
            return guests.control(req, authenticate);
        return admin(req);
    }
    return new Response(null,{status:404});
}});
console.log(server.url.origin);
"""

def check(browser, origin, capture):
    contexts = [browser.new_context(viewport={"width":1360,"height":990}) for _ in range(3)]
    pages = [context.new_page() for context in contexts]
    desk_context = browser.new_context()
    desk_context.add_cookies([{'name':'local-admin','value':'1','url':origin}])
    desk = desk_context.new_page()
    errors = []
    endpoint = origin + '/pvp?arena=guest&op='
    private = origin + '/bots/activity?view=pvp&op='

    def browser_request(page, op, method='GET'):
        # Real document fetch preserves the Secure guest cookie on loopback;
        # Playwright's separate API client does not treat HTTP as secure.
        return page.evaluate("""async ([url, method]) => {
            const response = await fetch(url, {method, headers: method === 'POST' ?
                {'X-Fleet-Action': 'pvp'} : {}, cache: 'no-store'});
            return {status: response.status, body: await response.json()};
        }""", [endpoint + op, method])

    def state(page):
        response = browser_request(page, 'state')
        assert response['status'] == 200, response
        return response['body']

    def action(page, op):
        return browser_request(page, op, 'POST')

    try:
        desk.goto(origin+'/monitor')
        desk.locator('[data-public-toggle]').wait_for(state='visible')
        desk.wait_for_function("document.querySelector('[data-public-status]').textContent==='On'")
        for page in pages:
            page.on("pageerror", lambda error: errors.append(str(error)))
        a, b, third = pages
        for page in (a,b):
            page.goto(origin + '/pvp')
            assert page.locator('#canvas').count() == 1
            assert not page.locator('#play').count()
            page.wait_for_function("document.querySelector('#phase')?.innerText==='Ready'", timeout=210000)
            assert page.url == origin + '/pvp'
            assert not page.locator('#private-history').count()
            assert page.locator('#leave-guest').is_visible()
        first, second = state(a), state(b)
        assert first['world'] != second['world'], (first['world'], second['world'])
        third.goto(origin + '/pvp')
        third.wait_for_function("document.querySelector('#phase')?.innerText==='Ready'", timeout=210000)
        assert state(third)['world'] not in {first['world'], second['world']}
        for page in pages:
            page.wait_for_function("document.querySelector('#online-players')?.textContent==='There are currently 3 people playing!'", timeout=30000)
            assert browser_request(page,'online')['body'] == {'online':3}
        desk.wait_for_function("document.querySelector('[data-public-online]').textContent==='3 online'", timeout=30000)
        assert desk.locator('[data-public-guests] tbody tr').count() == 3
        assert '127.0.0.1' in desk.locator('[data-public-guests] tbody').inner_text()
        assert 'Tribrid v14 · Break Contact' in desk.locator('[data-public-guests] tbody').inner_text()
        assert a.request.get(private+'public-status').status == 401
        assert browser_request(a, 'history')['status'] == 404
        assert a.request.get(private+'history').status == 401
        assert a.request.get(private+'export').status == 401
        assert a.request.get(private+'matches').status == 401
        print('Three independent rendered worlds; public count and private Monitor details verified', flush=True)
        a.locator('#fight').click()
        a.wait_for_function("document.querySelector('#capture').textContent==='Recording for training'", timeout=30000)
        assert state(b)['phase'] == 'ready' and state(b)['round'] == second['round']
        desk.wait_for_function("document.querySelector('[data-public-guests] tbody').textContent.includes('Fighting')", timeout=30000)
        print('First guest fought without changing the second guest; Monitor showed in-combat status', flush=True)
        if capture:
            a.wait_for_function("document.querySelector('#capture').textContent==='Fight saved'", timeout=210000)
            completed = state(a)
            assert completed['phase'] == 'done' and completed['recording'] == 'saved'
            print('Recorded guest result:', completed['outcome'], completed['ticks'], flush=True)
        a.locator('#leave-guest').click()
        a.wait_for_url(origin+'/pvp?left=1', timeout=15000)
        a.locator('#retry-guest').wait_for(state='visible')
        assert browser_request(a, 'state')['status'] == 410
        assert state(b)['world'] == second['world']
        assert state(b)['phase'] == 'ready'
        b.wait_for_function("document.querySelector('#online-players').textContent==='There are currently 2 people playing!'", timeout=30000)
        desk.wait_for_function("document.querySelector('[data-public-online]').textContent==='2 online'", timeout=30000)
        print('Leaving guest decremented count without stopping the other guests', flush=True)
        if capture:
            entries = a.request.get(private+'matches', headers={'Cookie':'local-admin=1'}).json()['matches']
            assert len(entries) == 1 and entries[0]['guest']
            export = a.request.get(private+'export&id='+entries[0]['id'], headers={'Cookie':'local-admin=1'})
            assert export.ok and export.json()['summary']['id'] == entries[0]['id']
            assert a.request.get(private+'export&id='+entries[0]['id']).status == 401
            print('Authenticated history and on-disk export verified after guest leave', flush=True)
        auth = {'Cookie':'local-admin=1', 'Origin':origin, 'X-Fleet-Action':'pvp'}
        desk.locator('[data-public-toggle]').click()
        desk.wait_for_function("document.querySelector('[data-public-status]').textContent==='Off'")
        assert not desk.locator('a[href="/pvp"]').is_visible()
        assert desk.locator('[data-public-online]').text_content() == '0 online'
        assert a.request.get(origin+'/pvp').status == 503
        b.wait_for_function("document.querySelector('#phase')?.innerText==='Arena stopped'", timeout=20000)
        assert browser_request(b,'state')['status'] == 410
        assert a.request.get(private+'history', headers=auth).ok
        desk.locator('[data-public-toggle]').click()
        desk.wait_for_function("document.querySelector('[data-public-status]').textContent==='On'")
        third.goto(origin + '/pvp')
        third.wait_for_function("document.querySelector('#phase')?.innerText==='Ready'", timeout=210000)
        assert state(third)['world'] != second['world']
        print('Monitor operations disable and end guest worlds, then reopen on demand', flush=True)
        assert not errors, errors
    finally:
        for page in pages:
            try: action(page,'leave')
            except Exception: pass
        for context in contexts: context.close()
        desk_context.close()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium')
    parser.add_argument('--capture', action='store_true')
    args = parser.parse_args()
    with TemporaryDirectory() as folder, subprocess.Popen(
        ['bun','-e',SERVER], cwd=ROOT, stdout=subprocess.PIPE, text=True,
        env=dict(os.environ,TEST_ARENA_HISTORY=folder)) as server:
        try:
            origin = server.stdout.readline().strip()
            assert origin.startswith('http://127.0.0.1:'), origin
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=args.chromium)
                try: check(browser, origin, args.capture)
                finally: browser.close()
        finally:
            server.terminate()
            server.wait(timeout=20)

if __name__ == '__main__':
    main()
