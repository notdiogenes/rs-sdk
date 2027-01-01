"""Two semantics-preserving optimizations for disposable Wilderness practice worlds."""

import hashlib
import re
import shutil

# Only inline handler bodies audited in the pinned simulator. A changed server
# keeps its ordinary dispatch until its handlers and call site are reviewed.
SOURCES = {
    "ScriptRunner.ts": "4c9fd6e639acbf57cc3f2ca1f867763ccc37cdb0529cefc2df08de2ea981b704",
    "handlers/CoreOps.ts": "918514d9518fbe5c25f826eb7d336a1a58d610b5b717426ce7a1d2caea810e0d",
    "handlers/NumberOps.ts": "1cf311232323432822257205c0af897eee075e5a441950b1a7d6ecabfe1f0a16",
}
OPS = {
    "CoreOps": (
        "PUSH_CONSTANT_INT PUSH_INT_LOCAL POP_INT_LOCAL BRANCH BRANCH_NOT "
        "BRANCH_EQUALS BRANCH_LESS_THAN BRANCH_GREATER_THAN "
        "BRANCH_LESS_THAN_OR_EQUALS BRANCH_GREATER_THAN_OR_EQUALS POP_INT_DISCARD"
    ),
    "NumberOps": "ADD SUB MULTIPLY DIVIDE",
}
CACHE = """
let cachedView: MobileView | undefined;
let cachedCapabilities: Capabilities | undefined;
let cachedSupplies: ReturnType<typeof calculateSupplies>;

// Never carry a result across fighter decisions, even if a view is recycled.
export function resetSupplies() {
    cachedView = cachedCapabilities = undefined;
}
export function supplies(v: MobileView, cap: Capabilities) {
    if (v === cachedView && cap === cachedCapabilities) return cachedSupplies;
    cachedSupplies = calculateSupplies(v, cap);
    cachedView = v;
    cachedCapabilities = cap;
    return cachedSupplies;
}
function calculateSupplies(v: MobileView, cap: Capabilities) {"""


def dispatch(script):
    cases = []
    for module, names in OPS.items():
        source = (script / "handlers" / (module + ".ts")).read_text()
        for name in names.split():
            pattern = rf"\[ScriptOpcode\.{name}\]: state => \{{(.*?)\n    \}},"
            (body,) = re.findall(pattern, source, re.S)
            cases.append(f"case ScriptOpcode.{name}: {{{body}\ncontinue;}}")
    return "switch (opcode) {\n" + "\n".join(cases) + "\n}\n"


def prepare(root, lock):
    """Called once per new practice worker before Bun starts."""
    engine = root / "server/engine"
    src = engine / "src"
    script = src / "engine/script"
    kit, router = lock / "combat-loadout.ts", lock / "wilderness.ts"
    if not (src.is_symlink() and kit.is_file() and router.is_file()):
        return False
    if any(not p.resolve().is_relative_to(root.resolve()) for p in (kit, router)):
        return False
    for name, digest in SOURCES.items():
        path = script / name
        if (
            not path.is_file()
            or hashlib.sha256(path.read_bytes()).hexdigest() != digest
        ):
            return False
    anchor = "const handler = ScriptRunner.HANDLERS[opcode];"
    supplies = "export function supplies(v: MobileView, cap: Capabilities) {"
    decide = "const orders = actors.map(a => a.step(t, v));"
    old_kit, old_router = kit.read_text(), router.read_text()
    if old_kit.count(supplies) != 1 or old_router.count(decide) != 1:
        return False

    # The staging tree links src to the release. Replace only that temporary
    # link, never edit through it. All guard checks precede the dispatch site.
    runner = (script / "ScriptRunner.ts").read_text()
    code = runner.replace(anchor, dispatch(script) + anchor)
    clone = engine / "practice-src"
    shutil.copytree(src.resolve(), clone)
    (clone / "engine/script/ScriptRunner.ts").write_text(code)
    src.unlink()
    clone.rename(src)
    kit.write_text(old_kit.replace(supplies, CACHE))
    compact(root, lock)
    router.write_text(
        "import { resetSupplies } from './combat-loadout.js';\n"
        + old_router.replace(decide, "resetSupplies();\n            " + decide)
    )
    return True


def compact(root, lock):
    # Only practice reads these disposable traces. Opening and final frames
    # feed outcome(), which still checks KO, exit and server logout evidence.
    kit = lock / "combat-loadout.ts"
    arena = lock / "pvp.ts"
    if any(not p.resolve().is_relative_to(root.resolve()) for p in (kit, arena)):
        return
    before = "if (sample && match && !league) {"
    source = arena.read_text()
    if source.count(before) == 1:
        arena.write_text(
            source.replace(
                before,
                "if (sample && match && !league && (!mixed?.autonomous || frame === 0 || done)) {",
            )
        )
    # Stable filter and sort commute. Resolve the same spell order once and
    # avoid allocating a new staff list and search closure for each spell.
    source = kit.read_text()
    edits = {
        "for (const spell of spells) {": "for (const spell of orderedSpells) {",
        "const weapon = [...staff, current].find(id =>\n                def.runes.every(([r, n]) => free[id]?.includes(r) || (count.get(r) ?? 0) >= n)\n            );": """let weapon: number | undefined;
            search: for (let k = 0; k <= staff.length; k++) {
                const id = k === staff.length ? current : staff[k];
                const provided = free[id];
                for (const [r, n] of def.runes) {
                    if (!provided?.includes(r) && (count.get(r) ?? 0) < n) continue search;
                }
                weapon = id;
                break;
            }""",
        "magic.sort((a, b) => b.spell.hit - a.spell.hit || b.spell.freeze - a.spell.freeze);": "",
    }
    if all(source.count(k) == 1 for k in edits):
        for old, new in edits.items():
            source = source.replace(old, new)
        kit.write_text(
            source
            + "\nconst orderedSpells = [...spells].sort((a,b) => b.hit-a.hit || b.freeze-a.freeze);\n"
        )
