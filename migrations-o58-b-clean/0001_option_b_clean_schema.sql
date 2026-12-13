-- O58-B: local only. Source candidate f0041844084dc39ff58708041199a931a93c98e6.
-- Schema adapted from migrations 0002-0008 and catalog_prices contract.
CREATE TABLE o58_local_install(scope TEXT PRIMARY KEY CHECK(scope='O58-B-LOCAL-ONLY'), base_sha TEXT NOT NULL);
INSERT INTO o58_local_install VALUES('O58-B-LOCAL-ONLY','f0041844084dc39ff58708041199a931a93c98e6');
CREATE TABLE catalog_categories (
 category_id TEXT PRIMARY KEY, parent_id TEXT REFERENCES catalog_categories(category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
 label TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(parent_id,label)
);
CREATE INDEX catalog_categories_parent_order ON catalog_categories(parent_id,sort_order,category_id);
CREATE TABLE catalog_products (
 product_id TEXT PRIMARY KEY, record_type TEXT NOT NULL DEFAULT 'product' CHECK(record_type IN ('product','collection')),
 name TEXT, category_id TEXT REFERENCES catalog_categories(category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
 subcategory_id TEXT REFERENCES catalog_categories(category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
 description TEXT,image_path TEXT,gallery_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(gallery_json)),
 specifications_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(specifications_json)),specification_source TEXT,delivery_text TEXT,
 variant_group_id TEXT,variant_order INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_by TEXT NOT NULL DEFAULT 'Migración inicial',update_reason TEXT NOT NULL DEFAULT 'Carga inicial'
);
CREATE INDEX catalog_products_category ON catalog_products(category_id,subcategory_id,product_id);
CREATE INDEX catalog_products_variant_group ON catalog_products(variant_group_id,variant_order,product_id);
CREATE TABLE catalog_prices (
 product_id TEXT PRIMARY KEY,regular_cents INTEGER,promo_cents INTEGER,wholesale_cents INTEGER,wholesale_min_qty INTEGER,
 promo_active INTEGER NOT NULL DEFAULT 0 CHECK(promo_active IN(0,1)),active INTEGER NOT NULL DEFAULT 0 CHECK(active IN(0,1)),
 last_changed_by TEXT NOT NULL DEFAULT 'Migración inicial',last_change_reason TEXT NOT NULL DEFAULT 'Carga inicial de catálogo',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE catalog_price_history(id INTEGER PRIMARY KEY AUTOINCREMENT,product_id TEXT NOT NULL,changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,before_json TEXT NOT NULL,after_json TEXT NOT NULL,changed_by TEXT NOT NULL DEFAULT 'Migración inicial',change_reason TEXT NOT NULL DEFAULT '');
CREATE INDEX catalog_price_history_product ON catalog_price_history(product_id,id);
CREATE TRIGGER catalog_price_audit_update AFTER UPDATE ON catalog_prices
WHEN OLD.regular_cents IS NOT NEW.regular_cents OR OLD.promo_cents IS NOT NEW.promo_cents OR OLD.wholesale_cents IS NOT NEW.wholesale_cents OR OLD.wholesale_min_qty IS NOT NEW.wholesale_min_qty OR OLD.promo_active IS NOT NEW.promo_active OR OLD.active IS NOT NEW.active
BEGIN
 INSERT INTO catalog_price_history(product_id,before_json,after_json,changed_by,change_reason) VALUES(NEW.product_id,
 json_object('regular_cents',OLD.regular_cents,'promo_cents',OLD.promo_cents,'wholesale_cents',OLD.wholesale_cents,'wholesale_min_qty',OLD.wholesale_min_qty,'promo_active',OLD.promo_active,'active',OLD.active),
 json_object('regular_cents',NEW.regular_cents,'promo_cents',NEW.promo_cents,'wholesale_cents',NEW.wholesale_cents,'wholesale_min_qty',NEW.wholesale_min_qty,'promo_active',NEW.promo_active,'active',NEW.active),NEW.last_changed_by,NEW.last_change_reason);
END;
CREATE TABLE catalog_content_history(id INTEGER PRIMARY KEY AUTOINCREMENT,module TEXT NOT NULL,entity_type TEXT NOT NULL CHECK(entity_type IN('product','category')),entity_id TEXT NOT NULL,changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,before_json TEXT,after_json TEXT NOT NULL,changed_by TEXT NOT NULL,change_reason TEXT NOT NULL);
CREATE INDEX catalog_content_history_entity ON catalog_content_history(entity_type,entity_id,id);
CREATE TABLE catalog_settings(setting_key TEXT PRIMARY KEY,setting_value TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO catalog_settings(setting_key,setting_value) VALUES('public_price_downloads','0'),('public_product_views','0');
CREATE TABLE catalog_settings_history(id INTEGER PRIMARY KEY AUTOINCREMENT,setting_key TEXT NOT NULL,before_value TEXT NOT NULL,after_value TEXT NOT NULL,changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,changed_by TEXT NOT NULL,change_reason TEXT NOT NULL);
CREATE TABLE catalog_product_likes(product_id TEXT NOT NULL,visitor_id TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(product_id,visitor_id)) WITHOUT ROWID;
CREATE TABLE catalog_product_views(product_id TEXT NOT NULL,visitor_id TEXT NOT NULL,first_viewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(product_id,visitor_id)) WITHOUT ROWID;
CREATE TABLE catalog_admin_users(id INTEGER PRIMARY KEY CHECK(id=1),username TEXT NOT NULL UNIQUE COLLATE NOCASE,password_salt TEXT NOT NULL,password_hash TEXT NOT NULL,password_iterations INTEGER NOT NULL,recovery_salt TEXT NOT NULL,recovery_hash TEXT NOT NULL,recovery_iterations INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,password_changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE catalog_admin_sessions(session_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES catalog_admin_users(id),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,expires_at TEXT NOT NULL) WITHOUT ROWID;
CREATE INDEX idx_catalog_admin_sessions_expiry ON catalog_admin_sessions(expires_at);
CREATE TABLE catalog_admin_login_attempts(attempt_key TEXT PRIMARY KEY,failure_count INTEGER NOT NULL DEFAULT 0,window_started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,locked_until TEXT) WITHOUT ROWID;
CREATE TABLE o58_lab_guard(scope TEXT PRIMARY KEY CHECK(scope='o58-local'));
INSERT INTO o58_lab_guard VALUES('o58-local');
CREATE TABLE o58_media(id TEXT PRIMARY KEY,bytes BLOB NOT NULL CHECK(length(bytes)<=460800));
CREATE TABLE o58_drafts(id TEXT PRIMARY KEY,payload TEXT NOT NULL CHECK(json_valid(payload)),updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE o58_published(product_id TEXT PRIMARY KEY REFERENCES catalog_products(product_id));
CREATE TABLE o58_settings(key TEXT PRIMARY KEY,value INTEGER NOT NULL CHECK(value IN(0,1)));
INSERT INTO o58_settings VALUES('delivery_enabled',1);
-- Approved category tree only; no commercial or synthetic product seeds.
INSERT INTO catalog_categories(category_id,parent_id,label,sort_order,active) VALUES
 ('cat-munecas',NULL,'Muñecas',1,1),('cat-otros-juguetes',NULL,'Otros juguetes',2,1),('cat-sonido-para-carros',NULL,'Sonido para carros',3,1),('cat-amplificadores-de-casa',NULL,'Amplificadores de casa',4,1),
 ('sub-munecas-reborn-interactivas','cat-munecas','Muñecas Reborn interactivas',1,1),('sub-munecas-realistas-no-interactivas','cat-munecas','Muñecas realistas no interactivas',2,1),
 ('sub-reproductores','cat-sonido-para-carros','Reproductores',1,1),('sub-reproductor-adaptador-tablero','cat-sonido-para-carros','Reproductor + adaptador de tablero',2,1),('sub-cornetas','cat-sonido-para-carros','Cornetas',3,1),('sub-medios','cat-sonido-para-carros','Medios',4,1),('sub-amplificadores','cat-sonido-para-carros','Amplificadores',5,1),('sub-bajos','cat-sonido-para-carros','Bajos',6,1),('sub-procesadores-accesorios','cat-sonido-para-carros','Procesadores y accesorios',7,1),('sub-combos-sonido','cat-sonido-para-carros','Combos de sonido',8,1);
CREATE TABLE o58_import_log(source_key TEXT PRIMARY KEY,product_id TEXT NOT NULL UNIQUE REFERENCES catalog_products(product_id),digest TEXT NOT NULL,batch_id TEXT NOT NULL,source_availability TEXT NOT NULL,price_status TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE o58_import_batches(batch_id TEXT PRIMARY KEY,digest TEXT NOT NULL,product_count INTEGER NOT NULL,committed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
