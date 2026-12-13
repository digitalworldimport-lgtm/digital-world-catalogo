# O58-B: migración limpia de laboratorio

Esta vía está separada de `migrations/` porque la migración histórica `0007_catalog_content.sql` contiene registros de muestra. El SQL `0001_option_b_clean_schema.sql` deriva del esquema local aprobado O58-B; crea las mismas tablas, índices y triggers, mantiene las 14 categorías permitidas, deja `catalog_products` vacío e instala la marca de laboratorio.

## Verificación local

```sh
node tools/verify-o58-clean-migration.mjs
```

El verificador aplica el esquema y la migración en bases SQLite efímeras separadas, compara todo el DDL, valida integridad/llaves foráneas y exige cero productos.

## Restricciones

No cambiar `wrangler.jsonc`, no ejecutar `wrangler d1 migrations apply`, no migrar ni desplegar todavía. La configuración remota debe seguir fuera de uso hasta comprobar directamente el identificador y ámbito de una D1 recién creada y confirmar la separación efectiva. Para una fase futura, Dirección debe autorizar el destino aislado y seleccionar explícitamente `migrations-o58-b-clean` como `migrations_dir`; nunca reutilizar por accidente la carpeta histórica `migrations` para instalar O58-B.
