# Investment Intelligence Terminal — Plan técnico

Estado: **aprobado el 3/12/2026 en su versión solo Vercel, sin base de datos** (ver §0). Fase 1 hecha. Plan de aportes con topes por tema y ficha de cada activo con volatilidad y puntajes 1–10 (pedidos el 3/12/2026). Mapa de calor adelantado de la fase 3 (cripto y cartera; acciones/CEDEARs cuando se apruebe su fuente).

## 0. Cambio aprobado: solo Vercel, sin base de datos

Lo que estaba pensado para Supabase se reemplaza así:

| Antes (Supabase) | Ahora (solo Vercel) |
|---|---|
| Cartera en Postgres con login | Cartera en el navegador (`localStorage`) + **exportar/importar archivo JSON** |
| Ingesta programada (pg_cron) y tablas de precios | Las funciones de Vercel consultan la fuente al pedirla; cache en memoria + CDN (`s-maxage`) |
| Login de Supabase | Una contraseña (`APP_PASSWORD`) y cookie firmada (`SESSION_SECRET`) |
| Alertas con la app cerrada | **No hay**: sin base y con un cron por día en Vercel Hobby, solo con la app abierta (fase 8) |
| Historial propio (sentimiento, precios guardados) | **No hay**: solo lo que la fuente devuelve en el momento |
| Heatmap EE.UU. con cotizaciones propias | Heatmap con los precios de los CEDEARs (una sola consulta), convertidos con el CCL implícito: **con demora** |

Riesgo aceptado: la cartera vive en un navegador. Si se borran los datos del sitio y no hay archivo exportado, se pierde.
La app muestra la fecha de la última copia y avisa si pasó más de una semana.

Las secciones de abajo que hablan de Supabase quedan como referencia por si más adelante se suma una base. Investigado el 3 de diciembre de 2026; los límites de las APIs gratuitas
cambian seguido, por eso la fase 1 los vuelve a comprobar con claves reales antes de construir encima.

## 1. Decisiones de base

| Tema | Decisión | Por qué |
|---|---|---|
| IA | **Ninguna.** Puntajes, señales y sentimiento salen de fórmulas y diccionarios fijos, visibles en la app | Pedido explícito; además es más auditable |
| REA (`morluto/rea`) | **No se usa** | Es una herramienta de ingeniería inversa para agentes de IA; no tiene nada financiero (ver respuesta anterior) |
| Stack | React + TypeScript + Vite + Tailwind (front), Supabase (Postgres, Edge Functions, pg_cron), Vercel | El mismo de Truevento: ya está probado y sabés publicarlo |
| Costo | Planes gratis (uso personal, no comercial) | Límite real: Supabase gratis = 500 MB de base, 2 proyectos, se pausa a los 7 días sin uso (no pasa si el cron corre todos los días) |
| Gráficos de velas | TradingView **Lightweight Charts** (Apache-2.0) | Libre; exige mostrar el aviso y link a TradingView (opción `attributionLogo`) |
| Heatmap | Treemap propio con `d3-hierarchy` (ISC) | No se copia el de TradingView: se programa uno propio |
| Usuarios | Uno solo (vos), con login de Supabase y RLS | Datos de cartera son privados aunque la app sea personal |

## 2. Fuentes de datos (verificadas)

Cada dato se guarda con `source`, `fetched_at`, `currency` y `freshness` (`realtime` / `delayed_Nmin` / `close`).
Si una fuente no responde, la app muestra **el último dato con su fecha**, nunca uno inventado.

