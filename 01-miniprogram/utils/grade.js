// 年级/学科映射辅助
function getMock() {
  return getApp().globalData.mock
}

function getGradeItem(grade) {
  const g = Number(grade)
  return getMock().grades.find(item => item.grade === g) || null
}

function getGradeName(grade) {
  const item = getGradeItem(grade)
  return item ? item.name : ''
}

function getGradeStage(grade) {
  const item = getGradeItem(grade)
  return item ? item.stage : ''
}

function getGradeNames() {
  return getMock().grades.map(item => item.name)
}

function getGradeIndex(grade) {
  const grades = getMock().grades
  const index = grades.findIndex(item => item.grade === Number(grade))
  return index < 0 ? 0 : index
}

function getSubjectsForGrade(grade) {
  const mock = getMock()
  const codes = mock.gradeSubjects[Number(grade)] || []
  return mock.subjects.filter(item => codes.indexOf(item.code) > -1)
}

function isAdvanceGrade(grade, userGrade) {
  return Number(grade) > Number(userGrade)
}

function isReviewGrade(grade, userGrade) {
  return Number(grade) < Number(userGrade)
}

module.exports = {
  getGradeItem,
  getGradeName,
  getGradeStage,
  getGradeNames,
  getGradeIndex,
  getSubjectsForGrade,
  isAdvanceGrade,
  isReviewGrade
}
