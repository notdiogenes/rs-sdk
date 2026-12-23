import { btn, esc, fmt, pressed, ui } from './dashboard-roster-ui';
import { bankRows, thing } from './dashboard-roster-panes';

export function bankDraft() {
    return { rows: new Map(), hidden: false, review: false, defer: false, limit: false, anchor: null };
}

// Never bind a selected quantity to a bank position. Sorting, filtering and
// refreshed readings can all change the slot occupied by an item.
export function toggleBank(a, slot, range) {
    const draft = a.withdrawal ??= bankDraft();
    const id = a.bank[slot]?.[0];
    if (id == null) return;
    const visible = bankRows(a).map(({row}) => row);
    const from = visible.findIndex(row => row[0] === draft.anchor);
    const to = visible.findIndex(row => row[0] === id);
    if (to < 0) return;
    draft.review = false;
    draft.limit = false;
    if (!draft.rows.size) draft.hidden = false;
    if (range && from >= 0) {
        for (const row of visible.slice(Math.min(from,to), Math.max(from,to)+1)) add(row);
    } else if (!draft.rows.delete(id)) add(a.bank[slot]);
    draft.anchor = id;
    function add([id,name,count]) {
        if (draft.rows.has(id)) return;
        if (draft.rows.size >= 28) { draft.limit = true; return; }
        draft.rows.set(id, {id,name,count,quantity:1,noted:false});
    }
}

export function bankProjection(a, meta = {}) {
    const {rows,defer} = a.withdrawal;
    const catalog = meta.catalog || {};
    const stack = new Set(catalog.stackable);
    const carried = new Set(a.bag.filter(Boolean).map(row=>row[0]));
    const before = a.bag.filter(Boolean).length;
    const stock = new Map(a.bank.map(([id,,count])=>[id,count]));
    let after = before, error = '';
    if (!a.managed || !a.ready[2]) error = 'Bank reading unavailable.';
    else if (defer && !meta.canQueueAtBank) error = 'Waiting for a bank is unavailable.';
    else if (!a.ready[1] && !defer) error = 'A live backpack reading is required.';
    const choices = [...rows.values()].map(row=>{
        const {id,count,quantity,noted,name} = row;
        const note = catalog.notes?.[id];
        const stackable = noted || stack.has(id);
        const valid = Number.isSafeInteger(quantity) && quantity > 0 && quantity <= Math.min(count,2147483646);
        if (stock.get(id) !== count) error ||= name+' stock changed. Remove and reselect it.';
        else if (!valid) error ||= 'Enter a whole quantity from 1 to '+fmt(Math.min(count,2147483646))+' for '+name+'.';
        else if (noted && !note) error ||= name+' cannot be noted.';
        const slots = stackable ? Number(!carried.has(noted ? note : id)) : valid ? quantity : 0;
        after += slots;
        return {...row,slots,valid,stackable,note};
    });
    for (const row of choices) {
        const room = 28 - after + row.slots;
        row.fill = !a.ready[1] ? 0 : Math.min(row.count,2147483646,
            row.stackable ? (room >= row.slots ? row.count : 0) : Math.max(0,room));
    }
    if (!defer && after > 28) error ||= 'Not enough space. Free '+(after-28)+' more backpack slot'+(after===29?'':'s')+'.';
    return {choices,before,after,error};
}

export function quantityButtons(max, fill, quantity, prefix) {
    const amount = (n,label) => btn(prefix+n,label,'',pressed(quantity===n));
    return [1,5,10,50].filter(n=>n<=max).map(n=>amount(n,String(n))).join('')+
        amount(max,'All')+(max>1?amount(max-1,'All but one'):'')+
        (fill>0?amount(fill,'Fill'):'');
}

export function bankDock(a) {
    const {rows,hidden,limit} = a.withdrawal;
    return '<div class="bank-dock"><span>'+(rows.size ? rows.size+' selected' : 'Select items to withdraw')+
        (limit?' · 28 item limit':'')+'</span>'+
        (rows.size?btn('bank-toggle',hidden?'View selection':'Hide selection','','aria-controls="withdrawal" aria-expanded="'+!hidden+'"'):'')+'</div>';
}

export function withdrawalPanel(a,meta) {
    const {defer,review,limit} = a.withdrawal;
    const {choices,before,after,error} = bankProjection(a,meta);
    const disabled = error || !choices.length ? 'disabled' : '';
    const rows = choices.map(({id,name,count,quantity,noted,note,fill,valid})=>{
        const label = esc(name);
        const info = '<div class="withdraw-name">'+thing(id)+'<div><strong>'+label+(review&&noted?' (noted)':'')+
            '</strong><small>'+fmt(count)+' in bank'+(review&&valid?' → '+fmt(count-quantity):'')+'</small></div></div>';
        if (review) return '<div class="withdraw-line">'+info+'<b>× '+fmt(quantity)+'</b></div>';
        return '<div class="withdraw-choice"><div class="withdraw-line">'+info+
            '<label>Qty <input type="number" id="bank-qty-'+id+'" data-bank-qty="'+id+'" aria-label="Quantity for '+label+
            '" aria-invalid="'+!valid+'" value="'+(quantity??'')+'" min="1" max="'+Math.min(count,2147483646)+'" step="1" inputmode="numeric"></label>'+
            btn('bank-remove:'+id,ui('x',14),'','aria-label="Remove '+label+'"')+'</div>'+
            '<div class="item-quantities">'+quantityButtons(count,fill,quantity,'bank-amount:'+id+':')+'</div>'+
            '<div class="withdraw-line">'+(note?'<label><input type="checkbox" id="bank-note-'+id+'" data-bank-note="'+id+'" '+(noted?'checked':'')+'> As notes</label>':'')+
            btn('bank-stock:'+id,'Find across fleet','bank-stock','aria-label="Find '+label+' across fleet"')+'</div></div>';
    }).join('');
    return '<div class="withdraw-line"><div><h3 id="withdraw-title">'+(review?'Review withdrawal':'Bank withdrawal')+
        '</h3><small>'+esc(a.name)+' · '+choices.length+' selected</small></div><span class="spacer"></span>'+
        (review?'':btn('bank-clear','Clear'))+btn('bank-hide',ui('x',16),'','aria-label="Hide selection"')+'</div>'+
        '<div class="withdraw-list">'+rows+'</div>'+
        (review?'<small>'+(defer?'Wait for next bank visit. ':'')+'One bank command. Completed withdrawals remain applied if a later item fails.</small>':
        meta.canQueueAtBank?'<label><input type="checkbox" id="bank-defer" '+(defer?'checked':'')+'> Wait for next bank visit</label>':'')+
        (limit?'<small>Choose up to 28 distinct items.</small>':'')+
        '<div class="withdraw-error" role="status">'+esc(error)+'</div>'+
        '<div class="withdraw-foot"><small>'+(defer?'Space checked at bank':a.ready[1]?'Backpack '+before+'/28 → <b>'+after+'/28</b>':'Backpack unavailable')+'</small>'+
        '<div class="item-buttons">'+(review?btn('bank-edit','Edit')+btn('bank-stage','Add to tray','',disabled)+btn('bank-send','Send · 1 action','primary',disabled):
        btn('bank-review','Withdraw '+choices.length+' selected','primary',disabled))+'</div></div>';
}