| Necesidad | Fuente | Costo / límite | Frescura | Riesgo |
|---|---|---|---|---|
| Cripto (precio, cap., volumen, dominancia BTC) | CoinGecko API Demo | Gratis, 10.000 llamadas/mes, ~30/min | Casi en vivo (cache 1–5 min) | Pide atribución |
| Cripto velas y tiempo real | Binance API pública (sin clave) | Gratis | En vivo | Solo pares listados en Binance |
| Acciones y ETFs de EE.UU. (precio) | Finnhub (gratis, uso personal) | ~60 llamadas/min | Cotización en vivo/demorada **a confirmar** | Las velas históricas son pagas en Finnhub |
| Historia diaria EE.UU. | Twelve Data Basic | 800 créditos/día, 8/min | Cierre | Alcanza para ~300–400 tickers con historia + actualización diaria |
| Fundamentals EE.UU. (balances, ingresos, deuda, FCF, acciones en circulación) | **SEC EDGAR** `data.sec.gov/api/xbrl/companyfacts` | Gratis, oficial, ~10 req/s | Por trimestre (10-Q/10-K) | Solo empresas que reportan en la SEC; las extranjeras con 20-F quedan incompletas |
| Acciones argentinas y CEDEARs | **IOL API** (si tenés o abrís cuenta en IOL) | 25.000 llamadas/mes incluidas, requiere habilitación | En vivo | Ver §6: el token se pide con usuario y clave |
| Acciones argentinas y CEDEARs (alternativa sin cuenta) | data912.com | Gratis, sin clave | **No es en vivo** (cache ~2 h; el sitio la define "educativa") | No oficial: puede cambiar o cerrar |
| Ratios de CEDEAR | Planilla oficial de BYMA + avisos de Comafi | Gratis | Cuando cambia | Se carga a mano/semiautomático; un ratio viejo rompe el cálculo |
| Dólar MEP / CCL / oficial | dolarapi.com (MEP, CCL) y **API del BCRA** (oficial, sin clave) | Gratis | Varias veces por día / diario | dolarapi no es oficial |
| FCI argentinos | **ArgentinaDatos** (`/v1/finanzas/fci/{categoría}/{fecha|ultimo}`), datos de CAFCI | Gratis | Diario (cierre) | Trae fondo, fecha, cuotaparte (vcp), patrimonio, horizonte. **No** trae sociedad gerente, composición, riesgo ni plazo de rescate |
| Inflación (rendimiento real) | INDEC vía API de series de datos.gob.ar | Gratis, oficial | Mensual | El IPC sale ~2 semanas después del mes |
| Noticias EE.UU. | Finnhub `company-news` | Gratis, último año | Minutos | Solo empresas de Norteamérica |
| Noticias argentinas | RSS de medios (Ámbito, Cronista, etc.) | Gratis | Minutos | Fase 6 verifica qué medios tienen RSS vigente |

### Lo que NO se puede conseguir gratis y bien (te lo digo ahora para no prometerlo)

1. **Tiempo real del mercado argentino sin cuenta en un broker con API.** BYMA vende datos con 20 min de demora desde
   ~USD 30/mes; en vivo es más caro y pide homologación. Sin IOL, el panel argentino se marca *demorado* o *cierre*.
2. **Estimaciones de analistas** (precio objetivo, consenso). No encontré una fuente gratis confiable. Hasta que haya
   una, el módulo muestra solo datos históricos y cálculos propios, y esa sección queda vacía con el motivo.
3. **Reddit.** Desde noviembre de 2025 las apps nuevas necesitan aprobación manual (Responsible Builder Policy) y hay
   rechazos. Se pide el acceso; si no lo dan, ese módulo no existe. **No se hace scraping** de Reddit ni de foros.
4. **Foros argentinos** (Rava, etc.): sin API; leerlos sería scraping contra sus términos. Fuera.
5. **"Moat" (ventaja competitiva).** No se calcula con números sin IA. Será un campo **tuyo** (opinión), marcado así,
   que no entra al puntaje automático.
6. **Fundamentals de empresas argentinas.** La CNV publica balances en PDF, sin API. Fase posterior y parcial.
7. **Composición y riesgo de cada FCI.** Están en la ficha de CAFCI (sin API documentada). Se completan a mano por fondo
   o se dejan vacíos con "sin dato".

## 3. Brokers (solo lectura, la app nunca opera)

