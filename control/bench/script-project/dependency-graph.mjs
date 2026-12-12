// Build all requested slices in one TypeScript program. Source is parsed, never run.
// The Python driver supplies a checkout and the bench-enforced checkpoint boundaries.
import ts from 'typescript';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const { root, entries, extra } = JSON.parse(readFileSync(0, 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
const local = name => relative(root, name).replaceAll('\\', '/');
const options = {
    target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler, resolveJsonModule: true,
    allowJs: true, skipLibCheck: true, types: [], noEmit: true
};
// Large navigation tables are opaque data. Hash their bytes without constructing
// a TypeScript syntax tree for every collision tile.
const host = ts.createCompilerHost(options);
const read = host.readFile;
host.readFile = file => file.endsWith('.json') && !file.endsWith('package.json') ? '{}' : read(file);
const program = ts.createProgram([...new Set([...entries.map(e => e.script), ...extra])]
    .map(name => resolve(root, name)), options, host);
const checker = program.getTypeChecker();
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
const units = new Map(), owners = new Map(), modules = new Map(), methods = new Map();
const diagnostics = program.getSyntacticDiagnostics();
if (diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: x => x, getCurrentDirectory: () => root, getNewLine: () => '\n'
}));

function register(file, node, name) {
    const key = local(file.fileName) + '#' + name;
    if (!units.has(key)) units.set(key, { file, nodes: [] });
    owners.set(node, key);
    units.get(key).nodes.push(node);
    return key;
}

// Constants used as functions or tables retain their own identity. Only separate
// literal construction. Calls, property access and spreads can execute user code.
function inert(n) {
    if (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isLiteralExpression(n) ||
        ts.isIdentifier(n) || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(n.kind))
        return true;
    if (ts.isAsExpression(n) || ts.isParenthesizedExpression(n) || ts.isSatisfiesExpression(n)) return inert(n.expression);
    if (ts.isObjectLiteralExpression(n)) return n.properties.every(p => ts.isPropertyAssignment(p) &&
        !ts.isComputedPropertyName(p.name) && inert(p.initializer) || ts.isShorthandPropertyAssignment(p));
    return ts.isArrayLiteralExpression(n) && n.elements.every(inert);
}

// Module initialization, field initializers, constructors and decorated or computed
// methods remain shared. Split ordinary functions and class methods at their bodies.
for (const file of program.getSourceFiles()) {
    const path = local(file.fileName);
    if (file.isDeclarationFile || path.startsWith('..') || path.includes('node_modules/')) continue;
    if (local(realpathSync(file.fileName)).startsWith('..')) throw Error('Non-local source ' + path);
    const module = register(file, file, '<module>');
    modules.set(path, module);
    for (const node of file.statements) {
        if (ts.isVariableStatement(node) && node.declarationList.flags & ts.NodeFlags.Const &&
            node.declarationList.declarations.every(d => ts.isIdentifier(d.name) && d.initializer && inert(d.initializer)))
            register(file, node, node.declarationList.declarations.map(d => d.name.text).join(','));
        if (ts.isFunctionDeclaration(node) && node.name && node.body) register(file, node, node.name.text);
        if (!ts.isClassDeclaration(node) || !node.name || ts.getDecorators(node)?.length) continue;
        for (const member of node.members) {
            if (!ts.isMethodDeclaration(member) || !member.body || !ts.isIdentifier(member.name) ||
                ts.getDecorators(member)?.length) continue;
            const name = member.name.text;
            const key = register(file, member, node.name.text + '.' + name);
            if (!methods.has(name)) methods.set(name, []);
            methods.get(name).push(key);
        }
    }
}

