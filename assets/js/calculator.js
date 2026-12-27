/* Interactive Purification Calculator for «نبض السوق»
 *
 * Chosen Consistent Calculation Behavior (UX Fix #9):
 * - Explicit Submit («احسب قيمة التطهير التقديرية»):
 *   1. Starts completely empty: no stock preselected, no amount, no ratio, no result.
 *   2. Any edit to any field, invalid value (empty/zero amount, ratio <0 or >100),
 *      or selecting an incomplete/under_review/non-compliant stock IMMEDIATELY clears/hides
 *      any previous result so stale or intermediate values are NEVER shown as final.
 *   3. Clicking «احسب» validates all inputs and displays the full documented result card.
 *   4. Clicking «إعادة التعيين» resets all fields, stock selection, validation messages,
 *      info popover, and result back to the exact initial empty state.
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
  const DEFAULT_SOURCE = 'إدخال يدوي من المستخدم (أمثلة توضيحية فقط — دون نسخ من مواقع أخرى)';
  const DEFAULT_PERIOD = 'غير مرتبط بسهم محدد (إدخال يدوي)';
  const DEFAULT_ISSUE = 'غير مرتبط بسهم محدد (إدخال يدوي)';
  const DEFAULT_PURITY_NOTE = 'درجة النقاء = 100% − نسبة التطهير، للعرض فقط، من نفس الفترة والمنهجية';
  const DEFAULT_EMPTY_TITLE = 'أدخل البيانات ثم اضغط «احسب قيمة التطهير التقديرية»';
  const DEFAULT_EMPTY_TEXT =
    'ستظهر هنا قيمة التطهير التقديرية، ودرجة النقاء للعرض فقط، وفترة القوائم المالية وتاريخ إصدارها، وحالة البيانات، والمدخلات والمعادلة والمصدر.';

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
    outSource.textContent = '';
    outNet.textContent = '';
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
    if (!opt || !opt.value) {
      return { isCustom: true, available: true };
    }
    return {
      isCustom: false,
      symbol: opt.value,
      name: opt.getAttribute('data-name') || opt.textContent.trim(),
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

  function handleStockSelectionChange() {
    clearError();
    clearResult();

    const state = getSelectedStockState();
    if (state.isCustom) {
      stockWarning.hidden = true;
      ratioInput.disabled = false;
      ratioInput.value = '';
      return;
    }

    if (state.available && state.ratio !== '') {
      stockWarning.hidden = true;
      ratioInput.disabled = false;
      ratioInput.value = Number(state.ratio).toFixed(2);
    } else {
      ratioInput.disabled = true;
      ratioInput.value = '';
      const msg =
        state.reason ||
        'البيانات غير مكتملة / قيد المراجعة: لا تتوفر نسبة تطهير معتمدة لهذا السهم حاليًا.';
      stockWarningText.textContent = msg;
      stockWarning.hidden = false;
      clearResult(
        state.dataStatusLabel,
        'لا تُعرض نسبة تطهير أو درجة نقاء لهذا السهم دون بيانات معتمدة. يمكنك اختيار سهم آخر مكتمل البيانات أو العودة إلى الإدخال اليدوي.'
      );
    }
  }

  function validateAndCompute() {
    clearError();
    const state = getSelectedStockState();

    // Guard incomplete / under_review / non-compliant stocks — never fabricate numbers
    if (!state.isCustom && !state.available) {
      const msg =
        state.reason ||
        'البيانات غير مكتملة / قيد المراجعة: لا يمكن حساب التطهير لهذا السهم حاليًا دون بيانات معتمدة.';
      stockWarningText.textContent = msg;
      stockWarning.hidden = false;
      clearResult(
        state.dataStatusLabel,
        'لا تُعرض نسبة تطهير أو درجة نقاء لهذا السهم دون بيانات معتمدة.'
      );
      showError(msg);
      return;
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
    const ratio = Number(ratioRaw);
    if (!ratioRaw || !Number.isFinite(ratio) || ratio < 0 || ratio > 100) {
      clearResult();
      showError('يرجى إدخال نسبة تطهير تقديرية صحيحة بين 0% و 100%.');
      ratioInput.focus();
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

    if (state.isCustom) {
      outDataStatus.textContent = 'إدخال يدوي (لم يتم اختيار سهم)';
      outDataStatus.className = 'badge badge--demo';
      outPeriodEnd.textContent = DEFAULT_PERIOD;
      outIssueDate.textContent = DEFAULT_ISSUE;
      outSource.textContent = DEFAULT_SOURCE;
      outFormula.textContent = DEFAULT_FORMULA;
      outPurityNote.textContent = DEFAULT_PURITY_NOTE;
    } else {
      outDataStatus.textContent = state.dataStatusLabel;
      outDataStatus.className = 'badge ' + state.dataStatusBadge;
      outPeriodEnd.textContent = state.periodEnd
        ? state.periodEnd + ' (مثال توضيحي)'
        : 'غير متوفر';
      outIssueDate.textContent = state.issueDate
        ? state.issueDate + ' (مثال توضيحي)'
        : 'غير متوفر';
      outSource.textContent = state.source;
      outFormula.textContent = state.formula;
      outPurityNote.textContent =
        'درجة النقاء = 100% − نسبة التطهير، للعرض فقط، من نفس الفترة (' +
        state.periodEnd +
        ') والمنهجية (' +
        state.methodology +
        ')';
    }

    resultEmpty.hidden = true;
    resultContent.hidden = false;
  }

  function resetAll() {
    stockSelect.value = '';
    modeSelect.value = 'total';
    totalInput.value = '';
    sharesInput.value = '';
    dpsInput.value = '';
    ratioInput.value = '';
    ratioInput.disabled = false;
    stockWarning.hidden = true;
    clearError();
    setInfoOpen(false, false);
    syncMode();
    clearResult();
  }

  // Always start completely empty (NO ?symbol= preselection, NO prefilled fields, NO initial result)
  resetAll();

  modeSelect.addEventListener('change', function () {
    syncMode();
    clearError();
    clearResult();
  });

  stockSelect.addEventListener('change', handleStockSelectionChange);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    validateAndCompute();
  });

  // Immediately clear any stale result whenever the user edits any input;
  // show instant validation feedback if ratio is out of bounds (>100 or <0)
  [totalInput, sharesInput, dpsInput, ratioInput].forEach(function (el) {
    if (!el) return;
    el.addEventListener('input', function () {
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
