// 静态 UI 原型演示数据（无后端依赖）
// v0.3：新增 1-12 年级、年级学科映射、学习计划、VIP/系列/单视频解锁

const users = {
  student: {
    id: 1,
    role: 1,
    roleKey: 'student',
    roleName: '学生',
    nickname: '林小满',
    shortName: '林',
    avatarColor: '#0081ff',
    bio: '八年级 · 数学课代表',
    grade: 8,
    gradeName: '八年级',
    className: '八年级（3）班',
    auditStatus: 2,
    vipExpireAt: '',
    stats: { studyHours: 18.5, finishedVideos: 26, classCount: 2 }
  },
  teacher: {
    id: 2,
    role: 2,
    roleKey: 'teacher',
    roleName: '老师',
    nickname: '王强老师',
    shortName: '王',
    avatarColor: '#f37b1d',
    realName: '王强',
    subjectName: '数学',
    grades: [7, 8, 9],
    gradeNames: '七年级、八年级、九年级',
    bio: '初中数学 · 7-9 年级',
    auditStatus: 2,
    stats: { videoCount: 18, classCount: 3, homeworkCount: 12, pendingGrade: 13, studentCount: 96 }
  },
  teacherPending: {
    id: 3,
    role: 2,
    roleKey: 'teacher',
    roleName: '老师（审核中）',
    nickname: '陈老师',
    shortName: '陈',
    avatarColor: '#f37b1d',
    realName: '陈明',
    subjectName: '语文',
    grades: [1, 2, 3, 4],
    gradeNames: '一年级、二年级、三年级、四年级',
    bio: '小学语文 · 1-4 年级 · 等待管理员审核',
    auditStatus: 1,
    stats: { videoCount: 0, classCount: 0, homeworkCount: 0, pendingGrade: 0, studentCount: 0 }
  },
  admin: {
    id: 9,
    role: 9,
    roleKey: 'admin',
    roleName: '管理员',
    nickname: '平台管理员',
    shortName: '管',
    avatarColor: '#6739b6',
    bio: '微课学堂 · 内容与教师审核',
    auditStatus: 2,
    stats: { userCount: 1286, teacherCount: 36, pendingTeacher: 3, videoCount: 214 }
  }
}

const grades = [
  { grade: 1, name: '一年级', stage: '小学' },
  { grade: 2, name: '二年级', stage: '小学' },
  { grade: 3, name: '三年级', stage: '小学' },
  { grade: 4, name: '四年级', stage: '小学' },
  { grade: 5, name: '五年级', stage: '小学' },
  { grade: 6, name: '六年级', stage: '小学' },
  { grade: 7, name: '七年级', stage: '初中' },
  { grade: 8, name: '八年级', stage: '初中' },
  { grade: 9, name: '九年级', stage: '初中' },
  { grade: 10, name: '高一', stage: '高中' },
  { grade: 11, name: '高二', stage: '高中' },
  { grade: 12, name: '高三', stage: '高中' }
]

// 年级 → 学科 code 映射；后台可通过 grade_subject 表配置
const gradeSubjects = {
  1: ['chinese', 'math', 'programming'],
  2: ['chinese', 'math', 'programming'],
  3: ['chinese', 'math', 'english', 'programming'],
  4: ['chinese', 'math', 'english', 'programming'],
  5: ['chinese', 'math', 'english', 'programming'],
  6: ['chinese', 'math', 'english', 'programming'],
  7: ['chinese', 'math', 'english', 'biology', 'history', 'geography', 'politics', 'programming'],
  8: ['chinese', 'math', 'english', 'physics', 'biology', 'history', 'geography', 'politics', 'programming'],
  9: ['chinese', 'math', 'english', 'physics', 'chemistry', 'biology', 'history', 'geography', 'politics', 'programming'],
  10: ['chinese', 'math', 'english', 'physics', 'chemistry', 'biology', 'history', 'geography', 'politics', 'programming'],
  11: ['chinese', 'math', 'english', 'physics', 'chemistry', 'biology', 'history', 'geography', 'politics', 'programming'],
  12: ['chinese', 'math', 'english', 'physics', 'chemistry', 'biology', 'history', 'geography', 'politics', 'programming']
}

const subjects = [
  { id: 1, code: 'chinese', name: '语文', icon: 'cuIcon-read', color: '#e54d42' },
  { id: 2, code: 'math', name: '数学', icon: 'cuIcon-form', color: '#0081ff' },
  { id: 3, code: 'english', name: '英语', icon: 'cuIcon-read', color: '#6739b6' },
  { id: 4, code: 'physics', name: '物理', icon: 'cuIcon-explore', color: '#1cbbb4' },
  { id: 5, code: 'chemistry', name: '化学', icon: 'cuIcon-magic', color: '#f37b1d' },
  { id: 6, code: 'biology', name: '生物', icon: 'cuIcon-emoji', color: '#39b54a' },
  { id: 7, code: 'history', name: '历史', icon: 'cuIcon-time', color: '#a5673f' },
  { id: 8, code: 'geography', name: '地理', icon: 'cuIcon-global', color: '#0aa1ed' },
  { id: 9, code: 'politics', name: '政治', icon: 'cuIcon-people', color: '#e03997' },
  { id: 10, code: 'programming', name: '编程', icon: 'cuIcon-creative', color: '#8799a3' }
]

