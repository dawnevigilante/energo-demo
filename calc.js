/* Калькулятор мощности: отметил потребителей → считаем кВт с запасом
   и подбираем подходящие генераторы из каталога (search-index.js грузим лениво). */
(function () {
  var box = document.getElementById('calc-loads');
  if (!box) return;
  var out = document.getElementById('calc-out');
  var items = document.getElementById('calc-items');
  var more = document.getElementById('calc-more');
  var DATA = null, loading = false, lastNeed = 0, lastWelder = false, afterLoad = null;

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function money(n) { return n ? fmt(n) + ' ₽' : 'Цена по запросу'; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function load(cb) {
    if (DATA) return cb();
    afterLoad = cb;
    if (loading) return;
    loading = true;
    var s = document.createElement('script');
    s.src = 'search-index.js';
    s.onload = function () { loading = false; DATA = window.SEARCH_INDEX || []; var f = afterLoad; afterLoad = null; if (f) f(); };
    s.onerror = function () { loading = false; if (items) items.innerHTML = '<div class="calc-hint">Не удалось загрузить каталог.</div>'; };
    document.head.appendChild(s);
  }

  function brandOf(r) { return ((r[3] || '') + ' ' + (r[0] || '')).toLowerCase(); }
  // приоритетные марки в выдаче калькулятора: Амперос, TSS/ТСС, Hyundai, Mitsui, iPower
  var PRI = [/амперос/, /tss|тсс/, /hyundai/, /mitsui/, /ipower/];
  function isPri(r) {
    var s = brandOf(r);
    for (var i = 0; i < PRI.length; i++) if (PRI[i].test(s)) return true;
    return false;
  }

  function showOffers(welder) {
    if (more) more.hidden = true;
    if (!items) return;
    items.innerHTML = '<div class="calc-hint">Подбираю из каталога…</div>';
    load(function () {
      var need = lastNeed;
      var cats = window.SEARCH_CATS || [];
      var ci = -1, code = welder ? 'svarka' : 'dizel';
      for (var i = 0; i < cats.length; i++) if (cats[i][0] === code) { ci = i; break; }
      var res = [];
      for (var k = 0; k < DATA.length; k++) {
        var r = DATA[k];
        if (ci >= 0 && r[7] !== ci) continue;
        if (welder && !isPri(r)) continue;
        res.push(r);
      }
      var picked = [], seen = {};
      function add(r) {
        if (!r || seen[r[0]]) return;
        seen[r[0]] = 1; picked.push(r);
      }
      function d(r) { var kw = r[2] || 0; return Math.abs(kw - need) + (kw < need ? 1000 : 0); }
      function byBrand(rx, n) {
        return res.filter(function (r) { return rx.test(brandOf(r)); })
          .sort(function (a, b) { return (d(a) - d(b)) || ((a[1] || 1e12) - (b[1] || 1e12)); })
          .slice(0, n);
      }
      if (welder) {
        // сварочные генераторы: только приоритетные марки, по 2 ближайших к расчётной мощности
        for (var p = 0; p < PRI.length; p++) byBrand(PRI[p], 2).forEach(add);
      } else {
        res = res.filter(function (r) { var kw = r[2] || 0; return kw && kw >= need && kw <= need * 1.6; });
        // сначала по одной ближайшей позиции каждой приоритетной марки, потом добор до 4
        for (var q = 0; q < PRI.length; q++) byBrand(PRI[q], 1).forEach(add);
        res.sort(function (a, b) { return (a[2] - b[2]) || ((a[1] || 1e12) - (b[1] || 1e12)); });
        for (var j = 0; j < res.length && picked.length < 4; j++) add(res[j]);
      }
      picked.sort(function (a, b) { return (a[2] - b[2]) || ((a[1] || 1e12) - (b[1] || 1e12)); });
      if (!picked.length) {
        items.innerHTML = '<div class="calc-hint">В каталоге нет готовых позиций в этом диапазоне — уточните задачу, подберём под заказ.</div>';
      } else {
        items.innerHTML = picked.map(function (r) {
          return '<div class="calc-it"><a href="' + esc(r[9]) + '">' + esc(r[0]) + '</a>' +
            '<b>' + r[2] + ' кВт</b><span>' + money(r[1]) + '</span></div>';
        }).join('');
      }
      if (more) {
        more.hidden = false;
        if (welder) {
          more.href = 'search.html?q=' + encodeURIComponent('сварочный генератор');
          more.textContent = 'Все сварочные генераторы →';
        } else {
          more.href = 'search.html?q=' + encodeURIComponent(need + ' кВт');
          more.textContent = 'Все генераторы от ' + need + ' кВт →';
        }
      }
    });
  }

  function calc() {
    var ins = box.querySelectorAll('input:checked');
    if (!ins.length) {
      out.innerHTML = '<span class="calc-hint">Отметьте потребители — посчитаем нужную мощность.</span>';
      if (items) items.innerHTML = '';
      if (more) more.hidden = true;
      return;
    }
    var sum = 0, extra = 0;
    for (var i = 0; i < ins.length; i++) {
      var kw = +ins[i].getAttribute('data-kw') || 0;
      var st = +ins[i].getAttribute('data-start') || 1;
      sum += kw;
      var e = kw * (st - 1);
      if (e > extra) extra = e;
    }
    var need = Math.ceil((sum + extra) * 1.15);
    // округляем до аккуратного шага
    if (need > 20) need = Math.ceil(need / 5) * 5;
    else if (need > 5) need = Math.ceil(need);
    out.innerHTML = '<div class="calc-num">' + need + '<span>кВт</span></div>' +
      '<p class="calc-note">Нагрузка ' + String(Math.round(sum * 10) / 10).replace('.', ',') + ' кВт' +
      (extra > 0 ? ', пусковой запас +' + String(Math.round(extra * 10) / 10).replace('.', ',') + ' кВт' : '') +
      ', резерв 15%. Рекомендуемая мощность — <b>от ' + need + ' кВт</b>.</p>';
    var welder = false;
    for (var w = 0; w < ins.length; w++) if (ins[w].getAttribute('data-cat') === 'svarka') welder = true;
    if (need !== lastNeed || welder !== lastWelder) { lastNeed = need; lastWelder = welder; showOffers(welder); }
  }

  box.addEventListener('change', calc);
  calc();
})();
