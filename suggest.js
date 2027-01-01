/* Живой поиск с выпадающей выборкой (как в Яндексе).
   Работает в любом .findbox и в .sbox, если рядом есть индекс (search-index.js)
   или он подгружается по требованию. */
(function(){
  var INDEX_URL = (function(){
    var s = document.currentScript && document.currentScript.src || '';
    // относительный путь от каталога скрипта
    return (s ? s.replace(/[^\/]*$/, '') : '') + 'search-index.js';
  })();
  var loaded = !!window.SEARCH_INDEX;
  var DATA = window.SEARCH_INDEX || null;
  var HAY = null;
  var loading = null;

  function norm(s){
    return (s||'').toString().toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9.,]+/g,' ').trim();
  }
  function esc(s){ return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function price(p){ return p ? String(p).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽' : 'Цена по запросу'; }
  function loadIndex(cb){
    if (loaded && DATA) { cb(); return; }
    if (!loading){
      loading = new Promise(function(res, rej){
        var sc = document.createElement('script');
        sc.src = INDEX_URL;
        sc.onload = function(){ DATA = window.SEARCH_INDEX || []; loaded = true; res(); };
        sc.onerror = function(){ rej(new Error('no-index')); };
        document.head.appendChild(sc);
      });
    }
    loading.then(cb, function(){ cb(); });
  }
  function tokens(s){
    var t = norm(s).replace(/([0-9.,])([a-zа-я])/g, '$1 $2').replace(/([a-zа-я])([0-9])/g, '$1 $2');
    return t.split(/\s+/).filter(function(x){return x.length>0;}).map(function(x){
      if (x === 'автозапуск' || x === 'автозапуском' || x === 'автозапуска') return 'авр';
      if (x === 'бензогенератор' || x === 'бензогенераторы') return 'бензин';
      if (x === 'дизельгенератор' || x === 'дзс' || x === 'дгу') return 'дизельный';
      return x;
    });
  }
  function stem(t){ if (t.length >= 6) return t.slice(0, -2); if (t.length === 5) return t.slice(0, -1); return t; }
  function buildHay(){
    HAY = DATA.map(function(r){
      var kwt = r[2] ? String(r[2]).replace('.',',')+' квт '+String(r[2]).replace('.',',')+' '+String(r[2])+' квт ' : '';
      return norm(r[0] + ' ' + kwt + r[3] + ' ' + r[4] + ' ' + r[5] + ' ' + r[6]);
    });
  }
  function numInName(name, numStr){
    var re = new RegExp('(^|[^0-9])' + numStr.replace('.', '[.,]') + '([^0-9]|$)');
    return re.test(name);
  }
  function search(query, limit){
    var ts = tokens(query);
    if (!ts.length || !DATA) return [];
    if (!HAY) buildHay();
    var tn = ts.map(function(t){
      return {s: stem(t), num: /^\d+([.,]\d+)?$/.test(t) ? parseFloat(t.replace(',', '.')) : NaN, raw: t};
    });
    var out = [];
    for (var i=0; i<DATA.length; i++){
      var r = DATA[i], h = HAY[i], ok = true, score = 0, nm = norm(r[0]);
      for (var j=0; j<tn.length; j++){
        var o = tn[j];
        if (!isNaN(o.num)){
          var kwok = r[2] && Math.abs(r[2] - o.num) < 0.05;
          var nmok = numInName(r[0], o.raw);
          if (kwok) score += 60;
          else if (nmok) score += 15;
          else { ok = false; break; }
        } else {
          var st = o.s;
          if (st === 'квт' || st === 'kw'){ score += 1; continue; }
          if (h.indexOf(st) < 0){ ok = false; break; }
          if (nm.indexOf(st) >= 0) score += 10;
          else if (h.indexOf(' ' + st) >= 0) score += 4;
          else score += 1;
        }
      }
      if (ok) out.push([score, i]);
    }
    out.sort(function(a,b){ return b[0]-a[0] || a[1]-b[1]; });
    return out.slice(0, limit || 8).map(function(x){ return DATA[x[1]]; });
  }

  function wire(form){
    var inp = form.querySelector('input[type="search"], input[name="q"]');
    if (!inp) return;
    if (form.dataset.sgWired) return;
    form.dataset.sgWired = '1';
    form.classList.add('sg-wrap');
    var box = document.createElement('div');
    box.className = 'sg-box';
    box.setAttribute('role', 'listbox');
    box.style.display = 'none';
    form.appendChild(box);
    var active = -1, items = [], tmr = null;

    function close(){ box.style.display = 'none'; active = -1; }
    function render(list, q){
      items = list;
      if (!list.length){
        if (q && q.trim().length >= 2){
          box.innerHTML = '<div class="sg-none">Ничего не найдено. Попробуйте «дизель 100», «АВР», «мотопомпа».</div>';
          box.style.display = 'block';
        } else { close(); }
        return;
      }
      var h = '';
      for (var i=0; i<list.length; i++){
        var r = list[i];
        h += '<a class="sg-item" role="option" href="'+esc(r[9])+'">' +
             '<b class="sg-t">'+esc(r[0])+'</b>' +
             '<span class="sg-p">'+price(r[1])+'</span></a>';
      }
      h += '<a class="sg-all" href="search.html?q='+encodeURIComponent(q.trim())+'">Все результаты по запросу «'+esc(q.trim())+'» →</a>';
      box.innerHTML = h;
      box.style.display = 'block';
      active = -1;
    }

    function update(){
      var q = inp.value;
      if (q.trim().length < 2){ close(); return; }
      loadIndex(function(){
        if (!DATA){ close(); return; }
        render(search(q, 8), q);
      });
    }

    inp.addEventListener('input', function(){
      clearTimeout(tmr);
      tmr = setTimeout(update, 160);
    });
    inp.addEventListener('focus', function(){ if (inp.value.trim().length >= 2) update(); });
    inp.addEventListener('keydown', function(e){
      var links = box.querySelectorAll('a.sg-item');
      if (box.style.display === 'none' || !links.length) return;
      if (e.key === 'ArrowDown'){ e.preventDefault(); active = Math.min(active+1, links.length-1); }
      else if (e.key === 'ArrowUp'){ e.preventDefault(); active = Math.max(active-1, -1); }
      else if (e.key === 'Enter'){ if (active >= 0){ e.preventDefault(); location.href = links[active].href; return; } else return; }
      else if (e.key === 'Escape'){ close(); return; }
      else return;
      links.forEach(function(a, k){ a.classList.toggle('act', k === active); });
      if (active >= 0) links[active].scrollIntoView({block:'nearest'});
    });
    document.addEventListener('click', function(e){
      if (!form.contains(e.target)) close();
    });
    form.addEventListener('submit', function(){ close(); });
  }

  function init(){
    document.querySelectorAll('form.findbox, form.sbox').forEach(wire);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  /* --- витрина марок в подвале --- */
  (function(){
    function renderBrands(){
      var box = document.getElementById('fbrands');
      if (!box || box.dataset.done || !window.BRANDS) return;
      box.dataset.done = '1';
      var base = box.getAttribute('data-base') || '';
      var html = '';
      for (var i=0; i<window.BRANDS.length; i++){
        var b = window.BRANDS[i];
        html += '<a href="' + base + 'search.html?q=' + encodeURIComponent(b[0]) + '" title="' + esc(b[0]) + '">' +
                '<img src="' + base + 'images/brands/' + esc(b[1]) + '" alt="' + esc(b[0]) + '" loading="lazy"></a>';
      }
      box.innerHTML = html;
    }
    function initBrands(){
      if (!document.getElementById('fbrands')) return;
      if (window.BRANDS) { renderBrands(); return; }
      var cur = document.currentScript && document.currentScript.src || '';
      var sc = document.createElement('script');
      sc.src = (cur ? cur.replace(/[^\/]*$/, '') : '') + 'brands.js';
      sc.onload = renderBrands;
      document.head.appendChild(sc);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBrands);
    else initBrands();
  })();

  /* --- липкая нижняя панель в карточке товара (мобила) --- */
  // 7) липкая нижняя панель в карточке товара (мобила): цена + «Заказать» + «КП»
  var pdp = document.querySelector('.pdp');
  if (pdp) {
    var sbActs = pdp.querySelector('.acts');
    var sbPrice = pdp.querySelector('.price');
    var sbBtn = sbActs && sbActs.querySelector('a.btn');
    var sbar = document.createElement('div');
    sbar.className = 'sbar'; sbar.id = 'sbar';
    sbar.innerHTML = '<div class="sbar-p">' + (sbPrice ? sbPrice.innerHTML : '') + '</div>' +
      '<a class="sbar-b" href="' + (sbBtn ? sbBtn.getAttribute('href') : '#contact') + '">Заказать</a>' +
      '<button type="button" class="sbar-b sec" id="sbar-kp">КП</button>';
    document.body.appendChild(sbar);
    var sbKp = sbar.querySelector('#sbar-kp');
    sbKp.addEventListener('click', function () {
      var k = document.getElementById('kp-open');
      if (k) k.click(); else location.href = 'index.html#contact';
    });
    function sbToggle() {
      var show = window.scrollY > 240;
      if (sbActs) show = sbActs.getBoundingClientRect().top < 40 || window.scrollY > 400;
      sbar.classList.toggle('show', show);
      document.body.classList.toggle('has-sbar', show);
    }
    window.addEventListener('scroll', sbToggle, {passive: true});
    sbToggle();
  }
})();