const courses = [
  {
    id: 101, subjectId: 2, subjectCode: 'math', subjectName: '数学', grade: 8,
    title: '初中数学 · 一次函数', intro: '从变量关系出发，理解一次函数的图像、性质与实际应用。',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    videoCount: 12, studentCount: 326, gradeName: '八年级',
    coverClass: 'cover-math', icon: 'cuIcon-form', status: 1
  },
  {
    id: 102, subjectId: 2, subjectCode: 'math', subjectName: '数学', grade: 9,
    title: '初中数学 · 二次函数', intro: '顶点式、交点式与图像变换，一次讲透二次函数。',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    videoCount: 9, studentCount: 284, gradeName: '九年级',
    coverClass: 'cover-math', icon: 'cuIcon-form', status: 1
  },
  {
    id: 103, subjectId: 3, subjectCode: 'english', subjectName: '英语', grade: 8,
    title: '初中英语 · 语法基础', intro: '时态、从句、非谓语，语法体系一次搭建。',
    teacherId: 3, teacherName: '李娜老师', teacherShort: '李',
    videoCount: 15, studentCount: 412, gradeName: '八年级',
    coverClass: 'cover-english', icon: 'cuIcon-read', status: 1
  },
  {
    id: 104, subjectId: 4, subjectCode: 'physics', subjectName: '物理', grade: 8,
    title: '初中物理 · 力学入门', intro: '从生活现象出发，理解力、运动与牛顿定律。',
    teacherId: 4, teacherName: '陈志远老师', teacherShort: '陈',
    videoCount: 11, studentCount: 238, gradeName: '八年级',
    coverClass: 'cover-physics', icon: 'cuIcon-explore', status: 1
  },
  {
    id: 105, subjectId: 1, subjectCode: 'chinese', subjectName: '语文', grade: 8,
    title: '初中语文 · 阅读理解', intro: '记叙文、说明文、议论文的答题思路与模板。',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    videoCount: 8, studentCount: 196, gradeName: '八年级',
    coverClass: 'cover-chinese', icon: 'cuIcon-read', status: 1
  },
  {
    id: 106, subjectId: 10, subjectCode: 'programming', subjectName: '编程', grade: 7,
    title: 'Python 入门 · 从 0 到 1', intro: '变量、循环、函数与一个小项目，零基础也能学。',
    teacherId: 6, teacherName: '周航老师', teacherShort: '周',
    videoCount: 14, studentCount: 508, gradeName: '七年级',
    coverClass: 'cover-programming', icon: 'cuIcon-creative', status: 1
  },
  {
    id: 107, subjectId: 5, subjectCode: 'chemistry', subjectName: '化学', grade: 9,
    title: '初中化学 · 方程式与计算', intro: '质量守恒、化学方程式配平与计算专项。',
    teacherId: 7, teacherName: '刘洋老师', teacherShort: '刘',
    videoCount: 10, studentCount: 174, gradeName: '九年级',
    coverClass: 'cover-chemistry', icon: 'cuIcon-magic', status: 1
  },
  {
    id: 108, subjectId: 7, subjectCode: 'history', subjectName: '历史', grade: 8,
    title: '中国近代史 · 脉络梳理', intro: '从鸦片战争到新中国成立，一条时间线串起来。',
    teacherId: 8, teacherName: '赵宁老师', teacherShort: '赵',
    videoCount: 7, studentCount: 143, gradeName: '八年级',
    coverClass: 'cover-history', icon: 'cuIcon-time', status: 1
  },
  {
    id: 109, subjectId: 1, subjectCode: 'chinese', subjectName: '语文', grade: 2,
    title: '小学语文 · 看图写话', intro: '从一句话到一段话，学会观察图片、展开想象。',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    videoCount: 10, studentCount: 268, gradeName: '二年级',
    coverClass: 'cover-chinese', icon: 'cuIcon-read', status: 1
  },
  {
    id: 110, subjectId: 2, subjectCode: 'math', subjectName: '数学', grade: 2,
    title: '小学数学 · 乘法口诀', intro: '用儿歌和图形理解乘法，熟记 1-9 的口诀。',
    teacherId: 10, teacherName: '周敏老师', teacherShort: '周',
    videoCount: 8, studentCount: 312, gradeName: '二年级',
    coverClass: 'cover-math', icon: 'cuIcon-form', status: 1
  },
  {
    id: 111, subjectId: 2, subjectCode: 'math', subjectName: '数学', grade: 10,
    title: '高一数学 · 集合与函数', intro: '集合语言、函数概念与表示法，高中开局第一课。',
    teacherId: 11, teacherName: '孙老师', teacherShort: '孙',
    videoCount: 12, studentCount: 188, gradeName: '高一',
    coverClass: 'cover-math', icon: 'cuIcon-form', status: 1
  },
  {
    id: 112, subjectId: 3, subjectCode: 'english', subjectName: '英语', grade: 3,
    title: '小学英语 · 字母与音标', intro: '26 个字母、自然拼读与日常问候。',
    teacherId: 12, teacherName: '何老师', teacherShort: '何',
    videoCount: 9, studentCount: 224, gradeName: '三年级',
    coverClass: 'cover-english', icon: 'cuIcon-read', status: 1
  },
  {
    id: 113, subjectId: 1, subjectCode: 'chinese', subjectName: '语文', grade: 1,
    title: '小学语文 · 拼音启蒙', intro: '声母、韵母、整体认读音节，打好识字基础。',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    videoCount: 11, studentCount: 340, gradeName: '一年级',
    coverClass: 'cover-chinese', icon: 'cuIcon-read', status: 1
  },
  {
    id: 114, subjectId: 1, subjectCode: 'chinese', subjectName: '语文', grade: 4,
    title: '小学语文 · 作文起步', intro: '写人、写事、写景，掌握段落结构。',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    videoCount: 8, studentCount: 205, gradeName: '四年级',
    coverClass: 'cover-chinese', icon: 'cuIcon-read', status: 1
  },
  {
    id: 115, subjectId: 2, subjectCode: 'math', subjectName: '数学', grade: 7,
    title: '初中数学 · 有理数', intro: '正负数、数轴、绝对值与有理数运算。',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    videoCount: 10, studentCount: 276, gradeName: '七年级',
    coverClass: 'cover-math', icon: 'cuIcon-form', status: 1
  }
]

