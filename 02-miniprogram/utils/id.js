// 本地 mock 用的单调递增 ID，避免同一毫秒内 Date.now() 冲突
let last = 0
let seq = 0

function nextId() {
  const now = Date.now()
  if (now === last) {
    seq += 1
  } else {
    last = now
    seq = 0
  }
  return now * 1000 + (seq % 1000)
}

module.exports = { nextId }
