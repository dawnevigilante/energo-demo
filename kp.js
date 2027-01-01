/* КП: вход для клиентов и генерация коммерческого предложения (.docx)
   Файлы рядом: kp-access.json (логины/пароли), kp-template.docx (шаблон), jszip.min.js */
(function(){
  'use strict';

  var AUTH_KEY = '***';
  var DAYS = 30;

  function readAuth(){
    try {
      var o = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
      if (!o || !o.u || (o.exp && o.exp < Date.now())) return null;
      return o;
    } catch(e){ return null; }
  }
  function writeAuth(u){
    localStorage.setItem(AUTH_KEY, JSON.stringify({u: u.login, n: u.name || u.login, exp: Date.now() + DAYS*86400000}));
  }
  function dropAuth(){ try { localStorage.removeItem(AUTH_KEY); } catch(e){} }

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function money(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function d2(n){ return n < 10 ? '0' + n : '' + n; }

  /* ---------------- страница входа ---------------- */
  var lf = document.getElementById('kp-login-form');
  if (lf) {
    var errBox = document.getElementById('kp-login-err');
    lf.addEventListener('submit', function(e){
      e.preventDefault();
      if (errBox) errBox.textContent = '';
      var login = String(lf.elements.login.value || '').trim().toLowerCase();
      var pass = String(lf.elements.pass.value || '');
      fetch('kp-access.json', {cache: 'no-store'})
        .then(function(r){ if (!r.ok) throw new Error('нет файла доступа (HTTP ' + r.status + ')'); return r.json(); })
        .then(function(j){
          var users = (j && j.users) || [], u = null;
          for (var i = 0; i < users.length; i++)
            if (String(users[i].login).toLowerCase() === login && String(users[i].password) === pass) u = users[i];
          if (!u) { if (errBox) errBox.textContent = 'Неверный логин или пароль'; return; }
          writeAuth(u);
          var next = new URLSearchParams(location.search).get('next');
          location.href = next || 'index.html';
        })
        .catch(function(e2){ if (errBox) errBox.textContent = 'Ошибка входа: ' + e2.message; });
    });
    return;
  }

  /* ---------------- карточка товара ---------------- */
  var pdp = document.querySelector('.pdp');
  if (!pdp) return;

  var auth = readAuth();
  var acts = pdp.querySelector('.acts');
  if (!acts) return;

  /* без входа кнопку КП не показываем (и в липкой панели тоже) */
  if (!auth) {
    if (!document.getElementById('kp-css-hide')) {
      var sth = document.createElement('style'); sth.id = 'kp-css-hide';
      sth.textContent = '#sbar-kp{display:none!important}';
      document.head.appendChild(sth);
    }
    return;
  }

  var btn = document.createElement('a');
  btn.className = 'btn';
  btn.id = 'kp-open';
  btn.href = '#';
  btn.textContent = 'Коммерческое предложение (.docx)';
  acts.appendChild(btn);

  var who = document.createElement('div');
  who.id = 'kp-who';
  who.className = 'kp-who';
  who.innerHTML = 'Клиент: <b>' + esc(auth.n) + '</b> · <a href="#" id="kp-exit">выйти</a>';
  acts.parentNode.insertBefore(who, acts.nextSibling);

  document.addEventListener('click', function(e){
    if (e.target && e.target.id === 'kp-exit') { e.preventDefault(); dropAuth(); location.reload(); }
  });
  btn.addEventListener('click', function(e){ e.preventDefault(); openKp(); });

  /* ---------------- данные карточки ---------------- */
  function pageData(){
    var name = (document.querySelector('h1') || {}).textContent || document.title;
    name = name.replace(/\s+/g, ' ').trim();

    var paras = [];
    var dbox = document.querySelector('.pdp-desc');
    if (dbox) [].forEach.call(dbox.querySelectorAll('p'), function(p){
      var t = p.textContent.replace(/\s+/g, ' ').trim(); if (t) paras.push(t);
    });
    // отрезаем хвост из коротких пунктов-преимуществ: берём ведущие описательные абзацы
    if (paras.length > 1) {
      var cut = -1;
      for (var i = 0; i < paras.length; i++) if (paras[i].length < 100) { cut = i; break; }
      if (cut > 0) paras = paras.slice(0, cut);
      else if (cut === 0) paras = [paras[0]];
      if (paras.length > 4) paras = paras.slice(0, 4);
    }
    if (!paras.length) paras = [name + '.'];

    var GROUPS = {'характеристики': 'Основные характеристики', 'основное': 'Основные характеристики', 'основные': 'Основные характеристики'};
    var groups = [], gidx = {};
    [].forEach.call(document.querySelectorAll('table.specs tr'), function(tr){
      var th = tr.querySelector('th'), td = tr.querySelector('td');
      if (!th || !td) return;
      var k = th.textContent.replace(/\s+/g, ' ').trim(), v = td.textContent.replace(/\s+/g, ' ').trim();
      var g = 'Основные характеристики';
      var m = k.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
      if (m) { k = m[1].trim(); g = m[2].trim(); }
      var gl = g.toLowerCase();
      g = GROUPS[gl] || (g.charAt(0).toUpperCase() + g.slice(1));
      if (!gidx.hasOwnProperty(g)) { gidx[g] = groups.length; groups.push({title: g, rows: []}); }
      groups[gidx[g]].rows.push([k, v]);
    });

    var priceTxt = ((document.querySelector('.price') || {}).textContent || '').replace(/\u00a0/g, ' ');
    var pm = priceTxt.match(/([\d\s]{2,})\s*₽/);
    var price = pm ? parseInt(pm[1].replace(/\s/g, ''), 10) : '';

    return {name: name, desc: paras, specs: groups, price: price};
  }

  /* ---------------- модалка КП ---------------- */
  var kbg = null;
  function kpCss(){
    if (document.getElementById('kp-css')) return;
    var st = document.createElement('style'); st.id = 'kp-css';
    st.textContent =
      '.kp-who{font-size:13px;color:#6b6b6b;margin-top:10px}' +
      '.kp-who a{color:#111;text-decoration:underline}' +
      '.mdl .kp-lbl{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:700;color:#444}' +
      '.mdl .kp-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
      '.mdl .kp-chk{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:#111}' +
      '.mdl .kp-chk input{width:auto;min-height:0;height:18px;margin:0}' +
      '.mdl .kp-fs{border:1px solid #e4e4e4;border-radius:4px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;margin:0}' +
      '.mdl .kp-fs legend{font-size:13px;font-weight:700;color:#444;padding:0 6px}' +
      '@media(max-width:560px){.mdl .kp-grid2{grid-template-columns:1fr 1fr}}';
    document.head.appendChild(st);
  }

  function openKp(){
    kpCss();
    if (!kbg) {
      var d = pageData();
      var today = new Date();
      var iso = today.getFullYear() + '-' + d2(today.getMonth()+1) + '-' + d2(today.getDate());
      var num = 'ЭР-' + today.getFullYear() + d2(today.getMonth()+1) + d2(today.getDate()) + '-' + String(Math.floor(Math.random()*900)+100);

      kbg = document.createElement('div');
      kbg.id = 'kpBg'; kbg.className = 'mbg';
      kbg.setAttribute('role', 'dialog'); kbg.setAttribute('aria-modal', 'true');
      kbg.innerHTML =
        '<div class="mdl">' +
        '<button class="mx" type="button" aria-label="Закрыть">×</button>' +
        '<h3>Коммерческое предложение</h3>' +
        '<p class="msub">' + esc(d.name) + '</p>' +
        '<form id="kp-form">' +
          '<div class="kp-grid2">' +
            '<label class="kp-lbl">Количество, шт<input name="qty" type="number" min="1" step="1" value="1" required></label>' +
            '<label class="kp-lbl">Цена за ед., ₽<input name="price" inputmode="numeric" value="' + (d.price ? money(d.price) : '') + '" required></label>' +
          '</div>' +
          '<label class="kp-lbl">Срок поставки' +
            '<select name="term"><option value="в наличии">в наличии</option><option value="под заказ (5–7 дней)">под заказ (5–7 дней)</option><option value="под заказ (2–4 недели)">под заказ (2–4 недели)</option></select>' +
          '</label>' +
          '<fieldset class="kp-fs"><legend>Дополнительно</legend>' +
            '<label class="kp-chk"><input type="checkbox" name="opt" value="delivery"> Доставка до объекта</label>' +
            '<label class="kp-chk"><input type="checkbox" name="opt" value="install"> Монтаж и пусконаладка</label>' +
            '<label class="kp-chk"><input type="checkbox" name="opt" value="training"> Обучение персонала</label>' +
            '<label class="kp-chk"><input type="checkbox" name="opt" value="trailer"> Установка генератора на прицеп</label>' +
          '</fieldset>' +
          '<div class="kp-grid2">' +
            '<label class="kp-lbl">№ КП<input name="num" value="' + esc(num) + '"></label>' +
            '<label class="kp-lbl">Дата<input name="date" type="date" value="' + iso + '" required></label>' +
          '</div>' +
          '<label class="kp-lbl">Примечание (каждая строка — отдельный абзац в КП)<textarea name="extra" rows="2" placeholder="Например: Срок действия предложения — 14 дней."></textarea></label>' +
          '<button type="submit">Скачать КП (.docx)</button>' +
          '<div class="ok" id="kp-ok">Файл сформирован — смотрите загрузки браузера.</div>' +
          '<div class="err" id="kp-err" style="color:#b3261e;font-size:13px"></div>' +
          '<div class="fine">Файл .docx можно открыть в Word и отредактировать.</div>' +
        '</form></div>';
      document.body.appendChild(kbg);
      kbg.addEventListener('click', function(e){ if (e.target === kbg) closeKp(); });
      kbg.querySelector('.mx').addEventListener('click', closeKp);
      kbg.querySelector('#kp-form').addEventListener('submit', function(e){
        e.preventDefault();
        submitKp(d);
      });
    }
    kbg.classList.add('show');
    document.body.style.overflow = 'hidden';
  }
  function closeKp(){
    if (!kbg) return;
    kbg.classList.remove('show');
    document.body.style.overflow = '';
  }
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && kbg && kbg.classList.contains('show')) closeKp(); });

  function submitKp(d){
    var f = kbg.querySelector('#kp-form');
    var errEl = kbg.querySelector('#kp-err');
    errEl.textContent = '';
    var qty = Math.max(1, parseInt(f.elements.qty.value, 10) || 1);
    var price = parseInt(String(f.elements.price.value).replace(/[^\d]/g, ''), 10) || 0;
    if (!price) { errEl.textContent = 'Укажите цену за единицу (₽)'; return; }

    var opts = [].filter.call(f.querySelectorAll('input[name=opt]'), function(c){ return c.checked; }).map(function(c){ return c.value; });
    var extra = String(f.elements.extra.value || '').split(/\r?\n/).map(function(s){ return s.trim(); }).filter(Boolean);
    var dv = String(f.elements.date.value || '').split('-');
    var dateStr = dv.length === 3 ? dv[2] + '.' + dv[1] + '.' + dv[0] + ' г.' : f.elements.date.value;
    var num = String(f.elements.num.value || '').trim();

    var notes = ['Цены указаны в российских рублях, с НДС 22%, без учета доставки.',
                 'Срок поставки – ' + f.elements.term.value + '.'];
    var OPT = {
      delivery: 'Доставка до объекта Заказчика — по согласованию.',
      install: 'Монтаж и пусконаладочные работы — по согласованию.',
      training: 'Обучение персонала Заказчика — 1 день.',
      trailer: 'Установка генератора на прицеп – 7 (семь) рабочих дней.'
    };
    opts.forEach(function(o){ if (OPT[o]) notes.push(OPT[o]); });
    extra.forEach(function(s){ notes.push(s); });

    var btnS = f.querySelector('button[type=submit]');
    var label = btnS.textContent;
    btnS.disabled = true; btnS.textContent = 'Формирую…';
    buildDocx({
      num: num, date: dateStr, name: d.name, desc: d.desc, specs: d.specs,
      qty: qty, price: price, sum: qty * price, notes: notes
    }).then(function(blob){
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'КП ' + (num ? num + ' ' : '') + d.name.replace(/[\\/:*?"<>|]+/g, '').slice(0, 80) + '.docx';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
      var ok = kbg.querySelector('#kp-ok'); ok.style.display = 'block';
      setTimeout(function(){ ok.style.display = 'none'; }, 6000);
    }).catch(function(err){
      errEl.textContent = 'Не удалось собрать документ: ' + (err && err.message ? err.message : err);
    }).then(function(){
      btnS.disabled = false; btnS.textContent = label;
    });
  }

  /* ---------------- сборка docx из шаблона ---------------- */
  var WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  function els(doc, local){ return doc.getElementsByTagNameNS(WNS, local); }
  function findT(doc, marker){
    var ts = els(doc, 't');
    for (var i = 0; i < ts.length; i++) if ((ts[i].textContent || '').indexOf(marker) !== -1) return ts[i];
    return null;
  }
  function setIn(node, marker, val){
    var ts = node.getElementsByTagNameNS(WNS, 't');
    for (var i = 0; i < ts.length; i++){
      var t = ts[i].textContent || '';
      if (t.indexOf(marker) !== -1){ ts[i].textContent = t.replace(marker, val); return true; }
    }
    return false;
  }
  function findP(doc, marker){
    var t = findT(doc, marker); if (!t) return null;
    var p = t; while (p && p.nodeName !== 'w:p') p = p.parentNode;
    return p;
  }
  function findTr(doc, marker){
    var t = findT(doc, marker); if (!t) return null;
    var tr = t; while (tr && tr.nodeName !== 'w:tr') tr = tr.parentNode;
    return tr;
  }
  function expandParagraph(p, marker, lines){
    var parent = p.parentNode;
    for (var i = 0; i < lines.length; i++){
      var c = p.cloneNode(true);
      setIn(c, marker, lines[i]);
      parent.insertBefore(c, p);
    }
    parent.removeChild(p);
  }

  function photoBytes(url){
    return new Promise(function(resolve, reject){
      var img = new Image();
      img.onload = function(){
        try {
          var c = document.createElement('canvas'); c.width = 400; c.height = 400;
          var x = c.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 400);
          var s = Math.min(400 / img.width, 400 / img.height);
          var w = img.width * s, h = img.height * s;
          x.drawImage(img, (400 - w) / 2, (400 - h) / 2, w, h);
          c.toBlob(function(b){ b ? b.arrayBuffer().then(resolve) : reject(new Error('canvas')); }, 'image/jpeg', 0.88);
        } catch(e){ reject(e); }
      };
      img.onerror = function(){ reject(new Error('фото не загрузилось')); };
      img.src = url;
    });
  }

  function dropPhoto(doc){
    var vml = doc.getElementsByTagName('v:imagedata');
    for (var i = 0; i < vml.length; i++){
      if (vml[i].getAttribute('r:id') === 'rId6'){
        var p = vml[i]; while (p && p.nodeName !== 'w:p') p = p.parentNode;
        if (p && p.parentNode) p.parentNode.removeChild(p);
        return;
      }
    }
  }

  function ensureJsZip(){
    return new Promise(function(resolve, reject){
      if (typeof JSZip !== 'undefined') { resolve(); return; }
      var s = document.createElement('script');
      s.src = 'jszip.min.js';
      s.onload = function(){ resolve(); };
      s.onerror = function(){ reject(new Error('jszip.min.js не загрузился')); };
      document.head.appendChild(s);
    });
  }

  function buildDocx(d){
    return new Promise(function(resolve, reject){
      var imgUrl = (document.querySelector('.pdp .big img') || document.querySelector('.pdp img') || {}).src;
      var jobs = [ensureJsZip(), fetch('kp-template.docx', {cache: 'no-cache'}).then(function(r){
        if (!r.ok) throw new Error('шаблон kp-template.docx не найден (HTTP ' + r.status + ')');
        return r.arrayBuffer();
      })];
      jobs.push(imgUrl ? photoBytes(imgUrl).catch(function(){ return null; }) : Promise.resolve(null));

      Promise.all(jobs).then(function(res){
        var tplBuf = res[1], imgBuf = res[2];
        return JSZip.loadAsync(tplBuf).then(function(zip){
          return zip.file('word/document.xml').async('string').then(function(xml){
            var doc = new DOMParser().parseFromString(xml, 'application/xml');
            if (doc.getElementsByTagName('parsererror').length) throw new Error('шаблон повреждён');
            if (findT(doc, '@@NAME@@') === null) throw new Error('в шаблоне нет меток');

            // № и дата
            var pn = findT(doc, '@@NUM@@'); pn.textContent = '№ ' + d.num;
            var pd = findT(doc, '@@DATE@@'); pd.textContent = 'От ' + d.date;

            // название и описание
            var pName = findP(doc, '@@NAME@@'); setIn(pName, '@@NAME@@', d.name);
            expandParagraph(findP(doc, '@@DESC@@'), '@@DESC@@', d.desc);

            // характеристики
            if (!d.specs.length) d.specs = [{title: 'Основные характеристики', rows: [['Наименование', d.name]]}];
            var sectRow = findTr(doc, '@@SECT@@'), keyRow = findTr(doc, '@@KEY@@');
            var tbl = sectRow.parentNode;
            var add = [];
            d.specs.forEach(function(g){
              var sr = sectRow.cloneNode(true); setIn(sr, '@@SECT@@', g.title); add.push(sr);
              g.rows.forEach(function(kv){
                var kr = keyRow.cloneNode(true);
                setIn(kr, '@@KEY@@', kv[0]); setIn(kr, '@@VAL@@', kv[1]);
                add.push(kr);
              });
            });
            add.forEach(function(r){ tbl.insertBefore(r, sectRow); });
            tbl.removeChild(sectRow); tbl.removeChild(keyRow);

            // таблица «Коммерческое предложение»
            var pRow = findTr(doc, '@@GOODS@@'), tRow = findTr(doc, '@@TOTAL@@');
            setIn(pRow, '@@PN@@', '1'); setIn(pRow, '@@GOODS@@', d.name);
            setIn(pRow, '@@QTY@@', String(d.qty)); setIn(pRow, '@@PRICE@@', money(d.price));
            setIn(pRow, '@@SUM@@', money(d.sum));
            setIn(tRow, '@@TOTAL@@', money(d.sum));

            // примечания
            expandParagraph(findP(doc, '@@NOTES@@'), '@@NOTES@@', d.notes);

            if (!imgBuf) dropPhoto(doc); // фото не получилось — убираем картинку из шаблона
            var out = new XMLSerializer().serializeToString(doc);
            if (out.indexOf('<?xml') !== 0) out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' + out;
            zip.file('word/document.xml', out);
            if (imgBuf) zip.file('word/media/image1.jpeg', imgBuf);
            return zip.generateAsync({type: 'blob', compression: 'DEFLATE', compressionOptions: {level: 6}});
          });
        });
      }).then(resolve).catch(reject);
    });
  }

})();