const videos = [
  {
    id: 201, courseId: 101, subjectCode: 'math', subjectName: '数学', grade: 8, gradeName: '八年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '一次函数的概念', duration: 1260, durationText: '21:00', views: 1286,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '本节课从生活中的变量关系出发，引出一次函数的定义，重点讲解 y = kx + b 中 k、b 的意义。',
    progress: 42, status: 1, uploadDate: '2026-12-08', courseTitle: '初中数学 · 一次函数'
  },
  {
    id: 202, courseId: 101, subjectCode: 'math', subjectName: '数学', grade: 8, gradeName: '八年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '一次函数的图像', duration: 1104, durationText: '18:24', views: 986,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange',
    description: '通过描点法画出一次函数图像，观察 k 的正负对增减性的影响。',
    progress: 0, status: 1, uploadDate: '2026-12-09', courseTitle: '初中数学 · 一次函数'
  },
  {
    id: 203, courseId: 101, subjectCode: 'math', subjectName: '数学', grade: 8, gradeName: '八年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '待定系数法求解析式', duration: 1450, durationText: '24:10', views: 764,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 2, accessText: '系列', accessClass: 'bg-purple',
    description: '已知两点求一次函数解析式，掌握设、代、解的完整步骤。',
    progress: 0, status: 1, uploadDate: '2026-12-10', courseTitle: '初中数学 · 一次函数'
  },
  {
    id: 204, courseId: 102, subjectCode: 'math', subjectName: '数学', grade: 9, gradeName: '九年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '二次函数的顶点式', duration: 1172, durationText: '19:32', views: 658,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 3, accessText: '单买', accessClass: 'bg-blue',
    description: '从配方法推导顶点式，快速判断开口方向、对称轴与顶点坐标。',
    progress: 0, status: 1, uploadDate: '2026-12-07', courseTitle: '初中数学 · 二次函数'
  },
  {
    id: 205, courseId: 103, subjectCode: 'english', subjectName: '英语', grade: 8, gradeName: '八年级',
    teacherId: 3, teacherName: '李娜老师', teacherShort: '李',
    title: '一般现在时 vs 现在进行时', duration: 1005, durationText: '16:45', views: 1120,
    coverClass: 'cover-english', icon: 'cuIcon-read', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '通过对比时间标志词和动词形式，彻底区分两个高频时态。',
    progress: 100, status: 1, uploadDate: '2026-12-06', courseTitle: '初中英语 · 语法基础'
  },
  {
    id: 206, courseId: 104, subjectCode: 'physics', subjectName: '物理', grade: 8, gradeName: '八年级',
    teacherId: 4, teacherName: '陈志远老师', teacherShort: '陈',
    title: '牛顿第一定律', duration: 1338, durationText: '22:18', views: 892,
    coverClass: 'cover-physics', icon: 'cuIcon-explore', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange',
    description: '从伽利略斜面实验出发，理解惯性定律与力不是维持运动的原因。',
    progress: 0, status: 1, uploadDate: '2026-12-05', courseTitle: '初中物理 · 力学入门'
  },
  {
    id: 207, courseId: 105, subjectCode: 'chinese', subjectName: '语文', grade: 8, gradeName: '八年级',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    title: '记叙文阅读：概括题', duration: 1206, durationText: '20:06', views: 731,
    coverClass: 'cover-chinese', icon: 'cuIcon-read', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '三步法概括文章主要内容，避免漏点与过度概括。',
    progress: 0, status: 1, uploadDate: '2026-12-04', courseTitle: '初中语文 · 阅读理解'
  },
  {
    id: 208, courseId: 106, subjectCode: 'programming', subjectName: '编程', grade: 7, gradeName: '七年级',
    teacherId: 6, teacherName: '周航老师', teacherShort: '周',
    title: '变量与数据类型', duration: 1540, durationText: '25:40', views: 1450,
    coverClass: 'cover-programming', icon: 'cuIcon-creative', accessType: 2, accessText: '系列', accessClass: 'bg-purple',
    description: '认识 int、float、str、bool，学会用变量保存和操作数据。',
    progress: 68, status: 1, uploadDate: '2026-12-03', courseTitle: 'Python 入门 · 从 0 到 1'
  },
  {
    id: 209, courseId: 107, subjectCode: 'chemistry', subjectName: '化学', grade: 9, gradeName: '九年级',
    teacherId: 7, teacherName: '刘洋老师', teacherShort: '刘',
    title: '质量守恒定律', duration: 1042, durationText: '17:22', views: 540,
    coverClass: 'cover-chemistry', icon: 'cuIcon-magic', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange',
    description: '通过实验理解反应前后质量守恒，并学会解释常见现象。',
    progress: 0, status: 1, uploadDate: '2026-12-02', courseTitle: '初中化学 · 方程式与计算'
  },
  {
    id: 210, courseId: 108, subjectCode: 'history', subjectName: '历史', grade: 8, gradeName: '八年级',
    teacherId: 8, teacherName: '赵宁老师', teacherShort: '赵',
    title: '鸦片战争', duration: 1575, durationText: '26:15', views: 612,
    coverClass: 'cover-history', icon: 'cuIcon-time', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '背景、过程、影响三部分梳理鸦片战争，建立近代史起点框架。',
    progress: 0, status: 1, uploadDate: '2026-12-01', courseTitle: '中国近代史 · 脉络梳理'
  },
  {
    id: 211, courseId: 101, subjectCode: 'math', subjectName: '数学', grade: 8, gradeName: '八年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '一次函数与方程', duration: 1388, durationText: '23:08', views: 703,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 2, accessText: '系列', accessClass: 'bg-purple',
    description: '从函数图像看一元一次方程的解，建立数形结合意识。',
    progress: 0, status: 1, uploadDate: '2026-11-30', courseTitle: '初中数学 · 一次函数'
  },
  {
    id: 212, courseId: 103, subjectCode: 'english', subjectName: '英语', grade: 8, gradeName: '八年级',
    teacherId: 3, teacherName: '李娜老师', teacherShort: '李',
    title: '宾语从句', duration: 1310, durationText: '21:50', views: 830,
    coverClass: 'cover-english', icon: 'cuIcon-read', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange',
    description: '宾语从句的引导词、语序与主从时态呼应。',
    progress: 0, status: 1, uploadDate: '2026-11-29', courseTitle: '初中英语 · 语法基础'
  },
  {
    id: 213, courseId: 109, subjectCode: 'chinese', subjectName: '语文', grade: 2, gradeName: '二年级',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    title: '看图写话：一句话起步', duration: 720, durationText: '12:00', views: 980,
    coverClass: 'cover-chinese', icon: 'cuIcon-read', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '观察图片中的人物、地点、动作，用一句话说清楚。',
    progress: 0, status: 1, uploadDate: '2026-11-28', courseTitle: '小学语文 · 看图写话'
  },
  {
    id: 214, courseId: 110, subjectCode: 'math', subjectName: '数学', grade: 2, gradeName: '二年级',
    teacherId: 10, teacherName: '周敏老师', teacherShort: '周',
    title: '乘法口诀：二三得六', duration: 840, durationText: '14:00', views: 1206,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '用图形和儿歌理解 2、3 的乘法口诀。',
    progress: 0, status: 1, uploadDate: '2026-11-27', courseTitle: '小学数学 · 乘法口诀'
  },
  {
    id: 215, courseId: 111, subjectCode: 'math', subjectName: '数学', grade: 10, gradeName: '高一',
    teacherId: 11, teacherName: '孙老师', teacherShort: '孙',
    title: '集合的概念与表示', duration: 1680, durationText: '28:00', views: 540,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange',
    description: '集合的定义、元素特性、列举法与描述法。',
    progress: 0, status: 1, uploadDate: '2026-11-26', courseTitle: '高一数学 · 集合与函数'
  },
  {
    id: 216, courseId: 112, subjectCode: 'english', subjectName: '英语', grade: 3, gradeName: '三年级',
    teacherId: 12, teacherName: '何老师', teacherShort: '何',
    title: '26 个字母与自然拼读', duration: 900, durationText: '15:00', views: 870,
    coverClass: 'cover-english', icon: 'cuIcon-read', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '认读字母、掌握常见字母组合的发音。',
    progress: 0, status: 1, uploadDate: '2026-11-25', courseTitle: '小学英语 · 字母与音标'
  },
  {
    id: 217, courseId: 113, subjectCode: 'chinese', subjectName: '语文', grade: 1, gradeName: '一年级',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    title: '拼音：声母 b p m f', duration: 780, durationText: '13:00', views: 1320,
    coverClass: 'cover-chinese', icon: 'cuIcon-read', accessType: 0, accessText: '免费', accessClass: 'bg-green',
    description: '认读声母、练习拼读，配合儿歌记忆。',
    progress: 0, status: 1, uploadDate: '2026-11-24', courseTitle: '小学语文 · 拼音启蒙'
  },
  {
    id: 218, courseId: 114, subjectCode: 'chinese', subjectName: '语文', grade: 4, gradeName: '四年级',
    teacherId: 5, teacherName: '张敏老师', teacherShort: '张',
    title: '写事作文：把经过写清楚', duration: 1080, durationText: '18:00', views: 460,
    coverClass: 'cover-chinese', icon: 'cuIcon-read', accessType: 2, accessText: '系列', accessClass: 'bg-purple',
    description: '按起因、经过、结果搭结构，把一件事写完整。',
    progress: 0, status: 1, uploadDate: '2026-11-23', courseTitle: '小学语文 · 作文起步'
  },
  {
    id: 219, courseId: 115, subjectCode: 'math', subjectName: '数学', grade: 7, gradeName: '七年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '正数与负数', duration: 960, durationText: '16:00', views: 720,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 2, accessText: '免费系列', accessClass: 'bg-green',
    description: '从温度、海拔等生活情境认识正负数。',
    progress: 0, status: 1, uploadDate: '2026-11-22', courseTitle: '初中数学 · 有理数'
  },
  {
    id: 220, courseId: 102, subjectCode: 'math', subjectName: '数学', grade: 9, gradeName: '九年级',
    teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    title: '二次函数与一元二次方程', duration: 1500, durationText: '25:00', views: 390,
    coverClass: 'cover-math', icon: 'cuIcon-form', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange',
    description: '从图像交点理解方程根与判别式。',
    progress: 0, status: 1, uploadDate: '2026-11-21', courseTitle: '初中数学 · 二次函数'
  }
]

