// Evidence comes from server/content/scripts/quests/quest_*/scripts/*_journal.rs2.
// A marker names one durable transition. Inventory checks, suggested actions and
// alternate paths are not an ordered checklist. Never infer earlier flags by index.
type Marker = readonly [id:string, label:string, ...evidence:string[]];
type Journal = { source:string; markers:readonly Marker[] };
const journal = (source:string, ...markers:Marker[]): Journal => ({source,markers});
export const journals: Readonly<Record<number,Journal>> = {
    7333: journal('cook'),
    7336: journal('doric'),
    7340: journal('imp'),
    7344: journal('sheep'),
    7348: journal('hetty', ['delivery','Deliver the ingredients to Hetty','I brought her an onion']),
    7339: journal('haunted', ['doctor','Learn what happened to Ernest','spoken to Dr Oddenstein']),
    7347: journal('vampire',
        ['harlow','Speak to Dr Harlow','I have spoken to Dr Harlow'],
        ['advice','Get Dr Harlow’s advice','Dr Harlow gave me a stake']),
    7350: journal('waterfall',
        ['hudon','Find Hudon downriver','I found Hudon a short raft ride'],
        ['book','Read the book about Baxtorian','I found a book in the tourist office'],
        ['tomb','Enter Glarial’s tomb','I have managed to enter the tomb of Glarial'],
        ['falls','Enter Baxtorian Falls','used it to enter Baxtorian Falls'],
        ['chalice','Find the chalice','I found a Chalice within Baxtorian Falls'],
        ['floor','Raise the floor','I worked out how to raise the floor']),
    7354: journal('itexam',
        ['letter','Get the examiner’s letter','letter the Examiner has given me'],
        ['curator','Obtain the curator’s recommendation','letter of recommendation from the Curator'],
        ['first','Pass the first Earth Science exam','I have passed my first Earth Science exam'],
        ['second','Pass the second Earth Science exam','I have passed my second Earth Science exam'],
        ['third','Pass the third Earth Science exam','I have passed my third Earth Science exam'],
        ['permit','Find an artifact for the expert','take the letter to a workman near a winch'],
        ['shafts','Gain access to the dig shafts','I need to investigate the dig shafts'],
        ['rocks','Prepare the blocked passage','I covered the rocks in the cave']),
    8115: journal('priestperil',
        ['temple','Investigate the temple door','I spoke through the locked door'],
        ['guardian','Defeat the temple guardian','asked me to kill it, which I did easily'],
        ['roald','Report to King Roald','When I told Roald what I had done'],
        ['cell','Speak to Drezel in his cell','found the real Drezel locked'],
        ['free','Unlock the cell','I used a key from the monument'],
        ['coffin','Bless the coffin','used Holy Water to trap the vampire'],
        ['salve','Meet Drezel in the mausoleum','I followed Drezel downstairs']),
    7355: journal('druid',
        ['sanfew','Learn the ritual from Sanfew','Sanfew told me for the ritual'],
        ['ritual','Deliver the enchanted meats','gave them to Sanfew']),
    7351: journal('ball',
        ['magnet','Find the magnet','found a magnet in a cupboard'],
        ['door','Solve the garden door','worked out how to unlock the back door'],
        ['monster','Defeat the shapeshifter','the shapeshifter is dead']),
    7332: journal('blackknight',
        ['disguise','Infiltrate the fortress','I sneaked inside disguised'],
        ['plot','Discover the potion’s weakness','I eavesdropped on a Witch'],
        ['sabotage','Sabotage the potion','I have sabotaged the witch']),
    7334: journal('demon',
        ['prysin','Learn about the three keys','Sir Prysin needs 3 keys'],
        ['silverlight','Recover Silverlight','I reclaimed the magical sword Silverlight']),
    7337: journal('priest',
        ['urhney','Find Father Urhney','I found Father Urhney'],
        ['ghost','Learn why the ghost cannot rest','I spoke to the Ghost'],
        ['skull','Find the missing skull','I found the Ghost\'s Skull']),
    7338: journal('gobdip',
        ['generals','Offer to resolve the dispute','I spoke to Generals Wartface'],
        ['orange','Show the generals orange armour','I gave some Orange Goblin Armour'],
        ['blue','Show the generals blue armour','I gave some Blue Goblin Armour'],
        ['brown','Show the generals brown armour','I gave General Wartface and General Bentnoze some of their original Brown']),
    7335: journal('runemysteries',
        ['talisman','Deliver the talisman to Sedridor','I gave the Talisman to the Head Wizard'],
        ['package','Accept the research package','I should take this Research Package','I took the research package to Varrock'],
        ['aubury','Deliver the package to Aubury','I took the research package to Varrock and delivered it'],
        ['notes','Receive Aubury’s notes','gave me his own research notes','I should take the notes to Sedridor']),
    7343: journal('romeojuliet',
        ['juliet','Find Juliet','I found Juliet on the Western edge'],
        ['message','Deliver Juliet’s message','I delivered the message to Romeo'],
        ['lawrence','Consult Father Lawrence','I found Father Lawrence'],
        ['apothecary','Consult the Apothecary','I went to the Apothecary'],
        ['potion','Deliver the potion to Juliet','I delivered it to Juliet']),
    7367: journal('zanaris',
        ['leprechaun','Find the leprechaun','I found a Leprechaun'],
        ['spirit','Defeat the tree spirit','With the Spirit defeated','I cut a branch from the tree'],
        ['staff','Craft a Dramen staff','crafted a Dramen Staff']),
    7346: journal('squire',
        ['reldo','Ask Reldo about the Imcando dwarves','Reldo couldn\'t give me'],
        ['thurgo','Gain Thurgo’s trust','I gave him a Redberry pie'],
        ['picture','Learn about the portrait','The Squire told me about a portrait'],
        ['deliver','Show Thurgo the portrait','I took him a portrait'],
        ['replica','Have Thurgo forge the replica','Thurgo has now smithed me a replica']),
    8438: journal('death',
        ['saba','Ask Saba about the sherpa','Saba says that there is a sherpa'],
        ['tenzing','Find Tenzing’s house',"I found the sherpa's house"],
        ['dunstan','Arrange for spiked boots','Dunstan will help me'],
        ['certificate','Enlist Dunstan’s son','Denulth gave me a certificate'],
        ['proof','Give Dunstan the certificate','given Dunstan the certificate'],
        ['boots','Have Dunstan spike the boots','made me the Spiked boots'],
        ['delivery','Deliver Tenzing’s supplies','I gave Tenzing the ten loaves'],
        ['map','Receive the secret route map','given me a map of the secret way'],
        ['route','Verify the secret route','found another way up Death Plateau for Denulth','it is safe for the Imperial Guard'],
        ['eohric','Locate the equipment room guard','Eohric said that the equipment room guard','The equipment room guard is staying'],
        ['harold','Approach Harold',"guard wouldn't talk to me"],
        ['advice','Ask Eohric how to win Harold over','says to buy the guard a drink'],
        ['drink','Win Harold’s trust','I bought the guard a drink'],
        ['iou','Win the IOU','wrote me an IOU'],
        ['combination','Discover the combination','IOU was written on the back'],
        ['door','Unlock the equipment room','unlocked the door']),
    191: journal('troll',
        ['challenge','Accept the arena challenge',"accepted the Troll Champion's challenge"],
        ['champion','Defeat the Troll Champion','I have defeated the Troll Champion'],
        ['stronghold','Enter the stronghold','found my way into the Troll Stronghold'],
        ['prison','Enter the prison','found my way into the prison'],
        ['godric','Free Godric',"I've rescued Godric"],
        ['eadgar','Free Mad Eadgar',"I've rescued Mad Eadgar",'and Mad Eadgar']),
    7356: journal('mcannon',
        ['railings','Repair the railings','repaired all the broken railings'],
        ['tower','Investigate the watchtower','I went to the watchtower'],
        ['remains','Report to the Commander','I gave the remains to the Commander'],
        ['base','Locate the goblin base',"I found the Goblin's base"],
        ['child','Rescue the dwarf child','I have rescued the dwarf child'],
        ['repair','Fix the multicannon',"I've fixed the broken multicannon"],
        ['nulodion','Find Nulodion',"I've spoken to Nulodion"]),
    7383: journal('dragon',
        ['oziach','Accept Oziach’s challenge','Oziach will sell me Rune Plate Mail'],
        ['oracle','Consult the Oracle','I asked the Oracle about the lost map piece'],
        ['maze','Recover the maze map piece',"hidden in Melzar's Maze"],
        ['mine','Recover the Ice Mountain map piece','hidden in beneath Ice Mountain'],
        ['wormbrain','Recover Wormbrain’s map piece','I found the piece of the map that the goblin'],
        ['shield','Receive the anti-dragon shield','The Duke of Lumbridge gave me'],
        ['ship','Buy the ship','I bought a ship in Port Sarim'],
        ['repairs','Repair the ship','I have repaired my ship'],
        ['ned','Recruit Captain Ned','Captain Ned from Draynor Village has agreed'],
        ['passage','Find the secret passage','I have found the secret passage']),
    7368: journal('arthur',
        ['gawain','Question Gawain','Gawain think','Gawain told me'],
        ['lancelot','Speak to Lancelot','I told Lancelot'],
        ['keep','Enter the keep','I stowed away'],
        ['morgan','Spare Mordred and hear Morgan’s terms','In return for sparing her son'],
        ['words','Learn the binding words','I have the magic words'],
        ['spirit','Bind Thrantax','I summoned the Spirit Thrantax'],
        ['merlin','Free Merlin','I freed Merlin']),
    7341: journal('hunt',
        ['farm','Join the banana plantation','I have taken employment'],
        ['crate','Conceal the rum','I have hidden my rum'],
        ['ship','Arrange the shipment','I have spoken to Luthas, and the crate'],
        ['job','Join Wydin’s store',"I have taken a job at Wydin's store"],
        ['frank','Deliver the rum to Redbeard Frank','I have given the rum to Redbeard Frank'],
        ['chest','Open the Blue Moon Inn chest','I have opened the chest']),
    7342: journal('prince',
        ['osman','Learn Osman’s rescue plan','Prince Ali has been kidnapped'],
        ['guard','Deal with the guard','With the guard disposed of'],
        ['jail','Secure the jail','I can now free Prince Ali'],
        ['prince','Free Prince Ali','I should return to Hassan']),
    7345: journal('blackarmgang',
        ['book','Read about the shield','I read about a valuable shield'],
        ['baraek','Learn about the Phoenix Gang','Baraek told me'],
        ['straven','Meet Straven','I spoke to Straven'],
        ['jonny','Defeat Jonny the Beard','I confronted and killed Jonny'],
        ['phoenix','Join the Phoenix Gang','gave this Report to Straven'],
        ['tramp','Find the Black Arm hideout','spoke to the Tramp'],
        ['katrine','Meet Katrine','I spoke to Katrine'],
        ['blackarm','Join the Black Arm Gang','allowed me to join the Black Arm Gang'],
        ['search','Search the gang headquarters','I searched the Phoenix Gang Headquarters','I searched the Black Arm Gang Headquarters'],
        ['museum','Authenticate the shield halves','confirmed they were genuine']),
    7363: journal('hero',
        ['priest','Question the high priest','high priest of Entrana confirmed','high priest on Entrana confirmed'],
        ['bird','Defeat the Entranan firebird','firebird I defeated'],
        ['gerrant','Learn how to fish for lava eels','Gerrant, the fishing shop owner'],
        ['eel','Catch a lava eel','I oiled a fishing rod and used it to catch'],
        ['katrine','Get Katrine’s assignment','I spoke to Katrine'],
        ['straven','Get Straven’s assignment','I spoke to Straven'],
        ['password','Use the gang password','I used the Black Arm password','I told Alfonse the password'],
        ['charlie','Discover the secret door','Charlie told me about a secret door'],
        ['hartigen','Enter the mansion in disguise','I managed to pass myself off as Hartigen'],
        ['grip','Meet Grip','I presented myself to Grip'],
        ['armband','Earn the master thief’s armband','she gave me a master thief','he gave me a Master Thieves Armband']),
    7372: journal('elena',
        ['mask','Receive Alrena’s gas mask','Alrena has given me a Gasmask'],
        ['edmond','Plan entry with Edmond',"I've spoken to Edmond about getting into"],
        ['garden','Soften the ground',"I've softened the ground"],
        ['tunnel','Dig into the sewers',"I've dug a tunnel"],
        ['grill','Attach the rope',"I've tied a rope"],
        ['west','Open the way into West Ardougne',"I've managed to clear the way"],
        ['jethick','Question Jethick',"I've spoken to Jethick"],
        ['milli','Question Milli',"I've spoken to Milli"],
        ['bravek','Gain clearance from Bravek',"I've given Bravek the Hangover Cure"],
        ['elena','Rescue Elena',"I've freed Elena"]),
    7352: journal('biohazard',
        ['jerico','Arrange passage with Jerico',"I've spoken to Jerico"],
        ['birds','Distract the watchtower',"I've chucked some birdfeed",'Watch Tower is now surrounded'],
        ['wall','Cross the wall',"I've crossed the wall"],
        ['mourners','Poison the mourners','I have rather unkindly poisoned'],
        ['distillator','Recover the distillator','I managed to find Elena','found Elena\'s Distillator and returned'],
        ['elena','Return the distillator','Elena gave me some chemicals'],
        ['guidor','Deliver the samples to Guidor',"I've given all the items to Guidor"],
        ['result','Learn Guidor’s findings','Apparently there is no Plague'],
        ['report','Tell Elena the results',"I've told Elena Guidor's findings"]),
    9927: journal('upass',
        ['koftik','Meet Koftik','I have met Koftik'],
        ['river','Find the underground river','I have met Koftik at an underground river'],
        ['bridge','Cross the drawbridge','I managed to cross the bridge'],
        ['journal','Discover the journal','I have found a journal'],
        ['orbs','Destroy the four orbs','After destroying four orbs'],
        ['well','Open the second well',"After 'feeding' crests"],
        ['dwarfs','Find the dwarfs','I have met some dwarfs'],
        ['witch','Distract the witch','After distracting the witch'],
        ['flesh','Burn Iban’s tomb',"Having burned Iban's tomb"],
        ['blood','Kill the blood-drinking spider','I killed the huge blood-drinking spider'],
        ['shadow','Recover Shadow','Collecting Shadow was tough'],
        ['conscience','Search the cages','After searching some cages'],
        ['doll','Complete the doll','I have completed the doll'],
        ['iban','Defeat Iban',"Throwing Iban's doll"]),
    8576: journal('regicide',
        ['courier','Receive the summons','A courier has given me a message'],
        ['lathas','Receive King Lathas’s commission','King Lathas has asked me to re-enter'],
        ['scouts','Meet the elven scouts','met a elvish scout party'],
        ['lord','Meet Lord Iorwerth','Lord Iorwerth has offered the help'],
        ['tracker','Meet the tracker',"The tracker didn't trust me",'given me his pendant'],
        ['trust','Show the pendant','After proving that I was not a bandit'],
        ['tracks','Find tracks','I have found some tracks'],
        ['follow','Consult the tracker','I asked the tracker about the tracks'],
        ['camp','Locate Tyras’s camp','I have found the camp of King Tyras'],
        ['book','Receive the book','Lord Iorwerth has given me a book'],
        ['chemist','Have the chemist interpret the book','The chemist read the book'],
        ['launch','Launch the barrel','The catapult provided a great way'],
        ['letter','Receive Lord Iorwerth’s message','Lord Iorwerth has given me a message'],
        ['truth','Meet Arianwyn','I met an elf who showed me the truth']),
    7379: journal('desertrescue',
        ['guards','Find the suspicious guards','I found some suspicious guards'],
        ['captain','Defeat the Mercenary Captain','killed the Mercenary Captain'],
        ['camp','Enter the camp','I should look around this desert mining camp'],
        ['slave','Meet the escaping slave',"I've found a slave"],
        ['locks','Pick the locks','I managed to pick the locks'],
        ['trade','Trade robes with the slave','managed to swap the desert robes'],
        ['mine','Enter the underground mine','I think I should head deeper into the mine'],
        ['guard','Learn what the guard wants','I need to get the mine guard'],
        ['plans','Accept Al Shabim’s assignment','plans for a new secret weapon'],
        ['siad','Distract Captain Siad','I managed to distract captain Siad'],
        ['tip','Make the prototype tip','made the prototype dart tip'],
        ['dart','Make the prototype dart','made a prototype dart ,'],
        ['pineapple','Earn the Tenti pineapple','Now I have a pineapple','gave me a Tenti pineapple'],
        ['bribe','Bribe the mine guard','pineapple which I used to bribe'],
        ['ana','Find Ana','some way of getting Ana out of here','I found Ana working'],
        ['escape','Get Ana out of the camp','talk to Irena']),
    7378: journal('ikov',
        ['fear','Enter the chamber of fear','I have entered the chamber of fear'],
        ['lever','Disable the lever trap','lever and have disabled it'],
        ['ice','Explore the Ice Cavern','Ice Cavern and found some arrows'],
        ['warrior','Defeat the Fire Warrior','killed it using arrows made of ice'],
        ['lava','Cross the lava','My path was blocked by lava'],
        ['guardians','Side with the Guardians','I agreed to help the Guardians'],
        ['staff','Recover the Staff of Armadyl','I now have the staff','I recovered the Staff of Armadyl']),
};

