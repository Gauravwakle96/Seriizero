/* SERIIZERO — site behaviour
 *
 * Two checkout modes, chosen by MANUAL.enabled.
 *
 *   1. MANUAL (default) — customer pays by UPI, confirms on WhatsApp, owner
 *      verifies and sends the Google Drive link. No server, no API calls.
 *
 *   2. RAZORPAY — automated flow in 06 - Payment Integration/server.
 *
 * Nothing here fakes a payment. A missing value shows a visible notice, never a
 * button that pretends to work.
 */
(function () {
  'use strict';

  /* =========================================================================
   * OWNER CONFIG
   * ====================================================================== */

  // The three things a customer can buy. Prices here are the only source of
  // truth — every button and dialog reads from this object.
  var PRODUCTS = {
    'ai-creator': { name: 'AI Creator + 225,000+ Mega Bundle', price: 249, short: 'AI Creator' },
    'looksmax':   { name: 'Looksmax Blueprint',     price: 249, short: 'Looksmax' },
    'combo':      { name: 'SERIIZERO Combo — both products', price: 450, short: 'Combo' }
  };

  var MANUAL = {
    enabled: true,

    // Your UPI ID. The site builds a fresh UPI QR from this, so the amount
    // always matches the product the customer picked. It is never printed as
    // text on the page, only encoded inside the QR and the app link.
    upi:      '9699367306@axl',

    // Fixed-amount Razorpay Payment Page links per SKU. A Payment Page has the
    // price built in, so a customer cannot type a smaller amount. Paste each
    // product's page link here; a SKU without one does not show the
    // card/netbanking option at all. The old razorpay.me page is deliberately
    // not used: it lets the customer choose the amount, so a ₹1 payment could
    // otherwise be sent for a ₹249 bundle.
    razorpayLinks: {
      // 'ai-creator': 'https://pages.razorpay.com/...',
      // 'looksmax':   'https://pages.razorpay.com/...',
      // 'combo':      'https://pages.razorpay.com/...'
    },

    // Seconds between QR refreshes. Each refresh issues a new order code in
    // the payment note; the UPI ID itself cannot change, so this is a fresh
    // reference, not an expiry.
    rotateSeconds: 600,

    // Optional static QR image, e.g. '/assets/upi-qr.png'. Used only when
    // `upi` is empty. Leave both empty to send the QR in the WhatsApp chat.
    qrImage:  '',

    payee:    'SERIIZERO',
    whatsapp: '918087959190',      // digits only, 91 + 10 digits
    email:    'seriizero1@gmail.com'
  };

  // Optional real campaign window. Leave endsAt empty for no countdown and no
  // urgency claim. Set an ISO timestamp to run a genuine, absolute countdown
  // that survives refreshes and never resets.
  // Example: '2026-12-10T23:59:00+05:30'
  var OFFER = { endsAt: '' };

  /* ====================================================================== */

  var state = { configured: false, keyId: null, sku: 'ai-creator' };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()); }

  // "918087959190" -> "+91 80879 59190". Only ever formats the number the
  // owner put in MANUAL; nothing is derived from the visitor.
  function waDisplay() {
    var d = String(MANUAL.whatsapp || '').replace(/\D/g, '');
    if (d.length === 12 && d.slice(0, 2) === '91') d = d.slice(2);
    if (d.length === 10) return '+91 ' + d.slice(0, 5) + ' ' + d.slice(5);
    return d ? '+' + d : '';
  }
  function money(n) { return '₹' + n; }

  /* ---------------- theme (light by default, dark on request) ---------------- */
  function initTheme() {
    var root = document.documentElement;
    var btns = $$('.theme-toggle');
    if (!btns.length) return;

    function isDark() { return root.getAttribute('data-theme') === 'dark'; }

    function paint() {
      var dark = isDark();
      btns.forEach(function (b) {
        b.setAttribute('aria-pressed', String(dark));
        b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
        b.setAttribute('title', dark ? 'Light mode' : 'Dark mode');
      });
    }

    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var next = isDark() ? 'light' : 'dark';
        if (next === 'dark') root.setAttribute('data-theme', 'dark');
        else root.removeAttribute('data-theme');
        try { localStorage.setItem('seriizero-theme', next); } catch (e) { /* storage blocked */ }
        paint();
      });
    });
    paint();
  }

  /* ---------------- navbar ---------------- */
  function initNav() {
    var nav = $('#nav');
    var toggle = $('#navToggle');
    var menu = $('#mobileMenu');

    if (nav) {
      var onScroll = function () {
        nav.classList.toggle('scrolled', window.scrollY > 12);
      };
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }
    if (!toggle || !menu) return;

    function close() {
      menu.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
    }
    toggle.addEventListener('click', function () {
      var open = menu.hidden;
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', close); });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 900) close();
    });
  }

  /* ---------------- reveal on scroll ---------------- */
  function initReveal() {
    var items = $$('.reveal');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------------- countdown (only when a real date is configured) ---------------- */
  function initCountdown() {
    var box = $('#countdown');
    var note = $('#countdownNote');
    if (!box || !OFFER.endsAt) return;

    var end = Date.parse(OFFER.endsAt);
    if (isNaN(end)) return;

    function tick() {
      var left = end - Date.now();
      if (left <= 0) {
        box.hidden = true;
        if (note) { note.hidden = true; }
        clearInterval(timer);
        return;
      }
      box.hidden = false;
      if (note) {
        note.hidden = false;
        note.textContent = 'Offer ends ' + new Date(end).toLocaleString('en-IN');
      }
      var s = Math.floor(left / 1000);
      var d = Math.floor(s / 86400); s -= d * 86400;
      var h = Math.floor(s / 3600); s -= h * 3600;
      var m = Math.floor(s / 60); s -= m * 60;
      box.innerHTML =
        '<div><b>' + d + '</b><span>days</span></div>' +
        '<div><b>' + h + '</b><span>hrs</span></div>' +
        '<div><b>' + m + '</b><span>min</span></div>' +
        '<div><b>' + s + '</b><span>sec</span></div>';
    }
    tick();
    var timer = setInterval(tick, 1000);
  }

  /* ---------------- lightbox ---------------- */
  function initLightbox() {
    var box = $('#lightbox');
    var img = $('#lbImg');
    var closeBtn = $('#lbClose');
    if (!box || !img || !closeBtn) return;
    var lastFocus = null;

    function open(src, alt) {
      lastFocus = document.activeElement;
      img.src = src;
      img.alt = alt || 'Preview page';
      box.hidden = false;
      document.body.style.overflow = 'hidden';
      closeBtn.focus();
    }
    function close() {
      box.hidden = true;
      img.src = '';
      document.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    }
    $$('.shot').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var inner = $('img', btn);
        open(btn.getAttribute('data-full'), inner ? inner.alt : '');
      });
    });
    closeBtn.addEventListener('click', close);
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !box.hidden) close();
    });
  }

  /* ---------------- generic notice modal (Razorpay path only) ---------------- */
  function initNoticeModal() {
    var modal = $('#modal');
    if (!modal) return;
    function close() { modal.hidden = true; document.body.style.overflow = ''; }
    var btn = $('#modalClose');
    if (btn) btn.addEventListener('click', close);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) close();
    });
    window.__showModal = function (title, body, hint) {
      $('#modalTitle').textContent = title;
      $('#modalBody').textContent = body;
      $('#modalHint').textContent = hint || '';
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      var c = $('#modalClose');
      if (c) c.focus();
    };
  }

  /* ---------------- manual checkout (UPI + WhatsApp) ---------------- */
  function notSet(msg) {
    return '<div class="pay-box is-warn">' +
      '<b>Setup needed</b><span>' + esc(msg) + '</span></div>';
  }

  function buildManualDialog() {
    var wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.id = 'manualModal';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="mpTitle" tabindex="-1" style="outline:none">' +

        '<h3 id="mpTitle">Complete your order</h3>' +
        '<p id="mpIntro" style="margin:8px 0 4px;line-height:1.6">' +
          'Enter your details, then pay by UPI. Your Drive link arrives on WhatsApp within 2 working hours.' +
        '</p>' +
        '<p id="mpProductLine" class="mp-product-line" style="margin:0 0 6px;font-size:13.5px"></p>' +

        '<form id="mpForm" novalidate>' +
          '<label class="field" for="mpName">Your name</label>' +
          '<input class="input" id="mpName" type="text" autocomplete="name" maxlength="80" required>' +

          '<label class="field" for="mpPhone">Mobile number</label>' +
          '<input class="input" id="mpPhone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="16" placeholder="10-digit mobile number" required>' +

          '<label class="field" for="mpWhats">WhatsApp number</label>' +
          '<input class="input" id="mpWhats" type="tel" inputmode="numeric" autocomplete="tel" maxlength="16" placeholder="10-digit mobile number" required>' +

          '<label class="field" for="mpEmail">Email <span>(for your receipt and link)</span></label>' +
          '<input class="input" id="mpEmail" type="email" autocomplete="email" maxlength="160" required>' +

          '<p id="mpErr" class="form-err" role="alert"></p>' +
          '<button class="btn btn-primary btn-lg btn-block" id="mpShow" type="submit" style="margin-top:2px">Continue</button>' +
          '<p class="modal-note">By continuing you agree to the <a href="/legal/terms.html">terms</a> and ' +
            '<a href="/legal/refund.html">refund policy</a>. Licence allows personal and commercial use, not resale.</p>' +
        '</form>' +

        '<div id="mpPayStage" hidden>' +
          '<div id="mpQrWrap" class="qr-wrap"></div>' +
          '<p id="mpScanLine" class="mp-scan-line" style="text-align:center;font-size:13px;margin:0 0 4px">Scan with GPay, PhonePe, Paytm or any UPI app</p>' +
          '<p class="amount-line" id="mpAmountLine"><b>Amount</b> <span>· to ' + esc(MANUAL.payee) + '</span></p>' +
          '<div id="mpUpiLine" style="margin:0 0 14px"></div>' +
          '<a class="btn btn-primary btn-lg btn-block" id="mpWaBtn" href="#" target="_blank" rel="noopener noreferrer">I have paid — send screenshot on WhatsApp</a>' +
          '<div class="pay-next">' +
            '<b>Paid? Send us the screenshot + UTR.</b>' +
            '<span>This is our WhatsApp number: <b>' + esc(waDisplay()) + '</b>. ' +
              'Tap the button above — WhatsApp opens with your details and the Reference code ' +
              'already filled in. Send the payment screenshot and the <b>12-digit UTR</b> ' +
              '(UPI transaction ID) from your UPI app. We check the credit and send your link in the chat.</span>' +
          '</div>' +
          '<p class="modal-note" style="text-align:center">Delivery within 2 working hours (9am–11pm IST).</p>' +
          '<p id="mpNote" class="modal-note"></p>' +
          '<button class="modal-link" id="mpBack" type="button">Change my details</button>' +
        '</div>' +

        '<button class="modal-link" id="mpClose" type="button" style="margin-top:14px">Close</button>' +
      '</div>';
    document.body.appendChild(wrap);
    return wrap;
  }

  /* ---------------- Dynamic UPI QR ---------------- */

  var qrTimer = null;
  var qrSecondsLeft = 0;

  function hasPayment() { return Boolean(MANUAL.upi || MANUAL.qrImage); }

  function stopQrTimer() {
    if (qrTimer) { clearInterval(qrTimer); qrTimer = null; }
  }

  // A short, human-readable order code. It goes into the UPI note (`tn`) so a
  // payment can be matched to the dialog that produced it. It is a reference,
  // not an expiry — a UPI collect request sent by hand cannot be revoked.
  function newOrderCode() {
    var stamp = Date.now().toString(36).slice(-5).toUpperCase();
    var salt = Math.random().toString(36).slice(2, 5).toUpperCase();
    var sku = String(state.sku || '').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase();
    return 'SZ' + sku + stamp + salt;
  }

  function upiIntent(p) {
    state.ref = newOrderCode();
    return 'upi://pay' +
      '?pa=' + encodeURIComponent(MANUAL.upi) +
      '&pn=' + encodeURIComponent(MANUAL.payee) +
      '&am=' + p.price.toFixed(2) +
      '&cu=INR' +
      '&tn=' + encodeURIComponent(state.ref);
  }

  // The reference in the QR and the reference in the WhatsApp message must be
  // the same, or the owner cannot match the two. Rebuilt on every QR refresh.
  function syncWaLink(dialog) {
    if (state.waHead == null) return;
    var btn = $('#mpWaBtn', dialog);
    if (!btn) return;
    var body = state.waBody;
    if (hasPayment() && state.ref) body += '\nReference: ' + state.ref;
    btn.href = 'https://wa.me/' + MANUAL.whatsapp + '?text=' +
      encodeURIComponent(state.waHead + body + state.waTail);
  }

  function renderQr(dialog) {
    var wrapEl = $('#mpQrWrap', dialog);
    var scan = $('#mpScanLine', dialog);
    var upiLine = $('#mpUpiLine', dialog);
    if (!wrapEl) return;

    stopQrTimer();
    wrapEl.innerHTML = '';
    if (upiLine) upiLine.innerHTML = '';
    var oldRzp = $('.rzp-alt', dialog);
    if (oldRzp) oldRzp.remove();

    var p = PRODUCTS[state.sku] || PRODUCTS['ai-creator'];

    if (MANUAL.upi && typeof window.qrcode === 'function') {
      var uri = upiIntent(p);
      syncWaLink(dialog);
      var qr = window.qrcode(0, 'M');
      qr.addData(uri);
      qr.make();

      var code = document.createElement('div');
      code.className = 'qr-svg';
      code.innerHTML = qr.createSvgTag({
        cellSize: 5, margin: 3, scalable: true,
        alt: 'UPI QR code for ' + p.name + ', ' + money(p.price)
      });
      wrapEl.appendChild(code);

      var meta = document.createElement('p');
      meta.className = 'qr-meta';
      meta.innerHTML = 'Reference <b>' + esc(state.ref) + '</b> · QR refreshes in ' +
        '<span id="mpQrLeft">10:00</span>';
      wrapEl.appendChild(meta);

      if (scan) {
        scan.style.display = '';
        scan.textContent = 'Scan with GPay, PhonePe, Paytm or any UPI app — the amount is already filled in';
      }
      if (upiLine) {
        var open = document.createElement('a');
        open.className = 'btn btn-ghost btn-sm qr-open-app';
        open.href = uri;
        open.textContent = 'Open in my UPI app';
        upiLine.appendChild(open);
      }

      // Card / net banking is offered only when a fixed-amount Razorpay
      // Payment Page is configured for this SKU. No editable-amount page is
      // ever linked, so the price cannot be lowered.
      var rzpLink = (MANUAL.razorpayLinks || {})[state.sku];
      if (rzpLink) {
        var rzp = document.createElement('div');
        rzp.className = 'rzp-alt';
        rzp.innerHTML =
          '<a class="btn btn-ghost btn-sm qr-open-app" href="' + esc(rzpLink) +
            '" target="_blank" rel="noopener noreferrer">Pay by card / net banking — Razorpay</a>' +
          '<p class="rzp-note">The amount is fixed on the payment page. After paying, ' +
            'send us the screenshot on WhatsApp.</p>';
        if (upiLine && upiLine.parentNode) {
          upiLine.insertAdjacentElement('afterend', rzp);
        } else {
          wrapEl.appendChild(rzp);
        }
      }

      var total = MANUAL.rotateSeconds || 600;
      qrSecondsLeft = total;
      qrTimer = setInterval(function () {
        qrSecondsLeft -= 1;
        var left = $('#mpQrLeft', dialog);
        if (left) {
          var safe = Math.max(qrSecondsLeft, 0);
          left.textContent = Math.floor(safe / 60) + ':' +
            (safe % 60 < 10 ? '0' : '') + (safe % 60);
        }
        if (qrSecondsLeft <= 0) renderQr(dialog);
      }, 1000);
      return;
    }

    if (MANUAL.qrImage) {
      var img = document.createElement('img');
      img.src = MANUAL.qrImage;
      img.alt = 'UPI QR code';
      img.width = 210;
      img.addEventListener('error', function () {
        wrapEl.innerHTML = notSet('QR image not found at "' + MANUAL.qrImage + '".');
      });
      wrapEl.appendChild(img);
      if (scan) scan.style.display = '';
      return;
    }

    wrapEl.innerHTML =
      '<div class="pay-box">' +
        '<b>Payment happens on WhatsApp.</b>' +
        '<span>Tap the button below — we send you the UPI QR in the chat.</span>' +
      '</div>';
    if (scan) scan.style.display = 'none';
  }

  function applySku(dialog, sku) {
    var key = PRODUCTS[sku] ? sku : 'ai-creator';
    var p = PRODUCTS[key];
    state.sku = key;

    $('#mpTitle', dialog).textContent = 'Order · ' + p.name;
    $('#mpProductLine', dialog).textContent = p.name + ' — ' + money(p.price);
    $('#mpShow', dialog).textContent = hasPayment()
      ? 'Continue to payment · ' + money(p.price)
      : 'Continue · ' + money(p.price);
    $('#mpAmountLine', dialog).innerHTML =
      '<b>Amount ' + money(p.price) + '</b> <span>· to ' + esc(MANUAL.payee) + '</span>';
  }

  function initManualCheckout() {
    var hasQr = hasPayment();

    var dialog = buildManualDialog();

    var form = $('#mpForm', dialog);
    var stage = $('#mpPayStage', dialog);
    var err = $('#mpErr', dialog);
    var waBtn = $('#mpWaBtn', dialog);
    var note = $('#mpNote', dialog);
    var closeBtn = $('#mpClose', dialog);
    var backBtn = $('#mpBack', dialog);
    var box = $('.modal-box', dialog);
    var lastFocus = null;

    function open() {
      lastFocus = document.activeElement;
      dialog.hidden = false;
      document.body.style.overflow = 'hidden';
      form.hidden = false;
      stage.hidden = true;
      err.textContent = '';
      if (box) { box.scrollTop = 0; box.focus(); }
    }
    function shut() {
      stopQrTimer();
      dialog.hidden = true;
      document.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    }

    if (closeBtn) closeBtn.addEventListener('click', shut);
    dialog.addEventListener('click', function (e) { if (e.target === dialog) shut(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !dialog.hidden) shut();
    });

    $$('[data-checkout]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        applySku(dialog, btn.getAttribute('data-sku') || 'ai-creator');
        open();
      });
    });

    if (backBtn) backBtn.addEventListener('click', function () {
      stopQrTimer();
      stage.hidden = true;
      form.hidden = false;
      err.textContent = '';
      $('#mpName', dialog).focus();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.textContent = '';

      var name = $('#mpName', dialog).value.trim();
      var phone = $('#mpPhone', dialog).value.replace(/\D/g, '');
      var whats = $('#mpWhats', dialog).value.replace(/\D/g, '');
      var email = $('#mpEmail', dialog).value.trim();
      var p = PRODUCTS[state.sku];

      if (name.length < 2) {
        err.textContent = 'Please enter your name.';
        $('#mpName', dialog).focus();
        return;
      }
      if (phone.length < 10) {
        err.textContent = 'Enter a valid mobile number (at least 10 digits).';
        $('#mpPhone', dialog).focus();
        return;
      }
      if (whats.length < 10) {
        err.textContent = 'Enter a valid WhatsApp number (at least 10 digits).';
        $('#mpWhats', dialog).focus();
        return;
      }
      if (!validEmail(email)) {
        err.textContent = 'Enter a valid email address.';
        $('#mpEmail', dialog).focus();
        return;
      }
      if (!MANUAL.whatsapp) {
        err.textContent = 'WhatsApp is not set up yet. Please try again later.';
        return;
      }

      var head = hasQr
        ? 'Hi! I have paid ' + money(p.price) + ' for the ' + p.name + '.\n\n'
        : 'Hi! I want to buy the ' + p.name + ' (' + money(p.price) + '). ' +
          'Please send me the UPI QR.\n\n';

      var body =
        'Name: ' + name + '\n' +
        'Mobile: ' + phone + '\n' +
        'WhatsApp: ' + whats + '\n' +
        'Email: ' + email + '\n' +
        'Product: ' + p.name + ' — ' + money(p.price);

      var tail = hasQr
        ? '\n\nSending the payment screenshot now.\nUTR (12-digit UPI transaction ID): '
        : '';

      // Kept so the message can be rebuilt with the current reference every
      // time the QR refreshes.
      state.waHead = head;
      state.waBody = body;
      state.waTail = tail;

      waBtn.textContent = hasQr
        ? 'I have paid — send screenshot on WhatsApp'
        : 'Get payment QR on WhatsApp';

      form.hidden = true;
      stage.hidden = false;
      // Build the QR only when it is actually on screen, and always from the
      // current SKU so the amount matches the product being bought. renderQr
      // also rebuilds the WhatsApp link with the same reference.
      renderQr(dialog);
      syncWaLink(dialog);
      waBtn.style.display = '';

      if (box) box.scrollTop = 0;
    });

    if (hasQr) {
      note.innerHTML = 'This QR refreshes every 10 minutes and issues a new reference, ' +
        'so the note in your UPI app matches what is on screen. It is not an expiry — the UPI ID stays the same. ' +
        'We deliver only after the amount is confirmed in our account.';
    } else {
      // The payment stage already explains the WhatsApp QR flow, so a second
      // copy underneath it only reads as repeated text.
      note.hidden = true;
    }
  }

  /* ---------------- Razorpay checkout (inactive by default) ---------------- */
  function loadConfig() {
    return fetch('/api/config', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (cfg) {
        state.configured = !!cfg.checkoutEnabled;
        state.keyId = cfg.keyId || null;
      })
      .catch(function () {
        state.configured = false;
        state.keyId = null;
      });
  }

  function initRazorpayCheckout() {
    $$('[data-checkout]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (!state.configured) {
          if (window.__showModal) {
            window.__showModal(
              'Checkout not connected',
              'The payment gateway has not been configured on this deployment yet. Nothing has been charged and no order was created.',
              'Owner: add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET — see SETUP_GUIDE.md.'
            );
          }
          return;
        }
        var sku = btn.getAttribute('data-sku') || 'ai-creator';
        startRazorpay(sku);
      });
    });
  }

  function startRazorpay(sku) {
    var p = PRODUCTS[sku] || PRODUCTS['ai-creator'];
    var email = window.prompt('Email address for your receipt and download link:');
    if (!email) return;
    if (!validEmail(email)) { alert('That email does not look valid.'); return; }

    fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email, product: sku })
    })
      .then(function (r) {
        return r.json().then(function (body) {
          if (!r.ok) throw new Error(body && body.error ? body.error : 'Could not start checkout');
          return body;
        });
      })
      .then(function (order) {
        return loadScript('https://checkout.razorpay.com/v1/checkout.js').then(function () {
          return new Promise(function (resolve, reject) {
            var rzp = new window.Razorpay({
              key: order.keyId,
              amount: order.amount,
              currency: order.currency || 'INR',
              name: 'SERIIZERO',
              description: p.name,
              order_id: order.orderId,
              prefill: { email: email },
              notes: { product: sku },
              theme: { color: '#8b5cf6' },
              handler: function (resp) {
                fetch('/api/verify-payment', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                  body: JSON.stringify(resp)
                })
                  .then(function (r2) {
                    return r2.json().then(function (b2) {
                      if (!r2.ok || !b2.ok) throw new Error(b2 && b2.error ? b2.error : 'Verification failed');
                      return b2;
                    });
                  })
                  .then(resolve)
                  .catch(reject);
              },
              modal: { ondismiss: function () { reject(new Error('Payment window closed. Nothing was charged.')); } }
            });
            rzp.on('payment.failed', function (resp) {
              reject(new Error((resp.error && resp.error.description) || 'Payment failed. Nothing was charged.'));
            });
            rzp.open();
          });
        });
      })
      .then(function (verified) {
        window.location.href = '/success.html?token=' + encodeURIComponent(verified.token) +
          '&order=' + encodeURIComponent(verified.orderId);
      })
      .catch(function (ex) {
        alert(ex.message || 'Something went wrong. Nothing was charged.');
      });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (window.Razorpay) return resolve();
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load the payment window.')); };
      document.head.appendChild(s);
    });
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initNav();
    initReveal();
    initLightbox();
    initNoticeModal();
    initCountdown();
    if (MANUAL.enabled) {
      initManualCheckout();
    } else {
      loadConfig().then(initRazorpayCheckout);
    }
  });
})();
