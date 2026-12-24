// One same-document history entry represents the mobile inspector, regardless
// of which account or inspector tab is selected.
const key = 'fleetRosterInspector';

export function createInspectorHistory(history) {
    let returning = false;
    const name = () => typeof history.state?.[key] === 'string' ? history.state[key] : null;
    return {
        name,
        open(account) {
            if (name() === account) return;
            const state = { ...history.state, [key]: account };
            if (name()) history.replaceState(state, '');
            else history.pushState(state, '');
        },
        back() {
            if (!name()) return false;
            if (!returning) {
                returning = true;
                history.back();
            }
            return true;
        },
        settled() { returning = false; },
    };
}
