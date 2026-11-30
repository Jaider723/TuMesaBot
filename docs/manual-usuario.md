# Manual de Usuario — Tu Mesa Bot (`v1.0.0`)

Este manual describe el funcionamiento de **Tu Mesa Bot** para sus tres perfiles de uso: **Comensal**, **Cocina / Meseros** y **Administrador**.

* **URL de producción:** `https://tumesabot.onrender.com`
* **Requisitos técnicos:** Navegador web moderno (Chrome, Safari, Edge o Firefox) en celular, tableta o computador. No requiere instalación de aplicaciones.

> **Nota sobre entornos gratuitos (Render Free Tier):** Si la aplicación lleva más de 15 minutos sin actividad, la primera apertura del día puede tardar entre 30 y 50 segundos mientras el servidor se activa. Una vez activa, la respuesta es inmediata.

---

## 1. Guía para el Comensal (Cliente en Mesa)

### 1.1. Ingreso mediante código QR
1. Escanea con la cámara de tu celular el código QR ubicado en la mesa.
2. El navegador abrirá el enlace seguro de la mesa y te redirigirá automáticamente a `/chat`.
3. En la parte superior verás identificado tu número de mesa (por ejemplo, **Mesa #1**) y el mensaje de bienvenida del asistente.

*(Por seguridad, tu sesión tiene una duración de **2 horas** y el código secreto del QR no queda visible en la barra de direcciones).*

### 1.2. Consultar el menú y armar el pedido
Puedes interactuar con el asistente usando los botones rápidos o escribiendo en lenguaje natural en el cuadro de mensaje:

* **Ver la carta:** Presiona el botón de menú o escribe *"ver menú"* / *"qué tienen"*.
* **Pedir platos, bebidas y notas personalizadas:** Puedes incluir cantidades y preferencias en una sola frase. Ejemplos:
  * `"Quiero 2 hamburguesas artesanales sin cebolla y 1 limonada de coco con poco hielo"`
  * `"1 bandeja paisa y 2 cervezas club colombia"`
  * `"Una porción de empanadas"`
* **Selección ante productos similares:** Si pides un nombre genérico que coincide con más de un plato (por ejemplo, *"quiero una hamburguesa"* cuando existen *Hamburguesa Artesanal Especial* y *Hamburguesa doble*), el asistente mostrará opciones rápidas para que elijas exactamente cuál deseas agregar.
* **Modificar o quitar ítems:** Puedes ajustar cantidades o eliminar productos desde el resumen del carrito o escribiéndole al bot antes de confirmar.

### 1.3. Revisar costo, tiempo estimado y confirmar
1. Revisa el resumen de tu pedido antes de enviarlo:
   * **Costo total:** Calculado automáticamente con los precios vigentes del menú.
   * **Tiempo estimado:** Corresponde al tiempo de preparación del plato que más demora en cocina (los platos se preparan en paralelo, no se suman los tiempos).
2. Pulsa **Confirmar pedido** (o escribe *"confirmar"*).
3. El asistente te confirmará el número de orden registrado (ej. **Pedido #1**) y la comanda aparecerá al instante en el panel de cocina.

### 1.4. Notificación automática de pedido listo
Mantén abierta la pestaña de `/chat`. Cuando cocina termine de preparar tu orden, aparecerá automáticamente una tarjeta verde destacada en la conversación:
> **🍽️ ¡Pedido #X listo!** — *Tu pedido ya salió de cocina y un mesero lo llevará a tu mesa en breve.*

### 1.5. Solicitar asistencia de un mesero
Si necesitas cubiertos, servilletas, la cuenta o tienes una consulta fuera del menú:
1. Pulsa el botón **Llamar Mesero** en la interfaz del chat.
2. Se enviará una alerta inmediata al tablero del personal indicando tu número de mesa.

### 1.6. Pantalla de sesión expirada o inválida
Si ves el aviso **"Sesión de mesa inválida o expirada"**, significa que transcurrieron más de 2 horas, intentaste abrir `/chat` directamente sin escanear el código, o el personal liberó la mesa al finalizar un turno. Basta con escanear nuevamente el código QR físico de tu mesa para iniciar una sesión nueva.

---

## 2. Guía para Personal de Cocina y Meseros (`/cocina`)

### 2.1. Inicio de sesión
1. Ingresa a `https://tumesabot.onrender.com/cocina` desde la pantalla de cocina o una tableta.
2. Introduce el **PIN de acceso** configurado para el personal (`COCINA_PIN`) y pulsa **Ingresar**.
3. Verifica en la barra superior que el indicador de conexión en tiempo real aparezca activo.

### 2.2. Gestión de comandas (Cocina)
* Cada vez que una mesa confirma un pedido, la tarjeta de comanda aparece automáticamente en la columna principal con alerta sonora y muestra:
  * Número de pedido y número de mesa.
  * Listado de platos, bebidas, cantidades y notas especiales resaltadas (ej. *"sin cebolla"*).
  * Hora de ingreso y tiempo estimado.
* Al terminar la preparación, pulsa **Marcar Listo**:
  1. La comanda sale de la lista de pendientes.
  2. Se genera una alerta automática para los meseros en la columna lateral.
  3. Se envía el aviso en vivo al chat del comensal en su celular.

### 2.3. Gestión de alertas (Meseros)
En la columna de **Alertas para Meseros** se muestran en tiempo real dos tipos de avisos:
* **Solicitud de asistencia:** Cuando un comensal pulsa *Llamar Mesero* en su chat.
* **Pedido listo para recoger:** Cuando cocina finaliza una comanda.

Una vez atendida la mesa o entregado el plato, pulsa **Atender / Marcar atendida** para despejar la alerta de todas las pantallas conectadas.

### 2.4. Liberar sesión de mesa al cambio de turno
Al pie de la columna de alertas se encuentra el bloque **Mesas Activas · Liberar Sesión**:
1. Cuando los clientes se retiren de una mesa, pulsa **Liberar Mesa #X** y confirma el cuadro de diálogo.
2. El sistema invalida de inmediato todas las sesiones y conexiones abiertas en los celulares de los clientes anteriores.
3. El código QR impreso en la mesa **no cambia**: los nuevos comensales simplemente lo escanean y obtienen una sesión limpia.

### 2.5. Cierre de sesión
Al terminar la jornada, pulsa **Cerrar sesión** en la esquina superior derecha para revocar el acceso en ese dispositivo.

---

## 3. Guía para el Administrador (`/admin`)

### 3.1. Inicio de sesión
1. Ingresa a `https://tumesabot.onrender.com/admin`.
2. Digita la contraseña administrativa (`ADMIN_PASSWORD`) y accede al panel.

### 3.2. Gestión del Menú (Platos y Bebidas)
En la pestaña de **Menú** puedes mantener actualizada la oferta del restaurante:

* **Crear producto:** Completa nombre, categoría (*Plato* o *Bebida*), descripción, precio en COP y tiempo de preparación en minutos, y guarda los cambios. El producto queda disponible inmediatamente para el chatbot.
* **Editar producto:** Pulsa **Editar** en la fila deseada, modifica los campos en el formulario y guarda la actualización.
* **Desactivar / Reactivar (borrado lógico):** Pulsa **Desactivar** cuando un plato se agote temporalmente o ya no se ofrezca, conservando el historial de pedidos pasados. Puedes volver a mostrarlo en cualquier momento con **Reactivar**.
* **Eliminar definitivamente:** Pulsa **Eliminar** y confirma la acción para borrar permanentemente un producto creado por error.
  * *Protección de integridad:* Si el producto ya fue incluido en al menos un pedido histórico, el sistema impedirá su borrado físico y te indicará usar **Desactivar** para preservar la consistencia de los registros.

### 3.3. Gestión de Mesas y Códigos QR
En la pestaña **Mesas y QRs** puedes administrar los puntos de atención:

* **Crear mesa:** Ingresa el número de mesa y pulsa crear. El sistema genera un token criptográfico único y su imagen QR correspondiente. Si el número correspondía a una mesa desactivada anteriormente, esta se reactiva rotando automáticamente su token secreto.
* **Descargar QR:** Utiliza el botón de descarga en la tarjeta de la mesa para obtener la imagen lista para imprimir y colocar en el restaurante.
* **Probar enlace:** El botón **Probar enlace** abre directamente la URL del QR en una nueva pestaña para verificar el acceso al chat.
* **Desactivar mesa:** Inhabilita una mesa fuera de servicio bloqueando inmediatamente cualquier acceso con su QR anterior sin borrar el historial de pedidos.

---

## 4. Solución de Problemas Frecuentes

| Situación | Causa habitual | Solución |
| :--- | :--- | :--- |
| Al abrir el enlace el navegador tarda varios segundos la primera vez. | Activación desde suspensión (*cold start*) del plan gratuito de Render. | Esperar 30–50 segundos o abrir `/api/health` unos minutos antes de iniciar la operación. |
| Un cliente ve "Sesión inválida o expirada" al recargar `/chat`. | Pasaron más de 2 horas desde el escaneo o cocina presionó **Liberar Mesa**. | Escanear nuevamente el código QR físico de la mesa. |
| No se escucha sonido de alerta en `/cocina`. | El navegador bloquea audio automático hasta la primera interacción del usuario. | Hacer clic en cualquier parte del panel de cocina y verificar el volumen del dispositivo. |
| El panel `/admin` no deja eliminar permanentemente un producto. | El producto tiene pedidos históricos asociados en la base de datos. | Usar el botón **Desactivar** para ocultarlo del menú sin afectar el historial. |