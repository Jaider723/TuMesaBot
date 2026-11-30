/**
 * Procesador CommonJS para pruebas de carga de Tu Mesa Bot con Artillery v2.0.34.
 * Gestiona cookie jar desde el paso 1 (redirección 302 -> /chat), validaciones
 * nativas de contrato/reglas de negocio y armado seguro del payload de pedido.
 */

'use strict';

/**
 * Inicializa variables de entorno y habilita el CookieJar de Artillery antes del
 * primer request para que `got` conserve `mesa_session` a través del 302 -> /chat.
 */
function inicializarEscenario(context, ee, next) {
  // Crítico en Artillery 2.0.34 (engine_http.js): sin _enableCookieJar = true
  // previo al primer request, got sigue el 302 hacia /chat sin enviar la cookie recibida.
  context._enableCookieJar = true;

  const mesaNumeroEnv = process.env.MESA_NUMERO;
  context.vars.mesaNumero =
    mesaNumeroEnv && String(mesaNumeroEnv).trim() !== ''
      ? String(mesaNumeroEnv).trim()
      : '1';

  const mesaTokenEnv = process.env.MESA_TOKEN;
  context.vars.mesaToken =
    mesaTokenEnv && String(mesaTokenEnv).trim() !== ''
      ? String(mesaTokenEnv).trim()
      : '';

  return next();
}

/**
 * Verifica que exista MESA_TOKEN antes de ejecutar el flujo autenticado de comensal.
 */
function exigirTokenMesa(requestParams, context, ee, next) {
  if (!context.vars.mesaToken) {
    return next(
      new Error(
        'Falta la variable de entorno MESA_TOKEN. Obtén el token de la Mesa 1 en /admin antes de ejecutar la prueba.'
      )
    );
  }
  return next();
}

/**
 * Helper interno para parsear JSON de forma segura y registrar errores 5xx.
 */
function parsearJsonRespuesta(res, ee, contextoEtiqueta) {
  if (res.statusCode >= 500) {
    ee.emit('counter', 'qa.errores_5xx', 1);
    throw new Error(`[${contextoEtiqueta}] Error del servidor HTTP ${res.statusCode}`);
  }

  try {
    return typeof res.body === 'string' ? JSON.parse(res.body) : res.body;
  } catch (err) {
    throw new Error(`[${contextoEtiqueta}] Respuesta no es JSON válido (HTTP ${res.statusCode}): ${err.message}`);
  }
}

/**
 * Valida que GET /mesa/:numero?token=... redirija (302) hacia /chat,
 * almacene la cookie firmada `mesa_session` y cargue la vista (HTTP 200).
 */
function validarAccesoQR(requestParams, res, context, ee, next) {
  if (res.statusCode >= 500) {
    ee.emit('counter', 'qa.errores_5xx', 1);
    return next(new Error(`[Acceso QR] Error 5xx inesperado: HTTP ${res.statusCode}`));
  }

  if (res.statusCode !== 200) {
    return next(
      new Error(`[Acceso QR] Se esperaba HTTP 200 tras redirección a /chat y se recibió ${res.statusCode}`)
    );
  }

  const urlFinal = res.url || requestParams.url;
  if (!String(urlFinal).includes('/chat')) {
    return next(new Error(`[Acceso QR] La redirección no aterrizó en /chat (${urlFinal})`));
  }

  let cookies = '';
  try {
    cookies = context._jar.getCookieStringSync(urlFinal);
  } catch (_err) {
    cookies = '';
  }

  if (!cookies.includes('mesa_session=')) {
    return next(new Error('[Acceso QR] No se almacenó la cookie firmada mesa_session en el CookieJar'));
  }

  ee.emit('counter', 'qa.acceso_qr_ok', 1);
  return next();
}

/**
 * Valida que GET /api/cliente/sesion retorne HTTP 200, mesa asignada y catálogo activo.
 */
function validarSesionCliente(requestParams, res, context, ee, next) {
  let data;
  try {
    data = parsearJsonRespuesta(res, ee, 'Sesion Cliente');
  } catch (err) {
    return next(err);
  }

  if (res.statusCode !== 200) {
    return next(new Error(`[Sesion Cliente] Se esperaba HTTP 200 y se recibió ${res.statusCode}`));
  }

  if (!data || !data.mesa || Number(data.mesa.numero) !== Number(context.vars.mesaNumero)) {
    return next(new Error('[Sesion Cliente] El número de mesa en sesión no coincide con mesaNumero'));
  }

  if (!Array.isArray(data.productos) || data.productos.length === 0) {
    return next(new Error('[Sesion Cliente] El catálogo de productos activos llegó vacío'));
  }

  ee.emit('counter', 'qa.sesion_ok', 1);
  return next();
}

