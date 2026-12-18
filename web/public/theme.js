// Runs before first paint (no inline script: CSP is script-src 'self'). Mirrors ThemeProvider's storage key.
try {
  var t = localStorage.getItem("theme")
  var dark = t === "dark" || ((t === "system" || !t) && matchMedia("(prefers-color-scheme: dark)").matches)
  document.documentElement.classList.add(dark ? "dark" : "light")
  // A picked theme wins over the system's for the browser's own bars too.
  if (t === "dark" || t === "light")
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.content = dark ? "#0a0a0a" : "#ffffff" })
} catch (e) {}