function targets(symbol) {
    if (symbol?.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const result = [];
    for (let decl of symbol?.declarations ?? []) {
        while (decl && !owners.has(decl)) decl = decl.parent;
        if (decl) result.push(owners.get(decl));
    }
    return result;
}

// Only shorten a block at an unconditional return proven from the enforced
// environment value. Never infer reachability from a successful gameplay trace.
function boundary(node, entry) {
    if (!entry.env || !ts.isIfStatement(node) || !ts.isReturnStatement(node.thenStatement)) return false;
    let test = node.expression;
    while (ts.isBinaryExpression(test) && test.operatorToken.kind === ts.SyntaxKind.BarBarToken) test = test.left;
    if (!ts.isBinaryExpression(test) || test.operatorToken.kind !== ts.SyntaxKind.EqualsEqualsEqualsToken ||
        !ts.isStringLiteral(test.right) || test.right.text !== entry.stop) return false;
    const value = test.left;
    if (value.getText() === 'process.env.' + entry.env) return true;
    if (!ts.isIdentifier(value)) return false;
    const param = checker.getSymbolAtLocation(value)?.valueDeclaration;
    if (!param || !ts.isParameter(param) || param.initializer?.getText() !== 'process.env.' + entry.env) return false;
    // A default parameter is only constant when all references in the entry
    // are direct calls omitting that argument, with no reassignment.
    const fn = param.parent;
    if (!ts.isFunctionDeclaration(fn) || !fn.name) return false;
    let safe = true;
    const ref = checker.getSymbolAtLocation(fn.name);
    function verify(n) {
        if (ts.isIdentifier(n) && n !== fn.name && checker.getSymbolAtLocation(n) === ref) {
            const p = n.parent;
            if (!ts.isCallExpression(p) || p.expression !== n || p.arguments.some(ts.isSpreadElement) ||
                p.arguments.length > fn.parameters.indexOf(param)) safe = false;
        }
        if (ts.isIdentifier(n) && checker.getSymbolAtLocation(n)?.valueDeclaration === param &&
            n !== param.name && !(ts.isBinaryExpression(n.parent) &&
                [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(n.parent.operatorToken.kind)))
            safe = false;
        ts.forEachChild(n, verify);
    }
    verify(node.getSourceFile());
    return safe;
}

const cache = new Map();
function analyze(key, entry) {
    const { file, nodes } = units.get(key);
    const path = local(file.fileName);
    const cacheKey = path === entry.script ? JSON.stringify([key, entry.env, entry.stop]) : key;
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const deps = new Set([modules.get(path)]);
    const add = keys => keys.forEach(k => deps.add(k));
    const allMethods = () => methods.forEach(add);
    function moduleEdge(name, dynamic) {
        if (!name.startsWith('.')) return;
        const source = ts.resolveModuleName(name, file.fileName, options, ts.sys).resolvedModule;
        if (!source) throw Error('Unresolved import ' + name + ' in ' + path);
        const target = local(source.resolvedFileName);
        if (target.endsWith('.d.ts')) return;
        if (!modules.has(target)) throw Error('Untracked module ' + target);
        deps.add(modules.get(target));
        if (dynamic) for (const id of units.keys()) if (id.startsWith(target + '#')) deps.add(id);
    }
    function observe(n) {
        if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
            if (n.moduleSpecifier && !n.importClause?.isTypeOnly && !n.isTypeOnly)
                moduleEdge(n.moduleSpecifier.text, !!n.importClause?.namedBindings && ts.isNamespaceImport(n.importClause.namedBindings));
            return;
        }
        if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword ||
            (ts.isIdentifier(n.expression) && n.expression.text === 'require'))) {
            const source = n.arguments[0];
            if (!source || !ts.isStringLiteralLike(source)) throw Error('Dynamic module path in ' + path);
            moduleEdge(source.text, true);
        }
        if (ts.isElementAccessExpression(n)) {
            const index = n.argumentExpression;
            if (ts.isStringLiteralLike(index)) add(methods.get(index.text) ?? []);
            else {
                const receiver = checker.getTypeAtLocation(n.expression);
                if (receiver.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
                    if (!['process.argv', 'process.env'].includes(n.expression.getText())) allMethods();
                }
                else for (const property of receiver.getProperties()) add(targets(property));
            }
        }
        if (ts.isIdentifier(n) && !ts.isTypeNode(n.parent)) {
            const sym = ts.isShorthandPropertyAssignment(n.parent) ?
                checker.getShorthandAssignmentValueSymbol(n.parent) : checker.getSymbolAtLocation(n);
            add(targets(sym));
            // Interfaces, Pick<> and mocks can obscure concrete implementations.
            if (methods.has(n.text) && ((ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) ||
                ts.isBindingElement(n.parent))) {
                const type = checker.getTypeAtLocation(n);
                if (!targets(sym).some(k => methods.get(n.text).includes(k)) &&
                    (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown) || type.getNonNullableType().getCallSignatures().length))
                    add(methods.get(n.text).filter(k => k.includes('#BotSDK.') || k.includes('#BotActions.') ||
                        !sym || sym.declarations?.some(ts.isMethodSignature)));
            }
        }
    }
    function transform(context) {
        function visit(n) {
            if (owners.has(n) && owners.get(n) !== key) return undefined;
            if (path !== entry.script && ts.isIfStatement(n) && n.expression.getText() === 'import.meta.main')
                return n.elseStatement && visit(n.elseStatement);
            if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
                observe(n);
                return n;
            }
            if (ts.isBlock(n) && path === entry.script && entry.env) {
                const stop = n.statements.findIndex(s => boundary(s, entry));
                if (stop !== -1)
                    return ts.factory.updateBlock(n, n.statements.slice(0, stop + 1).map(visit));
            }
            observe(n);
            return ts.visitEachChild(n, visit, context);
        }
        return visit;
    }
    const code = nodes.map(node => {
        const tree = ts.transform(node, [transform]);
        try { return printer.printNode(ts.EmitHint.Unspecified, tree.transformed[0], file); }
        finally { tree.dispose(); }
    });
    const result = { digest: hash(path.endsWith('.json') ? readFileSync(file.fileName) : JSON.stringify(code)), deps };
    cache.set(cacheKey, result);
    return result;
}

function slice(entry) {
    const queue = new Set([modules.get(entry.script)]);
    for (const key of entry.always ?? []) {
        if (!units.has(key)) throw Error('Unknown shared dependency ' + key);
        queue.add(key);
    }
    const output = {};
    for (const key of queue) {
        if (!units.has(key)) throw Error('Unknown source for ' + entry.script);
        const { digest, deps } = analyze(key, entry);
        output[key] = digest;
        for (const dep of deps) queue.add(dep);
    }
    return output;
}
const slices = Object.fromEntries(entries.map(entry => [entry.id, slice(entry)]));
const sources = Object.fromEntries([...modules.keys()].map(name => [name, hash(readFileSync(resolve(root, name)))]));
console.log(JSON.stringify({ version: ts.version, sources, slices }));
