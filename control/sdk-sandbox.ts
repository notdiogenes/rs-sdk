// Only JSON crosses the QuickJS boundary. In particular, neither the SDK
// instance nor host functions/Promises are ever returned to guest code.
import { newQuickJSWASMModule } from 'quickjs-emscripten';
import ts from 'typescript';

export type Invoke = (method: string, args: unknown[]) => unknown;
export async function runSnippet(code: string, args: unknown, methods: string[], invoke: Invoke,
    log: (message: string) => void, signal: AbortSignal) {
    signal.throwIfAborted();
    const compiled = ts.transpileModule('async function main(bot, sdk, args, console) {\n' + code + '\n}', {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
        reportDiagnostics: true,
    });
    if (compiled.diagnostics?.length) throw Error('Invalid TypeScript');
    const wasm = await newQuickJSWASMModule();
    const vm = wasm.newContext();
    vm.runtime.setMemoryLimit(16 * 1024 * 1024);
    vm.runtime.setMaxStackSize(512 * 1024);
    let remaining = 2000;
    let started = performance.now();
    const interrupted = () => signal.aborted || performance.now() - started > Math.min(remaining, 300);
    vm.runtime.setInterruptHandler(interrupted);
    // Each call either returns JSON immediately or yields one SDK wait.
    // A guest cannot run another action until the previous one has settled.
    let pending: Promise<string> | undefined;
    let done: string | undefined;
    let calls = 0;
    const encode = (value: unknown) => {
        const json = JSON.stringify({ value: value ?? null });
        if (json.length > 2_000_000) throw Error('Result too large');
        return json;
    };
    const bridge = vm.newFunction('request', value => {
        if (!value || vm.typeof(value) !== 'string' || interrupted() || ++calls > 4096)
            return vm.newString('{"error":"Script limit reached"}');
        const raw = vm.getString(value);
        if (raw.length > 1048576) return vm.newString('{"error":"Message too large"}');
        try {
            const [method, params] = JSON.parse(raw);
            if (method === 'finish') { done = raw; return vm.undefined; }
            if (method === 'log') { log(raw.slice(0, 1024)); return vm.undefined; }
            if (pending || !methods.includes(method) || !Array.isArray(params) || raw.length > 65536)
                return vm.newString('{"error":"Invalid or concurrent SDK call"}');
            const result = invoke(method, params);
            if (!(result instanceof Promise)) return vm.newString(encode(result));
            pending = result.then(encode).catch(() => '{"error":"SDK call failed"}');
            return vm.undefined;
        } catch { return vm.newString('{"error":"Invalid SDK call or unavailable client"}'); }
    });
    vm.setProp(vm.global, '__request', bridge);
    bridge.dispose();
    function evaluate(source: string) {
        const result = vm.evalCode(source, 'snippet.js', { type: 'global' });
        if (result.error) {
            result.error.dispose();
            throw Error('Script failed or exceeded execution limits');
        }
        result.value.dispose();
    }
    try {
        signal.throwIfAborted();
        evaluate(`
            ${compiled.outputText}
            (() => {
                const request = globalThis.__request;
                delete globalThis.__request;
                const bot = {}, sdk = {};
                function unpack(text) {
                    const result = JSON.parse(text);
                    if (result.error) throw new Error(result.error);
                    return result.value;
                }
                for (const key of ${JSON.stringify(methods)}) {
                    const [group, name] = key.split('.');
                    (group === 'bot' ? bot : sdk)[name] = (...args) => {
                        const text = request(JSON.stringify([key, args]));
                        if (text !== undefined) return unpack(text);
                        return new Promise(resolve => { globalThis.__resume = resolve; }).then(unpack);
                    };
                }
                const log = (...args) => request(JSON.stringify(['log', args]));
                const args = JSON.parse(${JSON.stringify(JSON.stringify(args ?? null))});
                main(bot, sdk, args, { log, warn: log, error: log })
                    .then(value => request(JSON.stringify(['finish', { value: value ?? null }])))
                    .catch(e => request(JSON.stringify(['finish', { error: String(e).slice(0, 1000) }])));
            })();
        `);
        for (;;) {
            signal.throwIfAborted();
            if (interrupted()) throw Error('Script CPU budget exhausted');
            const jobs = vm.runtime.executePendingJobs(32);
            if (jobs.error) {
                jobs.error.dispose();
                throw Error('Script job failed');
            }
            if (pending) {
                remaining -= performance.now() - started;
                const response = await pending;
                pending = undefined;
                signal.throwIfAborted();
                started = performance.now();
                if (done) throw Error('Await every SDK action');
                evaluate('__resume(' + JSON.stringify(response) + ')');
            } else if (done) {
                const result = JSON.parse(done)[1];
                if (result.error) throw Error(String(result.error).slice(0, 1000));
                return result.value;
            } else if (!jobs.value) throw Error('Unresolved promise or oversized result');
        }
    } finally {
        vm.dispose();
    }
}
