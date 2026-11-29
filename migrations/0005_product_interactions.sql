CREATE TABLE IF NOT EXISTS catalog_product_likes (
  product_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id, visitor_id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS catalog_product_views (
  product_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  first_viewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id, visitor_id)
) WITHOUT ROWID;

INSERT INTO catalog_settings(setting_key, setting_value)
VALUES ('public_product_views', '0')
ON CONFLICT(setting_key) DO NOTHING;