const classes = [
  {
    id: 501, name: '八年级（3）班数学', shortName: '8', teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    subjectName: '数学', grade: 8, gradeName: '八年级', memberCount: 32, homeworkCount: 8, inviteCode: 'M3K8Q2',
    notice: '每周三晚 8 点前提交作业，逾期视为未交。有疑问可在班级里留言。',
    joined: true, status: 1, coverClass: 'cover-math', icon: 'cuIcon-form',
    createdAt: '2026-09-01'
  },
  {
    id: 502, name: '八年级（3）班英语', shortName: '英', teacherId: 3, teacherName: '李娜老师', teacherShort: '李',
    subjectName: '英语', grade: 8, gradeName: '八年级', memberCount: 30, homeworkCount: 5, inviteCode: 'E7T2P9',
    notice: '每周一、四布置作业，周五晚 10 点截止。',
    joined: true, status: 1, coverClass: 'cover-english', icon: 'cuIcon-read',
    createdAt: '2026-09-01'
  },
  {
    id: 503, name: '九年级（1）班数学', shortName: '9', teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    subjectName: '数学', grade: 9, gradeName: '九年级', memberCount: 28, homeworkCount: 6, inviteCode: 'A9B4C1',
    notice: '每周一布置周末卷，周日 20:00 前提交。',
    joined: false, status: 1, coverClass: 'cover-math', icon: 'cuIcon-form',
    createdAt: '2026-09-01'
  },
  {
    id: 504, name: '八年级（3）班物理', shortName: '物', teacherId: 4, teacherName: '陈志远老师', teacherShort: '陈',
    subjectName: '物理', grade: 8, gradeName: '八年级', memberCount: 31, homeworkCount: 4, inviteCode: 'P6R3W8',
    notice: '实验报告请拍照上传，注意写清实验步骤与结论。',
    joined: false, status: 1, coverClass: 'cover-physics', icon: 'cuIcon-explore',
    createdAt: '2026-09-01'
  },
  {
    id: 505, name: '八年级数学提高班', shortName: '提', teacherId: 2, teacherName: '王强老师', teacherShort: '王',
    subjectName: '数学', grade: 8, gradeName: '八年级', memberCount: 18, homeworkCount: 3, inviteCode: 'W2N7H5',
    notice: '提高班作业难度较高，建议先看完对应视频再完成。',
    joined: false, status: 1, coverClass: 'cover-math', icon: 'cuIcon-form',
    createdAt: '2026-10-08'
  }
]

