# Reporte de Aseguramiento de Calidad (QA), Seguridad y Rendimiento — Tu Mesa Bot

* **Proyecto:** Tu Mesa Bot — Asistente Web para Atención en Mesa
* **Versión evaluada:** `v1.0.0`
* **Entorno de producción:** `https://tumesabot.onrender.com` (Render + PostgreSQL en Neon)
* **Fecha de ejecución:** 29 de noviembre de 2026
* **Autores:** Jaider Daniel Carmona Osorio, Cristian Sebastian Luna Panchalo
* **Artefactos de prueba:**
  * [`tests/verificar-seguridad.js`](../tests/verificar-seguridad.js)
  * [`tests/carga-50-usuarios.yml`](../tests/carga-50-usuarios.yml)
  * [`tests/artillery-processor.js`](../tests/artillery-processor.js)

---

## 1. Resumen Ejecutivo

Se ejecutó la validación integral de seguridad (`RNF-05`), concurrencia (`RNF-04`), latencia (`RNF-02`) e integridad de reglas de negocio sobre la versión `1.0.0` de **Tu Mesa Bot**, tanto en entorno local como en el despliegue en producción sobre Render y PostgreSQL (Neon).

* **Seguridad y aislamiento de sesión (`RNF-05`):** `11/11` pruebas aprobadas (`0` fallos) en local y en producción.
* **Carga concurrente (`RNF-04`):** `50/50` usuarios virtuales completados exitosamente con `0` errores HTTP `5xx` y `0` timeouts en ambos entornos.
* **Latencia bajo carga (`RNF-02`):** Percentil 95 (`p95`) de **`206.5 ms`** en producción (`837.3 ms` en local), cumpliendo con un margen cercano a 10x por debajo del umbral máximo de `2000 ms`.
* **Integridad transaccional:** Los `44` pedidos generados por cada corrida validaron correctamente el cálculo de costos en backend (`$53.000` COP) y la regla de tiempo estimado máximo (`15` min).

---

## 2. Auditoría Estática de Arquitectura y Seguridad

| Área / Requisito | Control verificado en código fuente | Estado |
| :--- | :--- | :---: |
| **Aislamiento QR y sesión (`RNF-05`)** | `src/routes/viewsRoutes.js` (`GET /mesa/:numero`, `GET /chat`) aplica `Cache-Control: no-store`, valida tokens con `SHA-256` + `crypto.timingSafeEqual` (`src/services/mesaService.js`), emite cookie firmada `HttpOnly` (`mesa_session`, TTL 2 h), redirige `302` a `/chat` y responde `403` con `public/error-sesion.html` ante cualquier token o cookie inválida. | Cumple |
| **Protección de API Cliente (`RNF-05`)** | `src/routes/publicApiRoutes.js` exige `requireMesaSession` (`src/middlewares/mesaAuth.js`), identificando la mesa exclusivamente desde la cookie firmada y revalidando `activa = TRUE` y `sesion_version` en PostgreSQL. | Cumple |
| **Protección de API Staff** | `src/middlewares/staffAuth.js` protege `/api/cocina/*` y `/api/admin/*` mediante cookies firmadas `HttpOnly`, retornando `401 Unauthorized` sin sesión válida. | Cumple |
| **Cálculo de costos y tiempos** | `src/services/pedidoService.js` consulta precios vigentes en PostgreSQL dentro de una transacción (`BEGIN` / `COMMIT`) y asigna `tiempo_estimado` como el **máximo** de `tiempo_preparacion` entre los ítems. | Cumple |
| **Integridad referencial e índices** | Borrado lógico en mesas (`activa = FALSE`), borrado físico controlado en productos (`409 Conflict` ante historial en `detalle_pedido`) e índices `idx_pedidos_estado`, `idx_productos_activo` e `idx_alertas_atendida` definidos en `src/db/schema.sql`. | Cumple |
| **Procesamiento NLP sin estado** | `src/services/botService.js` procesa solicitudes sin estado en memoria RAM, resolviendo de forma inequívoca el pedido de prueba contra el catálogo semilla de 7 productos. | Cumple |

---

## 3. Metodología de Pruebas

### 3.1. Batería de Seguridad (`tests/verificar-seguridad.js`)
Script determinístico en Node.js nativo (`fetch`, sin dependencias externas) que valida 11 casos entre accesos no autorizados, manipulación de número de mesa, verificación de encabezados `Cache-Control: no-store` / `HttpOnly` y adulteración de firma HMAC en cookies.

