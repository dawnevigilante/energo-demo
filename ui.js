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
  var sel = '.item,.sec-card,.card,.pdp .big,.specs,.rel,.cat-title,.adv,.step';
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, {rootMargin:'0px 0px -8% 0px', threshold:0.05});
    var groups = {};
    document.querySelectorAll(sel).forEach(function(el){
      // только первые элементы, ниже первого экрана
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.9) return;
      el.classList.add('rv');
      el.style.transitionDelay = Math.min((el.cellIndex || 0) * 20, 120) + 'ms';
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
})();
