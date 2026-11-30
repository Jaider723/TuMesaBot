/**
 * Script de verificación determinística de seguridad y aislamiento de sesión (RNF-05)
 * para Tu Mesa Bot. Usa únicamente Node.js nativo (`fetch`), sin dependencias nuevas.
 *
 * Variables de entorno:
 *   TARGET_URL   URL base del servidor (default: http://localhost:3000)
 *   MESA_TOKEN   (Opcional) Token real de una mesa activa para probar manipulación de URL y 302
 *   MESA_NUMERO  (Opcional) Número de mesa asociado a MESA_TOKEN (default: 1)
 */

'use strict';

const TARGET_URL = (process.env.TARGET_URL || 'http://localhost:3000').replace(/\/+$/, '');
const MESA_TOKEN = (process.env.MESA_TOKEN || '').trim();
const MESA_NUMERO_RAW = (process.env.MESA_NUMERO || '1').trim();
const MESA_NUMERO = /^[1-9]\d*$/.test(MESA_NUMERO_RAW) ? Number(MESA_NUMERO_RAW) : 1;

/**
 * Obtiene todas las cabeceras Set-Cookie de una respuesta Fetch estándar.
 */
function obtenerSetCookies(headers) {
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

/**
 * Extrae el par `nombre=valor` de una cookie únicamente si su valor no está vacío
 * y no incluye directivas de invalidación/borrado (`Max-Age=0` o `Expires=Thu, 01 Jan 1970`).
 */
function extraerCookieValida(setCookies, nombreCookie) {
  const prefijo = `${nombreCookie}=`;
  for (const raw of setCookies) {
    const partes = raw.split(';');
    const primeraParte = partes[0].trim();
    if (!primeraParte.startsWith(prefijo)) {
      continue;
    }

    const valor = primeraParte.slice(prefijo.length).trim();
    if (valor.length === 0) {
      continue;
    }

    const esBorrado = partes.slice(1).some((attr) => {
      const attrNorm = attr.trim().toLowerCase();
      return /^max-age\s*=\s*0$/.test(attrNorm) || attrNorm.startsWith('expires=thu, 01 jan 1970');
    });

    if (!esBorrado) {
      return {
        par: primeraParte,
        valor,
        raw
      };
    }
  }
  return null;
}

/**
 * Altera un carácter de la firma de la cookie para probar rechazo de manipulación.
 */
function alterarFirmaCookie(parCookie) {
  const ultimo = parCookie.slice(-1);
  const reemplazo = ultimo === 'A' ? 'B' : 'A';
  return `${parCookie.slice(0, -1)}${reemplazo}`;
}

/**
 * Ejecuta una petición con timeout de 10 segundos y sin seguir redirecciones automáticamente.
 */
async function peticion(ruta, opciones = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    return await fetch(`${TARGET_URL}${ruta}`, {
      redirect: 'manual',
      signal: controller.signal,
      ...opciones
    });
  } finally {
    clearTimeout(timer);
  }
}

