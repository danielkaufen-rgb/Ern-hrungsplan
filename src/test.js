const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const fails = [];
function ok(cond, msg){ if(!cond) fails.push(msg); else console.log('  ✓ ' + msg); }
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ep3-shop', JSON.stringify({'0': true, '5': true, '12': true})); sessionStorage.setItem('seeded', '1'); } });
  await page.goto(FILE);
  ok((await page.textContent('#shopCount')) === '0 von 13', 'Alte Index-Häkchen werden ignoriert');
  ok(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ep3-shop'))).length) === 0, 'Alte Index-Häkchen werden aufgeräumt');
  const vis = async () => page.evaluate(() => { const p = [...document.querySelectorAll('.page')].filter(x => !x.hidden); return p.map(x => x.getAttribute('data-route')).join(','); });
  const cur = async () => page.evaluate(() => { const a = document.querySelector('.tabbar [aria-current="page"]'); return a && a.getAttribute('data-tab'); });
  ok(await vis() === 'heute', 'Start zeigt Heute');
  ok((await page.$$eval('#todayList .row', r => r.length)) === 3, 'Heute hat 3 Mahlzeiten');
  // Heute -> Rezept -> zurück
  await page.click('#todayList .row >> nth=1');
  await page.waitForTimeout(100);
  const r1 = await vis();
  ok(r1.startsWith('r/'), 'Tippen auf Mahlzeit öffnet Rezept (' + r1 + ')');
  ok(await cur() === 'heute', 'Tab bleibt Heute');
  ok((await page.textContent(`[data-route="${r1}"] .back-t`)) === 'Heute', 'Zurück heißt Heute');
  await page.click(`[data-route="${r1}"] .back`);
  await page.waitForTimeout(150);
  ok(await vis() === 'heute', 'Zurück führt zu Heute');
  // Rezepte-Tab, Segment, Filter
  await page.click('.tabbar [data-tab="rezepte"]');
  await page.click('#seg [data-cat="shakes"]');
  ok(await page.evaluate(() => location.hash) === '#rezepte/shakes', 'Segment schreibt #rezepte/shakes');
  ok(await page.evaluate(() => [...document.querySelectorAll('#pg-rezepte .cat')].filter(c => !c.hidden).map(c => c.dataset.cat).join()) === 'shakes', 'Nur Shakes sichtbar');
  ok(!(await page.$('#seg [data-cat="snacks"]')), 'Keine Snacks-Kategorie mehr');
  await page.click('#seg [data-cat="mittagessen"]');
  await page.click('#pg-rezepte .cat[data-cat="mittagessen"] .chip[data-f="rice"]');
  ok((await page.$$eval('#pg-rezepte .cat[data-cat="mittagessen"] .rrow:not(.hide)', r => r.length)) === 2, 'Filter Reis zeigt 2');
  await page.click('#pg-rezepte .cat[data-cat="mittagessen"] .chip[data-f="pasta"]');
  ok((await page.$$eval('#pg-rezepte .cat[data-cat="mittagessen"] .rrow:not(.hide)', r => r.length)) === 2, 'Filter Nudeln zeigt 2');
  await page.click('#pg-rezepte .cat[data-cat="mittagessen"] .chip[data-f="hand"]');
  ok((await page.$$eval('#pg-rezepte .cat[data-cat="mittagessen"] .rrow:not(.hide)', r => r.length)) === 3, 'Filter Airfryer zeigt 3');
  await page.click('#pg-rezepte .cat[data-cat="mittagessen"] .chip[data-f="all"]');
  await page.click('#seg [data-cat="suesses"]');
  ok((await page.$$eval('#pg-rezepte .cat[data-cat="suesses"] .rrow', r => r.length)) === 12, 'Süßes hat 12 Rezepte');
  await page.click('#pg-rezepte .cat[data-cat="suesses"] .chip[data-f="pan"]');
  ok((await page.$$eval('#pg-rezepte .cat[data-cat="suesses"] .rrow:not(.hide)', r => r.length)) === 5, 'Filter Herd zeigt 5');
  await page.click('#pg-rezepte .cat[data-cat="suesses"] .chip[data-f="all"]');
  ok((await page.textContent('#pg-rezepte a[href="#r/x-erdbeer-skyr-rinde-mit-schokolade"]')).includes('kcal/Portion'), 'Skyr-Rinde zeigt kcal pro Portion');
  ok((await page.$$eval('[data-route="r/x-erdbeer-kaesekuchen-quesadilla-mit-warmer-erdbeersosse"] .sub', s => s.length)) >= 10, 'Quesadilla hat einzelne Handgriffe');
  // Suche
  await page.fill('#q', 'reis');
  await page.waitForTimeout(50);
  const hits = await page.$$eval('#pg-rezepte .rrow', rs => rs.filter(r => r.offsetParent !== null).map(r => r.getAttribute('href')));
  ok(hits.includes('#r/m-burrito'), 'Suche "reis" findet die Burrito-Pfanne: ' + hits.join(' '));
  await page.fill('#q', 'zimt');
  const hits2 = await page.$$eval('#pg-rezepte .rrow', rs => rs.filter(r => r.offsetParent !== null).length);
  ok(hits2 >= 5, 'Suche "zimt" findet mehrere Rezepte (' + hits2 + ')');
  await page.fill('#q', 'xyzxyz');
  ok(await page.isVisible('#noRes'), 'Keine Treffer-Hinweis');
  await page.click('#qx');
  ok(await page.evaluate(() => [...document.querySelectorAll('#pg-rezepte .cat')].filter(c => !c.hidden).length) === 1, 'Suche geleert: eine Kategorie');
  // Rezept aus Liste, Schritte abhaken
  await page.click('#seg [data-cat="mittagessen"]');
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.click('#pg-rezepte a[href="#r/m-maccheese"]');
  await page.waitForTimeout(100);
  ok(await vis() === 'r/m-maccheese', 'Mac & Cheese geöffnet');
  ok((await page.textContent('[data-route="r/m-maccheese"] .back-t')) === 'Rezepte', 'Zurück heißt Rezepte');
  await page.click('[data-route="r/m-maccheese"] li[data-step="m-maccheese:0"] .stepck');
  await page.click('[data-route="r/m-maccheese"] li[data-step="m-maccheese:2"] .stepck');
  ok((await page.textContent('[data-route="r/m-maccheese"] .sc')) === '2 von 7', 'Zähler 2 von 7');
  ok(await page.$eval('[data-route="r/m-maccheese"] li[data-step="m-maccheese:0"]', li => li.classList.contains('done') && getComputedStyle(li.querySelector('.stt')).textDecorationLine.includes('line-through') && !getComputedStyle(li.querySelector('.st')).textDecorationLine.includes('line-through')), 'Schritt durchgestrichen, Hinweis nur grau');
  await page.goBack();
  await page.waitForTimeout(150);
  ok(await vis() === 'rezepte', 'Browser-Zurück führt zur Liste');
  const sy = await page.evaluate(() => window.scrollY);
  ok(sy > 300, 'Scrollposition der Liste wiederhergestellt (' + sy + ')');
  // Einkauf
  await page.click('.tabbar [data-tab="einkauf"]');
  const groupsShown = () => page.$$eval('#shopLists .sg', s => s.filter(x => x.offsetParent !== null).map(x => x.querySelector('h2').textContent).join());
  await page.waitForFunction(() => !document.getElementById('pg-einkauf').hidden);
  const g0 = await groupsShown();
  ok(g0 === 'Jede Woche', 'Einkauf startet mit „Diese Woche“ ' + g0 + ' ' + await page.evaluate(() => location.hash + ' ' + localStorage.getItem('ep-shop-view')));
  for (const i of [0, 3, 7]) await page.locator('label.ck').nth(i).click();
  ok((await page.textContent('#shopCount')) === '3 von 13', 'Diese Woche: 3 von 13');
  await page.click('#shopSeg [data-view="vorrat"]');
  ok(!(await groupsShown()).includes('Jede Woche') && (await groupsShown()).startsWith('Vorrat'), 'Vorrat blendet „Jede Woche“ aus');
  await page.locator('label.ck').nth(20).click();
  ok((await page.textContent('#shopCount')) === '1 von 49', 'Vorrat zählt für sich: 1 von 49');
  await page.click('#shopSeg [data-view="alles"]');
  ok((await page.textContent('#shopCount')) === '4 von 62', 'Alles: 4 von 62');
  ok((await page.$$eval('.ck.done', x => x.length)) === 4, '4 Einträge durchgestrichen');
  await page.click('#hideDone');
  ok((await page.$$eval('.ck.done', x => x.filter(e => e.offsetParent !== null).length)) === 0, 'Erledigte ausgeblendet');
  // Theme
  await page.click('#pg-einkauf [data-theme-toggle]');
  const th = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  // Reload: alles noch da?
  await page.reload();
  await page.waitForTimeout(150);
  ok(await vis() === 'einkauf', 'Reload bleibt auf Einkauf');
  ok((await page.textContent('#shopCount')) === '4 von 62', 'Einkauf nach Reload gespeichert, Ansicht auch');
  ok(await page.evaluate(() => document.getElementById('shopLists').classList.contains('hide-done')), 'Ausblenden gespeichert');
  ok(await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === th, 'Theme gespeichert (' + th + ')');
  await page.click('#hideDone');
  await page.click('#shopSeg [data-view="woche"]');
  await page.click('[data-reset="shop"]');
  await page.click('#shopSeg [data-view="alles"]');
  ok((await page.textContent('#shopCount')) === '1 von 62', 'Zurücksetzen gilt nur für die Ansicht, der Vorrat bleibt abgehakt');
  await page.click('[data-reset="shop"]');
  ok((await page.textContent('#shopCount')) === '0 von 62', 'Zurücksetzen');
  // Schritte nach Reload + Ablauf
  await page.evaluate(() => { location.hash = 'r/m-maccheese'; });
  await page.waitForTimeout(100);
  ok((await page.textContent('[data-route="r/m-maccheese"] .sc')) === '2 von 7', 'Schritte nach Reload gespeichert');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('ep-steps')); s['m-maccheese:0'] = Date.now() - 2*3600*1000 - 1000; localStorage.setItem('ep-steps', JSON.stringify(s)); });
  await page.reload();
  await page.waitForTimeout(100);
  ok((await page.textContent('[data-route="r/m-maccheese"] .sc')) === '1 von 7', 'Abgelaufener Schritt nach 2 Std weg');
  // Handgriffe einzeln abhaken
  await page.evaluate(() => { location.hash = 'r/f-ruehrei'; });
  await page.waitForTimeout(100);
  const S0 = '[data-route="r/f-ruehrei"] li[data-step="f-ruehrei:0"]';
  const nSub = await page.$$eval(S0 + ' .sub', s => s.length);
  ok(nSub >= 3, 'Schritt 1 ist in einzelne Handgriffe geteilt (' + nSub + ')');
  ok((await page.$$eval('[data-route="r/f-ruehrei"] .kv', k => k.map(x => x.textContent))).includes('Stufe 4 von 9'), 'Herdstufe hervorgehoben');
  await page.locator(S0 + ' .sub').nth(0).click();
  ok(await page.$eval(S0, li => !li.classList.contains('done') && li.querySelector('.sub').classList.contains('done')), 'Ein Handgriff abgehakt, Schritt noch offen');
  for (let j = 1; j < nSub; j++) await page.locator(S0 + ' .sub').nth(j).click();
  ok(await page.$eval(S0, li => li.classList.contains('done')) && (await page.textContent('[data-route="r/f-ruehrei"] .sc')) === '1 von 4', 'Alle Handgriffe abgehakt: Schritt erledigt');
  await page.locator(S0 + ' .sub').nth(1).click();
  ok(await page.$eval(S0, li => !li.classList.contains('done') && [...li.querySelectorAll('.sub')].filter(x => x.classList.contains('done')).length === li.querySelectorAll('.sub').length - 1), 'Handgriff wieder offen: Schritt offen, die anderen bleiben');
  await page.reload();
  await page.waitForTimeout(100);
  ok(await page.$eval(S0, li => li.querySelectorAll('.sub.done').length === li.querySelectorAll('.sub').length - 1), 'Handgriffe nach Reload gespeichert');
  await page.click('[data-route="r/f-ruehrei"] .sreset');
  ok(await page.$eval(S0, li => li.querySelectorAll('.sub.done').length === 0), 'Zurücksetzen leert auch die Handgriffe');
  // Wrap-Pizza und Halloumi-Blech statt Bolognese und Hack-Nudeln
  for (const [rid, n] of [['m-wrap-pizza', 8], ['m-halloumi-blech', 7]]) {
    await page.evaluate(r => { location.hash = 'r/' + r; }, rid);
    await page.waitForTimeout(100);
    ok(await vis() === 'r/' + rid, rid + ' geöffnet');
    ok((await page.textContent(`[data-route="r/${rid}"] .sc`)) === `0 von ${n}`, `${rid}: ${n} Schritte`);
    ok((await page.$$eval(`[data-route="r/${rid}"] .sub`, s => s.length)) >= 25, rid + ': einzelne Handgriffe');
    ok(await page.$eval(`[data-route="r/${rid}"] ol.steps`, ol => (ol.textContent.match(/Runde im Airfryer: \d+ °C/g) || []).length === 3 && !/Topf|Wasserkocher|Fleisch braten|Hack/.test(ol.textContent)), rid + ': drei Airfryer-Runden mit Temperatur, kein Topf');
    ok(await page.$eval(`[data-route="r/${rid}"] .r-ing`, e => /Dip \(kalt, kommt nicht in den Airfryer\)/.test(e.textContent)), rid + ': Dip als kalte Gruppe');
  }
  ok(!(await page.$('[data-route="r/m-bolognese"]')) && !(await page.$('[data-route="r/m-paprika-hack"]')), 'Bolognese und Hack-Nudeln sind raus');
  ok(!(await page.evaluate(() => /Bolognese|Hack-Nudeln|Rinderhack/.test(document.body.textContent))), 'Keine Reste von Bolognese und Hack-Nudeln');
  ok(!(await page.$('[data-route="r/m-cheeseburger"]')), 'Cheeseburger ist raus');
  ok(await page.$eval('[data-route="r/m-maccheese"] .r-ing', e => /Gurken-Paprika-Salat mit Mozzarella \(kalt\)/.test(e.textContent)) && await page.$eval('[data-route="r/m-wrap-pizza"] .r-ing', e => /Gurken-Mozzarella-Salat mit Balsamico \(kalt\)/.test(e.textContent)), 'Gurkensalat bei Mac & Cheese und Pizza');
  ok(!!(await page.$('[data-route="r/x-winter-obstsalat-mit-vanille-skyr"]')), 'Obstsalat bei Süßes');
  // Hygiene: rohes Hähnchen kommt in jedem Rezept als Letztes aufs Brett
  for (const rid of ['m-maccheese', 'm-burrito', 'm-gyros-bowl', 'm-tomaten-pasta']) {
    const late = await page.$eval(`[data-route="r/${rid}"] ol.steps`, ol => {
      const acts = [...ol.querySelectorAll('.stx, .st1')].map(e => e.textContent);
      const i = acts.findIndex(a => /Hähnchen.*schneiden/.test(a));
      return i < 0 ? ['kein Hähnchen-Schritt'] : acts.slice(i + 1).filter(a => /schneiden|würfeln|vierteln|reiben/.test(a) && !/Kochbeutel|Grana|Hähnchen/.test(a));
    });
    ok(late.length === 0, rid + ': Hähnchen zuletzt aufs Brett ' + late.join(' | '));
  }
  ok(!(await page.$('[data-route="r/f-oats"]')) && !(await page.$('[data-route="r/f-spiegelei"]')), 'Overnight Oats und Spiegelei sind raus');
  ok(!(await page.evaluate(() => /Overnight Oats|Spiegelei|\bOats\b/.test(document.body.textContent))), 'Keine Reste von Oats und Spiegelei');
  ok(!(await page.$eval('[data-route="r/f-ruehrei"] .r-ing', e => /Vollkornbrot|Brot/.test(e.textContent))), 'Rührei ohne Brot');
  ok(!(await page.evaluate(() => /TK-Mais|450 g/.test(document.querySelector('#pg-einkauf').textContent + document.querySelector('#pg-r-m-burrito').textContent))), 'Packungsgrößen: kein TK-Mais, kein 450-g-Skyr');
  ok(await page.$eval('#pg-einkauf', e => /3 × 500 g/.test(e.textContent) && /255 g abgetropft/.test(e.textContent) && /285 g abgetropft/.test(e.textContent)), 'Packungsgrößen wie beim Einkauf');
  ok((await page.$$eval('#pg-rezepte .cat[data-cat="fruehstueck"] .rrow', r => r.length)) === 3, 'Frühstück hat 3 Rezepte');
  ok(!(await page.evaluate(() => /Cheeseburger|Pommes|Brötchen|Branntweinessig/.test(document.body.textContent))), 'Keine Reste vom Cheeseburger');
  // Burrito ohne Hähnchen, nur Airfryer
  await page.evaluate(() => { location.hash = 'r/m-halloumi-burrito'; });
  await page.waitForTimeout(100);
  ok(await vis() === 'r/m-halloumi-burrito', 'Halloumi-Burrito geöffnet');
  ok((await page.textContent('[data-route="r/m-halloumi-burrito"] .sc')) === '0 von 8', 'Halloumi-Burrito: 8 Schritte');
  ok(await page.$eval('[data-route="r/m-halloumi-burrito"] li[data-step="m-halloumi-burrito:7"] .stt', b => b.textContent.includes('180 °C, 7 bis 8 Minuten')), 'Halloumi-Burrito: zweite Runde mit Zeit im Titel');
  ok(await page.$eval('[data-route="r/m-halloumi-burrito"] .r-ing', e => e.textContent.includes('Salsa (kalt, kommt nicht in den Airfryer)')), 'Halloumi-Burrito: Salsa als eigene kalte Gruppe');
  ok(!(await page.$eval('[data-route="r/m-halloumi-burrito"] ol.steps', ol => /Wasserkocher|Topf|Pfanne|Herd|Hähnchen|Linsen/.test(ol.textContent))), 'Halloumi-Burrito: nur Airfryer, ohne Hähnchen');
  ok(!(await page.evaluate(() => /Hähnchen-Burrito|Hähnchen-Linsen|Rote Linsen/.test(document.body.textContent))), 'Keine Reste vom Hähnchen-Burrito');
  // 6.19: kein Fleisch einfrieren, zwei Burritos, 300 ml Milch, Beeren aufkochen, Runden, Preis, Wechselwoche
  const txt = await page.evaluate(() => [...document.querySelectorAll('.page')].map(p => ({ r: p.dataset.route, s: [...p.querySelectorAll('.stx, .st1, .cue, .tip, .note, .foot, small, .mrow, .mise, p, td')].map(e => e.textContent) })));
  const allT = txt.flatMap(p => p.s.map(s => p.r + ': ' + s));
  const sentences = allT.flatMap(s => s.split(/(?<=[.!?])\s+/));
  const meatIce = sentences.filter(s => /Hähnchen|Fleisch|Mittwoch-Portion/.test(s) && /einfrier|auftau|gefror|Gefrier/i.test(s) && !/musst du nichts|bleibt nichts|Zwei Lagen|Gefrierbeutel/.test(s));
  ok(meatIce.length === 0, 'Nirgends Fleisch einfrieren oder auftauen ' + meatIce.join(' | '));
  const rawB = allT.filter(s => /beere/i.test(s) && /antau|auftau|aufgetaut|gefrorene Beeren/i.test(s));
  ok(rawB.length === 0, 'TK-Beeren werden nirgends roh aufgetaut ' + rawB.join(' | '));
  for (const rid of ['f-skyrbowl', 'a-beeren-shake', 'x-winter-obstsalat-mit-vanille-skyr', 'x-erdbeer-skyr-rinde-mit-schokolade', 'x-schoko-quark-mousse-mit-beeren'])
    ok(await page.$eval(`[data-route="r/${rid}"] ol.steps`, ol => /beeren[^.]*\. [^.]*|aufkochen/i.test(ol.textContent) && /aufkochen/.test(ol.textContent) && /sprudelnd kochen/.test(ol.textContent)), rid + ': Beeren werden aufgekocht');
  for (const rid of ['a-beeren-shake', 'a-schoko-shake', 'a-bananen-shake', 'a-vanille-shake'])
    ok(await page.$eval(`[data-route="r/${rid}"]`, e => /300 ml/.test(e.querySelector('.r-ing').textContent) && /Erst 300 ml kalte Milch/.test(e.querySelector('ol.steps').textContent)), rid + ': 300 ml Milch');
  const vz = await page.$$eval('.page[data-kind="recipe"]', ps => ps.filter(p => /Vanillezucker/.test(p.querySelector('.r-ing').textContent)).map(p => p.dataset.route).join());
  ok(vz === 'r/a-vanille-shake', 'Vanillezucker nur im Vanille-Shake (' + vz + ')');
  ok(await page.$eval('[data-route="r/m-halloumi-burrito"]', e => /2 Stück/.test(e.querySelector('.r-ing').textContent) && /Beide Burritos wenden/.test(e.querySelector('ol.steps').textContent)), 'Halloumi-Burrito: zwei Stück');
  for (const [rid, n] of [['m-halloumi-burrito', 2], ['m-wrap-pizza', 3], ['m-halloumi-blech', 3]]) {
    const same = await page.$eval(`[data-route="r/${rid}"]`, e => {
      const rows = [...e.querySelectorAll('.rounds tbody tr')].map(r => [r.children[2].textContent, r.children[3].textContent.replace(/ Min|–.*/g, '')]);
      const steps = e.querySelector('ol.steps').textContent;
      return { n: rows.length, ok: rows.every(([t, m]) => steps.includes(t) && new RegExp('(^|[^0-9])' + m + ' (bis \\d+ )?Minuten').test(steps)) };
    });
    ok(same.n === n && same.ok, rid + ': Runden-Tabelle passt zu den Schritten');
  }
  ok((await page.$$eval('.page[data-kind="recipe"]', ps => ps.filter(p => !/\d,\d\d €/.test(p.querySelectorAll('.stat')[3].textContent)).length)) === 0, 'Jedes Rezept nennt den Preis');
  ok((await page.$$eval('.rrow .rcap', cs => cs.filter(c => !/\d,\d\d €/.test(c.textContent)).length)) === 0, 'Preis steht auch in der Rezeptliste');
  const fits = await page.$$eval('.fit', f => f.map(x => x.textContent).filter(x => /[{}]/.test(x)));
  ok(fits.length === 0, 'Süßes: Tageswerte sind eingesetzt');
  // 6.21: Brösel, Hähnchen allein braten, Sa und So verschieden
  ok(await page.$eval('[data-route="r/m-maccheese"]', e => /Vollkornbrot/.test(e.querySelector('.r-ing').textContent) && /Knusper-Brösel/.test(e.querySelector('ol.steps').textContent)), 'Mac & Cheese mit Bröseln');
  ok(await page.$eval('[data-route="r/m-burrito"] ol.steps', e => /In einer Lage/.test(e.textContent) && /Kakao/.test(e.textContent)), 'Reispfanne: Hähnchen allein braten, Kakao');
  const PL = await page.evaluate(() => WEEK.map(d => d.meals.map(m => m[0])));
  ok(PL[5].every((m, i) => m !== PL[6][i]), 'Samstag und Sonntag sind verschieden: ' + PL[5].join(', ') + ' / ' + PL[6].join(', '));
  ok(new Set(PL.map(d => d[2])).size === 7, 'Sieben verschiedene Shakes: ' + PL.map(d => d[2]).join(', '));
  // Alte Links
  for (const [h, want] of [['#m-gyros-bowl', 'r/m-gyros-bowl'], ['#r/m-cheeseburger', 'heute'], ['#r/m-haehnchen-burrito', 'heute'], ['#r/m-bolognese', 'heute'], ['#r/m-paprika-hack', 'heute'], ['#r/f-oats', 'heute'], ['#r/f-spiegelei', 'heute'], ['#lecker-ohne-salz', 'w/lecker-ohne-salz'], ['#einkauf', 'einkauf'], ['#mittagessen', 'rezepte'], ['#shakes', 'rezepte'], ['#r/a-tuna-melt', 'heute'], ['#r/s-feta-dip', 'heute'], ['#r/a-schoko-shake', 'r/a-schoko-shake'], ['#woche', 'woche'], ['#x-schoko-quark-mousse-mit-beeren', 'r/x-schoko-quark-mousse-mit-beeren']]) {
    await page.evaluate(h => { location.hash = h; }, h);
    await page.waitForTimeout(80);
    ok(await vis() === want, `Link ${h} -> ${want}`);
  }
  ok(await page.evaluate(() => [...document.querySelectorAll('#pg-rezepte .cat')].filter(c => !c.hidden).map(c => c.dataset.cat).join()) !== '', 'Kategorie gesetzt');
  // Woche: Tag wählen
  await page.evaluate(() => { location.hash = 'woche'; });
  await page.click('#days .day[data-day="4"]');
  ok((await page.textContent('#daySum .sum-l')).includes('Freitag'), 'Woche: Freitag gewählt');
  ok((await page.textContent('#dayList')).includes('Halloumi-Burrito'), 'Woche: Freitag mit Halloumi-Burrito');
  ok((await page.$$eval('#dayList .row', r => r.length)) === 3, 'Woche: 3 Mahlzeiten');
  await page.click('#days .day[data-day="5"]');
  ok((await page.textContent('#dayList')).includes('Halloumi-Blech'), 'Woche: Samstag mit Halloumi-Blech');
  await page.click('#days .day[data-day="0"]');
  ok((await page.textContent('#dayList')).includes('Gyros-Bowl'), 'Woche: Montag mit Gyros-Bowl');
  ok((await page.$$eval('#dayMerk .mrow', r => r.length)) >= 1 && (await page.$$eval('#pg-woche .notes .note', n => n.length)) === 3, 'Woche: Nicht vergessen und drei kurze Punkte');
  ok(await page.$$eval('#weekList .wrow', rs => rs.every(r => { const w = r.querySelector('.wd'), t = document.createRange(); t.selectNodeContents(w); return t.getBoundingClientRect().right + 6 <= r.querySelector('.wemo').getBoundingClientRect().left; })), 'Wochentage berühren die Symbole nicht');
  // Alle Rezept-Links in Heute/Woche zeigen auf existierende Seiten
  const bad = await page.evaluate(() => {
    const routes = new Set([...document.querySelectorAll('.page')].map(p => p.dataset.route));
    return [...document.querySelectorAll('a[href^="#r/"], a[href^="#w/"]')].map(a => a.getAttribute('href').slice(1)).filter(h => !routes.has(h));
  });
  ok(bad.length === 0, 'Alle internen Links gültig ' + bad.join(' '));
  ok(await page.$$eval('.nojs', els => els.every(e => getComputedStyle(e).display === 'none')), 'Mit JavaScript: Ersatzinhalte ausgeblendet');
  ok(errs.length === 0, 'Keine JS-Fehler ' + errs.join(' | '));

  // Wechselwoche: zwei aufeinanderfolgende Dienstage, auch über den Jahreswechsel
  const tue = [];
  for (const day of ['2026-12-22', '2026-12-29', '2027-01-05']) {
    const wctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const wp = await wctx.newPage();
    await wp.clock.setFixedTime(new Date(day + 'T12:00:00'));
    await wp.goto(FILE);
    tue.push(await wp.evaluate(() => [document.querySelectorAll('#todayList .rtt')[1].textContent, document.querySelector('#wechsel a').textContent,
      document.querySelector('#weekList .wrow[data-day="1"] .wv b').textContent === document.querySelector('#todaySum .sum-k').textContent.replace(' kcal', ''), document.querySelectorAll('#todayMerk .mrow').length].join('/')));
    await wctx.close();
  }
  ok(tue[0] === 'Burrito-Reispfanne/Burrito-Reispfanne/true/3' && tue[1] === 'Tomaten-Feta-Pasta/Tomaten-Feta-Pasta/true/2' && tue[2] === tue[0], 'Dienstag wechselt jede Woche: ' + tue.join(' · '));
  // Kein Umbruch in den Kacheln, kein horizontales Scrollen
  for (const w of [360, 390, 1440]) {
    const lctx = await browser.newContext({ viewport: { width: w, height: 844 } });
    const lp = await lctx.newPage();
    await lp.goto(FILE);
    const bad2 = await lp.evaluate(() => {
      const out = [];
      document.querySelectorAll('.page').forEach(p => {
        document.querySelectorAll('.page').forEach(x => { x.hidden = x !== p; });
        if (document.documentElement.scrollWidth > innerWidth) out.push(p.dataset.route + ' scrollt');
        p.querySelectorAll('.stat b').forEach(b => { if (b.scrollWidth > b.clientWidth || b.getBoundingClientRect().height > 30) out.push(p.dataset.route + ' ' + b.textContent); });
      });
      return out;
    });
    ok(bad2.length === 0, `Layout ${w} px: keine Umbrüche, kein Überlauf ` + bad2.slice(0, 5).join(' | '));
    await lctx.close();
  }

  // 6.20: Bestand
  {
    const sctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const sp = await sctx.newPage();
    const errs = []; sp.on('pageerror', e => errs.push(e.message));
    const at = async (d, h) => { await sp.clock.setFixedTime(new Date(d + 'T12:00:00')); await sp.goto('about:blank'); await sp.goto(FILE + '#' + h); await sp.waitForTimeout(30); };
    const q = c => sp.evaluate(c => JSON.parse(localStorage.getItem('ep-stock')).q[c], c);
    const box = i => sp.locator(`#shopLists input[data-i="${i}"]`);
    const id = c => sp.evaluate(c => STOCK.items.find(m => m.c === c).i, c);
    await at('2026-12-29', 'bestand');
    ok(await sp.isVisible('#stockPane') && !(await sp.isVisible('#shopPane')), 'Bestand: #bestand öffnet die Ansicht');
    await sp.click('[data-start="1"]');
    const nud = await q('NUD');
    ok(nud === 500, 'Bestand: Start mit einem normalen Einkauf');
    await at('2026-12-29', 'heute');
    const btn = sp.locator('#pg-heute .mealrow .cook').nth(1);
    await btn.click();
    ok((await q('NUD')) < nud, 'Bestand: Gekocht zieht die Nudeln ab');
    await at('2026-12-29', 'r/m-tomaten-pasta');
    ok((await sp.locator('.page:not([hidden]) .cookbtn').getAttribute('aria-pressed')) === 'true', 'Bestand: Rezeptseite kennt den Haken von Heute');
    await at('2026-12-29', 'heute');
    await btn.click();
    ok((await q('NUD')) === nud, 'Bestand: Rückgängig bringt die Nudeln zurück');
    await at('2026-12-29', 'bestand');
    await sp.fill('#stockPane input[data-c="HF"]', '0'); await sp.press('#stockPane input[data-c="HF"]', 'Tab');
    ok((await q('HF')) === 0, 'Bestand: Menge lässt sich eintippen');
    await sp.click('[data-shopv="woche"], #shopSeg [data-v="woche"], .seg button:has-text("Diese Woche")');
    const hf = box(await id('HF'));
    await hf.evaluate(e => e.click());
    ok((await q('HF')) === 1000, 'Bestand: Haferflocken werden doppelt nachgekauft und gebucht');
    await hf.evaluate(e => e.click());
    ok((await q('HF')) === 0, 'Bestand: Haken weg nimmt den Einkauf zurück');
    // Sechs Wochen nur nach der App einkaufen (samstags) und alles kochen: nie darf etwas fehlen
    const short = [];
    const cookDay = () => sp.evaluate(() => {
      const out = [];
      [...document.querySelectorAll('#pg-heute .js-today .cook, #pg-heute .cook')].forEach(b => {
        const before = JSON.parse(localStorage.getItem('ep-stock')).q, k = b.dataset.cookkey, slot = +k.split(':')[1];
        if (b.getAttribute('aria-pressed') === 'true') return;
        const d = new Date(), w = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2024, 0, 1)) / 6048e5) % 2 === 0 ? 1 : 0;
        STOCK.plan[w][(d.getDay() + 6) % 7][slot].split(',').forEach(x => { const [c, n] = x.split(':'); if (c in before && before[c] < +n - 0.021 * (STOCK.items.find(m => m.c === c).one)) out.push(k + ' ' + c + ' ' + before[c] + '<' + n); });
        b.click();
      });
      return out;
    });
    const buy = () => sp.evaluate(() => { let n = 0; document.querySelectorAll('#shopLists .ck:not([hidden]) input').forEach(b => { if (!b.checked && !b.closest('.sg').hidden) { b.click(); n++; } }); return n; });
    await sp.evaluate(() => localStorage.clear());
    await at('2027-01-02', 'bestand'); await sp.click('[data-start="0"]');
    let bought = [], negative = 0;
    for (let i = 0; i < 44; i++) {
      const d = new Date(Date.UTC(2027, 0, 2 + i)), iso = d.toISOString().slice(0, 10);
      if (d.getUTCDay() === 6) { await at(iso, 'einkauf'); await sp.click('.seg button:has-text("Diese Woche")'); bought.push(await buy()); }
      await at(iso, 'heute');
      short.push(...await cookDay());
      negative += await sp.evaluate(() => Object.values(JSON.parse(localStorage.getItem('ep-stock')).q).filter(v => v < 0).length);
    }
    ok(short.length === 0, 'Bestand: 6 Wochen ohne Lücke ' + short.slice(0, 6).join(' | '));
    ok(negative === 0, 'Bestand: nie negative Mengen');
    ok(bought.slice(1).every(n => n > 5 && n < 40), 'Bestand: Einkäufe je Woche ' + bought.join(','));
    const end = await sp.evaluate(() => { const s = JSON.parse(localStorage.getItem('ep-stock')).q; return STOCK.items.filter(m => s[m.c] > 2.2 * m.full).map(m => m.c + ' ' + s[m.c]); });
    ok(end.length === 0, 'Bestand: nichts häuft sich an ' + end.join(' | '));
    ok(errs.length === 0, 'Bestand: keine JS-Fehler ' + errs.slice(0, 2).join(' | '));
    await sctx.close();
  }

  // Ohne JavaScript (Datei-Vorschau auf iPhone, iPad und Mac): Navigation per :target
  const nctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, javaScriptEnabled: false });
  const np = await nctx.newPage();
  await np.goto(FILE);
  const shown = () => np.$$eval('.page', ps => ps.filter(p => getComputedStyle(p).display !== 'none').map(p => p.id));
  ok(!(await np.evaluate(() => document.documentElement.classList.contains('js'))), 'Ohne JS: keine js-Klasse');
  ok((await shown()).length === (await np.$$eval('.page', p => p.length)), 'Ohne JS: alle Seiten untereinander');
  ok((await np.$$eval('#pg-heute .nojs .wrow', r => r.length)) === 7, 'Ohne JS: Heute zeigt die 7 Tage');
  await np.click('.tabbar [data-tab="einkauf"]');
  ok((await shown()).join() === 'pg-einkauf', 'Ohne JS: Tab Einkauf zeigt nur Einkauf');
  ok((await np.$$eval('#shopLists .sg', s => s.filter(x => getComputedStyle(x).display !== 'none').length)) === 5, 'Ohne JS: alle Einkaufsgruppen sichtbar');
  await np.locator('#pg-einkauf label.ck').nth(2).click();
  ok(await np.$eval('#pg-einkauf label.ck:nth-child(3) .cname', e => getComputedStyle(e).textDecorationLine.includes('line-through')), 'Ohne JS: Einkauf abhaken streicht durch');
  await np.click('.tabbar [data-tab="rezepte"]');
  ok((await np.$$eval('#pg-rezepte .cat', cs => cs.filter(c => getComputedStyle(c).display !== 'none').length)) === 4, 'Ohne JS: alle 4 Kategorien sichtbar');
  await np.$eval('#pg-rezepte a[href="#r/m-burrito"]', a => a.scrollIntoView({ block: 'center' }));
  await np.click('#pg-rezepte a[href="#r/m-burrito"]');
  ok((await shown()).join() === 'pg-r-m-burrito', 'Ohne JS: Rezept öffnet als eigene Seite');
  await np.locator('#pg-r-m-burrito .sub').first().click();
  ok(await np.$eval('#pg-r-m-burrito .sub .stx', e => getComputedStyle(e).textDecorationLine.includes('line-through')), 'Ohne JS: Handgriff abhaken streicht durch');
  await np.click('#pg-r-m-burrito .back');
  ok((await shown()).join() === 'pg-rezepte', 'Ohne JS: Zurück führt zu Rezepte');
  await np.click('.tabbar [data-tab="heute"]');
  await np.click('#pg-heute a[href="#tag-4"]');
  ok((await shown()).join() === 'pg-woche' && (await np.$$eval('#tag-4 .row', r => r.length)) === 3, 'Ohne JS: Tag öffnet die Woche mit 3 Mahlzeiten');
  ok(await np.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Ohne JS: kein horizontales Scrollen');
  await nctx.close();
  await browser.close();
  console.log(fails.length ? 'FEHLER:\n' + fails.join('\n') : 'ALLE TESTS OK');
})();
