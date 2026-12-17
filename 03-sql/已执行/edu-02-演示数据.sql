-- =============================================================
-- 开发/演示种子数据（仅本地或测试环境使用）
-- 执行：mysql --default-character-set=utf8mb4 -uroot -p < edu-02-演示数据.sql
-- 依赖：先执行 edu-01-建库建表.sql
-- 说明：小程序的 dev-login 也会自动创建 dev_student/dev_teacher/dev_admin；
--       本脚本补齐课程、视频、班级、作业、商品等演示数据。
-- =============================================================

SET NAMES utf8mb4;
USE `weChat_edu`;

INSERT IGNORE INTO `weChat_user`
  (`id`, `openid`, `nickname`, `avatar`, `role`, `real_name`, `subject_id`, `bio`, `profile_completed`,
   `grade`, `vip_expire_at`, `audit_status`, `audit_remark`, `audited_by`, `audited_at`, `status`,
   `last_login_at`, `created_at`, `updated_at`) VALUES
  (1, 'dev_student', '林小满', '', 1, '', NULL, '八年级 · 数学课代表', 1, 8, NULL, 0, '', NULL, NULL, 1, NOW(), NOW(), NOW()),
  (2, 'dev_teacher', '王强老师', '', 2, '王强', 2, '初中数学 · 7-9 年级', 1, NULL, NULL, 2, '', 9, NOW(), 1, NOW(), NOW(), NOW()),
  (3, 'dev_teacher_pending', '陈老师', '', 2, '陈明', 1, '小学语文 · 1-4 年级 · 等待审核', 1, NULL, NULL, 1, '', NULL, NULL, 1, NOW(), NOW(), NOW()),
  (9, 'dev_admin', '平台管理员', '', 9, '', NULL, '', 1, NULL, NULL, 0, '', NULL, NULL, 1, NOW(), NOW(), NOW()),
  (10, 'dev_student_2', '李华', '', 1, '', NULL, '', 1, 8, NULL, 0, '', NULL, NULL, 1, NOW(), NOW(), NOW());

INSERT IGNORE INTO `weChat_teacher_grade` (`teacher_id`, `grade`, `created_at`) VALUES
  (2, 7, NOW()), (2, 8, NOW()), (2, 9, NOW()),
  (3, 1, NOW()), (3, 2, NOW()), (3, 3, NOW()), (3, 4, NOW());

INSERT IGNORE INTO `weChat_course`
  (`id`, `subject_id`, `teacher_id`, `grade`, `title`, `cover`, `intro`, `sort`, `status`, `created_at`, `updated_at`) VALUES
  (101, 2, 2, 8, '初中数学 · 一次函数', '', '从概念、图像到实际应用，系统掌握一次函数。', 10, 1, NOW(), NOW()),
  (102, 2, 2, 9, '初中数学 · 二次函数', '', '二次函数图像、顶点式与综合应用。', 20, 1, NOW(), NOW()),
  (103, 3, 2, 8, '初中英语 · 时态专题', '', '一般现在时、现在进行时与一般过去时。', 30, 1, NOW(), NOW());

INSERT IGNORE INTO `weChat_video`
  (`id`, `course_id`, `subject_id`, `teacher_id`, `grade`, `access_type`, `title`, `description`,
   `video_url`, `cover_url`, `duration`, `file_size`, `sort`, `status`, `view_count`, `created_at`, `updated_at`) VALUES
  (201, 101, 2, 2, 8, 0, '一次函数的概念', '理解一次函数 y=kx+b 的定义与基本形式。', '/static/edu/videos/demo/sample.mp4', '', 1080, 0, 10, 1, 986, NOW(), NOW()),
  (202, 101, 2, 2, 8, 1, '一次函数的图像', '通过描点法画出一次函数图像，观察 k 的正负对增减性的影响。', '/static/edu/videos/demo/sample.mp4', '', 1104, 0, 20, 1, 986, NOW(), NOW()),
  (203, 101, 2, 2, 8, 2, '待定系数法求解析式', '已知两点求一次函数解析式，掌握设、代、解的完整步骤。', '/static/edu/videos/demo/sample.mp4', '', 1450, 0, 30, 1, 764, NOW(), NOW()),
  (204, 102, 2, 2, 9, 3, '二次函数的顶点式', '从配方法推导顶点式，快速判断开口方向、对称轴与顶点坐标。', '/static/edu/videos/demo/sample.mp4', '', 1172, 0, 10, 1, 658, NOW(), NOW()),
  (205, 103, 3, 2, 8, 0, '一般现在时 vs 现在进行时', '对比两种时态的构成与常见时间标志词。', '/static/edu/videos/demo/sample.mp4', '', 960, 0, 10, 1, 512, NOW(), NOW());

