/* Live Stocks Directory connected to Backend /v1/stocks
 * - Displays all real delayed (15 min) EGX stocks (e.g. 299 stocks)
 * - Supports Arabic/English search, ?q= hydration, indexGroup filter, dynamic sector filter, pagination
 * - Handles stale/down Backend honestly with last-good real cache or error state
 */
(function () {
  const api = window.NabdApi;
  const searchInput = document.getElementById('dir-search');
  const indexSelect = document.getElementById('dir-index');
  const sectorSelect = document.getElementById('dir-sector');
  const resetBtn = document.getElementById('dir-reset');
  const emptyResetBtn = document.getElementById('dir-empty-reset');
  const retryBtn = document.getElementById('dir-retry-btn');
  const grid = document.getElementById('dir-grid');
  const loadMoreWrap = document.getElementById('dir-load-more-wrap');
  const loadMoreBtn = document.getElementById('dir-load-more');
  const emptyState = document.getElementById('dir-empty-state');
  const errorState = document.getElementById('dir-error-state');
  const countEl = document.getElementById('dir-count');

  const statusBadge = document.getElementById('dir-market-status');
  const delayEl = document.getElementById('dir-delay-label');
  const asOfEl = document.getElementById('dir-asof-time');
  const staleNotice = document.getElementById('dir-stale-notice');

  if (!grid || !searchInput || !api) return;

  const PAGE_SIZE = 24;
  let allStocks = [];
  let filteredStocks = [];
  let visibleLimit = PAGE_SIZE;
  let delayLabelText = 'بيانات متأخرة 15 دقيقة';

  function normalizeAr(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .trim();
  }

  function renderCardHtml(stock) {
    const url = api.getStockPageUrl(stock.symbol);
    const chg = api.formatChangePercent(stock.changePercent);
    const priceText = api.formatPriceEgp(stock.priceEgp);
    const idxLabel = stock.indexGroup || 'EGX';

    return (
      '<a class="card card--interactive" href="' +
      api.escapeHtml(url) +
      '" data-stock-card="' +
      api.escapeHtml(stock.symbol) +
      '">' +
      '<div class="stock-card__top">' +
      '<div>' +
      '<span class="stock-card__symbol tabular-nums">' +
      api.escapeHtml(stock.symbol) +
      '</span>' +
      '<h3 class="stock-card__name">' +
      api.escapeHtml(stock.arabicName || stock.symbol) +
      '</h3>' +
      '<span class="stock-card__sector">' +
      api.escapeHtml(stock.sector || 'البورصة المصرية') +
      '</span>' +
      '</div>' +
      '<span class="badge badge--review">' +
      api.escapeHtml(idxLabel) +
      '</span>' +
      '</div>' +
      '<div class="stock-card__metrics">' +
      '<div>' +
      '<span class="stock-price tabular-nums">' +
      api.escapeHtml(priceText) +
      '</span>' +
      '<span class="stock-card__sector"> (' +
      api.escapeHtml(delayLabelText) +
      ')</span>' +
      '</div>' +
      '<span class="' +
      api.escapeHtml(chg.cls) +
      ' tabular-nums">' +
      api.escapeHtml(chg.text) +
      '</span>' +
      '</div>' +
      '</a>'
    );
  }

  function populateSectors(stocks) {
    if (!sectorSelect) return;
    const current = sectorSelect.value;
    const sectors = Array.from(
      new Set(
        stocks
          .map(function (s) { return s.sector; })
          .filter(Boolean)
      )
    ).sort();

    sectorSelect.innerHTML =
      '<option value="all">جميع القطاعات</option>' +
      sectors
        .map(function (sec) {
          return '<option value="' + api.escapeHtml(sec) + '">' + api.escapeHtml(sec) + '</option>';
        })
        .join('');

    if (sectors.includes(current)) {
      sectorSelect.value = current;
    }
  }

  function renderGrid() {
    errorState.hidden = true;
    const totalMatches = filteredStocks.length;

    if (totalMatches === 0) {
      grid.hidden = true;
      if (loadMoreWrap) loadMoreWrap.hidden = true;
      emptyState.hidden = false;
      countEl.textContent = 'عرض 0 من ' + allStocks.length + ' سهمًا';
      return;
    }

    emptyState.hidden = true;
    grid.hidden = false;
    const slice = filteredStocks.slice(0, visibleLimit);
    grid.innerHTML = slice.map(renderCardHtml).join('');
    countEl.textContent =
      'عرض ' + slice.length + ' من ' + totalMatches + ' سهمًا مطابقًا (إجمالي السوق: ' + allStocks.length + ')';

    if (loadMoreWrap) {
      loadMoreWrap.hidden = slice.length >= totalMatches;
    }
  }

  function applyFilters() {
    const q = normalizeAr(searchInput.value);
    const idxVal = indexSelect ? indexSelect.value : 'all';
    const secVal = sectorSelect ? sectorSelect.value : 'all';

    filteredStocks = allStocks.filter(function (stock) {
      const hay = normalizeAr(
        (stock.symbol || '') +
          ' ' +
          (stock.arabicName || '') +
          ' ' +
          (stock.sector || '') +
          ' ' +
          (stock.sectorEn || '') +
          ' ' +
          (stock.indexGroup || '')
      );
      const matchQ = !q || hay.includes(q);
      const matchIdx =
        idxVal === 'all' ||
        stock.indexGroup === idxVal ||
        (Array.isArray(stock.indexMemberships) && stock.indexMemberships.includes(idxVal));
      const matchSec = secVal === 'all' || stock.sector === secVal;
      return matchQ && matchIdx && matchSec;
    });

    visibleLimit = PAGE_SIZE;
    renderGrid();
  }

  function resetAll() {
    searchInput.value = '';
    if (indexSelect) indexSelect.value = 'all';
    if (sectorSelect) sectorSelect.value = 'all';
    applyFilters();
  }

  function loadDirectory() {
    errorState.hidden = true;
    emptyState.hidden = true;
    if (countEl) countEl.textContent = 'جاري تحميل قائمة أسهم البورصة المصرية...';

    api.fetchStocks().then(function (result) {
      const data = result.data;
      if (!data || !Array.isArray(data.stocks) || data.stocks.length === 0) {
        grid.hidden = true;
        if (loadMoreWrap) loadMoreWrap.hidden = true;
        emptyState.hidden = true;
        errorState.hidden = false;
        if (statusBadge) {
          statusBadge.textContent = 'الخدمة غير متاحة مؤقتًا';
          statusBadge.className = 'badge badge--incomplete';
        }
        if (asOfEl) asOfEl.textContent = 'آخر تحديث: غير متاح';
        if (countEl) countEl.textContent = 'تعذّر تحميل بيانات الأسهم من الخادم حاليًا.';
        return;
      }

      const freshness = data.freshness || {};
      delayLabelText = freshness.delayLabel || 'بيانات متأخرة 15 دقيقة';
      if (statusBadge) {
        statusBadge.textContent = api.formatMarketStatus(freshness.marketStatus);
        statusBadge.className =
          result.staleFallback || result.stale ? 'badge badge--incomplete' : 'badge badge--review';
      }
      if (delayEl) delayEl.textContent = delayLabelText;
      if (asOfEl) asOfEl.textContent = 'آخر تحديث: ' + api.formatCairoTimestamp(freshness.asOf);
      if (staleNotice) staleNotice.innerHTML = api.renderFreshnessNotice(result, freshness);

      allStocks = data.stocks;
      populateSectors(allStocks);
      applyFilters();
    });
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
  if (indexSelect) indexSelect.addEventListener('change', applyFilters);
  if (sectorSelect) sectorSelect.addEventListener('change', applyFilters);
  if (resetBtn) resetBtn.addEventListener('click', resetAll);
  if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetAll);
  if (retryBtn) retryBtn.addEventListener('click', loadDirectory);
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', function () {
      visibleLimit += PAGE_SIZE;
      renderGrid();
    });
  }

  loadDirectory();
})();
