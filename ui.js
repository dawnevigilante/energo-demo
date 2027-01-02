/* v6: микроанимации — появление блоков, липкая шапка с тенью, кнопка «наверх», плавные фото */
(function(){
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1) фото: плавное появление по загрузке
  function wireImg(img){
    if (img.complete) return;
    img.style.opacity = '0';
    img.style.transition = 'opacity .3s ease';
    function show(){ img.style.opacity = '1'; }
    img.addEventListener('load', show, {once:true});
    img.addEventListener('error', show, {once:true});
  }
  document.querySelectorAll('img').forEach(wireImg);

  // 2) появление карточек/блоков при прокрутке (стаггер по ряду)
  var sel = '.item,.sec-card,.card,.pdp .big,.specs,.rel,.cat-title,.adv,.step,' +
            '.offer,.bcard,.rec,.rec-main,.pick,.dlv-card,.chips,.calc,.calc-res,' +
            '.calc-loads,.filts,.page-head,.kicker,.sub,.subh,h2';
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (e.isIntersecting) {
          var el = e.target;
          el.classList.add('in'); io.unobserve(el);
          // после анимации снимаем .rv, чтобы ховер-переходы снова были быстрыми
          setTimeout(function(){ el.classList.remove('rv','in'); el.style.transitionDelay = ''; }, 900);
        }
      });
    }, {rootMargin:'0px 0px -8% 0px', threshold:0.05});
    var lastParent = null, n = -1;
    document.querySelectorAll(sel).forEach(function(el){
      // только элементы ниже первого экрана
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.9) return;
      // номер в ряду: индекс среди соседей (стаггер 0..5 -> 0..225 мс)
      var idx = 0;
      if (el.parentNode) {
        if (el.parentNode !== lastParent) { lastParent = el.parentNode; n = -1; }
        idx = ++n;
      }
      if (idx > 5) idx = 5;
      el.classList.add('rv');
      el.style.transitionDelay = (idx * 45) + 'ms';
      io.observe(el);
    });
  }

  // 3) тень у шапки при прокрутке
  var head = document.querySelector('header');
  var last = false;
  function onScroll(){
    var on = window.scrollY > 8;
    if (head && on !== last) { head.classList.toggle('scrolled', on); last = on; }
    if (btn) btn.classList.toggle('show', window.scrollY > 500);
  }
  window.addEventListener('scroll', onScroll, {passive:true});

  // 4) кнопка «наверх»
  var btn = document.createElement('button');
  btn.id = 'toTop'; btn.type = 'button'; btn.title = 'Наверх'; btn.setAttribute('aria-label','Наверх');
  btn.innerHTML = '↑';
  btn.addEventListener('click', function(){ window.scrollTo({top:0, behavior: reduce ? 'auto' : 'smooth'}); });
  document.body.appendChild(btn);
  onScroll();

  // 5) для страниц поиска: плавное появление результатов при перерисовке
  var res = document.getElementById('sres');
  if (res && 'MutationObserver' in window && !reduce) {
    new MutationObserver(function(){
      res.querySelectorAll('img').forEach(wireImg);
      var items = res.querySelectorAll('.item.sitem');
      for (var i=0;i<Math.min(items.length, 24);i++){
        (function(el, k){
          el.style.opacity = 0; el.style.transform = 'translateY(10px)';
          el.style.transition = 'opacity .3s ease, transform .3s ease';
          setTimeout(function(){ el.style.opacity = 1; el.style.transform = 'none'; }, 12 * k);
        })(items[i], i);
      }
    }).observe(res, {childList:true});
  }

  // 5б) калькулятор: число мягко «подпрыгивает» при пересчёте, позиции выезжают
  var cout = document.getElementById('calc-out');
  var citems = document.getElementById('calc-items');
  function pop(el){
    if (el.animate) el.animate([{transform:'scale(.92)',opacity:.35},{transform:'scale(1.05)'},{transform:'none'}],
      {duration:320, easing:'cubic-bezier(.22,.61,.36,1)'});
  }
  function slide(el, i){
    if (el.animate) el.animate([{transform:'translateY(8px)',opacity:0},{transform:'none',opacity:1}],
      {duration:280, delay:Math.min(i*40,200), easing:'cubic-bezier(.22,.61,.36,1)', fill:'backwards'});
  }
  if (cout && 'MutationObserver' in window && !reduce) {
    new MutationObserver(function(){
      var n = cout.querySelector('.calc-num'); if (n) pop(n);
      if (citems) citems.querySelectorAll('.calc-it').forEach(slide);
    }).observe(cout, {childList:true, subtree:true});
  }

  // 6) всплывающая форма заявки для кнопок «Получить расчёт» (data-modal)
  var mbg = null, mLast = null;
  function buildModal(){
    mbg = document.createElement('div');
    mbg.id = 'mdlBg'; mbg.className = 'mbg'; mbg.setAttribute('role','dialog'); mbg.setAttribute('aria-modal','true');
    mbg.innerHTML = '<div class="mdl"><button class="mx" type="button" aria-label="Закрыть">×</button>'+
      '<h3>Получить расчёт</h3><p class="msub">Нужна консультация и подбор? Оставьте заявку — с вами свяжутся наши инженеры: подберут оборудование под задачу и рассчитают доставку.</p>'+
      '<form><input type="text" name="name" placeholder="Ваше имя" aria-label="Ваше имя" required>'+
      '<input type="tel" name="phone" placeholder="Телефон" aria-label="Телефон" required>'+
      '<input type="email" name="email" placeholder="Email" aria-label="Email">'+
      '<textarea name="msg" rows="3" placeholder="Мощность, объект, сроки" aria-label="Мощность, объект, сроки"></textarea>'+
      '<button type="submit">Отправить заявку</button>'+
      '<div class="ok">Заявка принята (форма-заглушка). Позвоните по указанному телефону.</div>'+
      '<div class="fine">Нажимая кнопку, вы соглашаетесь с обработкой персональных данных.</div></form></div>';
    document.body.appendChild(mbg);
    mbg.addEventListener('click', function(e){ if (e.target === mbg) closeModal(); });
    mbg.querySelector('.mx').addEventListener('click', closeModal);
    var f = mbg.querySelector('form');
    f.addEventListener('submit', function(e){
      e.preventDefault();
      var ok = f.querySelector('.ok'); ok.style.display = 'block'; f.reset();
      setTimeout(function(){ ok.style.display = 'none'; }, 7000);
    });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && mbg.classList.contains('show')) closeModal(); });
  }
  function openModal(trigger){
    if (!mbg) buildModal();
    mLast = trigger || document.activeElement;
    mbg.classList.add('show');
    document.body.style.overflow = 'hidden';
    setTimeout(function(){ var i = mbg.querySelector('input'); if (i) i.focus(); }, 60);
  }
  function closeModal(){
    if (!mbg) return;
    mbg.classList.remove('show');
    document.body.style.overflow = '';
    if (mLast && mLast.focus) mLast.focus();
  }
  document.querySelectorAll('[data-modal]').forEach(function(el){
    el.addEventListener('click', function(e){ e.preventDefault(); openModal(el); });
  });
})();
