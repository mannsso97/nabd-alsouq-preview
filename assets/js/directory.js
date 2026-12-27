/* Filterable Stocks Directory with URL ?q= support and empty state */
(function () {
  const searchInput = document.getElementById('dir-search');
  const statusSelect = document.getElementById('dir-status');
  const sectorSelect = document.getElementById('dir-sector');
  const resetBtn = document.getElementById('dir-reset');
  const emptyResetBtn = document.getElementById('dir-empty-reset');
  const retryBtn = document.getElementById('dir-retry-btn');
  const grid = document.getElementById('dir-grid');
  const emptyState = document.getElementById('dir-empty-state');
  const errorState = document.getElementById('dir-error-state');
  const countEl = document.getElementById('dir-count');

  if (!grid || !searchInput) return;

  const cards = Array.from(grid.querySelectorAll('[data-stock-card]'));
  const totalCount = cards.length;

  function normalizeAr(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .trim();
  }

  function applyFilters() {
    if (errorState) errorState.hidden = true;
    const q = normalizeAr(searchInput.value);
    const status = statusSelect.value;
    const sector = sectorSelect.value;

    let visible = 0;
    cards.forEach(function (card) {
      const cardSearch = normalizeAr(card.getAttribute('data-search'));
      const cardStatus = card.getAttribute('data-status');
      const cardSector = card.getAttribute('data-sector');

      const matchQ = !q || cardSearch.includes(q);
      const matchStatus = status === 'all' || cardStatus === status;
      const matchSector = sector === 'all' || cardSector === sector;
      const show = matchQ && matchStatus && matchSector;

      card.hidden = !show;
      if (show) visible += 1;
    });

    grid.hidden = visible === 0;
    emptyState.hidden = visible > 0;
    countEl.textContent = 'عرض ' + visible + ' من ' + totalCount + ' سهمًا';
  }

  function resetAll() {
    searchInput.value = '';
    statusSelect.value = 'all';
    sectorSelect.value = 'all';
    applyFilters();
  }

  // Hydrate initial ?q= parameter if arriving from Home/404 search
  try {
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get('q');
    if (qParam) {
      searchInput.value = qParam;
    }
  } catch (e) {}

  searchInput.addEventListener('input', applyFilters);
  statusSelect.addEventListener('change', applyFilters);
  sectorSelect.addEventListener('change', applyFilters);
  if (resetBtn) resetBtn.addEventListener('click', resetAll);
  if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetAll);
  if (retryBtn) retryBtn.addEventListener('click', applyFilters);

  applyFilters();
})();