| Broker | API pública | Cómo se integra |
|---|---|---|
| **Balanz** | No encontré | Importación de CSV/Excel del extracto (fase 7 define el formato con un archivo tuyo real) o carga manual |
| **ARQ** (ex DolarApp, custodia Alpaca Securities) | No encontré | CSV/manual |
| **IOL** | Sí, oficial (REST + WebSocket, OAuth2) | Lectura de cartera y movimientos; ver §6 |
| **PPI** | Hay conectores de terceros; no confirmé API pública | Pendiente de verificar en fase 7 |
| **Cocos** | No (los clientes que existen son no oficiales, por ingeniería inversa) | CSV/manual |
| Exchanges cripto (Binance, etc.) | Sí, con **clave de solo lectura** | La clave se crea sin permiso de retiro ni trading |

**Nunca se piden contraseñas de broker en la app.**

## 4. Arquitectura

```
Navegador (React)                     Supabase
┌──────────────────────┐   HTTPS    ┌───────────────────────────────────────────┐
│ Heatmap · Gráficos   │──────────▶│ Postgres (RLS)                              │
│ Radar · Cartera      │  solo lee  │  assets, prices_daily, quotes_latest,       │
│ FCI · Cripto · Alerts│◀──────────│  fundamentals, fx_rates, fci_daily,          │
└──────────────────────┘            │  news, sentiment, portfolios, transactions, │
                                    │  alerts, alert_events, fetch_log            │
                                    │                                             │
                                    │ pg_cron ──▶ Edge Functions (ingesta)        │
                                    │   cada 5–15 min (mercado abierto): cotizaciones
                                    │   diario: cierres, FCI, dólar, fundamentals │
                                    │   cada 30 min: noticias + sentimiento       │
                                    │   tras cada ingesta: evaluar alertas         │
                                    └──────────────┬──────────────────────────────┘
                                                   │ claves de APIs (secretos de Supabase)
                                                   ▼
                     CoinGecko · Binance · Finnhub · Twelve Data · SEC · BCRA · ArgentinaDatos · IOL
```

- **El navegador nunca llama a las APIs externas**: lee de nuestra base. Así las claves no salen del servidor, los
  límites se respetan en un solo lugar y si una API cae se ve el último dato con fecha.
- **Adaptadores**: un módulo por fuente con la misma interfaz (`fetchQuotes`, `fetchHistory`…). Cada uno conoce su
  límite y espera/reintenta con backoff; cada llamada queda en `fetch_log` (fuente, estado, duración, error).
- **Cache**: `quotes_latest` (última cotización por activo) + `prices_daily` (historia). Los indicadores técnicos se
  calculan en el navegador sobre esa historia.
- **Espacio (500 MB gratis)**: ~1.500 activos × 5 años de velas diarias ≈ 1,9 M filas ≈ 200–250 MB con índices. Entra,
  pero sin intradía guardado. El intradía se pide en vivo y no se almacena.
- **Vercel Hobby** solo sirve el front. Los crons van en Supabase (en Hobby, Vercel limita los crons a uno por día).

## 5. Cálculos (sin IA, todo visible)

- **Moneda**: todo se guarda en la moneda original. USD por defecto; el botón USD/ARS convierte con el dólar elegido
  (**MEP** por defecto; CCL u oficial BCRA a elección) y muestra cuál, su valor y su fecha.
- **CEDEAR**: valor en USD = precio ARS × ratio ÷ dólar; además se muestra el **CCL implícito** (precio ARS × ratio ÷
  precio del subyacente) para ver si está caro o barato contra el dólar.
- **Técnico**: RSI(14), MACD(12,26,9), EMA 20/50/200, SMA 50/200, volatilidad (desvío anualizado), máximos/mínimos 52
  semanas, soportes/resistencias por pivotes, tendencia por posición vs. medias. Con tests contra valores de referencia.
- **Radar (0–100)**: suma ponderada de factores con datos reales (valuación: P/E, P/B, PEG, FCF yield vs. su propia
  historia y su sector; calidad: ROE, ROIC, márgenes; solidez: deuda/patrimonio, cobertura; crecimiento: ingresos y
  ganancias 3–5 años; dividendos). Cada factor muestra su valor, su peso y su fuente. **Si falta un factor, se excluye y
  se informa la cobertura** ("puntaje sobre el 60 % de los datos"). Una caída de precio sola **nunca** sube el
  puntaje: solo cuenta si los fundamentals siguen sanos. Clases: Muy interesante / Interesante / Neutral /
  Sobrevalorada / Riesgo elevado.