export function normalizeJournal(text: string) {
    return text.replace(/@[a-z0-9]{3}@/gi,'').replace(/[’]/g,"'").replace(/[|\s]+/g,' ').trim().toLowerCase();
}

export function journalEvidence(component: number, text: string) {
    const page = normalizeJournal(text);
    return (journals[component]?.markers ?? []).filter(([, , ...phrases]) =>
        phrases.some(phrase => page.includes(normalizeJournal(phrase)))).map(([id]) => id);
}

export type QuestEvidence = Record<number,string[]>;

// The journal title and task ID can differ. Only the confirmed component binds evidence.
export function questMilestones(component: number, state: string | undefined, evidence?: QuestEvidence) {
    const entries = evidence?.[component] ?? [];
    const complete = state === 'complete' || entries.includes('complete');
    const started = complete || state === 'in-progress' || entries.length > 0;
    const rows = (journals[component]?.markers ?? []).filter(([id]) => entries.includes(id))
        .map(([id,title]) => ({id,title}));
    if (started) rows.unshift({id:'started',title:'Quest started'});
    if (complete) rows.push({id:'complete',title:'Quest complete'});
    return rows;
}

// Plan journal objectives separately from the evidence log. Order here is the
// script's route, not the order in which the game prints lines. An alternative
// needs one proof, a collection needs every proof, and optional observations
// never enter the denominator.
type Group = { title:string; ids:string[]; mode:'any'|'all' };
type Route = { finish:string; steps:(string|Group)[]; optional:string[] };
const any = (title:string,...ids:string[]):Group => ({title,ids,mode:'any'});
const all = (title:string,...ids:string[]):Group => ({title,ids,mode:'all'});
const route = (finish:string, steps:(string|Group)[] = [], optional:string[] = []):Route => ({finish,steps,optional});

