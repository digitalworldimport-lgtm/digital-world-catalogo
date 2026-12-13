# O58-B: migración limpia de laboratorio

Esta vía está separada de `migrations/` porque la migración histórica `0007_catalog_content.sql` contiene registros de muestra. `0001_option_b_clean_schema.sql` instala el esquema O58-B limpio: 14 categorías permitidas, cero productos y la marca de laboratorio. `0002_o58_media_og_jpeg.sql` agrega `o58_media.og_bytes` para almacenar la portada JPEG compatible con los rastreadores sociales junto al WebP original. La segunda migración es aditiva y no cambia fichas ni medios existentes.

## Verificación local

```sh
node tools/verify-o58-clean-migration.mjs
```

El verificador aplica el esquema y ambas migraciones en bases SQLite efímeras separadas, compara todo el DDL, valida integridad/llaves foráneas y exige cero productos. `test/o58-preview-import.test.mjs` y `test/o58-preview-import-full-local.test.mjs` verifican el almacenamiento de la portada JPEG y la reanudación de la carga real.

## Restricciones

El único binding autorizado para O58-B en `wrangler.jsonc` es `CATALOG_DB` → `digital-world-catalogo-o58-b-aislado`, UUID `f2fd03a2-6965-49cb-9e8f-a7f2d49000f2`, con `migrations_dir: migrations-o58-b-clean`. Antes de ejecutar una migración remota, comprobar de nuevo el UUID desde la configuración exacta de Preview y no ejecutar si el binding difiere. La migración `0001` ya fue aplicada a esta D1 según el Registro Oficial; falta aplicar `0002` tras el despliegue reconciliado. No ejecutar contra producción, `main`, la D1 histórica, la Preview compartida ni un binding cuyo aislamiento no esté confirmado. Nunca usar la carpeta histórica `migrations` para O58-B.

Comando de laboratorio, solo desde el candidato aislado con Wrangler autenticado y después de comprobar el UUID:

```sh
npx wrangler d1 migrations apply digital-world-catalogo-o58-b-aislado --remote --config wrangler.jsonc
```

Wrangler no está disponible en el entorno local actual; no se ejecutó este comando. La prueba presente es local, mediante SQLite temporal. El despliegue/cambio de esquema remoto continúa pendiente de acceso autorizado a Cloudflare.

## Contrato Open Graph de productos

`functions/p/[id].js` genera en servidor el título comercial y las URL de producto, portada y ficha. Si la portada está en D1 como `api/o58-media/<sha256>`, Open Graph usa `?og=1`, que devuelve el JPEG derivado. El endpoint solo entrega la imagen cuando existe una ficha activa y mantiene `image/webp` sin cambios para la vista normal del catálogo. M3 y el importador crean la versión JPEG desde el mismo WebP, comprueban su SHA-256 y la guardan en `o58_media.og_bytes`; el máximo por derivado es 220 KB y cada request de importación admite hasta 10 MB para cubrir una galería de diez imágenes.

La certificación local valida meta tags y `Content-Type`, el guardado del derivado y el rechazo de fichas inactivas. Sigue pendiente verificar el rastreo en una conversación real de WhatsApp una vez desplegada la migración y exista una ficha de prueba activa dentro de Preview. No enviar el enlace a clientes durante la prueba.
