# Preparación de integración de inventario ERP — laboratorio

Estado: documentación de preparación únicamente. No hay conexión, escritura, consulta a servicios del ERP ni sincronización activa. No se activaron credenciales o automatizaciones.

## Hechos observados en el catálogo

- Fuente de metadatos de productos: `products.js` en la rama `catalogo-v2-laboratorio`; identifica artículos con `id`, nombre, categoría e imágenes.
- Los códigos mostrados como S001, J003, etc. son derivados del identificador mediante la función `shortCode`; no se verificó que sean el SKU oficial del ERP.
- La D1 exclusiva del laboratorio usa `catalog_prices.product_id` como vínculo con los productos y mantiene campos de precios regulares, promocionales, mayoristas y cantidad mínima, además de banderas de promoción y publicación.
- La API pública `/api/catalog-prices` devuelve solo `product_id`, precios regulares/promocionales y banderas de promoción/publicación.
- La API administrativa autenticada `/api/admin/prices` devuelve adicionalmente `wholesale_cents`, `wholesale_min_qty` y `updated_at`.
- El campo `active` representa publicación/disponibilidad del artículo en catálogo; no es una cantidad de existencias. El modelo visible del catálogo no contiene saldo de inventario.
- Las fotografías y metadatos residen en el repositorio; los precios se administran en D1.

## Mapeo preliminar, pendiente de aprobación

| Dato de catálogo | Campo conocido | Estado |
|---|---|---|
| Identificador interno | `products.js:id` / `catalog_prices.product_id` | Único vínculo observado en los componentes revisados |
| Código visible | `shortCode(product)` | Alias de presentación; no asumir que es SKU ERP |
| Nombre, categoría e imágenes | `products.js` | Datos descriptivos del catálogo |
| Precio regular/promocional | `catalog_prices` | En centavos; no constituye inventario |
| Mayorista/cantidad mínima | `catalog_prices` | Campos existentes en D1; valores faltantes no deben completarse por inferencia |
| Cantidad física, almacén y fecha de actualización del inventario | No verificados | Requieren revisar el modelo/documentación real del ERP con autorización |

## Requisitos para una fase futura

1. Identificar el ERP, su versión y la documentación del endpoint/mecanismo de exportación disponible.
2. Determinar con el propietario cuál sistema es la fuente única de existencias y quién puede editarlas.
3. Confirmar el identificador compartido producto por producto (SKU/código ERP frente a `product_id`); resolver duplicados antes de sincronizar.
4. Acordar el significado de existencia disponible, reservada, negativa, múltiples almacenes, horarios y conflictos de edición.
5. Definir alcance de solo lectura/escritura, credenciales mínimas y gestión de errores antes de crear un adaptador.
6. Probar primero con datos ficticios o un entorno de pruebas del ERP aprobado; después solicitar autorización específica antes de conectar sistemas reales.

No se propone endpoint, campos del ERP, claves, periodicidad, permisos ni reglas de sincronización porque no están confirmados. Esta nota no integra sistemas ni autoriza cambios en ERP, catálogo de producción o inventario.
