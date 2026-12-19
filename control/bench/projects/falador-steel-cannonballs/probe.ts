import { runScript } from '../../../../sdk/runner';
import { doFaladorFurnaceAction } from '../../../tasks/falador-steel-cannonballs';

// One production action on the disposable client launched by probe.py.
const action = process.argv[2];
if (action !== 'steel' && action !== 'cast') throw new Error('Expected steel or cast');
if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw new Error('Start a disposable local world with probe.py');
}
await runScript(async ctx => {
    await doFaladorFurnaceAction(ctx, action);
});
