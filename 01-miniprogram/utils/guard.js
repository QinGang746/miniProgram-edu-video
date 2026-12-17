/**
 * 静态 UI 演示用的权限守卫。
 * 真实接口阶段由服务端 teacherActive 中间件兜底，前端只做提示。
 */
function ensureTeacherActive() {
  const app = getApp()
  const user = app.globalData.userInfo
  // 视角模式校验：只有老师模式（含管理员的老师模式）才能使用老师管理功能
  if (typeof app.getViewRole === 'function' && app.getViewRole() !== 'teacher') {
    wx.showModal({
      title: '请切换到老师模式',
      content: '当前为学习模式或管理员模式，老师管理功能仅在老师模式开放，请前往「我的」切换。',
      showCancel: false,
      confirmText: '知道了',
      success: () => wx.navigateBack()
    })
    return false
  }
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
