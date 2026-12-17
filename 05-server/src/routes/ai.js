const express = require('express')
const config = require('../config')
const features = require('../services/features')
const { authRequired } = require('../middleware/auth')
const { asyncHandler, ok, badRequest, forbidden, notFound } = require('../utils/http')
const { uuid } = require('../utils/ids')

const router = express.Router()
const tasks = new Map()

function cleanup() {
  const cutoff = Date.now() - 60 * 60 * 1000
  for (const [id, task] of tasks) {
    if (task.createdAt < cutoff) tasks.delete(id)
  }
}

function mockSolve(question) {
  const text = String(question || '').trim()
  return {
    summary: text ? '先明确题目条件，再选择对应知识点分步求解。' : '请先上传题目图片或描述题目。',
    steps: [
      '读题：圈出已知条件、未知量和要求。',
      '建模：把文字条件转成公式/方程/图形。',
      '求解：按步骤计算，注意单位和符号。',
      '检验：代回原题或检查边界情况。'
    ],
    knowledge: ['审题与条件提取', '公式/方程建模', '结果检验']
  }
}

function mockGrade(payload) {
  const answer = String(payload.studentAnswer || payload.content || '').trim()
  const length = answer.length
  const score = Math.max(60, Math.min(95, 70 + Math.min(20, Math.floor(length / 20))))
  return {
    suggestedScore: score,
    comment: score >= 85
      ? '思路完整，步骤清晰；注意书写规范和单位。'
      : '基本思路正确，关键步骤需要补充，建议再检查计算过程。',
    highlights: ['能围绕题目要求作答', '步骤基本完整'],
    improvements: score >= 85 ? ['补充检验步骤'] : ['补充关键公式', '写清计算过程']
  }
}

async function callProvider(prompt, kind) {
  if (config.ai.provider === 'mock' || !config.ai.baseUrl || !config.ai.apiKey) return null
  const url = `${config.ai.baseUrl.replace(/\/$/, '')}/chat/completions`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.ai.apiKey}`
    },
    body: JSON.stringify({
      model: config.ai.model,
      messages: [
        { role: 'system', content: kind === 'grade' ? '你是作业批改助手，只输出 JSON。' : '你是中小学解题助手，输出清晰的解题步骤。' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3
    })
  })
  if (!response.ok) throw new Error(`AI 服务返回 ${response.status}`)
  const data = await response.json()
  const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
  if (!content) throw new Error('AI 返回内容为空')
  try { return JSON.parse(content) } catch (err) { return { text: content } }
}

router.get('/config', authRequired, asyncHandler(async (req, res) => {
  ok(res, { features: await features.listFlags(req.user) })
}))

router.post('/solve', authRequired, asyncHandler(async (req, res) => {
  if (!(await features.isFeatureEnabled('ai_solver', req.user))) throw forbidden('AI 解题暂未开放')
  const question = String(req.body.question || '').trim()
  const images = Array.isArray(req.body.images) ? req.body.images.slice(0, 3) : []
  if (!question && !images.length) throw badRequest('请描述题目或上传图片')
  const taskId = uuid()
  let answer = null
  const prompt = `年级：${req.body.grade || req.user.grade || '未知'}\n题目：${question}\n图片：${images.join(',')}`
  try {
    answer = await callProvider(prompt, 'solve')
  } catch (err) {
    answer = { ...mockSolve(question), providerError: err.message }
  }
  if (!answer) answer = mockSolve(question)
  const task = {
    id: taskId,
    userId: Number(req.user.id),
    type: 'solve',
    status: 'completed',
    question,
    images,
    answer,
    createdAt: Date.now()
  }
  cleanup()
  tasks.set(taskId, task)
  ok(res, { taskId, status: 'completed', answer })
}))

router.post('/grade', authRequired, asyncHandler(async (req, res) => {
  if (!(await features.isFeatureEnabled('ai_grading', req.user))) throw forbidden('AI 批改暂未开放')
  if (Number(req.user.role) !== 2 && Number(req.user.role) !== 9) throw forbidden('仅老师可使用 AI 批改')
  if (Number(req.user.role) === 2 && Number(req.user.audit_status) !== 2) throw forbidden('老师资料未通过审核')
  const payload = {
    homeworkTitle: String(req.body.homeworkTitle || '').slice(0, 100),
    question: String(req.body.question || '').slice(0, 5000),
    studentAnswer: String(req.body.studentAnswer || req.body.content || '').slice(0, 10000),
    images: Array.isArray(req.body.images) ? req.body.images.slice(0, 9) : []
  }
  if (!payload.studentAnswer && !payload.images.length) throw badRequest('学生答案为空')
  const taskId = uuid()
  let suggestion = null
  const prompt = `作业：${payload.homeworkTitle}\n题目：${payload.question}\n学生答案：${payload.studentAnswer}\n图片：${payload.images.join(',')}`
  try {
    suggestion = await callProvider(prompt, 'grade')
  } catch (err) {
    suggestion = { ...mockGrade(payload), providerError: err.message }
  }
  if (!suggestion) suggestion = mockGrade(payload)
  const task = { id: taskId, userId: Number(req.user.id), type: 'grade', status: 'completed', ...payload, suggestion, createdAt: Date.now() }
  cleanup()
  tasks.set(taskId, task)
  ok(res, { taskId, status: 'completed', suggestion })
}))

router.get('/tasks/:id', authRequired, asyncHandler(async (req, res) => {
  const task = tasks.get(String(req.params.id))
  if (!task) throw notFound('AI 任务不存在或已过期')
  if (task.userId !== Number(req.user.id) && Number(req.user.role) !== 9) throw forbidden('无权查看该 AI 任务')
  ok(res, task)
}))

module.exports = router
