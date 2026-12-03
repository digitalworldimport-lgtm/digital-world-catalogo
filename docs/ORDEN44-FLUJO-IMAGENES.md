# Orden 44 — flujo verificable de fotografías en laboratorio

1. Aprobar las fotografías finales del módulo 07 y conservar el respaldo original.
2. Preparar una carpeta por producto con nombres finales únicos; no sobrescribir archivos existentes.
3. Antes de cargar, confirmar que la rama de laboratorio sigue en el commit revisado y crear un respaldo/manifiesto SHA-256.
4. Ejecutar tools/subir_imagenes.py primero en simulación (sin --aplicar), usando explícitamente --rama catalogo-v2-laboratorio. Revisar que cada archivo aparezca como pendiente o ya existente, y que no haya conflictos.
5. Para aplicar, ejecutar el mismo comando con --aplicar y --rama catalogo-v2-laboratorio; el token de GitHub se conserva únicamente en el entorno local autorizado y nunca se copia al navegador, a un formulario, repositorio, chat o log.
6. Verificar el commit generado, los SHA de los archivos y HTTP 200 + tipo de imagen en el dominio de laboratorio.
7. Desde el panel autenticado, asignar las rutas assets/...; el panel verifica las rutas con HEAD antes de guardar. Todo producto nuevo permanece inactivo y sin precio hasta la revisión comercial.
8. No ejecutar el importador con --rama main. La opción --rama debe quedar explícita para cada lote; no reemplazar imágenes existentes ni borrar respaldos.

Comandos de referencia (PowerShell; token solo en el entorno local autorizado):
- python tools/subir_imagenes.py <carpeta-aprobada> --rama catalogo-v2-laboratorio
- python tools/subir_imagenes.py <carpeta-aprobada> --rama catalogo-v2-laboratorio --aplicar

La carga directa de bytes desde el navegador no se implementa: requeriría enviar una credencial de escritura al cliente. El procedimiento mantiene la fuente estática existente, no activa R2 ni añade servicios o costos.
