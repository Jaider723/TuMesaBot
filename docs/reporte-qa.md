# Reporte de QA, Seguridad y Pruebas de Carga — Tu Mesa Bot

**Responsable:** Agente 3 — Ingeniero de QA, Seguridad y Documentación  
**Artefactos de prueba:**
- [`tests/carga-50-usuarios.yml`](../tests/carga-50-usuarios.yml)
- [`tests/artillery-processor.js`](../tests/artillery-processor.js)
- [`tests/verificar-seguridad.js`](../tests/verificar-seguridad.js)

---

## 1. Resumen de Auditoría Estática (Solo Lectura)

| Área / Requisito | Evidencia en código fuente | Estado |
| :--- | :--- | :--- |
| **Aislamiento QR y sesión (`RNF-05`)** | `src/routes/viewsRoutes.js` (`GET /mesa/:numero`, `GET /chat`) establece `Cache-Control: no-store`, valida tokens con `crypto.timingSafeEqual` sobre hash SHA-256 (`src/services/mesaService.js`), emite cookie firmada `HttpOnly` (`mesa_session`) y responde `403` con `public/error-sesion.html` ante cualquier alteración o ausencia de token/cookie. | Auditado |
| **Rutas API Cliente (`RNF-05`)** | `src/routes/publicApiRoutes.js` aplica `requireMesaSession` (`src/middlewares/mesaAuth.js`), leyendo la mesa únicamente desde `req.signedCookies.mesa_session` y revalidando `activa = TRUE` y `sesion_version` en PostgreSQL. | Auditado |
| **Rutas Staff (`/cocina`, `/admin`)** | `src/middlewares/staffAuth.js` protege `/api/cocina/*` y `/api/admin/*` con cookies firmadas `HttpOnly` y retorna `401 Unauthorized` si no hay sesión válida. | Auditado |
| **Cálculo de costos y tiempo estimado** | `src/services/pedidoService.js` (`crearPedido`, `calcularResumenDesdeProductos`) consulta precios vigentes en BD dentro de una transacción (`BEGIN` / `COMMIT`) y asigna `tiempo_estimado` usando el **máximo** de `tiempo_preparacion` entre los ítems (nunca la suma). | Auditado |
| **Borrado lógico y esquema** | `src/services/mesaService.js` (`desactivarMesa`) aplica `activa = FALSE`; `src/routes/adminApiRoutes.js` expone desactivación lógica en `DELETE /api/admin/productos/:id` y `DELETE /api/admin/mesas/:id`. `src/db/schema.sql` define los índices `idx_pedidos_estado`, `idx_productos_activo` e `idx_alertas_atendida`. | Auditado |
| **Procesamiento NLP del bot** | `src/services/botService.js` opera sin estado en RAM y resuelve de forma inequívoca `"Quiero 2 hamburguesas artesanales sin cebolla y 1 limonada de coco con poco hielo"` contra el catálogo semilla de `src/db/resetDb.js`. | Auditado |

---

## 2. Preparación Previa a las Pruebas

### 2.1. Cómo obtener `MESA_TOKEN` de la Mesa 1 desde `/admin` (sin subirlo a Git)

1. Inicia sesión en el panel administrativo (`/admin` en local o `https://TU-APP.onrender.com/admin` en Render) usando tu `ADMIN_PASSWORD`.
2. Abre la pestaña **Mesas y QRs**.
3. Ubica la tarjeta **Mesa #1** y haz clic derecho (o abre) el botón **Probar enlace ↗**.
4. La URL tendrá el formato:
   ```text
   https://TU-DOMINIO/mesa/1?token=TOKEN_HEX_DE_64_CARACTERES
   ```
5. Copia **únicamente** el valor que sigue a `?token=` y guárdalo de forma temporal en una variable de entorno de tu terminal (`MESA_TOKEN`). **Nunca** escribas este token en archivos del repositorio ni lo subas a Git.

### 2.2. Recordatorio obligatorio antes de probar contra Render (Free Tier)

> ⚠️ **Evitar *cold start* en Render:** El plan gratuito suspende la instancia tras inactividad. **Al menos 3 minutos antes** de lanzar `verificar-seguridad.js` o `artillery`, abre en el navegador o consulta `/api/health` (o `/cocina`) hasta recibir:
> ```json
> {"status":"ok","db":"connected"}
> ```
> Esto garantiza que tanto Node.js como el pool de PostgreSQL (Neon) estén activos y el percentil `p95` refleje el rendimiento real de operación.