export const questRoutes:Readonly<Record<number,Route>> = {
    191: route('Report Godric’s rescue to Dunstan',['champion','stronghold','prison','godric'],['challenge','eadgar']),
    7332: route('Report to Sir Amik Varze',['disguise','plot','sabotage']),
    7333: route('Deliver the cake ingredients to the Cook'),
    7334: route('Defeat Delrith with Silverlight',['prysin','silverlight']),
    7335: route('Return the research notes to Sedridor',['talisman','package','aubury','notes']),
    7336: route('Bring the clay and ore to Doric'),
    7337: route('Return the skull to the ghost’s coffin',['urhney','ghost','skull']),
    7338: route('Show the generals the original brown armour',['orange','blue'],['generals','brown']),
    7339: route('Return the machine parts to Dr Oddenstein',['doctor']),
    7340: route('Return the four beads to Wizard Mizgog'),
    7341: route('Dig up the pirate’s treasure',['farm','crate','ship','job','frank','chest']),
    7342: route('Return to Hassan',['osman','guard','jail','prince']),
    7343: route('Tell Romeo what happened to Juliet',['juliet','message','lawrence','apothecary','potion']),
    7344: route('Deliver 20 balls of wool to Fred'),
    7345: route('Claim the reward from King Roald',[
        any('Join the Phoenix Gang or Black Arm Gang','phoenix','blackarm'),'search','museum',
    ],['book','baraek','straven','jonny','tramp','katrine']),
    7346: route('Return the replica sword to the Squire',['reldo','thurgo','picture','deliver','replica']),
    7347: route('Defeat Count Draynor',['harlow','advice']),
    7348: route('Drink from Hetty’s cauldron',['delivery']),
    7351: route('Return the ball to the boy',['magnet','door','monster']),
    7352: route('Speak to King Lathas',['jerico','birds','wall','mourners','distillator','elena','guidor','result','report']),
    7350: route('Return the ashes to the chalice',['hudon','book','tomb','falls','chalice','floor']),
    7354: route('Return the tablet to the expert',['letter','curator','first','second','third','permit','shafts','rocks']),
    8115: route('Deliver fifty rune essence to Drezel',['temple','guardian','roald','cell','free','coffin','salve']),
    7355: route('Report back to Kaqemeex',['sanfew','ritual']),
    7356: route('Return the mould and notes to the Commander',[
        'railings','tower','remains','base','child','repair','nulodion',
    ]),
    7363: route('Return to Achietties at the Heroes’ Guild',[
        all('Complete the three guild trials','bird','eel','armband'),
    ],['priest','gerrant','katrine','straven','password','charlie','hartigen','grip']),
    7367: route('Enter Zanaris with the Dramen staff',['leprechaun','spirit','staff']),
    7368: route('Report to King Arthur',['gawain','lancelot','keep','morgan','words','spirit','merlin']),
    7372: route('Report back to Edmond',[
        'mask','edmond','garden','tunnel','grill','west','jethick','milli','bravek','elena',
    ]),
    7378: route('Deliver the staff or defeat Lucien',[
        'fear','lever','ice','warrior','lava',any('Help the Guardians or recover the staff','guardians','staff'),
    ]),
    7379: route('Return Ana to Irena',[
        'guards','captain','camp','slave','trade','mine','guard','plans','siad','tip','dart','pineapple','bribe','ana','escape',
    ],['locks']),
    7383: route('Defeat Elvarg',[
        'oziach',all('Recover the three map pieces','maze','mine','wormbrain'),'ship','repairs','ned',
    ],['oracle','shield','passage']),
    8438: route('Report to Denulth',[
        'saba','tenzing','dunstan','certificate','proof','delivery','map','route',
        'eohric','harold','advice','drink','iou','combination','door',
    ],['boots']),
    8576: route('Return to King Lathas',[
        'lathas','scouts','lord','tracker','trust','tracks','follow','camp','book','chemist','launch','letter','truth',
    ],['courier']),
    9927: route('Report Iban’s defeat to King Lathas',[
        'koftik','river','bridge','journal','orbs','well','dwarfs','witch',
        all('Imbue the doll with all four elements','flesh','blood','shadow','conscience'),'doll','iban',
    ]),
};