// 作业数据保持原有演示不变，班级 503 的展示名同步为九年级
const homework = [
  {
    id: 601, classId: 501, className: '八年级（3）班数学', subjectName: '数学',
    teacherName: '王强老师', title: '一次函数课后练习',
    content: '完成课本 P32 第 1-5 题，重点写清自变量取值范围；第 5 题需要画出函数图像并标注关键点。拍照上传，字迹清晰。',
    deadline: '2026-12-20 23:59', deadlineText: '12-20 23:59 截止',
    status: 1, teacherStatus: 'published', studentStatus: 'pending',
    statusText: '待提交', statusClass: 'bg-blue',
    attachments: 1, submittedCount: 28, totalCount: 32, pendingGrade: 4,
    myContent: '', myImages: [], score: null, comment: '',
    createdAt: '2026-12-12 08:30'
  },
  {
    id: 602, classId: 501, className: '八年级（3）班数学', subjectName: '数学',
    teacherName: '王强老师', title: '一次函数图像专项',
    content: '用描点法画出 y = 2x + 1 与 y = -x + 3 的图像，并回答：两条直线交点坐标是什么？',
    deadline: '2026-12-16 23:59', deadlineText: '12-16 23:59 截止',
    status: 1, teacherStatus: 'published', studentStatus: 'graded',
    statusText: '已批改', statusClass: 'bg-green',
    attachments: 0, submittedCount: 32, totalCount: 32, pendingGrade: 0,
    myContent: '交点坐标是 (2/3, 7/3)，图像略。', myImages: [], score: 92.5,
    comment: '思路清晰，图像关键点标注完整；第 2 问可再写出代入验证过程。',
    createdAt: '2026-12-10 09:00'
  },
  {
    id: 603, classId: 502, className: '八年级（3）班英语', subjectName: '英语',
    teacherName: '李娜老师', title: '一般现在时练习',
    content: '完成练习册 Unit 5 语法部分，重点区分一般现在时与现在进行时。',
    deadline: '2026-12-18 22:00', deadlineText: '12-18 22:00 截止',
    status: 1, teacherStatus: 'published', studentStatus: 'submitted',
    statusText: '待批改', statusClass: 'bg-orange',
    attachments: 0, submittedCount: 21, totalCount: 30, pendingGrade: 9,
    myContent: '已完成练习册 P45-46，拍照上传。', myImages: [1, 2], score: null, comment: '',
    createdAt: '2026-12-11 16:20'
  },
  {
    id: 604, classId: 505, className: '八年级数学提高班', subjectName: '数学',
    teacherName: '王强老师', title: '二次函数预习单',
    content: '预习二次函数顶点式，完成预习单第 1-3 题，标记不理解的地方。',
    deadline: '2026-12-19 20:00', deadlineText: '12-19 20:00 截止',
    status: 1, teacherStatus: 'published', studentStatus: null,
    statusText: '待批改 6', statusClass: 'bg-orange',
    attachments: 0, submittedCount: 12, totalCount: 18, pendingGrade: 6,
    createdAt: '2026-12-11 10:00'
  },
  {
    id: 605, classId: 503, className: '九年级（1）班数学', subjectName: '数学',
    teacherName: '王强老师', title: '周末综合卷',
    content: '完成周末综合卷（函数与导数），限时 90 分钟，家长签字后拍照上传。',
    deadline: '2026-12-21 20:00', deadlineText: '12-21 20:00 截止',
    status: 1, teacherStatus: 'published', studentStatus: null,
    statusText: '待批改 3', statusClass: 'bg-orange',
    attachments: 1, submittedCount: 25, totalCount: 28, pendingGrade: 3,
    createdAt: '2026-12-12 07:50'
  },
  {
    id: 606, classId: 501, className: '八年级（3）班数学', subjectName: '数学',
    teacherName: '王强老师', title: '错题整理（已关闭）',
    content: '整理本周错题，写出错误原因与正确解法。',
    deadline: '2026-12-10 23:59', deadlineText: '已截止',
    status: 2, teacherStatus: 'closed', studentStatus: 'graded',
    statusText: '已结束', statusClass: 'bg-gray',
    attachments: 0, submittedCount: 30, totalCount: 32, pendingGrade: 0,
    myContent: '已整理 8 道错题。', myImages: [1], score: 88, comment: '整理认真，建议补上第 6 题的检验步骤。',
    createdAt: '2026-12-05 09:00'
  }
]

