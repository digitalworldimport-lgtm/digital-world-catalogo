# ORDEN 53 — ELIMINACIÓN DEFINITIVA DEL COMPARADOR
Fecha: 05/12/2026
Estado: CERTIFICADA EN AISLAMIENTO; publicación pendiente de autorización comercial.

## Alcance y protección
Base certificada O52: commit 4a3e4fb2be97f5b45f48fc491efca4dcb7e0be32. Se trabajó únicamente en certificacion-O53\candidate-v3. La copia O52 quedó intacta. No se modificaron main, GitHub, Cloudflare Pages/producción, D1, precios, productos ni fotografías. No hubo despliegue ni gasto.

## Corrección
Se retiraron del catálogo los módulos de comparación, barra, panel, botones, eventos, estilos, artefactos de compilación y carga en el Service Worker. En apertura se elimina solo la preferencia heredada dw-compare-v1. El shell usa caché O53 versionada; los cachés anteriores no se purgan. La ficha conserva Comprar. Favoritos, WhatsApp, Compartir y Carrito ocupan cuatro columnas iguales, con Comprar debajo.

## Evidencias de certificación
- npm test: 97/97 PASS, 0 fallos.
- verify:release: PASS; 287 archivos cotejados, 49 archivos JS/MJS/CJS con sintaxis válida. app.js: 68.272 bytes; SHA-256 8bad63fa35d5a861bc7f0c4db5432cabaf3d5e8037c90e00b7f74bc07202b8df.
- build: PASS; dist con 222 archivos, sin pruebas ni respaldos.
- Browser Chrome headless en fixture local: PC 1440×900 y teléfono 390×844, ambas vistas Moderna/Clásica y temas claro/oscuro (8 combinaciones), caché fría/caliente y acciones de ficha. Sin errores JS ni desbordamiento; controles de comparación=0; preferencia obsoleta eliminada; cuatro acciones en una línea equidistante y Comprar debajo.
- Recuperación PC: se sembró una app.js truncada en caché heredada; el Service Worker activó la caché O53 y entregó el app.js íntegro de 68.272 bytes. La app no reutilizó el archivo defectuoso. En el teléfono se verificó el shell O53 y persistencia caliente, sin sembrar allí caché truncada.
- Tiempos del último ensayo en servidor loopback/Chrome simulado (no latencia de producción): PC DCL frío/caliente 401/53 ms, carga 435/56 ms y FCP 608/120 ms; teléfono DCL 338/73 ms, carga 357/76 ms y FCP 412/156 ms. No se enviaron consultas WhatsApp. Las escrituras de API fueron bloqueadas por el fixture local; D1 productiva recibió cero escrituras.
- Capturas: evidence-order53\pc-O53-{modern,classic}-{light,dark}.png y evidence-order53\phone-O53-{modern,classic}-{light,dark}.png. Matriz: evidence-order53\o53-browser-matrix.json.

## Reversión
Cambio no publicado; no requiere reversión. La copia base O52 se conserva. Si se autoriza publicar y surge fallo crítico, volver al deployment V2 13b6a099-d1da-435c-a46b-5290b0056189; no ejecutar migraciones ni modificar D1.

## Pendiente y siguiente acción
Pendiente únicamente autorización del propietario para integrar/publicar la corrección certificada. Hasta entonces producción y main permanecen sin cambios.
