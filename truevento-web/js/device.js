// The "Truevento App" section of the website: which phone this is, and one button to install the
// app on it (iPhone by iOS version and browser, Android, a computer gets a QR code, and inside another
// app's browser a note to open Safari). es / pt / en, following the page's language buttons.
(function () {
  const APP = 'app.truevento.com'
  const ICON = 'assets/app-icon.png'
  const DEV = {"es":{"mine":"Tu celular","detected":"Detectamos","names":{"ios26":"iPhone · iOS 26","ios18":"iPhone · iOS 18 o anterior","chrome":"iPhone · Chrome","android":"Android"},"iosBtn":"Instalar en mi iPhone","iosSub":"La app te muestra dónde tocar","andBtn":"Instalar con un toque","andSub":"La app se abre lista para instalar","steps":"Ver el paso a paso","notMine":"¿No es tu celular? Elígelo abajo.","inAppTitle":"Abre esta página en tu navegador","deskTitle":"Escanea con la cámara de tu celular","deskText":"Se abre la app en tu celular con la guía para instalarla según tu modelo."},"pt":{"mine":"Seu celular","detected":"Detectamos","names":{"ios26":"iPhone · iOS 26","ios18":"iPhone · iOS 18 ou anterior","chrome":"iPhone · Chrome","android":"Android"},"iosBtn":"Instalar no meu iPhone","iosSub":"O app mostra onde tocar","andBtn":"Instalar com um toque","andSub":"O app abre pronto para instalar","steps":"Ver o passo a passo","notMine":"Não é o seu celular? Escolha abaixo.","inAppTitle":"Abra esta página no seu navegador","deskTitle":"Escaneie com a câmera do seu celular","deskText":"O app abre no seu celular com o guia para instalar de acordo com o seu modelo."},"en":{"mine":"Your phone","detected":"We detected","names":{"ios26":"iPhone · iOS 26","ios18":"iPhone · iOS 18 or older","chrome":"iPhone · Chrome","android":"Android"},"iosBtn":"Install on my iPhone","iosSub":"The app shows you where to tap","andBtn":"Install with one tap","andSub":"The app opens ready to install","steps":"See the step by step","notMine":"Not your phone? Choose it below.","inAppTitle":"Open this page in your browser","deskTitle":"Scan with your phone’s camera","deskText":"The app opens on your phone with the install guide for your model."}}
  const QR = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 31 31\" shape-rendering=\"crispEdges\"><path fill=\"#ffffff\" d=\"M0 0h31v31H0z\"/><path stroke=\"#0f172a\" d=\"M1 1.5h7m3 0h2m2 0h1m3 0h3m1 0h7M1 2.5h1m5 0h1m3 0h1m4 0h4m3 0h1m5 0h1M1 3.5h1m1 0h3m1 0h1m1 0h1m3 0h1m1 0h3m2 0h2m1 0h1m1 0h3m1 0h1M1 4.5h1m1 0h3m1 0h1m1 0h3m5 0h2m1 0h1m2 0h1m1 0h3m1 0h1M1 5.5h1m1 0h3m1 0h1m1 0h1m2 0h1m1 0h1m3 0h3m2 0h1m1 0h3m1 0h1M1 6.5h1m5 0h1m1 0h3m1 0h4m1 0h1m2 0h1m1 0h1m5 0h1M1 7.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M9 8.5h4m1 0h1m5 0h2M1 9.5h1m1 0h5m2 0h1m4 0h4m1 0h1m2 0h5M1 10.5h1m1 0h1m6 0h1m1 0h1m4 0h5m1 0h3m3 0h1M1 11.5h3m2 0h3m4 0h1m2 0h2M3 12.5h2m1 0h1m1 0h2m1 0h2m2 0h2m4 0h2m1 0h1m1 0h1m1 0h1M2 13.5h1m1 0h2m1 0h1m1 0h2m5 0h1m1 0h2m1 0h1m4 0h2M4 14.5h1m3 0h1m1 0h2m2 0h2m1 0h5m1 0h1m1 0h1m3 0h1M1 15.5h2m3 0h3m1 0h2m1 0h4m1 0h1m3 0h1m2 0h3M6 16.5h1m1 0h5m1 0h1m1 0h2m2 0h4m1 0h1m2 0h1M1 17.5h2m2 0h4m1 0h4m1 0h1m2 0h3m3 0h1m1 0h2M1 18.5h2m1 0h3m2 0h3m1 0h1m3 0h2m1 0h2m1 0h3m1 0h1m1 0h1M1 19.5h1m1 0h6m1 0h1m1 0h1m3 0h3m2 0h1m3 0h1m1 0h1M1 20.5h1m1 0h3m5 0h1m1 0h1m1 0h2m4 0h1m3 0h1m2 0h1M1 21.5h1m1 0h1m2 0h3m1 0h2m1 0h1m2 0h1m1 0h1m2 0h5m1 0h3M9 22.5h1m1 0h5m1 0h3m1 0h1m3 0h5M1 23.5h7m2 0h2m1 0h4m2 0h3m1 0h1m1 0h3M1 24.5h1m5 0h1m1 0h1m1 0h1m2 0h1m1 0h2m2 0h2m3 0h1M1 25.5h1m1 0h3m1 0h1m1 0h1m5 0h4m2 0h5m1 0h1M1 26.5h1m1 0h3m1 0h1m1 0h4m1 0h1m2 0h3m1 0h1m2 0h1m1 0h4M1 27.5h1m1 0h3m1 0h1m1 0h5m1 0h4m1 0h1m1 0h7M1 28.5h1m5 0h1m3 0h1m7 0h3m2 0h3m1 0h1M1 29.5h7m1 0h6m1 0h3m1 0h1m4 0h1m1 0h1\"/></svg>"
  const IN_APP_TEXT = {"es": "Estás viendo la página dentro de otra app (Google, Instagram, WhatsApp…): desde ahí no se puede instalar. Toca ••• o el botón de compartir y elige “Abrir en Safari”.", "pt": "Você está vendo a página dentro de outro app (Google, Instagram, WhatsApp…): ali não dá para instalar. Toque em ••• ou no botão de compartilhar e escolha “Abrir no Safari”.", "en": "You are viewing the page inside another app (Google, Instagram, WhatsApp…): you can’t install from there. Tap ••• or the share button and choose “Open in Safari”."}
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const lang = () => (DEV[window.currentLang] ? window.currentLang : 'es')
  // iPhone: Safari on iOS 26 (small bar with •••), Safari on iOS 18 or older (buttons at the
  // bottom) or Chrome. Safari says its version in "Version/26"; Chrome on iPhone says "CriOS".
  const UA = navigator.userAgent || ''
  const IS_IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  // inside another app's browser (Google, Instagram, WhatsApp…): no "Safari/" in it, and it can't install
  const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Line\/|GSA\/|LinkedInApp|musical_ly|BytedanceWebview|Snapchat|Twitter for/.test(UA) || (IS_IOS && !/Safari\//.test(UA) && !/CriOS|FxiOS|EdgiOS/.test(UA))
  function detectIos() {
    if (/CriOS|FxiOS|EdgiOS/.test(UA)) return 'chrome' // Chrome, Firefox or Edge: share button in their own bar
    // Safari says its real version ("Version/26"); iOS 26 itself reports a frozen "OS 18_6"
    const v = Number((UA.match(/Version\/(\d+)/) || [])[1] || 0)
    if (v) return v >= 26 ? 'ios26' : 'ios18'
    const [, major, minor] = UA.match(/OS (\d+)_(\d+)/) || []
    return Number(major) > 18 || (Number(major) === 18 && Number(minor) >= 6) || !major ? 'ios26' : 'ios18'
  }
  const detectedV = IS_IOS ? detectIos() : null
  const IS_ANDROID = /android/i.test(UA)
  // an iPad says it is a Mac (touch screen tells it apart): name it as an iPad
  const pad = (s) => (IS_IOS && !/iPhone|iPod/.test(UA) ? s.replace('iPhone', 'iPad') : s)
  const IOS_BROWSER = /FxiOS/.test(UA) ? 'Firefox' : /EdgiOS/.test(UA) ? 'Edge' : 'Chrome'
  const device = IN_APP && (IS_IOS || IS_ANDROID) ? 'inapp' : IS_IOS ? detectedV : IS_ANDROID ? 'android' : 'desktop'

  function renderDevice() {
    const box = document.querySelector('[data-tm="device"]')
    if (!box) return
    const d = DEV[lang()]
    const mineOs = IS_IOS ? 'ios' : IS_ANDROID ? 'android' : null
    document.querySelectorAll('#app .os-btn').forEach((b) => {
      b.classList.toggle('is-mine', b.dataset.tmOs === mineOs)
      b.querySelector('.os-mine')?.remove()
      if (b.dataset.tmOs === mineOs) b.insertAdjacentHTML('beforeend', `<span class="os-mine">${esc(d.mine)}</span>`)
    })
    const go = `https://${APP}/?instalar=1`
    let html
    if (device === 'inapp') {
      html = `<div class="dev-warn"><b>${esc(d.inAppTitle)}</b><p>${esc(IN_APP_TEXT[lang()])}</p></div>`
    } else if (device === 'desktop') {
      html = `<div class="dev-desk"><div class="dev-qr">${QR}</div><div><b>${esc(d.deskTitle)}</b><p>${esc(d.deskText)}</p><a href="https://${APP}" target="_blank" rel="noopener">${APP}</a></div></div>`
    } else {
      const and = device === 'android'
      html = `<p class="dev-seen"><span class="dev-dot"></span><span>${esc(d.detected)}: <b>${esc(pad(d.names[device].replace('Chrome', IOS_BROWSER)))}</b></span></p>
        <a class="dev-go" href="${go}" target="_blank" rel="noopener"><img src="${ICON}" alt=""><span><strong>${esc(and ? d.andBtn : pad(d.iosBtn))}</strong><small>${esc(and ? d.andSub : d.iosSub)}</small></span><span class="dev-arrow" aria-hidden="true">→</span></a>
        <p class="dev-more"><a href="https://${APP}/instalar" target="_blank" rel="noopener">${esc(d.steps)}</a></p>`
    }
    box.innerHTML = html
    box.hidden = false
  }

  // follow the page's language buttons
  const original = window.setLanguage
  if (typeof original === 'function') window.setLanguage = function (l) { original(l); renderDevice() }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderDevice)
  else renderDevice()
})()
