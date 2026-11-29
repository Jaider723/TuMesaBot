// Gestor centralizado de Socket.IO para comunicación en tiempo real con Cocina, Meseros y Clientes
const cookieParser = require('cookie-parser');
const env = require('../config/env');
const { COCINA_COOKIE_NAME } = require('../middlewares/staffAuth');
const { verificarCookieMesa } = require('../middlewares/mesaAuth');

const SALA_COCINA = 'cocina_meseros';

let ioInstance = null;

/**
 * Inicializa Socket.IO con autenticación dual por cookie firmada (canal 'cocina' o 'cliente')
 * evitando colisiones cuando un mismo navegador posee ambas cookies.
 */
function initSocket(io) {
  ioInstance = io;
  const parseCookies = cookieParser(env.COOKIE_SECRET);

  io.use((socket, next) => {
    parseCookies(socket.request, {}, async (err) => {
      if (err) {
        return next(new Error('No autorizado'));
      }

      try {
        const canal =
          socket.handshake.auth && socket.handshake.auth.canal === 'cliente'
            ? 'cliente'
            : 'cocina';

        if (canal === 'cocina') {
          const signedCookies = socket.request.signedCookies || {};
          if (signedCookies[COCINA_COOKIE_NAME] === 'authenticated') {
            socket.data = { rol: 'cocina' };
            return next();
          }
          return next(new Error('No autorizado'));
        }

        // Canal 'cliente': revalida cookie firmada y sesion_version en PostgreSQL
        const mesa = await verificarCookieMesa(socket.request);
        if (mesa) {
          socket.data = {
            rol: 'cliente',
            mesaId: mesa.id,
            mesaNumero: mesa.numero
          };
          return next();
        }

        return next(new Error('No autorizado'));
      } catch (authError) {
        return next(new Error('No autorizado'));
      }
    });
  });

  // Unir cada socket autenticado a su sala correspondiente según rol
  io.on('connection', (socket) => {
    if (socket.data && socket.data.rol === 'cocina') {
      socket.join(SALA_COCINA);
    } else if (socket.data && socket.data.rol === 'cliente') {
      socket.join(`mesa_${socket.data.mesaId}`);
    }
  });
}

/**
 * Emite un nuevo pedido confirmado hacia todos los paneles de cocina conectados.
 */
function emitNuevoPedido(pedido) {
  if (!ioInstance) return;
  ioInstance.to(SALA_COCINA).emit('nuevo_pedido', pedido);
}

/**
 * Emite la notificación de pedido listo hacia la sala de cocina
 * y de forma privada a los clientes conectados en la mesa correspondiente.
 */
function emitPedidoListo({ pedidoId, mesaId, mesaNumero, estado = 'listo', completado_en }) {
  if (!ioInstance) return;

  ioInstance.to(SALA_COCINA).emit('pedido_listo', {
    pedidoId,
    mesaId,
    mesaNumero,
    estado,
    completado_en
  });

  ioInstance.to(`mesa_${mesaId}`).emit('pedido_listo', {
    pedidoId,
    mesaId,
    mesaNumero,
    estado,
    completado_en,
    mensaje: `¡Tu pedido #${pedidoId} está listo en cocina! Un mesero lo llevará a tu Mesa #${mesaNumero} en breve.`
  });
}

/**
 * Emite una nueva alerta (asistencia de mesero o pedido listo) a la sala cocina_meseros.
 */
function emitNuevaAlerta(alerta) {
  if (!ioInstance) return;
  ioInstance.to(SALA_COCINA).emit('nueva_alerta', alerta);
}

/**
 * Notifica a todos los paneles conectados que una alerta ya fue atendida.
 */
function emitAlertaAtendida({ alertaId, atendida = true }) {
  if (!ioInstance) return;
  ioInstance.to(SALA_COCINA).emit('alerta_atendida', {
    alertaId,
    atendida
  });
}

/**
 * Expulsa inmediatamente las conexiones Socket.IO asociadas a una mesa liberada.
 */
function desconectarMesa(mesaId) {
  if (!ioInstance) return;
  ioInstance.in(`mesa_${mesaId}`).disconnectSockets(true);
}

module.exports = {
  SALA_COCINA,
  initSocket,
  emitNuevoPedido,
  emitPedidoListo,
  emitNuevaAlerta,
  emitAlertaAtendida,
  desconectarMesa
};
