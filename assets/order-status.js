/* Razorpay order-status page. External so the site-wide CSP can forbid inline
 * scripts. Only runs on the inactive automated-payment flow. */
(function () {
  'use strict';

  var form = document.getElementById('trackForm');
  var errEl = document.getElementById('tError');
  var result = document.getElementById('tResult');
  var pill = document.getElementById('tPill');
  var message = document.getElementById('tMessage');
  var orderIdEl = document.getElementById('tOrderId');
  var dl = document.getElementById('tDownload');
  var submit = document.getElementById('tSubmit');

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errEl.textContent = '';
    result.classList.remove('show');

    var orderId = document.getElementById('tOrder').value.trim();
    var email = document.getElementById('tEmail').value.trim();

    if (!orderId || !email) {
      errEl.textContent = 'Enter both fields.';
      return;
    }

    submit.disabled = true;
    submit.textContent = 'Checking…';

    fetch('/api/order-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ orderId: orderId, email: email })
    })
      .then(function (r) {
        return r.json().then(function (b) {
          if (!r.ok) throw new Error(b && b.error ? b.error : 'Could not look up that order.');
          return b;
        });
      })
      .then(function (res) {
        result.classList.add('show');
        pill.textContent = res.status || 'unknown';
        pill.className = 'status-pill' + (res.status === 'paid' ? ' paid' : res.status === 'failed' ? ' failed' : '');
        orderIdEl.textContent = res.orderId || orderId.toUpperCase();

        if (res.status === 'paid' && res.downloadUrl) {
          message.textContent = 'Payment confirmed. Your download link is ready.';
          dl.href = res.downloadUrl;
          dl.style.display = '';
        } else {
          message.textContent = res.message || 'This order is not ready yet.';
          dl.style.display = 'none';
        }
      })
      .catch(function (ex) {
        errEl.textContent = ex.message || 'Something went wrong.';
      })
      .then(function () {
        submit.disabled = false;
        submit.textContent = 'Find my order';
      });
  });
})();
