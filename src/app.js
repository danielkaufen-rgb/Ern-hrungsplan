(function(){
  'use strict';
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } },
    set: function(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  };
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function norm(s){ return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss'); }

  // ---------- Hinweis ----------
  var toastEl = $('#toast'), toastT = null;
  function toast(msg){
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function(){ toastEl.classList.remove('on'); }, 2200);
  }

  // ---------- Hell / Dunkel ----------
  function setTheme(t){
    document.documentElement.setAttribute('data-theme', t);
    try{ localStorage.setItem('ep-theme', t); }catch(e){}
    var m = $('meta[name="theme-color"]');
    if(m) m.content = t === 'dark' ? '#000000' : '#f2f2f7';
  }
  document.addEventListener('click', function(e){
    if(!e.target.closest('[data-theme-toggle]')) return;
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  // ---------- Seiten und Navigation ----------
  var pages = {};
  $$('.page').forEach(function(p){ pages[p.getAttribute('data-route')] = p; });
  var TABS = ['heute', 'rezepte', 'woche', 'einkauf', 'wissen'];
  var TABNAME = {heute:'Heute', rezepte:'Rezepte', woche:'Woche', einkauf:'Einkauf', wissen:'Wissen'};
  var segBtns = $$('#seg [data-cat]');
  var CATS = segBtns.map(function(b){ return b.getAttribute('data-cat'); });
  var cat = (function(){
    var h = new Date().getHours() + new Date().getMinutes() / 60;
    return h < 10.5 ? 'fruehstueck' : h < 15 ? 'mittagessen' : 'shakes';
  })();
  var setShopView = null;
  var curRoute = null, curTab = 'heute', stack = [], scrolls = {}, ownerOf = {};
  var tabLast = {}; TABS.forEach(function(t){ tabLast[t] = t; });

  function isRoot(r){ return TABS.indexOf(r) >= 0; }
  function rootHash(tab){ return tab === 'rezepte' ? 'rezepte/' + cat : tab; }
  function parse(h){
    h = (h || '').replace(/^#\/?/, '');
    try{ h = decodeURIComponent(h); }catch(e){}
    if(!h) return {route:'heute'};
    var m = h.match(/^rezepte(?:\/(.+))?$/);
    if(m) return {route:'rezepte', cat: CATS.indexOf(m[1]) >= 0 ? m[1] : null};
    if(h === 'bestand') return {route:'einkauf', shop:'bestand'};
    if(pages[h]) return {route:h};
    if(pages['r/' + h]) return {route:'r/' + h};
    if(CATS.indexOf(h) >= 0) return {route:'rezepte', cat:h};
    if(pages['w/' + h]) return {route:'w/' + h};
    return {route:'heute'};
  }
  function ownerFor(route){
    var from = curRoute === null ? null : curTab;
    if(isRoot(route)) return route;
    if(route.indexOf('w/') === 0) return from === 'heute' ? 'heute' : 'wissen';
    if(route.indexOf('r/') === 0) return (from === 'heute' || from === 'woche') ? from : 'rezepte';
    return 'heute';
  }
  function show(route, dir){
    var page = pages[route];
    if(!page) return;
    if(curRoute) scrolls[curRoute] = window.scrollY;
    var tab = isRoot(route) ? route : (dir === 'pop' && ownerOf[route]) ? ownerOf[route] : ownerFor(route);
    ownerOf[route] = tab;
    tabLast[tab] = route;
    curTab = tab;
    Object.keys(pages).forEach(function(k){
      if(k === route || pages[k].hidden) return;
      pages[k].hidden = true;
      pages[k].classList.remove('scrolled', 'titled');
    });
    page.hidden = false;
    var back = $('.back', page);
    if(back){
      $('.back-t', back).textContent = TABNAME[tab];
      back.setAttribute('href', '#' + rootHash(tab));
      back.setAttribute('aria-label', 'Zurück zu ' + TABNAME[tab]);
    }
    $$('[data-tab]').forEach(function(a){
      if(a.getAttribute('data-tab') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var prevRoute = curRoute;
    curRoute = route;
    document.title = (page.getAttribute('data-title') || 'Ernährungsplan') + ' · Ernährungsplan';
    if(prevRoute !== null && prevRoute !== route && !reduceMotion){
      var cls = dir === 'pop' ? 'anim-pop' : dir === 'push' && !isRoot(route) ? 'anim-push' : 'anim-fade';
      page.classList.remove('anim-push', 'anim-pop', 'anim-fade');
      void page.offsetWidth;
      page.classList.add(cls);
    }
    var y = (dir === 'pop' || isRoot(route)) ? (scrolls[route] || 0) : 0;
    window.scrollTo(0, y);
    onScroll();
    if(route.indexOf('r/') !== 0 && wakeWanted) wakeOff(true);
    paintWake();
  }
  function onHash(){
    var p = parse(location.hash), r = p.route, dir = 'push';
    if(p.cat) setCat(p.cat, true);
    if(p.shop && setShopView) setShopView(p.shop);
    if(stack.length > 1 && stack[stack.length - 2] === r){ stack.pop(); dir = 'pop'; }
    else if(stack[stack.length - 1] !== r){ stack.push(r); }
    if(isRoot(r) && (curRoute === null || isRoot(curRoute))) dir = 'tab';
    show(r, dir);
  }
  function go(h){
    if(location.hash === '#' + h) onHash(); else location.hash = h;
  }
  window.addEventListener('hashchange', onHash);
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-tab]');
    if(t){
      e.preventDefault();
      var tab = t.getAttribute('data-tab');
      if(tab === curTab){
        if(curRoute !== tab){
          if(stack.length > 1 && stack[stack.length - 2] === tab) history.back(); else go(rootHash(tab));
        } else {
          window.scrollTo({top:0, behavior: reduceMotion ? 'auto' : 'smooth'});
        }
      } else {
        go(tabLast[tab] === 'rezepte' ? rootHash('rezepte') : tabLast[tab]);
      }
      return;
    }
    var b = e.target.closest('[data-back]');
    if(b){
      e.preventDefault();
      goBack();
    }
  });
  function goBack(){
    if(isRoot(curRoute)) return;
    if(stack.length > 1) history.back();
    else { stack = []; location.replace('#' + rootHash(curTab)); }
  }
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && curRoute && !isRoot(curRoute) && !e.target.closest('input')) goBack();
  });

  // Große Titel: kleiner Titel in der Leiste, sobald der große weggescrollt ist
  var ticking = false;
  function onScroll(){
    var page = pages[curRoute];
    if(!page) return;
    var nav = $('.nav', page), lt = $('.lt', page);
    var navB = nav ? nav.getBoundingClientRect().bottom : 56;
    page.classList.toggle('scrolled', window.scrollY > 4);
    var ttl = lt ? $('.ltitle', lt) : null;
    page.classList.toggle('titled', !!ttl && ttl.getBoundingClientRect().bottom < navB - 4);
  }
  window.addEventListener('scroll', function(){
    if(ticking) return;
    ticking = true;
    requestAnimationFrame(function(){ ticking = false; onScroll(); });
  }, {passive:true});

  // ---------- Rezepte: Kategorien, Filter, Suche ----------
  var seg = $('#seg'), recipePage = pages['rezepte'];
  function setCat(c, fromHash){
    if(CATS.indexOf(c) < 0) return;
    var changed = c !== cat;
    cat = c;
    var i = CATS.indexOf(c);
    seg.style.setProperty('--i', i);
    segBtns.forEach(function(b){ b.setAttribute('aria-selected', b.getAttribute('data-cat') === c ? 'true' : 'false'); });
    if(!recipePage.classList.contains('searching')){
      $$('.cat', recipePage).forEach(function(el){ el.hidden = el.getAttribute('data-cat') !== c; });
    }
    if(!fromHash && curRoute === 'rezepte' && history.replaceState) history.replaceState(null, '', '#rezepte/' + c);
    if(changed && !fromHash && curRoute === 'rezepte'){
      var top = seg.getBoundingClientRect().top + window.scrollY - 70;
      if(window.scrollY > top) window.scrollTo(0, top);
    }
  }
  seg.addEventListener('click', function(e){
    var b = e.target.closest('[data-cat]');
    if(b) setCat(b.getAttribute('data-cat'));
  });
  seg.addEventListener('keydown', function(e){
    if(e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var i = CATS.indexOf(cat) + (e.key === 'ArrowRight' ? 1 : -1);
    i = (i + CATS.length) % CATS.length;
    setCat(CATS[i]);
    segBtns[i].focus();
  });
  setCat(cat, true);

  $$('.chips').forEach(function(f){
    var list = f.parentElement.querySelector('.rlist');
    f.addEventListener('click', function(e){
      var b = e.target.closest('.chip');
      if(!b) return;
      $$('.chip', f).forEach(function(x){ x.classList.toggle('on', x === b); });
      var k = b.getAttribute('data-f');
      $$('.rrow', list).forEach(function(r){ r.classList.toggle('hide', k !== 'all' && r.getAttribute('data-kind') !== k); });
    });
  });

  var q = $('#q'), qx = $('#qx'), noRes = $('#noRes');
  $$('.rrow').forEach(function(r){ r._q = norm(r.getAttribute('data-q') || ''); });
  function applySearch(){
    var term = norm(q.value.trim());
    qx.hidden = !q.value;
    recipePage.classList.toggle('searching', !!term);
    if(!term){
      $$('.rrow', recipePage).forEach(function(r){ r.classList.remove('nomatch'); });
      $$('.cat', recipePage).forEach(function(el){ el.hidden = el.getAttribute('data-cat') !== cat; });
      noRes.hidden = true;
      return;
    }
    var words = term.split(/\s+/), any = false;
    $$('.cat', recipePage).forEach(function(el){
      var n = 0;
      $$('.rrow', el).forEach(function(r){
        var ok = words.every(function(w){ return r._q.indexOf(w) >= 0; });
        r.classList.toggle('nomatch', !ok);
        if(ok) n++;
      });
      el.hidden = n === 0;
      if(n) any = true;
    });
    noRes.hidden = any;
  }
  q.addEventListener('input', applySearch);
  q.addEventListener('keydown', function(e){ if(e.key === 'Escape'){ q.value = ''; applySearch(); } });
  qx.addEventListener('click', function(){ q.value = ''; applySearch(); q.focus(); });

  // ---------- Heute und Woche ----------
  var SLOTS = [['Frühstück', 'orange'], ['Mittag', 'green'], ['Abend', 'indigo']];
  var dow = (new Date().getDay() + 6) % 7;
  var now = new Date();

  // ---------- Bestand: was zu Hause ist (bleibt im Browser gespeichert) ----------
  // ep-stock: q = Menge je Zutat, e = leere Gewürze, b = im Einkauf gebuchte Mengen. ep-cooked: gekochte Mahlzeiten mit dem, was abgezogen wurde
  var Bestand = (function(){
    var db = store.get('ep-stock'), cooked = store.get('ep-cooked') || {}, subs = [];
    var by = {}; STOCK.items.forEach(function(m){ by[m.c] = m; });
    function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function dayDate(i){ return new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + i); }
    function weekIdx(){ return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2024, 0, 1)) / 6048e5) % 2 === 0 ? 1 : 0; }
    function parts(n){ return n.split(',').map(function(x){ var y = x.split(':'); return [y[0], +y[1]]; }); }
    function changed(){
      if(db) store.set('ep-stock', db);
      store.set('ep-cooked', cooked);
      subs.forEach(function(f){ f(); });
    }
    // Rückgängig geht zwei Wochen lang
    Object.keys(cooked).forEach(function(k){ if(Date.now() - cooked[k].t > 14 * 864e5) delete cooked[k]; });
    var api = {
      on: function(f){ subs.push(f); },
      active: function(){ return !!db; },
      by: by,
      key: function(di, slot){ return ymd(dayDate(di)) + ':' + slot; },
      planned: function(di, slot){ return STOCK.plan[weekIdx()][di][slot]; },
      isCooked: function(k){ return !!cooked[k]; },
      get: function(c){ return db ? db.q[c] || 0 : 0; },
      set: function(c, v){ if(!db) return; db.q[c] = Math.max(0, Math.round(v * 100) / 100); changed(); },
      empty: function(i){ return !!(db && db.e[i]); },
      setEmpty: function(i, on){ if(!db) return; db.e[i] = !!on; changed(); },
      booked: function(i){ return db ? db.b[i] : null; },
      start: function(full){
        db = {q:{}, e:{}, b:{}};
        STOCK.items.forEach(function(m){ db.q[m.c] = full ? m.base : 0; });
        STOCK.flags.forEach(function(m){ db.e[m.i] = !full; });
        Object.keys(cooked).forEach(function(k){ cooked[k].d = {}; });
        changed();
      },
      cook: function(k, n){
        if(cooked[k]){
          var d = cooked[k].d || {};
          if(db) Object.keys(d).forEach(function(c){ db.q[c] = Math.round(((db.q[c] || 0) + d[c]) * 100) / 100; });
          delete cooked[k];
          changed();
          return false;
        }
        var took = {};
        if(db) parts(n).forEach(function(x){
          if(!by[x[0]]) return;
          var have = db.q[x[0]] || 0, take = Math.min(have, x[1]);
          took[x[0]] = (took[x[0]] || 0) + take;
          db.q[x[0]] = Math.round((have - take) * 100) / 100;
        });
        cooked[k] = {t: Date.now(), d: took};
        changed();
        return true;
      },
      // Was bis Sonntag noch gekocht wird, auf Wunsch mit der ganzen nächsten Woche
      need: function(next){
        var w = weekIdx(), out = {};
        function add(n){ parts(n).forEach(function(x){ out[x[0]] = (out[x[0]] || 0) + x[1]; }); }
        STOCK.plan[w].forEach(function(day, i){
          if(i >= dow) day.forEach(function(n, j){ if(!cooked[api.key(i, j)]) add(n); });
        });
        if(next) STOCK.plan[1 - w].forEach(function(day){ day.forEach(add); });
        return out;
      },
      // Fehlende Packungen: genug für den Plan, Haltbares wird bei halbem Vorrat aufgefüllt
      packs: function(m, need){
        var s = api.get(m.c), p = Math.max(0, Math.ceil(((need[m.c] || 0) - s) / m.one - 0.02));
        if(m.dbl && s <= m.base + 0.01) p = Math.max(p, Math.floor((m.full - s) / m.one + 0.001));
        return p;
      },
      book: function(i, c, q){ if(!db) return; db.b[i] = {q:q, t:Date.now()}; if(c) db.q[c] = (db.q[c] || 0) + q; else db.e[i] = false; changed(); },
      unbook: function(i, c){
        var b = db && db.b[i];
        if(!b) return;
        if(c) db.q[c] = Math.max(0, (db.q[c] || 0) - b.q); else db.e[i] = true;
        delete db.b[i];
        changed();
      },
      forget: function(i){ if(db && db.b[i]){ delete db.b[i]; store.set('ep-stock', db); } },
      num: function(m, a){
        var v = a / m.d;
        return (m.d > 1 || m.u === 'Stück' ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('de-DE');
      },
      fmt: function(m, a){ return api.num(m, a) + ' ' + m.u; }
    };
    return api;
  })();
  function cookToast(on){
    toast(!on ? 'Rückgängig, Zutaten sind wieder da' : Bestand.active() ? 'Guten Appetit, Zutaten abgezogen' : 'Gemerkt. Bestand einrichten unter Einkauf');
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-cookkey]');
    if(!b) return;
    var k = b.getAttribute('data-cookkey'), di = [0, 1, 2, 3, 4, 5, 6].filter(function(i){ return Bestand.key(i, k.split(':')[1]) === k; })[0];
    if(di !== undefined) cookToast(Bestand.cook(k, Bestand.planned(di, +k.split(':')[1])));
  });
  Bestand.on(function(){
    $$('[data-cookkey]').forEach(function(b){ b.setAttribute('aria-pressed', Bestand.isCooked(b.getAttribute('data-cookkey')) ? 'true' : 'false'); });
  });
  // Rezeptseite: Steht das Gericht heute im Plan, gilt derselbe Haken wie auf „Heute“
  $$('.cookbox').forEach(function(box){
    var rid = box.getAttribute('data-cook'), use = STOCK.use[rid], names = Object.keys(use), sel = names[0], slot = -1, k;
    function init(){
      today.meals.forEach(function(m, j){ if(m[1] === rid) slot = j; });
      if(slot >= 0) names.forEach(function(s){ if(s && use[s] === Bestand.planned(dow, slot) && today.meals[slot][0].indexOf(s) >= 0) sel = s; });
      k = Bestand.key(dow, slot >= 0 ? slot : rid);
    }
    function paint(){
      var on = Bestand.isCooked(k);
      box.innerHTML = (names.length > 1 && !on ? '<div class="chips">' + names.map(function(s){ return '<button type="button" class="chip' + (s === sel ? ' on' : '') + '" data-sort="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' : '') +
        '<button type="button" class="cookbtn" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? 'Heute gekocht ✓' : 'Gekocht') + '</button>' +
        '<p class="shint">' + (on ? 'Tippe noch einmal, um es rückgängig zu machen.' : Bestand.active() ? 'Zieht die Zutaten von deinem Bestand ab.' : 'Mit eingerichtetem <a href="#bestand">Bestand</a> werden die Zutaten abgezogen.') + '</p>';
    }
    box.addEventListener('click', function(e){
      var s = e.target.closest('[data-sort]');
      if(s){ sel = s.getAttribute('data-sort'); paint(); return; }
      if(e.target.closest('.cookbtn')) cookToast(Bestand.cook(k, use[sel]));
    });
    setTimeout(function(){ init(); paint(); Bestand.on(paint); }, 0);
  });
  // Lag die Seite über Nacht offen, stimmt „Heute“ nicht mehr
  document.addEventListener('visibilitychange', function(){
    if(!document.hidden && new Date().toDateString() !== now.toDateString()) location.reload();
  });

  function kNum(s){ return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0; }
  function sumCard(w, label, isToday){
    var bar = w.meals.map(function(m, i){ return '<i class="b-' + SLOTS[i][1] + '" style="flex:' + kNum(m[3]) + '"></i>'; }).join('');
    var aria = w.meals.map(function(m, i){ return SLOTS[i][0] + ' ' + m[3] + ' kcal'; }).join(', ');
    var legend = w.meals.map(function(m, i){
      return '<span><i class="dot b-' + SLOTS[i][1] + '"></i>' + SLOTS[i][0] + ' <b class="num">' + m[3] + '</b></span>';
    }).join('');
    return '<div class="sum-top"><div><div class="sum-l">' + esc(label) + (isToday ? ' <span class="badge">Heute</span>' : '') + '</div>' +
      '<div class="sum-k num">' + w.k + '<small> kcal</small></div></div>' +
      '<div class="sum-side"><div><b class="num">' + w.p.replace(' g', '') + '<span class="u"> g</span></b><small>Protein</small></div></div></div>' +
      '<div class="bar" role="img" aria-label="' + esc('Kalorien: ' + aria) + '">' + bar + '</div>' +
      '<div class="legend">' + legend + '</div>';
  }
  function mealRows(w, di){
    return w.meals.map(function(m, i){
      // Bis heute lässt sich jede Mahlzeit als gekocht abhaken, das zieht die Zutaten vom Bestand ab
      var key = di <= dow ? Bestand.key(di, i) : '';
      var btn = key ? '<button type="button" class="cook" data-cookkey="' + key + '" aria-pressed="' + (Bestand.isCooked(key) ? 'true' : 'false') + '" aria-label="' + esc(m[0]) + ' gekocht">' +
        '<span class="cbox" aria-hidden="true"><svg class="ico-check" viewBox="0 0 16 16"><path d="M3.6 8.6 6.6 11.5 12.4 4.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>' : '';
      return '<div class="mealrow' + (key ? ' cookable' : '') + '"><a class="row" href="#r/' + m[1] + '"><span class="tile t-' + SLOTS[i][1] + '" aria-hidden="true">' + m[2] + '</span>' +
        '<span class="rtx"><span class="rcap c-' + SLOTS[i][1] + '">' + SLOTS[i][0] + '</span><span class="rtt">' + esc(m[0]) + '</span>' +
        '<span class="rmeta">' + esc(m[5]) + ' · <span class="num">' + m[3] + ' kcal</span> · <span class="num">' + m[4] + '</span> Protein</span></span>' +
        '<svg class="chev" viewBox="0 0 8 14" aria-hidden="true"><path d="M1.6 1.6 6.4 7l-4.8 5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>' + btn + '</div>';
    }).join('');
  }
  function merkRows(w){
    return w.merk.map(function(m){
      return '<div class="mrow"><span class="tile t-yellow" aria-hidden="true">' + m[0] + '</span><span>' + esc(m[1]) + '</span></div>';
    }).join('');
  }
  // Wechselwoche: Jede zweite Woche (gezählt ab Montag, 1.1.2024) gilt für manche Tage w.alt
  var altWeek = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2024, 0, 1)) / 6048e5) % 2 === 0;
  function recipeLink(x){ return '<a href="#r/' + x[1] + '">' + esc(x[0]) + '</a>'; }
  if(altWeek) WEEK.forEach(function(w, i){
    if(!w.alt) return;
    Object.keys(w.alt).forEach(function(k){ w[k] = w.alt[k]; });
    var row = $('#weekList .wrow[data-day="' + i + '"]');
    $('.wemo', row).innerHTML = w.meals.map(function(m, j){ return '<i class="t-' + SLOTS[j][1] + '">' + m[2] + '</i>'; }).join('');
    $('.wv b', row).textContent = w.k;
    $('.wv small', row).textContent = w.p;
  });
  $('#wechsel').innerHTML = 'Diese Woche gibt es die ' + recipeLink(WECHSEL[altWeek ? 1 : 0]) + ', nächste Woche die ' + recipeLink(WECHSEL[altWeek ? 0 : 1]) + '.';
  var today = WEEK[dow];
  try{
    $('#todayDate').textContent = new Date().toLocaleDateString('de-DE', {weekday:'long', day:'numeric', month:'long'});
  }catch(e){ $('#todayDate').textContent = today.n; }
  $('#todaySum').innerHTML = sumCard(today, 'Tagesplan', false);
  $('#todayList').innerHTML = mealRows(today, dow);
  $('#todayMerk').innerHTML = merkRows(today);

  var dayBtns = $$('#days .day'), weekRows = $$('#weekList .wrow');
  dayBtns[dow].classList.add('today');
  weekRows[dow].classList.add('today');
  function selectDay(i){
    dayBtns.forEach(function(b, j){ b.setAttribute('aria-selected', i === j ? 'true' : 'false'); });
    weekRows.forEach(function(r, j){ r.classList.toggle('sel', i === j); });
    $('#daySum').innerHTML = sumCard(WEEK[i], WEEK[i].n, i === dow);
    $('#dayList').innerHTML = mealRows(WEEK[i], i);
    $('#dayMerk').innerHTML = merkRows(WEEK[i]);
  }
  $('#days').addEventListener('click', function(e){
    var b = e.target.closest('.day');
    if(b) selectDay(+b.getAttribute('data-day'));
  });
  $('#weekList').addEventListener('click', function(e){
    var r = e.target.closest('.wrow');
    if(!r) return;
    selectDay(+r.getAttribute('data-day'));
    var top = $('#days').getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({top: top, behavior: reduceMotion ? 'auto' : 'smooth'});
  });
  selectDay(dow);

  // ---------- Einkaufsliste (bleibt im Browser gespeichert) ----------
  (function(){
    var boxes = $$('input[data-key="shop"]');
    if(!boxes.length) return;
    var saved = store.get('ep3-shop') || {};
    // Häkchen hängen am Namen des Eintrags: Was nicht mehr auf der Liste steht, fliegt raus
    var keys = boxes.map(function(b){ return b.getAttribute('data-i'); });
    Object.keys(saved).forEach(function(k){ if(keys.indexOf(k) < 0) delete saved[k]; });
    store.set('ep3-shop', saved);
    var ring = $('#shopRing'), C = parseFloat(ring.getAttribute('stroke-dasharray'));
    var lists = $('#shopLists'), hideBtn = $('#hideDone');
    // Ansicht: nur diese Woche, nur der Vorrat oder alles. Ring, Zähler und Zurücksetzen gelten für das, was zu sehen ist
    var vseg = $('#shopSeg'), vBtns = $$('[data-view]', vseg), VIEWS = vBtns.map(function(b){ return b.getAttribute('data-view'); });
    var view = store.get('ep-shop-view');
    if(VIEWS.indexOf(view) < 0) view = VIEWS[0];
    boxes.forEach(function(b){ b._v = b.closest('.sg').getAttribute('data-v'); });
    var need = {}, nextBtn = $('#nextWeek'), withNext = dow >= 5;
    var itemOf = {}, flagOf = {};
    STOCK.items.forEach(function(m){ itemOf[m.i] = m; });
    STOCK.flags.forEach(function(m){ flagOf[m.i] = m; });
    boxes.forEach(function(b){
      var i = b.getAttribute('data-i'), opt = b.closest('.sg').classList.contains('opt');
      b._i = i; b._m = opt ? null : itemOf[i]; b._f = opt ? null : flagOf[i];
      b._row = b.closest('.ck'); b._price = $('.cprice', b._row).textContent;
      b._pill = document.createElement('span'); b._pill.className = 'cpill'; b._pill.hidden = true;
      $('.ctext', b._row).insertBefore(b._pill, $('small', b._row));
    });
    function missing(b){ return b._m ? Bestand.packs(b._m, need) : b._f && Bestand.empty(b._i) ? 1 : 0; }
    // Mit Bestand zeigt „Diese Woche“ genau das, was fehlt, plus das schon Gekaufte
    function inView(b){
      if(view === 'alles') return true;
      if(view === 'woche' && Bestand.active()) return b.checked || missing(b) > 0;
      return b._v === view;
    }
    function euro(v){ return v.toFixed(2).replace('.', ',') + ' €'; }
    function packTxt(m, p){ return p + ' × ' + Bestand.fmt(m, m.one); }
    function paintNeed(){
      var act = Bestand.active();
      need = act ? Bestand.need(withNext) : {};
      nextBtn.hidden = $('#shopFor').hidden = !act;
      nextBtn.setAttribute('aria-pressed', withNext ? 'true' : 'false');
      $('#shopFor').textContent = withNext ? 'Gerechnet bis Ende nächster Woche.' : 'Gerechnet bis Sonntag.';
      boxes.forEach(function(b){
        var i = b._i, bk = Bestand.booked(i), p = act ? missing(b) : 0;
        // Haken vom letzten Einkauf fallen weg, sobald der Eintrag wieder fehlt
        if(act && b.checked && p > 0 && (!bk || Date.now() - bk.t > 20 * 36e5)){
          b.checked = false; saved[i] = false; Bestand.forget(i); store.set('ep3-shop', saved); bk = null;
        }
        var m = b._m, txt = '', price = b._price;
        if(act && m){
          if(b.checked && bk){ txt = 'Gekauft: ' + packTxt(m, Math.round(bk.q / m.one)); price = euro(m.p * bk.q / m.one); }
          else if(p > 0){ txt = 'Kaufen: ' + packTxt(m, p); price = euro(m.p * p); }
          else txt = 'Reicht: ' + Bestand.fmt(m, Bestand.get(m.c)) + ' da';
        } else if(act && b._f) txt = p ? 'Leer' : 'Da';
        b._pill.hidden = !txt;
        b._pill.textContent = txt;
        b._pill.classList.toggle('need', p > 0);
        $('.cprice', b._row).textContent = price;
      });
      $$('.sg', lists).forEach(function(s){
        var rows = boxes.filter(function(b){ return b.closest('.sg') === s; }), sum = 0, any = false, vis, el = $('.sgh span', s);
        if(!s._sum) s._sum = el.textContent;
        rows.forEach(function(b){
          vis = inView(b) || view === 'bestand';
          b._row.hidden = !vis;
          b._row.classList.toggle('first', vis && !any);
          if(vis){ any = true; sum += parseFloat($('.cprice', b._row).textContent.replace('.', '').replace(',', '.')) || 0; }
        });
        s.hidden = !any;
        el.textContent = act && view === 'woche' ? euro(sum) : s._sum;
      });
      $('#allThere').hidden = !(act && view === 'woche' && !boxes.some(inView));
    }
    nextBtn.addEventListener('click', function(){ withNext = !withNext; paintNeed(); upd(); });
    Bestand.on(function(){ paintNeed(); upd(); paintStock(); });

    // Ansicht „Bestand“
    var pane = $('#stockPane'), confirmNew = false;
    function reach(m){
      var s = Bestand.get(m.c);
      if(s <= 0) return ['leer', 'low'];
      var w = m.w ? s / m.w : 0, soon = Bestand.need(false)[m.c] || 0;
      if(m.f) return s >= soon - 0.02 * m.one ? ['reicht bis Sonntag', ''] : ['bis Sonntag fehlen ' + Bestand.fmt(m, soon - s), 'low'];
      if(w < 1) return s >= soon ? ['reicht noch bis Sonntag', 'mid'] : ['reicht nicht mehr bis Sonntag', 'low'];
      if(w >= 12) return ['reicht noch Monate', ''];
      w = Math.floor(w);
      return ['reicht noch ' + w + (w === 1 ? ' Woche' : ' Wochen'), w === 1 ? 'mid' : ''];
    }
    function stockRow(m){
      var r = reach(m), s = Bestand.get(m.c), pct = Math.max(s > 0 ? 3 : 0, Math.min(100, 100 * s / m.full));
      return '<div class="srow"><div class="srow-t"><span class="sname">' + esc(m.n) + '</span><small>' + esc(r[0]) + '</small>' +
        '<span class="sbar ' + r[1] + '" aria-hidden="true"><i style="width:' + pct + '%"></i></span></div>' +
        '<div class="step"><button type="button" data-st="-1" data-c="' + m.c + '" aria-label="' + esc(m.n) + ' weniger">−</button>' +
        '<label><input type="text" inputmode="decimal" data-c="' + m.c + '" value="' + Bestand.num(m, s) + '" aria-label="' + esc(m.n) + ' in ' + m.u + '"><small>' + m.u + '</small></label>' +
        '<button type="button" data-st="1" data-c="' + m.c + '" aria-label="' + esc(m.n) + ' mehr">+</button></div></div>';
    }
    function paintStock(){
      if(view !== 'bestand') return;
      if(!Bestand.active() || confirmNew){
        pane.innerHTML = '<div class="card stock-start"><h2>' + (confirmNew ? 'Neu zählen' : 'Was hast du zu Hause?') + '</h2><p>' +
          (confirmNew ? 'Deine jetzigen Mengen werden überschrieben.' : 'Einmal eintragen, danach zählt die Liste mit: Eingekauftes kommt dazu, Gekochtes geht ab.') + '</p>' +
          '<button type="button" class="cookbtn" data-start="1">Ein normaler Einkauf ist da</button><button type="button" class="cookbtn plain" data-start="0">Bei null anfangen</button>' +
          (confirmNew ? '<button type="button" class="cookbtn plain" data-start="x">Abbrechen</button>' : '') +
          '<p class="shint">Danach passt du jede Menge genau an. Die Häkchen im Einkauf werden dabei zurückgesetzt.</p></div>';
        return;
      }
      function sec(title, note, items){ return '<div class="sg"><div class="sgh"><h2>' + title + '</h2></div><p class="sgn">' + note + '</p><div class="list">' + items + '</div></div>'; }
      pane.innerHTML =
        sec('Frisch', 'Tippe auf die Zahl, um sie genau einzugeben', STOCK.items.filter(function(m){ return m.f; }).map(stockRow).join('')) +
        sec('Vorrat', 'Ist bei Haltbarem die Hälfte weg, steht es auf der Einkaufsliste', STOCK.items.filter(function(m){ return !m.f; }).map(stockRow).join('')) +
        sec('Gewürze, Öl &amp; Kleinkram', 'Nur da oder leer, abgezogen wird hier nichts', STOCK.flags.map(function(m){
          var e = Bestand.empty(m.i);
          return '<div class="srow"><div class="srow-t"><span class="sname">' + esc(m.n) + '</span></div><button type="button" class="btn flag' + (e ? ' red' : '') + '" data-flag="' + m.i + '" aria-pressed="false">' + (e ? 'Leer' : 'Da') + '</button></div>';
        }).join('')) +
        '<p class="foot">Süßes und die Zusatz-Zutaten der Sorten werden nicht mitgezählt. Nimmst du dafür etwas, passt du die Menge hier an. Alles bleibt nur auf diesem Gerät gespeichert.</p>' +
        '<p class="foot"><button type="button" class="sreset" data-new>Neu zählen</button></p>';
    }
    pane.addEventListener('click', function(e){
      var b = e.target.closest('button');
      if(!b) return;
      if(b.hasAttribute('data-st')){
        var m = Bestand.by[b.getAttribute('data-c')], c = m.c, dir = b.getAttribute('data-st');
        var step = m.d > 1 || m.u === 'Stück' ? m.d : m.one >= 500 ? 50 : m.one > 200 ? 25 : 10;
        Bestand.set(c, Bestand.get(c) + dir * step);
        $('button[data-st="' + dir + '"][data-c="' + c + '"]', pane).focus({preventScroll:true});
      } else if(b.hasAttribute('data-flag')){
        var f = b.getAttribute('data-flag');
        Bestand.setEmpty(f, !Bestand.empty(f));
        $('[data-flag="' + f + '"]', pane).focus({preventScroll:true});
      } else if(b.hasAttribute('data-new')){ confirmNew = true; paintStock(); window.scrollTo(0, 0); }
      else if(b.hasAttribute('data-start')){
        confirmNew = false;
        var v = b.getAttribute('data-start');
        if(v === 'x'){ paintStock(); return; }
        boxes.forEach(function(x){ x.checked = false; });
        saved = {}; store.set('ep3-shop', saved);
        Bestand.start(v === '1');
        toast('Bestand angelegt');
      }
    });
    pane.addEventListener('change', function(e){
      var c = e.target.getAttribute('data-c');
      if(!c) return;
      var v = parseFloat(e.target.value.replace(/\./g, '').replace(',', '.'));
      if(isNaN(v)) paintStock(); else Bestand.set(c, v * Bestand.by[c].d);
    });
    pane.addEventListener('focusin', function(e){ if(e.target.select) e.target.select(); });
    function upd(){
      boxes.forEach(function(b){ var l = b.closest('.ck'); if(l) l.classList.toggle('done', b.checked); });
      var act = boxes.filter(inView), n = act.filter(function(b){ return b.checked; }).length;
      $('#shopCount').textContent = n === act.length ? 'Alles erledigt' : n + ' von ' + act.length;
      $('#shopSub').textContent = n === act.length ? act.length + ' Einträge abgehakt' : 'erledigt';
      ring.style.strokeDashoffset = C * (1 - (act.length ? n / act.length : 1));
    }
    function setView(v){
      view = v;
      store.set('ep-shop-view', v);
      vseg.style.setProperty('--i', VIEWS.indexOf(v));
      vBtns.forEach(function(b){ b.setAttribute('aria-selected', b.getAttribute('data-view') === v ? 'true' : 'false'); });
      var st = v === 'bestand';
      pane.hidden = !st;
      $('#shopPane').hidden = st;
      confirmNew = false;
      paintNeed();
      upd();
      paintStock();
    }
    vseg.addEventListener('click', function(e){
      var b = e.target.closest('[data-view]');
      if(b) setView(b.getAttribute('data-view'));
    });
    vseg.addEventListener('keydown', function(e){
      if(e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var i = (VIEWS.indexOf(view) + (e.key === 'ArrowRight' ? 1 : -1) + VIEWS.length) % VIEWS.length;
      setView(VIEWS[i]);
      vBtns[i].focus();
    });
    boxes.forEach(function(b){
      b.checked = !!saved[b.getAttribute('data-i')];
      b.addEventListener('change', function(){
        saved[b._i] = b.checked;
        store.set('ep3-shop', saved);
        // Gekauftes kommt in den Bestand, Haken weg nimmt es wieder heraus
        if(Bestand.active() && (b._m || b._f)){
          var m = b._m;
          if(!b.checked) Bestand.unbook(b._i, m && m.c);
          else {
            var q = m ? (missing(b) || Math.round((m.c === 'BEER' ? m.base : m.full) / m.one)) * m.one : 1;
            Bestand.book(b._i, m && m.c, q);
            toast(m ? 'Im Bestand: +' + Bestand.fmt(m, q) : 'Im Bestand: wieder da');
          }
        }
        upd();
      });
    });
    $('[data-reset="shop"]').addEventListener('click', function(){
      var act = boxes.filter(function(b){ return inView(b) && b.checked; });
      if(!act.length) return;
      act.forEach(function(b){ b.checked = false; saved[b._i] = false; Bestand.forget(b._i); });
      store.set('ep3-shop', saved);
      paintNeed();
      upd();
      toast(view === 'alles' ? 'Alle Häkchen entfernt' : 'Häkchen bei „' + vBtns[VIEWS.indexOf(view)].textContent + '“ entfernt');
    });
    function paintHide(on){
      lists.classList.toggle('hide-done', on);
      hideBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      hideBtn.textContent = on ? 'Erledigte zeigen' : 'Erledigte ausblenden';
    }
    hideBtn.addEventListener('click', function(){
      var on = hideBtn.getAttribute('aria-pressed') !== 'true';
      store.set('ep-shop-hide', on);
      paintHide(on);
    });
    paintHide(!!store.get('ep-shop-hide'));
    setShopView = setView;
    setView(view);
  })();

  // ---------- Schritte abhaken (laufen nach 2 Stunden ab) ----------
  // "rezept:3" = ganzer Schritt erledigt, "rezept:3:1" = einzelner Handgriff in einem noch offenen Schritt
  var STEP_TTL = 2 * 60 * 60 * 1000;
  var steps = store.get('ep-steps') || {};
  function pruneSteps(){
    var now = Date.now(), changed = false;
    Object.keys(steps).forEach(function(k){ if(now - steps[k] >= STEP_TTL){ delete steps[k]; changed = true; } });
    if(changed) store.set('ep-steps', steps);
    return changed;
  }
  function subKey(s){ return s.getAttribute('data-sub'); }
  var stepLists = $$('ol.steps').map(function(ol){
    var items = $$(':scope > li', ol);
    var bar = ol.previousElementSibling && ol.previousElementSibling.classList.contains('stepbar') ? ol.previousElementSibling : null;
    items.forEach(function(li){
      var key = li.getAttribute('data-step'), subs = $$('input[data-sub]', li);
      li._subs = subs;
      $('.stepck', li).addEventListener('click', function(){
        if(steps[key]) delete steps[key]; else steps[key] = Date.now();
        subs.forEach(function(s){ delete steps[subKey(s)]; });
        store.set('ep-steps', steps);
        paintSteps();
      });
      subs.forEach(function(inp){
        inp.addEventListener('change', function(){
          var now = Date.now();
          if(steps[key]){
            // Schritt war erledigt: nur dieser Handgriff wird wieder offen
            delete steps[key];
            subs.forEach(function(s){ if(s !== inp) steps[subKey(s)] = now; });
          } else if(inp.checked) steps[subKey(inp)] = now;
          else delete steps[subKey(inp)];
          if(subs.every(function(s){ return steps[subKey(s)]; })){
            steps[key] = now;
            subs.forEach(function(s){ delete steps[subKey(s)]; });
          }
          store.set('ep-steps', steps);
          paintSteps();
        });
      });
    });
    if(bar) $('.sreset', bar).addEventListener('click', function(){
      items.forEach(function(li){
        delete steps[li.getAttribute('data-step')];
        li._subs.forEach(function(s){ delete steps[subKey(s)]; });
      });
      store.set('ep-steps', steps);
      paintSteps();
    });
    return {items:items, bar:bar};
  });
  function paintSteps(){
    stepLists.forEach(function(l){
      var n = 0;
      l.items.forEach(function(li){
        var on = !!steps[li.getAttribute('data-step')];
        li.classList.toggle('done', on);
        $('.stepck', li).setAttribute('aria-pressed', on ? 'true' : 'false');
        li._subs.forEach(function(s){
          var d = on || !!steps[subKey(s)];
          s.checked = d;
          s.parentNode.classList.toggle('done', d);
        });
        if(on) n++;
      });
      if(l.bar){
        $('.sc', l.bar).textContent = n + ' von ' + l.items.length;
        $('.sp i', l.bar).style.width = (100 * n / l.items.length) + '%';
      }
    });
  }
  pruneSteps(); paintSteps();
  setInterval(function(){ if(pruneSteps()) paintSteps(); }, 30000);

  // ---------- Kochmodus: Bildschirm bleibt an ----------
  var canWake = 'wakeLock' in navigator, wakeLock = null, wakeWanted = false;
  if(canWake) $$('.wake').forEach(function(b){ b.hidden = false; });
  function paintWake(){
    $$('.wake').forEach(function(b){ b.setAttribute('aria-pressed', wakeWanted ? 'true' : 'false'); });
  }
  function wakeOn(){
    if(!canWake) return;
    navigator.wakeLock.request('screen').then(function(s){
      wakeLock = s;
      s.addEventListener('release', function(){ wakeLock = null; });
    }).catch(function(){
      wakeWanted = false; paintWake();
      toast('Kochmodus geht hier leider nicht');
    });
  }
  function wakeOff(silent){
    wakeWanted = false;
    if(wakeLock){ wakeLock.release(); wakeLock = null; }
    paintWake();
    if(!silent) toast('Kochmodus aus');
  }
  document.addEventListener('click', function(e){
    if(!e.target.closest('.wake')) return;
    if(wakeWanted){ wakeOff(); return; }
    wakeWanted = true; paintWake(); wakeOn();
    toast('Kochmodus an: Der Bildschirm bleibt an');
  });
  document.addEventListener('visibilitychange', function(){
    if(document.hidden) return;
    if(pruneSteps()) paintSteps();
    if(wakeWanted && !wakeLock && curRoute && curRoute.indexOf('r/') === 0) wakeOn();
  });

  // ---------- Start ----------
  onHash();
  // Erfolgreich gestartet. Fehlt das Signal, schaltet die Seite in den Modus ohne JavaScript zurück.
  window.EP_OK = true;
})();
