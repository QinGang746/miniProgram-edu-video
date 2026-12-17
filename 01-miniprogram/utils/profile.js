// 默认随机昵称与头像（用户未授权微信头像/昵称时兜底）
const NICK_PREFIX = ['阳光', '快乐', '勤奋', '灵动', '博学', '追梦', '知行', '向上', '星辰', '清风', '温暖', '努力']
const NICK_SUFFIX = ['同学', '学员', '书友', '小课']
const AVATAR_COLORS = ['#0081ff', '#1cbbb4', '#f37b1d', '#6739b6', '#39b54a', '#e03997', '#4facfe', '#f6b93b', '#5b8def', '#ef6c57']

function hashSeed(value) {
  const text = String(value == null ? '' : value)
  let h = 0
  for (let i = 0; i < text.length; i += 1) {
    h = ((h << 5) - h + text.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

function makeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return Math.abs(Math.floor(seed)) || 1
  if (typeof seed === 'string' && seed) return hashSeed(seed) || 1
  return Math.floor(Date.now() % 1000000000) + 1
}

function randomNickname(seed) {
  const s = makeSeed(seed)
  const prefix = NICK_PREFIX[s % NICK_PREFIX.length]
  const suffix = NICK_SUFFIX[Math.floor(s / 5) % NICK_SUFFIX.length]
  const digits = String(1000 + ((s * 37 + Math.floor(s / 13)) % 9000))
  return prefix + suffix + digits
}

function randomAvatarColor(seed) {
  const s = makeSeed(seed)
  return AVATAR_COLORS[Math.floor(s / 7) % AVATAR_COLORS.length]
}

function shortNameOf(nickname) {
  return String(nickname || '').trim().slice(0, 1) || '学'
}

function defaultProfile(seed) {
  const nickname = randomNickname(seed)
  return {
    nickname,
    shortName: shortNameOf(nickname),
    avatarColor: randomAvatarColor(seed)
  }
}

module.exports = {
  randomNickname,
  randomAvatarColor,
  shortNameOf,
  defaultProfile
}
