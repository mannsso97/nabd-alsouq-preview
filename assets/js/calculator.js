/* Interactive Purification Calculator for «نبض السوق»
 *
 * Connected to real Backend endpoints (zero embedded illustrative ratios/dates):
 * - GET /v1/stocks -> populates searchable combobox with real EGX stocks (name-only visible options;
 *   searchable by Arabic name and/or symbol)
 * - GET /v1/sharia/stocks/{symbol} -> fetches real approved purification data or under_review/incomplete state
 *
 * Accessible Combobox / Listbox Pattern:
 * - Full keyboard navigation: ArrowDown, ArrowUp, Home, End, Enter, Escape
 * - ARIA attributes: role="combobox", aria-autocomplete="list", aria-expanded, aria-controls,
 *   aria-activedescendant, role="listbox", role="option", aria-selected, accessible no-results status
 * - Touch & mouse support with usable targets (>= 44px) and zero horizontal clipping on 360px/320px
 *
 * Preserved UX Behavior:
 * - Explicit Submit («احسب قيمة التطهير التقديرية»):
 *   1. Starts completely empty: no stock preselected, no ?symbol= preselect, no amount, no ratio, no result.
 *   2. Any typing in search, clearing selection, editing any input, invalid value (empty/zero amount, ratio <0 or >100),
 *      or selecting an under_review/incomplete/unavailable stock IMMEDIATELY clears/hides
 *      any previous result, ratio, and status so stale or intermediate values are NEVER shown as final.
 *   3. Clicking «احسب» validates all inputs and displays the full documented result card.
 *   4. Clicking «إعادة التعيين» resets all fields, stock search/selection, validation messages,
 *      info popover, and result back to the exact initial empty state.
 */
