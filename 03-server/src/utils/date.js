function pad(n) {
  return n < 10 ? `0${n}` : `${n}`
}

function nowText(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function todayText(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function monthText(date = new Date()) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}`
}

function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  const date = new Date(String(value).replace('T', ' ').replace(/-/g, '/'))
  return Number.isNaN(date.getTime()) ? null : date
}

function formatDateTime(value) {
  const date = toDate(value)
  return date ? nowText(date) : null
}

function formatDate(value) {
  const date = toDate(value)
  return date ? todayText(date) : null
}

function addDays(date, days) {
  const next = new Date(date.getTime())
  next.setDate(next.getDate() + Number(days || 0))
  return next
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

module.exports = {
  pad,
  nowText,
  todayText,
  monthText,
  toDate,
  formatDateTime,
  formatDate,
  addDays,
  formatDuration
}
