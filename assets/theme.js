/* Applies the saved theme before first paint. Kept in its own file so the
 * Content-Security-Policy can forbid inline scripts. */
(function () {
  try {
    if (localStorage.getItem('seriizero-theme') === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  } catch (e) { /* storage disabled — light theme stays */ }
})();