- **Valor justo**: cálculos propios (DCF simple de FCF y Graham), con los supuestos a la vista y un rango, no un número.
  Rotulados **"cálculo propio"**, separados de "dato histórico" y de "estimación de analistas" (§2).
- **Sentimiento**: diccionario de palabras (VADER, MIT, para inglés general; Loughran-McDonald, gratis solo para uso
  no comercial, para lenguaje financiero). Para español no hay un diccionario financiero libre y bueno: se arma una
  lista propia corta y se marca como **baja confianza**. Cada noticia muestra fuente, fecha, link y su puntaje.
- **Cartera**: capital invertido, valor actual, resultado realizado (FIFO) y no realizado, rendimiento %, dividendos,
  distribución por sector/moneda/broker, **XIRR**. Varias carteras y brokers.
- **FCI**: rendimiento diario/mensual/anual/acumulado desde la cuotaparte; nominal en ARS, **real** (descontando IPC) y
  **dolarizado** (contra MEP). Comparación contra fondos de la misma categoría.

## 6. Seguridad

- RLS en todas las tablas; tu cartera solo la ve tu usuario.
- Claves de APIs como secretos de Supabase; nunca en el repo ni en el navegador.
- **IOL**: su API obtiene el token con usuario y contraseña de IOL. Eso choca con "nunca pedir contraseñas". Opción
  que propongo: la contraseña **no** se carga en la app; va como secreto del servidor (lo cargás vos en Supabase) y solo
  se usa para leer. Si no te parece aceptable, IOL se trata como Balanz (CSV). **Decisión tuya.**
- Claves de exchanges cripto: solo lectura, sin retiro. La app lo verifica y rechaza claves con permisos de más.
- Este repo es **público**: el código de la terminal no tiene datos, pero conviene pasarlo a privado (ya te lo recomendé).

## 7. Fases (cada una cierra con tests y documentación)

| Fase | Entrega | Prueba de cierre |
|---|---|---|
| 1 | Proyecto, base de datos, login, adaptadores CoinGecko/Binance/BCRA/dolarapi, `fetch_log`, verificación de límites reales | Ingesta corre sola 48 h sin errores; tests de adaptadores |
| 2 | Cartera: carga manual, carteras/brokers, P/L, XIRR, USD/ARS | Tests contra planilla calculada a mano |
| 3 | **Heatmap** (cartera + cripto + EE.UU. + CEDEARs), períodos, tamaño por cap./exposición/volumen, filtros | Revisión visual y de datos contra fuente |
| 4 | Gráfico + indicadores técnicos, temporalidades | Tests de indicadores con valores de referencia |
| 5 | Fundamentals (SEC), radar y valor justo | Tests de cada factor con un balance real |
| 6 | Noticias + sentimiento por diccionario; Reddit solo si aprueban el acceso | Muestra manual de 50 noticias: puntaje vs. lectura humana |
| 7 | FCI completo; importación CSV de Balanz/ARQ; IOL (según decisión §6) | Import de un extracto real tuyo |
| 8 | Alertas (precio, RSI, cruces, resultados, sentimiento) con push al celular; pulido, docs finales | Alertas disparadas en entorno de prueba |

## 8. Lo que necesito que decidas

1. ¿Aprobás este stack y estas fuentes?
2. ¿Tenés cuenta en **IOL** (o la abrirías)? Es la única forma gratis de tener mercado argentino en vivo.
3. IOL con contraseña como secreto del servidor: ¿sí o no? (§6)
4. ¿Qué querés en el heatmap de EE.UU.: S&P 500 completo (~500 tickers) o solo los que tienen CEDEAR (~300)? Con el
   plan gratis, los ~300 CEDEARs entran cómodos; el S&P 500 completo queda justo.
5. Un extracto real de Balanz (CSV/Excel, se puede tapar el número de cuenta) para la fase 7.
