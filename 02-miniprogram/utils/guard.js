/**
 * 静态 UI 演示用的权限守卫。
 * 真实接口阶段由服务端 teacherActive 中间件兜底，前端只做提示。
 */
function ensureTeacherActive() {
  const app = getApp()
  const user = app.globalData.userInfo
  if (user.roleKey === 'teacher' && user.auditStatus !== 2) {
    wx.showModal({
      title: '老师资料审核中',
      content: '管理员审核通过后才能使用该功能。你仍然可以浏览公开视频。',
      showCancel: false,
      confirmText: '知道了',
      success: () => wx.navigateBack()
    })
    return false
  }
  return true
}

module.exports = { ensureTeacherActive }
