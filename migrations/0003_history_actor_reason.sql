ALTER TABLE catalog_prices ADD COLUMN last_changed_by TEXT NOT NULL DEFAULT 'Migración inicial';
ALTER TABLE catalog_prices ADD COLUMN last_change_reason TEXT NOT NULL DEFAULT 'Carga inicial de catálogo';
ALTER TABLE catalog_price_history ADD COLUMN changed_by TEXT NOT NULL DEFAULT 'Migración inicial';
ALTER TABLE catalog_price_history ADD COLUMN change_reason TEXT NOT NULL DEFAULT '';
DROP TRIGGER IF EXISTS catalog_price_audit_update;
CREATE TRIGGER catalog_price_audit_update AFTER UPDATE ON catalog_prices
WHEN OLD.regular_cents IS NOT NEW.regular_cents OR OLD.promo_cents IS NOT NEW.promo_cents OR OLD.wholesale_cents IS NOT NEW.wholesale_cents OR OLD.wholesale_min_qty IS NOT NEW.wholesale_min_qty OR OLD.promo_active IS NOT NEW.promo_active OR OLD.active IS NOT NEW.active
BEGIN
 INSERT INTO catalog_price_history(product_id,before_json,after_json,changed_by,change_reason) VALUES(NEW.product_id,
 json_object('regular_cents',OLD.regular_cents,'promo_cents',OLD.promo_cents,'wholesale_cents',OLD.wholesale_cents,'wholesale_min_qty',OLD.wholesale_min_qty,'promo_active',OLD.promo_active,'active',OLD.active),
 json_object('regular_cents',NEW.regular_cents,'promo_cents',NEW.promo_cents,'wholesale_cents',NEW.wholesale_cents,'wholesale_min_qty',NEW.wholesale_min_qty,'promo_active',NEW.promo_active,'active',NEW.active),NEW.last_changed_by,NEW.last_change_reason);
END;