type StageState = 'Completed' | 'Current' | 'Planned' | 'Unconfirmed';
export type QuestStage = {
    id:string; title:string; state:StageState; detail?:string; number?:number;
    parts?:{id:string;title:string;done:boolean}[];
};

export function questStages(component:number, state:string | undefined, evidence?:QuestEvidence) {
    const verified = questMilestones(component,state,evidence);
    const proof = new Map(verified.map(row => [row.id,row.title]));
    const route = questRoutes[component];
    const journal = journals[component];
    const confirmed = verified.map(row => ({...row,state:'Completed' as const}));
    if (!route || !journal || proof.has('complete')) return {rows:confirmed as QuestStage[]};
    const labels = new Map(journal.markers.map(([id,title]) => [id,title]));
    const steps = ['started',...route.steps,'complete'];
    const rows:QuestStage[] = steps.map((step,i) => {
        const single = typeof step === 'string';
        const ids = single ? [step] : step.ids;
        const count = ids.filter(id => proof.has(id)).length;
        const many = !single && step.mode === 'all';
        const done = many ? count === ids.length : count > 0;
        const id = single ? step : ids.join('+');
        const title = !single ? step.title : step === 'started' ? 'Start the quest' :
            step === 'complete' ? route.finish : labels.get(step)!;
        const parts = many ? ids.map(key => ({id:key,title:labels.get(key)!,done:proof.has(key)})) : undefined;
        return {id,title:single && done ? proof.get(id)! : title,number:i+1,parts,
            detail:many ? count + ' / ' + ids.length + ' confirmed' : undefined,
            state:done ? 'Completed' : 'Planned'};
    });
    // A later page may omit earlier lines. Never mark these 100%, and never
    // tell the user that those steps are still ahead of the bot.
    let index = 0;
    for (const [i,row] of rows.entries()) {
        if (row.state === 'Completed') index = i+1;
        else if (row.parts?.some(p => p.done)) index = i;
    }
    for (const row of rows.slice(0,index)) if (row.state !== 'Completed') row.state = 'Unconfirmed';
    const total = rows.length;
    const current = proof.has('started') ? rows[index] : undefined;
    if (current) current.state = 'Current';
    const summary = current ? 'Stage ' + current.number + ' of ' + total + ' · ' + current.title :
        total + ' planned stages';
    // Keep observed side objectives and the actual branch label without
    // requiring either a skipped detour or both sides of a decision.
    const extra = confirmed.filter(row => route.optional.includes(row.id) ||
        route.steps.some(step => typeof step !== 'string' && step.mode === 'any' && step.ids.includes(row.id)));
    rows.splice(index,0,...extra);
    return {rows,current,total,summary};
}
