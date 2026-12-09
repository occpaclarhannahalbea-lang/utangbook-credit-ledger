-- UtangBook: Sari-sari Store Credit Ledger
-- The server imports this file into YOUR database whenever it changes
-- (that resets the tables, so keep your sample data in here).
-- Do NOT add CREATE DATABASE or USE lines; the server picks the database for you.
-- Compatible with MySQL 8.0+ / MariaDB 10.4+ (phpMyAdmin)

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `payments`;
DROP TABLE IF EXISTS `credits`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `customers`;
DROP TABLE IF EXISTS `equipment`;
DROP TABLE IF EXISTS `borrow_requests`;
DROP TABLE IF EXISTS `returns`;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. CUSTOMERS: people who buy on credit (utang), each with a credit limit
CREATE TABLE `customers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(30) DEFAULT NULL,
  `address` VARCHAR(255) DEFAULT NULL,
  `credit_limit` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_customers_limit` CHECK (`credit_limit` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. USERS: store owners and customer logins (a customer login points at one customer)
CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('owner', 'customer') NOT NULL DEFAULT 'customer',
  `customer_id` INT UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  KEY `idx_users_customer_id` (`customer_id`),
  CONSTRAINT `fk_users_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. CREDITS: each time a customer takes items on utang
CREATE TABLE `credits` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `customer_id` INT UNSIGNED NOT NULL,
  `items_description` VARCHAR(255) NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `due_date` DATE DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_credits_customer_id` (`customer_id`),
  CONSTRAINT `fk_credits_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_credits_amount` CHECK (`amount` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. PAYMENTS: each time a customer pays something toward their balance
CREATE TABLE `payments` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `customer_id` INT UNSIGNED NOT NULL,
  `amount_paid` DECIMAL(10,2) NOT NULL,
  `payment_date` DATE NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_payments_customer_id` (`customer_id`),
  CONSTRAINT `fk_payments_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_payments_amount` CHECK (`amount_paid` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SAMPLE DATA
-- ============================================================================
INSERT INTO `customers` (`id`, `name`, `phone`, `address`, `credit_limit`) VALUES
  (1, 'Maria Santos', '0917-000-0001', 'Purok 1, Barangay Pundok', 1000.00),
  (2, 'Pedro Reyes',  '0917-000-0002', 'Purok 2, Barangay Pundok',  500.00),
  (3, 'Lita Gomez',   '0917-000-0003', 'Purok 3, Barangay Pundok',  300.00);

-- Demo accounts (hashes made with PHP password_hash()):
--   owner    / owner@1234
--   customer / customer@1234   (sees only Maria Santos' ledger)
INSERT INTO `users` (`id`, `username`, `password_hash`, `role`, `customer_id`) VALUES
  (1, 'owner',    '$2y$10$u04XSzCea.xiSVH6tnOaueBCfRSAePp18s5GRT5FxJ/ssgYL6BwAe', 'owner',    NULL),
  (2, 'customer', '$2y$10$CYirCXg.ISEE5RAfslDgf.ZboHv/BhnePw2Pj1nnjHTnyWGlxyLfq', 'customer', 1);

INSERT INTO `credits` (`id`, `customer_id`, `items_description`, `amount`, `due_date`, `created_at`) VALUES
  (1, 1, 'Rice 5kg, canned sardines',       450.00, '2026-12-25', '2026-11-10 09:00:00'),
  (2, 1, 'Cooking oil, sugar',              200.00, '2027-01-05', '2026-11-20 10:30:00'),
  (3, 2, 'Instant noodles, coffee sachets', 300.00, '2026-12-20', '2026-11-12 14:15:00'),
  (4, 3, 'Softdrinks, bread',               250.00, '2026-11-15', '2026-10-15 08:45:00');

INSERT INTO `payments` (`id`, `customer_id`, `amount_paid`, `payment_date`) VALUES
  (1, 1, 150.00, '2026-11-25'),
  (2, 2, 100.00, '2026-11-30');

-- Balances: Maria 500 of 1000 | Pedro 200 of 500 | Lita 250 of 300 (due Nov 15, still unpaid = overdue)

-- ============================================================================
-- RULE TEST CASES (PASS vs. FAIL)
-- ============================================================================
-- Rule: "The API rejects any new credit if balance + new amount exceeds the credit limit."
-- [PASS] Maria (balance 500, limit 1000) takes 400 more   -> 500 + 400 = 900  <= 1000 -> 201
-- [FAIL] Lita  (balance 250, limit 300)  takes 100 more    -> 250 + 100 = 350  >  300  -> 409
-- [FAIL] A customer login calling POST /api/credits.php    -> 403 (owner only)