---

## 3. Ejecución de Pruebas de Seguridad (`RNF-05`)

El script [`tests/verificar-seguridad.js`](../tests/verificar-seguridad.js) usa `fetch` nativo de Node.js (cero dependencias adicionales) y verifica de forma determinística todos los casos negativos y positivos de aislamiento de sesión.

### 3.1. Entorno Local (`http://localhost:3000`)

Asegúrate de tener el servidor corriendo (`npm start` o `npm run dev`).

**PowerShell (Windows):**
```powershell
$env:TARGET_URL = "http://localhost:3000"
$env:MESA_NUMERO = "1"
$env:MESA_TOKEN = "PEGA_AQUI_EL_TOKEN_DE_MESA_1"
node tests/verificar-seguridad.js
```

**Bash (Linux / macOS / Git Bash):**
```bash
TARGET_URL="http://localhost:3000" \
MESA_NUMERO="1" \
MESA_TOKEN="PEGA_AQUI_EL_TOKEN_DE_MESA_1" \
node tests/verificar-seguridad.js
```

*(Si omites `MESA_TOKEN`, el script ejecutará igualmente los 7 casos negativos sin token y marcará con `[SKIP]` las pruebas dependientes de token real).*

### 3.2. Entorno Producción en Render

**PowerShell (Windows):**
```powershell
$env:TARGET_URL = "https://TU-APP.onrender.com"
$env:MESA_NUMERO = "1"
$env:MESA_TOKEN = "PEGA_AQUI_EL_TOKEN_DE_MESA_1_EN_RENDER"
node tests/verificar-seguridad.js
```

**Bash (Linux / macOS / Git Bash):**
```bash
TARGET_URL="https://TU-APP.onrender.com" \
MESA_NUMERO="1" \
MESA_TOKEN="PEGA_AQUI_EL_TOKEN_DE_MESA_1_EN_RENDER" \
node tests/verificar-seguridad.js
```

---

## 4. Ejecución de Prueba de Carga de 50 Usuarios (`RNF-02` y `RNF-04`)

La prueba [`tests/carga-50-usuarios.yml`](../tests/carga-50-usuarios.yml) simula **50 usuarios concurrentes** (`arrivalCount: 50` en una ventana de 10 segundos):
- **90% (Escenario Comensal):** `GET /mesa/:numero?token=...` (sigue `302 -> /chat` preservando la cookie `mesa_session`) → `GET /api/cliente/sesion` → `POST /api/cliente/bot/mensaje` (captura dinámica de `carritoActualizado`) → `POST /api/cliente/pedidos` (`201 Created` verificando costo y `tiempo_estimado = max`).
- **10% (Escenario Seguridad `RNF-05`):** `GET /mesa/99?token=token_falso` (`403`) → `GET /chat` sin cookie (`403`).

### 4.1. Entorno Local (`http://localhost:3000`)

**PowerShell (Windows):**
```powershell
$env:MESA_NUMERO = "1"
$env:MESA_TOKEN = "PEGA_AQUI_EL_TOKEN_DE_MESA_1"
npx artillery run tests/carga-50-usuarios.yml --output docs/resultado-carga.json
```

> **Nota Windows:** Si PowerShell bloquea `npx.ps1` por política de ejecución, usa `npx.cmd artillery run ...` o `node .\node_modules\artillery\bin\run ...`.

**Bash (Linux / macOS / Git Bash):**
```bash
MESA_NUMERO="1" \
MESA_TOKEN="PEGA_AQUI_EL_TOKEN_DE_MESA_1" \
npx artillery run tests/carga-50-usuarios.yml --output docs/resultado-carga.json
```

### 4.2. Entorno Producción en Render (`--target`)

> ⚠️ Recuerda haber despertado Render 3 minutos antes (ver sección 2.2) y usar el `MESA_TOKEN` correspondiente a la base de datos de producción.

**PowerShell (Windows):**
```powershell
$env:MESA_NUMERO = "1"
$env:MESA_TOKEN = "PEGA_AQUI_EL_TOKEN_DE_MESA_1_EN_RENDER"
npx artillery run tests/carga-50-usuarios.yml --target https://TU-APP.onrender.com --output docs/resultado-carga-render.json
```

