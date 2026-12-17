# Consulta del cliente
Sin cambios al emisor Windows ni al QR de recojo. El panel crea un enlace solo al pulsar «Enviar enlace por WhatsApp». La confirmación y el envío se hacen en WhatsApp, no automáticamente. Si el pedido no tiene un teléfono, se elige el destinatario ahí.

La consulta muestra estado, total, abono, saldo y formatos A0–A6 cuando aparecen como líneas identificables. Los nombres de trabajos personalizados, comentarios, fotos, nombre y teléfono del cliente, identificador interno y código de recojo se mantienen privados. Tras el recojo, el enlace muestra el estado actualizado si el registro sigue guardado. Desactivar el enlace lo invalida; se puede crear otro sin cambiar el QR. Todo poseedor del enlace puede leer este resumen; no compartirlo fuera de la conversación con el cliente.

## Activar
1. Confirmar el proyecto de Trabajos por entregar (`gyvztqpvgtinxoqhyfbw`), el esquema de `pedidos_pendientes` (en particular UUID de pedido y dueño) y que `grafiplot_consulta_private` no sea ni vaya a ser un esquema expuesto por la API.
2. Ejecutar primero la migración aditiva `grafiplot_consulta_trabajo.sql` en una copia de prueba con los roles reales. No cambia la tabla de pedidos ni sus políticas y no copia ningún pedido existente.
3. Aplicar en el proyecto correcto, verificar las funciones y sus permisos, y publicar esta rama solo después. Probar desde el panel, con un trabajo de ejemplo sin datos reales, y desde una sesión separada sin login. Verificar saldo cero, recojo, revocación y que no hay acceso con un enlace inexistente; no enviar un mensaje real. No exponer el esquema privado ni publicar claves de servidor.
4. Para suspender la consulta sin tocar los pedidos, retirar EXECUTE de `public.grafiplot_consulta_leer(text)` para los roles `anon` y `authenticated` y revertir el cambio web por separado.

## Pruebas aisladas
Con `@electric-sql/pglite`, `jsdom` y `@babel/parser` instalados en un entorno de desarrollo:
`node tools/test-consulta.cjs` y `node tools/validate-web.cjs`.
Los fixtures son sintéticos; estas pruebas no son una verificación de producción.
