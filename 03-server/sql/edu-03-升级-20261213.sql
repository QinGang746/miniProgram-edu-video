-- 已有数据库升级脚本：为上传会话增加 video_id（2026-12-13）
-- 新库直接执行 edu-01-建库建表.sql 已包含该字段，无需执行本文件。
-- 执行：mysql --default-character-set=utf8mb4 -uroot -p < edu-03-升级-20261213.sql

USE `weChat_edu`;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'weChat_upload_session'
    AND column_name = 'video_id'
);
SET @ddl := IF(
  @col_exists = 0,
  'ALTER TABLE `weChat_upload_session` ADD COLUMN `video_id` BIGINT UNSIGNED DEFAULT NULL COMMENT ''已绑定视频 ID，防止重复创建'' AFTER `result_url`',
  'SELECT 1'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

ALTER TABLE `weChat_upload_session`
  MODIFY COLUMN `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0上传中 1已完成 2失败 3合并中';