(function () {
  const form = document.getElementById('purification-form');
  if (!form) return;

  const api = window.NabdApi || null;

  const comboboxWrap = document.getElementById('calc-stock-combobox');
  const stockSearchInput = document.getElementById('calc-stock-search');
  const stockClearBtn = document.getElementById('calc-stock-clear');
  const stockToggleBtn = document.getElementById('calc-stock-toggle');
  const stockHiddenInput = document.getElementById('calc-stock');
  const stockListbox = document.getElementById('calc-stock-listbox');
  const stockOptionsWrap = document.getElementById('calc-stock-options');
  const stockNoResults = document.getElementById('calc-stock-no-results');

  const stockWarning = document.getElementById('calc-stock-warning');
  const stockWarningText = document.getElementById('calc-stock-warning-text');
  const modeSelect = document.getElementById('calc-mode');
  const totalGroup = document.getElementById('calc-total-group');
  const sharesGroup = document.getElementById('calc-shares-group');
  const totalInput = document.getElementById('calc-total-amount');
  const sharesInput = document.getElementById('calc-shares');
  const dpsInput = document.getElementById('calc-dps');
  const ratioInput = document.getElementById('calc-ratio');
  const resetBtn = document.getElementById('calc-reset');

  const infoBtn = document.getElementById('calc-amount-info-btn');
  const infoPopover = document.getElementById('calc-amount-info-popover');
  const infoClose = document.getElementById('calc-amount-info-close');

  const errorBox = document.getElementById('calc-error');
  const errorText = document.getElementById('calc-error-text');

  const resultEmpty = document.getElementById('calc-result-empty');
  const resultEmptyTitle = document.getElementById('calc-empty-title');
  const resultEmptyText = document.getElementById('calc-empty-text');
  const resultContent = document.getElementById('calc-result-content');

  const outAmount = document.getElementById('out-purification-amount');
  const outPurity = document.getElementById('out-purity-score');
  const outPurityNote = document.getElementById('out-purity-note');
  const outDataStatus = document.getElementById('out-data-status');
  const outPeriodEnd = document.getElementById('out-period-end');
  const outIssueDate = document.getElementById('out-issue-date');
  const outRatio = document.getElementById('out-ratio');
  const outInputs = document.getElementById('out-inputs');
  const outFormula = document.getElementById('out-formula');
  const outSource = document.getElementById('out-source');
  const outNet = document.getElementById('out-net-amount');

  const DEFAULT_FORMULA =
    'قيمة التطهير التقديرية = إجمالي التوزيعات المستلمة × (نسبة التطهير التقديرية ÷ 100)';
  const DEFAULT_SOURCE = 'إدخال يدوي من المستخدم (دون نسخ من مواقع أخرى)';
  const DEFAULT_PERIOD = 'غير مرتبط بسهم محدد (إدخال يدوي)';
  const DEFAULT_ISSUE = 'غير مرتبط بسهم محدد (إدخال يدوي)';
  const DEFAULT_PURITY_NOTE = 'درجة النقاء = 100% − نسبة التطهير، للعرض فقط، من نفس الفترة والمنهجية';
  const DEFAULT_EMPTY_TITLE = 'أدخل البيانات ثم اضغط «احسب قيمة التطهير التقديرية»';
  const DEFAULT_EMPTY_TEXT =
    'ستظهر هنا قيمة التطهير التقديرية، ودرجة النقاء للعرض فقط، وفترة القوائم المالية وتاريخ إصدارها، وحالة البيانات، والمدخلات والمعادلة والمصدر.';

  // Searchable combobox catalog & UI state
  let stocksCatalog = []; // [{ symbol, nameAr, normName, normSymbol }]
  let filteredStocks = [];
  let isListboxOpen = false;
  let activeOptionIndex = -1;

  // Active live sharia state for currently selected stock
  let activeSymbol = '';
  let activeShariaData = null; // Raw API payload from /v1/sharia/stocks/{symbol}
  let activeRatioDecimal = null; // Exact decimal (0..1) from Backend when dataStatus === 'available'
  let activeLoading = false;
  let activeUnavailableReason = '';
  let userModifiedRatio = false;
  let requestSeq = 0;

  function escapeHtml(str) {
    if (api && typeof api.escapeHtml === 'function') return api.escapeHtml(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeArabic(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ');
  }

  function formatPercentExact(pct) {
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return 'غير متوفر';
    const rounded2 = Number(pct.toFixed(2));
    if (Math.abs(pct - rounded2) < 0.00005) {
      return pct.toFixed(2) + '%';
    }
    return pct.toFixed(4) + '%';
  }

  function formatStatementScope(scope) {
    if (scope === 'consolidated') return 'مجمعة';
    if (scope === 'standalone') return 'مستقلة';
    return scope ? String(scope) : '';
  }

  function formatPeriodText(fp) {
    if (!fp) return 'غير متوفر';
    const parts = [];
    if (fp.periodStart && fp.periodEnd) {
      parts.push(fp.periodStart + ' إلى ' + fp.periodEnd);
    } else if (fp.periodEnd) {
      parts.push(fp.periodEnd);
    }
    const meta = [];
    if (fp.fiscalYear) meta.push('السنة المالية ' + fp.fiscalYear);
    const scopeAr = formatStatementScope(fp.statementScope);
    if (scopeAr) meta.push(scopeAr);
    if (meta.length) parts.push('(' + meta.join(' · ') + ')');
    return parts.join(' ') || 'غير متوفر';
  }

  function renderSourcesHtml(fp, sources) {
    const items = [];
    const seenUrls = new Set();

    if (fp && (fp.sourceTitle || fp.sourceUrl)) {
      const title = fp.sourceTitle || fp.sourceUrl;
      if (fp.sourceUrl) {
        seenUrls.add(fp.sourceUrl);
        items.push(
          '<a href="' +
            escapeHtml(fp.sourceUrl) +
            '" target="_blank" rel="noopener noreferrer">' +
            escapeHtml(title) +
            '</a>'
        );
      } else {
        items.push(escapeHtml(title));
      }
    }

    if (Array.isArray(sources)) {
      sources.forEach(function (src) {
        if (!src) return;
        const url = src.sourceUrl || '';
        if (url && seenUrls.has(url)) return;
        if (url) seenUrls.add(url);
        const label = src.title || url || 'مصدر مالي';
        const pub = src.publisher ? ' — ' + src.publisher : '';
        if (url) {
          items.push(
            '<a href="' +
              escapeHtml(url) +
              '" target="_blank" rel="noopener noreferrer">' +
              escapeHtml(label) +
              '</a>' +
              escapeHtml(pub)
          );
        } else {
          items.push(escapeHtml(label + pub));
        }
      });
    }

    return items.length ? items.join('<br />') : 'غير متوفر';
  }

  // Accessible Info Popover (toggle on button click, close button, outside click, Escape key)
  function setInfoOpen(open, restoreFocus) {
    if (!infoBtn || !infoPopover) return;
    infoPopover.hidden = !open;
    infoBtn.setAttribute('aria-expanded', String(open));
    if (!open && restoreFocus) {
      infoBtn.focus();
    }
  }

  if (infoBtn && infoPopover) {
    infoBtn.addEventListener('click', function () {
      setInfoOpen(infoPopover.hidden, false);
    });
    if (infoClose) {
      infoClose.addEventListener('click', function () {
        setInfoOpen(false, true);
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !infoPopover.hidden) {
        setInfoOpen(false, true);
      }
    });
    document.addEventListener('click', function (event) {
      if (
        !infoPopover.hidden &&
        !infoPopover.contains(event.target) &&
        !infoBtn.contains(event.target)
      ) {
        setInfoOpen(false, false);
      }
    });
  }

  function formatMoney(num) {
    return (
      num.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) + ' ج.م'
    );
  }

  function showError(msg) {
    errorText.textContent = msg;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.hidden = true;
    errorText.textContent = '';
  }

  // Immediately clear & hide any previous result so stale/intermediate values are never displayed
  function clearResult(customTitle, customText) {
    resultContent.hidden = true;
    resultEmpty.hidden = false;
    resultEmptyTitle.textContent = customTitle || DEFAULT_EMPTY_TITLE;
    resultEmptyText.textContent = customText || DEFAULT_EMPTY_TEXT;

    outAmount.textContent = '';
    outPurity.textContent = '';
    outPurityNote.textContent = '';
    outDataStatus.textContent = '';
    outPeriodEnd.textContent = '';
    outIssueDate.textContent = '';
    outRatio.textContent = '';
    outInputs.textContent = '';
    outFormula.textContent = '';
    outSource.innerHTML = '';
    outNet.textContent = '';
  }

  function clearStockSelectionState() {
    requestSeq += 1;
    activeSymbol = '';
    activeShariaData = null;
    activeRatioDecimal = null;
    activeLoading = false;
    activeUnavailableReason = '';
    userModifiedRatio = false;

    if (stockHiddenInput) stockHiddenInput.value = '';
    ratioInput.value = '';
    ratioInput.disabled = false;
    stockWarning.hidden = true;
    stockWarningText.textContent = '';
    clearError();
    clearResult();
  }

  function updateClearButtonVisibility() {
    if (!stockClearBtn || !stockSearchInput) return;
    stockClearBtn.hidden = stockSearchInput.value.trim().length === 0 && !activeSymbol;
  }

  function setActiveOptionIndex(idx) {
    const optionEls = stockOptionsWrap ? stockOptionsWrap.querySelectorAll('[role="option"]') : [];
    if (!optionEls.length || idx < 0 || idx >= optionEls.length) {
      activeOptionIndex = -1;
      if (stockSearchInput) stockSearchInput.setAttribute('aria-activedescendant', '');
      optionEls.forEach(function (el) {
        el.classList.remove('stock-combobox__option--active');
      });
      return;
    }

    activeOptionIndex = idx;
    optionEls.forEach(function (el, i) {
      if (i === idx) {
        el.classList.add('stock-combobox__option--active');
        if (stockSearchInput) stockSearchInput.setAttribute('aria-activedescendant', el.id);
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ block: 'nearest' });
        }
      } else {
        el.classList.remove('stock-combobox__option--active');
      }
    });
  }

  function filterCatalog(query) {
    const raw = String(query || '').trim();
    if (!raw) return stocksCatalog.slice();

    const normQ = normalizeArabic(raw);
    const upperQ = raw.toUpperCase();

    const exactSymbol = [];
    const prefixMatch = [];
    const containsMatch = [];

    stocksCatalog.forEach(function (item) {
      const symExact = item.normSymbol === upperQ;
      const symStarts = item.normSymbol.indexOf(upperQ) === 0;
      const symContains = item.normSymbol.indexOf(upperQ) !== -1;
      const nameStarts = item.normName.indexOf(normQ) === 0;
      const nameContains = item.normName.indexOf(normQ) !== -1;

      if (symExact) {
        exactSymbol.push(item);
      } else if (symStarts || nameStarts) {
        prefixMatch.push(item);
      } else if (symContains || nameContains) {
        containsMatch.push(item);
      }
    });

    return exactSymbol.concat(prefixMatch, containsMatch);
  }

  function renderListboxOptions(query) {
    if (!stockOptionsWrap || !stockNoResults) return;
    filteredStocks = filterCatalog(query);

    const frag = document.createDocumentFragment();
    filteredStocks.forEach(function (item, idx) {
      const opt = document.createElement('div');
      opt.setAttribute('role', 'option');
      opt.id = 'calc-stock-opt-' + idx;
      opt.className = 'stock-combobox__option';
      opt.setAttribute('data-symbol', item.symbol);
      opt.setAttribute('aria-selected', item.symbol === activeSymbol ? 'true' : 'false');
      // UX Fix #1: STRICTLY name-only visible text (symbol is searchable but never shown in option text)
      opt.textContent = item.nameAr;
      if (api && typeof api.hasArabicScript === 'function' && !api.hasArabicScript(item.nameAr)) {
        opt.setAttribute('dir', 'ltr');
        opt.classList.add('stock-combobox__option--en');
      }

      opt.addEventListener('mousedown', function (event) {
        event.preventDefault();
      });
      opt.addEventListener('click', function () {
        selectStockItem(item);
      });

      frag.appendChild(opt);
    });

    stockOptionsWrap.innerHTML = '';
    stockOptionsWrap.appendChild(frag);

    const hasMatches = filteredStocks.length > 0;
    stockNoResults.hidden = hasMatches;
    if (!hasMatches) {
      setActiveOptionIndex(-1);
    }
  }

  function openListbox(highlightFirst) {
    if (!stockListbox || !stockSearchInput) return;
    renderListboxOptions(stockSearchInput.value);
    isListboxOpen = true;
    stockListbox.hidden = false;
    stockSearchInput.setAttribute('aria-expanded', 'true');
    if (comboboxWrap) comboboxWrap.classList.add('stock-combobox--open');

    if (filteredStocks.length > 0) {
      if (highlightFirst) {
        setActiveOptionIndex(0);
      } else if (activeSymbol) {
        const curIdx = filteredStocks.findIndex(function (x) {
          return x.symbol === activeSymbol;
        });
        setActiveOptionIndex(curIdx >= 0 ? curIdx : 0);
      } else {
        setActiveOptionIndex(-1);
      }
    } else {
      setActiveOptionIndex(-1);
    }
  }

  function closeListbox() {
    if (!stockListbox || !stockSearchInput) return;
    isListboxOpen = false;
    stockListbox.hidden = true;
    stockSearchInput.setAttribute('aria-expanded', 'false');
    stockSearchInput.setAttribute('aria-activedescendant', '');
    activeOptionIndex = -1;
    if (comboboxWrap) comboboxWrap.classList.remove('stock-combobox--open');
  }

  function selectStockItem(item) {
    if (!item || !item.symbol) return;
    if (stockSearchInput) stockSearchInput.value = item.nameAr;
    if (stockHiddenInput) stockHiddenInput.value = item.symbol;
    closeListbox();
    loadStockSharia(item.symbol);
    updateClearButtonVisibility();
  }

  function syncMode() {
    const isPerShare = modeSelect.value === 'per-share';
    totalGroup.hidden = isPerShare;
    sharesGroup.hidden = !isPerShare;
    if (isPerShare && infoPopover && !infoPopover.hidden) {
      setInfoOpen(false, false);
    }
  }

  // Initialize catalog from static fallback DOM (zero embedded ratios/dates)
  function seedFallbackCatalog() {
    if (!stockOptionsWrap) return;
    const nodes = stockOptionsWrap.querySelectorAll('[role="option"][data-symbol]');
    const items = [];
    const seen = new Set();
    nodes.forEach(function (el) {
      const sym = (el.getAttribute('data-symbol') || '').trim().toUpperCase();
      const name = (el.textContent || '').trim();
      if (!sym || !name || seen.has(sym)) return;
      seen.add(sym);
      items.push({
        symbol: sym,
        nameAr: name,
        normName: normalizeArabic(name),
        normSymbol: sym,
      });
    });
    stocksCatalog = items;
    renderListboxOptions('');
  }

  // Hydrate catalog from live Backend (/v1/stocks) with NAME-ONLY visible options and NO preselection
  function hydrateStockCatalog() {
    if (!api || typeof api.fetchStocks !== 'function') return;
    api.fetchStocks().then(function (result) {
      const data = result && result.data;
      if (!data || !Array.isArray(data.stocks) || data.stocks.length === 0) return;

      const seen = new Set();
      const items = [];

      data.stocks.forEach(function (s) {
        if (!s || !s.symbol) return;
        const sym = String(s.symbol).trim().toUpperCase();
        const name = (s.arabicName || '').trim();
        if (!sym || !name || seen.has(sym)) return;
        seen.add(sym);
        items.push({
          symbol: sym,
          nameAr: name,
          normName: normalizeArabic(name),
          normSymbol: sym,
        });
      });

      if (!items.length) return;

      items.sort(function (a, b) {
        return a.nameAr.localeCompare(b.nameAr, 'ar');
      });

      stocksCatalog = items;
      renderListboxOptions(stockSearchInput ? stockSearchInput.value : '');
    });
  }

  function loadStockSharia(symbol) {
    clearError();
    clearResult();

    const sym = String(symbol || '').trim().toUpperCase();
    requestSeq += 1;
    const seq = requestSeq;

    activeSymbol = sym;
    activeShariaData = null;
    activeRatioDecimal = null;
    activeUnavailableReason = '';
    userModifiedRatio = false;

    if (!sym) {
      activeLoading = false;
      stockWarning.hidden = true;
      ratioInput.disabled = false;
      ratioInput.value = '';
      return;
    }

    if (!api || typeof api.fetchShariaStock !== 'function') {
      activeLoading = false;
      ratioInput.disabled = true;
      ratioInput.value = '';
      activeUnavailableReason = 'تعذّر الاتصال بخدمة بيانات التطهير حاليًا. يمكنك استخدام الإدخال اليدوي.';
      stockWarningText.textContent = activeUnavailableReason;
      stockWarning.hidden = false;
      return;
    }

    activeLoading = true;
    ratioInput.disabled = true;
    ratioInput.value = '';
    stockWarningText.textContent = 'جاري جلب بيانات التطهير المعتمدة للسهم...';
    stockWarning.hidden = false;

    api.fetchShariaStock(sym).then(function (result) {
      if (seq !== requestSeq) return; // Ignore stale out-of-order response
      activeLoading = false;

      const data = result && result.data;
      if (!data) {
        activeUnavailableReason =
          'تعذّر جلب بيانات التطهير لهذا السهم من الخادم حاليًا. يمكنك المحاولة لاحقًا أو العودة إلى الإدخال اليدوي.';
        stockWarningText.textContent = activeUnavailableReason;
        stockWarning.hidden = false;
        ratioInput.disabled = true;
        ratioInput.value = '';
        clearResult(
          'بيانات السهم غير متاحة حاليًا',
          'تعذّر التحقق من بيانات التطهير المعتمدة من الخادم. لا تُعرض أي نسب غير معتمدة.'
        );
        return;
      }

      activeShariaData = data;
      const status = data.dataStatus || 'incomplete';
      const pur = data.purification;
      const ratioDec =
        pur && typeof pur.purificationRatio === 'number' && Number.isFinite(pur.purificationRatio)
          ? pur.purificationRatio
          : null;

      if (status === 'available' && ratioDec !== null && ratioDec >= 0 && ratioDec <= 1) {
        activeRatioDecimal = ratioDec;
        activeUnavailableReason = '';
        stockWarning.hidden = true;
        ratioInput.disabled = false;
        // Fill input with clean percentage derived from decimal (0..1 -> 0..100)
        ratioInput.value = String(Number((ratioDec * 100).toFixed(4)));
        return;
      }

      // under_review / incomplete / unavailable: block calculation and show zero illustrative ratios
      activeRatioDecimal = null;
      const msg =
        data.message ||
        'قيد المراجعة / غير مكتملة: لا تتوفر نسبة تطهير معتمدة لهذا السهم حاليًا.';
      activeUnavailableReason = msg;
      ratioInput.disabled = true;
      ratioInput.value = '';
      stockWarningText.textContent = 'قيد المراجعة / غير مكتملة — ' + msg;
      stockWarning.hidden = false;
      clearResult(
        'قيد المراجعة / غير مكتملة',
        'لا تُعرض نسبة تطهير أو درجة نقاء ولا يُجرى حساب لهذا السهم دون بيانات معتمدة. يمكنك اختيار سهم آخر متاح البيانات أو العودة إلى الإدخال اليدوي.'
      );
    });
  }

  function validateAndCompute() {
    clearError();

    if (activeSymbol) {
      if (activeLoading) {
        clearResult();
        showError('يرجى الانتظار لحظة لحين اكتمال جلب بيانات السهم من الخادم.');
        return;
      }
      if (activeRatioDecimal === null) {
        const msg =
          activeUnavailableReason ||
          'قيد المراجعة / غير مكتملة: لا يمكن حساب التطهير لهذا السهم حاليًا دون بيانات معتمدة.';
        stockWarningText.textContent = msg;
        stockWarning.hidden = false;
        clearResult(
          'قيد المراجعة / غير مكتملة',
          'لا تُعرض نسبة تطهير أو درجة نقاء لهذا السهم دون بيانات معتمدة.'
        );
        showError(msg);
        return;
      }
    }

    const isPerShare = modeSelect.value === 'per-share';
    let baseAmount = 0;
    let inputsSummary = '';

    if (isPerShare) {
      const sharesRaw = sharesInput.value.trim();
      const dpsRaw = dpsInput.value.trim();
      const shares = Number(sharesRaw);
      const dps = Number(dpsRaw);

      if (!sharesRaw || !Number.isFinite(shares) || shares <= 0) {
        clearResult();
        showError('يرجى إدخال عدد أسهم صحيح أكبر من صفر.');
        sharesInput.focus();
        return;
      }
      if (!dpsRaw || !Number.isFinite(dps) || dps <= 0) {
        clearResult();
        showError('يرجى إدخال قيمة توزيع نقدي للسهم أكبر من صفر.');
        dpsInput.focus();
        return;
      }
      baseAmount = shares * dps;
      inputsSummary =
        'عدد الأسهم: ' +
        shares.toLocaleString('en-US') +
        ' × التوزيع للسهم: ' +
        formatMoney(dps) +
        ' = ' +
        formatMoney(baseAmount);
    } else {
      const totalRaw = totalInput.value.trim();
      const total = Number(totalRaw);
      if (!totalRaw || !Number.isFinite(total) || total <= 0) {
        clearResult();
        showError('يرجى إدخال مبلغ أكبر من صفر لإجمالي التوزيعات المستلمة (المبلغ الخاضع للتطهير).');
        totalInput.focus();
        return;
      }
      baseAmount = total;
      inputsSummary = 'إجمالي التوزيعات المستلمة: ' + formatMoney(baseAmount);
    }

    const ratioRaw = ratioInput.value.trim();
    const ratioInputNum = Number(ratioRaw);
    if (!ratioRaw || !Number.isFinite(ratioInputNum) || ratioInputNum < 0 || ratioInputNum > 100) {
      clearResult();
      showError('يرجى إدخال نسبة تطهير تقديرية صحيحة بين 0% و 100%.');
      ratioInput.focus();
      return;
    }

    const usingRealStockData = Boolean(
      activeSymbol && activeShariaData && activeRatioDecimal !== null && !userModifiedRatio
    );

    const ratioPercent = usingRealStockData ? activeRatioDecimal * 100 : ratioInputNum;
    const purificationValue = usingRealStockData
      ? baseAmount * activeRatioDecimal
      : baseAmount * (ratioInputNum / 100);
    const netValue = Math.max(0, baseAmount - purificationValue);
    const purityScore = 100 - ratioPercent;

    outAmount.textContent = formatMoney(purificationValue);
    outPurity.textContent = formatPercentExact(purityScore);
    outRatio.textContent = formatPercentExact(ratioPercent);
    outNet.textContent = formatMoney(netValue);

    if (usingRealStockData) {
      const fp = activeShariaData.financialPeriod || {};
      const pur = activeShariaData.purification || {};
      const comp = activeShariaData.compliance || {};
      const periodText = formatPeriodText(fp);
      const issueDate = fp.statementIssueDate || 'غير متوفر';
      const methodLabel =
        (pur.methodologyCode || comp.methodologyCode || 'EGX33') +
        (pur.methodologyVersion || comp.methodologyVersion
          ? ' v' + (pur.methodologyVersion || comp.methodologyVersion)
          : '');
      const currency = pur.currency === 'EGP' ? 'ج.م' : (pur.currency || 'ج.م');

      const extraInputs =
        typeof pur.nonCompliantIncome === 'number' && typeof pur.totalIncome === 'number'
          ? ' · الدخل غير المتوافق: ' +
            pur.nonCompliantIncome.toLocaleString('en-US') +
            ' ' +
            currency +
            ' ÷ إجمالي الدخل: ' +
            pur.totalIncome.toLocaleString('en-US') +
            ' ' +
            currency
          : '';

      outInputs.textContent =
        inputsSummary + ' · النسبة المعتمدة: ' + formatPercentExact(ratioPercent) + extraInputs;
      outDataStatus.textContent = 'بيانات متاحة ومعتمدة';
      outDataStatus.className = 'badge badge--compliant';
      outPeriodEnd.textContent = periodText;
      outIssueDate.textContent = issueDate;
      outFormula.textContent = pur.formula || DEFAULT_FORMULA;
      outSource.innerHTML = renderSourcesHtml(fp, activeShariaData.sources);
      outPurityNote.textContent =
        'درجة النقاء = 100% − نسبة التطهير، للعرض فقط، من نفس الفترة (' +
        (fp.periodEnd || 'المعتمدة') +
        ') والمنهجية (' +
        methodLabel +
        ')';
    } else {
      outInputs.textContent =
        inputsSummary + ' · النسبة التقديرية: ' + formatPercentExact(ratioPercent);
      outDataStatus.textContent = activeSymbol
        ? 'إدخال يدوي (تم تعديل النسبة يدويًا)'
        : 'إدخال يدوي (لم يتم اختيار سهم)';
      outDataStatus.className = 'badge badge--demo';
      outPeriodEnd.textContent = DEFAULT_PERIOD;
      outIssueDate.textContent = DEFAULT_ISSUE;
      outFormula.textContent = DEFAULT_FORMULA;
      outSource.textContent = DEFAULT_SOURCE;
      outPurityNote.textContent = DEFAULT_PURITY_NOTE;
    }

    resultEmpty.hidden = true;
    resultContent.hidden = false;
  }

  function resetAll() {
    if (stockSearchInput) stockSearchInput.value = '';
    clearStockSelectionState();
    closeListbox();
    renderListboxOptions('');
    updateClearButtonVisibility();

    modeSelect.value = 'total';
    totalInput.value = '';
    sharesInput.value = '';
    dpsInput.value = '';
    setInfoOpen(false, false);
    syncMode();
  }

  // Combobox event wiring
  if (stockSearchInput) {
    stockSearchInput.addEventListener('focus', function () {
      if (!isListboxOpen) {
        openListbox(false);
      }
    });

    stockSearchInput.addEventListener('click', function () {
      if (!isListboxOpen) {
        openListbox(false);
      }
    });

    stockSearchInput.addEventListener('input', function () {
      // Immediately wipe any previous stock selection, ratio, warning, and result when typing a new search
      if (activeSymbol || (stockHiddenInput && stockHiddenInput.value) || activeLoading || !resultContent.hidden || !stockWarning.hidden) {
        clearStockSelectionState();
      } else {
        clearError();
        clearResult();
      }
      updateClearButtonVisibility();
      openListbox(true);
    });

    stockSearchInput.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (!isListboxOpen) {
          openListbox(true);
        } else if (filteredStocks.length > 0) {
          const next = activeOptionIndex < filteredStocks.length - 1 ? activeOptionIndex + 1 : 0;
          setActiveOptionIndex(next);
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (!isListboxOpen) {
          openListbox(false);
          if (filteredStocks.length > 0) setActiveOptionIndex(filteredStocks.length - 1);
        } else if (filteredStocks.length > 0) {
          const prev = activeOptionIndex > 0 ? activeOptionIndex - 1 : filteredStocks.length - 1;
          setActiveOptionIndex(prev);
        }
      } else if (event.key === 'Home' && isListboxOpen && filteredStocks.length > 0) {
        event.preventDefault();
        setActiveOptionIndex(0);
      } else if (event.key === 'End' && isListboxOpen && filteredStocks.length > 0) {
        event.preventDefault();
        setActiveOptionIndex(filteredStocks.length - 1);
      } else if (event.key === 'Enter' && isListboxOpen) {
        event.preventDefault();
        if (activeOptionIndex >= 0 && filteredStocks[activeOptionIndex]) {
          selectStockItem(filteredStocks[activeOptionIndex]);
        }
      } else if (event.key === 'Escape' && isListboxOpen) {
        event.preventDefault();
        event.stopPropagation();
        closeListbox();
      }
    });
  }

  if (stockToggleBtn) {
    stockToggleBtn.addEventListener('mousedown', function (event) {
      event.preventDefault();
    });
    stockToggleBtn.addEventListener('click', function () {
      if (isListboxOpen) {
        closeListbox();
      } else {
        openListbox(false);
        if (stockSearchInput) stockSearchInput.focus();
      }
    });
  }

  if (stockClearBtn) {
    stockClearBtn.addEventListener('click', function () {
      if (stockSearchInput) stockSearchInput.value = '';
      clearStockSelectionState();
      closeListbox();
      renderListboxOptions('');
      updateClearButtonVisibility();
      if (stockSearchInput) stockSearchInput.focus();
    });
  }

  document.addEventListener('click', function (event) {
    if (isListboxOpen && comboboxWrap && !comboboxWrap.contains(event.target)) {
      closeListbox();
    }
  });

  // Always start completely empty (NO ?symbol= preselection, NO prefilled fields, NO initial result)
  seedFallbackCatalog();
  resetAll();
  hydrateStockCatalog();

  modeSelect.addEventListener('change', function () {
    syncMode();
    clearError();
    clearResult();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    validateAndCompute();
  });

  // Immediately clear any stale result whenever the user edits any input;
  // show instant validation feedback if ratio is out of bounds (>100 or <0)
  [totalInput, sharesInput, dpsInput, ratioInput].forEach(function (el) {
    if (!el) return;
    el.addEventListener('input', function () {
      if (el === ratioInput && activeSymbol && activeRatioDecimal !== null) {
        userModifiedRatio = true;
      }
      clearResult();
      clearError();
      if (el === ratioInput && ratioInput.value.trim() !== '') {
        const val = Number(ratioInput.value);
        if (!Number.isFinite(val) || val < 0 || val > 100) {
          showError('يجب أن تكون نسبة التطهير التقديرية رقمًا بين 0% و 100%.');
        }
      }
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', resetAll);
  }
})();
