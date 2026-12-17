function jsonArray(value) {
  if (!value) return []
  if (Array.isArray(value)) return value
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    return []
  }
}

function toUser(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    nickname: row.nickname || '',
    username: row.username || '',
    avatar: row.avatar || '',
    role: Number(row.role),
    roleKey: Number(row.role) === 9 ? 'admin' : Number(row.role) === 2 ? 'teacher' : 'student',
    realName: row.real_name || '',
    subjectId: row.subject_id == null ? null : Number(row.subject_id),
    bio: row.bio || '',
    phone: row.phone || '',
    phoneVerified: Number(row.phone_verified || 0) === 1,
    grade: row.grade == null ? null : Number(row.grade),
    vipExpireAt: row.vip_expire_at || '',
    auditStatus: Number(row.audit_status || 0),
    auditRemark: row.audit_remark || '',
    profileCompleted: Number(row.profile_completed || 0) === 1,
    status: Number(row.status || 0),
    createdAt: row.created_at || null
  }
}

function toSubject(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    code: row.code,
    name: row.name,
    icon: row.icon || '',
    color: row.color || '',
    sort: Number(row.sort || 0)
  }
}

function toCourse(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    subjectId: Number(row.subject_id),
    subjectName: row.subject_name || '',
    teacherId: Number(row.teacher_id),
    teacherName: row.teacher_name || '',
    grade: Number(row.grade || 0),
    title: row.title,
    cover: row.cover || '',
    intro: row.intro || '',
    sort: Number(row.sort || 0),
    status: Number(row.status || 0),
    videoCount: row.video_count == null ? undefined : Number(row.video_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toVideo(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    courseId: Number(row.course_id),
    courseTitle: row.course_title || '',
    subjectId: Number(row.subject_id),
    subjectName: row.subject_name || '',
    subjectCode: row.subject_code || '',
    teacherId: Number(row.teacher_id),
    teacherName: row.teacher_name || '',
    grade: Number(row.grade || 0),
    gradeName: row.grade_name || '',
    accessType: Number(row.access_type || 0),
    title: row.title,
    description: row.description || '',
    videoUrl: row.video_url || '',
    coverUrl: row.cover_url || '',
    duration: Number(row.duration || 0),
    fileSize: Number(row.file_size || 0),
    sort: Number(row.sort || 0),
    status: Number(row.status || 0),
    viewCount: Number(row.view_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toClass(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    teacherId: Number(row.teacher_id),
    teacherName: row.teacher_name || '',
    teacherAvatar: row.teacher_avatar || '',
    subjectId: row.subject_id == null ? null : Number(row.subject_id),
    subjectName: row.subject_name || '',
    grade: Number(row.grade || 0),
    gradeName: row.grade_name || '',
    name: row.name,
    intro: row.intro || '',
    notice: row.notice || '',
    cover: row.cover || '',
    memberCount: Number(row.member_count || 0),
    homeworkCount: row.homework_count == null ? undefined : Number(row.homework_count),
    status: Number(row.status || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toHomework(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    classId: Number(row.class_id),
    className: row.class_name || '',
    teacherId: Number(row.teacher_id),
    teacherName: row.teacher_name || '',
    subjectId: Number(row.subject_id),
    subjectName: row.subject_name || '',
    courseId: row.course_id == null ? null : Number(row.course_id),
    title: row.title,
    content: row.content || '',
    attachments: jsonArray(row.attachments),
    deadline: row.deadline || null,
    status: Number(row.status || 0),
    submittedCount: row.submitted_count == null ? undefined : Number(row.submitted_count),
    pendingCount: row.pending_count == null ? undefined : Number(row.pending_count),
    totalCount: row.total_count == null ? undefined : Number(row.total_count),
    myStatus: row.my_status == null ? undefined : Number(row.my_status),
    myScore: row.my_score == null ? undefined : Number(row.my_score),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toSubmission(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    homeworkId: Number(row.homework_id),
    studentId: Number(row.student_id),
    studentName: row.student_name || '',
    studentAvatar: row.student_avatar || '',
    content: row.content || '',
    images: jsonArray(row.images),
    videoUrl: row.video_url || '',
    score: row.score == null ? null : Number(row.score),
    comment: row.comment || '',
    status: Number(row.status || 0),
    submittedAt: row.submitted_at,
    gradedAt: row.graded_at || null
  }
}

module.exports = {
  jsonArray,
  toUser,
  toSubject,
  toCourse,
  toVideo,
  toClass,
  toHomework,
  toSubmission
}
