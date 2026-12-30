/* Shared read-only Backend API client for «نبض السوق»
 * - Reads public base URL from single source: <html data-api-base="..."> (configured in site.config.mjs)
 * - Zero secrets / zero API keys
 * - Caches last-good REAL responses in localStorage so stale/down/CORS failures show
 *   either the last real data with its timestamp + clear Arabic notice, or an honest unavailable state.
 * - Never presents illustrative data as real.
 */
(function () {
  const root = document.documentElement;
  const API_BASE = (root.getAttribute('data-api-base') || '').replace(/\/+$/, '');
  const BASE_PATH = (root.getAttribute('data-base-path') || '').replace(/\/+$/, '');
  const STATIC_STOCKS = new Set(
    (root.getAttribute('data-static-stocks') || '')
      .split(',')
      .map(function (s) { return s.trim().toUpperCase(); })
      .filter(Boolean)
  );

  const CACHE_PREFIX = 'nabd_real_cache_v1:';
  const REQUEST_TIMEOUT_MS = 9000;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function saveCache(key, data) {
    try {
      localStorage.setItem(
        CACHE_PREFIX + key,
        JSON.stringify({ savedAt: new Date().toISOString(), data: data })
      );
    } catch (e) {
      // Ignore quota / private mode storage errors
    }
  }

  function loadCache(key) {
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.data ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  async function fetchJsonWithFallback(endpointPath, cacheKey) {
    const url = API_BASE + endpointPath;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller
      ? setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS)
      : null;

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller ? controller.signal : undefined,
      });
      if (timer) clearTimeout(timer);

      if (res.status === 404) {
        let detail = null;
        try {
          const errJson = await res.json();
          detail = errJson && errJson.detail ? errJson.detail : null;
        } catch (e) {}
        return { ok: false, notFound: true, status: 404, detail: detail, data: null, fromCache: false };
      }

      if (!res.ok) {
        throw new Error('HTTP ' + res.status);
      }

      const data = await res.json();
      if (cacheKey) saveCache(cacheKey, data);

      const isStale = Boolean(data && data.freshness && (data.freshness.stale || data.freshness.offline));
      return {
        ok: true,
        status: res.status,
        data: data,
        fromCache: false,
        stale: isStale,
      };
    } catch (err) {
      if (timer) clearTimeout(timer);
      const cached = cacheKey ? loadCache(cacheKey) : null;
      if (cached) {
        return {
          ok: false,
          staleFallback: true,
          fromCache: true,
          savedAt: cached.savedAt,
          data: cached.data,
          error: err && err.message ? err.message : 'network_error',
        };
      }
      return {
        ok: false,
        staleFallback: false,
        fromCache: false,
        data: null,
        error: err && err.message ? err.message : 'network_error',
      };
    }
  }

  function formatCairoTimestamp(iso) {
    if (!iso) return 'غير متوفر';
    try {
      const dt = new Date(iso);
      if (Number.isNaN(dt.getTime())) return String(iso);
      const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(dt);
      // Convert DD/MM/YYYY, HH:mm -> YYYY-MM-DD HH:mm
      const parts = formatted.match(/(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2}:\d{2})/);
      if (parts) {
        return parts[3] + '-' + parts[2] + '-' + parts[1] + ' ' + parts[4] + ' بتوقيت القاهرة';
      }
      return formatted + ' بتوقيت القاهرة';
    } catch (e) {
      return String(iso);
    }
  }

  function formatNumber(val, decimals) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return 'غير متوفر';
    const d = typeof decimals === 'number' ? decimals : 2;
    return val.toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function formatPriceEgp(val) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return 'غير متوفر';
    const decimals = val < 1 ? 3 : 2;
    return formatNumber(val, decimals) + ' ج.م';
  }

  function formatChangePercent(val) {
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return { text: 'غير متوفر', cls: 'stock-change--flat' };
    }
    const sign = val > 0 ? '+' : '';
    const cls = val > 0 ? 'stock-change--pos' : val < 0 ? 'stock-change--neg' : 'stock-change--flat';
    return { text: sign + val.toFixed(2) + '%', cls: cls };
  }

  function formatVolume(val) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return 'غير متوفر';
    if (val >= 1e9) return (val / 1e9).toFixed(2) + ' مليار';
    if (val >= 1e6) return (val / 1e6).toFixed(2) + ' مليون';
    return val.toLocaleString('en-US');
  }

  function formatMarketStatus(status) {
    if (status === 'OPEN') return 'السوق مفتوح';
    if (status === 'CLOSED') return 'السوق مغلق';
    if (status === 'PRE_OPEN') return 'ما قبل الافتتاح';
    return status ? String(status) : 'غير محدد';
  }

  function formatTrendAr(trend) {
    if (trend === 'UP') return 'صاعد';
    if (trend === 'DOWN') return 'هابط';
    if (trend === 'SIDEWAYS') return 'عرضي';
    return trend ? String(trend) : 'غير متوفر';
  }

  function getStockPageUrl(symbol) {
    const clean = String(symbol || '').trim().toUpperCase();
    if (!clean) return BASE_PATH + '/stocks/';
    if (STATIC_STOCKS.has(clean)) {
      return BASE_PATH + '/stocks/' + encodeURIComponent(clean) + '/';
    }
    return BASE_PATH + '/stocks/view/?symbol=' + encodeURIComponent(clean);
  }

  function renderFreshnessNotice(result, freshness) {
    if (result && result.staleFallback) {
      const ts = freshness && freshness.asOf ? formatCairoTimestamp(freshness.asOf) : formatCairoTimestamp(result.savedAt);
      return (
        '<div class="notice notice--illustrative notice--compact" role="status">' +
        '<p class="notice__text">تعذّر الاتصال بخادم البيانات حاليًا؛ تُعرض آخر بيانات حقيقية متأخرة محفوظة بتاريخ <span class="tabular-nums">' +
        escapeHtml(ts) +
        '</span>.</p></div>'
      );
    }
    if (freshness && (freshness.stale || freshness.offline)) {
      const ts = formatCairoTimestamp(freshness.asOf);
      return (
        '<div class="notice notice--illustrative notice--compact" role="status">' +
        '<p class="notice__text">البيانات المعروضة قديمة مؤقتًا (آخر تحديث حقيقي: <span class="tabular-nums">' +
        escapeHtml(ts) +
        '</span>).</p></div>'
      );
    }
    return '';
  }

  function hasArabicScript(str) {
    return /[\u0600-\u06FF]/.test(String(str || ''));
  }

  function formatStockNameHtml(name, symbol) {
    const raw = String(name || symbol || '').trim();
    if (!raw) return '';
    if (hasArabicScript(raw)) {
      return escapeHtml(raw);
    }
    return '<bdi dir="ltr" class="stock-name-en">' + escapeHtml(raw) + '</bdi>';
  }

  /**
   * Honest market timestamp display using ONLY actual API fields:
   * - Distinguishes "بيانات حتى" (actual quote/data time) from "تم الجلب" (server fetch time).
   * - When market is CLOSED and dataTimestamp equals fetch time (<5s diff), displays
   *   "آخر إغلاق متاح · تم الجلب: ..." instead of implying current clock is trading time.
   */
  function formatMarketTimestampLabel(dataTs, freshness) {
    const f = freshness || {};
    const asOf = f.asOf || null;
    const status = f.marketStatus || '';
    const dMs = dataTs ? Date.parse(dataTs) : NaN;
    const aMs = asOf ? Date.parse(asOf) : NaN;
    const hasData = Number.isFinite(dMs);
    const hasAsOf = Number.isFinite(aMs);

    if (!hasData && !hasAsOf) {
      return 'وقت الجلسة غير محدد من المصدر';
    }

    const sameAsFetch = hasData && hasAsOf && Math.abs(dMs - aMs) < 5000;

    if (hasData && hasAsOf && !sameAsFetch) {
      return 'بيانات حتى: ' + formatCairoTimestamp(dataTs) + ' · تم الجلب: ' + formatCairoTimestamp(asOf);
    }

    if (status === 'CLOSED') {
      const fetchStr = formatCairoTimestamp(asOf || dataTs);
      return 'آخر إغلاق متاح · تم الجلب: ' + fetchStr;
    }

    if (hasData && !hasAsOf) {
      return 'بيانات حتى: ' + formatCairoTimestamp(dataTs);
    }

    return 'تم الجلب: ' + formatCairoTimestamp(asOf || dataTs);
  }

  window.NabdApi = {
    API_BASE: API_BASE,
    BASE_PATH: BASE_PATH,
    STATIC_STOCKS: STATIC_STOCKS,
    escapeHtml: escapeHtml,
    hasArabicScript: hasArabicScript,
    formatStockNameHtml: formatStockNameHtml,
    formatMarketTimestampLabel: formatMarketTimestampLabel,
    fetchHealth: function () {
      return fetchJsonWithFallback('/health', 'health');
    },
    fetchMarketOverview: function () {
      return fetchJsonWithFallback('/v1/market/overview', 'market_overview');
    },
    fetchStocks: function (params) {
      const qs = new URLSearchParams();
      if (params && params.q) qs.set('q', params.q);
      if (params && params.limit) qs.set('limit', String(params.limit));
      const query = qs.toString() ? '?' + qs.toString() : '';
      const cacheKey = params && params.q ? null : 'stocks_all';
      return fetchJsonWithFallback('/v1/stocks' + query, cacheKey);
    },
    fetchStockDetail: function (symbol) {
      const sym = String(symbol || '').trim().toUpperCase();
      return fetchJsonWithFallback('/v1/stocks/' + encodeURIComponent(sym), 'stock:' + sym);
    },
    fetchAnalysis: function (symbol) {
      const sym = String(symbol || '').trim().toUpperCase();
      return fetchJsonWithFallback('/v1/analysis/' + encodeURIComponent(sym), 'analysis:' + sym);
    },
    fetchShariaStock: function (symbol) {
      const sym = String(symbol || '').trim().toUpperCase();
      return fetchJsonWithFallback('/v1/sharia/stocks/' + encodeURIComponent(sym), 'sharia:' + sym);
    },
    formatCairoTimestamp: formatCairoTimestamp,
    formatNumber: formatNumber,
    formatPriceEgp: formatPriceEgp,
    formatChangePercent: formatChangePercent,
    formatVolume: formatVolume,
    formatMarketStatus: formatMarketStatus,
    formatTrendAr: formatTrendAr,
    getStockPageUrl: getStockPageUrl,
    renderFreshnessNotice: renderFreshnessNotice,
  };
})();
