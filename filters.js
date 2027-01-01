/* Фильтры каталога (v9): многозначный выбор.
   Внутри группы чипы складываются по ИЛИ (можно нажать несколько),
   между группами — по И. Счётчики пересчитываются под текущий выбор.
   Индекс раздела (f-<slug>.js) грузится лениво при первом клике по чипу. */
(function () {
  var box = document.getElementById('filts');
  if (!box) return;
  var cat = document.querySelector('.catalog');
  var pager = document.querySelector('.pager');
  var fcount = document.getElementById('fcount');
  var freset = document.getElementById('freset');
  var fmorewrap = document.getElementById('fmorewrap');
  var fmore = document.getElementById('fmore');
  var sortsel = document.getElementById('sortsel');
  if (!cat) return;
  var sort = '';
  if (sortsel) sortsel.addEventListener('change', function () { sort = sortsel.value; withData(apply); });
  var origCat = cat.innerHTML;
  var origPager = pager ? pager.outerHTML : '';
  var pagerShown = true;
  var DATA = null, loaded = false, loading = false;
  var chips = [].slice.call(box.querySelectorAll('.fch'));
  var groups = {};
  var cur = [];
  var shown = 0;
  var STEP = 60;

  if (fmorewrap && pager && pager.parentNode) {
    pager.parentNode.insertBefore(fmorewrap, pager);
  }
  chips.forEach(function (el) {
    if (!el.getAttribute('data-label')) el.setAttribute('data-label', el.textContent.trim());
    var g = el.getAttribute('data-grp');
    (groups[g] = groups[g] || []).push(el);
    el.addEventListener('click', function () {
      if (el.classList.contains('z') && !el.classList.contains('on')) return;
      el.classList.toggle('on');
      withData(apply);
    });
  });

  // сворачивание групп и «показать все» для длинных списков (двигатели)
  [].forEach.call(box.querySelectorAll('.fgrp'), function (g) {
    var h = g.querySelector('.fgrp-h');
    if (h) h.addEventListener('click', function () {
      g.classList.toggle('closed');
      h.setAttribute('aria-expanded', !g.classList.contains('closed'));
    });
    var opts = g.querySelector('.fopts');
    if (opts && opts.querySelectorAll('.fch').length > 8) {
      g.classList.add('fold');
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'fmore-opt';
      var nAll = opts.querySelectorAll('.fch').length;
      btn.textContent = 'Показать все (' + nAll + ')';
      btn.addEventListener('click', function () {
        var open = g.classList.toggle('open');
        btn.textContent = open ? 'Свернуть' : 'Показать все (' + nAll + ')';
      });
      g.appendChild(btn);
    }
  });
  // мобильный переключатель панели
  var fmob = document.getElementById('fmob');
  if (fmob) fmob.addEventListener('click', function () {
    var open = box.classList.toggle('open');
    fmob.setAttribute('aria-expanded', open);
    fmob.textContent = open ? 'Скрыть фильтры' : 'Фильтры';
  });

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function money(n) { return n ? fmt(n) + ' ₽' : 'Цена по запросу'; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function card(r) {
    var href = esc(r[4]);
    var name = esc(r[0]);
    var img = r[3];
    var thumb = img
      ? '<div class="thumb"><a href="' + href + '"><img src="images/v2/' + esc(img) + '" alt="' + name + '" loading="lazy"></a></div>'
      : '<div class="thumb">фото по запросу</div>';
    return '\n      <div class="item">\n        ' + thumb +
      '\n        <h4><a href="' + href + '">' + name + '</a></h4>\n' +
      '        <div class="meta">' + esc(r[5]) + '</div>\n' +
      '        <div class="price">' + money(r[1]) + '</div>\n' +
      '        <div class="acts-row"><a class="order" href="' + href + '">Подробнее</a>' +
      '<a class="order alt" href="index.html#contact">Заказать</a></div>\n      </div>\n    ';
  }

  function withData(cb) {
    if (loaded) return cb();
    if (loading) return;
    loading = true;
    var s = document.createElement('script');
    s.src = box.getAttribute('data-src');
    s.onload = function () {
      loaded = true; loading = false;
      DATA = window.FDATA || [];
      countChips([]);
      cb();
    };
    s.onerror = function () { loading = false; };
    document.head.appendChild(s);
  }

  // --- подходит ли чип строке данных (бит, диапазон kW/цены, бренд, «по запросу»)
  function chipOk(el, r) {
    var b = el.getAttribute('data-b');
    if (b) return (r[6] & (b | 0)) !== 0;
    if (el.getAttribute('data-zero')) return !r[1];
    var lo = el.getAttribute('data-lo');
    if (lo !== null) {
      var v = el.getAttribute('data-f') === 'price' ? r[1] : r[2];
      if (!v || v <= 0) return false;
      if (v < +lo) return false;
      var hi = el.getAttribute('data-hi');
      if (hi && v >= +hi) return false;
      return true;
    }
    var s = el.getAttribute('data-s');
    if (s) return r[7] === s;
    return false;
  }

  function groupSel(g) {
    return (groups[g] || []).filter(function (el) { return el.classList.contains('on'); });
  }

  function activeGroups() {
    var out = [];
    for (var g in groups) {
      var s = groupSel(g);
      if (s.length) out.push([g, s]);
    }
    return out;
  }

  function rowMatches(r, sel) {
    for (var i = 0; i < sel.length; i++) {
      var cs = sel[i][1], ok = false;
      for (var j = 0; j < cs.length; j++) if (chipOk(cs[j], r)) { ok = true; break; }
      if (!ok) return false;
    }
    return true;
  }

  // счётчик чипа = число позиций, подходящих под все ДРУГИЕ группы + под этот чип
  function countChips(sel) {
    for (var g in groups) {
      var others = sel.filter(function (p) { return p[0] !== g; });
      var rows = DATA.filter(function (r) { return rowMatches(r, others); });
      groups[g].forEach(function (el) {
        var n = 0;
        for (var i = 0; i < rows.length; i++) if (chipOk(el, rows[i])) n++;
        el.setAttribute('data-n', n);
        el.classList.toggle('z', !n);
        el.innerHTML = '<i class="fbox" aria-hidden="true"></i><span class="fch-t">' + esc(el.getAttribute('data-label')) +
          '</span><span class="fnum">' + fmt(n) + '</span>';
        if (!el.getAttribute('data-init')) {
          el.setAttribute('data-init', '1');
          el.style.display = n ? '' : 'none';
        }
      });
    }
  }

  function bySort(a, b) {
    var A, B;
    if (sort === 'pa' || sort === 'pd') {
      A = a[1] || 0; B = b[1] || 0;
      if (!A !== !B) return A ? -1 : 1;
      if (!A) return 0;
      return sort === 'pa' ? A - B : B - A;
    }
    A = a[2] || 0; B = b[2] || 0;
    if (!A !== !B) return A ? -1 : 1;
    if (!A) return 0;
    return sort === 'ka' ? A - B : B - A;
  }

  function apply() {
    if (!loaded) return;
    var sel = activeGroups();
    if (!sel.length && !sort) {
      cat.innerHTML = origCat;
      if (pager) { pager.style.display = pagerShown ? '' : 'none'; }
      if (fmorewrap) fmorewrap.hidden = true;
      fcount.textContent = '';
      cur = []; shown = 0;
      countChips([]);
      return;
    }
    if (pager) pager.style.display = 'none';
    cur = sel.length ? DATA.filter(function (r) { return rowMatches(r, sel); }) : DATA.slice();
    if (sort) cur.sort(bySort);
    shown = 0;
    cat.innerHTML = '';
    renderMore();
    countChips(sel);
  }

  function renderMore() {
    var frag = [];
    var end = Math.min(shown + STEP, cur.length);
    for (var i = shown; i < end; i++) frag.push(card(cur[i]));
    cat.insertAdjacentHTML('beforeend', frag.join(''));
    shown = end;
    fcount.innerHTML = cur.length
      ? 'Найдено: <b>' + fmt(cur.length) + '</b> из ' + fmt(DATA.length) + ' · показано ' + fmt(shown)
      : '';
    if (fmorewrap) {
      fmorewrap.hidden = !(cur.length > shown);
      if (fmore) fmore.textContent = 'Показать ещё ' + Math.min(STEP, cur.length - shown);
    }
    if (!cur.length && activeGroups().length) {
      cat.innerHTML = '<div class="fempty">По выбранным фильтрам ничего не найдено. Снимите один из фильтров.</div>';
    }
  }

  if (fmore) fmore.addEventListener('click', function () { renderMore(); });

  if (freset) freset.addEventListener('click', function () {
    chips.forEach(function (el) { el.classList.remove('on'); });
    if (!loaded) { fcount.textContent = ''; return; }
    apply();
  });
})();
