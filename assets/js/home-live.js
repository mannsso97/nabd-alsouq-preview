/* Hydrates Home page indices (/v1/market/overview) and featured stocks (/v1/stocks)
 * with real delayed (15 min) Backend data and handles stale/down states gracefully.
 */
(function () {
  const api = window.NabdApi;
  if (!api) return;

  const totalStocksEl = document.getElementById('home-total-stocks');
  const marketStatusEl = document.getElementById('home-market-status');
  const delayLabelEl = document.getElementById('home-delay-label');
  const asOfEl = document.getElementById('home-asof-time');

  const indicesGrid = document.getElementById('home-indices-grid');
  const indicesFreshness = document.getElementById('home-indices-freshness');
  const indicesNotice = document.getElementById('home-indices-notice');
  const dailyTipEl = document.getElementById('home-daily-tip');

  const stocksNotice = document.getElementById('home-stocks-notice');
  const featuredContainer = document.getElementById('home-featured-stocks');

  function renderUnavailableIndices() {
    if (indicesFreshness) {
      indicesFreshness.textContent = 'الخدمة غير متاحة مؤقتًا';
      indicesFreshness.className = 'badge badge--incomplete';
    }
    if (indicesNotice) {
      indicesNotice.innerHTML =
        '<div class="notice notice--error notice--compact" role="alert"><p class="notice__text">تعذّر الاتصال بخدمة البيانات السوقية المتأخرة حاليًا. يرجى المحاولة مرة أخرى لاحقًا.</p></div>';
    }
    if (indicesGrid) {
      indicesGrid.innerHTML =
        '<div class="state-panel state-panel--error" style="grid-column:1 / -1;max-width:none;padding:22px;">' +
        '<h3 class="state-panel__title" style="font-size:1.05rem;">بيانات المؤشرات غير متاحة حاليًا</h3>' +
        '<p class="state-panel__text" style="margin-bottom:0;">لم نتمكن من جلب أحدث بيانات مؤشرات البورصة المصرية من الخادم.</p>' +
        '</div>';
    }
    if (marketStatusEl) marketStatusEl.textContent = 'غير متاح حاليًا';
    if (asOfEl) asOfEl.textContent = 'غير متاح';
  }

  function renderOverview(result) {
    const data = result.data;
    if (!data || !Array.isArray(data.indices)) {
      renderUnavailableIndices();
      return;
    }

    const freshness = data.freshness || {};
    const statusText = api.formatMarketStatus(freshness.marketStatus);
    const delayText = freshness.delayLabel || 'بيانات متأخرة 15 دقيقة';
    const firstIdxTs = data.indices[0] && data.indices[0].dataTimestamp;
    const tsText = api.formatMarketTimestampLabel(firstIdxTs, freshness);

    if (marketStatusEl) marketStatusEl.textContent = statusText;
    if (delayLabelEl) delayLabelEl.textContent = delayText;
    if (asOfEl) asOfEl.textContent = tsText;

    if (indicesFreshness) {
      indicesFreshness.textContent = statusText + ' · ' + delayText;
      indicesFreshness.className =
        result.staleFallback || result.stale ? 'badge badge--incomplete' : 'badge badge--review';
    }

    if (indicesNotice) {
      indicesNotice.innerHTML = api.renderFreshnessNotice(result, freshness);
    }

    if (indicesGrid) {
      indicesGrid.innerHTML = data.indices
        .map(function (idx) {
          const chg = api.formatChangePercent(idx.changePercent);
          const changePoints =
            typeof idx.change === 'number'
              ? (idx.change > 0 ? '+' : '') + api.formatNumber(idx.change, 2)
              : '—';
          const idxTsLabel = api.formatMarketTimestampLabel(idx.dataTimestamp, freshness);
          return (
            '<article class="card index-card" data-index-code="' +
            api.escapeHtml(idx.code) +
            '">' +
            '<div class="index-card__top">' +
            '<span class="index-card__code tabular-nums">' +
            api.escapeHtml(idx.code) +
            '</span>' +
            '<span class="' +
            chg.cls +
            ' tabular-nums">' +
            api.escapeHtml(chg.text) +
            '</span>' +
            '</div>' +
            '<h3 class="index-card__name">' +
            api.escapeHtml(idx.arabicName || idx.code) +
            '</h3>' +
            '<div class="index-card__value tabular-nums">' +
            api.escapeHtml(api.formatNumber(idx.value, 2)) +
            '</div>' +
            '<div class="index-card__meta">' +
            '<span>التغير: <strong class="' +
            chg.cls +
            ' tabular-nums">' +
            api.escapeHtml(changePoints) +
            '</strong></span>' +
            '<span>الحجم: <strong class="tabular-nums">' +
            api.escapeHtml(api.formatVolume(idx.volume)) +
            '</strong></span>' +
            '</div>' +
            '<div class="index-card__time"><span class="tabular-nums">' +
            api.escapeHtml(idxTsLabel) +
            '</span></div>' +
            '</article>'
          );
        })
        .join('');
    }

    if (dailyTipEl && data.dailyTip && data.dailyTip.title) {
      dailyTipEl.hidden = false;
      dailyTipEl.innerHTML =
        '<div class="daily-tip-card__head">' +
        '<span class="badge badge--demo">' +
        api.escapeHtml(data.dailyTip.category || 'معلومة تعليمية') +
        '</span>' +
        '<strong>' +
        api.escapeHtml(data.dailyTip.title) +
        '</strong>' +
        '</div>' +
        '<p class="daily-tip-card__body">' +
        api.escapeHtml(data.dailyTip.body || '') +
        '</p>';
    }
  }

  function renderFeaturedStocks(result) {
    const data = result.data;
    if (!data || !Array.isArray(data.stocks)) {
      if (totalStocksEl) totalStocksEl.textContent = 'غير متاح حاليًا';
      if (stocksNotice) {
        stocksNotice.innerHTML =
          '<div class="notice notice--error notice--compact" role="alert"><p class="notice__text">تعذّر تحميل أسعار الأسهم المتأخرة من الخادم حاليًا. يمكنك المحاولة لاحقًا أو فتح صفحة أي سهم.</p></div>';
      }
      if (featuredContainer) {
        featuredContainer.querySelectorAll('[data-field="price"]').forEach(function (el) {
          el.textContent = 'غير متاح حاليًا';
        });
      }
      return;
    }

    const freshness = data.freshness || {};
    if (totalStocksEl) {
      totalStocksEl.textContent = String(data.totalCount || data.stocks.length);
    }
    if (stocksNotice) {
      stocksNotice.innerHTML = api.renderFreshnessNotice(result, freshness);
    }

    const bySymbol = new Map();
    data.stocks.forEach(function (s) {
      if (s && s.symbol) bySymbol.set(String(s.symbol).toUpperCase(), s);
    });

    if (featuredContainer) {
      featuredContainer.querySelectorAll('[data-stock-card]').forEach(function (card) {
        const sym = (card.getAttribute('data-stock-card') || '').toUpperCase();
        const live = bySymbol.get(sym);
        const nameEl = card.querySelector('[data-field="name"]');
        const sectorEl = card.querySelector('[data-field="sector"]');
        const indexEl = card.querySelector('[data-field="index"]');
        const priceEl = card.querySelector('[data-field="price"]');
        const changeEl = card.querySelector('[data-field="change"]');
        const delayEl = card.querySelector('[data-field="delay"]');

        if (!live) {
          if (priceEl) priceEl.textContent = 'غير متاح حاليًا';
          if (changeEl) changeEl.textContent = '—';
          return;
        }

        if (nameEl && live.arabicName) nameEl.innerHTML = api.formatStockNameHtml(live.arabicName, live.symbol);
        if (sectorEl && live.sector) sectorEl.textContent = live.sector;
        if (indexEl) {
          indexEl.textContent = live.indexGroup || 'EGX';
          indexEl.className = 'badge badge--review';
        }
        if (priceEl) priceEl.textContent = api.formatPriceEgp(live.priceEgp);
        // Delay notice is shown clearly once in the top market bar & footer (avoid repeating on every card)
        if (delayEl) delayEl.textContent = '';
        if (changeEl) {
          const chg = api.formatChangePercent(live.changePercent);
          changeEl.textContent = chg.text;
          changeEl.className = chg.cls + ' tabular-nums';
        }
      });
    }
  }

  api.fetchMarketOverview().then(renderOverview);
  api.fetchStocks().then(renderFeaturedStocks);
})();
