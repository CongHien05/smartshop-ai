-- Data-only isolated test fixture for Sprint 9 (005-seller-catalog-storage).
-- Creates NO fixture roles, NO fixture policies, and NO fixture functions.
-- Run in smartshop_catalog_test after applying all 14 migrations.
\ir admin_governance_access_fixture.sql

-- Note: inherited fixture already provides:
--   Seller A (10000000-...-0001) -> Shop 1 (20000000-...-0001):
--     product(1) active stock=2 (with Order 2 pending qty=1)
--     product(4) draft stock=1
--     product(5) hidden stock=1
--     product(6) moderation_hidden_at IS NOT NULL
--     product(9) active with NO images
--     product(11) active stock=5 (with Order 1 pending qty=2 & Order 3 pending qty=1 -> pending_qty=3, plus Buyer A cart qty=2!)
--   Seller B (10000000-...-0003) -> Shop 3 (20000000-...-0003):
--     product(10) active stock=5
--   Category 1 (30000000-...-0001) active, Category 4 (30000000-...-0004) inactive.