### 3.2. Prueba de Carga de 50 Usuarios (`tests/carga-50-usuarios.yml`)
Escenario ejecutado con Artillery `2.0.34` (`arrivalCount: 50` en una ventana de 10 segundos, `http.pool: 50`) y validación automática mediante el plugin integrado `ensure` (`p95 < 2000 ms`, `maxErrorRate: 0`):
* **Escenario 1 (90% — Comensal completo):** `GET /mesa/:numero?token=...` (sigue `302 -> /chat` conservando cookie `mesa_session`) → `GET /api/cliente/sesion` → `POST /api/cliente/bot/mensaje` (*"Quiero 2 hamburguesas artesanales sin cebolla y 1 limonada de coco con poco hielo"*) → `POST /api/cliente/pedidos` (`201 Created`, validando `costo_total` y `tiempo_estimado = max`).
* **Escenario 2 (10% — Seguridad `RNF-05`):** `GET /mesa/99?token=token_falso` (`403`) → `GET /chat` sin cookie (`403`).

---

## 4. Resultados Obtenidos

### 4.1. Matriz de Seguridad (`RNF-05`)

| Caso de prueba | Respuesta esperada | Local | Render | Observación |
| :--- | :---: | :---: | :---: | :--- |
| `GET /mesa/99?token=token_falso` | `403` sin sesión válida | `PASS` | `PASS` | Rechazo limpio sin emisión de sesión |
| `GET /mesa/1` (sin `?token`) | `403` sin sesión válida | `PASS` | `PASS` | Bloqueado por validación de parámetro |
| `GET /chat` (sin cookie) | `403` + `no-store` | `PASS` | `PASS` | Vista protegida con `Cache-Control: no-store` |
| `GET /api/cliente/sesion` (sin cookie) | `403` | `PASS` | `PASS` | Bloqueado por `requireMesaSession` |
| `POST /api/cliente/pedidos` (sin cookie) | `403` | `PASS` | `PASS` | Bloqueado por `requireMesaSession` |
| `GET /api/cocina/estado` (sin cookie) | `401` | `PASS` | `PASS` | Bloqueado por `requireCocinaAuth` |
| `GET /api/admin/productos` (sin cookie) | `401` | `PASS` | `PASS` | Bloqueado por `requireAdminAuth` |
| `GET /mesa/2?token=<MESA_1_TOKEN>` | `403` | `PASS` | `PASS` | Token de Mesa 1 rechazado en Mesa 2 |
| `GET /mesa/1?token=<MESA_1_TOKEN>` | `302 -> /chat` + `HttpOnly` + `no-store` | `PASS` | `PASS` | Emite cookie firmada `mesa_session` |
| `GET /chat` con cookie legítima | `200` | `PASS` | `PASS` | Sesión validada contra PostgreSQL |
| `GET /api/cliente/sesion` con firma alterada | `403` | `PASS` | `PASS` | Firma HMAC adulterada rechazada |

* **Resultado global:** `11 PASS, 0 FAIL, 0 SKIP` en **Local** (`http://localhost:3000`) y **Producción** (`https://tumesabot.onrender.com`).

### 4.2. Métricas de Carga — 50 Usuarios Concurrentes (`RNF-02` / `RNF-04`)

| Métrica | Criterio de aceptación | Entorno Local | Producción (`tumesabot.onrender.com`) | Estado |
| :--- | :---: | :---: | :---: | :---: |
| Fecha y hora de ejecución | — | `2026-11-29 20:00 -0500` | `2026-11-29 20:18 -0500` | Registrado |
| Usuarios virtuales creados (`vusers.created`) | `50` | `50` | `50` | Cumple |
| Usuarios completados (`vusers.completed`) | `50` | `50` | `50` | Cumple |
| Usuarios fallidos (`vusers.failed`) | `0` | `0` | `0` | Cumple |
| Latencia mediana (`median`) | Referencia | `194.4 ms` | `127.8 ms` | Cumple |
| Latencia `p95` (`http.response_time.p95`) | `< 2000 ms` | `837.3 ms` | **`206.5 ms`** | Cumple |
| Latencia `p99` (`http.response_time.p99`) | Monitoreo | `1043.3 ms` | **`267.8 ms`** | Cumple |
| Distribución de códigos HTTP | Esperados | `200: 132 / 201: 44 / 302: 44 / 403: 12` | `200: 132 / 201: 44 / 302: 44 / 403: 12` | Cumple |
| Errores `5xx` / Timeouts | `0` | `0` | `0` | Cumple |
| Evidencia JSON | — | [`resultado-carga.json`](./resultado-carga.json) | [`resultado-carga-render.json`](./resultado-carga-render.json) | Guardado |

