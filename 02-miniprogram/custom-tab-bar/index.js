Component({
  options: {
    addGlobalClass: true
  },

  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: 'cuIcon-home' },
      { pagePath: '/pages/course/list', text: '课程', icon: 'cuIcon-read' },
      { pagePath: '/pages/homework/list', text: '作业', icon: 'cuIcon-form' },
      { pagePath: '/pages/class/list', text: '班级', icon: 'cuIcon-friend' },
      { pagePath: '/pages/my/index', text: '我的', icon: 'cuIcon-my' }
    ]
  },

  methods: {
    switchTab(e) {
      const index = e.currentTarget.dataset.index
      const item = this.data.list[index]
      if (!item) return
      wx.switchTab({ url: item.pagePath })
      this.setData({ selected: index })
    }
  }
})
