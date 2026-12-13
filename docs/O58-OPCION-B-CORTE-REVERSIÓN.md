# O58 — Opción B: preparación de corte y reversión

**Estado: procedimiento preparado; no ejecutado.** No autoriza migraciones, publicación ni cambios en producción, `main` o D1 productiva.

## Referencias y límites

- Candidato de trabajo aislado: rama `v8-o58-opcion-b`, commit `87c874353839913e5b7a3981f3203461189a23cb`, árbol `a2af6e90c483e44c4e6c40a8f2cd8d934db1e2d4`.
- Base de arquitectura opción B aprobada: `f0041844084dc39ff58708041199a931a93c98e6`.
- Respaldo canónico r3.1: 4.203.762 bytes, SHA-256 `f884362cac9d252fdb064f93440a9bd89a297ac54253f821763b02f51a8a3ba3`; 13/13 hashes internos verificados en el registro vigente. No restaurar nuevamente mientras falte capacidad de ejecutar las comprobaciones pendientes.
- M1, M2 y M3 aprobados se conservan sin modificaciones.
- D1 histórica declarada en el Archivo Maestro: `digital-world-catalogo-lab-aislado`, UUID `beebb0e3-aea7-4f5a-be0f-f216f4e8b4b0`. No es la D1 nueva que requiere O58-B. Su estado/aislamiento actual no se pudo confirmar desde este entorno; no tratarla como destino.
- `wrangler.jsonc` local aún contiene ese nombre/UUID históricos y apunta a `migrations`, que contiene historial distinto y semillas. **No usar esta configuración para O58-B ni ejecutar una migración con ella.** La migración limpia está en `migrations-o58-b-clean/0001_option_b_clean_schema.sql`.

## Contrato de importación local — 98 fichas / 321 medios

Fuente de preparación: Excel Maestro, hojas `Lote O58 — 98 fichas` y `Lote O58 — 321 medios`. Contrato aprobado por 02 para **preparar una inserción inicial**, no para escribir en ninguna D1 todavía.

### Identidad, lotes y persistencia

- Reutilizar el `product_id existente` de cada una de las 98 fichas; no asignar códigos. Las 98 claves son únicas y conformes con los formatos de código que acepta el importador local.
- Conservar cuatro lotes separados: O58-01 (25), O58-02 (25), O58-03 (25), O58-04 (23). `source_key` estable: `ExcelMaestro:O58:<product_id>`.
- La operación es **INSERT inicial únicamente en una D1 nueva O58-B vacía**. No usar `UPDATE`/upsert sobre producción, la D1 histórica ni otra base. Si el ID ya existe en el destino, detener el lote por colisión.
- El importador local limita cada lote a 25, es transaccional por lote e idempotente solo si se reejecuta el mismo `batch_id` con contenido idéntico. No mezclar lotes ni cambiar su identidad durante una recuperación.

### Mapeo de campos

| Excel Maestro | Manifiesto O58-B | Regla |
| --- | --- | --- |
| `product_id existente` | `product_id` | Copia exacta; nunca sintetizar ID. |
| `Título comercial` | `title` | Texto aprobado de la hoja. |
| `Descripción técnica vigente` | `description` | Texto aprobado; no reconstruir desde otras fuentes. |
| `category_id`, `subcategory_id` | mismos campos | Usar IDs; no inferir por etiquetas. Nulos se conservan como null. |
| Precios `(...centavos)` | `regular_cents`, `promo_cents` | Enteros en centavos; vacío = null, nunca cero. |
| `Oferta activa` | `promo_active` | true solo con oferta marcada y precio promocional válido menor que regular; si no, false. |
| `Disponibilidad registrada` | `availability` | Copiar `Disponible`, `Agotado` o `Por verificar`. |
| `Delivery` | `delivery` | Copia exacta del texto aprobado. |
| `Estado API registrado` | no se importa | No es inventario físico ni permiso de activación. El importador deja todo inactivo (`active=0`). |
| Hoja `321 medios`, `URL pública de foto` + orden | `photos[]` | Resolver a archivo local, ordenar por `Orden de galería`, portada = elemento 1. |
| ningún campo comercial | `variant_group_id=null`, `variant_order=0` | No inferir variantes/colecciones del catálogo existente. |

