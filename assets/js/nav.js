/* Accessible mobile navigation drawer toggle */
(function () {
  const btn = document.getElementById('nav-toggle');
  const drawer = document.getElementById('mobile-nav-drawer');
  if (!btn || !drawer) return;

  function setOpen(open) {
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'إغلاق قائمة التنقل' : 'فتح قائمة التنقل');
    drawer.hidden = !open;
  }

  btn.addEventListener('click', function () {
    setOpen(drawer.hidden);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !drawer.hidden) {
      setOpen(false);
      btn.focus();
    }
  });
})();