async function ejecutarPruebas() {
  const resultados = [];

  async function registrarPrueba(nombre, fn) {
    try {
      const detalle = await fn();
      resultados.push({ estado: 'PASS', nombre, detalle });
    } catch (error) {
      resultados.push({ estado: 'FAIL', nombre, detalle: error.message });
    }
  }

  // 1. Token falso en mesa inexistente o ajena -> 403 sin cookie válida
  await registrarPrueba('GET /mesa/99?token=token_falso -> 403 sin cookie válida', async () => {
    const res = await peticion('/mesa/99?token=token_falso');
    const cookies = obtenerSetCookies(res.headers);
    const cookieValida = extraerCookieValida(cookies, 'mesa_session');

    if (res.status !== 403) {
      throw new Error(`Esperado 403, obtenido ${res.status}`);
    }
    if (cookieValida) {
      throw new Error('Se emitió mesa_session válida pese al rechazo');
    }
    return 'HTTP 403, sin cookie de sesión';
  });

  // 2. Omisión de parámetro ?token -> 403
  await registrarPrueba('GET /mesa/1 (sin ?token) -> 403', async () => {
    const res = await peticion('/mesa/1');
    const cookieValida = extraerCookieValida(obtenerSetCookies(res.headers), 'mesa_session');

    if (res.status !== 403) {
      throw new Error(`Esperado 403, obtenido ${res.status}`);
    }
    if (cookieValida) {
      throw new Error('Se emitió mesa_session sin token');
    }
    return 'HTTP 403, acceso denegado';
  });

  // 3. Acceso directo a /chat sin cookie -> 403 + Cache-Control: no-store
  await registrarPrueba('GET /chat (sin cookie) -> 403 + no-store', async () => {
    const res = await peticion('/chat');
    const cacheControl = (res.headers.get('cache-control') || '').toLowerCase();

    if (res.status !== 403) {
      throw new Error(`Esperado 403, obtenido ${res.status}`);
    }
    if (!cacheControl.includes('no-store')) {
      throw new Error(`Falta Cache-Control: no-store (recibido: "${cacheControl}")`);
    }
    return 'HTTP 403, Cache-Control: no-store';
  });

  // 4. API cliente GET /api/cliente/sesion sin cookie -> 403
  await registrarPrueba('GET /api/cliente/sesion (sin cookie) -> 403', async () => {
    const res = await peticion('/api/cliente/sesion');
    if (res.status !== 403) {
      throw new Error(`Esperado 403, obtenido ${res.status}`);
    }
    return 'HTTP 403';
  });

  // 5. API cliente POST /api/cliente/pedidos sin cookie -> 403
  await registrarPrueba('POST /api/cliente/pedidos (sin cookie) -> 403', async () => {
    const res = await peticion('/api/cliente/pedidos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ productoId: 1, cantidad: 1, notas: '' }]
      })
    });
    if (res.status !== 403) {
      throw new Error(`Esperado 403, obtenido ${res.status}`);
    }
    return 'HTTP 403';
  });

  // 6. API cocina sin cookie de staff -> 401
  await registrarPrueba('GET /api/cocina/estado (sin cookie staff) -> 401', async () => {
    const res = await peticion('/api/cocina/estado');
    if (res.status !== 401) {
      throw new Error(`Esperado 401, obtenido ${res.status}`);
    }
    return 'HTTP 401';
  });

  // 7. API admin sin cookie de staff -> 401
  await registrarPrueba('GET /api/admin/productos (sin cookie admin) -> 401', async () => {
    const res = await peticion('/api/admin/productos');
    if (res.status !== 401) {
      throw new Error(`Esperado 401, obtenido ${res.status}`);
    }
    return 'HTTP 401';
  });

  // 8. Pruebas dependientes de MESA_TOKEN real (manipulación de URL y flujo 302)
  if (MESA_TOKEN) {
    const otraMesa = MESA_NUMERO === 2 ? 1 : 2;
    let cookieLegitima = null;

    await registrarPrueba(
      `GET /mesa/${otraMesa}?token=<MESA_TOKEN> (mesa manipulada) -> 403`,
      async () => {
        const res = await peticion(`/mesa/${otraMesa}?token=${encodeURIComponent(MESA_TOKEN)}`);
        const cookieValida = extraerCookieValida(obtenerSetCookies(res.headers), 'mesa_session');

        if (res.status !== 403) {
          throw new Error(`Esperado 403 al manipular número de mesa, obtenido ${res.status}`);
        }
        if (cookieValida) {
          throw new Error('Se emitió mesa_session al manipular el número de mesa');
        }
        return `HTTP 403 (token de Mesa ${MESA_NUMERO} rechazado en Mesa ${otraMesa})`;
      }
    );

    await registrarPrueba(
      `GET /mesa/${MESA_NUMERO}?token=<MESA_TOKEN> -> 302 /chat + no-store + cookie HttpOnly`,
      async () => {
        const res = await peticion(`/mesa/${MESA_NUMERO}?token=${encodeURIComponent(MESA_TOKEN)}`);
        const location = res.headers.get('location') || '';
        const cacheControl = (res.headers.get('cache-control') || '').toLowerCase();
        const setCookies = obtenerSetCookies(res.headers);
        const cookie = extraerCookieValida(setCookies, 'mesa_session');

        if (res.status !== 302) {
          throw new Error(`Esperado 302, obtenido ${res.status}`);
        }
        if (location !== '/chat') {
          throw new Error(`Location esperado "/chat", obtenido "${location}"`);
        }
        if (!cacheControl.includes('no-store')) {
          throw new Error(`Falta Cache-Control: no-store (recibido: "${cacheControl}")`);
        }
        if (!cookie) {
          throw new Error('No se emitió cookie firmada mesa_session');
        }
        if (!cookie.raw.toLowerCase().includes('httponly')) {
          throw new Error('La cookie mesa_session no incluye bandera HttpOnly');
        }

        cookieLegitima = cookie.par;
        return 'HTTP 302 -> /chat, Cache-Control: no-store, mesa_session HttpOnly';
      }
    );

    if (cookieLegitima) {
      await registrarPrueba('GET /chat con cookie mesa_session legítima -> 200', async () => {
        const res = await peticion('/chat', {
          headers: { Cookie: cookieLegitima }
        });
        if (res.status !== 200) {
          throw new Error(`Esperado 200, obtenido ${res.status}`);
        }
        return 'HTTP 200';
      });

      await registrarPrueba('GET /api/cliente/sesion con firma de cookie alterada -> 403', async () => {
        const cookieManipulada = alterarFirmaCookie(cookieLegitima);
        const res = await peticion('/api/cliente/sesion', {
          headers: { Cookie: cookieManipulada }
        });
        if (res.status !== 403) {
          throw new Error(`Esperado 403 ante firma adulterada, obtenido ${res.status}`);
        }
        return 'HTTP 403 (firma adulterada rechazada)';
      });
    }
  } else {
    resultados.push({
      estado: 'SKIP',
      nombre: 'Pruebas de manipulación de número de mesa y 302 con MESA_TOKEN',
      detalle: 'Define MESA_TOKEN para validar token cruzado (/mesa/2?token=...) y redirección 302 -> /chat'
    });
  }

  // Imprimir reporte tabular en consola
  console.log(`\n=== Verificación de Seguridad RNF-05 — Tu Mesa Bot ===`);
  console.log(`Objetivo: ${TARGET_URL}\n`);

  const anchoNombre = Math.max(...resultados.map((r) => r.nombre.length), 40);
  for (const r of resultados) {
    const etiqueta = `[${r.estado}]`.padEnd(7);
    console.log(`${etiqueta} ${r.nombre.padEnd(anchoNombre)} | ${r.detalle}`);
  }

  const fallos = resultados.filter((r) => r.estado === 'FAIL').length;
  const aprobadas = resultados.filter((r) => r.estado === 'PASS').length;
  const omitidas = resultados.filter((r) => r.estado === 'SKIP').length;

  console.log(`\nResumen: ${aprobadas} PASS, ${fallos} FAIL, ${omitidas} SKIP\n`);
  process.exit(fallos > 0 ? 1 : 0);
}

ejecutarPruebas().catch((err) => {
  console.error(`\n[ERROR FATAL] No se pudo completar la verificación contra ${TARGET_URL}: ${err.message}\n`);
  process.exit(1);
});
