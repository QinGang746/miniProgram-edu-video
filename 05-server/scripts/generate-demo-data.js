/* eslint-disable no-console */
// 生成/重置一套可用于接口联调的演示数据。
// 执行：npm run demo:data
// 只清理 1000-1999 / 2000-... 等 demo ID 段，不影响 dev_student / 种子班级等基础数据。
const fs = require('fs')
const fsp = fs.promises
const path = require('path')
const config = require('../src/config')
const db = require('../src/db')
const { nowText } = require('../src/utils/date')

const TODAY = new Date()
const pad = n => (n < 10 ? `0${n}` : `${n}`)
function dateText(days) {
  const d = new Date(TODAY.getTime() + days * 86400000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
function dayText(days) {
  const d = new Date(TODAY.getTime() + days * 86400000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function esc(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
function seeded(n) {
  const x = Math.sin(n * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

const STUDENTS = [
  [1001, '张一', 1], [1002, '王二', 2], [1003, '李三', 3], [1004, '赵四', 4],
  [1005, '陈五', 5], [1006, '刘六', 6], [1007, '杨七', 7], [1008, '周八', 8],
  [1009, '吴九', 9], [1010, '郑十', 10], [1011, '孙小雅', 1], [1012, '钱小北', 2],
  [1013, '冯小南', 3], [1014, '褚小东', 4], [1015, '卫小西', 5], [1016, '蒋小禾', 6],
  [1017, '沈小舟', 7], [1018, '韩小满', 8], [1019, '杨小树', 9], [1020, '朱小星', 10],
  [1021, '秦小月', 11], [1022, '许小川', 12], [1023, '何小年', 8], [1024, '吕小果', 9],
  [1025, '林小安', 1], [1026, '郭小然', 1], [1027, '罗小满', 1],
  [1028, '何小语', 3], [1029, '高小文', 3], [1030, '马小思', 3],
  [1031, '梁小星', 5], [1032, '宋小禾', 5], [1033, '唐小可', 5],
  [1034, '董小北', 6], [1035, '袁小南', 6], [1036, '邓小西', 6],
  [1037, '曹小树', 8], [1038, '彭小舟', 8], [1039, '于小月', 9], [1040, '程小川', 9]
]

const TEACHERS = [
  [1101, '赵语文', 1, 'chinese', [1, 2, 3, 4, 5, 6, 7, 8, 9], 2],
  [1102, '钱数学', 2, 'math', [1, 2, 3, 4, 5, 6, 7, 8, 9], 2],
  [1103, '孙英语', 3, 'english', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 2],
  [1104, '李物理', 4, 'physics', [8, 9, 10, 11, 12], 2],
  [1105, '周编程', 5, 'programming', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 2],
  [1106, '吴化学', 6, 'chemistry', [9, 10, 11, 12], 2],
  [1107, '郑生物', 7, 'biology', [7, 8, 9], 1]
]

const COURSES = [
  [2001, 1101, 'chinese', 1, '语文 · 拼音王国', '从声母韵母到拼读，适合一年级启蒙。'],
  [2002, 1101, 'chinese', 4, '语文 · 阅读理解', '带着问题读文章，掌握概括与推断。'],
  [2003, 1101, 'chinese', 6, '语文 · 作文起步', '从观察、提纲到成文，写出完整记叙文。'],
  [2004, 1102, 'math', 5, '数学 · 分数初步', '认识分数、比较大小与简单运算。'],
  [2005, 1102, 'math', 8, '数学 · 一次函数', '图像、性质与待定系数法。'],
  [2006, 1102, 'math', 9, '数学 · 二次函数', '顶点式、图像变换与综合应用。'],
  [2007, 1103, 'english', 3, '英语 · 自然拼读', '字母组合与常见发音规律。'],
  [2008, 1103, 'english', 8, '英语 · 时态专题', '一般现在时、进行时与过去时。'],
  [2009, 1104, 'physics', 8, '物理 · 力学入门', '力、压强与简单机械。'],
  [2010, 1104, 'physics', 9, '物理 · 电学基础', '电路、电流、电压与电阻。'],
  [2011, 1105, 'programming', 5, '编程 · Scratch 创意', '用积木做出第一个互动故事。'],
  [2012, 1105, 'programming', 8, '编程 · Python 入门', '变量、循环、函数与小项目。'],
  [2013, 1106, 'chemistry', 9, '化学 · 物质构成', '分子、原子、元素与化学式。'],
  [2014, 1101, 'chinese', 5, '语文 · 古诗词赏析', '从意象到情感，读懂唐宋名篇。'],
  [2015, 1103, 'english', 10, '英语 · 高中语法', '从句、非谓语与写作句型。']
]

const CLASSES = [
  [5001, 1101, 'chinese', 1, '一年级语文启蒙班', 'DEMO01'],
  [5002, 1102, 'math', 5, '五年级数学提高班', 'DEMO02'],
  [5003, 1103, 'english', 3, '三年级英语兴趣班', 'DEMO03'],
  [5004, 1102, 'math', 8, '初二数学同步班', 'DEMO04'],
  [5005, 1104, 'physics', 8, '初二物理实验班', 'DEMO05'],
  [5006, 1105, 'programming', 5, '五年级编程社团', 'DEMO06'],
  [5007, 1106, 'chemistry', 9, '初三化学冲刺班', 'DEMO07'],
  [5008, 1101, 'chinese', 6, '六年级阅读写作班', 'DEMO08']
]

const VIDEO_SUFFIX = ['概念精讲', '例题拆解', '课后巩固', '易错点复盘']

async function ensureCovers(courses) {
  const dir = path.join(config.mediaRoot, 'covers', 'demo')
  await fsp.mkdir(dir, { recursive: true })
  const colors = ['#4facfe', '#43e7d5', '#a18cd1', '#f6d365', '#fb7185', '#34d399']
  for (const course of courses) {
    const color = colors[course.id % colors.length]
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#111c2e"/></linearGradient></defs>
      <rect width="960" height="540" fill="url(#g)"/>
      <circle cx="800" cy="110" r="190" fill="rgba(255,255,255,.12)"/>
      <text x="70" y="250" font-family="Microsoft YaHei,Arial" font-size="64" font-weight="700" fill="#ffffff">${esc(course.title.split(' · ')[1] || course.title)}</text>
      <text x="72" y="320" font-family="Microsoft YaHei,Arial" font-size="30" fill="rgba(255,255,255,.78)">${esc(course.title.split(' · ')[0])} · ${course.grade} 年级</text>
      <text x="72" y="470" font-family="Arial" font-size="24" letter-spacing="6" fill="rgba(255,255,255,.55)">WECHAT EDU · DEMO</text>
    </svg>`
    await fsp.writeFile(path.join(dir, `course-${course.id}.svg`), svg, 'utf8')
  }
  const bannerDir = path.join(config.mediaRoot, 'covers', 'demo')
  for (const [id, title, sub, color] of [
    [1, '新学期 · 一起进步', '精选课程与学习计划已上线', '#4facfe'],
    [2, '老师入驻通道', '邀请码注册 · 管理员审核', '#f6d365'],
    [3, '阅读时长换好课', '看广告/做任务领取时长', '#a18cd1']
  ]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="480" viewBox="0 0 1200 480">
      <defs><linearGradient id="b${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#101a2b"/></linearGradient></defs>
      <rect width="1200" height="480" fill="url(#b${id})"/><circle cx="980" cy="90" r="220" fill="rgba(255,255,255,.1)"/>
      <text x="80" y="230" font-family="Microsoft YaHei,Arial" font-size="70" font-weight="700" fill="#fff">${esc(title)}</text>
      <text x="82" y="300" font-family="Microsoft YaHei,Arial" font-size="32" fill="rgba(255,255,255,.78)">${esc(sub)}</text>
    </svg>`
    await fsp.writeFile(path.join(bannerDir, `banner-${id}.svg`), svg, 'utf8')
  }
}

async function main() {
  console.log('开始生成 demo 数据...')
  const subjects = await db.query('SELECT id, code FROM weChat_subject')
  const subjectMap = Object.fromEntries(subjects.map(s => [s.code, Number(s.id)]))
  const grades = await db.query('SELECT grade, name FROM weChat_grade')
  const gradeMap = Object.fromEntries(grades.map(g => [Number(g.grade), g.name]))

  for (const [id, , , code] of TEACHERS) {
    if (!subjectMap[code]) throw new Error(`缺少学科 ${code}`)
  }
  for (const [, , code] of CLASSES) {
    if (!subjectMap[code]) throw new Error(`缺少学科 ${code}`)
  }

  await ensureCovers(COURSES.map(c => ({ id: c[0], title: c[4], grade: c[3] })))

  const videoRows = []
  let videoId = 3001
  for (const [courseId, teacherId, code, grade, title] of COURSES) {
    const courseVideoCount = 2 + (courseId % 2)
    const accessPattern = courseId % 3 === 0 ? [0, 1, 2] : [0, 1, 3]
    for (let i = 0; i < courseVideoCount; i += 1) {
      const suffix = VIDEO_SUFFIX[i % VIDEO_SUFFIX.length]
      const accessType = accessPattern[i % accessPattern.length]
      const duration = 600 + ((courseId * 37 + i * 113) % 1200)
      const status = courseId === 2006 && i === 2 ? 0 : (courseId === 2013 && i === 2 ? 2 : 1)
      videoRows.push({
        id: videoId,
        courseId, teacherId, code, grade,
        title: `${title.split(' · ')[1]} · ${suffix}`,
        accessType,
        duration,
        status,
        cover: `/static/edu/covers/demo/course-${courseId}.svg`
      })
      videoId += 1
    }
  }

  const classStudents = {}
  const usedStudents = new Set()
  for (const [classId, , , grade] of CLASSES) {
    const pool = STUDENTS.filter(s => s[2] === grade || (grade >= 10 && s[2] >= 10))
    const selected = []
    for (const s of pool) {
      if (selected.length >= 7) break
      selected.push(s[0])
      usedStudents.add(s[0])
    }
    let cursor = 0
    while (selected.length < 5 && STUDENTS[cursor]) {
      if (!selected.includes(STUDENTS[cursor][0])) {
        selected.push(STUDENTS[cursor][0])
        usedStudents.add(STUDENTS[cursor][0])
      }
      cursor += 1
    }
    classStudents[classId] = selected
  }

  let productId = 4001
  let orderId = 12001
  let entitlementId = 8001
  let submissionId = 7001
  let planId = 9001
  let learningId = 10001
  let ledgerId = 11001
  const now = nowText()

  await db.transaction(async conn => {
    // 只清理 demo 数据段
    await conn.query('DELETE FROM weChat_time_task_record WHERE user_id BETWEEN 1000 AND 1999')
    await conn.query('DELETE FROM weChat_time_ledger WHERE user_id BETWEEN 1000 AND 1999')
    await conn.query('DELETE FROM weChat_time_account WHERE user_id BETWEEN 1000 AND 1999')
    await conn.query('DELETE FROM weChat_learning_record WHERE id BETWEEN 10000 AND 10999')
    await conn.query('DELETE FROM weChat_study_plan WHERE id BETWEEN 9000 AND 9999')
    await conn.query('DELETE FROM weChat_entitlement WHERE id BETWEEN 8000 AND 8999')
    await conn.query('DELETE FROM weChat_order WHERE id BETWEEN 12000 AND 12999')
    await conn.query('DELETE FROM weChat_homework_submit WHERE id BETWEEN 7000 AND 7999')
    await conn.query('DELETE FROM weChat_homework WHERE id BETWEEN 6000 AND 6999')
    await conn.query('DELETE FROM weChat_class_member WHERE class_id BETWEEN 5000 AND 5999')
    await conn.query('DELETE FROM weChat_class WHERE id BETWEEN 5000 AND 5999')
    await conn.query('DELETE FROM weChat_product WHERE id BETWEEN 4000 AND 4999')
    await conn.query('DELETE FROM weChat_video WHERE id BETWEEN 3000 AND 3999')
    await conn.query('DELETE FROM weChat_course WHERE id BETWEEN 2000 AND 2999')
    await conn.query('DELETE FROM weChat_teacher_grade WHERE teacher_id BETWEEN 1000 AND 1999')
    await conn.query('DELETE FROM weChat_user WHERE id BETWEEN 1000 AND 1999')
    await conn.query('DELETE FROM weChat_banner WHERE id BETWEEN 9000 AND 9999')

    for (const [id, nickname, grade] of STUDENTS) {
      await conn.query(
        `INSERT INTO weChat_user
          (id, openid, nickname, avatar, role, profile_completed, grade, vip_expire_at, audit_status,
           status, last_login_at, created_at, updated_at)
         VALUES (?, ?, ?, '', 1, 1, ?, ?, 0, 1, ?, ?, ?)`,
        [
          id, `demo_student_${id}`, nickname, grade,
          id === 1002 ? dateText(90) : null,
          now, now, now
        ]
      )
    }
    for (const [id, nickname, subjectId, code, teacherGrades, audit] of TEACHERS) {
      await conn.query(
        `INSERT INTO weChat_user
          (id, openid, nickname, avatar, role, real_name, subject_id, bio, profile_completed, grade,
           audit_status, status, last_login_at, created_at, updated_at)
         VALUES (?, ?, ?, '', 2, ?, ?, ?, 1, NULL, ?, 1, ?, ?, ?)`,
        [
          id, `demo_teacher_${id}`, nickname, nickname, subjectId,
          `${nickname.replace('老师', '')}老师 · demo 账号`, audit, now, now, now
        ]
      )
      for (const grade of teacherGrades) {
        await conn.query(
          'INSERT IGNORE INTO weChat_teacher_grade (teacher_id, grade, created_at) VALUES (?, ?, ?)',
          [id, grade, now]
        )
      }
    }

    for (const [id, teacherId, code, grade, title, intro] of COURSES) {
      await conn.query(
        `INSERT INTO weChat_course
          (id, subject_id, teacher_id, grade, title, cover, intro, sort, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          id, subjectMap[code], teacherId, grade, title,
          `/static/edu/covers/demo/course-${id}.svg`, intro, id % 100, now, now
        ]
      )
    }

    for (const video of videoRows) {
      await conn.query(
        `INSERT INTO weChat_video
          (id, course_id, subject_id, teacher_id, grade, access_type, title, description,
           video_url, cover_url, duration, file_size, sort, status, view_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '/static/edu/videos/demo/sample.mp4', ?, ?, 0, ?, ?, ?, ?, ?)`,
        [
          video.id, video.courseId, subjectMap[video.code], video.teacherId, video.grade,
          video.accessType, video.title, `演示视频：${video.title}`,
          video.cover, video.duration, video.id % 20, video.status,
          100 + (video.id % 900), now, now
        ]
      )
    }

    const productByCourse = {}
    for (const course of COURSES) {
      const [courseId] = course
      const videos = videoRows.filter(v => v.courseId === courseId)
      if (videos.some(v => v.accessType === 2)) {
        const price = courseId % 4 === 0 ? 0 : (courseId % 3 === 0 ? 99 : 199)
        await conn.query(
          `INSERT INTO weChat_product
            (id, type, ref_id, title, price, original_price, duration_days, status, sort, created_at, updated_at)
           VALUES (?, 2, ?, ?, ?, ?, 0, 1, ?, ?, ?)`,
          [productId, courseId, `${course[4]}（系列）`, price, price + 100, courseId % 100, now, now]
        )
        productByCourse[courseId] = { id: productId, type: 2, refId: courseId, price }
        productId += 1
      }
      for (const video of videos.filter(v => v.accessType === 3)) {
        const price = video.id % 5 === 0 ? 0 : 9.9
        await conn.query(
          `INSERT INTO weChat_product
            (id, type, ref_id, title, price, original_price, duration_days, status, sort, created_at, updated_at)
           VALUES (?, 3, ?, ?, ?, ?, 0, 1, ?, ?, ?)`,
          [productId, video.id, `${video.title}（单视频）`, price, price + 10, video.id % 100, now, now]
        )
        productId += 1
      }
    }

    const demoSeries = Object.values(productByCourse).find(p => p.type === 2 && p.price > 0)
    const demoSingle = await conn.query(
      'SELECT id, type, ref_id, price FROM weChat_product WHERE type = 3 AND id > 4000 ORDER BY id ASC LIMIT 1'
    ).then(rows => rows[0][0])
    if (demoSeries) {
      const orderNo = `DEMO${Date.now()}S1`
      await conn.query(
        `INSERT INTO weChat_order
          (id, order_no, user_id, product_id, product_type, ref_id, amount, status, pay_trade_no, paid_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 2, ?, ?, 1, 'MOCK-S1', ?, ?, ?)`,
        [orderId, orderNo, 1001, demoSeries.id, demoSeries.refId, demoSeries.price, now, now, now]
      )
      await conn.query(
        `INSERT INTO weChat_entitlement (id, user_id, type, ref_id, order_id, start_at, expire_at, status, created_at)
         VALUES (?, 1001, 2, ?, ?, ?, NULL, 1, ?)`,
        [entitlementId, demoSeries.refId, orderId, now, now]
      )
      orderId += 1; entitlementId += 1
    }
    if (demoSingle) {
      const orderNo = `DEMO${Date.now()}V1`
      await conn.query(
        `INSERT INTO weChat_order
          (id, order_no, user_id, product_id, product_type, ref_id, amount, status, pay_trade_no, paid_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 3, ?, ?, 1, 'MOCK-V1', ?, ?, ?)`,
        [orderId, orderNo, 1003, demoSingle.id, demoSingle.ref_id, demoSingle.price, now, now, now]
      )
      await conn.query(
        `INSERT INTO weChat_entitlement (id, user_id, type, ref_id, order_id, start_at, expire_at, status, created_at)
         VALUES (?, 1003, 3, ?, ?, ?, NULL, 1, ?)`,
        [entitlementId, demoSingle.ref_id, orderId, now, now]
      )
      orderId += 1; entitlementId += 1
    }
    // demo VIP 用户
    await conn.query(
      `INSERT INTO weChat_order
        (id, order_no, user_id, product_id, product_type, ref_id, amount, status, pay_trade_no, paid_at, created_at, updated_at)
       VALUES (?, ?, 1002, 1001, 1, 0, 29.00, 1, 'MOCK-VIP', ?, ?, ?)`,
      [orderId, `DEMO${Date.now()}VIP`, now, now, now]
    )
    await conn.query(
      `INSERT INTO weChat_entitlement (id, user_id, type, ref_id, order_id, start_at, expire_at, status, created_at)
       VALUES (?, 1002, 1, 0, ?, ?, ?, 1, ?)`,
      [entitlementId, orderId, now, dateText(90), now]
    )
    orderId += 1; entitlementId += 1

    for (const [classId, teacherId, code, grade, name, inviteCode] of CLASSES) {
      const memberIds = classStudents[classId]
      await conn.query(
        `INSERT INTO weChat_class
          (id, teacher_id, subject_id, grade, name, intro, notice, cover, invite_code,
           member_count, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          classId, teacherId, subjectMap[code], grade, name,
          `${name} · 演示班级`, '请按时完成作业，有问题在课堂交流。',
          `/static/edu/covers/demo/course-${COURSES.find(c => c[2] === code && c[3] === grade)?.[0] || 2001}.svg`,
          inviteCode, memberIds.length, now, now
        ]
      )
      let memberId = classId * 10 + 1
      for (const userId of memberIds) {
        await conn.query(
          `INSERT INTO weChat_class_member
            (id, class_id, user_id, role, status, joined_at, created_at, updated_at)
           VALUES (?, ?, ?, 1, 1, ?, ?, ?)`,
          [memberId, classId, userId, now, now, now]
        )
        memberId += 1
      }
    }

    const homeworkPerClass = 2
    for (const [classId, teacherId, code, grade, name] of CLASSES) {
      const course = COURSES.find(c => c[2] === code && c[3] === grade) ||
        COURSES.find(c => c[2] === code) || COURSES[0]
      for (let i = 0; i < homeworkPerClass; i += 1) {
        const id = 6000 + (classId - 5000) * 10 + i + 1
        const status = i === 1 && classId % 2 === 0 ? 2 : 1
        const deadline = dateText(i === 0 ? 7 : -2)
        await conn.query(
          `INSERT INTO weChat_homework
            (id, class_id, teacher_id, subject_id, course_id, title, content, attachments, deadline, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?)`,
          [
            id, classId, teacherId, subjectMap[code], course[0],
            `${name} · ${i === 0 ? '随堂练习' : '阶段巩固'}`,
            '完成本次练习，拍照或文字提交；注意写清步骤。',
            deadline, status, now, now
          ]
        )
        const members = classStudents[classId] || []
        const submitCount = i === 0 ? Math.min(3, members.length) : Math.min(2, members.length)
        for (let j = 0; j < submitCount; j += 1) {
          const studentId = members[j]
          const graded = j === 0
          const score = graded ? Math.round(60 + seeded(id + j) * 38) : null
          const submittedAt = dateText(-(j + 1))
          await conn.query(
            `INSERT INTO weChat_homework_submit
              (id, homework_id, student_id, content, images, video_url, score, comment, status,
               submitted_at, graded_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, '[]', '', ?, ?, ?, ?, ?, ?, ?)`,
            [
              submissionId, id, studentId,
              `我的答案：第 ${j + 1} 题已完成，见解题步骤。`,
              score, graded ? '步骤完整，注意单位和书写规范。' : '', graded ? 1 : 0,
              submittedAt, graded ? now : null, submittedAt, now
            ]
          )
          submissionId += 1
        }
      }
    }

    for (const student of STUDENTS.slice(0, 10)) {
      const [userId, , grade] = student
      const subject = COURSES.find(c => c[3] === grade) || COURSES[0]
      await conn.query(
        `INSERT INTO weChat_study_plan
          (id, user_id, subject_id, grade, target_score, target_date, daily_minutes, weekly_videos, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          planId, userId, subjectMap[subject[2]], grade, 85 + (userId % 10),
          dayText(90), 45 + (userId % 3) * 15, 4 + (userId % 3), now, now
        ]
      )
      planId += 1
    }

    for (const student of STUDENTS) {
      const [userId, , grade] = student
      const candidates = videoRows.filter(v => v.grade === grade && v.status === 1).slice(0, 3)
      for (const video of candidates) {
        const progress = Math.round(video.duration * (0.25 + seeded(video.id + userId) * 0.7))
        const finished = progress / video.duration >= 0.95 ? 1 : 0
        await conn.query(
          `INSERT INTO weChat_learning_record
            (id, user_id, video_id, progress, duration, finished, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            learningId, userId, video.id, progress, video.duration, finished,
            dateText(-(userId % 5 + 1)), dateText(-(userId % 3))
          ]
        )
        learningId += 1
      }
    }

    for (const student of STUDENTS) {
      const [userId] = student
      const balance = 0 + Math.round(seeded(userId) * 9000)
      await conn.query(
        `INSERT INTO weChat_time_account
          (user_id, balance_seconds, total_earned, total_consumed, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, balance, balance + 1200, 1200, now]
      )
      if (userId % 4 === 0) {
        await conn.query(
          `INSERT INTO weChat_time_ledger
            (id, user_id, direction, seconds, source, ref_id, balance_after, created_at)
           VALUES (?, ?, 1, 600, 'ad', 1, ?, ?)`,
          [ledgerId, userId, balance, now]
        )
        ledgerId += 1
      }
    }

    for (const [id, title, sub, color] of [
      [9001, '新学期 · 一起进步', '精选课程与学习计划已上线'],
      [9002, '老师入驻通道', '邀请码注册 · 管理员审核'],
      [9003, '阅读时长换好课', '看广告/做任务领取时长']
    ]) {
      await conn.query(
        `INSERT INTO weChat_banner (id, title, image_url, link_type, link_id, sort, status, created_at)
         VALUES (?, ?, ?, 'none', NULL, ?, 1, ?)`,
        [id, title, `/static/edu/covers/demo/banner-${id - 9000}.svg`, id - 9000, now]
      )
    }

    await conn.query(
      `UPDATE weChat_class c
          SET member_count = (SELECT COUNT(*) FROM weChat_class_member m WHERE m.class_id = c.id AND m.status = 1)
        WHERE c.id BETWEEN 5000 AND 5999`
    )
  })

  const subjectNames = { chinese: '语文', math: '数学', english: '英语', physics: '物理', programming: '编程', chemistry: '化学', biology: '生物' }
  const accountLines = [
    '# Demo 测试账号与数据',
    '',
    '在 `AUTH_MODE=mock` 下使用 openid 登录：',
    '',
    '```bash',
    'curl -X POST http://127.0.0.1:3100/api/auth/dev-login -H "Content-Type: application/json" -d "{\\"openid\\":\\"demo_teacher_1102\\"}"',
    '```',
    '',
    '## 老师账号',
    '',
    '| openid | 姓名 | 学科 | 任教年级 | 状态 |',
    '| --- | --- | --- | --- | --- |'
  ]
  for (const [id, nickname, , code, teacherGrades, audit] of TEACHERS) {
    accountLines.push(`| demo_teacher_${id} | ${nickname} | ${subjectNames[code]} | ${teacherGrades.join('/')} | ${audit === 2 ? '已通过' : '待审核'} |`)
  }
  accountLines.push('', '## 学生账号（前 6 个）', '', '| openid | 姓名 | 年级 |', '| --- | --- | --- |')
  for (const [id, nickname, grade] of STUDENTS.slice(0, 6)) {
    accountLines.push(`| demo_student_${id} | ${nickname} | ${grade} |`)
  }
  accountLines.push('', '## Demo 班级', '', '| 班级 | 邀请码 | 年级 | 学科 |', '| --- | --- | --- | --- |')
  for (const [, , code, grade, name, inviteCode] of CLASSES) {
    accountLines.push(`| ${name} | ${inviteCode} | ${grade} | ${subjectNames[code]} |`)
  }
  accountLines.push('', '## 基础种子账号', '', '- `student`（林小满，8 年级）', '- `teacher`（王强老师，数学 7-9 年级）', '- `admin`（平台管理员）', '', '> 执行 `npm run demo:data` 会重建以上 demo 数据；基础种子账号不受影响。')
  await fsp.writeFile(path.join(__dirname, '..', '..', '03-sql', 'demo-accounts.md'), accountLines.join('\n'), 'utf8')

  const counts = {
    users: (await db.one('SELECT COUNT(*) AS n FROM weChat_user')).n,
    courses: (await db.one('SELECT COUNT(*) AS n FROM weChat_course')).n,
    videos: (await db.one('SELECT COUNT(*) AS n FROM weChat_video')).n,
    classes: (await db.one('SELECT COUNT(*) AS n FROM weChat_class')).n,
    homework: (await db.one('SELECT COUNT(*) AS n FROM weChat_homework')).n,
    submissions: (await db.one('SELECT COUNT(*) AS n FROM weChat_homework_submit')).n
  }
  console.log('demo 数据完成：', JSON.stringify(counts))
  console.log('登录账号：dev-student / dev-teacher / dev-admin 仍可用')
  console.log('demo 班级邀请码：DEMO01 ~ DEMO08')
  console.log('demo 教师：1001-1999 段中的 1101-1107（1107 待审核）')
  await db.pool.end()
}

main().catch(async err => {
  console.error('生成 demo 数据失败：', err && err.stack ? err.stack : err)
  try { await db.pool.end() } catch (_) { /* ignore */ }
  process.exit(1)
})
