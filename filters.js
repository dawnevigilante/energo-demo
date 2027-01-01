/* Фильтры каталога: топливо, охлаждение, исполнение, АВР, запуск.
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
  if (!cat) return;
  var origCat = cat.innerHTML;
  var origPager = pager ? pager.outerHTML : '';
  var pagerShown = true;
  var DATA = null, loaded = false, loading = false;
  var state = {};          // группа -> бит
  var cur = [];            // текущая выборка
  var shown = 0;
  var STEP = 60;

  if (fmorewrap && pager && pager.parentNode) {
    pager.parentNode.insertBefore(fmorewrap, pager);
  }
  var chips = [].slice.call(box.querySelectorAll('.fch'));
  chips.forEach(function (el) {
    el.setAttribute('data-label', el.textContent.trim());
    el.addEventListener('click', function () {
      var bit = parseInt(el.getAttribute('data-b'), 10);
      withData(function () {
        var g = el.getAttribute('data-grp');
        if (state[g] === bit) { delete state[g]; el.classList.remove('on'); }
        else {
          var prev = box.querySelector('.fch.on[data-grp="' + g + '"]');
          if (prev) prev.classList.remove('on');
          state[g] = bit;
          el.classList.add('on');
        }
        apply();
      });
    });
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
      countChips();
      cb();
    };
    s.onerror = function () { loading = false; };
    document.head.appendChild(s);
  }

  function countChips() {
    chips.forEach(function (el) {
      var bit = parseInt(el.getAttribute('data-b'), 10) | 0;
      var n = 0;
      for (var i = 0; i < DATA.length; i++) if (DATA[i][6] & bit) n++;
      el.setAttribute('data-n', n);
      if (!n) { el.style.display = 'none'; return; }
      el.innerHTML = esc(el.getAttribute('data-label')) + ' <span>' + fmt(n) + '</span>';
    });
  }

  function activeBits() {
    var out = [];
    for (var k in state) if (state[k]) out.push(state[k]);
    return out;
  }

  function apply() {
    var bits = activeBits();
    if (!bits.length) {
      cat.innerHTML = origCat;
      if (pager) { pager.style.display = pagerShown ? '' : 'none'; }
      if (fmorewrap) fmorewrap.hidden = true;
      fcount.textContent = '';
      cur = [];
      return;
    }
    if (pager) pager.style.display = 'none';
    cur = DATA.filter(function (r) {
      for (var i = 0; i < bits.length; i++) if (!(r[6] & bits[i])) return false;
      return true;
    });
    shown = 0;
    cat.innerHTML = '';
    renderMore();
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
    if (!cur.length) {
      cat.innerHTML = '<div class="fempty">По выбранным фильтрам ничего не найдено. Снимите один из фильтров.</div>';
    }
  }

  if (fmore) fmore.addEventListener('click', function () { renderMore(); });

  if (freset) freset.addEventListener('click', function () {
    state = {};
    chips.forEach(function (el) { el.classList.remove('on'); });
    if (!loaded) { fcount.textContent = ''; return; }
    apply();
  });
})();
