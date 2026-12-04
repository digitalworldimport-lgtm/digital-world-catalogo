# ORDEN 45 — Conciliación comercial y preparación de V3
Fecha: 03/12/2026
Estado: conciliación de datos comerciales completada; no se aplicaron escrituras porque no se encontraron diferencias comerciales efectivas.

## Referencias verificadas
- Fuente V2: catálogo comercial, commit main observado: 686e85420059e04eaf1a046f1716feef207ee32e.
- Laboratorio V3: rama catalogo-v2-laboratorio, commit: 8fde67781531c107167c1f181dccccf64869086c.
- API V2: https://digital-world-catalogo.pages.dev/api/catalog-prices
- API laboratorio: https://digital-world-catalogo-v2-lab.pages.dev/api/catalog-prices
- Contenido de variantes V3: https://digital-world-catalogo-v2-lab.pages.dev/api/catalog-content

## Conciliación de catálogo
- products.js: 62 registros en cada versión (60 productos comerciales y 2 colecciones), conjuntos de IDs iguales, cero duplicados.
- D1/API: 60/60 filas en cada versión, cero filas faltantes o huérfanas y cero diferencias en campos comerciales de precio, promoción y disponibilidad.
- Ambas versiones: 57 activos, 3 inactivos (DW-SON-004, DW-SON-015, DW-SON-028), 9 precios regulares NULL preservados como “consultar”; no se convirtieron a cero. 50 promociones activas.
- Categorías/subcategorías: 14 registros comparados, iguales. La API V3 incluye asociaciones explícitas para 11 variantes y mantiene los IDs de grupo PORT-INT y PORT-REA.
- Nombres/categorías/delivery estáticos: sin discrepancias. V3 contiene 11 descripciones adicionales que no existen en el código V2; se conservan como contenido V3 ya aprobado, pero no se certifican contra una descripción comercial V2 inexistente.
- Seis referencias de imagen cambiaron de PNG a WebP en V3 (cinco assets únicos, uno reutilizado por colección y producto). Los cinco assets existen en el árbol del commit 8fde677. En HTTPS de laboratorio se observaron completos: PORT-INT y PORT-REA 1080×1440; coche, carpa y cocinita 1086×1448. No se alteraron las imágenes aprobadas.

## Módulo 07 — verificación técnica de lote separado
- Tres carpetas piloto: PIONEER TS-1698G, PIONEER TS-A6996S y SCP CAR AUDIO P-SCP-70.4; 5 PNG finales cada una. Más 4 PNG previamente cerrados de YET-R20: total 19 archivos.
- Los 19 archivos se recuperaron de Drive y se verificaron como PNG con dimensiones 1080×1440; se calculó SHA-256 sobre cada descarga. Las cuatro huellas YET-R20 coinciden con las registradas en la Bitácora. Las tres portadas examinadas conservan los datos documentados: TS-1698G 750 W MAX; TS-A6996S 1200 W MAX (se excluyó la caja 1500 W); P-SCP-70.4 1600 W MAX, Clase AB de 4 canales, serie PLATINIUM.
- Carpetas: https://drive.google.com/drive/folders/1-zAJH0g27O5gHEKqIPhk1pt8b4gAOLfd ; https://drive.google.com/drive/folders/1DfjWLBxCTZNFW3RiDcFcVBCp2XMnUC_8 ; https://drive.google.com/drive/folders/1vBKi1q3CGJItziHa9BzjSIJq7gRJXpVY ; https://drive.google.com/drive/folders/1oHJdV49J-MsDwGM_2EpmxQa_508LsBNR
- No se incorporaron a V3. Las fichas siguen POR CONCILIAR: faltan IDs, categorías, precios/ofertas autorizadas y, según producto, disponibilidad/variante/especificaciones cotejadas. Se mantienen separadas de los 60 productos comerciales.

