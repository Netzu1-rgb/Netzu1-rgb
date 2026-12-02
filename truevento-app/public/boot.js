// Runs before the app (as its own file, so the content security policy needs no inline code).
// apply the saved theme before the first paint (see src/lib/theme.ts)
try {
  var t = localStorage.getItem('{{school.storagePrefix}}-theme')
  var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
} catch (e) {}