const submissions = {
  601: [
    { id: 701, homeworkId: 601, studentId: 11, studentName: '陈小雨', studentShort: '陈', avatarColor: '#0081ff', submittedAt: '12-12 20:30', status: 0, content: '第 3 题我的解法是先设解析式，再代入两点坐标……', images: 2, score: null, comment: '' },
    { id: 702, homeworkId: 601, studentId: 12, studentName: '林子轩', studentShort: '林', avatarColor: '#39b54a', submittedAt: '12-12 19:10', status: 0, content: '老师，第 5 题的图像我画在作业本上了。', images: 1, score: null, comment: '' },
    { id: 703, homeworkId: 601, studentId: 13, studentName: '周可欣', studentShort: '周', avatarColor: '#f37b1d', submittedAt: '12-11 21:45', status: 0, content: '已完成 1-5 题，第 4 题不太确定。', images: 3, score: null, comment: '' },
    { id: 704, homeworkId: 601, studentId: 14, studentName: '王浩然', studentShort: '王', avatarColor: '#6739b6', submittedAt: '12-11 20:02', status: 0, content: '完成，请老师批改。', images: 2, score: null, comment: '' }
  ],
  602: [
    { id: 711, homeworkId: 602, studentId: 11, studentName: '陈小雨', studentShort: '陈', avatarColor: '#0081ff', submittedAt: '12-15 19:30', status: 1, content: '交点坐标 (2/3, 7/3)，图像已画。', images: 2, score: 92.5, comment: '思路清晰，图像关键点标注完整。' },
    { id: 712, homeworkId: 602, studentId: 12, studentName: '林子轩', studentShort: '林', avatarColor: '#39b54a', submittedAt: '12-15 18:10', status: 1, content: '已完成。', images: 1, score: 85, comment: '第 2 问缺少代入验证。' }
  ],
  604: [
    { id: 721, homeworkId: 604, studentId: 15, studentName: '李思远', studentShort: '李', avatarColor: '#1cbbb4', submittedAt: '12-12 20:11', status: 0, content: '预习单已完成，顶点式还不太理解。', images: 2, score: null, comment: '' },
    { id: 722, homeworkId: 604, studentId: 16, studentName: '赵一诺', studentShort: '赵', avatarColor: '#e03997', submittedAt: '12-12 18:40', status: 0, content: '完成 1-3 题。', images: 1, score: null, comment: '' }
  ],
  605: [
    { id: 731, homeworkId: 605, studentId: 17, studentName: '孙嘉怡', studentShort: '孙', avatarColor: '#a5673f', submittedAt: '12-12 19:55', status: 0, content: '综合卷已完成，家长已签字。', images: 3, score: null, comment: '' }
  ]
}

const classmates = [
  { id: 11, name: '陈小雨', shortName: '陈', avatarColor: '#0081ff', joinedAt: '2026-09-02', role: '学生' },
  { id: 12, name: '林子轩', shortName: '林', avatarColor: '#39b54a', joinedAt: '2026-09-02', role: '学生' },
  { id: 13, name: '周可欣', shortName: '周', avatarColor: '#f37b1d', joinedAt: '2026-09-03', role: '学生' },
  { id: 14, name: '王浩然', shortName: '王', avatarColor: '#6739b6', joinedAt: '2026-09-03', role: '学生' },
  { id: 15, name: '李思远', shortName: '李', avatarColor: '#1cbbb4', joinedAt: '2026-09-05', role: '学生' },
  { id: 16, name: '赵一诺', shortName: '赵', avatarColor: '#e03997', joinedAt: '2026-09-08', role: '学生' },
  { id: 17, name: '孙嘉怡', shortName: '孙', avatarColor: '#a5673f', joinedAt: '2026-09-10', role: '学生' },
  { id: 18, name: '吴梓涵', shortName: '吴', avatarColor: '#0081ff', joinedAt: '2026-09-12', role: '学生' }
]

