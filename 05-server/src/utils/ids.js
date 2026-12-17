const crypto = require('crypto')

function uuid() {
  return crypto.randomUUID()
}

function orderNo(userId) {
  const stamp = new Date()
  const p = n => (n < 10 ? `0${n}` : `${n}`)
  const date = `${stamp.getFullYear()}${p(stamp.getMonth() + 1)}${p(stamp.getDate())}${p(stamp.getHours())}${p(stamp.getMinutes())}${p(stamp.getSeconds())}`
  const rand = crypto.randomInt(100000, 999999)
  return `EDU${date}${userId}${rand}`
}

function inviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i += 1) code += chars[crypto.randomInt(0, chars.length)]
  return code
}

function ticketCode() {
  return String(crypto.randomInt(100000, 1000000))
}

module.exports = { uuid, orderNo, inviteCode, ticketCode }
