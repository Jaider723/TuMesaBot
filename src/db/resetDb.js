// Script de restauración limpia de la base de datos para pruebas y sustentación
const crypto = require('crypto');
const pool = require('./pool');

// Catálogo semilla para pruebas y sustentación (7 productos)
const PRODUCTOS_SEMILLA = [
  {
    nombre: 'Bandeja Paisa Tradicional',
    categoria: 'plato',
    descripcion: 'Frijoles con garra, arroz blanco, carne molida, chicharrón crocante, huevo frito, tajada de plátano maduro y arepa antioqueña.',
    precio: 28000.00,
    tiempo_preparacion: 20
  },
  {
    nombre: 'Hamburguesa Artesanal Especial',
    categoria: 'plato',
    descripcion: 'Carne de res 180g a la parrilla, tocineta ahumada, queso cheddar fundido, lechuga, tomate y salsa de la casa en pan brioche.',
    precio: 22000.00,
    tiempo_preparacion: 15
  },
  {
    nombre: 'Hamburguesa doble',
    categoria: 'plato',
    descripcion: 'Doble queso cheddar, pepinillos, pan brioche, doble carne 100% angus.',
    precio: 28000.00,
    tiempo_preparacion: 9
  },
  {
    nombre: 'Ajiaco Santafereño',
    categoria: 'plato',
    descripcion: 'Sopa típica con tres variedades de papa, pechuga de pollo desmechada, mazorca tierna, guascas, servida con alcaparras y crema de leche.',
    precio: 25000.00,
    tiempo_preparacion: 18
  },
  {
    nombre: 'Porción de Empanadas Colombianas (5 und)',
    categoria: 'plato',
    descripcion: 'Crujientes empanadas de maíz rellenas de carne y papa criolla, acompañadas de ají casero y limón.',
    precio: 12000.00,
    tiempo_preparacion: 10
  },
  {
    nombre: 'Limonada de Coco Frappé',
    categoria: 'bebida',
    descripcion: 'Refrescante bebida cremosa preparada al momento con jugo de limón natural, leche condensada y crema de coco.',
    precio: 9000.00,
    tiempo_preparacion: 5
  },
  {
    nombre: 'Cerveza Club Colombia Dorada',
    categoria: 'bebida',
    descripcion: 'Cerveza lager premium servida bien fría (botella 330ml).',
    precio: 8000.00,
    tiempo_preparacion: 2
  }
];

function mostrarUsoYAborta() {
  console.error('\n⚠️  ACCIÓN PROTEGIDA: Este script truncará y restaurará tablas de PostgreSQL.');
  console.error('Debes confirmar explícitamente pasando la bandera --confirm.\n');
  console.error('Modos disponibles:');
  console.error(`  1) Reinicio completo (recrea 3 mesas con nuevos QRs y ${PRODUCTOS_SEMILLA.length} productos semilla):`);
  console.error('     npm run db:reset -- --confirm\n');
  console.error('  2) Reinicio conservando QRs impresos (mantiene mesas y tokens, reinicia sesion_version=1):');
  console.error('     npm run db:reset:keep-qr\n');
  process.exit(1);
}

async function resetDb() {
  const args = process.argv.slice(2);
  const confirmado = args.includes('--confirm');
  const mantenerMesas = args.includes('--keep-mesas');

  if (!confirmado) {
    mostrarUsoYAborta();
    return;
  }

  let client = null;

  try {
    console.log('🔄 Iniciando restauración controlada de la base de datos...');
    client = await pool.connect();
    await client.query('BEGIN');

    let totalMesas = 0;

    if (mantenerMesas) {
      console.log('🛡️  Modo conservando QRs: limpiando alertas, pedidos y productos...');
      await client.query(
        'TRUNCATE TABLE alertas, detalle_pedido, pedidos, productos RESTART IDENTITY CASCADE;'
      );
      await client.query('UPDATE mesas SET sesion_version = 1;');

      const { rows: countRows } = await client.query('SELECT COUNT(*)::int AS total FROM mesas;');
      totalMesas = countRows[0].total;
    } else {
      console.log('🧹 Modo completo: limpiando todas las tablas y reiniciando secuencias...');
      await client.query(
        'TRUNCATE TABLE alertas, detalle_pedido, pedidos, productos, mesas RESTART IDENTITY CASCADE;'
      );

      for (const numero of [1, 2, 3]) {
        const tokenSecreto = crypto.randomBytes(32).toString('hex');
        await client.query(
          'INSERT INTO mesas (numero, token_secreto, sesion_version, activa) VALUES ($1, $2, 1, TRUE);',
          [numero, tokenSecreto]
        );
      }
      totalMesas = 3;
    }

    for (const prod of PRODUCTOS_SEMILLA) {
      await client.query(
        `INSERT INTO productos (nombre, categoria, descripcion, precio, tiempo_preparacion, activo)
         VALUES ($1, $2, $3, $4, $5, TRUE);`,
        [prod.nombre, prod.categoria, prod.descripcion, prod.precio, prod.tiempo_preparacion]
      );
    }

    await client.query('COMMIT');

    console.log('\n✅ Base de datos restaurada exitosamente.');
    console.log(`   - Modo: ${mantenerMesas ? 'Conservando mesas y QRs existentes (sesion_version = 1)' : 'Reinicio completo con tokens nuevos'}`);
    console.log(`   - Mesas disponibles: ${totalMesas}`);
    console.log(`   - Productos semilla restaurados: ${PRODUCTOS_SEMILLA.length}\n`);
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => { });
    }
    console.error('❌ Error durante la restauración de la base de datos:', error);
    process.exitCode = 1;
  } finally {
    // Liberar primero el cliente transaccional antes de cerrar el pool completo
    if (client) {
      client.release();
    }
    await pool.end();
  }
}

if (require.main === module) {
  resetDb();
}

module.exports = resetDb;