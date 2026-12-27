/* Client-side validation for Account Deletion request form (pending backend API) */
(function () {
  const form = document.getElementById('delete-account-form');
  if (!form) return;

  const emailInput = document.getElementById('del-email');
  const confirmBox = document.getElementById('del-confirm');
  const errorBox = document.getElementById('del-error');
  const errorText = document.getElementById('del-error-text');
  const successBox = document.getElementById('del-success');
  const successText = document.getElementById('del-success-text');

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    errorBox.hidden = true;
    successBox.hidden = true;

    const email = (emailInput.value || '').trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      errorText.textContent = 'يرجى إدخال بريد إلكتروني صحيح مسجّل في التطبيق.';
      errorBox.hidden = false;
      emailInput.focus();
      return;
    }

    if (!confirmBox.checked) {
      errorText.textContent = 'يرجى تأكيد الموافقة على حذف الحساب نهائيًا قبل الإرسال.';
      errorBox.hidden = false;
      confirmBox.focus();
      return;
    }

    successText.textContent =
      'تم التحقق من نموذج طلب الحذف للبريد (' +
      email +
      ') بنجاح في وضع المعاينة المحلية. عند الإطلاق الفعلي وربط الخادم الخلفي سيُرسل رابط تأكيد إلى بريدك الإلكتروني لإتمام الحذف.';
    successBox.hidden = false;
    form.reset();
  });
})();
