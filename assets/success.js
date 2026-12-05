/* Razorpay success page. External so the site-wide CSP can forbid inline
 * scripts. Only runs on the inactive automated-payment flow. */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var token = params.get('token') || '';
  var order = params.get('order') || '';

  var mainView = document.getElementById('mainView');
  var lookupView = document.getElementById('lookupView');
  var dlBtn = document.getElementById('dlBtn');
  var orderRef = document.getElementById('orderRef');

  function showLookup() {
    mainView.style.display = 'none';
    lookupView.classList.add('show');
  }

  if (token) {
    dlBtn.href = '/download/' + encodeURIComponent(token);
    orderRef.textContent = order || 'confirmed';
  } else {
    showLookup();
  }

  /* --- fallback lookup form --- */
  var form = document.getElementById('lookupForm');
  var errEl = document.getElementById('lkError');
  var okEl = document.getElementById('lkOk');
  var submit = document.getElementById('lkSubmit');

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errEl.textContent = '';
    okEl.textContent = '';

    var orderId = document.getElementById('lkOrder').value.trim();
    var email = document.getElementById('lkEmail').value.trim();

    if (!orderId || !email) {
      errEl.textContent = 'Enter both fields.';
      return;
    }

    submit.disabled = true;
    submit.textContent = 'Looking…';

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
        if (res.status === 'paid' && res.downloadUrl) {
          okEl.textContent = 'Found it — opening your download page…';
          window.location.href = res.downloadUrl;
          return;
        }
        errEl.textContent = res.message || 'This order is not marked as paid.';
      })
      .catch(function (ex) {
        errEl.textContent = ex.message || 'Something went wrong.';
      })
      .then(function () {
        submit.disabled = false;
        submit.textContent = 'Find my download';
      });
  });
})();
