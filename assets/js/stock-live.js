/* Hydrates Stock Detail pages (/stocks/<SYMBOL>/ and /stocks/view/?symbol=<SYMBOL>)
 * with real delayed Backend endpoints:
 *   1) /v1/stocks/{symbol}
 *   2) /v1/analysis/{symbol}
 *   3) /v1/sharia/stocks/{symbol}
 *
 * Strict rules:
 * - Only uses fields actually returned by the Backend.
 * - Never presents illustrative data as real; never invents sharia ratios or purity scores.
 * - Shows last real cached data with timestamp + Arabic notice on stale/down, or honest unavailable state.
 */
(function () {
  const api = window.NabdApi;
  const rootEl = document.getElementById('stock-page-root');
  if (!api || !rootEl) return;

  const isDynamic = rootEl.getAttribute('data-dynamic-route') === 'true';
  let symbol = (rootEl.getAttribute('data-stock-symbol') || '').trim().toUpperCase();

  if (isDynamic || !symbol) {
    try {
      const params = new URLSearchParams(window.location.search);
      const qSym = (params.get('symbol') || '').trim().toUpperCase();
      if (qSym && /^[A-Z0-9._-]{1,15}$/.test(qSym)) {
        symbol = qSym;
      }
    } catch (e) {}
  }

  const noticeEl = document.getElementById('stock-live-notice');
  const unavailablePanel = document.getElementById('stock-unavailable-panel');
  const unavailableTitle = document.getElementById('stock-unavailable-title');
  const unavailableText = document.getElementById('stock-unavailable-text');
  const retryBtn = document.getElementById('stock-retry-btn');
  const heroCard = document.getElementById('stock-hero-card');

  const breadcrumbCurrent = document.getElementById('stock-breadcrumb-current');
  const symbolBadge = document.getElementById('stock-symbol-badge');
  const indexBadge = document.getElementById('stock-index-badge');
  const marketStatusBadge = document.getElementById('stock-market-status-badge');
  const titleEl = document.getElementById('stock-title');
  const sectorEl = document.getElementById('stock-sector-text');
  const priceEl = document.getElementById('stock-price-value');
  const changeWrap = document.getElementById('stock-change-wrap');
  const delayLabelEl = document.getElementById('stock-delay-label');
  const dayRangeEl = document.getElementById('stock-day-range');
  const volumeOpenEl = document.getElementById('stock-volume-open');
  const quoteTsEl = document.getElementById('stock-quote-timestamp');

  const analysisMethodEl = document.getElementById('analysis-method-label');
  const analysisTrendBadge = document.getElementById('analysis-trend-badge');
  const analysisNoticeEl = document.getElementById('stock-analysis-notice');
  const analysisBodyEl = document.getElementById('stock-analysis-body');

  const shariaBodyEl = document.getElementById('stock-sharia-body');
  const relatedGridEl = document.getElementById('stock-related-grid');
  const relatedNoticeEl = document.getElementById('stock-related-notice');

  let currentStockIndexGroup = null;

  function renderRelatedStocks(result) {
    if (!relatedGridEl) return;

    const data = result && result.data;
    if (!data || !Array.isArray(data.stocks) || data.stocks.length === 0) {
      if (relatedNoticeEl) relatedNoticeEl.innerHTML = '';
      relatedGridEl.innerHTML =
        '<div class="state-panel state-panel--error" id="stock-related-unavailable" style="grid-column:1 / -1;max-width:none;padding:20px;">' +
        '<h3 class="state-panel__title" style="font-size:1.02rem;">الأسهم ذات الصلة غير متاحة حاليًا</h3>' +
        '<p class="state-panel__text" style="margin-bottom:12px;">تعذّر جلب بيانات الأسهم ذات الصلة من الخادم حاليًا. يمكنك المحاولة لاحقًا أو تصفّح الدليل الكامل.</p>' +
        '<div class="state-panel__actions"><a class="btn btn--outline btn--sm" href="' +
        api.escapeHtml(api.BASE_PATH + '/nabd-alsouq-preview/stocks/') +
        '">تصفّح دليل الأسهم</a></div>' +
        '</div>';
      return;
    }

    const freshness = data.freshness || {};
    const delayLabel = freshness.delayLabel || 'بيانات متأخرة 15 دقيقة';
    if (relatedNoticeEl) {
      relatedNoticeEl.innerHTML = api.renderFreshnessNotice(result, freshness);
    }

    const others = data.stocks.filter(function (s) {
      return s && s.symbol && String(s.symbol).toUpperCase() !== symbol;
    });

    const curObj = data.stocks.find(function (s) {
      return s && s.symbol && String(s.symbol).toUpperCase() === symbol;
    });
    const targetGroup = currentStockIndexGroup || (curObj && curObj.indexGroup) || null;

    const sameGroup = targetGroup
      ? others.filter(function (s) { return s.indexGroup === targetGroup; })
      : [];
    const fallbackPool = others.filter(function (s) {
      return !sameGroup.some(function (x) { return x.symbol === s.symbol; });
    });
    const picks = sameGroup.concat(fallbackPool).slice(0, 3);

    if (!picks.length) {
      relatedGridEl.innerHTML =
        '<div class="state-panel" id="stock-related-unavailable" style="grid-column:1 / -1;max-width:none;padding:20px;">' +
        '<p class="state-panel__text" style="margin-bottom:0;">لا تتوفر أسهم أخرى للعرض حاليًا.</p>' +
        '</div>';
      return;
    }

    relatedGridEl.innerHTML = picks
      .map(function (s) {
        const url = api.getStockPageUrl(s.symbol);
        const price = api.formatPriceEgp(s.priceEgp);
        const chg = api.formatChangePercent(s.changePercent);
        return (
          '<a class="card card--interactive" href="' +
          api.escapeHtml(url) +
          '" data-stock-card="' +
          api.escapeHtml(s.symbol) +
          '">' +
          '<div class="stock-card__top">' +
          '<div>' +
          '<span class="stock-card__symbol tabular-nums">' +
          api.escapeHtml(s.symbol) +
          '</span>' +
          '<h3 class="stock-card__name">' +
          api.escapeHtml(s.arabicName || s.symbol) +
          '</h3>' +
          '<span class="stock-card__sector">' +
          api.escapeHtml(s.sector || 'البورصة المصرية') +
          '</span>' +
          '</div>' +
          '<span class="badge badge--review">' +
          api.escapeHtml(s.indexGroup || 'EGX') +
          '</span>' +
          '</div>' +
          '<div class="stock-card__metrics">' +
          '<div>' +
          '<span class="stock-price tabular-nums">' +
          api.escapeHtml(price) +
          '</span>' +
          '<span class="stock-card__sector"> (' +
          api.escapeHtml(delayLabel) +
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
      })
      .join('');
  }

  function showUnavailable(title, message) {
    if (unavailablePanel) unavailablePanel.hidden = false;
    if (unavailableTitle) unavailableTitle.textContent = title;
    if (unavailableText) unavailableText.textContent = message;
  }

  function renderQuote(result) {
    if (result.notFound) {
      if (heroCard) heroCard.hidden = true;
      showUnavailable(
        'لم يُعثر على السهم (' + symbol + ')',
        'رمز السهم المطلوب غير موجود في بيانات البورصة المصرية المتأخرة حاليًا. تحقق من الرمز أو ابحث في دليل الأسهم.'
      );
      return;
    }

    const data = result.data;
    if (!data || !data.stock) {
      showUnavailable(
        'بيانات السهم غير متاحة حاليًا',
        'تعذّر الاتصال بخدمة البيانات السوقية المتأخرة حاليًا. يرجى إعادة المحاولة بعد قليل.'
      );
      if (priceEl) priceEl.textContent = 'غير متاح';
      if (marketStatusBadge) {
        marketStatusBadge.textContent = 'غير متصل';
        marketStatusBadge.className = 'badge badge--incomplete';
      }
      return;
    }

    if (unavailablePanel) unavailablePanel.hidden = true;
    if (heroCard) heroCard.hidden = false;

    const s = data.stock;
    const f = data.freshness || {};
    const displayName = s.arabicName || s.symbol;

    if (isDynamic) {
      document.title = 'سهم ' + displayName + ' (' + s.symbol + ') — نبض السوق';
      if (breadcrumbCurrent) {
        breadcrumbCurrent.innerHTML =
          api.escapeHtml(displayName) + ' (<span class="tabular-nums">' + api.escapeHtml(s.symbol) + '</span>)';
      }
      if (titleEl) {
        titleEl.textContent = 'سهم ' + displayName + ' (' + s.symbol + ')';
      }
    }

    if (symbolBadge) symbolBadge.textContent = s.symbol;
    if (indexBadge) {
      indexBadge.textContent = s.indexGroup || 'EGX';
      indexBadge.className = 'badge badge--review';
    }
    if (marketStatusBadge) {
      marketStatusBadge.textContent = api.formatMarketStatus(f.marketStatus);
      marketStatusBadge.className =
        result.staleFallback || result.stale ? 'badge badge--incomplete' : 'badge badge--demo';
    }
    if (sectorEl && s.sector) sectorEl.textContent = s.sector;
    if (priceEl) priceEl.textContent = api.formatPriceEgp(s.priceEgp);

    if (changeWrap) {
      const chg = api.formatChangePercent(s.changePercent);
      const chgPts =
        typeof s.changeEgp === 'number'
          ? (s.changeEgp > 0 ? '+' : '') + api.formatNumber(s.changeEgp, s.priceEgp < 1 ? 3 : 2) + ' ج.م'
          : '';
      changeWrap.innerHTML =
        '<span class="' +
        chg.cls +
        ' tabular-nums">' +
        api.escapeHtml(chg.text) +
        (chgPts ? ' (' + api.escapeHtml(chgPts) + ')' : '') +
        '</span>';
    }

    if (delayLabelEl) {
      delayLabelEl.textContent = f.delayLabel || 'بيانات متأخرة 15 دقيقة';
    }

    if (dayRangeEl) {
      if (typeof s.dayLow === 'number' && typeof s.dayHigh === 'number') {
        const dec = s.priceEgp < 1 ? 3 : 2;
        dayRangeEl.textContent =
          api.formatNumber(s.dayLow, dec) + ' – ' + api.formatNumber(s.dayHigh, dec) + ' ج.م';
      } else {
        dayRangeEl.textContent = 'غير متوفر';
      }
    }

    if (volumeOpenEl) {
      const volText = api.formatVolume(s.volume);
      const openText = typeof s.openEgp === 'number' ? api.formatPriceEgp(s.openEgp) : '—';
      volumeOpenEl.textContent = volText + ' · افتتاح: ' + openText;
    }

    if (quoteTsEl) {
      quoteTsEl.textContent = api.formatCairoTimestamp(data.quoteTimestamp || s.dataTimestamp || f.asOf);
    }

    if (noticeEl) {
      noticeEl.innerHTML = api.renderFreshnessNotice(result, f);
    }
  }

  function renderAnalysis(result) {
    if (!analysisBodyEl) return;

    if (result.notFound) {
      if (analysisMethodEl) analysisMethodEl.textContent = 'غير متوفر لهذا الرمز';
      analysisBodyEl.innerHTML =
        '<p style="margin:0;color:var(--text-secondary);">لا يتوفر تحليل فني تعليمي لهذا الرمز حاليًا.</p>';
      return;
    }

    const data = result.data;
    if (!data || !data.analysis) {
      if (analysisMethodEl) analysisMethodEl.textContent = 'تعذّر تحميل التحليل الفني التعليمي حاليًا';
      analysisBodyEl.innerHTML =
        '<div class="notice notice--illustrative notice--compact"><p class="notice__text">التحليل الفني التعليمي غير متاح مؤقتًا بسبب تعذّر الاتصال بالخادم.</p></div>';
      return;
    }

    const a = data.analysis;
    const f = data.freshness || {};
    if (analysisNoticeEl) analysisNoticeEl.innerHTML = api.renderFreshnessNotice(result, f);
    if (analysisMethodEl) {
      analysisMethodEl.textContent = a.methodLabel || 'تحليل فني تعليمي بقواعد حتمية';
    }
    if (analysisTrendBadge) {
      analysisTrendBadge.textContent = 'الاتجاه: ' + (a.trendLabel || api.formatTrendAr(a.trend));
      analysisTrendBadge.className =
        a.trend === 'UP'
          ? 'badge badge--compliant'
          : a.trend === 'DOWN'
            ? 'badge badge--non-compliant'
            : 'badge badge--review';
    }

    const ind = a.indicators || {};
    const reasonsHtml =
      Array.isArray(a.reasons) && a.reasons.length
        ? '<ul class="analysis-list">' +
          a.reasons.map(function (r) { return '<li>' + api.escapeHtml(r) + '</li>'; }).join('') +
          '</ul>'
        : '';
    const risksHtml =
      Array.isArray(a.risks) && a.risks.length
        ? '<ul class="analysis-list">' +
          a.risks.map(function (r) { return '<li>' + api.escapeHtml(r) + '</li>'; }).join('') +
          '</ul>'
        : '';

    analysisBodyEl.innerHTML =
      (a.summary ? '<p class="analysis-summary">' + api.escapeHtml(a.summary) + '</p>' : '') +
      '<div class="meta-list">' +
      (a.entryZone
        ? '<div class="meta-row"><span class="meta-row__key">منطقة الاهتمام التعليمية</span><span class="meta-row__val tabular-nums">' +
          api.escapeHtml(a.entryZone) +
          '</span></div>'
        : '') +
      (a.exitZone
        ? '<div class="meta-row"><span class="meta-row__key">منطقة المقاومة التعليمية</span><span class="meta-row__val tabular-nums">' +
          api.escapeHtml(a.exitZone) +
          '</span></div>'
        : '') +
      (a.stopLoss
        ? '<div class="meta-row"><span class="meta-row__key">مستوى الإبطال التعليمي</span><span class="meta-row__val">' +
          api.escapeHtml(a.stopLoss) +
          '</span></div>'
        : '') +
      '<div class="meta-row"><span class="meta-row__key">المؤشرات الفنية</span><span class="meta-row__val tabular-nums">' +
      'MA20: ' +
      api.escapeHtml(api.formatNumber(ind.ma20, 2)) +
      ' · MA50: ' +
      api.escapeHtml(api.formatNumber(ind.ma50, 2)) +
      ' · RSI14: ' +
      api.escapeHtml(api.formatNumber(ind.rsi14, 2)) +
      ' · MACD: ' +
      api.escapeHtml(api.formatNumber(ind.macd, 3)) +
      '</span></div>' +
      (reasonsHtml
        ? '<div class="meta-row"><span class="meta-row__key">أبرز القراءات الفنية</span><div class="meta-row__val">' +
          reasonsHtml +
          '</div></div>'
        : '') +
      (risksHtml
        ? '<div class="meta-row"><span class="meta-row__key">ملاحظات ومخاطر تعليمية</span><div class="meta-row__val">' +
          risksHtml +
          '</div></div>'
        : '') +
      '<div class="meta-row"><span class="meta-row__key">توقيت السعر / البيانات التاريخية</span><span class="meta-row__val tabular-nums">' +
      api.escapeHtml(api.formatCairoTimestamp(a.quoteTimestamp)) +
      (a.historyTimestamp ? ' · التاريخي: ' + api.escapeHtml(api.formatCairoTimestamp(a.historyTimestamp)) : '') +
      '</span></div>' +
      '</div>' +
      (a.disclaimer
        ? '<p class="form-hint" style="margin-top:10px;">' + api.escapeHtml(a.disclaimer) + '</p>'
        : '');
  }

  function renderSharia(result) {
    if (!shariaBodyEl) return;

    const data = result.data;
    if (!data) {
      shariaBodyEl.innerHTML =
        '<div class="notice notice--illustrative notice--compact" role="status"><p class="notice__text">تعذّر التحقق من بيانات التوافق الشرعي من الخادم حاليًا. لا تُعرض أي نسب غير معتمدة.</p></div>';
      return;
    }

    const status = data.dataStatus || 'incomplete';
    const message = data.message || 'البيانات غير مكتملة / قيد المراجعة — لا توجد بيانات توافق شرعي معتمدة لهذا السهم بعد.';
    const disclaimer = data.disclaimer || 'التصنيف وفق منهجية EGX33 وليس فتوى شرعية.';

    // Strict rule: ONLY render ratio & purityScore if Backend explicitly returns approved status with real numeric ratio
    const pur = data.purification;
    const ratioVal =
      pur && typeof pur.purificationRatio === 'number'
        ? pur.purificationRatio
        : typeof data.purificationRatio === 'number'
          ? data.purificationRatio
          : null;

    if (status === 'approved' && ratioVal !== null && ratioVal >= 0 && ratioVal <= 100) {
      const purityScore = Number((100 - ratioVal).toFixed(2));
      const periodEnd = (data.financialPeriod && data.financialPeriod.periodEnd) || data.statementPeriodEnd || 'غير متوفر';
      const issueDate = (data.financialPeriod && data.financialPeriod.issueDate) || data.statementIssueDate || 'غير متوفر';
      shariaBodyEl.innerHTML =
        '<div class="purity-summary-grid">' +
        '<div class="purity-kpi"><span class="purity-kpi__label">نسبة التطهير التقديرية</span><strong class="purity-kpi__value tabular-nums">' +
        ratioVal.toFixed(2) +
        '%</strong></div>' +
        '<div class="purity-kpi purity-kpi--emerald"><span class="purity-kpi__label">درجة النقاء (للعرض فقط — في الموقع)</span><strong class="purity-kpi__value tabular-nums">' +
        purityScore.toFixed(2) +
        '%</strong><span class="purity-kpi__sub">درجة النقاء = 100% − نسبة التطهير (من نفس الفترة والمنهجية)</span></div>' +
        '</div>' +
        '<div class="meta-list">' +
        '<div class="meta-row"><span class="meta-row__key">حالة البيانات</span><span class="meta-row__val"><span class="badge badge--compliant">بيانات معتمدة</span></span></div>' +
        '<div class="meta-row"><span class="meta-row__key">فترة القوائم المالية</span><span class="meta-row__val tabular-nums">' +
        api.escapeHtml(periodEnd) +
        '</span></div>' +
        '<div class="meta-row"><span class="meta-row__key">تاريخ إصدار القوائم المالية</span><span class="meta-row__val tabular-nums">' +
        api.escapeHtml(issueDate) +
        '</span></div>' +
        '</div>' +
        '<p class="form-hint">' +
        api.escapeHtml(disclaimer) +
        '</p>';
      return;
    }

    // Incomplete / unavailable sharia state exactly as returned by Backend (zero fabricated numbers)
    shariaBodyEl.innerHTML =
      '<div class="state-panel state-panel--incomplete" id="stock-sharia-incomplete" style="max-width:none;text-align:start;padding:18px;margin-bottom:14px;">' +
      '<h3 class="state-panel__title" style="font-size:1.02rem;margin-bottom:6px;">البيانات غير مكتملة / قيد المراجعة</h3>' +
      '<p class="state-panel__text" style="margin-bottom:0;">' +
      api.escapeHtml(message) +
      '</p>' +
      '</div>' +
      '<div class="meta-list">' +
      '<div class="meta-row"><span class="meta-row__key">حالة بيانات التوافق</span><span class="meta-row__val"><span class="badge badge--incomplete" id="stock-sharia-status">البيانات غير مكتملة</span></span></div>' +
      '<div class="meta-row"><span class="meta-row__key">نسبة التطهير التقديرية</span><span class="meta-row__val">غير متاحة لحين اعتماد بيانات السهم</span></div>' +
      '<div class="meta-row"><span class="meta-row__key">درجة النقاء (للعرض فقط)</span><span class="meta-row__val">غير متاحة — لا تُحسب دون نسبة تطهير معتمدة</span></div>' +
      '</div>' +
      '<p class="form-hint">' +
      api.escapeHtml(disclaimer) +
      '</p>';
  }

  function loadAll() {
    if (!symbol) {
      if (heroCard) heroCard.hidden = true;
      showUnavailable(
        'لم يتم تحديد رمز السهم',
        'اختر سهمًا من دليل الأسهم أو ابحث برمز السهم لعرض بياناته المتأخرة.'
      );
      return;
    }

    if (unavailablePanel) unavailablePanel.hidden = true;
    api.fetchStockDetail(symbol).then(renderQuote);
    api.fetchAnalysis(symbol).then(renderAnalysis);
    api.fetchShariaStock(symbol).then(renderSharia);
    api.fetchStocks().then(renderRelatedStocks);
  }

  if (retryBtn) {
    retryBtn.addEventListener('click', loadAll);
  }

  loadAll();
})();