const pendingTeachers = [
  { id: 801, name: '李娜', shortName: '李', avatarColor: '#6739b6', subjectName: '英语', grades: [7, 8, 9], gradeNames: '七、八、九年级', phone: '138****2311', appliedAt: '2026-12-11 18:20', status: 1, statusText: '待审核', statusClass: 'bg-orange', remark: '' },
  { id: 802, name: '陈志远', shortName: '陈', avatarColor: '#1cbbb4', subjectName: '物理', grades: [8, 9], gradeNames: '八、九年级', phone: '139****8876', appliedAt: '2026-12-12 09:05', status: 1, statusText: '待审核', statusClass: 'bg-orange', remark: '' },
  { id: 803, name: '赵宁', shortName: '赵', avatarColor: '#a5673f', subjectName: '历史', grades: [7, 8, 9], gradeNames: '七、八、九年级', phone: '137****5620', appliedAt: '2026-12-10 14:30', status: 1, statusText: '待审核', statusClass: 'bg-orange', remark: '' },
  { id: 804, name: '张敏', shortName: '张', avatarColor: '#e54d42', subjectName: '语文', grades: [1, 2, 3, 4], gradeNames: '一至四年级', phone: '136****4108', appliedAt: '2026-12-01 10:00', status: 2, statusText: '已通过', statusClass: 'bg-green', remark: '' },
  { id: 805, name: '刘洋', shortName: '刘', avatarColor: '#f37b1d', subjectName: '化学', grades: [9], gradeNames: '九年级', phone: '135****7723', appliedAt: '2026-11-28 16:40', status: 3, statusText: '已驳回', statusClass: 'bg-gray', remark: '任教学科与提交资料不符，请补充教师资格证明。' }
]

const learningHistory = [
  { id: 901, videoId: 201, title: '一次函数的概念', courseTitle: '初中数学 · 一次函数', teacherName: '王强老师', coverClass: 'cover-math', icon: 'cuIcon-form', progress: 42, durationText: '21:00', updatedAt: '今天 20:15' },
  { id: 902, videoId: 205, title: '一般现在时 vs 现在进行时', courseTitle: '初中英语 · 语法基础', teacherName: '李娜老师', coverClass: 'cover-english', icon: 'cuIcon-read', progress: 100, durationText: '16:45', updatedAt: '昨天 19:40' },
  { id: 903, videoId: 208, title: '变量与数据类型', courseTitle: 'Python 入门 · 从 0 到 1', teacherName: '周航老师', coverClass: 'cover-programming', icon: 'cuIcon-creative', progress: 68, durationText: '25:40', updatedAt: '12-10 21:05' }
]