**Bash (Linux / macOS / Git Bash):**
```bash
MESA_NUMERO="1" \
MESA_TOKEN="PEGA_AQUI_EL_TOKEN_DE_MESA_1_EN_RENDER" \
npx artillery run tests/carga-50-usuarios.yml --target https://TU-APP.onrender.com --output docs/resultado-carga-render.json
```

---

## 5. Cómo Interpretar las Métricas Críticas de Artillery

Al finalizar la ejecución, revisa el bloque `Summary report` en consola (o en `docs/resultado-carga.json` bajo `aggregate`):

| Métrica en reporte Artillery | Criterio de aceptación | Qué valida |
| :--- | :--- | :--- |
| `http.response_time` → `p95` | **`< 2000` ms** | **RNF-02 / RNF-04:** El 95% de las respuestas bajo 50 usuarios concurrentes responde por debajo de 2 segundos. |
| `http.response_time` → `p99` | Monitoreo (objetivo `< 2000` ms) | Comportamiento de cola ante picos de transacciones simultáneas en Neon. |
| `http.codes.200` | `> 0` (vistas `/chat`, `/sesion`, `/bot/mensaje`) | Flujo exitoso de comensal y bot NLP. |
| `http.codes.201` | `> 0` (aprox. 40–45 pedidos) | Registro real de pedidos en PostgreSQL (`POST /api/cliente/pedidos`). |
| `http.codes.302` | `> 0` (1 por cada VU del Escenario 1) | Redirección QR segura hacia `/chat` con cookie firmada. |
| `http.codes.403` | Exactamente `2` por cada VU del Escenario 2 | **RNF-05:** Rechazo de acceso indebido en `/mesa/99?token=token_falso` y `/chat` sin cookie. |
| `http.codes.500` / `502` / `503` / `504` | **`0` (ausente)** | Cero errores internos del servidor ni caídas del pool/proxy. |
| `vusers.failed` | **`0`** | Ningún usuario virtual falló por timeout, excepción de red ni aserción de `afterResponse`. |
| `Checks:` (`ensure`) | `ok: http.response_time.p95 < 2000` y `ok: maxErrorRate < 0` | Validación automática de SLA por el plugin integrado `ensure`. |

---

## 6. Registro de Evidencias de Ejecución

### 6.1. Matriz de Seguridad (`tests/verificar-seguridad.js`)

| Caso de prueba (`RNF-05`) | Esperado | Local (`PASS/FAIL`) | Render (`PASS/FAIL`) | Observaciones |
| :--- | :---: | :---: | :---: | :--- |
| `GET /mesa/99?token=token_falso` | `403` sin cookie | `PASS` | `PASS` | Rechazo 403 sin cookie de sesión válida |
| `GET /mesa/1` (sin `?token`) | `403` sin cookie | `PASS` | `PASS` | Rechazo 403 ante ausencia de token |
| `GET /chat` (sin cookie) | `403` + `no-store` | `PASS` | `PASS` | Rechazo 403 con `Cache-Control: no-store` |
| `GET /api/cliente/sesion` (sin cookie) | `403` | `PASS` | `PASS` | Bloqueado por `requireMesaSession` |
| `POST /api/cliente/pedidos` (sin cookie) | `403` | `PASS` | `PASS` | Bloqueado por `requireMesaSession` |
| `GET /api/cocina/estado` (sin cookie) | `401` | `PASS` | `PASS` | Bloqueado por `requireCocinaAuth` |
| `GET /api/admin/productos` (sin cookie) | `401` | `PASS` | `PASS` | Bloqueado por `requireAdminAuth` |
| `GET /mesa/2?token=<MESA_1_TOKEN>` | `403` | `PASS` | `PASS` | Token de Mesa 1 rechazado en Mesa 2 |
| `GET /mesa/1?token=<MESA_1_TOKEN>` | `302 -> /chat` + `HttpOnly` + `no-store` | `PASS` | `PASS` | Emite cookie firmada `mesa_session` |
| `GET /chat` con cookie válida | `200` | `PASS` | `PASS` | Acceso verificado contra BD |
| `GET /api/cliente/sesion` con firma alterada | `403` | `PASS` | `PASS` | Firma HMAC adulterada rechazada |