Revisión vigente de 03: 98 IDs únicos en origen; 94 precios regulares confirmados, tres fichas con `AUTHORIZED_NO_PRICE` (`DW-SON-028`, `DW-SON-030`, `DW-SON-032`) y una exclusión temporal (`DW-JUG-014`). Sus 11 referencias originales se conservan fuera de los manifiestos. Para importación quedan 97 fichas y 310 medios; disponibilidad fuente/API no altera la activación, que se mantiene inactiva.

### Medios locales y puertas pendientes

- Las 321 URL tienen correspondencia exacta con rutas dentro del directorio local `assets/` del candidato: 311 referencias `.webp`, 10 `.png`; no hace falta descargar desde Cloudflare para preparar el paquete.
- Límite del importador: WebP real de hasta 460.800 bytes. En el staging local aislado `../o58-media-stage` se conservaron los originales y se validaron 321/321 slots mediante `importer.normalize`: 234 WebP elegibles por debajo del límite se enlazaron sin duplicar bytes; se reconvirtieron 87 originales (77 WebP sobredimensionados y 10 PNG) a WebP, sin sobrescribir fuentes. Resultado: máximo 407.526 bytes, total 83.765.912 bytes; no se descargó nada de Cloudflare.
- La hoja no registra binarios en Drive; las copias locales observadas son los bytes reutilizables del candidato. No marcar recuperación de originales de Drive.
- El adaptador aislado `scripts/o58_maestro_adapter.py` acepta la exportación por encabezados y un sidecar por `product_id`; asigna `source_key` estable, conserva IDs/lotes, excluye estado API del inventario y escribe solo los cuatro manifiestos locales si todas las filas elegibles pasan `importer.normalize`. Rechaza sidecar incompleto, salida existente, nuevas exclusiones o cambios de lotes.
- Aplicación de decisiones vigentes: `DW-SON-028`, `DW-SON-030` y `DW-SON-032` usan `AUTHORIZED_NO_PRICE` con ambos importes null; las otras 94 fichas incluidas usan `CONFIRMED`. `DW-JUG-014` se excluye temporalmente por instrucción documentada de 03, sin incluirlo como error ni bloquear los demás; `exclusions.json` conserva las 11 URL originales.
- Manifiestos locales generados y revisados: `O58-01` 24 fichas, `O58-02` 25, `O58-03` 25 y `O58-04` 23. Total: 97 IDs únicos, 310 medios; cero variantes/colecciones inventadas. En staging, 321/321 referencias (incluidas las 11 conservadas de la exclusión) pasaron el validador; 87 se reconvirtieron sin tocar originales y 234 WebP válidos se reutilizaron. Paquete recuperable (4 manifiestos + exclusiones + README): `../O58-B-manifiestos-97-2026-12-13.zip`, SHA-256 `5c77000fae3ba7a4a802338b6532c1dce7df6f4e174e6eb9cfc4aacd40e73276`, Drive ID `1nBJZLyOinWgbi8IpixE7AvzgRk-6cUXa`. Lectura binaria del respaldo coincide exactamente con el ZIP local. Esto certifica preparación local, no autoriza una migración remota.
- Este lote comercial de 98 no se mezcla con el piloto anterior de 6 TEMP-QA y 14 fotos. Ese piloto y sus pruebas aprobadas permanecen intactos.

## Corte técnico futuro en laboratorio

### A. Puerta de aislamiento — requisito previo

1. En una sesión Cloudflare autorizada, leer el nombre y UUID de la D1 de laboratorio directamente en el panel. Comparar el UUID con `beebb0e3-aea7-4f5a-be0f-f216f4e8b4b0`; no asumir que el nombre por sí solo prueba aislamiento.
2. Confirmar que la D1 de destino es nueva, no contiene datos comerciales y pertenece al entorno/laboratorio esperado. Confirmar que su UUID es distinto de la D1 productiva y que el proyecto de producción no la tiene enlazada.
3. Si cualquiera de esos datos falta, difiere o no puede leerse, detenerse sin ejecutar SQL, migraciones, importaciones ni despliegues.
4. Capturar en el registro fecha, proyecto de laboratorio, nombre/UUID de destino y evidencia de lectura. No copiar secretos ni credenciales.

### B. Preparación del candidato