## Manifiesto SHA-256 calculado desde las descargas actuales de Drive
TS-1698G: 01 af61ea7b56e8581165c640b97d214e26a6f7899296ff9ce8c29515b830699724; 02 ea6b1e6a436785e3d7b736e03b3bbfe1bd08f85d85a5f5813a0f752bc526253f; 03 23b886158b2980f3858dc7e288acc2d442cdeca3460573053309d9a68c668cb8; 04 f87be10e4db2a83e555f0339bacff28d26f6ea3f5b729d6e2dcdd0dbe54db815; 05 8a5a23c89a855466c28c5442da632de8e71c0677367f6913348c8b0d5583a3bd.
TS-A6996S: 01 3a93e4b19b15c17176ecd93b6db6a290d18154e4b70d57b25ef8534163decf8c; 02 f891baceeb11d620bc58852c097a5012cfd7a241a68946bf242304b6d452e30d; 03 bd9880bf1ad6449b15834886e52d7844910f4fcadc7c048e3df8939adcd5f082; 04 896ac2f89b6bdbacaa2dadb74097ad9a2b9d09fac7a7fbb688d8f467af68219d; 05 19d5e62e347ee57c6f9cfab5cd41580eba3cac0d10eaf871780b7e1fde751eda.
P-SCP-70.4: 01 23358ce7eac5226007ea8bb339e9c762cf50336eab4a011785e28a267dd88cd7; 02 63a6912bf6df5b05ad4a014ff61fb8720cfc3da0533114ff0aec3d7f5b8bb9c4; 03 c9b0ce94151ea15167e00a814104fb6bf7c81a7583405b8d6eb95d15c3f6665a; 04 bcb658512df312b99b9e7773473d8e38f864641241c35ff58478b1cf7ea6ebc4; 05 02c62701f1616fa85061a27dff079f41396885ed88abc8db8e5cde77063e39dc.
YET-R20 (coincidencias Bitácora 4/4): 01 9da08d5586e001e4b8d305f77b7e8bdbc9bf4b98914c34c17fe70a828e8b2414; 02 a1275b877db759e983115cada50a8fe4e1cca42b7d12682440185ebf54b51001; 03 69a7f0f07634134566733381bfcc21ffa4b2aabb6dfb71135729147f1d3c7c1a; 04 7fa4d813c2ff3d9035114f6ac84e0db4a574db647091c108b80f8128a316ccbe.

## Respaldos, migración y publicación
- Reutilizados sin alterar: export del laboratorio catalog-lab-baseline.sql (36,763 bytes), bases aisladas state/v3 y restored-state/v3, y verify_restore_and_rollback.py. El cierre O44 registrado informa integrity_check=ok, foreign_key_check=0, precios=60, activos=57, NULL=9, contenido=14 categorías y 3 tablas; sintético DW-REB-999 ausente tras restauración/reversión.
- Procedimiento existente: docs/ORDEN44-ACTIVACION-Y-REVERSIÓN.md. La copia de procedimiento se conserva como O44; sus referencias de commits son históricas. Para cualquier activación hay que comprobar los hashes y deployments actuales antes de actuar. Reversión es por código/deployment a V2; no ejecutar DROP ni borrar datos.
- El ensayo vigente es local/aislado. No existe export reciente de D1 productiva, y la D1 productiva aún carece del esquema CRUD V3. La migración del esquema productivo no se ensayó sobre un export productivo actual ni se ejecutó. Esto queda pendiente y requiere autorización específica antes de una ventana comercial.

## Seguridad / cambios efectuados en O45
Solo consultas GET/lectura y validaciones de archivos. No se escribieron productos, precios, promociones ni fotos en V3; no se modificaron V2, producción, main ni D1 productiva. Sin despliegues ni costos.


## Procedimiento de activación / reversión actualizado para O45
1. Requiere autorización comercial expresa, sin inferirla de esta conciliación. Antes de una ventana, confirmar de nuevo en Cloudflare el proyecto V2, deployment estable, rama y commit; la URL comercial no se cambia.
2. Congelar edición de catálogo y respaldar código, imágenes y export D1 productiva vigente, guardando fecha y SHA-256. Verificar que el export se puede leer y restaurar en una copia desechable.
3. En una copia aislada recién creada desde ese export, correr las migraciones aditivas 0002–0007 en orden; repetir para probar idempotencia; validar integrity_check, foreign_key_check, IDs, relaciones, precios NULL, activos, fotos y enlaces. Guardar restauración previa y salida de pruebas. No probar con la D1 productiva.
4. No habilitar el panel comercial hasta resolver la falta de esquema CRUD en D1 productiva y aprobar por separado la ejecución de migración. Esta etapa requiere autorización explícita para D1; sin ella, no hay activación.
5. Solo después de verificar backup/restauración y aprobación, desplegar el commit de laboratorio aprobado desde Pages sin cambiar dominio. Verificar API, enlaces/metadata, imágenes, acceso administrativo, privacidad mayorista, regresión y WhatsApp sin envío.
6. Criterio de reversión: si falla una comprobación o se detecta pérdida de condiciones V2, volver al deployment V2 verificado en Cloudflare; conservar D1 y sus tablas aditivas, detener escrituras, no ejecutar DROP. Comprobar HTTP 200 del catálogo, precios, enlaces y WhatsApp V2.
7. Estado anclado en O45: laboratorio 8fde67781531c107167c1f181dccccf64869086c; fuente de productos V2/main 686e85420059e04eaf1a046f1716feef207ee32e. Los deployments y hashes de respaldo deben comprobarse otra vez en la fecha de activación.
