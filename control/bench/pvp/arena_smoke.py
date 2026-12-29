"""Optional browser integration check. Requires Python Playwright and Chromium."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright, expect

from arena_model import selections


def check(browser, url, root):
    def state():
        with urllib.request.urlopen(url+'/state') as res:
            return json.load(res)

    def begin(page, initial=False):
        if initial:
            expect(page.locator('#fight')).to_be_enabled(timeout=180000)
            page.evaluate("window.arenaTest = true")
            page.locator('#fight').click()
        else:
            previous = state()
            page.locator('#reset').click()
        expect(page.locator('#phase')).to_have_text('Countdown', timeout=5000)
        expect(page.locator('#phase')).to_have_text('In combat', timeout=10000)
        row = state()
        if not initial:
            assert previous['round'] != row['round'] and previous['world'] == row['world']
            assert page.evaluate('window.arenaTest')
        expected = selections()[row['group']][row['safety']]
        spec = json.loads((root/row['round']/'spec.json').read_text())
        assert row['selection'] == expected['selection']
        assert all(spec[k] == value for k, value in expected.items())
        expect(page.locator('#current')).to_contain_text(' · RL')
        return row

    def escape(page):
        # One minimap click may leave us inside the arena. Check the
        # referee after each input and stop only on a terminal outcome.
        canvas = page.locator('#canvas')
        while state()['phase'] == 'fighting':
            canvas.click(position={'x': 648, 'y': 120}, force=True)
            for _ in range(5):
                page.wait_for_timeout(400)
                if state()['phase'] != 'fighting':
                    break
        assert state()['outcome'] == 'You escaped'

    page = browser.new_page(viewport={'width': 1280, 'height': 820})
    page.goto(url)
    first = begin(page, initial=True)
    assert first['group'] == 'random' and first['selection'] == 'cover'
    escape(page)
    print('Escaped', state(), flush=True)
    page.select_option('#group', 'low')
    page.select_option('#safety', '100')
    second = begin(page)
    assert (second['group'], second['safety']) == ('low', 100)
    page.close()
    while state()['phase'] == 'fighting':
        time.sleep(0.2)
    assert state()['outcome'] == 'Player disconnected'
    page = browser.new_page(viewport={'width': 1280, 'height': 820})
    page.goto(url)
    expect(page.locator('#phase')).to_have_text('Player disconnected')
    print('Disconnected', state(), flush=True)
    page.on('dialog', lambda dialog: dialog.accept())
    with page.expect_navigation(timeout=60000):
        page.locator('#restart').click()
    expect(page.locator('#fight')).to_be_enabled(timeout=180000)
    assert state()['world'] != first['world']
    assert not any(state()['score'].values())
    page.select_option('#group', 'bis')
    page.select_option('#safety', '0')
    third = begin(page, initial=True)
    assert (third['group'], third['safety']) == ('bis', 0)
    assert len({x['round'] for x in [first, second, third]}) == 3
    while state()['phase'] == 'fighting':
        page.wait_for_timeout(500)
    result = state()
    print('Combat', result, flush=True)
    assert 'KO' in result['outcome'] or result['outcome'] == 'Bot escaped'
    page.select_option('#safety', '50')
    fourth = begin(page)
    assert fourth['round'] != third['round'] and fourth['safety'] == 50
    while state()['ticks'] < 5:
        assert state()['phase'] == 'fighting'
        page.wait_for_timeout(200)
    escape(page)
    print('Post-combat rematch', state(), flush=True)
    page.select_option('#group', 'random')
    fifth = begin(page)
    assert (fifth['group'], fifth['safety'], fifth['selection']) == ('random', 50, 'balance')
    escape(page)
    print('Random balanced', state(), flush=True)
    for row in (first, second, third, fourth, fifth):
        folder = root/row['round']
        log = [json.loads(line) for line in (folder/'events.jsonl').read_text().splitlines()]
        assert sorted(e['seat'] for e in log if e['kind']=='verified') == [0, 1]
        assert [e['kind'] for e in log[-3:]] == ['countdown', 'fight', 'end']
    folder = root/fourth['round']
    actions = [json.loads(line) for line in (folder/'actions.jsonl').read_text().splitlines()]
    assert actions[0]['tick'] == 0 and actions[0]['view']['hp'] == 99
    assert 'attack' in actions[0]['action']
    print('Mean policy interval (ms)', (actions[-1]['time']-actions[0]['time'])/(len(actions)-1))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium')
    parser.add_argument('--port', type=int, default=8790)
    args = parser.parse_args()
    script = Path(__file__).with_name('arena.py')
    with subprocess.Popen([sys.executable, script, '--group', 'random', '--safety', '100', '--port', str(args.port)],
                          stdout=subprocess.PIPE, text=True) as server:
        try:
            root = Path(server.stdout.readline().strip().removeprefix('Local round records in '))
            print(root, flush=True)
            if not server.stdout.readline():
                raise RuntimeError('Arena failed to start')
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=args.chromium)
                check(browser, f'http://127.0.0.1:{args.port}', root)
                browser.close()
        finally:
            server.terminate()
