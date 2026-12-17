-- =============================================================
-- 微课学堂（weChat-edu-video）数据库初始化脚本
-- 数据库：weChat_edu
-- 兼容：MySQL 5.5+（本地 5.5.62 / 服务器以实际版本为准）
-- 说明：
--   1. 脚本可重复执行（CREATE TABLE IF NOT EXISTS / INSERT IGNORE）
--   2. 不使用 JSON 类型、DATETIME 默认值等 5.5 不支持的特性
--   3. 时间字段由服务端写入
--   4. v0.2：新增班级（群）、班级成员、老师审核字段、电脑上传码
-- 执行：
--   mysql --default-character-set=utf8mb4 -uroot -p < edu-01-建库建表.sql
-- =============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `weChat_edu`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_general_ci;

USE `weChat_edu`;

-- -------------------------------------------------------------
-- 1. 用户（学生 / 老师 / 管理员）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_user` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `openid` VARCHAR(64) NOT NULL COMMENT '微信 openid',
  `unionid` VARCHAR(64) DEFAULT NULL COMMENT '微信 unionid（预留）',
  `nickname` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '昵称',
  `avatar` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '头像 URL',
  `role` TINYINT NOT NULL DEFAULT 1 COMMENT '1学生 2老师 9管理员',
  `real_name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '老师真实姓名',
  `subject_id` INT UNSIGNED DEFAULT NULL COMMENT '老师任教学科',
  `bio` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '简介',
  `phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '手机号（预留）',
  `profile_completed` TINYINT NOT NULL DEFAULT 0 COMMENT '0待完善 1已完成',
  `grade` TINYINT UNSIGNED DEFAULT NULL COMMENT '学生当前年级 1-12；老师为空',
  `vip_expire_at` DATETIME DEFAULT NULL COMMENT '全站 VIP 到期时间',
  `audit_status` TINYINT NOT NULL DEFAULT 0 COMMENT '老师审核：0无需/未提交 1待审核 2已通过 3已驳回',
  `audit_remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '审核备注/驳回原因',
  `audited_by` BIGINT UNSIGNED DEFAULT NULL COMMENT '审核管理员',
  `audited_at` DATETIME DEFAULT NULL COMMENT '审核时间',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 0禁用',
  `last_login_at` DATETIME DEFAULT NULL COMMENT '最后登录时间',
  `created_at` DATETIME NOT NULL COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_openid` (`openid`),
  KEY `idx_role` (`role`),
  KEY `idx_subject` (`subject_id`),
  KEY `idx_grade` (`grade`),
  KEY `idx_vip_expire` (`vip_expire_at`),
  KEY `idx_audit_status` (`audit_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='用户';

