/* Калькулятор мощности: отметил потребителей → считаем кВт с запасом
   и подбираем подходящие генераторы из каталога (search-index.js грузим лениво). */
(function () {
  var box = document.getElementById('calc-loads');
  if (!box) return;
  var out = document.getElementById('calc-out');
  var items = document.getElementById('calc-items');
  var more = document.getElementById('calc-more');
  var DATA = null, loading = false, lastNeed = 0, afterLoad = null;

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

  function showOffers() {
    if (more) more.hidden = true;
    if (!items) return;
    items.innerHTML = '<div class="calc-hint">Подбираю из каталога…</div>';
    load(function () {
      var need = lastNeed;
      var cats = window.SEARCH_CATS || [];
      var ci = -1, cname = 'dizel';
      for (var i = 0; i < cats.length; i++) if (cats[i][0] === 'dizel') { ci = i; break; }
      var res = [];
      for (var k = 0; k < DATA.length; k++) {
        var r = DATA[k];
        if (ci >= 0 && r[7] !== ci) continue;
        var kw = r[2] || 0;
        if (!kw || kw < need || kw > need * 1.6) continue;
        res.push(r);
      }
      res.sort(function (a, b) { return (a[2] - b[2]) || ((a[1] || 1e12) - (b[1] || 1e12)); });
      var seen = {}, picked = [];
      for (var j = 0; j < res.length && picked.length < 4; j++) {
        var key = res[j][0];
        if (seen[key]) continue;
        seen[key] = 1; picked.push(res[j]);
      }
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
        more.href = 'search.html?q=' + encodeURIComponent(need + ' кВт');
        more.textContent = 'Все генераторы от ' + need + ' кВт →';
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
    if (need !== lastNeed) { lastNeed = need; showOffers(); }
  }

  box.addEventListener('change', calc);
  calc();
})();
