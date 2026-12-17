const app = getApp()
const feature = require('../../utils/feature')
const config = require('../../config/index')
const api = require('../../utils/api')

Page({
  data: {
    enabled: false,
    messages: [],
    inputText: '',
    imagePath: '',
    thinking: false,
    scrollIntoView: 'chat-bottom',
    quickQuestions: ['这道题怎么做？', '帮我分析这道错题', '给我一个解题步骤']
  },

  onLoad() {
    const user = app.globalData.userInfo
    const enabled = feature.isFeatureEnabled('ai_solver', user)
    if (!enabled) {
      wx.showModal({
        title: 'AI 解题暂未开放',
        content: '该功能当前未开启，或你不在白名单中。',
        showCancel: false,
        success: () => wx.navigateBack()
      })
      return
    }
    this.setData({
      enabled,
      messages: [{
        id: 1,
        role: 'ai',
        text: '你好，我是 AI 学习助手。可以上传题目图片，或直接输入文字，我会给出解题思路和步骤。',
        time: '刚刚'
      }]
    })
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: (res) => {
        this.setData({ imagePath: res.tempFiles[0].tempFilePath })
      }
    })
  },

  removeImage() {
    this.setData({ imagePath: '' })
  },

  onInput(e) {
    this.setData({ inputText: e.detail.value })
  },

  useQuick(e) {
    this.setData({ inputText: e.currentTarget.dataset.text })
  },

  send() {
    const text = (this.data.inputText || '').trim()
    const imagePath = this.data.imagePath
    if (!text && !imagePath) {
      wx.showToast({ title: '请输入题目或上传图片', icon: 'none' })
      return
    }
    const user = app.globalData.userInfo
    const messages = this.data.messages.concat({
      id: Date.now(),
      role: 'user',
      text,
      image: imagePath,
      name: user.shortName,
      time: '刚刚'
    })
    this.setData({
      messages,
      inputText: '',
      imagePath: '',
      thinking: true
    }, () => this.scrollBottom())

    if (!config.USE_MOCK) {
      this.replyRemote(text, imagePath)
      return
    }
    setTimeout(() => this.reply(text, imagePath), 1000)
  },

  async replyRemote(text, imagePath) {
    try {
      let images = []
      if (imagePath) {
        const uploaded = await api.uploadFile('/upload/image', imagePath, 'file')
        images = [uploaded.relativeUrl]
      }
      const data = await api.request('/ai/solve', {
        method: 'POST',
        data: { question: text, images, grade: app.globalData.userInfo.grade }
      })
      const answer = data.answer || {}
      const steps = (answer.steps || []).map((step, index) => `${index + 1}. ${step}`).join('\n')
      const textAnswer = [answer.summary || '', steps ? `\n解题步骤：\n${steps}` : '', (answer.knowledge || []).length ? `\n知识点：${answer.knowledge.join('、')}` : ''].join('')
      const messages = this.data.messages.concat({
        id: Date.now(), role: 'ai', text: textAnswer || 'AI 已返回结果。', time: '刚刚'
      })
      this.setData({ messages, thinking: false }, () => this.scrollBottom())
    } catch (err) {
      const messages = this.data.messages.concat({
        id: Date.now(), role: 'ai', text: (err && err.msg) || 'AI 服务暂时不可用，请稍后再试。', time: '刚刚'
      })
      this.setData({ messages, thinking: false }, () => this.scrollBottom())
    }
  },

  reply(text, imagePath) {
    const tips = imagePath
      ? '我已收到题目图片。识别到的题目大意是：给定条件，求相关结论。'
      : `关于「${text}」，我先帮你拆解题意。`
    const answer = `${tips}\n\n解题思路：\n1. 先找出题目中的已知条件和要求；\n2. 判断考查的知识点（定义/公式/图像/方程）；\n3. 按步骤列式或画图，注意边界条件；\n4. 最后代回验证，检查单位与取值范围。\n\n建议你先自己写到第 2 步，再对照答案检查关键步骤。\n\n（演示回复：接入真实 AI 后会结合图片识别和学科知识生成详细步骤。）`
    const messages = this.data.messages.concat({
      id: Date.now(),
      role: 'ai',
      text: answer,
      time: '刚刚'
    })
    this.setData({ messages, thinking: false }, () => this.scrollBottom())
  },

  scrollBottom() {
    this.setData({ scrollIntoView: 'chat-bottom' })
    setTimeout(() => {
      // 触发一次重新滚动
      this.setData({ scrollIntoView: '' })
      setTimeout(() => this.setData({ scrollIntoView: 'chat-bottom' }), 30)
    }, 30)
  },

  previewImage(e) {
    const src = e.currentTarget.dataset.src
    if (src) wx.previewImage({ current: src, urls: [src] })
  }
})
