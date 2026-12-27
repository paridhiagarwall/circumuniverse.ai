// Runs before first paint. The content security policy blocks inline scripts.
(function () {
  var saved;
  try {
    saved = localStorage.getItem("cu-theme");
  } catch (e) {
    saved = null;
  }
  var dark = matchMedia("(prefers-color-scheme: dark)");
  var apply = function () {
    document.documentElement.dataset.theme = saved || (dark.matches ? "dark" : "light");
  };
  apply();
  dark.addEventListener("change", function () {
    try {
      saved = localStorage.getItem("cu-theme");
    } catch (e) {
      saved = null;
    }
    apply();
  });
})();