-- -------------------------------------------------------------
-- 2. 学科
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_subject` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(32) NOT NULL COMMENT '英文目录名：chinese/math/...',
  `name` VARCHAR(32) NOT NULL COMMENT '中文名',
  `icon` VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'ColorUI 图标 class 或图片 URL',
  `color` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '主题色',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序，越小越前',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1启用 0停用',
  `created_at` DATETIME NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`),
  KEY `idx_status_sort` (`status`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='学科';

-- -------------------------------------------------------------
-- 3. 课程
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_course` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `subject_id` INT UNSIGNED NOT NULL COMMENT '学科 ID',
  `teacher_id` BIGINT UNSIGNED NOT NULL COMMENT '创建老师',
  `grade` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '年级 1-12',
  `title` VARCHAR(100) NOT NULL COMMENT '课程名',
  `cover` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '封面 URL',
  `intro` TEXT COMMENT '简介',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1上架 0下架',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_subject_status` (`subject_id`, `status`),
  KEY `idx_grade_subject` (`grade`, `subject_id`, `status`),
  KEY `idx_teacher` (`teacher_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='课程';

-- -------------------------------------------------------------
-- 4. 视频（公开内容）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_video` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `course_id` BIGINT UNSIGNED NOT NULL COMMENT '课程 ID',
  `subject_id` INT UNSIGNED NOT NULL COMMENT '学科 ID（冗余）',
  `teacher_id` BIGINT UNSIGNED NOT NULL COMMENT '上传老师',
  `grade` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '年级 1-12',
  `access_type` TINYINT NOT NULL DEFAULT 0 COMMENT '0免费 1VIP 2系列 3单视频',
  `title` VARCHAR(100) NOT NULL COMMENT '标题',
  `description` TEXT COMMENT '简介',
  `video_url` VARCHAR(500) NOT NULL COMMENT '相对路径 /static/edu/videos/...',
  `cover_url` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '封面 URL',
  `duration` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '时长（秒）',
  `file_size` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '文件大小（字节）',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '课程内排序',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0草稿 1上架 2下架 3已删除',
  `view_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '播放次数',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_course_sort` (`course_id`, `sort`),
  KEY `idx_subject_status` (`subject_id`, `status`),
  KEY `idx_grade_subject` (`grade`, `subject_id`, `status`),
  KEY `idx_teacher` (`teacher_id`),
  KEY `idx_access` (`access_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='视频';

-- -------------------------------------------------------------
-- 5. 学习记录
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_learning_record` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '学生 ID',
  `video_id` BIGINT UNSIGNED NOT NULL COMMENT '视频 ID',
  `progress` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已看秒数',
  `duration` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '视频总时长（秒）',
  `finished` TINYINT NOT NULL DEFAULT 0 COMMENT '0未完成 1已完成',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_video` (`user_id`, `video_id`),
  KEY `idx_user_updated` (`user_id`, `updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='学习记录';

-- -------------------------------------------------------------
-- 6. 班级（群）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_class` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `teacher_id` BIGINT UNSIGNED NOT NULL COMMENT '群主/创建老师',
  `subject_id` INT UNSIGNED DEFAULT NULL COMMENT '学科 ID',
  `grade` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '年级 1-12',
  `name` VARCHAR(64) NOT NULL COMMENT '班级名称',
  `intro` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '简介',
  `notice` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '公告',
  `cover` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '封面，可空',
  `invite_code` VARCHAR(16) NOT NULL COMMENT '6-8 位邀请码',
  `member_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '成员数（冗余）',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 0归档',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_invite_code` (`invite_code`),
  KEY `idx_teacher_status` (`teacher_id`, `status`),
  KEY `idx_grade` (`grade`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='班级（群）';

-- -------------------------------------------------------------
-- 7. 班级成员（学生）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_class_member` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `class_id` BIGINT UNSIGNED NOT NULL COMMENT '班级 ID',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '学生 ID',
  `role` TINYINT NOT NULL DEFAULT 1 COMMENT '1学生 2助教（预留）',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 0已移除',
  `joined_at` DATETIME NOT NULL COMMENT '加入时间',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_class_user` (`class_id`, `user_id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='班级成员';

-- -------------------------------------------------------------
-- 8. 作业（按班级）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_homework` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `class_id` BIGINT UNSIGNED NOT NULL COMMENT '所属班级',
  `teacher_id` BIGINT UNSIGNED NOT NULL COMMENT '布置老师（冗余）',
  `subject_id` INT UNSIGNED NOT NULL COMMENT '学科 ID',
  `course_id` BIGINT UNSIGNED DEFAULT NULL COMMENT '关联课程，可空',
  `title` VARCHAR(100) NOT NULL COMMENT '标题',
  `content` TEXT COMMENT '作业要求',
  `attachments` TEXT COMMENT '图片附件 JSON 字符串',
  `deadline` DATETIME DEFAULT NULL COMMENT '截止时间，空为长期',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '0草稿 1已发布 2已关闭',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_class_status` (`class_id`, `status`),
  KEY `idx_teacher_status` (`teacher_id`, `status`),
  KEY `idx_subject_status` (`subject_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='作业';

-- -------------------------------------------------------------
-- 9. 作业提交
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_homework_submit` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `homework_id` BIGINT UNSIGNED NOT NULL COMMENT '作业 ID',
  `student_id` BIGINT UNSIGNED NOT NULL COMMENT '学生 ID',
  `content` TEXT COMMENT '文字答案',
  `images` TEXT COMMENT '图片 JSON 字符串',
  `video_url` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '视频作业（预留）',
  `score` DECIMAL(4,1) DEFAULT NULL COMMENT '分数 0-100',
  `comment` TEXT COMMENT '老师评语',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0已提交 1已批改',
  `submitted_at` DATETIME NOT NULL COMMENT '提交时间',
  `graded_at` DATETIME DEFAULT NULL COMMENT '批改时间',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_homework_student` (`homework_id`, `student_id`),
  KEY `idx_student` (`student_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='作业提交';

-- -------------------------------------------------------------
-- 10. 分片上传会话
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_upload_session` (
  `id` VARCHAR(40) NOT NULL COMMENT 'uploadId（UUID）',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '上传老师',
  `file_name` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '原文件名',
  `file_type` VARCHAR(20) NOT NULL DEFAULT 'video' COMMENT 'video/image',
  `subject_id` INT UNSIGNED DEFAULT NULL COMMENT '学科，决定目录',
  `course_id` BIGINT UNSIGNED DEFAULT NULL COMMENT '课程，可空',
  `total_chunks` INT UNSIGNED NOT NULL COMMENT '分片总数',
  `chunk_size` INT UNSIGNED NOT NULL COMMENT '分片大小',
  `received_chunks` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已接收数',
  `file_size` BIGINT UNSIGNED NOT NULL COMMENT '文件总大小',
  `temp_dir` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '临时目录',
  `result_url` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '合并后相对 URL',
  `video_id` BIGINT UNSIGNED DEFAULT NULL COMMENT '已绑定视频 ID，防止重复创建',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0上传中 1已完成 2失败 3合并中',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_status` (`user_id`, `status`),
  KEY `idx_status_created` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='分片上传会话';

-- -------------------------------------------------------------
-- 11. 电脑上传一次性码
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_upload_ticket` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(16) NOT NULL COMMENT '6 位数字码',
  `teacher_id` BIGINT UNSIGNED NOT NULL COMMENT '老师 ID',
  `expires_at` DATETIME NOT NULL COMMENT '过期时间',
  `used_at` DATETIME DEFAULT NULL COMMENT '兑换时间',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0未使用 1已使用 2已过期',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`),
  KEY `idx_teacher_status` (`teacher_id`, `status`),
  KEY `idx_status_expires` (`status`, `expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='电脑上传一次性码';

-- -------------------------------------------------------------
-- 12. 首页轮播（预留）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_banner` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '标题',
  `image_url` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '图片 URL',
  `link_type` VARCHAR(20) NOT NULL DEFAULT 'none' COMMENT 'none/video/course',
  `link_id` BIGINT UNSIGNED DEFAULT NULL COMMENT '关联 ID',
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1启用 0停用',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_status_sort` (`status`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='首页轮播';

-- -------------------------------------------------------------
-- 13. 年级字典
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_grade` (
  `grade` TINYINT UNSIGNED NOT NULL COMMENT '1-12',
  `name` VARCHAR(16) NOT NULL COMMENT '一年级…高三',
  `stage` VARCHAR(16) NOT NULL COMMENT '小学/初中/高中',
  `sort` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`grade`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='年级';

-- -------------------------------------------------------------
-- 14. 年级-学科映射（一年级没有物理等）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_grade_subject` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `grade` TINYINT UNSIGNED NOT NULL,
  `subject_id` INT UNSIGNED NOT NULL,
  `sort` INT NOT NULL DEFAULT 0,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_grade_subject` (`grade`, `subject_id`),
  KEY `idx_subject` (`subject_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='年级学科映射';

-- -------------------------------------------------------------
-- 15. 老师任教年级（可多个）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_teacher_grade` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `teacher_id` BIGINT UNSIGNED NOT NULL,
  `grade` TINYINT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_teacher_grade` (`teacher_id`, `grade`),
  KEY `idx_grade` (`grade`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='老师任教年级';

-- -------------------------------------------------------------
-- 16. 学生年级变更记录
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_grade_change_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `from_grade` TINYINT UNSIGNED DEFAULT NULL,
  `to_grade` TINYINT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='年级变更记录';

-- -------------------------------------------------------------
-- 17. 学习计划
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_study_plan` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `subject_id` INT UNSIGNED DEFAULT NULL,
  `grade` TINYINT UNSIGNED NOT NULL,
  `target_score` DECIMAL(4,1) NOT NULL DEFAULT 90.0,
  `target_date` DATE DEFAULT NULL,
  `daily_minutes` INT UNSIGNED NOT NULL DEFAULT 60,
  `weekly_videos` INT UNSIGNED NOT NULL DEFAULT 5,
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1进行中 0已完成 2已归档',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_status` (`user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='学习计划';

-- -------------------------------------------------------------
-- 18. 商品（VIP / 系列 / 单视频）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_product` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `type` TINYINT NOT NULL COMMENT '1VIP 2系列 3单视频',
  `ref_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '课程/视频 ID；VIP 为 0',
  `title` VARCHAR(100) NOT NULL,
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `original_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `duration_days` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0永久；VIP 为天数',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1上架 0下架',
  `sort` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_type_ref` (`type`, `ref_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='商品';

-- -------------------------------------------------------------
-- 19. 订单
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_order` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_no` VARCHAR(40) NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `product_type` TINYINT NOT NULL,
  `ref_id` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0待支付 1已支付 2已关闭 3已退款',
  `pay_trade_no` VARCHAR(64) NOT NULL DEFAULT '',
  `paid_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_user_status` (`user_id`, `status`),
  KEY `idx_product` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='订单';

-- -------------------------------------------------------------
-- 20. 用户权益（VIP / 系列 / 单视频）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_entitlement` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `type` TINYINT NOT NULL COMMENT '1VIP 2系列 3单视频',
  `ref_id` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `order_id` BIGINT UNSIGNED DEFAULT NULL,
  `start_at` DATETIME NOT NULL,
  `expire_at` DATETIME DEFAULT NULL COMMENT 'NULL 为永久',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1有效 0失效',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_type_ref` (`user_id`, `type`, `ref_id`, `status`),
  KEY `idx_expire` (`expire_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='用户权益';

-- -------------------------------------------------------------
-- -------------------------------------------------------------
-- 21. 阅读时长账户
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_time_account` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `balance_seconds` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '剩余阅读时长（秒）',
  `total_earned` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_consumed` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='阅读时长账户';

-- -------------------------------------------------------------
-- 22. 阅读时长流水
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_time_ledger` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `direction` TINYINT NOT NULL COMMENT '1获得 2消耗',
  `seconds` INT UNSIGNED NOT NULL,
  `source` VARCHAR(32) NOT NULL DEFAULT '' COMMENT 'ad/read/video/watch',
  `ref_id` BIGINT UNSIGNED DEFAULT NULL,
  `balance_after` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_created` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='阅读时长流水';

-- -------------------------------------------------------------
-- 23. 观看会话（按真实播放秒数扣时长）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_watch_session` (
  `id` VARCHAR(40) NOT NULL COMMENT 'sessionId（UUID）',
  `user_id` BIGINT UNSIGNED NOT NULL,
  `video_id` BIGINT UNSIGNED NOT NULL,
  `started_at` DATETIME NOT NULL,
  `last_heartbeat_at` DATETIME DEFAULT NULL,
  `watched_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0进行中 1已结束 2时长耗尽',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_status` (`user_id`, `status`),
  KEY `idx_video` (`video_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='观看会话';

-- -------------------------------------------------------------
-- 24. 阅读时长任务
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_time_task` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `type` VARCHAR(16) NOT NULL COMMENT 'ad/read/video',
  `title` VARCHAR(100) NOT NULL,
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `reward_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `daily_limit` INT UNSIGNED NOT NULL DEFAULT 1,
  `status` TINYINT NOT NULL DEFAULT 1,
  `sort` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_status_sort` (`status`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='阅读时长任务';

-- -------------------------------------------------------------
-- 25. 阅读时长任务完成记录
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_time_task_record` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `task_id` INT UNSIGNED NOT NULL,
  `task_date` DATE NOT NULL,
  `reward_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_task_date` (`user_id`, `task_id`, `task_date`),
  KEY `idx_date` (`task_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='阅读时长任务记录';

-- -------------------------------------------------------------
-- 26. AI 功能开关
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_feature_flag` (
  `feature_key` VARCHAR(64) NOT NULL COMMENT 'ai_solver/ai_grading',
  `name` VARCHAR(64) NOT NULL,
  `enabled` TINYINT NOT NULL DEFAULT 0 COMMENT '1全局开启 0关闭（仅白名单）',
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`feature_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='AI功能开关';

-- -------------------------------------------------------------
-- 27. AI 功能白名单
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weChat_feature_whitelist` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `feature_key` VARCHAR(64) NOT NULL,
  `scope_type` TINYINT NOT NULL COMMENT '1用户 2角色 3年级',
  `scope_value` VARCHAR(32) NOT NULL COMMENT '用户ID/角色值/年级',
  `status` TINYINT NOT NULL DEFAULT 1,
  `expire_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_feature_scope` (`feature_key`, `scope_type`, `scope_value`),
  KEY `idx_feature_status` (`feature_key`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='AI功能白名单';

-- 种子数据：学科
-- icon 使用 ColorUI 字体 class，前端可直接 <text class="{{icon}}">
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_subject` (`code`, `name`, `icon`, `color`, `sort`, `status`, `created_at`) VALUES
  ('chinese',     '语文', 'cuIcon-read',     '#e54d42', 10, 1, NOW()),
  ('math',        '数学', 'cuIcon-form',     '#0081ff', 20, 1, NOW()),
  ('english',     '英语', 'cuIcon-read',     '#6739b6', 30, 1, NOW()),
  ('physics',     '物理', 'cuIcon-explore',  '#1cbbb4', 40, 1, NOW()),
  ('chemistry',   '化学', 'cuIcon-magic',    '#f37b1d', 50, 1, NOW()),
  ('biology',     '生物', 'cuIcon-emoji',    '#39b54a', 60, 1, NOW()),
  ('history',     '历史', 'cuIcon-time',     '#a5673f', 70, 1, NOW()),
  ('geography',   '地理', 'cuIcon-global',   '#0aa1ed', 80, 1, NOW()),
  ('politics',    '政治', 'cuIcon-people',   '#e03997', 90, 1, NOW()),
  ('programming', '编程', 'cuIcon-creative', '#8799a3', 100, 1, NOW());

-- -------------------------------------------------------------
-- 种子数据：年级 1-12
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_grade` (`grade`, `name`, `stage`, `sort`) VALUES
  (1,  '一年级', '小学', 1),
  (2,  '二年级', '小学', 2),
  (3,  '三年级', '小学', 3),
  (4,  '四年级', '小学', 4),
  (5,  '五年级', '小学', 5),
  (6,  '六年级', '小学', 6),
  (7,  '七年级', '初中', 7),
  (8,  '八年级', '初中', 8),
  (9,  '九年级', '初中', 9),
  (10, '高一',   '高中', 10),
  (11, '高二',   '高中', 11),
  (12, '高三',   '高中', 12);

-- -------------------------------------------------------------
-- 种子数据：年级-学科映射
-- 语文/数学/编程 1-12；英语 3-12；物理 8-12；化学 9-12；其余文综理综 7-12
-- 后续可通过后台调整，不需要改代码
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_grade_subject` (`grade`, `subject_id`, `sort`, `status`, `created_at`)
SELECT g.grade, s.id, s.sort, 1, NOW()
FROM `weChat_grade` g
JOIN `weChat_subject` s ON s.code IN ('chinese', 'math', 'programming');

INSERT IGNORE INTO `weChat_grade_subject` (`grade`, `subject_id`, `sort`, `status`, `created_at`)
SELECT g.grade, s.id, s.sort, 1, NOW()
FROM `weChat_grade` g
JOIN `weChat_subject` s ON s.code = 'english'
WHERE g.grade >= 3;

INSERT IGNORE INTO `weChat_grade_subject` (`grade`, `subject_id`, `sort`, `status`, `created_at`)
SELECT g.grade, s.id, s.sort, 1, NOW()
FROM `weChat_grade` g
JOIN `weChat_subject` s ON s.code = 'physics'
WHERE g.grade >= 8;

INSERT IGNORE INTO `weChat_grade_subject` (`grade`, `subject_id`, `sort`, `status`, `created_at`)
SELECT g.grade, s.id, s.sort, 1, NOW()
FROM `weChat_grade` g
JOIN `weChat_subject` s ON s.code = 'chemistry'
WHERE g.grade >= 9;

INSERT IGNORE INTO `weChat_grade_subject` (`grade`, `subject_id`, `sort`, `status`, `created_at`)
SELECT g.grade, s.id, s.sort, 1, NOW()
FROM `weChat_grade` g
JOIN `weChat_subject` s ON s.code IN ('biology', 'history', 'geography', 'politics')
WHERE g.grade >= 7;

-- -------------------------------------------------------------
-- 种子数据：VIP 套餐（系列/单视频商品由运营在后台按课程/视频创建）
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_product`
  (`id`, `type`, `ref_id`, `title`, `price`, `original_price`, `duration_days`, `status`, `sort`, `created_at`, `updated_at`) VALUES
  (1001, 1, 0, 'VIP 月卡', 29.00,  39.00,  30,  1, 10, NOW(), NOW()),
  (1002, 1, 0, 'VIP 季卡', 69.00,  99.00,  90,  1, 20, NOW(), NOW()),
  (1003, 1, 0, 'VIP 年卡', 199.00, 299.00, 365, 1, 30, NOW(), NOW());

-- -------------------------------------------------------------
-- 种子数据：阅读时长任务
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_time_task`
  (`id`, `type`, `title`, `description`, `reward_seconds`, `daily_limit`, `status`, `sort`, `created_at`) VALUES
  (1, 'ad',    '看广告领 10 分钟',             '激励视频广告（演示）', 600,  3, 1, 10, NOW()),
  (2, 'read',  '阅读 10 分钟送 35 分钟',       '阅读推荐教育文章',     2100, 1, 1, 20, NOW()),
  (3, 'video', '看推荐视频 5 分钟送 10 分钟',  '观看推荐公开课',       600,  1, 1, 30, NOW());

-- -------------------------------------------------------------
-- 种子数据：功能开关（AI + 支付入口，生产按需调整 enabled）
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_feature_flag`
  (`feature_key`, `name`, `enabled`, `description`, `updated_at`) VALUES
  ('ai_solver',  'AI 解题', 1, '学生/老师上传图片或文字，AI 给出解题思路', NOW()),
  ('ai_grading', 'AI 批改', 1, '老师批改作业时，AI 给出建议分数与评语',     NOW()),
  ('payment_enabled', 'VIP/购买入口', 0, '关闭后隐藏 VIP、系列、单视频购买入口', NOW());

-- -------------------------------------------------------------
-- 种子数据：AI 功能白名单（开关关闭时仍可用）
-- scope_type：1 用户 / 2 角色 / 3 年级
-- -------------------------------------------------------------
INSERT IGNORE INTO `weChat_feature_whitelist`
  (`feature_key`, `scope_type`, `scope_value`, `status`, `created_at`) VALUES
  ('ai_solver',  1, '1', 1, NOW()),
  ('ai_solver',  1, '2', 1, NOW()),
  ('ai_solver',  2, '2', 1, NOW()),
  ('ai_solver',  3, '8', 1, NOW()),
  ('ai_solver',  3, '9', 1, NOW()),
  ('ai_grading', 1, '2', 1, NOW()),
  ('ai_grading', 2, '2', 1, NOW()),
  ('ai_grading', 3, '7', 1, NOW()),
  ('ai_grading', 3, '8', 1, NOW()),
  ('ai_grading', 3, '9', 1, NOW());

SET FOREIGN_KEY_CHECKS = 1;
