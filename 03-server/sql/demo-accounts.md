# Demo 测试账号与数据

在 `AUTH_MODE=mock` 下使用 openid 登录：

```bash
curl -X POST http://127.0.0.1:3100/api/auth/dev-login -H "Content-Type: application/json" -d "{\"openid\":\"demo_teacher_1102\"}"
```

## 老师账号

| openid | 姓名 | 学科 | 任教年级 | 状态 |
| --- | --- | --- | --- | --- |
| demo_teacher_1101 | 赵语文 | 语文 | 1/2/3/4/5/6/7/8/9 | 已通过 |
| demo_teacher_1102 | 钱数学 | 数学 | 1/2/3/4/5/6/7/8/9 | 已通过 |
| demo_teacher_1103 | 孙英语 | 英语 | 3/4/5/6/7/8/9/10/11/12 | 已通过 |
| demo_teacher_1104 | 李物理 | 物理 | 8/9/10/11/12 | 已通过 |
| demo_teacher_1105 | 周编程 | 编程 | 1/2/3/4/5/6/7/8/9/10/11/12 | 已通过 |
| demo_teacher_1106 | 吴化学 | 化学 | 9/10/11/12 | 已通过 |
| demo_teacher_1107 | 郑生物 | 生物 | 7/8/9 | 待审核 |

## 学生账号（前 6 个）

| openid | 姓名 | 年级 |
| --- | --- | --- |
| demo_student_1001 | 张一 | 1 |
| demo_student_1002 | 王二 | 2 |
| demo_student_1003 | 李三 | 3 |
| demo_student_1004 | 赵四 | 4 |
| demo_student_1005 | 陈五 | 5 |
| demo_student_1006 | 刘六 | 6 |

## Demo 班级

| 班级 | 邀请码 | 年级 | 学科 |
| --- | --- | --- | --- |
| 一年级语文启蒙班 | DEMO01 | 1 | 语文 |
| 五年级数学提高班 | DEMO02 | 5 | 数学 |
| 三年级英语兴趣班 | DEMO03 | 3 | 英语 |
| 初二数学同步班 | DEMO04 | 8 | 数学 |
| 初二物理实验班 | DEMO05 | 8 | 物理 |
| 五年级编程社团 | DEMO06 | 5 | 编程 |
| 初三化学冲刺班 | DEMO07 | 9 | 化学 |
| 六年级阅读写作班 | DEMO08 | 6 | 语文 |

## 基础种子账号

- `student`（林小满，8 年级）
- `teacher`（王强老师，数学 7-9 年级）
- `admin`（平台管理员）

> 执行 `npm run demo:data` 会重建以上 demo 数据；基础种子账号不受影响。