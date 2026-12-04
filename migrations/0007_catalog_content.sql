CREATE TABLE IF NOT EXISTS catalog_categories (
  category_id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES catalog_categories(category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(parent_id,label)
);
CREATE INDEX IF NOT EXISTS catalog_categories_parent_order
  ON catalog_categories(parent_id,sort_order,category_id);

CREATE TABLE IF NOT EXISTS catalog_products (
  product_id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL DEFAULT 'product' CHECK (record_type IN ('product','collection')),
  name TEXT,
  category_id TEXT REFERENCES catalog_categories(category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  subcategory_id TEXT REFERENCES catalog_categories(category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  description TEXT,
  image_path TEXT,
  gallery_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(gallery_json)),
  specifications_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(specifications_json)),
  specification_source TEXT,
  delivery_text TEXT,
  variant_group_id TEXT,
  variant_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by TEXT NOT NULL DEFAULT 'Migración inicial',
  update_reason TEXT NOT NULL DEFAULT 'Carga inicial'
);
CREATE INDEX IF NOT EXISTS catalog_products_category
  ON catalog_products(category_id,subcategory_id,product_id);
CREATE INDEX IF NOT EXISTS catalog_products_variant_group
  ON catalog_products(variant_group_id,variant_order,product_id);

CREATE TABLE IF NOT EXISTS catalog_content_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('product','category')),
  entity_id TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  before_json TEXT,
  after_json TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS catalog_content_history_entity
  ON catalog_content_history(entity_type,entity_id,id);

INSERT OR IGNORE INTO catalog_categories(category_id,parent_id,label,sort_order,active) VALUES
 ('cat-munecas',NULL,'Muñecas',1,1),
 ('cat-otros-juguetes',NULL,'Otros juguetes',2,1),
 ('cat-sonido-para-carros',NULL,'Sonido para carros',3,1),
 ('cat-amplificadores-de-casa',NULL,'Amplificadores de casa',4,1),
 ('sub-munecas-reborn-interactivas','cat-munecas','Muñecas Reborn interactivas',1,1),
 ('sub-munecas-realistas-no-interactivas','cat-munecas','Muñecas realistas no interactivas',2,1),
 ('sub-reproductores','cat-sonido-para-carros','Reproductores',1,1),
 ('sub-reproductor-adaptador-tablero','cat-sonido-para-carros','Reproductor + adaptador de tablero',2,1),
 ('sub-cornetas','cat-sonido-para-carros','Cornetas',3,1),
 ('sub-medios','cat-sonido-para-carros','Medios',4,1),
 ('sub-amplificadores','cat-sonido-para-carros','Amplificadores',5,1),
 ('sub-bajos','cat-sonido-para-carros','Bajos',6,1),
 ('sub-procesadores-accesorios','cat-sonido-para-carros','Procesadores y accesorios',7,1),
 ('sub-combos-sonido','cat-sonido-para-carros','Combos de sonido',8,1);

INSERT OR IGNORE INTO catalog_products(product_id,record_type,name,subcategory_id)
 VALUES('PORT-INT','collection','Muñecas Reborn interactivas','sub-munecas-reborn-interactivas');
INSERT OR IGNORE INTO catalog_products(product_id,record_type,name,subcategory_id)
 VALUES('PORT-REA','collection','Muñecas realistas no interactivas','sub-munecas-realistas-no-interactivas');

INSERT OR IGNORE INTO catalog_products(product_id,variant_group_id,variant_order) VALUES
 ('DW-REB-001','PORT-INT',1),('DW-REB-002','PORT-INT',2),('DW-REB-003','PORT-INT',3),('DW-REB-004','PORT-INT',4),('DW-REB-005','PORT-INT',5),
 ('DW-REA-001','PORT-REA',1),('DW-REA-002','PORT-REA',2),('DW-REA-003','PORT-REA',3),('DW-REA-004','PORT-REA',4),('DW-REA-005','PORT-REA',5),('DW-REA-006','PORT-REA',6);
