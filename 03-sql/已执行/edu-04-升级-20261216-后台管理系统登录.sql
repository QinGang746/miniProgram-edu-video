-- 已有数据库升级脚本：后台管理系统登录支持（2026-12-16）
-- 1) weChat_user 增加 username（唯一，回填 u{id}）、phone_verified（预留微信手机号验证）
-- 2) phone 仅加普通索引（允许重复绑定）
-- 3) 新增 weChat_admin_session / weChat_admin_login_log
-- 兼容 MySQL 5.5+，可重复执行

USE `weChat_edu`;

-- 1. username 字段
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'weChat_user' AND column_name = 'username'
);
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `weChat_user` ADD COLUMN `username` VARCHAR(64) DEFAULT NULL COMMENT ''后台登录用户名（唯一）'' AFTER `nickname`',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. phone_verified 字段
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'weChat_user' AND column_name = 'phone_verified'
);
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `weChat_user` ADD COLUMN `phone_verified` TINYINT NOT NULL DEFAULT 0 COMMENT ''手机号是否已验证 0手动 1已验证'' AFTER `phone`',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. 存量用户回填唯一用户名 u{id}
UPDATE `weChat_user`
SET `username` = CONCAT('u', `id`)
WHERE `username` IS NULL OR `username` = '';

-- 4. 用户名唯一索引
SET @idx_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'weChat_user' AND index_name = 'uk_username'
);
SET @ddl := IF(@idx_exists = 0,
  'ALTER TABLE `weChat_user` ADD UNIQUE KEY `uk_username` (`username`)',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. 手机号普通索引（允许重复）
SET @idx_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'weChat_user' AND index_name = 'idx_phone'
);
SET @ddl := IF(@idx_exists = 0,
  'ALTER TABLE `weChat_user` ADD KEY `idx_phone` (`phone`)',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. 后台会话表
CREATE TABLE IF NOT EXISTS `weChat_admin_session` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `token_hash` CHAR(64) NOT NULL COMMENT '会话 token 的 SHA-256',
  `device_type` VARCHAR(16) NOT NULL DEFAULT 'desktop',
  `ip` VARCHAR(45) NOT NULL DEFAULT '',
  `user_agent` VARCHAR(255) NOT NULL DEFAULT '',
  `expires_at` DATETIME NOT NULL,
  `last_seen_at` DATETIME NOT NULL,
  `revoked_at` DATETIME DEFAULT NULL,
  `revoke_reason` VARCHAR(32) DEFAULT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_token_hash` (`token_hash`),
  KEY `idx_user` (`user_id`),
  KEY `idx_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='后台管理系统会话';

-- 7. 后台登录日志表
CREATE TABLE IF NOT EXISTS `weChat_admin_login_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED DEFAULT NULL,
  `account` VARCHAR(64) NOT NULL DEFAULT '',
  `role` TINYINT NOT NULL DEFAULT 0,
  `ip` VARCHAR(45) NOT NULL DEFAULT '',
  `user_agent` VARCHAR(255) NOT NULL DEFAULT '',
  `result` TINYINT NOT NULL DEFAULT 1 COMMENT '1成功 0失败',
  `reason` VARCHAR(64) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_time` (`user_id`, `created_at`),
  KEY `idx_account_time` (`account`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='后台管理系统登录日志';
