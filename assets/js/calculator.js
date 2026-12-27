/* Interactive Purification Calculator for «نبض السوق»
 * - Opens cleanly from general URL (/purification-calculator/) with NO preselected stock (no ?symbol=).
 * - Includes accessible info popover for «إجمالي التوزيعات المستلمة (المبلغ الخاضع للتطهير) (ج.م)» with Escape close.
 * - Displays statementPeriodEnd, statementIssueDate, purificationRatio, display-only purityScore (100% - ratio), and dataStatus.
 * - Never fabricates ratios or purity scores when selected stock has incomplete / under_review / not_applicable data.
 */
(function () {
  const form = document.getElementById('purification-form');
  if (!form) return;

  const stockSelect = document.getElementById('calc-stock');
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
    'قيمة التطهير التقديرية = إجمالي التوزيعات المستلمة (المبلغ الخاضع للتطهير) × (نسبة التطهير التقديرية ÷ 100) [معادلة أولية — بانتظار اعتماد المعادلة التفصيلية للنسبة]';
  const DEFAULT_SOURCE = 'إدخال يدوي من المستخدم (أمثلة توضيحية فقط — دون نسخ من مواقع أخرى)';
  const DEFAULT_PERIOD = 'غير مرتبط بسهم محدد (إدخال يدوي)';
  const DEFAULT_ISSUE = 'غير مرتبط بسهم محدد (إدخال يدوي)';
  const DEFAULT_PURITY_NOTE = 'درجة النقاء = 100% − نسبة التطهير، للعرض فقط، من نفس الفترة والمنهجية';

  // Accessible Info Popover (open/close button, click outside, Escape key)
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

  function syncMode() {
    const isPerShare = modeSelect.value === 'per-share';
    totalGroup.hidden = isPerShare;
    sharesGroup.hidden = !isPerShare;
    if (isPerShare && infoPopover && !infoPopover.hidden) {
      setInfoOpen(false, false);
    }
  }

  function getSelectedStockState() {
    const opt = stockSelect.options[stockSelect.selectedIndex];
    if (!opt || opt.value === 'custom') {
      return { isCustom: true, available: true };
    }
    return {
      isCustom: false,
      symbol: opt.value,
      available: opt.getAttribute('data-available') === 'true',
      ratio: opt.getAttribute('data-ratio') || '',
      purity: opt.getAttribute('data-purity') || '',
      dataStatus: opt.getAttribute('data-data-status') || 'incomplete',
      dataStatusLabel: opt.getAttribute('data-data-status-label') || 'البيانات غير مكتملة / قيد المراجعة',
      dataStatusBadge: opt.getAttribute('data-data-status-badge') || 'badge--incomplete',
      periodEnd: opt.getAttribute('data-period-end') || '',
      issueDate: opt.getAttribute('data-issue-date') || '',
      methodology: opt.getAttribute('data-methodology') || 'EGX33',
      source: opt.getAttribute('data-source') || DEFAULT_SOURCE,
      formula: opt.getAttribute('data-formula') || DEFAULT_FORMULA,
      reason: opt.getAttribute('data-reason') || '',
    };
  }

  function applySelectedStock() {
    const state = getSelectedStockState();
    if (state.isCustom) {
      stockWarning.hidden = true;
      ratioInput.disabled = false;
      outDataStatus.textContent = 'إدخال يدوي (لم يتم اختيار سهم)';
      outDataStatus.className = 'badge badge--demo';
      outPeriodEnd.textContent = DEFAULT_PERIOD;
      outIssueDate.textContent = DEFAULT_ISSUE;
      outSource.textContent = DEFAULT_SOURCE;
      outFormula.textContent = DEFAULT_FORMULA;
      outPurityNote.textContent = DEFAULT_PURITY_NOTE;
      return;
    }

    outDataStatus.textContent = state.dataStatusLabel;
    outDataStatus.className = 'badge ' + state.dataStatusBadge;
    outPeriodEnd.textContent = state.periodEnd
      ? state.periodEnd + ' (مثال توضيحي)'
      : 'غير متوفر (البيانات غير مكتملة / قيد المراجعة)';
    outIssueDate.textContent = state.issueDate
      ? state.issueDate + ' (مثال توضيحي)'
      : 'غير متوفر (البيانات غير مكتملة / قيد المراجعة)';
    outSource.textContent = state.source;
    outFormula.textContent = state.formula;

    if (state.available && state.ratio !== '') {
      stockWarning.hidden = true;
      ratioInput.disabled = false;
      ratioInput.value = Number(state.ratio).toFixed(2);
      outPurityNote.textContent =
        'درجة النقاء = 100% − نسبة التطهير، للعرض فقط، من نفس الفترة (' +
        state.periodEnd +
        ') والمنهجية (' +
        state.methodology +
        ')';
    } else {
      ratioInput.disabled = true;
      ratioInput.value = '';
      stockWarningText.textContent =
        state.reason ||
        'البيانات غير مكتملة / قيد المراجعة: لا تتوفر نسبة تطهير معتمدة لهذا السهم حاليًا ولا تُعرض أرقام مخترعة.';
      stockWarning.hidden = false;
      outPurityNote.textContent =
        'لا تُحسب درجة النقاء عند غياب بيانات معتمدة (البيانات غير مكتملة / قيد المراجعة).';
    }
  }

  function compute() {
    clearError();
    const state = getSelectedStockState();

    // If user selected a stock whose data is incomplete / under_review / not_applicable, never fabricate outputs
    if (!state.isCustom && !state.available) {
      outAmount.textContent = 'غير متاح';
      outPurity.textContent = 'غير متاح';
      outRatio.textContent = 'غير متاحة (' + state.dataStatusLabel + ')';
      outInputs.textContent =
        'السهم المختار (' +
        state.symbol +
        ') في حالة «' +
        state.dataStatusLabel +
        '» — اختر «إدخال يدوي مخصص» أو سهمًا مكتمل البيانات للحساب.';
      outNet.textContent = 'غير متاح';
      return;
    }

    const isPerShare = modeSelect.value === 'per-share';
    let baseAmount = 0;
    let inputsSummary = '';

    if (isPerShare) {
      const shares = Number(sharesInput.value);
      const dps = Number(dpsInput.value);
      if (!Number.isFinite(shares) || shares < 0 || !Number.isFinite(dps) || dps < 0) {
        showError('يرجى إدخال قيم رقمية صحيحة وغير سالبة لعدد الأسهم والتوزيع النقدي للسهم.');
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
      const total = Number(totalInput.value);
      if (!Number.isFinite(total) || total < 0) {
        showError('يرجى إدخال مبلغ صحيح غير سالب لإجمالي التوزيعات المستلمة (المبلغ الخاضع للتطهير).');
        return;
      }
      baseAmount = total;
      inputsSummary = 'إجمالي التوزيعات المستلمة: ' + formatMoney(baseAmount);
    }

    const ratio = Number(ratioInput.value);
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 100) {
      showError('يجب أن تكون نسبة التطهير التقديرية رقمًا بين 0% و 100%.');
      return;
    }

    const purificationValue = baseAmount * (ratio / 100);
    const netValue = Math.max(0, baseAmount - purificationValue);
    const purityScore = Number((100 - ratio).toFixed(2));

    outAmount.textContent = formatMoney(purificationValue);
    outPurity.textContent = purityScore.toFixed(2) + '%';
    outRatio.textContent = ratio.toFixed(2) + '%';
    outNet.textContent = formatMoney(netValue);
    outInputs.textContent =
      inputsSummary + ' · النسبة التقديرية: ' + ratio.toFixed(2) + '%';
  }

  // Always start on default custom state (NO ?symbol= preselection)
  stockSelect.value = 'custom';

  modeSelect.addEventListener('change', function () {
    syncMode();
    compute();
  });

  stockSelect.addEventListener('change', function () {
    applySelectedStock();
    compute();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    compute();
  });

  [totalInput, sharesInput, dpsInput, ratioInput].forEach(function (el) {
    if (el) el.addEventListener('input', compute);
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      stockSelect.value = 'custom';
      modeSelect.value = 'total';
      totalInput.value = '2000';
      sharesInput.value = '1000';
      dpsInput.value = '2.00';
      ratioInput.value = '1.80';
      ratioInput.disabled = false;
      setInfoOpen(false, false);
      syncMode();
      applySelectedStock();
      compute();
    });
  }

  syncMode();
  applySelectedStock();
  compute();
})();