1. Usar la rama aislada y verificar el commit/tree anotados arriba; mantener `main` intacta y el árbol de trabajo limpio, aparte de salidas locales conocidas.
2. Preparar una configuración explícita de laboratorio que enlace solo el UUID ya verificado, conserve `O58_LAB_ONLY=1` y señale `migrations-o58-b-clean`. No modificar el `wrangler.jsonc` compartido ni ejecutar la configuración histórica por accidente.
3. Confirmar que la configuración de laboratorio no contiene dominios comerciales, binding de producción ni ID productivo. Hacer que una discrepancia falle cerrada.
4. Verificar el paquete r3.1 contra el manifiesto ya certificado; evitar una descarga/restauración masiva salvo que la verificación revele un faltante concreto.

### C. Migración y certificación aisladas

1. Antes de escribir, comprobar que el destino sigue vacío y confirmar que el respaldo canónico y el procedimiento de recuperación están disponibles.
2. Aplicar únicamente `migrations-o58-b-clean/0001_option_b_clean_schema.sql` al UUID de laboratorio confirmado. No aplicar `migrations/0007_catalog_content.sql` ni la cadena histórica con muestras.
3. Verificar: tabla de guarda `o58_lab_guard` con `o58-local`; 14 categorías aprobadas; cero productos iniciales; integridad correcta; cero violaciones de claves foráneas; migración registrada en el destino correcto.
4. Habilitar la interfaz solo en una vista previa aislada. Mantener la URL comercial y el proyecto Pages de producción sin cambios.
5. Ejecutar el smoke visual/funcional sobre el candidato y después las pruebas pendientes con el conjunto mínimo temporal. No restaurar los seis candidatos y 14 fotos hasta que el navegador y el destino aislado estén disponibles y la matriz de pruebas esté lista.
6. Registrar UUID, commit/tree, migración, resultados, artefactos y revisión por 01. Cualquier fallo bloquea la siguiente etapa; conservar el estado para diagnóstico y no borrar recursos.

## Reversión en laboratorio

1. Si falla la interfaz, volver la vista previa de laboratorio a su deployment previo conocido y mantener el dominio comercial intacto.
2. No ejecutar `DROP`, rollback destructivo ni borrado de D1. La migración es aditiva y el destino es aislado; detener escrituras y conservar la base para inspección.
3. Si la base queda inconsistente, exportarla o respaldarla antes de cualquier nueva acción; continuar en otra D1 de laboratorio recién verificada, sin eliminar la anterior.
4. Verificar de nuevo la vista previa anterior y la ausencia de cambios en producción. Registrar causa, evidencia y decisión de recuperación.

## Corte comercial y reversión de producción

Fuera del alcance de esta orden. Requiere autorización específica posterior del propietario y de Dirección, certificación integral terminada, respaldo vigente de código y D1 productiva, y plan de ventana/recuperación revisado. No modificar el dominio comercial, `main` ni D1 productiva bajo este procedimiento.

## Puertas actualmente abiertas