INSERT IGNORE INTO `weChat_product`
  (`id`, `type`, `ref_id`, `title`, `price`, `original_price`, `duration_days`, `status`, `sort`, `created_at`, `updated_at`) VALUES
  (2001, 2, 101, '初中数学 · 一次函数（系列）', 199.00, 299.00, 0, 1, 10, NOW(), NOW()),
  (2002, 3, 204, '二次函数的顶点式（单视频）', 9.90, 19.90, 0, 1, 20, NOW(), NOW()),
  (2003, 2, 102, '初中数学 · 二次函数（免费系列）', 0.00, 0.00, 0, 1, 30, NOW(), NOW());

INSERT IGNORE INTO `weChat_entitlement`
  (`id`, `user_id`, `type`, `ref_id`, `order_id`, `start_at`, `expire_at`, `status`, `created_at`) VALUES
  (1, 1, 2, 101, NULL, NOW(), NULL, 1, NOW()),
  (2, 1, 3, 204, NULL, NOW(), NULL, 1, NOW());

INSERT IGNORE INTO `weChat_class`
  (`id`, `teacher_id`, `subject_id`, `grade`, `name`, `intro`, `notice`, `cover`, `invite_code`,
   `member_count`, `status`, `created_at`, `updated_at`) VALUES
  (501, 2, 2, 8, '初二（3）班数学', '每周三布置作业', '请按时提交作业。', '', 'P6R3W8', 2, 1, NOW(), NOW()),
  (502, 2, 3, 8, '初二（3）班英语', '英语时态专项', '每周五前完成。', '', 'M3K8Q2', 2, 1, NOW(), NOW()),
  (503, 2, 2, 9, '初三（1）班数学', '中考复习', '', '', 'Q7T5N4', 1, 1, NOW(), NOW());

INSERT IGNORE INTO `weChat_class_member`
  (`id`, `class_id`, `user_id`, `role`, `status`, `joined_at`, `created_at`, `updated_at`) VALUES
  (1, 501, 1, 1, 1, NOW(), NOW(), NOW()),
  (2, 501, 10, 1, 1, NOW(), NOW(), NOW()),
  (3, 502, 1, 1, 1, NOW(), NOW(), NOW()),
  (4, 502, 10, 1, 1, NOW(), NOW(), NOW()),
  (5, 503, 10, 1, 1, NOW(), NOW(), NOW());

INSERT IGNORE INTO `weChat_homework`
  (`id`, `class_id`, `teacher_id`, `subject_id`, `course_id`, `title`, `content`, `attachments`,
   `deadline`, `status`, `created_at`, `updated_at`) VALUES
  (601, 501, 2, 2, 101, '一次函数课后练习', '完成课本 P32 1-5 题，拍照上传。', '[]', DATE_ADD(NOW(), INTERVAL 7 DAY), 1, NOW(), NOW()),
  (602, 502, 2, 3, 103, '一般现在时练习', '完成练习册 Unit 3。', '[]', DATE_ADD(NOW(), INTERVAL 5 DAY), 1, NOW(), NOW()),
  (603, 501, 2, 2, 101, '一次函数图像作业', '画出 y=2x+1 与 y=-2x+1 的图像并比较。', '[]', DATE_ADD(NOW(), INTERVAL 3 DAY), 1, NOW(), NOW());

INSERT IGNORE INTO `weChat_homework_submit`
  (`id`, `homework_id`, `student_id`, `content`, `images`, `video_url`, `score`, `comment`, `status`,
   `submitted_at`, `graded_at`, `created_at`, `updated_at`) VALUES
  (1, 601, 1, '第 3 题我的解法是...', '[]', '', NULL, '', 0, NOW(), NULL, NOW(), NOW()),
  (2, 601, 10, '已完成，见图片。', '[]', '', 88.0, '思路清晰，注意单位。', 1, NOW(), NOW(), NOW(), NOW());

INSERT IGNORE INTO `weChat_time_account`
  (`user_id`, `balance_seconds`, `total_earned`, `total_consumed`, `updated_at`) VALUES
  (1, 5468, 7200, 1732, NOW());

INSERT IGNORE INTO `weChat_banner`
  (`id`, `title`, `image_url`, `link_type`, `link_id`, `sort`, `status`, `created_at`) VALUES
  (1, '新老师入驻通道已开放', '', 'none', NULL, 10, 1, NOW()),
  (2, '全站 VIP · 解锁精品课', '', 'none', NULL, 20, 1, NOW());

-- 基础学生学习计划与学习记录（让首页/学习记录有真实内容）
INSERT IGNORE INTO `weChat_study_plan`
  (`id`, `user_id`, `subject_id`, `grade`, `target_score`, `target_date`, `daily_minutes`, `weekly_videos`,
   `status`, `created_at`, `updated_at`) VALUES
  (1, 1, 2, 8, 90.0, '2027-01-15', 60, 5, 1, NOW(), NOW());

INSERT IGNORE INTO `weChat_learning_record`
  (`user_id`, `video_id`, `progress`, `duration`, `finished`, `created_at`, `updated_at`) VALUES
  (1, 201, 680, 1080, 0, NOW(), NOW()),
  (1, 202, 720, 1104, 0, NOW(), NOW());