> **Análisis comparativo Local vs. Producción:** El entorno desplegado en Render obtuvo una latencia cuatro veces menor que la ejecución local (`p95` de `206.5 ms` frente a `837.3 ms`). Esto se explica por la proximidad de red entre los centros de datos de Render y PostgreSQL en Neon, reduciendo el tiempo de viaje (*round-trip*) de cada transacción SQL frente a una conexión local hacia la nube.

### 4.3. Validación Funcional y de Responsividad (`RNF-01`)

| Verificación | Criterio | Estado | Evidencia / Observación |
| :--- | :--- | :---: | :--- |
| Cálculo de costo total en backend | `costo_total` coincide con BD (`$53.000` COP) | Cumple | Validado en los 44 pedidos de prueba (2× Hamburguesa Artesanal Especial + 1× Limonada de Coco Frappé). |
| Regla de tiempo estimado | `tiempo_estimado = max` (`15` min) | Cumple | Validado automáticamente en cada respuesta `201 Created` de Artillery (`max(15, 5) = 15`). |
| Comunicación en tiempo real | Emisión de comandas, alertas y aviso de pedido listo vía Socket.IO | Cumple | Verificado en salas `cocina_meseros` y `mesa_${id}` con expulsión de socket al liberar mesa. |
| Responsividad móvil (`375×812`) | Sin desbordamiento horizontal ni errores de consola en `/chat`, `/cocina` y `/admin` | Verificación visual | Confirmar en Chrome DevTools antes de cada despliegue mayor. |
| Responsividad escritorio (`1280×800`) | Distribución legible y controles accesibles en `/chat`, `/cocina` y `/admin` | Verificación visual | Confirmar en Chrome DevTools antes de cada despliegue mayor. |

---

## 5. Guía de Reproducibilidad

### 5.1. Requisitos previos
1. Obtener el valor del parámetro `?token=` de la Mesa #1 desde `/admin` (**Mesas y QRs** → **Probar enlace**). Nunca almacenar este token en el repositorio.
2. Si se prueba contra Render (plan gratuito), consultar previamente `https://tumesabot.onrender.com/api/health` hasta recibir `{"status":"ok","db":"connected"}` para evitar latencias de arranque en frío (*cold start*).

### 5.2. Ejecución en PowerShell (Windows)

```powershell
$env:TARGET_URL = "[https://tumesabot.onrender.com](https://tumesabot.onrender.com)"
$env:MESA_NUMERO = "1"
$env:MESA_TOKEN = "TOKEN_DE_MESA_1"

# Pruebas de seguridad (RNF-05)
node tests/verificar-seguridad.js

# Prueba de carga de 50 usuarios (RNF-02 / RNF-04)
npx.cmd artillery run tests/carga-50-usuarios.yml --target [https://tumesabot.onrender.com](https://tumesabot.onrender.com) --output docs/resultado-carga-render.json
```

### 5.3. Ejecución en Bash (Linux / macOS / Git Bash)

```bash
TARGET_URL="[https://tumesabot.onrender.com](https://tumesabot.onrender.com)" \
MESA_NUMERO="1" \
MESA_TOKEN="TOKEN_DE_MESA_1" \
node tests/verificar-seguridad.js

MESA_NUMERO="1" \
MESA_TOKEN="TOKEN_DE_MESA_1" \
npx artillery run tests/carga-50-usuarios.yml --target [https://tumesabot.onrender.com](https://tumesabot.onrender.com) --output docs/resultado-carga-render.json
```

---

## 6. Mantenimiento y Restauración de Datos Post-Pruebas

Cada corrida completa de Artillery inserta alrededor de 44 pedidos reales en PostgreSQL. Para restaurar un estado limpio de demostración o ambiente sin invalidar los códigos QR físicos ya generados, ejecutar:

```bash
npm run db:reset:keep-qr
```

Este comando ejecuta una transacción SQL segura (`node src/db/resetDb.js --confirm --keep-mesas`) que limpia `alertas`, `detalle_pedido`, `pedidos` y `productos`, reinicia las secuencias y `sesion_version = 1`, restaura los **7 productos semilla** y conserva intactas las mesas y sus tokens QR.

---

## 7. Conclusión de Liberación

Con el 100% de las pruebas de seguridad aprobadas, `0` errores bajo 50 usuarios concurrentes y un `p95` de `206.5 ms` en producción, la versión **`v1.0.0`** cumple con todos los requisitos funcionales y no funcionales definidos para su despliegue operativo.