- Cloudflare/costo: el panel marcaba 3/10 bases y 9,75 MB/5 GB antes de crear la cuarta; el uso quedó dentro del límite gratuito visible. Se creó únicamente `digital-world-catalogo-o58-b-aislado`, UUID `f2fd03a2-6965-49cb-9e8f-a7f2d49000f2`. Tras crearla se confirmó 0 KB, 0 tablas, 0 consultas y 0 escrituras. El ajuste de Pages se hizo en el entorno Preview/Desarrollo: `CATALOG_DB` apunta a esa D1. La vinculación de Producción se dejó intacta en la D1 histórica `digital-world-catalogo-lab-aislado` (`beebb0e3-aea7-4f5a-be0f-f216f4e8b4b0`). La D1 comercial `digital-world-catalogo-db` (`75d0af6a-83e7-476a-9d49-ee04d26fbb9c`) y la D1 Preview compartida (`255e5746-78eb-4dae-a35b-cfecd84310e5`) no se modificaron.
- Migración aislada: se aplicó una sola vez `migrations-o58-b-clean/0001_option_b_clean_schema.sql` al UUID nuevo. Lectura posterior: 21 tablas de usuario, 14 categorías aprobadas, 0 productos, 0 medios y guarda `o58-local`. No se sembraron fichas comerciales ni productos de muestra. El verificador local confirma 27 objetos de esquema, 14 categorías, 0 productos, integridad y 0 violaciones FK. El panel SQL remoto deniega `PRAGMA integrity_check` con `SQLITE_AUTH`; no se intentó eludirlo. La API real de la Preview devuelve las 14 categorías, cero productos y cero variantes.
- Candidato/visual: rama aislada `o58-b-v8-lab-20261213`; commit final exacto `c08a004ac99a068a7d11e6599d8e36dc4f79e703`, Preview `https://341216d4.digital-world-catalogo-v2-lab.pages.dev/`, check Cloudflare exact-SHA PASS. La Production del Pages lab permanece en `catalogo-v2-laboratorio`, commit `1bd47b6`. Workflow `O58-B V8 isolated Preview certification`, run `49096272976`, PASS: D1 real, 14 categorías/0 productos, 1440×900 y 390×844, sin overflow horizontal ni errores JS. Evidencias: artefacto Actions `https://github.com/digitalworldimport-lgtm/digital-world-catalogo/actions/runs/49096272976/artifacts/16668318264` (capturas desktop/móvil, retención hasta 27/12/2026).
- Recuperación integral del adaptador/medios/manifiestos: paquete `O58-B-recuperacion-adaptador-medios-manifiestos-2026-12-13.zip`, Drive ID `1X0CfxOIIX52lZHwkmw4g8oV-CF8auBPN`, tamaño 83.961.092 B, SHA-256 `c1350f934a207bee65da61e36233f78c4c205aac18c44cf14f468f89de901dad`, [Drive](https://drive.google.com/file/d/1X0CfxOIIX52lZHwkmw4g8oV-CF8auBPN/view). La suma SHA-256 del proveedor coincide y Drive emitió una referencia de descarga completa. En restauración local aislada: CRC del ZIP PASS; 321/321 hashes de medios PASS; adaptador restaurado compila y regenera los cuatro manifiestos byte por byte (PASS). El paquete incluye adaptador, dependencias del importador, fuente, sidecar, 4 manifiestos, exclusiones y staging de medios preparado.
- Importador comercial: continúan preparados 97 productos y 310 medios; tres autorizaciones sin precio y la exclusión temporal DW-JUG-014 con 11 referencias se conservan. Se completó prueba local de integración con 6 TEMP-QA y 14 fotos, sin insertar fichas comerciales en la D1 nueva. Falta el lote real de 97 productos/310 medios y su certificación comercial. No hay autorización de publicación; no hubo cambios en `main`, producción ni D1 productiva.


## Certificación local de importación comercial — 13/12/2026

Se ejecutó el importador O58-B original (documentado como local-only y sin red) con los cuatro manifiestos comerciales reales, en SQLite temporal separada dentro del paquete local, usando enlaces duros a los WebP preparados para evitar duplicar los 79 MB de medios únicos. Resultado: 24+25+25+23 = 97 fichas, 97 precios e import-log; 310 referencias fotográficas resuelven a 306 blobs únicos (deduplicación por SHA-256); cero referencias rotas. Revisión final SQLite: `integrity_check=ok`, cero FK, 94 `CONFIRMED`, 3 `AUTHORIZED_NO_PRICE`, 97 inactivos, 0 activos, cero agrupaciones/variantes inventadas; exclusión de `DW-JUG-014` preserva 11 URLs.

Integración local contra las funciones reales de la aplicación y un adaptador D1 sobre esa misma SQLite: el panel API autenticado ve 97 fichas/14 categorías; API pública de catálogo y precios entrega 0 fichas mientras están inactivas; descarga pública de precios devuelve 404; feed Meta contiene solo encabezado; el medio de una ficha inactiva devuelve 404 al público y el endpoint autenticado de laboratorio sirve WebP válido. La sesión de prueba se creó únicamente en SQLite temporal. Evidencias locales: `.o58-lab-97-cert/full-import-cert.json` SHA-256 `9f2cd5b1fa2565efe51af66c00008314b31cfe2a3d364aab97aab5d8457301f7`; `.o58-lab-97-cert/api-cert.json`; DB temporal `.o58-lab-97-cert/catalog.sqlite`. Manifiestos usados: `O58-01` `d3f60a832da1372b9b6b696afdba19c2134f5dee900e793d069474a09e2dbbe4`; `O58-02` `0911e17b8508a40184fa16b5ecb67ead31673c6f0c61866661aa11c599ab34a0`; `O58-03` `370cbf059e576805259550c7af421ea32bbbb03f94719d681e79c9e046dd733d`; `O58-04` `e7614945761301e9194deab94ba04d8177f85ec70d0843a28aaf42dfc4d7098c`.

**Límite operativo:** el lote de 97 está certificado en esta base de ensayo local, pero no se ha escrito en la D1 Cloudflare O58-B, que permanece en 0 productos y 0 medios. El importador existente prohíbe expresamente red/D1 (`local-only`); la aplicación no incorpora una ruta de importación comercial por lotes autenticada. No trasladar por consola/SQL ni eludir esa barrera. Siguiente acción técnica: integrar un cargador de laboratorio autorizado y probarlo de extremo a extremo antes de transferir estos manifiestos/medios; producción/main/D1 productiva permanecen intactas.

## Actualización técnica O58-B V8 — 13/12/2026 (estado que prevalece)

La reconciliación continúa desde la rama aislada remota `o58-b-v8-lab-20261213`, SHA `c08a004ac99a068a7d11e6599d8e36dc4f79e703`; la copia local conserva los cambios que parten de `f004184`, sin hacer push a `main`. El binding autorizado en `wrangler.jsonc` apunta a la D1 O58-B UUID `f2fd03a2-6965-49cb-9e8f-a7f2d49000f2`. La migración limpia `0001` fue aplicada y verificada anteriormente en esa D1. No ejecutar SQL ni migraciones durante la reconciliación del código.

**Importación segura:** `functions/api/admin/o58-import.js` y `admin/o58-import/` implementan una carga privada e idempotente por ficha y lote. Se exige rama exacta O58-B, host Preview bajo el proyecto de laboratorio, bandera y marcador D1, sesión de aplicación, mismo origen, manifiesto/base SHA y hashes de medios. Se valida WebP y JPEG, se escribe atómicamente, se conserva todo inactivo y se cierra cada lote por digest. En SQLite temporal con manifiestos y medios reales, el handler recibió 97 fichas, 310 referencias y 306 medios únicos, cerró los cuatro lotes, conservó los 94 precios confirmados y las 3 autorizaciones sin precio y dejó 97 fichas inactivas. Integridad SQLite y FK: PASS. D1 remota sigue sin contenido comercial hasta la entrada privada del propietario y el despliegue de esta versión.

**Open Graph/WhatsApp:** la causa probable verificada en código es que la ficha individual ya emitía metadatos server-side pero apuntaba directamente a WebP. El nuevo contrato genera una portada JPEG de hasta 220 KB a partir del mismo WebP en M3 y en el importador; ambos envían su SHA-256 y la API lo comprueba. La copia se guarda en `o58_media.og_bytes`; `functions/p/[id].js` declara la portada JPEG solo para ese almacenamiento, con etiqueta de tipo, alt, URL segura, título comercial y URL individual. `functions/api/o58-media/[id].js?og=1` la sirve como `image/jpeg` únicamente cuando la ficha está activa. La respuesta normal sigue sirviendo el WebP del catálogo. Nueva migración aditiva `0002_o58_media_og_jpeg.sql`; verificador local aplica 0001+0002, compara esquema, integridad y FK. El test del handler confirma que la portada JPEG se guarda y que las fichas inactivas no la exponen. La prueba real desde WhatsApp no está certificada: requiere candidato desplegado, migración 0002, alta administrativa y al menos una ficha activa en Preview; no se enviará a un cliente.

**Ejecución local de este checkpoint:** build 416 archivos PASS; verificación de release 529 fuentes/89 JavaScript PASS; suite focalizada nueva y de integración: 7/7 PASS; migración SQLite local PASS; `git diff --check` PASS. Los 18/18 tests previamente certificados no se repitieron. El `release-integrity-o53.json` se regeneró después de cambios.

**Pendientes y orden:** (1) terminar revisión de diffs e integrar cambios mediante commit con padre exacto `c08a004` en la rama Preview, con actualización compare-and-swap; excluir `dist/`, respaldos y paquetes temporales; (2) dejar que Pages despliegue solo esa rama y comprobar SHA exacto/API/visual responsive; (3) comprobar de nuevo el UUID del binding antes de aplicar solo `0002`; (4) completar alta privada de administrador; (5) apagar alta temporal; (6) importar los cuatro lotes inactivos y verificar conteos/fotos/precios; (7) usar una conversación de prueba propia de WhatsApp en modo de vista previa sin enviar el enlace y certificar título/foto/click al producto. Si falta sesión del propietario para el alta, aislar ese paso y continuar pruebas de código independientes. No publicar ni activar comercialmente productos.

Se conservan M1, M2 y M3. Producción, `main` y D1 productiva no se han modificado. Sin Commander ni gastos. El corte/reversión comercial permanece sin ejecutar.
