import { assets } from './dashboard-roster-assets';
import { itemArt } from './dashboard-item-art';

// Binary fonts and decoded bitmap tiles keep the desk's strict image policy intact.
const bytes = data => Uint8Array.from(atob(data), c => c.charCodeAt(0));
// The roster and command tray share one decoded sheet. Allow a later retry after a failed load.
let itemSheet;
async function loadItemSheet() {
    const response = await fetch('/bots/activity?view=item-art&v=' + itemArt.version, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error('Item graphics unavailable');
    const image = await createImageBitmap(await response.blob());
    if (image.width === itemArt.columns * 32 && image.height === Math.ceil(itemArt.count / itemArt.columns) * 32) return image;
    image.close();
    throw Error('Unexpected item graphics dimensions');
}
export function getItemSheet() {
    return itemSheet ??= loadItemSheet().catch(error => { itemSheet = undefined; throw error; });
}

export function installArt(root) {
    const sheets = new Map();
    for (const weight of ['400', '700']) {
        const face = new FontFace('FleetInter', bytes(assets[weight]), { weight });
        document.fonts.add(face);
    }
    async function sheet(key) {
        if (key !== 'thing') return createImageBitmap(new Blob([bytes(assets[key])], {type:'image/png'}));
        return getItemSheet();
    }
    async function paint(el) {
        const key = el.matches('.sprite') ? el.classList[1] : el.matches('.digit') ? 'digit' : el.matches('.rpg') ? 'rpg' : 'vault';
        const canvas = document.createElement('canvas');
        canvas.className = 'raster';
        canvas.ariaHidden = 'true';
        el.prepend(canvas);
        if (!sheets.has(key)) sheets.set(key, sheet(key));
        try {
            const image = await sheets.get(key);
            if (!el.isConnected) return;
            const [i, cols, rows] = el.dataset.cell?.split(',').map(Number) ?? [0,1,1];
            const digit = key === 'digit';
            const w = digit ? 6 : image.width / cols;
            const h = digit ? 10 : image.height / rows;
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(image, i % cols * (digit ? 20 : w),
                Math.floor(i / cols) * (digit ? 20 : h), w, h, 0, 0, w, h);
        } catch {
            sheets.delete(key);
            canvas.remove();
            if (key === 'thing') el.textContent = '?';
        }
    }
    const observer = new MutationObserver(changes => {
        for (const change of changes) for (const node of change.addedNodes) {
            if (node.nodeType !== 1 || node.matches('canvas') || !node.isConnected) continue;
            const selector = '.rpg,.vault,.sprite,.digit';
            if (node.matches(selector)) void paint(node);
            node.querySelectorAll(selector).forEach(paint);
        }
    });
    observer.observe(root, {subtree:true,childList:true});
    return () => observer.disconnect();
}
