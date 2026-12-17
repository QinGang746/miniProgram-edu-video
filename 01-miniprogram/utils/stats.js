// 老师工作台统计：统一从 mock 班级/作业/视频实时计算，避免多处静态数字不一致
function getTeacherStats(mock, user) {
  const uid = user.id
  const classes = mock.classes.filter(c => c.teacherId === uid)
  const classIds = classes.map(c => c.id)
  const videos = mock.teacherVideos.filter(v => v.teacherId === uid)
  const homeworks = mock.homework.filter(h => classIds.indexOf(h.classId) > -1)

  return {
    videoCount: videos.length,
    onlineVideoCount: videos.filter(v => v.status === 1).length,
    classCount: classes.filter(c => c.status === 1).length,
    homeworkCount: homeworks.length,
    pendingGrade: homeworks.reduce((sum, h) => sum + (h.pendingGrade || 0), 0),
    studentCount: classes.reduce((sum, c) => sum + (c.memberCount || 0), 0)
  }
}

module.exports = { getTeacherStats }
