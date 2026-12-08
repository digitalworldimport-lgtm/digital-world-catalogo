# Orden 44 — procedimiento de activación comercial y reversión a V2

**Estado: preparado para evaluación; no ejecutado.** Este procedimiento no autoriza publicación ni cambios en producción.

## Estado de referencia

- Laboratorio V3: rama `catalogo-v2-laboratorio`, commit base `6cd14832fbe9d695468d6d15c85a40935c46c0d1`.
- Main/V2 de referencia del Archivo Maestro: `e9c60387486e18d67534a678bb5777e86455aa8e`.
- Enlace comercial vigente: https://digital-world-catalogo.pages.dev/
- La lectura de la D1 productiva encontró `_cf_KV` y `catalog_prices`; faltan las tablas de contenido, historial, configuración e inicio de sesión que consume el administrador V3. La cadena 0002–0007 pasó en una copia SQLite con el DDL productivo, pero no se aplicó a la D1 productiva.

## Activación, solo después de autorización expresa

1. Registrar la autorización del propietario y congelar cambios del catálogo durante la ventana.
2. En Cloudflare, verificar el proyecto Pages que sirve la URL comercial, su último despliegue V2 y el commit exacto para reversión. No cambiar la URL.
3. Crear respaldo fechado y SHA-256 del código y exportación de D1 productiva; mantener una copia de restauración separada. Confirmar lectura del respaldo e integridad antes de cualquier escritura.
4. Repetir en una copia aislada la migración secuencial 0002–0007 con el export productivo vigente; validar conteos, NULL, precios, relaciones y recuperación.
5. Solo con autorización específica para D1, aplicar migraciones aditivas al entorno comercial en orden, verificar integridad y no convertir NULL en cero. No ejecutar el rollback que elimina tablas.
6. Publicar el commit revisado mediante el flujo Pages autorizado, conservando la rama y el deployment V2 previo. No publicar directamente desde la copia local.
7. Verificar el dominio comercial: páginas, APIs, enlaces individuales/OG, sesión administrativa, precios, variantes, imágenes, WhatsApp sin envío, datos mayoristas no públicos y regresión visual.
8. Documentar commit, deployment ID, D1 migrada, respaldo y resultado. Si falla una comprobación, iniciar reversión a V2.

## Reversión inmediata a V2

1. Usar Cloudflare Pages para volver al deployment V2 verificado en el preflight; conservar el enlace comercial vigente.
2. Mantener el esquema D1 aditivo y sus datos. La reversión operacional consiste en volver el código a V2; no borrar tablas ni ejecutar `DROP`.
3. Verificar respuesta HTTP, catálogo V2, precios, enlaces individuales y consultas comerciales. Si hay datos inconsistentes, detener escrituras y restaurar desde el respaldo aprobado en una operación autorizada.
4. Registrar el deployment revertido, tiempos y validaciones.

## Productos del módulo 07 y fotografías

Seguir `docs/ORDEN44-FLUJO-IMAGENES.md`: aprobar y respaldar originales; simular primero el importador con `--rama catalogo-v2-laboratorio`; revisar conflictos; aplicar solo tras aprobación; verificar SHA y HTTP 200/tipo de imagen; luego asignar rutas `assets/...` en el panel. Todo producto nuevo queda inactivo y sin precio hasta revisión. No usar `main`, R2 ni credenciales en navegador.

## Bloqueo previo a producción

La D1 productiva aún no tiene el esquema requerido por V3. No activar el panel comercial ni habilitar escrituras hasta completar el ensayo sobre export vigente y, con autorización expresa, aplicar y verificar la migración aditiva. Este documento es una preparación; ninguna publicación ni cambio de base productiva ocurrió.
