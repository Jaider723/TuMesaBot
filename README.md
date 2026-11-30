# Tu Mesa Bot — Asistente Web para Atención en Mesa

![Versión](https://img.shields.io/badge/versión-1.0.0-emerald)
![Node.js](https://img.shields.io/badge/Node.js-Express%205-339933)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1)
![Tiempo Real](https://img.shields.io/badge/Socket.IO-Tiempo%20Real-010101)

Aplicación web responsiva accesible mediante código QR que agiliza el servicio a la mesa en restaurantes pymes mediante un asistente conversacional, cálculo automático de costos y tiempos de preparación, y sincronización en tiempo real con el personal de cocina y meseros.

* **Entorno en producción:** [https://tumesabot.onrender.com](https://tumesabot.onrender.com)
* **Verificación de estado (`Health Check`):** [https://tumesabot.onrender.com/api/health](https://tumesabot.onrender.com/api/health)
* **Documentación complementaria:**
  * [Manual de Usuario (`docs/manual-usuario.md`)](./docs/manual-usuario.md)
  * [Reporte de QA, Seguridad y Pruebas de Carga (`docs/reporte-qa.md`)](./docs/reporte-qa.md)

---

## Descripción del Proyecto

* **Contexto:** Pequeños y medianos restaurantes con alta demanda que presentan cuellos de botella en el servicio a la mesa.
* **Problema:** La sobrecarga del personal de servicio genera retrasos observables en la atención y una experiencia negativa para el comensal.
* **Justificación:** Agilizar la toma y comunicación de pedidos beneficia a los propietarios al aumentar la rotación de mesas, reduce la sobrecarga operativa del personal y mejora la experiencia de atención al cliente.

### Objetivos

**Objetivo General:** Desarrollar un asistente web conversacional para agilizar los tiempos de atención en mesa en restaurantes pymes.

**Objetivos Específicos:**
1. Diseñar e implementar una interfaz web responsiva para el comensal, el personal de cocina/meseros y la administración.
2. Integrar notificaciones bidireccionales en tiempo real entre las mesas, la cocina y los meseros.
3. Validar la seguridad de sesiones y medir los tiempos de respuesta bajo carga concurrente.

### Alcance

* **Incluye:** Aplicación web accesible mediante código QR único por mesa para iniciar un chat con el bot de asistencia, consultar el menú activo, armar pedidos con notas personalizadas, calcular costo total y tiempo estimado, solicitar asistencia de un mesero, gestionar comandas y alertas en tiempo real desde cocina, y administrar menú y códigos QR.
* **Fuera de alcance:** Pasarelas de pago electrónico, facturación electrónica e integración con sistemas contables externos.

---

## Funcionalidades Implementadas (`v1.0.0`)

* **Acceso seguro por QR y aislamiento de sesión:** Escaneo de `/mesa/:numero?token=...` con validación criptográfica (`SHA-256` + `crypto.timingSafeEqual`), emisión de cookie firmada `HttpOnly` con vigencia de **2 horas**, redirección `302` a `/chat` (ocultando el token de la barra de direcciones) e invalidación inmediata por turno mediante `sesion_version`.
* **Asistente conversacional local (NLP sin estado):** Reconocimiento de platos, cantidades y notas personalizadas (ej. *"sin cebolla"*, *"con poco hielo"*), resolución de ambigüedades entre productos similares y cálculo automático en backend del costo total y del tiempo estimado (basado en el tiempo máximo de preparación del pedido).
* **Notificaciones en tiempo real con Socket.IO:**
  * Envío instantáneo de nuevas comandas y solicitudes de mesero a la sala `cocina_meseros` (`/cocina`).
  * Aviso automático en vivo al chat del comensal (sala privada `mesa_${id}`) cuando cocina marca su pedido como listo.
  * Expulsión inmediata de sesiones y sockets activos al presionar **Liberar Mesa** en `/cocina`.
* **Panel de Administración (`/admin`):** Gestión completa de productos (crear, editar, desactivar/reactivar y borrado físico seguro con protección `409 Conflict` ante historial de pedidos) y gestión de mesas con generación y descarga de códigos QR.

---

## Stack Tecnológico y Estructura

| Capa | Tecnologías |
| :--- | :--- |
| **Backend** | Node.js (CommonJS), Express 5, Zod 4, Socket.IO, `cookie-parser`, `qrcode` |
| **Base de datos** | PostgreSQL alojado en Neon (`pg` con pool de conexiones y transacciones SQL) |
| **Frontend** | HTML5, Tailwind CSS (CDN), JavaScript Vanilla (renderizado seguro sin `innerHTML` dinámico) |
| **Calidad y carga** | Artillery `2.0.34`, suite determinística de seguridad con `fetch` nativo de Node.js |
| **Despliegue** | Render (Web Service) + Neon (PostgreSQL Serverless) |

```text
tumesabot/
├── docs/
│   ├── manual-usuario.md            # Guía operativa para comensal, cocina y administrador
│   ├── reporte-qa.md                # Auditoría de seguridad y resultados de carga (50 usuarios)
│   ├── resultado-carga.json         # Evidencia JSON de Artillery (entorno local)
│   └── resultado-carga-render.json  # Evidencia JSON de Artillery (entorno Render)
├── public/
│   ├── admin.html                   # Panel de administración (menú, mesas y QRs)
│   ├── cliente.html                 # Interfaz conversacional del comensal (/chat)
│   ├── cocina.html                  # Tablero de comandas, alertas y liberación de mesas
│   ├── error-sesion.html            # Vista de sesión inválida o expirada (HTTP 403)
│   └── js/                          # Lógica cliente (admin.js, cliente.js, cocina.js)
├── src/
│   ├── config/                      # Carga y validación de variables de entorno
│   ├── db/                          # pool.js, schema.sql, initDb.js y resetDb.js
│   ├── middlewares/                 # Autenticación de mesa (mesaAuth.js) y staff (staffAuth.js)
│   ├── routes/                      # Vistas HTML y APIs (admin, cocina, cliente)
│   ├── services/                    # Lógica de negocio (bot, menú, mesas, pedidos, alertas, QR)
│   ├── sockets/                     # Gestión de salas privadas y eventos Socket.IO
│   └── server.js                    # Punto de entrada del servidor HTTP + WebSockets
└── tests/
    ├── artillery-processor.js       # Procesador de escenarios y aserciones de carga
    ├── carga-50-usuarios.yml        # Escenario de 50 usuarios concurrentes (RNF-02 / RNF-04)
    └── verificar-seguridad.js       # Suite automatizada de aislamiento y sesiones (RNF-05)
```

---

## Instalación y Ejecución Local

### 1. Requisitos previos
* Node.js v20 o superior.
* Una base de datos PostgreSQL (local o en [Neon](https://neon.tech)).

### 2. Clonar e instalar dependencias
```bash
git clone [https://github.com/jaider723/tumesabot.git](https://github.com/jaider723/tumesabot.git)
cd tumesabot
npm install
```

### 3. Configurar variables de entorno
Crea un archivo `.env` en la raíz del proyecto con las siguientes variables:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://usuario:clave@host/base_de_datos?sslmode=require
COOKIE_SECRET=clave_secreta_larga_y_aleatoria
ADMIN_PASSWORD=tu_clave_administrador
COCINA_PIN=1234
```

### 4. Inicializar base de datos y arrancar el servidor
```bash
# Crear tablas, índices y datos semilla iniciales (idempotente)
npm run db:init

# Iniciar en modo producción
npm start

# Iniciar en modo desarrollo (recarga automática)
npm run dev
```

### Comandos útiles de mantenimiento y pruebas

| Comando | Descripción |
| :--- | :--- |
| `npm run db:init` | Ejecuta el esquema SQL y crea datos semilla si la base de datos está vacía. |
| `npm run db:reset:keep-qr` | Limpia pedidos y alertas, reinicia secuencias y `sesion_version = 1`, y restaura los 7 productos semilla conservando los QRs actuales. |
| `npm run db:reset -- --confirm` | Reinicio completo de todas las tablas generando nuevos tokens QR para 3 mesas y restaurando el catálogo semilla. |
| `node tests/verificar-seguridad.js` | Ejecuta la batería de 11 pruebas de seguridad (`RNF-05`). |
| `npx artillery run tests/carga-50-usuarios.yml` | Ejecuta la prueba de carga de 50 usuarios concurrentes (`RNF-02` / `RNF-04`). |

---

## Rutas Principales

| Ruta | Acceso | Descripción |
| :--- | :--- | :--- |
| `/mesa/:numero?token=...` | QR de mesa | Valida el token, emite cookie firmada (`2 h`) y redirige `302` a `/chat`. |
| `/chat` | Cookie `mesa_session` | Interfaz de chat del comensal. Responde `403` si la sesión expiró o fue liberada. |
| `/cocina` | PIN (`COCINA_PIN`) | Panel de cocina y meseros en tiempo real con control de liberación de mesas. |
| `/admin` | Clave (`ADMIN_PASSWORD`) | Administración del menú, mesas y descarga de códigos QR. |
| `/api/health` | Público | Verificación de disponibilidad del servidor y conexión con PostgreSQL. |

---

## Requisitos del Sistema

### Requisitos Funcionales (RF)
* **RF01:** Permitir al comensal acceder al chat con el bot y consultar el menú al escanear el código QR de su mesa.
* **RF02:** Permitir seleccionar productos, especificar cantidades y añadir notas personalizadas (ej. *"sin cebolla"*).
* **RF03:** Calcular y mostrar automáticamente el costo total del pedido antes de su confirmación.
* **RF04:** Proporcionar un tiempo estimado de preparación basado en los productos seleccionados.
* **RF05:** Notificar y visualizar en tiempo real la orden confirmada en la interfaz de cocina con su número de mesa correspondiente.

### Requisitos No Funcionales (RNF)
* **RNF01:** Funcionar de manera responsiva y fluida en navegadores móviles estándar (HTML5) sin requerir instalación nativa.
* **RNF02:** Procesar el envío de pedidos con una latencia percentil 95 (`p95`) inferior a 2 segundos en condiciones normales de red.
* **RNF03:** Asignar automáticamente el número de mesa a la sesión del usuario a partir del código QR único escaneado.
* **RNF04:** Soportar un mínimo de 50 usuarios concurrentes sin degradar el tiempo de respuesta establecido de 2 segundos.
* **RNF05:** Garantizar el aislamiento de sesión, impidiendo acceder, visualizar o modificar comandas de otra mesa mediante la manipulación de la URL o cookies.

### Historias de Usuario
* **HU01:** Como comensal, quiero escanear un código QR para acceder al menú interactivo, para decidir qué ordenar de forma autónoma y rápida.
* **HU02:** Como comensal, quiero armar mi pedido y ver el tiempo/costo estimado, para confirmar mi orden con seguridad y saber cuánto esperaré.
* **HU03:** Como personal de cocina, quiero recibir las comandas digitales automáticamente, para comenzar a preparar los platos sin esperar al mesero.
* **HU04:** Como comensal, quiero solicitar la asistencia de un mesero mediante un botón en la aplicación, para resolver dudas o solicitudes fuera del menú.
* **HU05:** Como personal de cocina, quiero marcar un pedido como "listo" en el sistema, para notificar automáticamente a los meseros y al comensal.

### Flujo de Interacción

```mermaid
sequenceDiagram
    autonumber
    actor C as Comensal
    participant S as Tu Mesa Bot (Sistema)
    actor M as Mesero
    actor P as Personal de Cocina

    Note over C, S: HU01: Acceso seguro al menú interactivo
    C->>S: Escanea código QR (/mesa/:numero?token=...)
    S-->>C: Valida token, emite cookie HttpOnly y redirige a /chat

    Note over C, S: HU02: Armado y confirmación del pedido
    C->>S: Selecciona platos, cantidades y añade notas en el chat
    S-->>C: Calcula y muestra costo total y tiempo estimado (máximo)
    C->>S: Confirma el pedido

    Note over S, P: HU03: Recepción de comandas en cocina
    S->>P: Emite orden digital en tiempo real (Socket.IO)
    Note right of P: Visualiza la orden en /cocina<br/>y comienza la preparación

    Note over C, M: HU04: Solicitud de asistencia humana
    C->>S: Presiona botón "Llamar Mesero"
    S->>M: Envía alerta de asistencia en tiempo real (N° de mesa)
    M-->>C: Atiende la solicitud en la mesa

    Note over P, M: HU05: Notificación de pedido listo
    P->>S: Marca la orden como "Listo"
    S->>M: Notifica alerta de entrega al mesero
    S-->>C: Notifica en /chat que el pedido está listo
    M-->>C: Recoge en cocina y entrega el pedido en la mesa
```

---

## Resumen de Calidad y Rendimiento (`v1.0.0`)

Los resultados completos y la metodología de ejecución se encuentran documentados en [`docs/reporte-qa.md`](./docs/reporte-qa.md).

| Verificación | Meta | Producción (`Render + Neon`) | Estado |
| :--- | :---: | :---: | :---: |
| Seguridad y aislamiento de sesión (`RNF-05`) | `11 / 11 PASS` | `11 PASS, 0 FAIL` | Cumple |
| Concurrencia simultánea (`RNF-04`) | `50` usuarios | `50 / 50` completados (`0` fallos) | Cumple |
| Latencia percentil 95 (`RNF-02`) | `< 2000 ms` | **`206.5 ms`** | Cumple |
| Latencia percentil 99 | Monitoreo | **`267.8 ms`** | Cumple |
| Errores `5xx` / timeouts | `0` | **`0`** | Cumple |

---

## Equipo de Desarrollo

Proyecto desarrollado para la asignatura **Laboratorio de Software** — Ingeniería de Sistemas y Computación, Universidad Tecnológica de Pereira (UTP).

* **Jaider Daniel Carmona Osorio**
* **Cristian Sebastian Luna Panchalo**