const teacherVideos = [
  { id: 201, teacherId: 2, title: '一次函数的概念', courseTitle: '初中数学 · 一次函数', grade: 8, gradeName: '八年级', status: 1, statusText: '已上架', statusClass: 'bg-green', accessType: 0, accessText: '免费', accessClass: 'bg-green', views: 1286, durationText: '21:00', coverClass: 'cover-math', icon: 'cuIcon-form', uploadDate: '2026-12-08' },
  { id: 202, teacherId: 2, title: '一次函数的图像', courseTitle: '初中数学 · 一次函数', grade: 8, gradeName: '八年级', status: 1, statusText: '已上架', statusClass: 'bg-green', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange', views: 986, durationText: '18:24', coverClass: 'cover-math', icon: 'cuIcon-form', uploadDate: '2026-12-09' },
  { id: 203, teacherId: 2, title: '待定系数法求解析式', courseTitle: '初中数学 · 一次函数', grade: 8, gradeName: '八年级', status: 1, statusText: '已上架', statusClass: 'bg-green', accessType: 2, accessText: '系列', accessClass: 'bg-purple', views: 764, durationText: '24:10', coverClass: 'cover-math', icon: 'cuIcon-form', uploadDate: '2026-12-10' },
  { id: 204, teacherId: 2, title: '二次函数的顶点式', courseTitle: '初中数学 · 二次函数', grade: 9, gradeName: '九年级', status: 1, statusText: '已上架', statusClass: 'bg-green', accessType: 3, accessText: '单买', accessClass: 'bg-blue', views: 658, durationText: '19:32', coverClass: 'cover-math', icon: 'cuIcon-form', uploadDate: '2026-12-07' },
  { id: 211, teacherId: 2, title: '一次函数与方程', courseTitle: '初中数学 · 一次函数', grade: 8, gradeName: '八年级', status: 0, statusText: '草稿', statusClass: 'bg-gray', accessType: 2, accessText: '系列', accessClass: 'bg-purple', views: 0, durationText: '23:08', coverClass: 'cover-math', icon: 'cuIcon-form', uploadDate: '2026-12-12' },
  { id: 213, teacherId: 2, title: '二次函数综合应用（上）', courseTitle: '初中数学 · 二次函数', grade: 9, gradeName: '九年级', status: 2, statusText: '已下架', statusClass: 'bg-gray', accessType: 1, accessText: 'VIP', accessClass: 'bg-orange', views: 312, durationText: '28:16', coverClass: 'cover-math', icon: 'cuIcon-form', uploadDate: '2026-11-20' }
]

const banners = [
  { id: 1, tag: '专题', title: '期末冲刺 · 名师专题课', subtitle: '数学 / 物理 / 英语 高频考点串讲', theme: 'banner-blue', icon: 'cuIcon-hotfill' },
  { id: 2, tag: 'VIP', title: '全站 VIP · 解锁精品课', subtitle: 'VIP 视频不限年级，随看随学', theme: 'banner-gold', icon: 'cuIcon-crownfill' },
  { id: 3, tag: '公告', title: '新老师入驻通道已开放', subtitle: '邀请码注册，管理员审核后即可开课', theme: 'banner-orange', icon: 'cuIcon-noticefill' }
]

const products = [
  { id: 1001, type: 1, refId: 0, title: 'VIP 月卡', price: 29, originalPrice: 39, durationDays: 30, status: 1, sort: 10 },
  { id: 1002, type: 1, refId: 0, title: 'VIP 季卡', price: 69, originalPrice: 99, durationDays: 90, status: 1, sort: 20 },
  { id: 1003, type: 1, refId: 0, title: 'VIP 年卡', price: 199, originalPrice: 299, durationDays: 365, status: 1, sort: 30 },
  { id: 2001, type: 2, refId: 101, title: '初中数学 · 一次函数（系列）', price: 99, originalPrice: 129, durationDays: 0, status: 1, sort: 10 },
  { id: 2002, type: 2, refId: 106, title: 'Python 入门（系列）', price: 129, originalPrice: 159, durationDays: 0, status: 1, sort: 20 },
  { id: 2003, type: 2, refId: 114, title: '小学语文 · 作文起步（系列）', price: 59, originalPrice: 79, durationDays: 0, status: 1, sort: 30 },
  { id: 2004, type: 2, refId: 115, title: '初中数学 · 有理数（免费系列）', price: 0, originalPrice: 0, durationDays: 0, status: 1, sort: 40 },
  { id: 3001, type: 3, refId: 204, title: '二次函数的顶点式（单视频）', price: 9.9, originalPrice: 19.9, durationDays: 0, status: 1, sort: 10 },
  { id: 3002, type: 3, refId: 206, title: '牛顿第一定律（单视频）', price: 12.9, originalPrice: 19.9, durationDays: 0, status: 1, sort: 20 }
]

const entitlements = [
  { id: 1, userId: 1, type: 2, refId: 101, orderId: null, startAt: '2026-12-01 10:00:00', expireAt: null, status: 1 },
  { id: 2, userId: 1, type: 3, refId: 204, orderId: null, startAt: '2026-12-05 10:00:00', expireAt: null, status: 1 }
]

// 模拟订单：真实环境由服务端统一下单 + 回调写入
const orders = []


// v0.4 阅读时长（看广告/任务换时长）
const timeConfig = {
  consumeScope: 'vip',       // vip：只有 VIP 视频扣时长；free：免费视频也扣；all：全部
  heartbeatSeconds: 15,
  mockAd: true,
  adRewardSeconds: 600,
  vipAccessWithTime: true    // 非 VIP 用户可用时长看 VIP 视频
}

const timeAccount = {
  userId: 1,
  balanceSeconds: 5468,      // 01:31:08
  totalEarned: 7200,
  totalConsumed: 1732,
  updatedAt: '2026-12-12 20:30:00'
}

const timeTasks = [
  { id: 1, type: 'ad', title: '看广告领 10 分钟', desc: '激励视频广告（演示）', rewardSeconds: 600, dailyLimit: 3, completedToday: 0, icon: 'cuIcon-video', color: 'linear-gradient(135deg,#f6d365,#f39c12)', button: '领 10 分钟' },
  { id: 2, type: 'read', title: '阅读 10 分钟送 35 分钟', desc: '阅读推荐教育文章', rewardSeconds: 2100, dailyLimit: 1, completedToday: 0, icon: 'cuIcon-read', color: 'linear-gradient(135deg,#4facfe,#0081ff)', button: '去阅读' },
  { id: 3, type: 'video', title: '看推荐视频 5 分钟送 10 分钟', desc: '观看推荐公开课', rewardSeconds: 600, dailyLimit: 1, completedToday: 0, icon: 'cuIcon-playfill', color: 'linear-gradient(135deg,#43e7d5,#1cbbb4)', button: '去看视频' }
]

const timeLedger = [
  { id: 1, direction: 1, title: '看广告奖励', seconds: 600, createdAt: '今天 20:10' },
  { id: 2, direction: 2, title: '观看 VIP 视频', seconds: 420, createdAt: '今天 19:40' },
  { id: 3, direction: 1, title: '阅读任务奖励', seconds: 2100, createdAt: '昨天 21:05' }
]


// v0.5 AI 功能开关 + 白名单
const featureFlags = [
  { key: 'ai_solver', name: 'AI 解题', enabled: true, desc: '学生/老师上传图片或文字，AI 给出解题思路', updatedAt: '2026-12-12' },
  { key: 'ai_grading', name: 'AI 批改', enabled: true, desc: '老师批改作业时，AI 给出建议分数与评语', updatedAt: '2026-12-12' },
  { key: 'payment_enabled', name: 'VIP/购买入口', enabled: false, desc: '关闭后隐藏 VIP、系列、单视频购买入口', updatedAt: '2026-12-13' }
]

const featureWhitelist = [
  { featureKey: 'ai_solver', userIds: [1, 2], roles: [2], grades: [8, 9], status: 1 },
  { featureKey: 'ai_grading', userIds: [2], roles: [2], grades: [7, 8, 9], status: 1 }
]

const studyPlan = {
  id: 1,
  userId: 1,
  subjectId: 2,
  subjectName: '数学',
  grade: 8,
  gradeName: '八年级',
  targetScore: 90,
  targetDate: '2027-01-15',
  dailyMinutes: 60,
  weeklyVideos: 5,
  status: 1,
  currentScore: 86,
  weeklyMinutes: 120,
  weeklyVideosDone: 3
}

const stats = {
  teacher: { videoCount: 18, classCount: 3, homeworkCount: 12, pendingGrade: 13, studentCount: 96 },
  admin: { userCount: 1286, teacherCount: 36, pendingTeacher: 3, videoCount: 214 }
}

module.exports = {
  users, grades, gradeSubjects, subjects, courses, videos, classes, homework, submissions, classmates,
  pendingTeachers, learningHistory, teacherVideos, banners, products, entitlements, studyPlan, stats, orders,
  timeConfig, timeAccount, timeTasks, timeLedger, featureFlags, featureWhitelist
}
