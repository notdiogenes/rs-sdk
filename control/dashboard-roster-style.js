export const rosterStyle = `:host{color-scheme:dark;--bg:#101515;--card:#1a2121;--dark:#161d1d;--raised:#222b2b;--line:#333e3d;--thin:#2a3433;--text:#edf1eb;--muted:#a2b0ae;--mint:#86d8ba;--gold:#ebc888;--faint:#80918f;--amber:#d8ab63;--r:14px;--head:66px}
*{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#455250 transparent}
#app{margin:0;background:var(--bg);color:var(--text);font:13px/1.45 FleetInter,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
h1,h2,h3,p,dl,dd{margin:0}button,input{font:inherit;color:inherit}button,a{cursor:pointer;transition:background .13s,color .13s,border-color .13s}button{background:none;border:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:0;border-radius:7px;text-align:left}button:hover{color:white;background:#ffffff0b}input:focus,button:focus-visible,a:focus-visible,summary:focus-visible,#divider:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}input[type=checkbox]{appearance:none;border:1.4px solid #60706e;border-radius:4px;height:15px;width:15px;margin:0;cursor:pointer;display:grid;place-items:center}
input[type=checkbox]:is(:checked,:indeterminate){background:var(--gold);border-color:var(--gold)}
input:checked:after{content:'';width:7px;height:4px;border:solid #25221d;border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg)}
input:indeterminate:after{content:'';width:7px;height:2px;background:#28241e}
a{color:var(--gold);text-decoration:none}a:hover{text-decoration:underline}
.ic,.graphic{flex-shrink:0;vertical-align:middle}.graphic{width:21px;height:21px;filter:drop-shadow(0 1px 1px #0006)}
.wrap{width:min(1800px,96.4%);margin-inline:auto}header{background:#161d1d;border-bottom:1px solid var(--line)}
.top,nav,.brand,#actions,.toolrow,.filters,.search,footer,.name,.job strong,.location,.meta,.identity,.tabs,.cap,.gtitle,.gsub,.proof,.stock,.head,.evtitle,.controls,.check,.result{display:flex;align-items:center}
.top{height:var(--head);gap:36px}.brand{font-weight:700;letter-spacing:-.9px;font-size:21px;gap:10px}.spacer{flex:1}
nav{height:100%;gap:10px}nav button{position:relative;color:var(--muted);padding:0 12px;height:100%;border-radius:0;font-weight:500;font-size:13px;gap:8px}nav button[aria-pressed=true]{color:var(--gold)}
nav button[aria-pressed=true]:after{position:absolute;content:'';bottom:-1px;left:6px;right:6px;height:2px;background:var(--gold)}
#actions{gap:16px}.about,.layout,.pause,.square{padding:8px 11px;font-size:12px;color:#d4dfdc}.about{color:var(--muted)}.layout,.pause,.square,.controls button{border:1px solid #3b4544;background:#212929}.layout:hover,.square:hover,.pause:hover{background:#2b3635}
#shell{display:grid;grid-template-columns:minmax(0,1fr) 20px clamp(365px,calc(var(--width,33.33%) - 7px),45%);--inset:22px;padding:var(--inset) 0;align-items:start}
#fleet,#inspector{background:var(--card);border:1px solid var(--line);border-radius:var(--r);min-width:0;overflow:hidden;box-shadow:0 6px 22px #050b0a20;container-type:inline-size}
#fleet{container-name:roster;overflow:clip}#divider{align-self:stretch;cursor:col-resize;display:flex;justify-content:center;touch-action:none;position:relative}
#divider:before{content:'';position:sticky;top:45vh;height:42px;width:4px;border-radius:5px;background:#374140}
#divider:hover:before,.drag #divider:before{background:var(--gold)}
.drag{user-select:none;cursor:col-resize}.toolrow{justify-content:space-between;gap:16px;padding:18px 20px}
h1,h2{font-size:19px;letter-spacing:-.65px;line-height:1.3}h3{font-size:15px;letter-spacing:-.4px}
.filters,.switch{background:#101616;padding:3px;border:1px solid var(--thin);border-radius:9px;gap:2px}
.filters button,.switch button{font-size:12px;padding:6px 10px;color:var(--muted);gap:6px;border-radius:6px}
.filters button span{font-size:11px;color:#95a5a1}.filters button[aria-pressed=true],.switch button[aria-pressed=true]{background:#303a39;color:#f6f6ef;box-shadow:0 1px 4px #0003}
.filters button[aria-pressed=true] span{color:var(--gold)}
.search{margin-left:auto;background:#121919;border:1px solid var(--line);border-radius:8px;padding:0 10px;height:37px;color:var(--muted);gap:8px;width:clamp(165px,27%,280px);min-width:0}
.search:focus-within{border-color:#c2a06a}.search input{border:0;outline:none;min-width:0;background:transparent;color:var(--text);width:100%;padding:0;font-size:12px}.search input::placeholder{color:#91a09e}
kbd{font:11px Inter;color:var(--muted);border:1px solid #35403f;padding:1px 5px;border-radius:4px}
.grid{display:grid;grid-template-columns:16px minmax(0,1.25fr) minmax(0,1.85fr) minmax(0,1.14fr) minmax(0,1.04fr);align-items:center;gap:clamp(12px,2cqw,28px);padding-inline:20px}
.columns{background:#151c1c;border-block:1px solid var(--line);min-height:40px}
.columns button{justify-self:start;text-transform:uppercase;letter-spacing:1px;font-size:10.5px;font-weight:700;color:var(--muted);padding:5px 0}
.columns .ic{opacity:.55}.columns .sorted,.columns button:hover{color:var(--gold)}.up svg{transform:rotate(180deg)}
.row{position:relative;min-height:clamp(70px,5.25vw,84px);border-bottom:1px solid var(--thin);cursor:pointer;padding-block:10px}
.row:hover,.log:hover,.step:hover,.grouphead:hover{background:#ffffff06}.row.chosen{background:linear-gradient(94deg,#383429,#2c2c24);box-shadow:inset 3px 0 var(--gold)}
.row.chosen .name strong{color:var(--gold)}
.name{justify-content:flex-start;text-align:left;gap:11px;min-width:0}
.name:after{content:'';position:absolute;inset:0;z-index:1}.name:focus-visible{outline:0}.name:focus-visible:after{outline:2px solid var(--gold);outline-offset:-2px}.name:hover{background:none}
.row input{position:relative;z-index:2}
.portrait{width:38px;height:38px;display:grid;place-items:end center;overflow:hidden;border:1px solid color-mix(in srgb,var(--tone) 38%, #182121);background:linear-gradient(135deg,color-mix(in srgb,var(--tone) 26%, #182121),#151b1b);border-radius:10px;flex-shrink:0}
.portrait svg{width:100%;height:100%}.name strong,.job strong,.gtitle strong,.step strong{letter-spacing:-.2px;font-size:13px}
.state{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--mint)}.name .state{display:flex;margin-top:3px}.state i{width:6px;height:6px;border-radius:50%;background:currentColor}.paused,.Paused{color:var(--gold)}
.job strong{gap:6px}.job .graphic{width:17px;height:17px}small{font-size:12px;display:block;color:var(--muted);line-height:1.45}
.job small,.name small,.log small,.step small{margin-top:3px}
.progress,.location{font-size:12px}.progress{color:#dbe4e0;max-width:210px}
.location{gap:5px;color:#bac6c2}.location svg{color:#8da19c}
.meter{display:block;height:5px;width:100%;border-radius:10px;background:#394644;overflow:hidden;margin-top:8px}.meter i{display:block;height:100%;background:#81c7b0;border-radius:inherit}
.hold .meter i,.meter.hold i{background:#dcba7f}
footer{padding:11px 15px 11px 20px;color:var(--muted);gap:8px;font-size:12px;min-height:50px}footer>:first-child{margin-right:auto}footer button,.cap button,.proof button{padding:5px 6px;color:var(--gold);font-size:12px}footer.selected{background:#322f25;color:var(--gold)}
.compact .row{min-height:55px;padding-block:7px}.compact .row .portrait{width:30px;height:30px}.compact .row small{display:none}
#inspector{position:sticky;top:14px;overscroll-behavior-y:contain;display:flex;flex-direction:column;container-name:inspect}
#identity{flex:none;background:var(--card);border-bottom:1px solid var(--line);z-index:2}.identity{padding:18px 18px 14px;gap:12px}.identity .portrait{width:46px;height:46px}.meta{gap:7px;font-size:12px;color:var(--muted);margin-top:4px}.meta .state{font-size:12px}.pause{margin-left:auto}
.tabs{padding-inline:12px;gap:2px;justify-content:space-between}.tabs button{border-radius:5px 5px 0 0;font-size:12px;flex:auto;height:40px;gap:6px;color:var(--muted);position:relative}.tabs button[aria-pressed=true]{color:var(--gold);box-shadow:0 2px var(--gold)}
#content{overflow:auto;padding:0 15px 16px;overflow-anchor:none;overscroll-behavior:contain;scrollbar-gutter:stable}
.cap{justify-content:space-between;padding:16px 2px 13px}.cap button{padding-right:0}
.group{border:1px solid var(--line);border-radius:10px;background:#171e1e;overflow:hidden}.group+.group{margin-top:9px}.group.live{border-color:#425754}
.grouphead{width:100%;padding:12px;gap:11px;justify-content:flex-start}.badge{flex:none;background:#273439;border:1px solid #344b50;border-radius:8px;width:34px;height:34px;display:grid;place-items:center}
.badge.hat{background:#2b2b40;border-color:#423e60}.badge.mask{background:#352b38;border-color:#49394c}.badge.tree,.badge.fish{background:#22382f}
.gtext,.steptext{flex:1;min-width:0}.gtitle,.gsub{justify-content:space-between;gap:5px}
.gtitle strong{font-size:13.5px}.gsub{font-size:11.5px;color:var(--muted);margin-top:4px}.gsub b{color:var(--mint);font-size:11.5px}
.tag{font-size:11px;font-weight:500;color:var(--muted);display:inline-flex;align-items:center;gap:3px;flex:none}
.tag.Complete,.tag.Running{color:var(--mint)}.tag.Running,.tag.Paused,.tag.Next{background:#203c33;border-radius:5px;padding:2px 6px;font-size:10.5px}
.tag.Paused{background:#393326;color:var(--gold)}.tag.Next{background:#273842;color:#a8cdf2}.tag.Complete svg{stroke-width:2.8}
.grouphead>.ic,.step>.ic{color:#92a29e;transition:transform .15s}.open .grouphead>.ic{transform:rotate(180deg)}.opened .step>.ic{transform:rotate(90deg);color:var(--gold)}
.branch{padding:0 9px 8px 12px}
.leaf{display:flex;position:relative;gap:10px;padding-left:8px}.leaf:before{content:'';width:1px;position:absolute;top:0;bottom:0;left:16px;background:#3c504b}
.leaf:first-child:before{top:24px}.leaf:last-child:before{bottom:auto;height:26px}.leaf:only-child:before{display:none}
.node{margin:18px 0 0;display:grid;place-items:center;border-radius:50%;width:17px;height:17px;background:#1c2424;color:#a1afa9;box-shadow:0 0 0 3px #171e1e;position:relative;border:1px solid #475753;flex:none}
.Complete .node{background:#224038;color:#90dec1;border-color:#3b6657}.Complete .node svg{stroke-width:3}
.Running .node,.Paused .node{background:#2a403c;border-color:var(--mint)}.Running .node:after,.Paused .node:after{content:'';width:7px;height:7px;background:var(--mint);border-radius:50%}
.Paused .node{border-color:var(--gold)}.Paused .node:after{background:var(--gold)}
.box{flex:1;min-width:0;border:1px solid transparent;border-radius:8px}.leaf+.leaf:not(.opened) .box{border-top-color:var(--thin);border-top-left-radius:0;border-top-right-radius:0}
.step{width:100%;min-height:51px;gap:9px;padding:7px 7px 7px 8px}
.step small{font-size:11.5px;margin-top:1px}.step strong{font-size:12.5px;display:block}.step .graphic{width:20px;height:20px}
.opened .box{background:#29281f;border-color:#65563a;overflow:hidden}.opened .step{background:#393326;color:#f4d69c;border-radius:0}.opened .step small{color:#cabd9e}
.explain{padding:11px 13px 9px;color:#dcded5;font-size:12px;line-height:1.6}.explain>b{color:#f4e1ba}.explain p{margin:3px 0 0}
.proof{margin-top:8px;justify-content:space-between;gap:4px;flex-wrap:wrap}.proof small{font-size:10.5px;color:#b9b7a6}.proof button{padding:2px 0;font-size:11.5px}
dl{margin-top:9px}dl div{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px solid #ffffff13}dt{color:#bec1b2}dd{font-weight:700;text-align:right}
.switch{display:flex;margin-bottom:9px;background:#1d1d18;border-color:#464232}.switch button{flex:1;text-align:center;font-size:11px;padding:5px 2px}.switch button[aria-pressed=true]{background:#54472f;color:#ffe4ac}
table{width:100%;border-collapse:collapse;font-size:11.5px;margin:8px 0}th,td{text-align:right;padding:4px 3px}th:first-child,td:first-child{text-align:left}th{font-size:10.5px;color:#bdbcae;font-weight:400}td{border-top:1px solid #ffffff12}
td .graphic{width:15px;height:15px;margin-right:6px}.winner{background:#304435;color:#a0e7cb;font-weight:bold}.result{gap:5px;color:#a0e7cb;font-size:11.5px}.formula{font-size:11px;margin:6px 0}.formula summary{color:var(--gold);cursor:pointer}
.slider{display:grid;grid-template-columns:1fr auto;margin-top:10px;gap:4px;color:var(--muted)}output{color:var(--gold)}input[type=range]{accent-color:var(--gold);width:100%;grid-column:1/-1;cursor:pointer}
#content .search{width:100%;margin-bottom:12px}.stock{gap:12px;padding:14px 6px;border-bottom:1px solid var(--line)}.stock b{margin-left:auto;color:var(--gold)}
.log{width:100%;display:grid;grid-template-columns:40px 1fr 1.35fr .55fr 16px;border-radius:0;padding:16px 20px;border-top:1px solid var(--line);gap:12px}.log>span:nth-child(3){color:#c7d1cf}.log.supplies b{color:var(--gold);text-align:right}
.empty{display:grid;text-align:center;justify-items:center;gap:12px;padding:40px 0;color:var(--muted)}.empty button{color:var(--gold)}
dialog{overscroll-behavior:contain;width:min(410px,94%);background:#1c2524;border:1px solid #46534e;border-radius:15px;box-shadow:0 18px 90px #0007;padding:21px;color:var(--text)}
dialog::backdrop{background:#060c0bb0;backdrop-filter:blur(3px)}.head{justify-content:space-between;margin-bottom:14px}
.square{padding:7px}.controls{margin-top:14px;justify-content:space-between}.controls button,.primary{padding:9px 12px;font-size:12px}.primary,.controls .primary{background:var(--gold);color:#332712;font-weight:bold}.primary:hover{background:#ffdd9c;color:#171511}
dialog p{line-height:1.6;color:#c5ceca;margin:8px 0}.evtitle,.check{gap:9px}.check{border-block:1px solid var(--line);padding:16px 0;margin-top:18px}.sources{margin:14px 0}.sources a{padding:10px 0;border-top:1px solid var(--line);display:flex;justify-content:space-between}
#toast{position:fixed;bottom:28px;left:50%;transform:translate(-50%,10px);background:#323e3b;border:1px solid #56665e;border-radius:9px;padding:10px 15px;opacity:0;pointer-events:none;transition:.2s;z-index:7;white-space:nowrap}
#toast.show{opacity:1;transform:translate(-50%,0)}.back{display:none}
@container roster (max-width:870px){
.grid{grid-template-columns:16px minmax(145px,1.18fr) minmax(0,1.65fr) minmax(106px,1fr) minmax(96px,.9fr);gap:13px;padding-inline:15px}
.name{gap:8px}.name .portrait{width:33px;height:33px}.name strong,.job strong{font-size:12.5px}
.job small,.location,.progress{font-size:11.5px}.toolrow{padding:15px;gap:12px}.filters button{padding:6px 8px}
}
@container roster (max-width:745px){
.grid{grid-template-columns:16px minmax(140px,1.12fr) minmax(0,1.6fr) minmax(116px,1fr)}
.grid>:nth-child(5){display:none}.search{width:165px}.filters button{padding:6px 7px}
}
@container roster (max-width:595px){
.toolrow{flex-wrap:wrap;gap:10px}.filters{order:3;width:100%}.filters button{flex:1}.search{width:52%}
.grid{grid-template-columns:16px minmax(126px,1fr) minmax(0,1.28fr);gap:10px;padding-inline:13px}
.grid>:nth-child(4){display:none}.name .portrait{width:30px;height:30px}.log{grid-template-columns:35px 1fr 1fr 14px;gap:8px;padding:12px}
.log .state{display:none}.log.supplies{grid-template-columns:23px 1fr 1fr auto 14px}
}
@container roster (max-width:465px){
.name strong,.job strong{font-size:12px}.name{gap:7px}.name .portrait{width:30px;height:30px}
.grid{grid-template-columns:15px minmax(0,1fr) auto;gap:6px 12px}.row{padding-block:14px}.row input{grid-row:1 / 3}.name{grid-column:2;grid-row:1}
.name>span:last-child{display:flex;flex-wrap:wrap;gap:0 8px;align-items:center}.name .state{margin-top:0;font-size:10px}
.job{grid-column:2;grid-row:2}.job .graphic,.columns button:nth-child(3){display:none}.job strong{font-weight:500;color:#c4cfcb}
.job small{display:none}.row .progress{display:block;grid-column:3;grid-row:1 / 3;font-size:10.5px;width:92px}
.columns button:nth-child(4){display:flex}.columns{grid-template-columns:15px 1fr 92px}
footer{flex-wrap:wrap;gap:4px;padding:9px 11px}footer button,footer{font-size:11px}
.log{font-size:12px}.log small{font-size:11px}.log.supplies{grid-template-columns:20px 1.1fr 1fr auto}.log.supplies>.ic{display:none}
}
@container inspect (max-width:450px){
.tabs button{font-size:11.5px;gap:4px}.tabs{padding-inline:8px}.identity{padding:15px 14px 11px}.tabs .ic{width:14px}
#content{padding-inline:11px}.grouphead{gap:8px;padding:10px}.branch{padding-left:8px;padding-right:6px}.leaf{gap:7px}
.step{gap:7px;padding-inline:6px}.step strong{font-size:12px}.gtitle strong{font-size:13px}.step small,.gsub{font-size:11px}
.explain{padding:10px}.cap{padding-block:11px}.badge{width:30px;height:30px}.gtitle{flex-wrap:wrap}
}
@container inspect (max-width:399px){
.tabs .ic{display:none}.tabs button{font-size:11.5px}.grouphead{gap:7px}.step{gap:5px}.step .graphic{width:17px;height:17px}
td .graphic{display:none}.step .tag{font-size:10px;padding:2px 4px}.explain{font-size:11.5px}.gtitle strong{font-size:12px}.step strong{font-size:11.5px}
.gsub{font-size:10.5px}.branch{padding-left:5px}.identity .portrait{width:38px;height:38px}
}
@container inspect (max-width:340px){
.identity{gap:6px;padding-inline:7px}.identity h2{font-size:16px}.identity .portrait,.badge{display:none}.pause{padding:8px}.gsub{flex-wrap:wrap}.explain{padding:8px}.step .tag{display:none}
th,td{font-size:10px;padding-inline:1px}.switch button{font-size:10px}.tabs button{font-size:10.5px}.meta,.state{font-size:10px}.leaf{gap:4px}
}
@media(min-width:881px) and (max-width:1100px){#shell{grid-template-columns:minmax(0,1fr) 16px clamp(340px,calc(var(--width) - 5px),45%)}.top{gap:19px}nav{gap:2px}#actions{gap:6px}.wrap{width:97%}}
@media(max-width:880px){
:host{--head:auto}.wrap{width:96%}.top{justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:12px}.brand{font-size:19px;gap:7px}.brand svg{width:29px;height:29px}.spacer,#divider,.wide{display:none}#actions{gap:5px}.about,.layout{padding:7px}.about{font-size:11px}nav{order:3;width:100%;height:42px;gap:0}nav button{flex:1;padding:0;font-size:12px}
#shell{display:block;padding:12px 0}#inspector{display:none;position:fixed;inset:0;border:none;border-radius:0;max-height:none;z-index:4}
.inspect #inspector{display:flex}.back{display:flex;min-width:40px;min-height:40px}#content{flex:1;padding-bottom:max(20px,env(safe-area-inset-bottom))}.step{min-height:55px}.identity{padding-top:max(15px,env(safe-area-inset-top))}.leaf .node{margin-top:20px}.tabs button{height:44px}
}
@media(max-width:520px){.wrap{width:95%}.layout span,.layout svg:last-child{display:none}.top{gap:3px}.layout{padding:6px}.about{font-size:10px;gap:4px}.brand{font-size:17px}.about span{max-width:102px}.meta{gap:4px}.identity{gap:8px}#content{padding-inline:9px}#toast{font-size:11px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
@media(max-width:880px){
 .row{padding-right:28px}
 .row:after{content:'';width:6px;height:6px;border:solid var(--muted);border-width:1.5px 1.5px 0 0;transform:rotate(45deg);position:absolute;right:13px;pointer-events:none}
 .row.chosen:after{border-color:var(--gold)}
 .columns{padding-right:28px}
 .name strong{overflow-wrap:anywhere}
 .row input{box-shadow:0 0 0 6px transparent}
}
@container roster (max-width:465px){.row .progress{width:86px}.columns{grid-template-columns:15px 1fr 86px}}
@media(max-width:355px){.name .portrait{display:none}.row .progress{width:82px}.row .name>span:last-child{display:grid;gap:3px}.filters button{padding:6px 4px}.about span{display:none}}
@media(min-width:881px) and (max-height:820px){
 .identity{padding-block:12px 8px}.identity .portrait{width:38px;height:38px}.tabs button{height:35px}.cap{padding-block:9px}.grouphead{padding-block:9px}
 .step{min-height:46px;padding-block:5px}.leaf .node{margin-top:15px}.explain{padding-block:8px}.group+.group{margin-top:7px}
}
@container inspect (max-width:340px){.branch{padding-inline:4px}.step{padding-inline:4px}.identity .portrait{display:none}.gtitle{row-gap:2px}.explain .switch button{line-height:1.2}}
@container roster (min-width:871px){.grid{grid-template-columns:16px minmax(152px,1.25fr) minmax(0,1.85fr) minmax(0,1.14fr) minmax(0,1.04fr)}}
@media(min-width:1500px){.name strong,.job strong,.gtitle strong{font-size:14px}.step strong{font-size:13px}.step small,.gsub{font-size:12px}.explain{font-size:13px}.step{min-height:55px}.leaf .node{margin-top:20px}}
.sr{clip-path:inset(50%);width:1px;height:1px;position:absolute;overflow:hidden;white-space:nowrap}

/* Keep the map outside the inspector scroll area. */
/* Subtract the header, its bottom border and both shell insets. */
#inspector{height:calc(100dvh - var(--head) - 1px - 2 * var(--inset));min-height:0}
#content{flex:1 1 auto;min-height:0}
.identity{padding-block:13px 10px}.identity .portrait{width:40px;height:40px}
.meta{font-size:11px}.meta .state{font-size:11px}
.mapbox{position:relative;isolation:isolate;margin:0 13px 4px;height:clamp(105px,16.7dvh,205px);overflow:hidden;border-radius:9px;border:1px solid #536257;background:#283746}
.viewport,.land,.sheet{position:absolute;inset:0}.viewport{touch-action:none;cursor:grab;user-select:none;overflow:hidden}.viewport:focus-visible{outline:2px solid var(--gold);outline-offset:-3px}
.viewport.panning{cursor:grabbing}
.sheet{background-size:100% 100%;image-rendering:pixelated;pointer-events:none;filter:brightness(.87) saturate(.88)}
.maptag,.mapkeys .square{background:rgba(12,20,20,.91);color:#f3eee0;border:1px solid #ffffff35;box-shadow:0 2px 7px #0c110f55}
.maptag{position:absolute;display:flex;align-items:center;gap:6px;left:8px;bottom:8px;padding:5px 8px;font-size:11px;border-radius:6px;pointer-events:none}
.maptag span:empty{display:none}.maptag .ic{color:var(--gold)}.maptag span{font-size:10.5px;color:#d5dcd8;border-left:1px solid #ffffff45;padding-left:7px;margin-left:2px}
.mapkeys{position:absolute;right:7px;top:7px;display:grid;gap:4px;grid-template-columns:repeat(2,30px)}
.mapkeys .square{padding:0;width:30px;height:30px;border-radius:6px}
.mapkeys .square:hover{background:#303e37;color:var(--gold)}.mapkeys .square:disabled{opacity:.58;cursor:default}
.pinpoint{position:absolute;transform:translate(-50%,-50%);z-index:1;width:20px;height:20px;border-radius:50%}
.pinpoint:after{content:'';width:9px;height:9px;border-radius:50%;background:var(--pin);border:2px solid #161918;box-shadow:0 0 0 1px white,0 1px 6px #000b}
.pinpoint:hover:after,.pinFocus:after{width:11px;height:11px;border-color:#1d211c;box-shadow:0 0 0 2px white,0 0 0 6px #111c,0 0 0 8px #ffc44d88}
.pinFocus{z-index:2}.pinpoint:focus-visible{outline-offset:4px}
.sprite{display:block;flex:none;background-repeat:no-repeat;image-rendering:pixelated;pointer-events:none;aspect-ratio:1;width:100%}
.tabs{height:44px;padding-inline:9px;gap:1px}
.tabs button{height:100%;gap:5px;font-size:12px;white-space:nowrap}.tabs .sidepic{width:19px}
.log .thing{width:32px}
.gamepane{display:flex;align-items:center;flex-direction:column;gap:11px;padding-bottom:2px}
.gamepane #items{width:100%;display:flex;justify-content:center;align-items:flex-start}
.gamepane button{touch-action:manipulation}
#readout{padding:10px 12px;border-radius:9px;background:#141c1b;border:1px solid #384340;width:100%}
#readout:empty{display:none}.picked{display:flex;align-items:center;gap:10px;min-height:35px}.picked .sprite{width:32px}
.picked div{flex:1;min-width:0}.picked strong{font-size:13px;display:block}.picked small{font-size:11.5px;color:#9fb1ad}
.picked b{color:var(--gold);font-size:12px}.xpnext{display:flex;flex-direction:column;gap:6px}.xpnext small{font-size:11.5px}
.rpg,.vault{background-color:#51483e;background-size:100% 100%;border:2px solid #2c241b;position:relative;box-shadow:0 0 0 1px #766752,0 3px 10px #0003,inset 0 0 14px #22181170;border-radius:6px;image-rendering:pixelated}
.rpg button,.vault button{border-radius:2px;display:block;padding:0;position:relative;outline-offset:-2px;isolation:isolate}
.rpg button:after,.vault button:after{content:'';position:absolute;inset:0;border-radius:2px;pointer-events:none}
.rpg button:hover:after,.vault button:hover:after{background:#ffefb11a;box-shadow:inset 0 0 0 1px #f7d89399}
.rpg button[aria-pressed=true]:after,.vault button[aria-pressed=true]:after{box-shadow:inset 0 0 0 2px #ffd07b,0 0 7px #2c1a0b99;background:#ffce6c12}
.rpg button:focus-visible,.vault button:focus-visible{outline:2px solid #bcfff0;outline-offset:-2px;z-index:2}
.wear{width:min(100%,clamp(205px,calc((100dvh - 408px) * .78),350px));aspect-ratio:190/204;background-size:100% 128%;background-position:center}
.wear .bridge,.wear .socket{position:absolute;width:18.94737%;aspect-ratio:1}
.wear .bridge{pointer-events:none}
.gearicon{position:absolute;inset:5.55%;display:grid;place-items:center}
.gearicon .worn{opacity:.66}.socket .thing,.bagitem .thing,.bankitem .thing{filter:drop-shadow(1px 2px 0 #0005)}
.baggrid{width:min(100%,clamp(204px,calc((100dvh - 412px) * .604),324px));aspect-ratio:190/261;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(7,1fr);padding:0;background-size:100% 100%;container-type:inline-size}
.baggrid .bagitem{width:19%;aspect-ratio:1;position:absolute}
.bagitem:before{content:'';position:absolute;inset:3%;border-radius:4px;box-shadow:inset 0 0 0 1px #d4b78314;background:#25190614}
.bagitem .thing,.bankitem .thing{width:90%;margin:auto}
.pixels{display:inline-flex;align-items:flex-start;filter:drop-shadow(1px 1px 0 #000);height:1em;font-size:inherit}
.digit{display:block;height:1em;width:.625em;background-size:3200% 1777.77778%;background-position:calc(100% * var(--d) * 20 / 310) calc(100% * var(--row) * 20 / 302);image-rendering:pixelated;filter:brightness(0) saturate(100%) invert(92%) sepia(89%) saturate(1549%) hue-rotate(354deg) brightness(111%)}
.qty{position:absolute;left:1px;top:0;pointer-events:none;font-size:13px;line-height:1;white-space:nowrap}
.banktools{display:flex;align-items:center;gap:7px;margin-bottom:11px}.banktools .layout{height:36px;white-space:nowrap;min-width:92px}
#content .banktools .search{margin-bottom:0;flex:1}
.vault{width:100%;display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px 6px;padding:10px 7px;background-size:88px 60px;box-shadow:inset 0 1px #ac9478,inset 0 0 0 3px #4d3d2a,0 0 0 1px #8a7659}
.bankitem{aspect-ratio:1;min-width:0}
.p2 #readout{position:sticky;bottom:0;z-index:4;box-shadow:0 0 0 5px var(--card)}

.skillgrid{width:min(100%,clamp(251px,calc((100dvh - 450px) * .744),375px));display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:3px;container-type:inline-size}
.skillcell,.totalstat{aspect-ratio:63/32;min-width:0;position:relative;overflow:hidden}
.slab{position:absolute;inset:0;display:flex;pointer-events:none}
.slab .frameart:first-child{width:47.619%;height:100%}
.slab .frameart:last-child{width:52.381%;height:100%}
.skillcell .statpic,.skillcell .statpic2{position:absolute;width:39.68%;top:12%;left:5%}
.currentNum,.baseNum{position:absolute;line-height:1;font-size:clamp(12px,5.45cqw,22px);pointer-events:none;transform:translateX(-50%)}
.currentNum{top:12%;left:62%}.baseNum{bottom:12%;left:83%}
.totalstat{font-size:clamp(10px,4cqw,14px);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ffda91;font-weight:bold;line-height:1.25;text-shadow:1px 1px #191508}.totalstat b{color:#ffed50;font-size:1.3em}
.digit{width:.6em;background-size:5333.3333% 3200%;background-position:calc(100% * var(--d) * 20 / 314) calc(100% * var(--row) * 20 / 310)}
@container inspect (max-width:435px){
 .tabs .sidepic{width:16px}.tabs button{font-size:11.5px;gap:4px}.mapbox{margin-inline:10px}
 .bankitem .qty{font-size:11px}.vault{gap:3px;padding-inline:6px}
}
@container inspect (max-width:380px){
 .tabs .sidepic,.tabs button>.ic{display:none}.tabs button{font-size:11.5px}
 .maptag{font-size:10.5px;bottom:6px;left:6px}.maptag span{font-size:10px}
 .bankitem .qty{font-size:10px}
}
@container inspect (max-width:327px){
 .identity .portrait{display:none}.maptag span{display:none}
 .tabs button{font-size:10.5px}.vault{gap:2px}.bankitem .qty{font-size:9px}
}
@media(min-width:881px) and (max-height:810px){
 #shell{--inset:13px}
 .mapbox{height:clamp(88px,14dvh,114px)}.identity{padding-block:9px 7px}.identity .portrait{width:36px;height:36px}
 .tabs{height:38px}#readout{padding-block:7px}.cap{padding-block:8px}.gamepane{gap:9px}
 .skillgrid{width:min(100%,clamp(249px,calc((100dvh - 410px)*.776),330px))}
}
@media(max-width:880px){
 #inspector{height:100dvh;max-height:100dvh}
 .identity>div,.meta,.log>*{min-width:0;overflow-wrap:anywhere}
 .meta{flex-wrap:wrap;row-gap:0}
 .maptag{max-width:calc(100% - 58px);overflow-wrap:anywhere}
 .search kbd{display:none}
 .search input{font-size:16px}
 #content .banktools .search{min-width:0}
 .log.supplies .thing{max-width:100%}
 .search input::placeholder{font-size:12px}
 .row .progress,.job strong{overflow-wrap:anywhere}
 .filters button,.columns button,.cap button{min-height:36px}
 .pause{min-height:40px}
 .log.supplies{column-gap:10px}
 .toolrow .search{flex:1;min-width:min(150px,100%)}
 .mapbox{height:clamp(100px,19dvh,190px)}
 .wear{width:min(100%,clamp(211px,calc((100dvh - 340px)*.79),355px))}
 .baggrid{width:min(100%,clamp(204px,calc((100dvh - 340px)*.64),320px))}
 .skillgrid{width:min(100%,clamp(250px,calc((100dvh - 390px)*.786),383px))}
 .bankitem .thing{max-width:44px}.vault{max-width:486px}
}
@media(max-height:620px){
 .mapbox{height:79px}.maptag span{display:none}.mapkeys{top:5px}.identity{padding-block:5px}
 .tabs{height:35px}#inspector{min-height:0}.maptag{margin:0;max-width:66%}.meta{font-size:10px}
}
@media(max-height:465px){
 .identity .meta,.identity .portrait{display:none}.identity h2{font-size:15px}.pause,.back{padding:5px}
 .mapbox{height:62px}.mapkeys{grid-template-columns:repeat(4,26px);top:5px;right:5px}.mapkeys .square{width:26px;height:26px}
 .maptag{padding:3px 5px;bottom:4px;left:4px}.tabs{height:32px}
}

.bonuses{width:100%;border:1px solid #3d4b48;border-radius:8px;background:#161d1d;color:#d5e0dc}
.bonuses summary{cursor:pointer;color:var(--gold);font-size:12px;padding:9px 12px}
.bonuses summary:hover{background:#ffffff08}
#statsbonus{padding:0 12px 12px;background:#171e1e}
.bonuses table{margin-top:0;font-size:12px}.bonuses td,.bonuses th{text-align:center}.bonuses th{color:#c6cdbf}
.bonuses tr:first-child th{color:var(--gold);font-weight:700;font-size:12px}.bonuses td:first-child,.bonuses th:first-child{text-align:left}
.bonuses td:nth-child(2),.bonuses td:nth-child(4){border-left:1px solid var(--line);font-weight:700}
.bonuses td:nth-child(odd):not(:first-child){color:#91a19e}.bonuses td.nonzero:nth-child(odd):not(:first-child){color:var(--mint)}
.extras{display:flex;justify-content:space-between;gap:6px;padding:8px 0;border-top:1px solid var(--line);font-size:11px}.extras b{color:var(--gold)}.bonuses a{font-size:11px}

:host{display:block;position:fixed;inset:0;overflow:auto;background:var(--bg);z-index:20;text-align:left}
:host([hidden]),[hidden]{display:none!important}
#app{min-height:100%;text-transform:none;letter-spacing:normal}
:host([inspecting]){overflow:hidden;overscroll-behavior:contain}
canvas.raster{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated}
.sprite,.digit{position:relative}
.sprite>canvas,.digit>canvas{display:block;width:100%;height:100%;position:absolute;inset:0}
.land canvas{image-rendering:pixelated;filter:brightness(.88)}
.job .sprite,.step>.sprite,.badge .sprite{width:22px}
.job .sprite{width:17px}
#content .controls{justify-content:center;flex-wrap:wrap}
.sources button,#content .controls button{padding:7px 11px;color:var(--gold);background:#263130}
.sources button:disabled{opacity:.45;cursor:default}
#nav button:disabled{opacity:.5}
#miniView:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.vault{position:relative}
.picked>div,.location{overflow-wrap:anywhere}
#app .nested{margin-left:12px}
#app .nested .branch{padding-right:0}
#app div.step,#app div.grouphead{display:flex;align-items:center;text-align:left;cursor:default;background:transparent}
#app .explain p{margin:0;line-height:1.58;overflow-wrap:anywhere;text-wrap:pretty}
#app .proof{justify-content:flex-end}
#app .steptext,#app .gsub{overflow-wrap:anywhere}
#app .proof small{white-space:normal}
#other-status{font:inherit;color:var(--muted);background:var(--dark);border:0;border-radius:5px;width:67px;padding:6px 4px;font-size:12px}
#other-status:has(option:not(:first-child):checked){width:110px;color:var(--gold)}
.identity .account-tools{padding:8px}
@container inspect (max-width:390px){.identity .portrait{display:none}.identity>div{min-width:0;overflow-wrap:anywhere}}
@container roster (max-width:440px){.toolrow .filters{max-width:100%;flex-wrap:wrap}.toolrow .filters button{padding-inline:5px}}
#nav{gap:2px}#nav button{padding-inline:9px;gap:5px}
#actions{gap:6px}.traylink,.quick button{border:1px solid #3b4846;background:#202928;font-size:12px;padding:8px 9px}
.traylink{color:var(--gold);white-space:nowrap}
.quick{display:flex;gap:5px;padding:0 12px 9px}
.quick button{flex:1 1 auto;padding:8px 5px;min-width:0;gap:4px;line-height:1.2}
.quick .travel{background:#e8bf7e;color:#211d18;border-color:#e8bf7e;font-weight:650}
.quick .mobile-tray{display:none}
.quick button:not(:disabled):hover,.traylink:hover{border-color:var(--gold);filter:brightness(1.12)}
.quick button:disabled,footer button:disabled{opacity:.48;cursor:default}
footer.selected{flex-wrap:wrap;position:sticky;bottom:0;z-index:1;gap:4px}
@container inspect (max-width:435px){
 .quick{gap:3px;padding-inline:6px}.quick button{font-size:11px;padding-inline:3px}.quick svg{display:none}
}
@media(min-width:881px) and (max-width:1190px){
 .top{gap:12px}#nav button{padding-inline:6px;font-size:12px}
 #nav svg,.layout span,.layout svg:last-child{display:none}
}
@media(max-width:880px){
 #nav button{padding-inline:1px;font-size:12px}.quick .mobile-tray{display:flex}
 .quick button{min-height:36px}.quick{flex-wrap:wrap}
 .quick button{flex:1 1 29%}
}
@media(max-width:570px){
 #nav svg{display:none}#nav button{font-size:11px}#nav button{flex:auto}
 .traylink{font-size:11px;padding:6px}#actions{gap:3px}
}
@media(max-width:390px){
 .about span{display:none}.about{padding:6px}#nav button{font-size:10.5px}
}
@media(max-height:500px) and (min-width:540px){
 .quick button{min-height:30px;flex:auto;padding-block:4px}
}

.action-menu{position:fixed;z-index:50;display:grid;min-width:205px;max-width:calc(100vw - 10px);max-height:90vh;overflow:auto;padding:6px;border:1px solid #56645d;background:#1b2425;box-shadow:0 12px 35px #0009;border-radius:9px;gap:3px}
.action-menu button{justify-content:flex-start;text-align:left;padding:9px 11px}.action-menu small{padding:7px;color:var(--muted)}
.item-actions{display:grid;gap:7px;padding:9px 0;border-top:1px solid var(--line);font-size:12px}
.drag-hint{display:block;margin:-5px 2px 8px;color:var(--muted)}
@media (hover:none),(pointer:coarse){.drag-hint{display:none}}
.pack-tools{display:flex;gap:9px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.cap .select-items{padding:5px 8px;border:1px solid var(--line);font-size:12px;white-space:nowrap}
.select-items[aria-pressed=true]{border-color:var(--gold);color:var(--gold)}
.pack-selection{border-top:0;padding:0}
.vault[data-selecting] .bankitem[aria-pressed=true]:before,.baggrid[data-selecting] .bagitem[aria-pressed=true]:before{content:'✓';position:absolute;display:grid;place-items:center;inset:auto 1px 1px auto;width:16px;height:16px;background:#ffd07b;color:#231b10;border-radius:3px;font-size:12px;font-weight:800;z-index:3}
#items button[draggable=true]{cursor:grab}
#items button.drag-source{opacity:.55;cursor:grabbing}
.tabs button.drop-target{outline:1px dashed #bfa16b;outline-offset:-3px;color:#f1d597;background:#c49e4420}
.tabs button.drop-hover{outline:2px solid #f1d597;outline-offset:-3px;background:#c49e4444;color:#ffe3a3}
.item-quantities,.item-buttons{display:flex;gap:5px;flex-wrap:wrap;align-items:center}.item-actions button{padding:5px 8px;font-size:12px}.item-actions input[type=number]{width:70px;padding:5px;color:var(--text);background:#111919;border:1px solid var(--line);border-radius:5px}.item-actions label{display:flex;gap:5px;align-items:center}.item-quantities button[aria-pressed=true]{border-color:var(--gold);color:var(--gold)}

@media(min-width:881px){#inspector{height:calc(100dvh - var(--roster-chrome,67px) - 2 * var(--inset));max-height:calc(100dvh - var(--roster-chrome,67px) - 2 * var(--inset))}}

#withdrawal[hidden],.withdraw-error:empty{display:none}
#withdrawal{position:fixed;z-index:8;display:flex;flex-direction:column;gap:10px;padding:14px;background:#1b2322;border:1px solid #615943;border-radius:12px;box-shadow:0 14px 45px #0009;overflow:auto;overscroll-behavior:contain;width:min(420px,46vw)}
#withdrawal small{display:block;font-size:11px;color:var(--muted)}
#withdrawal button,.bank-dock button{border:1px solid #404d49;background:#222b29;padding:5px 8px;font-size:12px}
#withdrawal button:hover,.bank-dock button:hover{border-color:var(--gold)}
#withdrawal button.primary{background:var(--gold);color:#292117;font-weight:700;padding:8px 11px}
#withdrawal button:disabled{opacity:.48;cursor:default}
#withdrawal .bank-stock{margin-left:auto;color:var(--gold);border-color:transparent;background:none;font-size:11px}
#withdrawal .item-quantities{gap:4px}
#withdrawal .item-quantities button{padding:4px 7px}
#withdrawal .item-quantities button[aria-pressed=true]{border-color:var(--gold);background:#302c24}
#withdrawal input[aria-invalid=true]{border-color:#f39787}
.withdraw-list{min-height:70px;overflow:auto;overscroll-behavior:contain;border-block:1px solid var(--line)}
.withdraw-list>div{padding:9px 0;border-bottom:1px solid var(--line)}
.withdraw-list>div:last-child{border:0}
.withdraw-choice{display:grid;gap:5px}
.withdraw-line,.withdraw-name,.bank-dock,.withdraw-foot{display:flex;align-items:center;gap:8px;min-width:0}
.withdraw-name{flex:1;font-size:13px;overflow-wrap:anywhere}
.withdraw-name .thing{width:32px;flex:none}
.withdraw-line b,.bank-dock button{color:var(--gold)}
.withdraw-foot,.bank-dock{justify-content:space-between;flex-wrap:wrap}
.withdraw-foot b{color:var(--mint)}
.withdraw-error{color:#f8ab99}
@media(max-width:880px){
 #withdrawal{position:static;width:auto;margin:0 8px 8px;padding:9px;gap:6px;max-height:42dvh;box-shadow:none;flex:none}
 #inspector:has(#withdrawal:not([hidden])) :is(.mapbox,.p2 #readout){display:none}
 #withdrawal .item-quantities button{min-height:30px}
 #withdrawal .item-buttons{gap:4px}
 #withdrawal .item-buttons button{font-size:11px;padding:7px}
 #withdrawal input[type=number]{font-size:16px}
}
@media(max-width:880px) and (max-height:660px){
 #withdrawal{max-height:43dvh}
 #inspector:has(#withdrawal:not([hidden])) .quick{display:none}
}
.goal-edit{display:flex;justify-content:flex-end;padding:4px 10px 8px}.goal-edit button{font-size:11px;padding:4px 7px}
`;
export const markup = `<header><div class="wrap top"><div class="brand"><svg aria-hidden="true" viewBox="0 0 40 40" width="36" height="36"><circle cx="20" cy="20" r="14.5" fill="none" stroke="#ba985b" stroke-width="1.6"/><path d="M20 0L24 16 39 20 24 24 20 40 16 24 1 20 16 16Z" fill="#f3d38c"/><path d="M20 0V20L24 16M39 20H20L24 24M20 40V20L16 24M1 20H20L16 16" fill="#aa7843"/><circle cx="20" cy="20" r="3.5" fill="#172221" stroke="#fada94"/></svg>Fleet Desk</div>
<nav aria-label="Views" id="nav"></nav><div class="spacer"></div>
<div id="actions"></div></div></header>
<main class="wrap" id="shell"><section id="fleet"><div id="tools"></div><div id="list"></div></section>
<div id="divider" tabindex="0" role="separator" aria-orientation="vertical" aria-label="Inspector width" aria-valuemin="26" aria-valuemax="45" aria-valuenow="33" title="Drag to resize · Double-click to reset"></div>
<aside id="inspector" aria-label="Account inspector"><div id="identity"></div><div id="content"></div></aside></main><section id="withdrawal" class="item-actions" aria-labelledby="withdraw-title" hidden></section>
<dialog id="modal" aria-labelledby="modalTitle"></dialog><div id="toast" role="status"></div>
`;
