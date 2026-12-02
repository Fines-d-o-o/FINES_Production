/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS loader transpiluje testované TS moduly. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
// Izvedemo dejanske TypeScript funkcije brez dodatnega testnega ogrodja.
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
};
const { zgradiDrevo, materialniPlan, primerjajStrukturo, aktivenIdent } = require('../src/lib/kosovnice.ts');
const { preberiIdenteXlsx, preberiKosovniceXlsx } = require('../src/lib/kosovniceUvoz.ts');
const { poisciKomponente } = require('../src/lib/kosovniceIskanje.ts');
const { izracunajPredelavo, izberiPredelavo, opozorilaPredelave } = require('../src/lib/predelava.ts');
const { predelavaExcel } = require('../src/lib/predelavaExcel.ts');
const row = (vrstica, nivo, sifra, kolicina) => ({ vrstica, nivo, sifra, kolicina, izdelek: 'R', risp_sifra: nivo === 1 ? 'R' : sifra, naziv: sifra, klasifikat: null, vrsta: null });
const tree = () => zgradiDrevo([row(1,1,'R',0),row(2,2,'A',3),row(3,3,'B',2),row(4,2,'B',1)]);
const stock = (s, q) => [s, { zaloga:q, razpolozljiva:q, prosta_zaloga:999, em:'KOS' }];
test('predelava odsteje skupne dele tudi med razlicnima sestavoma in ohrani nove sestave', () => {
  const a=zgradiDrevo([row(1,1,'R',0),row(2,2,'VRATA-L',1),row(3,3,'TESNILO',2),row(4,3,'PANEL-L',1)]);
  const b=zgradiDrevo([row(1,1,'R',0),row(2,2,'VRATA-D',1),row(3,3,'TESNILO',2),row(4,3,'PANEL-D',1)]);
  const p=izracunajPredelavo(a,b,5,new Map([stock('PANEL-D',3)]));
  assert.equal(p.vrstice.some(r=>r.sifra==='TESNILO'),false);
  assert.equal(p.uporabljeno.find(r=>r.sifra==='TESNILO').kolicina,10);
  assert.equal(p.vrstice.find(r=>r.sifra==='VRATA-D').sestavi,5);
  assert.equal(p.vrstice.find(r=>r.sifra==='PANEL-D').prevzem,3);
  assert.equal(p.vrstice.find(r=>r.sifra==='PANEL-D').manjka,2);
});
test('ponovna uporaba celega sestava ne ustvari dodatne zaloge njegovih otrok', () => {
  const a=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',1),row(3,3,'X',2)]);
  const b=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',1),row(3,3,'X',2),row(4,2,'X',3)]);
  const p=izracunajPredelavo(a,b,1,new Map());
  assert.equal(p.vrstice.length,1);assert.equal(p.vrstice[0].potreba,3);
  assert.equal(p.uporabljeno.length,1);assert.equal(p.uporabljeno[0].sifra,'A');
});
test('razlicna globina skupnega sestava ne povzroci ponovnega narocanja', () => {
  const a=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',1),row(3,3,'X',2)]);
  const b=zgradiDrevo([row(1,1,'R',0),row(2,2,'WRAPPER',1),row(3,3,'A',1),row(4,4,'X',2)]);
  const p=izracunajPredelavo(a,b,1,new Map());
  assert.deepEqual(p.vrstice.map(r=>r.sifra),['WRAPPER']);
  assert.equal(p.uporabljeno[0].sifra,'A');
});
test('izkljucenega dela ne ponovno uporabimo niti skozi celoten sestav', () => {
  const p=izracunajPredelavo(tree(),tree(),1,new Map(),['B']);
  assert.equal(p.uporabljeno.some(r=>r.sifra==='A'||r.sifra==='B'),false);
  assert.equal(p.vrstice.filter(r=>r.sifra==='B').reduce((s,r)=>s+r.potreba,0),7);
});
test('polizdelek se naroci kot celota, iz razlicnih zvarjencev ne dobimo skupne surovine', () => {
  const a=zgradiDrevo([row(1,1,'R',0),row(2,2,'097-A',1),row(3,3,'CEV',2)]);
  const b=zgradiDrevo([row(1,1,'R',0),row(2,2,'097-B',1),row(3,3,'CEV',2)]);
  const p=izracunajPredelavo(a,b,5,new Map());
  assert.equal(p.uporabljeno.length,0);assert.equal(p.vrstice[0].sifra,'097-B');assert.equal(p.vrstice[0].manjka,5);
});
test('prevzem novega sestava pokrije otroke in ne podvoji materiala', () => {
  const a=zgradiDrevo([row(1,1,'R',0)]);
  const b=tree();const p=izracunajPredelavo(a,b,1,new Map([stock('A',3),stock('B',1)]));
  assert.equal(p.vrstice.filter(r=>r.sifra==='B').reduce((s,r)=>s+r.potreba,0),1);
  assert.equal(p.vrstice.reduce((s,r)=>s+r.prevzem,0),4);
});
const rowN = (vrstica, nivo, sifra, kolicina, naziv) => ({ ...row(vrstica, nivo, sifra, kolicina), naziv });
test('odstranjena opcija je na seznamu za vracilo kot cel sestav', () => {
  const baza=[row(1,1,'R',0),row(2,2,'099-OSNOVA',1),row(3,3,'X',2)];
  const wt=zgradiDrevo([...baza,row(4,2,'099-WT',1),row(5,3,'CRPALKA',1),row(6,3,'096-NOSILEC',1)]);
  const p=izracunajPredelavo(wt,zgradiDrevo(baza),3,new Map());
  assert.equal(p.vrstice.length,0);
  // Cel sestav WT se privzeto vrne kot en ident, njegovi deli so pod njim (hierarhija), a ne posebej.
  assert.deepEqual(p.vrni.filter(r=>!r.vSestavu).map(r=>[r.sifra,r.kolicina,r.vrsta,r.celota]),[['099-WT',3,'vrni',true]]);
  assert.deepEqual(p.vrni.filter(r=>r.vSestavu).map(r=>r.sifra),['CRPALKA','096-NOSILEC']);
  // Po delih: sestav je naslov, deli se vrnejo posamezno.
  const poDelih=izberiPredelavo(p,new Set(),new Map(),new Set([p.vrni[0].id]));
  assert.deepEqual(poDelih.vrni.map(r=>[r.sifra,r.sestav,r.vSestavu]),[['099-WT',true,false],['CRPALKA',false,false],['096-NOSILEC',false,false]]);
  const nazaj=izracunajPredelavo(zgradiDrevo(baza),wt,3,new Map());
  assert.equal(nazaj.vrni.length,0);assert.equal(nazaj.vrstice[0].sifra,'099-WT');
});
test('prekrivni opciji: skupno prenesemo, manjkajoce naberemo, ostanek vrnemo', () => {
  const wt1=zgradiDrevo([row(1,1,'R',0),row(2,2,'099-WT1',1),row(3,3,'CRPALKA',1),row(4,3,'CEV',2),row(5,3,'096-NOSILEC-1',1)]);
  const wt2=zgradiDrevo([row(1,1,'R',0),row(2,2,'099-WT2',1),row(3,3,'CRPALKA',1),row(4,3,'CEV',3),row(5,3,'096-NOSILEC-2',1)]);
  const p=izracunajPredelavo(wt1,wt2,1,new Map());
  assert.deepEqual(p.uporabljeno.map(r=>[r.sifra,r.kolicina]).sort(),[['CEV',2],['CRPALKA',1]]);
  assert.deepEqual(p.vrstice.filter(r=>!r.sestav).map(r=>[r.sifra,r.potreba]),[['CEV',1],['096-NOSILEC-2',1]]);
  assert.deepEqual(p.vrni.map(r=>[r.sifra,r.sestav,r.vrsta]),[['099-WT1',true,'vrni'],['096-NOSILEC-1',false,'vrni']]);
});
test('izkljucen del je na seznamu ostanka posebej oznacen', () => {
  const p=izracunajPredelavo(tree(),tree(),1,new Map(),['B']);
  assert.ok(p.vrni.length>0);
  assert.ok(p.vrni.filter(r=>r.sifra==='B').every(r=>r.vrsta==='izkljuceno'));
});
const nebarvan=[row(1,1,'R',0),row(2,2,'099-VRATA',1),row(3,3,'STEKLO',1),row(4,3,'096-ROCAJ',1)];
const barvan=(s,b)=>[row(1,1,'R',0),row(2,2,`099-VRATA-${b}`,1),row(3,3,'STEKLO',1),rowN(4,3,s,1,`Ročaj - barvanje ${b}`),row(5,4,'096-ROCAJ',1)];
test('nebarvan v barvano: obstojeci kos posljemo na barvanje, ne narocimo novega', () => {
  for(const celi of [true,false]) {
    const p=izracunajPredelavo(zgradiDrevo(nebarvan),zgradiDrevo(barvan('097-B2','UP2')),2,new Map(),[],celi);
    assert.deepEqual(p.barvanje.map(r=>[r.sifra,r.osnova,r.kolicina,r.vrsta]),[['097-B2','096-ROCAJ',2,'kos']]);
    assert.equal(p.vrstice.some(r=>r.manjka>0),false);assert.equal(p.vrni.length,0);
  }
});
test('barvano v nebarvano: nov kos, barvan gre na vracilo, tudi brez polizdelkov kot celot', () => {
  for(const celi of [true,false]) {
    const p=izracunajPredelavo(zgradiDrevo(barvan('097-B2','UP2')),zgradiDrevo(nebarvan),2,new Map(),[],celi);
    assert.equal(p.vrstice.find(r=>r.sifra==='096-ROCAJ').manjka,2);
    assert.deepEqual(p.vrni.filter(r=>!r.sestav).map(r=>[r.sifra,r.kolicina,r.vrsta]),[['097-B2',2,'barvan']]);
  }
});
test('na barvanje ne posljemo kosa, iz katerega smo ze vzeli dele', () => {
  const vir=zgradiDrevo([row(1,1,'R',0),row(2,2,'097-Z',1),row(3,3,'MATICA',2)]);
  const cilj=zgradiDrevo([row(1,1,'R',0),rowN(2,2,'097-W',1,'Plošča - barvanje UP2'),row(3,3,'097-Z',1),row(4,4,'MATICA',2),row(5,2,'MATICA',2)]);
  const p=izracunajPredelavo(vir,cilj,1,new Map(),[],false);
  assert.equal(p.uporabljeno.some(r=>r.sifra==='MATICA'),true);
  assert.equal(p.barvanje.length,0);
  assert.match(p.vrstice.find(r=>r.sifra==='097-W').opomba,/097-Z.*barvanje/);
});
test('druga barva: prebarvanje ni dovoljeno, nov kos in barvan na vracilo', () => {
  const p=izracunajPredelavo(zgradiDrevo(barvan('097-B1','UP1')),zgradiDrevo(barvan('097-B2','UP2')),1,new Map());
  assert.equal(p.barvanje.length,0);assert.equal(p.vrstice.find(r=>r.sifra==='097-B2').manjka,1);
  assert.match(p.vrstice.find(r=>r.sifra==='097-B2').opomba,/096-ROCAJ.*barvanje/);
  assert.deepEqual(p.vrni.filter(r=>!r.sestav).map(r=>[r.sifra,r.vrsta]),[['097-B1','barvan']]);
});
const podstavek=(s,naziv)=>zgradiDrevo([{...row(1,1,s,0),naziv},row(2,2,'097-OKVIR',1),row(3,2,'024-NOGA',4)]);
test('podstavek se barva cel: nebarvan v barvan brez potreb, barvan v drugega na novo', () => {
  const nb=podstavek('100-210','Podstavek nevtralni FBM-60/90'), up1=podstavek('100-210.1','Podstavek nevtralni FBM-60/90 UP1'), up2=podstavek('100-210.2','Podstavek nevtralni FBM-60/90 UP2');
  const p=izracunajPredelavo(nb,up2,2,new Map());
  assert.equal(p.vrstice.length,0);assert.equal(p.vrni.length,0);
  assert.deepEqual(p.barvanje.map(r=>[r.sifra,r.izvor,r.kolicina,r.vrsta]),[['100-210.2','100-210',2,'izdelek']]);
  const q=izracunajPredelavo(up1,up2,2,new Map());
  assert.equal(q.uporabljeno.length,0);assert.deepEqual(q.vrstice.map(r=>r.sifra),['097-OKVIR','024-NOGA']);
  assert.deepEqual(q.vrni.map(r=>[r.sifra,r.vrsta]),[['100-210.1','barvan']]);assert.equal(q.barvanje[0].izvor,'nov');
  const z=izracunajPredelavo(up1,nb,1,new Map());
  assert.equal(z.barvanje.length,0);assert.equal(z.vrni[0].sifra,'100-210.1');assert.equal(z.vrstice.length,2);
  assert.deepEqual(opozorilaPredelave(nb,up2),[]);
});
test('iskanje najde vse pojavitve in njihove prednike, ne sorodnih vej', () => {
  const t=tree();
  const r=poisciKomponente(t,'B');
  assert.deepEqual(r.zadetki.map(n=>n.vrstica),[3,4]);
  assert.deepEqual([...r.predniki],[1,2]);
  assert.equal(poisciKomponente(t,'neobstojeca').zadetki.length,0);
  assert.equal(poisciKomponente(t,' ').predniki.size,0);
  t.otroci[0].otroci[0].naziv='Žična ščetka velika';
  assert.equal(poisciKomponente(t,'scetka zicna').zadetki[0].vrstica,3);
});
test('hierarhija, produkt količin in preskok nivoja', () => {
  const t = tree();
  assert.equal(t.skupaj,1); assert.equal(t.otroci[0].otroci[0].skupaj,6);
  assert.throws(() => zgradiDrevo([row(1,1,'R',0),row(2,3,'X',1)]), /hierarhija/);
});
test('zaloga sestava pokrije vejo; preostanek se razvije, zaloga lista se ne podvoji', () => {
  const p = materialniPlan(tree(),new Map([stock('A',2),stock('B',2)]));
  assert.equal(p.get('A').prevzem,2);
  assert.equal(p.get('B').potreba,3);
  assert.equal(p.get('B').prevzem,2);
  assert.equal(p.get('B').manjka,1);
});
test('zaloga uporablja fizično in razpoložljivo mejo, brez pričakovanih dobav', () => {
  const p=materialniPlan(tree(),new Map([['A',{zaloga:1,razpolozljiva:10,prosta_zaloga:999,em:'KOS'}]]));
  assert.equal(p.get('A').prevzem,1); assert.equal(p.get('B').potreba,5);
  assert.equal(materialniPlan(tree(),new Map(),false).get('B').potreba,7);
});
test('ident v drugem sestavu ostane strukturna razlika tudi ob enakem skupnem seštevku', () => {
  const a=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',1),row(3,3,'X',1),row(4,2,'B',1)]);
  const b=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',1),row(3,2,'B',1),row(4,3,'X',1)]);
  assert.deepEqual(primerjajStrukturo(a,b).filter(r=>r.sifra==='X').map(r=>[r.pot,r.levo,r.desno]),[['A',1,0],['B',0,1]]);
  assert.equal(primerjajStrukturo(a,a).length,0);
});
test('ponovljeni sestavi se primerjajo s svojimi količinami', () => {
  const a=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',2),row(3,3,'X',3),row(4,2,'A',1),row(5,3,'X',4)]);
  const b=zgradiDrevo([row(1,1,'R',0),row(2,2,'A',3),row(3,3,'X',3)]);
  assert.deepEqual(primerjajStrukturo(a,b).map(r=>[r.sifra,r.levo,r.desno]),[['X',10,9]]);
});
test('aktivni vključujejo posebnost, prazni in ostali statusi so izključeni', () => {
  for(const status of ['AKTIVEN','AKTIVEN s posebnostjo','AKTIVEN s posebnostj']) assert.equal(aktivenIdent({status}),true);
  for(const status of [null,'NEAKTIVEN','IZLOČEN','NEDEFINIRAN','VZORČEN','V ČAKANJU','ZASTARAN','NE OBSTAJA']) assert.equal(aktivenIdent({status}),false);
  assert.equal(aktivenIdent({status:'AKTIVEN',neaktiven:true}),false);
});
test('dejanska ERP izvoza: celoten uvoz brez zapisovanja v bazo', async () => {
  const file = name => new File([fs.readFileSync(path.join(__dirname,'../data',name))], name);
  const {identi,opozorila}=await preberiIdenteXlsx(file('Identi.xlsx'));
  const {vrstice,opozorila: opozorilaKos}=await preberiKosovniceXlsx(file('Kosovnice.xlsx'));
  assert.equal(opozorilaKos.length,1);
  assert.equal(vrstice.filter(v=>v.sifra.startsWith('RISP:')).length,62);
  assert.equal(identi.length,8975); assert.equal(opozorila.length,1); assert.equal(vrstice.length,136075);
  assert.equal(vrstice.filter(v=>v.nivo===1).length,2399);
  assert.equal(identi[0].risp_sifra,'11050');
  assert.equal(identi[0].sifra,'098-15002054');
  console.log(`${identi.length} identov, ${vrstice.length} vrstic, 2399 veljavnih dreves.`);
  const koren = sifra => {const r=vrstice.find(r=>r.nivo===1&&r.sifra===sifra);return zgradiDrevo(vrstice.filter(v=>v.izdelek===r.izdelek));};
  const desni=koren('100-301.2001'), levi=koren('100-301.2002');
  const drzala=n=>[n,...n.otroci.flatMap(drzala)].filter(r=>r.sifra==='096-10191');
  // V izvirnem Excelu: 4 v nivo2 + 5 neposredno pod sestavom desnih vrat.
  assert.deepEqual(drzala(desni).map(r=>r.skupaj),[4,5]);
  assert.deepEqual(drzala(levi).map(r=>r.skupaj),[4]);
  const p=izracunajPredelavo(levi,desni,5,new Map());
  assert.equal(p.vrstice.filter(r=>r.sifra==='096-10191').reduce((s,r)=>s+r.potreba,0),25);
  // Ista šifra je lahko hkrati potrebna in vrnjena samo, ce je pod polizdelkom ali barvanjem.
  const vPotrebi=new Set(p.vrstice.filter(r=>!r.sestav).map(r=>r.sifra));
  assert.deepEqual(p.vrni.filter(r=>vPotrebi.has(r.sifra)&&r.vrsta==='vrni'&&!r.pot.split(' / ').slice(1,-1).some(s=>/^09[67]-/.test(s))).map(r=>r.sifra),[]);
  // 100-165: WT -> brez WT vrne samo črpalko vlaženja; UP2 -> nebarvana naroči novo osnovo.
  const k165=s=>koren(s);
  const wt=izracunajPredelavo(k165('100-165.0000010'),k165('100-165.0000000'),1,new Map());
  assert.equal(wt.vrstice.length,0);assert.deepEqual(wt.vrni.filter(r=>!r.vSestavu).map(r=>r.sifra),['099-20001141']);
  assert.equal(wt.vrni.filter(r=>r.vSestavu).length,9);
  const up2=izracunajPredelavo(k165('100-165.1002'),k165('100-165.0000000'),1,new Map());
  assert.ok(up2.vrni.some(r=>r.sifra==='097-10317'&&r.vrsta==='barvan'));
  assert.ok(up2.vrstice.some(r=>r.sifra==='097-10178'));
  const vUp2=izracunajPredelavo(k165('100-165.0000000'),k165('100-165.1002'),1,new Map());
  assert.deepEqual(vUp2.barvanje.map(r=>r.osnova).sort(),['096-10343','097-10178']);
  assert.equal(opozorilaPredelave(k165('100-165.1005'),k165('100-165.0000000')).length,2);
  assert.equal(opozorilaPredelave(k165('100-165.1002'),k165('100-165.0000000')).length,0);
  assert.ok(p.vrstice.some(r=>r.naziv.includes('Vrata desna - zvarjenec')));
  const wb=await predelavaExcel(p);
  assert.deepEqual(wb.worksheets.map(w=>w.name),['Za izpis','Hierarhija','Odmontiraj in vrni','Ponovna uporaba','Navodila']);
  const X=require('xlsx');const roundtrip=X.read(Buffer.from(await wb.xlsx.writeBuffer()),{type:'buffer'});
  assert.equal(roundtrip.Sheets.Hierarhija.B5.v,p.vrstice[0].sifra);
  assert.equal(roundtrip.Sheets['Za izpis'].A4.v,'1  Proizvodnja – odpri proizvodni nalog (PN)');
  // Vrata UP1 -> nebarvana: uporabnik ve, da zadostuje nov ročaj. Odkljuka steklo, držala in vijake;
  // njihovi pari (staro steklo, držala, vijaki) ostanejo v izdelku, vrne se samo barvan ročaj.
  const vr=izracunajPredelavo(k165('100-165.0005010'),k165('100-165.0000000'),1,new Map());
  const id=s=>vr.vrstice.find(r=>r.sifra===s).id, vid=s=>vr.vrni.find(r=>r.sifra===s).id;
  assert.equal(vr.vrstice.find(r=>r.sifra==='099-10135').ukrep,'sestav');
  assert.equal(vr.vrstice.find(r=>r.sifra==='097-10178').ukrep,'proizvodnja');
  assert.equal(vr.vrstice.find(r=>r.sifra==='096-10328').za,'097-10178');
  assert.equal(vr.vrstice.find(r=>r.sifra==='060-10118').ukrep,'nabava');
  const izb=izberiPredelavo(vr,new Set(['027-10089','098-10055','060-10202'].map(id)));
  assert.deepEqual(izb.vrstice.filter(r=>r.stars===id('099-10135')).map(r=>r.sifra),['096-10343']);
  assert.deepEqual(izb.vrni.filter(r=>['027-10074','098-30102100','060-10159'].includes(r.sifra)),[]);
  // V vratih je ostalo samo ročaj: iz starih vrat se vrne samo barvan ročaj, deli brez para (vzmet, distančnik ...) ostanejo.
  assert.deepEqual(izb.vrni.filter(r=>r.stars===vid('099-10094')).map(r=>r.sifra),['097-10107']);
  assert.ok(izb.vrni.some(r=>r.sifra==='099-10094'));
  assert.ok(izb.vrni.some(r=>r.sifra==='099-20001141'));
  // Brez izbire ostane vračilo po kosovnici.
  assert.equal(izberiPredelavo(vr,new Set()).vrni.length,vr.vrni.length);
  assert.equal(izb.izpusceno.vrni.find(r=>r.sifra==='027-10074').namesto,'027-10089');
  // Ročni popravek: vzmet ostane; cela vrata niso potrebna -> stara vrata ostanejo cela.
  assert.ok(!izberiPredelavo(vr,new Set(),new Map([[vid('029-06167'),true]])).vrni.some(r=>r.sifra==='029-06167'));
  const brezVrat=izberiPredelavo(vr,new Set([id('099-10135')]));
  assert.ok(!brezVrat.vrni.some(r=>['099-10094','029-06167','097-10107'].includes(r.sifra)));
  assert.ok(!brezVrat.vrstice.some(r=>r.sifra==='096-10343'));
  const wbVr=await predelavaExcel(izb);
  if(process.env.PREDELAVA_PRIMER==='1') {const dir=path.join(__dirname,'../artifacts');fs.mkdirSync(dir,{recursive:true});await wb.xlsx.writeFile(path.join(dir,'Predelava_100-301.2002_v_100-301.2001_5kos.xlsx'));await wbVr.xlsx.writeFile(path.join(dir,'Predelava_100-165.0005010_v_100-165.0000000_1kos.xlsx'));}
  console.log('Predelava 5 peci: '+p.vrstice.length+' preostalih vrstic, '+p.uporabljeno.length+' povezav ponovne uporabe.');
});
test('ovoj celega izdelka: barvana izvedba vsebuje samo nebarvano', () => {
  const nb=zgradiDrevo([{...row(1,1,'100-330',0),naziv:'Napa HTB-HK'},row(2,2,'097-OHISJE',1),row(3,2,'LED',2)]);
  const up=zgradiDrevo([{...row(1,1,'100-330.1',0),naziv:'Napa HTB-HK UP'},{...row(2,2,'100-330',1),naziv:'Napa HTB-HK'},row(3,3,'097-OHISJE',1),row(4,3,'LED',2)]);
  const p=izracunajPredelavo(nb,up,1,new Map());
  assert.equal(p.vrstice.length,0);assert.equal(p.vrni.length,0);
  assert.deepEqual(p.barvanje.map(r=>[r.sifra,r.izvor,r.vrsta]),[['100-330.1','100-330','izdelek']]);
  const q=izracunajPredelavo(up,nb,1,new Map());
  assert.equal(q.uporabljeno.length,0);assert.deepEqual(q.vrni.map(r=>[r.sifra,r.vrsta]),[['100-330.1','barvan']]);
});
test('predelava: ukrep po zalogi in klasifikaciji, PN z razclenitvijo', () => {
  const vir=zgradiDrevo([row(1,1,'100-V',0),row(2,2,'099-A',1),row(3,3,'010-SKUPNI',2),row(4,3,'010-STARI',1)]);
  const cilj=zgradiDrevo([row(11,1,'100-C',0),row(12,2,'099-B',1),row(13,3,'010-SKUPNI',2),row(14,3,'096-NOV',1),row(15,4,'010-PLOC',1),
    row(16,2,'096-ZALOGA',1),row(17,3,'010-X',1),row(18,2,'097-DELNO',2),row(19,3,'010-Y',3),row(20,2,'098-KOOP',1),row(21,2,'060-VIJAK',4)]);
  const z=new Map([stock('099-B',5),stock('096-ZALOGA',3),stock('097-DELNO',1),stock('010-PLOC',10),stock('010-Y',1),stock('060-VIJAK',1)]);
  const p=izracunajPredelavo(vir,cilj,1,z), v=s=>p.vrstice.find(r=>r.sifra===s);
  // Sestav s skupnimi deli ostane: ni PN in ne prevzame se cel sestav, čeprav je na zalogi.
  assert.equal(v('099-B').ukrep,'sestav'); assert.equal(v('099-B').prevzem,0);
  // Polizdelek, ki ni na zalogi: PN, pod njim material iz skladišča.
  assert.equal(v('096-NOV').ukrep,'proizvodnja');
  assert.deepEqual([v('010-PLOC').ukrep,v('010-PLOC').za,v('010-PLOC').prevzem],['skladisce','096-NOV',1]);
  // Na zalogi: ena vrstica iz skladišča, brez razčlenitve.
  assert.equal(v('096-ZALOGA').ukrep,'skladisce'); assert.equal(v('010-X'),undefined);
  // Delno na zalogi: 1 iz zaloge, PN za 1, material samo za preostali kos.
  assert.deepEqual([v('097-DELNO').ukrep,v('097-DELNO').prevzem,v('097-DELNO').manjka],['proizvodnja',1,1]);
  assert.deepEqual([v('010-Y').potreba,v('010-Y').prevzem,v('010-Y').manjka,v('010-Y').ukrep],[3,1,2,'nabava']);
  // 098 in material: naroči, če manjka; delna zaloga ostane prevzem.
  assert.equal(v('098-KOOP').ukrep,'nabava');
  assert.deepEqual([v('060-VIJAK').prevzem,v('060-VIJAK').manjka,v('060-VIJAK').ukrep],[1,3,'nabava']);
  // Par: 096-NOV nadomesti 010-STARI? Ne - različna klasifikacija, zato ni para.
  assert.deepEqual(p.pari.filter(([n])=>n===14),[]);
});
