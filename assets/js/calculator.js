/* Interactive Purification Calculator with full transparency (Inputs, Formula, Source, Date) */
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

  const errorBox = document.getElementById('calc-error');
  const errorText = document.getElementById('calc-error-text');

  const outAmount = document.getElementById('out-purification-amount');
  const outInputs = document.getElementById('out-inputs');
  const outFormula = document.getElementById('out-formula');
  const outSource = document.getElementById('out-source');
  const outDate = document.getElementById('out-date');
  const outNet = document.getElementById('out-net-amount');

  const DEFAULT_FORMULA =
    'قيمة التطهير التقديرية = المبلغ الخاضع للتطهير × (نسبة التطهير التقديرية ÷ 100) [معادلة أولية — بانتظار اعتماد المعادلة التفصيلية للنسبة]';
  const DEFAULT_SOURCE = 'إدخال يدوي من المستخدم (أمثلة توضيحية فقط — دون نسخ من مواقع أخرى)';
  const DEFAULT_DATE = 'غير مرتبط بسهم محدد (إدخال يدوي)';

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
  }

  function applySelectedStock() {
    const opt = stockSelect.options[stockSelect.selectedIndex];
    if (!opt || opt.value === 'custom') {
      stockWarning.hidden = true;
      outSource.textContent = DEFAULT_SOURCE;
      outDate.textContent = DEFAULT_DATE;
      outFormula.textContent = DEFAULT_FORMULA;
      return;
    }

    const available = opt.getAttribute('data-available') === 'true';
    const ratio = opt.getAttribute('data-ratio');
    const source = opt.getAttribute('data-source') || DEFAULT_SOURCE;
    const date = opt.getAttribute('data-date') || DEFAULT_DATE;
    const formula = opt.getAttribute('data-formula') || DEFAULT_FORMULA;
    const reason = opt.getAttribute('data-reason') || '';

    outSource.textContent = source;
    outDate.textContent = date;
    outFormula.textContent = formula;

    if (available && ratio !== '') {
      stockWarning.hidden = true;
      ratioInput.value = Number(ratio).toFixed(2);
    } else {
      stockWarningText.textContent =
        reason ||
        'لا تتوفر نسبة تطهير تقديرية لهذا السهم حاليًا (بيانات غير مكتملة أو غير متوافق). يمكنك إدخال نسبة يدوية للاختبار التعليمي فقط.';
      stockWarning.hidden = false;
    }
  }

  function compute() {
    clearError();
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
      inputsSummary =
        'إجمالي التوزيعات المستلمة (المبلغ الخاضع للتطهير): ' + formatMoney(baseAmount);
    }

    const ratio = Number(ratioInput.value);
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 100) {
      showError('يجب أن تكون نسبة التطهير التقديرية رقمًا بين 0% و 100%.');
      return;
    }

    const purificationValue = baseAmount * (ratio / 100);
    const netValue = Math.max(0, baseAmount - purificationValue);

    outAmount.textContent = formatMoney(purificationValue);
    outNet.textContent = formatMoney(netValue);
    outInputs.textContent =
      inputsSummary + ' · النسبة التقديرية: ' + ratio.toFixed(2) + '%';
  }

  // Hydrate ?symbol= query parameter from Stock Result page
  try {
    const params = new URLSearchParams(window.location.search);
    const sym = (params.get('symbol') || '').toUpperCase();
    if (sym) {
      const match = Array.from(stockSelect.options).find(function (o) {
        return o.value === sym;
      });
      if (match) {
        stockSelect.value = sym;
      }
    }
  } catch (e) {}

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
      totalInput.value = '10000';
      sharesInput.value = '1000';
      dpsInput.value = '2.50';
      ratioInput.value = '1.80';
      syncMode();
      applySelectedStock();
      compute();
    });
  }

  // Accessible in-flow explanation for the total-distributions field.
  const helpToggle = document.getElementById('calc-total-help-toggle');
  const helpPanel = document.getElementById('calc-total-help');
  if (helpToggle && helpPanel) {
    const setHelpOpen = function (open) {
      helpPanel.hidden = !open;
      helpToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        totalInput.setAttribute('aria-describedby', 'calc-total-help');
      } else {
        totalInput.removeAttribute('aria-describedby');
      }
    };
    setHelpOpen(false);
    helpToggle.addEventListener('click', function () {
      setHelpOpen(helpPanel.hidden);
    });
    document.addEventListener('click', function (event) {
      if (
        !helpPanel.hidden &&
        !helpPanel.contains(event.target) &&
        !helpToggle.contains(event.target)
      ) {
        setHelpOpen(false);
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !helpPanel.hidden) {
        setHelpOpen(false);
        helpToggle.focus();
      }
    });
  }

  syncMode();
  applySelectedStock();
  compute();
})();
