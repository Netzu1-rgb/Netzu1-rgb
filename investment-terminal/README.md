# Terminal de inversiones

App personal para seguir inversiones: cartera, cripto, dólar. Sin IA, sin base de datos: corre solo en Vercel.
El plan completo y las fases están en [ARQUITECTURA.md](ARQUITECTURA.md).

## Qué hay

- **Mapa de calor (pantalla principal):** cuadrados con tamaño por capitalización, volumen o tu exposición, y color por
  variación: verde sube, rojo baja, gris quieto, más intenso cuanto más grande el movimiento (escala ajustada al período).
  - Filtro **Mostrar**: todos, los que suben o bajan en el período elegido y, en "Mi cartera", solo los de tendencia positiva (6–10).
  - Universo: cripto (top 50/100/250, sin stablecoins por defecto) o tu cartera agrupada por tipo de activo.
  - Períodos: 1 h, día, semana, mes, año y desde compra (cartera). Trimestre queda deshabilitado hasta tener historial de precios.
  - Al pasar el mouse (o tocar): precio, variaciones, capitalización, volumen y, si lo tenés, cantidad, valor, resultado desde la compra y peso en la cartera. Lo que tenés se marca con borde dorado.
  - Buscador que resalta y apaga el resto. Lo que no tiene cotización no se dibuja y se lista abajo.

- **Entrada con contraseña.** Sin contraseña, las funciones del servidor responden 401 y no gastan los límites de las APIs.
- **Cripto:** top 250 por capitalización, cambios 1 h / 24 h / 7 d / 30 d / 1 año, capitalización total y dominancia BTC/ETH (CoinGecko).
- **Dólar:** MEP, CCL, oficial, blue, mayorista, cripto, tarjeta (DolarApi) y oficial del BCRA.
- **USD / ARS:** todo se guarda en la moneda original; el botón cambia cómo se ve, con el dólar elegido (MEP por defecto), su valor y su hora a la vista.
- **Cartera:** compras y ventas de cualquier activo, varias carteras y brokers, costo FIFO, resultado realizado y no realizado.
  - Columna **Tendencia** (puntaje 1–10 de la ficha) y filtro: tendencia positiva (6–10), neutra (4–5), negativa (1–3), en ganancia, en pérdida.
  - Las operaciones en pesos se pasan a dólares con el MEP de ese día (ArgentinaDatos), que se completa solo y se puede corregir.
  - Precios: cripto (CoinGecko); CEDEARs, acciones argentinas y de EE.UU. (data912, **no oficial, con demora no informada**). Los precios en pesos se pasan a dólares con el MEP de hoy.
  - FCI: se elige el fondo de la lista diaria de CAFCI (ArgentinaDatos) y se valoriza con su cuotaparte de cierre.
  - Bonos y "otros" todavía no tienen fuente: dicen "sin cotización" y **no suman** al valor. Nunca se inventa un precio.
  - Al cargar un ticker, el formulario comprueba si existe en la lista de precios de ese tipo de activo.
  - Se guarda en este navegador. **Exportar archivo** hace una copia; **Importar archivo** la recupera en otro navegador o equipo.
- **Aportes:** agrupás activos en temas (por ejemplo, "IA y chips") con un peso máximo; con tu aporte mensual en pesos (pasado a dólares con el MEP de hoy) dice cuánto puede recibir cada tema este mes sin pasarse del tope y, si ya está pasado, en cuántos meses vuelve con aportes afuera. Supone precios constantes y no elige qué comprar. El plan viaja en el archivo exportado.
- **Ficha de cada activo** (clic en un cuadro del mapa, en la cartera, en Aportes o en Cripto): gráfico de un año en dólares, rendimiento a 1/3/6/12 meses, peor caída del año, volatilidad anual, puntaje "Cómo viene" del 1 al 10 (seis controles de tendencia, cada uno visible) y "Riesgo" del 1 al 10 (por volatilidad), el rango de un año "normal" (±1 desvío; no es pronóstico) y una descripción de Wikipedia o CoinGecko. Los CEDEARs usan el historial de su acción en EE.UU.; las acciones argentinas, pesos ÷ MEP de cada día, con ajuste de splits detectados (se informa). Con menos de 200 ruedas (por ejemplo, una salida a bolsa reciente) no da puntaje.
- Cada número lleva fuente, fecha del dato y si es en vivo, con demora o de cierre.

## Variables en Vercel

| Variable | Obligatoria | Qué es |
|---|---|---|
| `APP_PASSWORD` | sí | La contraseña para entrar (12 caracteres o más). La elegís vos. |
| `SESSION_SECRET` | sí | 32 caracteres o más, aleatorio (`openssl rand -base64 48`). Si se cambia, se cierran todas las sesiones. |
| `COINGECKO_API_KEY` | no | Clave gratis "Demo" de CoinGecko. Sin ella funciona con el límite público, más bajo. |
| `PORTFOLIO_JSON` | no | Cartera inicial (el JSON exportado). Un navegador sin datos guardados arranca con ella, así un celular nuevo ya la muestra. Es una copia de arranque: los cambios hechos en la app quedan en ese navegador. |

## Desarrollo

```bash
npm install
APP_PASSWORD=una-clave-local-larga SESSION_SECRET=$(openssl rand -base64 48) npm run dev
npm test          # cálculos de cartera, sesión, adaptadores (con respuestas reales guardadas)
npm run e2e       # navegador real contra las fuentes reales: login, cripto, dólar, cartera, exportar/importar, celular
npm run build
```

`api/` son las funciones de Vercel (`api/_lib` no se publica como endpoint). En `npm run dev` las sirve Vite.

## Fuentes y límites

| Fuente | Para qué | Límite | Cache |
|---|---|---|---|
| CoinGecko | cripto | Demo: 10.000/mes, ~30/min | 60 s (mercado), 120 s (global) |
| DolarApi | dólares de mercado | sin publicar | 120 s |
| BCRA (API oficial) | dólar oficial | sin publicar | 30 min |
| ArgentinaDatos | MEP histórico por día | sin publicar | 6 h |
| data912 | CEDEARs, acciones AR y EE.UU. | sin publicar (no oficial) | 60 s |
| ArgentinaDatos (CAFCI) | cuotaparte de FCI | sin publicar | 1 h (lista: 6 h) |
| data912 (historial) | cierres diarios para la ficha | sin publicar (no oficial) | 3 h |
| Wikidata + Wikipedia | descripción (empresa buscada por su ticker en su bolsa; si no, por nombre y se avisa) | uso razonable | 7 días |
| Binance (data-api.binance.vision) | qué cripto se compran en Binance y su par (BTC/USDT) | público | 6 h |

Con la app abierta, cripto se refresca cada 90 s y el dólar cada 5 min, solo con la pestaña visible.

## Seguridad

- La cartera **no pasa por el servidor**: está en el navegador y en los archivos que exportes.
- La cookie de sesión es `HttpOnly`, `Secure`, `SameSite=Strict`, firmada con HMAC-SHA256, y dura 14 días.
- Un intento con contraseña incorrecta tarda 0,8 s, para frenar los intentos en masa (sin base no hay bloqueo por cantidad de intentos).
- Las respuestas de mercado se cachean en la CDN. Quien conozca una URL ya cacheada puede ver ese dato público de mercado, pero no puede generar consultas nuevas a las fuentes.
- CSP estricta, `noindex`, y sin dependencias de terceros en el navegador.
