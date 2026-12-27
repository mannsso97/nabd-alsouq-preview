/* Instant stock search widget for Home & 404 pages with empty, error & basePath support */
(function () {
  const widgets = document.querySelectorAll('[data-search-widget]');
  if (!widgets.length) return;

  const basePath = (document.documentElement.getAttribute('data-base-path') || '').replace(/\/+$/, '');
  const indexUrl = basePath + '/nabd-alsouq-preview/assets/search-index.json';
  const stocksDirUrl = basePath + '/nabd-alsouq-preview/stocks/';

  let indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(indexUrl).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      });
    }
    return indexPromise;
  }

  function escapeHtml(str) {
    return String(str)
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

    function closeList() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    function renderMatches(query, items) {
      const q = normalizeAr(query);
      if (!q) {
        closeList();
        return;
      }

      currentMatches = items.filter(function (item) {
        return normalizeAr(item.searchText).includes(q);
      });

      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');

      if (!currentMatches.length) {
        list.innerHTML =
          '<div class="search-results__empty">لا توجد نتائج مطابقة لـ «' +
          escapeHtml(query) +
          '» في الأمثلة التوضيحية. <a href="' +
          escapeHtml(stocksDirUrl) +
          '">تصفّح دليل الأسهم الشرعية التوضيحي</a></div>';
        return;
      }

      list.innerHTML = currentMatches
        .slice(0, 6)
        .map(function (item) {
          return (
            '<a class="search-results__item" role="option" href="' +
            escapeHtml(basePath + item.url) +
            '">' +
            '<span class="search-results__meta">' +
            '<span class="search-results__symbol tabular-nums">' +
            escapeHtml(item.symbol) +
            '</span>' +
            '<span class="search-results__name">' +
            escapeHtml(item.shortNameAr) +
            ' · ' +
            escapeHtml(item.sectorAr) +
            '</span>' +
            '</span>' +
            '<span class="badge ' +
            escapeHtml(item.badgeClass) +
            '">' +
            escapeHtml(item.statusShortLabel) +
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
      loadIndex()
        .then(function (items) {
          renderMatches(value, items);
        })
        .catch(function () {
          list.hidden = false;
          list.innerHTML =
            '<div class="search-results__error">تعذّر تحميل فهرس البحث مؤقتًا. يمكنك فتح <a href="' +
            escapeHtml(stocksDirUrl) +
            '">دليل الأسهم</a> مباشرة.</div>';
        });
    });

    form.addEventListener('submit', function (event) {
      const raw = input.value.trim();
      if (!raw) {
        event.preventDefault();
        input.focus();
        return;
      }
      const exact = currentMatches.find(function (m) {
        return m.symbol.toLowerCase() === raw.toLowerCase();
      });
      if (exact) {
        event.preventDefault();
        window.location.href = basePath + exact.url;
      }
    });

    document.addEventListener('click', function (event) {
      if (!widget.contains(event.target)) {
        closeList();
      }
    });
  });
})();
