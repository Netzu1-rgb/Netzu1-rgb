// Runs before the app (as its own file, so the content security policy needs no inline code).
// apply the saved theme before the first paint (see src/lib/theme.ts)
try {
  var t = localStorage.getItem('{{school.storagePrefix}}-alumnos-theme')
  var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
} catch (e) {}
    
// Chrome can offer the install before the app's code has loaded: keep it for the app.
addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__tvInstall = e })
