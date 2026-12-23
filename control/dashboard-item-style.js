export const itemStyle = /* css */ `
:host{--paper:#1b2222;--line:#35403f;--muted:#a7b6b3;--green:#8edbb3;--gold:#edc485;--amber:#ffad96;--field:#232c2c;--deep:#121818;color:#edf1ec;background:#121718;font-family:Inter,"Segoe UI",system-ui,sans-serif;color-scheme:dark;font-size:14px}
.item-art{display:inline-grid;place-items:center;color:var(--gold);image-rendering:pixelated}
.item-art>*{grid-area:1/1}
.item-art canvas,.item-art img{display:block;width:100%;height:100%;min-width:0;min-height:0}
[hidden]{display:none!important}*{box-sizing:border-box}#app,h1,h2,h3,p{margin:0}#app{padding-bottom:94px}button,input,select{color:inherit;font:inherit;background:var(--field);border:1px solid var(--line);border-radius:8px;padding:9px 12px;min-width:0}button,select{cursor:pointer}button{font-weight:550;display:inline-flex;align-items:center;justify-content:center;gap:7px;line-height:1.25}button:hover:not(:disabled),select:hover{background:#303b3a;border-color:#59716a}button:disabled{opacity:.42;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid var(--gold);outline-offset:2px}input{background:var(--deep)}svg,.item-art{flex:none;vertical-align:middle;pointer-events:none}h1{font-size:26px;letter-spacing:-.04em}h2{font-size:16px;letter-spacing:-.015em}h3{font-size:14px}p{line-height:1.5}small,.muted{color:var(--muted);font-size:12px;line-height:1.5}small{display:block}strong,b{font-weight:650}.gold{color:var(--gold)}.green{color:var(--green)}.warn{color:var(--amber)}.num{font-variant-numeric:tabular-nums}
.flex,.spread,.brand,header,nav,.row,.tabs{display:flex;align-items:center;gap:10px}.spread{justify-content:space-between}.wrap{flex-wrap:wrap}.grow{flex:1;min-width:0}.stack{display:grid;gap:13px;min-width:0;align-content:start}.gap{gap:6px}.full{width:100%}.plain,.tabs button,nav button{background:none;border-color:transparent;color:var(--muted)}.plain{padding:6px 8px}.tiny{font-size:12px;padding:6px 9px}.main{background:var(--gold);border-color:var(--gold);color:#281e10;font-weight:700}.main:hover:not(:disabled){background:#ffda9e;border-color:#ffe7c2}.soft{background:#25352e;border-color:#415f50;color:#afe4c6}.danger{color:#f6b19a}.active{color:var(--gold);background:#37332a;border-color:#786140}header{background:#171d1d;border-bottom:1px solid var(--line);min-height:70px;gap:32px;padding:12px clamp(15px,2.4vw,42px)}.brand{font-size:21px;letter-spacing:-.5px;white-space:nowrap}nav button,.tabs button{border:0;border-radius:0;padding:10px 9px;font-weight:550}nav .active,.tabs .active{box-shadow:inset 0 -2px var(--gold);color:var(--gold)}.badge{font-size:12px;padding:5px 9px;border-radius:6px;color:var(--gold);background:#302d25;border:1px solid #524934;white-space:nowrap}
main,.traybody{max-width:1680px;margin:auto;padding:0 clamp(15px,2.4vw,42px)}.heading{margin:20px 0 17px}.heading p{color:var(--muted);font-size:13px}.dot{width:7px;height:7px;border-radius:50%;background:var(--green);display:inline-block}.dot.paused{background:var(--gold)}.board{display:grid;grid-template-columns:minmax(188px,.86fr) minmax(246px,1.1fr) minmax(358px,2fr) minmax(255px,1.19fr);gap:14px;align-items:start}.panel{background:var(--paper);border:1px solid var(--line);border-radius:14px;min-width:0;overflow:hidden}.pad,.head{padding:16px}.head{border-bottom:1px solid var(--line);min-height:56px}.head h2,.section{display:flex;align-items:center;gap:8px}.head small{margin-top:3px}.rail button{border:0;border-radius:0;background:none;display:flex;justify-content:flex-start;text-align:left;width:100%;padding:12px 14px;gap:10px;border-top:1px solid #303939;font-size:13px}.rail .head{border:none}.rail .selected,.picked{background:linear-gradient(90deg,#373429,#282e27);box-shadow:inset 3px 0 var(--gold)}.rail .selected b{color:var(--gold)}.rail small{margin-top:2px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-weight:400}.rail .skill{background:#111919;border:1px solid var(--line);border-radius:8px;width:31px;height:31px;display:grid;place-items:center}.tabs{padding:0 12px;gap:7px;min-height:55px;border-bottom:1px solid var(--line)}.tabs button{font-size:13px;padding:16px 4px;display:flex;gap:5px}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.bank{grid-template-columns:repeat(7,minmax(0,1fr))}.slot{position:relative;display:grid;place-items:center;padding:0;border:1px solid #3a4441;background:#252e2d;height:clamp(46px,3.7vw,59px);border-radius:7px;min-width:0}.blank{background:#171e1e;border:1px solid #2b3433}.slot .item-art{image-rendering:pixelated;width:34px;height:34px}.slot.selected{background:#41382a;border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset}.slot.checked{border-color:var(--green);background:#243d32}.qty{position:absolute;top:1px;left:3px;font-size:11px;font-weight:750;color:#ffe18f;text-shadow:0 1px 2px #000,1px 1px #000;line-height:1.1;pointer-events:none}.fav{position:absolute;right:3px;bottom:1px;font-size:10px;line-height:1.2;color:var(--gold)}.bar{height:4px;background:#353e3c;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:var(--green)}.foot{padding:12px 15px;border-top:1px solid var(--line)}.bankbody{max-height:clamp(360px,47vh,590px);overflow:auto;scrollbar-width:thin;scrollbar-color:#495955 transparent;padding:2px}.search{position:relative}.search input{width:100%;padding-left:32px;font-size:13px}.search svg{position:absolute;top:11px;left:10px;color:var(--muted)}.tools select{font-size:12px;max-width:50%;padding:7px}.icon{padding:8px}.preview{display:grid;place-items:center;height:100px;background:radial-gradient(ellipse,#394036,#18201f);border-radius:10px;border:1px solid #3b4742;position:relative}.preview .item-art{width:72px;height:72px;image-rendering:pixelated}.preview button{position:absolute;right:7px;top:7px;font-size:20px}.name{font-size:20px;letter-spacing:-.03em}.line{border-bottom:1px solid var(--line);padding-bottom:12px}.segment{display:flex;gap:5px}.segment button{padding:8px 3px;flex:1;font-size:12px}.sm{font-size:13px}.check{display:flex;align-items:center;gap:7px;font-size:13px;cursor:pointer}input[type=checkbox]{accent-color:var(--gold);width:16px;height:16px;margin:0}.note{padding:10px 12px;border-radius:8px;background:#14201c;color:#b6dfc8;font-size:12px;line-height:1.55}.note.warn{background:#34271f;color:var(--amber)}.empty{font-size:13px;color:var(--muted);padding:24px 8px;text-align:center}.row{padding:10px 0;border-bottom:1px solid #313c3a}.row:last-child{border-bottom:0}.listitem{border:none;border-radius:5px;font-size:13px;text-align:left;width:100%;background:transparent;justify-content:flex-start;padding:6px 8px}.listitem.selected{background:#383427;color:var(--gold)}.gear{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.gear .slot{height:62px;padding-bottom:12px}.gear .slot small{position:absolute;bottom:2px;font-size:10px}.tray{position:fixed;z-index:4;bottom:0;left:0;right:0;background:#192121;border-top:1px solid #46534f;box-shadow:0 -8px 30px #0002}.traybody{min-height:72px;padding-block:10px}.tray b{font-size:15px}.count{padding:3px 8px;border-radius:6px;background:#37433d;font-size:12px;color:#d1e1d7}.stock{display:grid;grid-template-columns:245px minmax(0,1fr);gap:16px;align-items:start}.total{font-size:26px;font-weight:650;letter-spacing:-.04em}.scroll{overflow:auto}.itemslist{max-height:520px;overflow:auto}table{width:100%;border-collapse:collapse;text-align:right;font-variant-numeric:tabular-nums;font-size:13px}td,th{padding:14px 12px;border-bottom:1px solid var(--line);white-space:nowrap}th{font-size:11px;letter-spacing:.06em;color:var(--muted);background:#171e1e;text-transform:uppercase}td:first-child,th:first-child{text-align:left}td button{padding:2px 0!important;font-size:13px;color:inherit!important}td small{font-size:11px}dialog{width:min(520px,94vw);max-height:88dvh;border:1px solid #50605c;padding:0;background:var(--paper);color:inherit;border-radius:15px;box-shadow:0 24px 90px #0009}dialog::backdrop{background:#050909bd}dialog .head{position:sticky;top:0;background:var(--paper);z-index:1}dialog .pad{padding:20px}.toast{position:fixed;bottom:89px;left:50%;transform:translateX(-50%);max-width:90vw;width:max-content;background:#293832;border:1px solid #576f61;color:#c7f6dd;padding:11px 17px;border-radius:10px;box-shadow:0 6px 16px #0004;z-index:6}.toast:empty{display:none}a{color:var(--gold)}.mobile{display:none}.dropzone{outline:2px dashed var(--gold);outline-offset:-4px}.caps{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.09em;font-weight:650}
@media(max-width:1190px){.board{grid-template-columns:240px 1fr 265px}.rail{display:none}.mobile{display:flex}.stock{grid-template-columns:200px minmax(0,1fr)}td,th{padding:12px 8px}.bank{grid-template-columns:repeat(6,1fr)}}
@media(max-width:970px){.board{grid-template-columns:1fr 1.5fr}.inspector{grid-column:1/-1}.inspector>.stack{grid-template-columns:1fr 1fr}.stock{grid-template-columns:1fr 1.5fr}.balances{grid-row:2;grid-column:1/-1}.itemslist{max-height:410px}header{gap:12px;flex-wrap:wrap}.badge{display:none}.tray small{display:none}}
@media(max-width:700px){header{padding:10px 14px;gap:7px}.brand{font-size:18px}nav{order:3;width:100%;justify-content:space-around}nav button{font-size:13px}.heading{margin:14px 0;align-items:flex-start}.heading h1{font-size:21px}.heading>div{flex-wrap:wrap}.heading p{font-size:12px}.heading .grow{flex:1 1 100%}.board,.stock,.inspector>.stack{display:flex;flex-direction:column}.board>.panel,.stock>.panel{width:100%}.board .rail{display:none}.board .mobile{display:flex}.mobtabs{position:sticky;top:0;z-index:2;background:#121718;padding:7px 0}.mobtabs button{flex:1}.hideMob{display:none!important}.stock .itemslist{max-height:160px}.slot{height:50px}.bank{grid-template-columns:repeat(6,1fr)}.traybody{gap:6px;min-height:66px}.traybody button{font-size:12px;padding:9px}.tray .count,.tray .wide,.wide{display:none}.tray b{font-size:13px}main{padding:0 12px}.heading .mobile{max-width:100%}.balances{order:0}.stock .send{order:1}.panel .head{padding:12px}.stock td,.stock th{padding:9px 6px;font-size:11px}.stock td button{font-size:12px}.stock .pad{padding:12px}#app{padding-bottom:90px}}
.toast{pointer-events:none} @media(max-width:700px){#app{padding-bottom:145px}} @media(min-width:971px){.balances td{padding-block:clamp(4px,calc(5.55vh - 44px),13px)}.balances th{padding-block:10px}.itemslist{max-height:clamp(300px,calc(100vh - 421px),650px)}}  .rail button small{display:block;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.rail .grow{text-align:left}.heading p{overflow-wrap:anywhere}.row{flex-wrap:wrap} .traybody{max-width:100vw} .traybody small{overflow-wrap:anywhere}.traybody button{flex-shrink:0}.bankbody{overscroll-behavior:contain}
.traybody{flex-wrap:wrap}.traybody .grow{min-width:0}
@media(max-width:520px){.traybody .grow{flex-basis:100%}.traybody button.main{flex:1}.traybody{justify-content:center}.traybody .count{display:inline-block}}
.tx{max-width:1360px;margin:auto;gap:16px}
.tx .heading{margin-bottom:0}.tx .tabs{flex-wrap:wrap;padding:0;gap:18px}.tx .tabs button{align-items:center;font-size:14px}
.tx select,.tx input:not([type=checkbox]){width:100%;min-width:0}
.tx label,.tx .flex{min-width:0}.tx label{cursor:pointer}.tx label>input[type=number],.tx label select{margin-top:5px}
.tx-direct,.tx-dist,.tx-collect,.tx-goals,.tx-strip{display:grid;grid-template-columns:1.08fr 1fr 1fr;gap:16px;min-width:0}
.tx-offer,.tx-hub{border-color:#826a45}.tx-offer .head,.tx-hub .head{background:#302d24;color:var(--gold)}
.tx-choice{display:flex;gap:5px}.tx-choice button{flex:1;padding-inline:5px}.tx-choice [aria-pressed=true]{background:#39362a;color:var(--gold)}
#tx-grid{overflow:auto;max-height:286px;display:grid;grid-template-columns:repeat(auto-fill,minmax(59px,1fr));gap:6px;padding:2px}
#tx-grid small{grid-column:1/-1}
.tx-cell{display:grid;justify-items:center;padding:5px 0;gap:2px;font-size:12px;cursor:grab}.tx-cell.chosen{border-color:var(--gold);color:var(--gold);background:#393327}
.tx-offer input{text-align:center;font-weight:650}
.tx-dist{grid-template-columns:minmax(260px,1fr) minmax(0,2fr);align-items:start}
.tx-collect{grid-template-columns:minmax(0,1.45fr) 12% minmax(0,1fr);gap:0;align-items:center}
.tx-flow{position:relative;align-self:stretch}.tx-flow svg{position:absolute;top:105px;height:calc(100% - 105px);width:100%;overflow:visible}
.tx-line{display:grid;grid-template-columns:minmax(0,1.55fr) 1fr 1fr 1fr;gap:7px;padding:12px 16px;border-top:1px solid var(--line);text-align:right;align-items:center;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.tx-line>:first-child{text-align:left}.tx input[type=checkbox]{accent-color:var(--gold);width:16px;height:16px;margin:0;flex-shrink:0}
.tx-on{background:#292b24;border-color:#6c5a3f}
.tx-goals{grid-template-columns:repeat(4,minmax(0,1fr))}
.tx-goal label{font-weight:600}.tx-goal input[type=number]{width:95px;text-align:right}.tx-goal label small{text-align:right}
.tx-strip{grid-template-columns:1.2fr 1fr 1fr .65fr auto;align-items:center}
.tx-strip .spread{flex-wrap:wrap}.tx-meter{height:7px;border-radius:8px;background:var(--line);display:flex;overflow:hidden}.tx-meter i{background:var(--green)}.tx-meter i+i{background:var(--gold)}
@media(max-width:1000px){
.tx-direct{grid-template-columns:1fr 1fr}.tx-direct>section:first-child{grid-column:1/-1}#tx-grid{max-height:150px}
.tx-collect{grid-template-columns:minmax(0,1.5fr) 6% minmax(0,1fr)}
.tx-goals{grid-template-columns:repeat(3,minmax(0,1fr))}.tx-strip{grid-template-columns:1fr 1fr}.tx-line{font-size:13px;padding:12px 8px}}
@media(max-width:780px){
.tx-dist,.tx-direct,.tx-strip{grid-template-columns:minmax(0,1fr)}.tx-collect{display:flex;flex-direction:column-reverse;gap:14px}.tx-flow{display:none}
.tx-goals{grid-template-columns:repeat(2,minmax(0,1fr))}.tx .tabs{gap:2px;justify-content:space-between}.tx .tabs button{font-size:12px;flex-direction:column;padding:10px 3px;gap:7px}
nav{gap:3px}nav button{font-size:12px;padding:10px 4px}.tx .panel{width:100%}.tx-line{grid-template-columns:1.6fr 1fr 1fr 1fr;font-size:12px;gap:5px}
.tx .traybody .grow{overflow-wrap:anywhere}}
@media(max-width:520px){.tx-goals{grid-template-columns:minmax(0,1fr)}.tx-goal{grid-template-columns:1fr auto;align-items:center;gap:8px}.tx-goal>.spread:nth-child(2),.tx-goal>.tx-meter{grid-column:1/-1}.tx-goal>.spread:last-child{grid-row:1;grid-column:2}.tx-goal .item-art{display:none}.tx-goal label{display:flex;align-items:center;gap:8px}.tx h1{font-size:21px}.tx .heading button{font-size:12px}}
header{flex-wrap:wrap;gap:14px}
nav button{display:flex;align-items:center;gap:5px;white-space:nowrap}
nav button.active{color:var(--gold);box-shadow:inset 0 -2px var(--gold)}
nav{max-width:100%;overflow-x:auto;scrollbar-width:thin}
#modal label{display:grid;gap:5px;min-width:0}
#modal #batch-item{max-width:100%}
#batch-checks p{border-top:1px solid var(--line);padding:9px 0}
@media(max-width:700px){nav{flex-wrap:wrap;justify-content:start}nav button svg{display:none}nav button{padding:6px 4px}.tx .flex.gap{flex-wrap:wrap}}

#modal{pointer-events:auto}
.tx-matrix{grid-template-columns:minmax(290px,1fr) minmax(0,2fr);align-items:start}
.tx-matrix #tx-grid{max-height:144px}
.tx-matrix .stack{min-width:0;gap:9px}
.tx-matrix .tx-offer .line{padding:0 0 8px}
.tx-matrix .panel .pad{padding:13px}
.tx-recipient{cursor:pointer;min-height:48px}
.tx-recipient:hover,.tx-recipient:focus-within{background:#34403d}
.tx .tx-recipient input[type=radio]{accent-color:var(--gold);width:16px;height:16px;margin:0;flex:none}
.tx-balances{grid-column:2/-1;display:grid;gap:7px}
.tx-values{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:center;gap:7px}
.tx-kind{grid-column:1/-1;color:var(--muted);display:flex;align-items:center;gap:6px;font-size:12px}
.tx-target{grid-template-columns:minmax(94px,1.65fr) 1fr minmax(80px,1fr) 1fr 1fr}
.tx-target input[type=number]{text-align:right;padding:7px;min-width:0}
.tx-collect{grid-template-columns:minmax(270px,1fr) 7% minmax(0,1.8fr)}
.tx-flow{transform:scaleX(-1)}
td button[data-a^="inspect-stock:"]{color:var(--gold);text-align:left;font-weight:600;padding-left:0}
td button[data-a^="inspect-stock:"]:hover{text-decoration:underline}
.tx .tray{position:sticky;bottom:0;margin-top:14px}
@media(max-width:780px){
 .tx-matrix{grid-template-columns:minmax(0,1fr)}
 .tx-collect{flex-direction:column}
 .tx-target{grid-template-columns:minmax(70px,1.4fr) .9fr minmax(48px,1fr) 1fr .85fr;gap:4px;font-size:11px;padding:9px 5px}
 .tx-target input[type=number]{padding:5px 2px}
 .tx .tx-line .flex.gap{flex-wrap:nowrap}
 .tx-matrix #tx-grid{max-height:95px}
}

.stock-actions{display:flex;gap:10px;align-items:center;justify-content:flex-end}
.stock-actions button{padding:6px 9px!important;border:1px solid #42504d;background:#232d2c;border-radius:6px}
.stock-actions button:enabled:hover{background:#354540}
.stock-actions button[data-a^="supply:"]:enabled{color:#edc485!important;border-color:#7a6543}
.tx-meeting{padding:8px 12px;border:1px solid #384442;background:#1b2423;border-radius:9px}
.tx-meeting .tx-switch{display:inline-flex;align-items:center;gap:9px;white-space:nowrap}
.tx-switch span{width:32px;padding:3px;border-radius:16px;background:#536260}
.tx-switch span:before{content:"";display:block;width:12px;height:12px;border-radius:50%;background:#edf2ef}
.tx-switch[aria-checked=true]{color:#edc485;border-color:#bd995f}
.tx-switch[aria-checked=true] span{background:#edc485}
.tx-switch[aria-checked=true] span:before{margin-left:auto;background:#272018}
.tx-meeting select{width:auto;max-width:100%}
@media(max-width:650px){
 .stock-actions{flex-direction:column;gap:5px;align-items:stretch}
 .stock-actions button{padding:5px 3px!important}
 header{gap:4px;padding:7px 9px}
 header>button{padding:6px;font-size:12px}
 nav{gap:2px}
 nav button{font-size:12px;padding-inline:3px}
 .tx .heading{gap:6px;margin-top:8px}
 .tx .heading h1{font-size:20px}
 .tx-meeting{padding:6px 8px}
 .tx-meeting small{flex-basis:125px}
}

#app[hidden],#modal[hidden]{display:none!important}#modal{width:100%;max-width:740px;margin:auto;background:var(--paper);color:inherit}#modal .head{position:sticky;top:0;background:var(--paper);z-index:1}#modal .pad{padding:20px}#modal .head h2{overflow-wrap:anywhere}#app{padding-bottom:20px}.tray{position:sticky;bottom:0;left:auto;right:auto;border-radius:10px}.traybody{padding-inline:10px}.toast{bottom:15px}

.tx-stock-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(85px,1fr));gap:5px;max-height:210px;overflow:auto}.tx-stock-cell{display:flex;flex-direction:column;font-size:11px;padding:5px;gap:3px;min-width:0;overflow-wrap:anywhere}.tx-stock-cell span{max-width:100%}
`;
