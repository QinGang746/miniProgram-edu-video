const db = require('../db')
const { nowText } = require('../utils/date')

async function getFlag(featureKey) {
  return db.one('SELECT * FROM weChat_feature_flag WHERE feature_key = ?', [featureKey])
}

async function isFeatureEnabled(featureKey, user) {
  if (!user) return false
  if (Number(user.role) === 9) return true
  const flag = await getFlag(featureKey)
  if (flag && Number(flag.enabled) === 1) return true
  const row = await db.one(
    `SELECT id FROM weChat_feature_whitelist
      WHERE feature_key = ? AND status = 1
        AND (expire_at IS NULL OR expire_at > NOW())
        AND (
          (scope_type = 1 AND scope_value = ?)
          OR (scope_type = 2 AND scope_value = ?)
          OR (scope_type = 3 AND scope_value = ?)
        )
      LIMIT 1`,
    [featureKey, String(user.id), String(user.role), user.grade == null ? '' : String(user.grade)]
  )
  return !!row
}

async function listFlags(user) {
  const flags = await db.query('SELECT * FROM weChat_feature_flag ORDER BY feature_key ASC')
  const result = []
  for (const flag of flags) {
    result.push({
      key: flag.feature_key,
      name: flag.name,
      enabled: Number(flag.enabled) === 1,
      description: flag.description || '',
      available: await isFeatureEnabled(flag.feature_key, user)
    })
  }
  return result
}

async function setFlag(featureKey, enabled, description) {
  const flag = await getFlag(featureKey)
  if (!flag) return null
  await db.query(
    'UPDATE weChat_feature_flag SET enabled = ?, description = ?, updated_at = ? WHERE feature_key = ?',
    [enabled ? 1 : 0, description === undefined ? flag.description : String(description).slice(0, 255), nowText(), featureKey]
  )
  return getFlag(featureKey)
}

module.exports = { getFlag, isFeatureEnabled, listFlags, setFlag }