/**
 * Valida la respuesta del bot y transforma `carritoActualizado` al arreglo
 * estricto [{ productoId, cantidad, notas }] sin IDs quemados.
 */
function prepararPedidoDesdeCarrito(requestParams, res, context, ee, next) {
  let data;
  try {
    data = parsearJsonRespuesta(res, ee, 'Bot Mensaje');
  } catch (err) {
    return next(err);
  }

  if (res.statusCode !== 200) {
    return next(new Error(`[Bot Mensaje] Se esperaba HTTP 200 y se recibió ${res.statusCode}`));
  }

  if (data.accion !== 'agregar_items') {
    return next(
      new Error(`[Bot Mensaje] Se esperaba accion='agregar_items' y se recibió '${data.accion}'`)
    );
  }

  const carrito = Array.isArray(context.vars.carritoActualizado)
    ? context.vars.carritoActualizado
    : data.carritoActualizado;

  if (!Array.isArray(carrito) || carrito.length < 2) {
    return next(
      new Error(
        `[Bot Mensaje] Se esperaban al menos 2 líneas en carritoActualizado y se recibieron ${
          Array.isArray(carrito) ? carrito.length : 0
        }`
      )
    );
  }

  context.vars.pedidoItems = carrito.map((item) => ({
    productoId: Number(item.productoId),
    cantidad: Number(item.cantidad),
    notas: typeof item.notas === 'string' ? item.notas : ''
  }));

  context.vars.tiempoEsperadoMax = Math.max(
    ...carrito.map((item) => Number(item.tiempoPreparacion) || 0)
  );

  ee.emit('counter', 'qa.bot_items_capturados', 1);
  return next();
}

/**
 * Inyecta directamente requestParams.json = { items: context.vars.pedidoItems }
 * para asegurar que `items` se serialice siempre como arreglo JSON nativo.
 */
function inyectarBodyPedido(requestParams, context, ee, next) {
  if (!Array.isArray(context.vars.pedidoItems) || context.vars.pedidoItems.length === 0) {
    return next(new Error('[Inyectar Pedido] context.vars.pedidoItems no contiene ítems válidos'));
  }

  requestParams.json = {
    items: context.vars.pedidoItems
  };

  return next();
}

/**
 * Valida que POST /api/cliente/pedidos retorne 201 Created, calcule costo en backend
 * y respete la regla de tiempo estimado (máximo de preparación, no la suma).
 */
function validarPedidoRegistrado(requestParams, res, context, ee, next) {
  let data;
  try {
    data = parsearJsonRespuesta(res, ee, 'Crear Pedido');
  } catch (err) {
    return next(err);
  }

  if (res.statusCode !== 201) {
    return next(new Error(`[Crear Pedido] Se esperaba HTTP 201 y se recibió ${res.statusCode}`));
  }

  if (!data || data.status !== 'ok' || !data.pedido || !data.pedido.id) {
    return next(new Error('[Crear Pedido] Estructura de respuesta inválida en pedido creado'));
  }

  if (Number(data.pedido.costo_total) <= 0) {
    return next(new Error(`[Crear Pedido] costo_total inválido: ${data.pedido.costo_total}`));
  }

  if (
    Number(context.vars.tiempoEsperadoMax) > 0 &&
    Number(data.pedido.tiempo_estimado) !== Number(context.vars.tiempoEsperadoMax)
  ) {
    return next(
      new Error(
        `[Crear Pedido] Regla de tiempo_estimado incumplida: esperado ${context.vars.tiempoEsperadoMax} (máximo), recibido ${data.pedido.tiempo_estimado}`
      )
    );
  }

  ee.emit('counter', 'qa.pedidos_creados_ok', 1);
  return next();
}

/**
 * Valida estrictamente que las rutas negativas de seguridad (RNF-05) respondan 403 Forbidden.
 */
function validarRespuesta403(requestParams, res, context, ee, next) {
  if (res.statusCode >= 500) {
    ee.emit('counter', 'qa.errores_5xx', 1);
    return next(new Error(`[Seguridad RNF-05] Error 5xx en ${requestParams.url}: HTTP ${res.statusCode}`));
  }

  if (res.statusCode !== 403) {
    return next(
      new Error(
        `[Seguridad RNF-05] Fuga de acceso en ${requestParams.url}: se esperaba HTTP 403 y se recibió ${res.statusCode}`
      )
    );
  }

  ee.emit('counter', 'qa.seguridad_403_ok', 1);
  return next();
}

module.exports = {
  inicializarEscenario,
  exigirTokenMesa,
  validarAccesoQR,
  validarSesionCliente,
  prepararPedidoDesdeCarrito,
  inyectarBodyPedido,
  validarPedidoRegistrado,
  validarRespuesta403
};