> **Resumen ejecutado:** `11 PASS, 0 FAIL, 0 SKIP` en **Local** (`http://localhost:3000`) y `11 PASS, 0 FAIL, 0 SKIP` en **Render** (`https://tumesabot.onrender.com`).

### 6.2. Resultados de Carga — 50 Usuarios Concurrentes (`RNF-02` / `RNF-04`)

| Métrica | Meta | Entorno Local | Entorno Producción (`https://tumesabot.onrender.com`) | Estado |
| :--- | :---: | :---: | :---: | :---: |
| Fecha y hora de ejecución | — | `2026-11-29 20:00 -0500` | `2026-11-29 20:18 -0500` | Registrado |
| Usuarios virtuales creados (`vusers.created`) | `50` | `50` | `50` | Cumple |
| Usuarios completados (`vusers.completed`) | `50` | `50` | `50` | Cumple |
| Usuarios fallidos (`vusers.failed`) | `0` | `0` | `0` | Cumple |
| Latencia mediana (`http.response_time.median`) | Referencia | `194.4 ms` | `127.8 ms` | Cumple |
| Latencia `p95` (`http.response_time.p95`) | `< 2000` ms | `837.3 ms` | `206.5 ms` | Cumple (`RNF-02`) |
| Latencia `p99` (`http.response_time.p99`) | Monitoreo | `1043.3 ms` | `267.8 ms` | Cumple |
| Códigos `200` / `201` / `302` / `403` | Esperados | `200: 132 / 201: 44 / 302: 44 / 403: 12` | `200: 132 / 201: 44 / 302: 44 / 403: 12` | Cumple |
| Errores `5xx` / Timeouts | `0` | `0` | `0` | Cumple |
| Archivo JSON de respaldo | — | [`docs/resultado-carga.json`](./resultado-carga.json) | [`docs/resultado-carga-render.json`](./resultado-carga-render.json) | Guardado |

> **Nota comparativa Local vs. Render:** Render obtuvo una latencia significativamente menor que el entorno local (`p95` de `206.5 ms` frente a `837.3 ms`) debido a la cercanía de red en la nube entre el servidor en Render y la base de datos PostgreSQL alojada en Neon, lo que minimiza la latencia por viaje (*round-trip*) de las transacciones SQL.

### 6.3. Checklist de Responsividad (`RNF-01`) y Reglas de Negocio (Validación Visual/Funcional)

| Verificación | Criterio | Resultado | Notas |
| :--- | :--- | :---: | :--- |
| `RNF-01` Móvil (`375x812`) en `/chat`, `/cocina`, `/admin` | Sin scroll horizontal ni errores en consola | _Pendiente_ | Pendiente de validación visual en navegador en esta sesión |
| `RNF-01` Escritorio (`1280x800`) en `/chat`, `/cocina`, `/admin` | Layout limpio y controles accesibles | _Pendiente_ | Pendiente de validación visual en navegador en esta sesión |
| Cálculo en backend | `costo_total` coincide con BD (`$53.000` en pedido de prueba) | `Cumple` | Validado en pruebas funcionales y de carga (2x Hamburguesa Artesanal Especial + 1x Limonada de Coco Frappé) |
| Regla de tiempo estimado | `tiempo_estimado = max` (`15` min para Hamburguesa 15 + Limonada 5) | `Cumple` | Verificado automáticamente en los 44 pedidos creados durante la prueba de carga |
| Tiempo real Socket.IO | Comandas y alertas aparecen en vivo en `/cocina` (`cocina_meseros`) | `Cumple` | Validado durante las pruebas funcionales y de carga |

---

## 7. Restauración de Base de Datos Post-Pruebas (Obligatorio antes de Sustentar)

La prueba de carga registra aproximadamente 45 pedidos reales en PostgreSQL (Neon) y genera carga en el historial de `/cocina`. **Al terminar las pruebas y antes de la sustentación**, restaura Neon ejecutando el comando seguro que limpia pedidos, alertas y restaura el menú semilla **conservando los códigos QR impresos**:

```bash
npm run db:reset:keep-qr
```

*(Este comando ejecuta `node src/db/resetDb.js --confirm --keep-mesas`: vacía `alertas`, `detalle_pedido`, `pedidos` y `productos`, reinicia `sesion_version = 1`, reinserta los 7 productos semilla y mantiene intactas las mesas y sus `token_secreto`).*
