/* Live stock search widget for Home & 404 pages connected to Backend /v1/stocks */
(function () {
  const widgets = document.querySelectorAll('[data-search-widget]');
  if (!widgets.length) return;

  const api = window.NabdApi;
  const basePath = (document.documentElement.getAttribute('data-base-path') || '').replace(/\/+$/, '');
  const stocksDirUrl = basePath + '/stocks/';

  let cachedAllStocks = null;
  let allStocksPromise = null;

  function loadAllStocks() {
    if (cachedAllStocks) return Promise.resolve({ ok: true, stocks: cachedAllStocks });
    if (!api) return Promise.resolve({ ok: false, stocks: [] });
    if (!allStocksPromise) {
      allStocksPromise = api.fetchStocks().then(function (res) {
        if (res.data && Array.isArray(res.data.stocks)) {
          cachedAllStocks = res.data.stocks;
          return { ok: true, staleFallback: Boolean(res.staleFallback), stocks: cachedAllStocks };
        }
        return { ok: false, stocks: [] };
      });
    }
    return allStocksPromise;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeAr(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .trim();
  }

  widgets.forEach(function (widget) {
    const form = widget.querySelector('form');
    const input = widget.querySelector('input[type="search"]');
    const list = widget.querySelector('.search-results');
    if (!form || !input || !list) return;

    let currentMatches = [];
    let debounceTimer = null;

    function closeList() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    function renderMatches(query, items, isStaleFallback) {
      const q = normalizeAr(query);
      if (!q) {
        closeList();
        return;
      }

      currentMatches = items.filter(function (item) {
        const hay = normalizeAr(
          (item.symbol || '') + ' ' + (item.arabicName || '') + ' ' + (item.sector || '') + ' ' + (item.indexGroup || '')
        );
        return hay.includes(q);
      });

      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');

      if (!currentMatches.length) {
        list.innerHTML =
          '<div class="search-results__empty">لا توجد نتائج مطابقة لـ «' +
          escapeHtml(query) +
          '». <a href="' +
          escapeHtml(stocksDirUrl) +
          '">تصفّح دليل الأسهم</a></div>';
        return;
      }

      const staleNote = isStaleFallback
        ? '<div class="search-results__empty" style="padding:8px 12px;border-bottom:1px solid var(--border-subtle);">تُعرض آخر بيانات حقيقية محفوظة مؤقتًا.</div>'
        : '';

      list.innerHTML =
        staleNote +
        currentMatches
          .slice(0, 7)
          .map(function (item) {
            const url = api ? api.getStockPageUrl(item.symbol) : basePath + '/stocks/';
            const price = api ? api.formatPriceEgp(item.priceEgp) : '';
            const chg = api ? api.formatChangePercent(item.changePercent) : { text: '', cls: '' };
            return (
              '<a class="search-results__item" role="option" href="' +
              escapeHtml(url) +
              '">' +
              '<span class="search-results__meta">' +
              '<span class="search-results__symbol tabular-nums">' +
              escapeHtml(item.symbol) +
              '</span>' +
              '<span class="search-results__name">' +
              (api && api.formatStockNameHtml ? api.formatStockNameHtml(item.arabicName, item.symbol) : escapeHtml(item.arabicName || item.symbol)) +
              (item.sector ? ' · ' + escapeHtml(item.sector) : '') +
              '</span>' +
              '</span>' +
              '<span style="text-align:end;flex-shrink:0;">' +
              '<strong class="tabular-nums" style="display:block;font-size:0.88rem;">' +
              escapeHtml(price) +
              '</strong>' +
              '<span class="' +
              escapeHtml(chg.cls) +
              ' tabular-nums" style="font-size:0.78rem;">' +
              escapeHtml(chg.text) +
              '</span>' +
              '</span>' +
              '</a>'
            );
          })
          .join('');
    }

    input.addEventListener('input', function () {
      const value = input.value;
      if (!value.trim()) {
        closeList();
        return;
      }
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        loadAllStocks().then(function (res) {
          if (!res.ok) {
            list.hidden = false;
            list.innerHTML =
              '<div class="search-results__error">تعذّر الاتصال بخدمة البحث حاليًا. يمكنك فتح <a href="' +
              escapeHtml(stocksDirUrl) +
              '">دليل الأسهم</a> لاحقًا.</div>';
            return;
          }
          renderMatches(value, res.stocks, res.staleFallback);
        });
      }, 120);
    });

    form.addEventListener('submit', function (event) {
      const raw = input.value.trim();
      if (!raw) {
        event.preventDefault();
        input.focus();
        return;
      }
      const exact = currentMatches.find(function (m) {
        return String(m.symbol || '').toLowerCase() === raw.toLowerCase();
      });
      if (exact && api) {
        event.preventDefault();
        window.location.href = api.getStockPageUrl(exact.symbol);
      }
    });

    document.addEventListener('click', function (event) {
      if (!widget.contains(event.target)) {
        closeList();
      }
    });
  });
})();
