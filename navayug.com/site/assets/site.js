(function () {
  // mobile menu
  var t = document.querySelector('.menu-toggle'), nav = document.querySelector('nav.main');
  if (t) t.addEventListener('click', function () { var o = nav.classList.toggle('open'); t.setAttribute('aria-expanded', o); });

  // slideshows
  document.querySelectorAll('.slideshow').forEach(function (s) {
    var slides = s.querySelectorAll('.slide'), n = slides.length, i = 0, c = s.querySelector('.sc'), timer;
    function show(k) {
      slides[i].classList.remove('on'); i = (k + n) % n; slides[i].classList.add('on');
      var img = slides[(i + 1) % n].querySelector('img'); if (img) img.loading = 'eager';
      if (c) c.textContent = (i + 1) + '/' + n;
    }
    function auto() { clearInterval(timer); timer = setInterval(function () { show(i + 1); }, 5000); }
    s.querySelector('.sp').onclick = function () { show(i - 1); auto(); };
    s.querySelector('.sn').onclick = function () { show(i + 1); auto(); };
    var x0 = null;
    s.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    s.addEventListener('touchend', function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); auto(); } x0 = null; });
    auto();
  });

  // lightbox
  var lb = document.querySelector('.lb'), lbImg = lb.querySelector('img'), lbCap = lb.querySelector('figcaption'), group = [], gi = 0;
  function open(k) { gi = (k + group.length) % group.length; var a = group[gi]; lbImg.src = a.href; lbCap.textContent = a.dataset.cap || ''; lb.hidden = false; }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-lb]'); if (!a) return;
    e.preventDefault();
    group = Array.prototype.slice.call(document.querySelectorAll('a[data-lb="' + a.dataset.lb + '"]'));
    open(group.indexOf(a));
  });
  lb.querySelector('.lbx').onclick = function () { lb.hidden = true; lbImg.src = ''; };
  lb.querySelector('.lbp').onclick = function () { open(gi - 1); };
  lb.querySelector('.lbn').onclick = function () { open(gi + 1); };
  lb.addEventListener('click', function (e) { if (e.target === lb) { lb.hidden = true; } });
  document.addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') lb.hidden = true; else if (e.key === 'ArrowLeft') open(gi - 1); else if (e.key === 'ArrowRight') open(gi + 1);
  });
  lb.querySelector('.lbp').hidden = lb.querySelector('.lbn').hidden = false;
})();
