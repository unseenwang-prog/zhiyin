const assert = require('node:assert/strict')
const { existsSync, readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { join } = require('node:path')
const { test } = require('node:test')
const { runInNewContext } = require('node:vm')
const {
  scenes,
  starterPhrases,
  quickReplies,
  builderLeads,
  builderActions,
  builderAdditions,
  serviceSteps,
} = require('../miniprogram/data/phrases')

const root = join(__dirname, '../miniprogram')
const pagePath = join(root, 'pages/index/index.js')
const pageSource = readFileSync(pagePath, 'utf8')
const webSource = readFileSync(join(__dirname, '../app/web/app.js'), 'utf8')
const webHtml = readFileSync(join(__dirname, '../app/web/index.html'), 'utf8')
const androidSource = readFileSync(join(__dirname, '../app/android/java/app/zhiyin/campus/MainActivity.java'), 'utf8')
const storageKey = 'zhiyin-preferences'
const allQuickReplyIds = quickReplies.map(({ id }) => id)
const starterFavoriteIds = starterPhrases.map(({ id }) => id)
const entry = (id) => ({ currentTarget: { dataset: { id } } })
const screen = (value) => ({ currentTarget: { dataset: { screen: value } } })
const input = (value) => ({ detail: { value } })

function loadPage(storage = new Map(), { skipOnboarding = true } = {}) {
  let page
  let modal
  let keyboardDismissals = 0
  let exportedConfig
  let importRequested = 0
  const toasts = []
  runInNewContext(pageSource, {
    require: createRequire(pagePath),
    Page: (definition) => { page = definition },
    wx: {
      getStorageSync: (key) => structuredClone(storage.get(key)),
      setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
      hideKeyboard: () => { keyboardDismissals += 1 },
      showModal: (options) => { modal = options },
      showToast: (options) => { toasts.push(options.title) },
      exportConfig: (json) => { exportedConfig = json },
      importConfig: () => { importRequested += 1 },
    },
  }, { filename: pagePath })
  page.data = structuredClone(page.data)
  page.setData = (changes) => Object.assign(page.data, structuredClone(changes))
  page.onLoad()
  if (skipOnboarding && page.data.screen === 'onboarding') {
    page.setData({ screen: 'home', onboardingCompleted: true })
  }
  return {
    page,
    answerModal: (confirm) => modal.success({ confirm }),
    keyboardDismissals: () => keyboardDismissals,
    exportedConfig: () => exportedConfig,
    importRequested: () => importRequested,
    toasts,
  }
}

function assertCleared(page) {
  assert.equal(page.data.screen, 'home')
  assert.ok(scenes.some(({ id }) => id === page.data.sceneId))
  assert.equal(page.data.message, '')
  assert.equal(page.data.isReply, false)
  assert.equal(page.data.editor, '')
  assert.equal(page.data.draft, '')
  assert.equal(page.data.canSubmit, false)
  assert.equal(page.data.keyboardHeight, 0)
  assert.equal(page.data.builderDraft, '')
  assert.equal(page.data.builderCanSubmit, false)
  assert.equal(page.data.customDraft, '')
  assert.equal(page.data.customCanSave, false)
  assert.equal(page.data.displayOnly, false)
  assert.equal(page.data.undoState.hasPrevious, false)
  assert.equal(page.data.sessionScreen, 'home')
}

test('v1.5 词库、组合拼句和快速确认完整', () => {
  assert.deepEqual(scenes.map(({ label }) => label), ['通用', '食堂', '图书馆', '快递站'])
  const allIds = new Set()
  for (const scene of scenes) {
    assert.equal(scene.phrases.length, 6)
    assert.ok(existsSync(join(root, scene.image)))
    for (const { id, text } of scene.phrases) {
      assert.ok(text.trim().length > 0 && Array.from(text).length <= 160)
      assert.ok(!allIds.has(id), id)
      allIds.add(id)
    }
  }
  assert.deepEqual(starterPhrases.map(({ id }) => id), starterFavoriteIds)
  assert.deepEqual(quickReplies.map(({ id }) => id), ['understood', 'thanks', 'wait', 'repeat'])
  assert.deepEqual(builderLeads, ['我想', '我需要', '请问', '请帮我'])
  assert.ok(builderActions.includes('取件码是') && builderActions.includes('联系辅导员'))
  assert.deepEqual(builderAdditions, ['请慢一点', '请写下来', '可以吗？', '谢谢'])
  assert.deepEqual(serviceSteps.map(({ label }) => label), ['到窗口', '说明需求', '提供信息', '确认下一步', '道谢'])
  const { page } = loadPage()
  assertCleared(page)
  assert.equal(page.data.visiblePhrases[0].text, '我们可以打字交流吗？')
  assert.deepEqual(page.data.favoritePhrases.map(({ id }) => id), starterFavoriteIds)
  assert.equal(page.data.communicationCards, undefined)
  assert.deepEqual(page.data.userQuickReplies, quickReplies)
})

test('首次打开显示新手引导，完成或跳过后不再重复出现', () => {
  const storage = new Map()
  const first = loadPage(storage, { skipOnboarding: false })
  assert.equal(first.page.data.screen, 'onboarding')
  assert.equal(first.page.data.onboardingStep, 0)
  assert.equal(first.page.data.onboardingCurrent.title, '写一句，也能拼一句')
  first.page.nextOnboarding()
  first.page.nextOnboarding()
  assert.equal(first.page.data.onboardingStep, 2)
  first.page.nextOnboarding()
  assert.equal(first.page.data.screen, 'home')
  assert.equal(first.page.data.onboardingCompleted, true)
  assert.equal(storage.get(storageKey).onboardingCompleted, true)

  const reopened = loadPage(storage, { skipOnboarding: false })
  assert.equal(reopened.page.data.screen, 'home')
  reopened.page.openOnboardingHelp()
  assert.equal(reopened.page.data.screen, 'onboarding')
  reopened.page.skipOnboarding()
  assert.equal(reopened.page.data.screen, 'home')
})

test('配置可导出并导入收藏、自建短语、快速确认和显示设置', () => {
  const source = loadPage()
  source.page.toggleFavorite(entry('library-return'))
  source.page.removeQuickReply(entry('wait'))
  source.page.cycleFontSize()
  source.page.toggleContrast()
  source.page.openNewPhrase()
  source.page.updateCustomDraft(input('请帮我联系辅导员。'))
  source.page.saveCustomPhrase()
  source.page.openBuilder()
  source.page.openBuilderCustom({ currentTarget: { dataset: { type: 'lead' } } })
  source.page.updateBuilderPhraseDraft(input('麻烦'))
  source.page.saveBuilderCustomPhrase()
  source.page.closeBuilder()
  source.page.openNewScene()
  source.page.updateSceneLabel(input('校医院'))
  source.page.saveCustomScene()
  source.page.openNewScenePhrase()
  source.page.updateScenePhraseDraft(input('请问校医院怎么走？'))
  source.page.saveScenePhrase()
  source.page.exportConfig()
  const exported = source.exportedConfig()
  assert.ok(exported)
  const parsed = JSON.parse(exported)
  assert.equal(parsed.format, 'zhiyin-config')
  assert.equal(parsed.preferences.customCards.length, 1)
  assert.deepEqual(parsed.preferences.customBuilderPhrases.leads, ['麻烦'])
  assert.equal(parsed.preferences.customScenes[0].label, '校医院')
  assert.deepEqual(parsed.preferences.quickReplyIds, ['understood', 'thanks', 'repeat'])

  const target = loadPage()
  assert.equal(target.page.importConfigData(exported), true)
  assert.equal(target.page.data.screen, 'phrases')
  assert.equal(target.page.data.fontLevel, 1)
  assert.equal(target.page.data.highContrast, true)
  assert.ok(target.page.data.favoritePhrases.some(({ id }) => id === 'library-return'))
  assert.equal(target.page.data.customPhrases[0].text, '请帮我联系辅导员。')
  assert.deepEqual(target.page.data.customBuilderPhrases.leads, ['麻烦'])
  assert.equal(target.page.data.customScenes[0].phrases[0].text, '请问校医院怎么走？')
  assert.deepEqual(target.page.data.userQuickReplies.map(({ id }) => id), ['understood', 'thanks', 'repeat'])
  target.page.importConfig()
  assert.equal(target.importRequested(), 1)
})

test('图书馆场景可以取消回复并完成两轮同机交流', () => {
  const storage = new Map()
  const { page, keyboardDismissals } = loadPage(storage)
  page.selectScene(entry('library'))
  page.showPhrase(entry('library-return'))
  assert.equal(page.data.message, '请问在哪里还书？')
  page.openReply()
  page.updateDraft(input('未提交的内容'))
  page.updateKeyboard({ detail: { height: 300 } })
  page.cancelEditor()
  assert.equal(keyboardDismissals(), 1)
  assert.equal(page.data.message, '请问在哪里还书？')
  assert.equal(page.data.screen, 'board')

  page.openReply()
  page.updateDraft(input('请到前面的服务台办理'))
  page.submitDraft()
  assert.equal(page.data.message, '请到前面的服务台办理')
  assert.equal(page.data.isReply, true)
  page.continueConversation()
  assert.equal(page.data.screen, 'home')
  assert.equal(page.data.sceneId, 'library')
  page.showPhrase(entry('library-thanks'))
  page.openReply()
  page.showQuickReply({ currentTarget: { dataset: { text: '好的，谢谢' } } })
  assert.equal(page.data.message, '好的，谢谢')
  assert.equal(page.data.isReply, true)
  page.endConversation()
  assertCleared(page)
  assert.equal(storage.size, 0)
})

test('纯空白不可展示，160 个 Unicode 字符截断后可完整展示', () => {
  const { page } = loadPage()
  page.openCompose()
  page.updateDraft(input('  \n　\t'))
  assert.equal(page.data.canSubmit, false)
  page.submitDraft()
  assert.equal(page.data.editor, 'compose')
  page.updateDraft(input('文'.repeat(159) + '📚'))
  assert.equal(page.data.draft, '文'.repeat(159) + '📚')
  const longMessage = '文'.repeat(160)
  page.updateDraft(input(longMessage + '多'))
  page.submitDraft()
  assert.equal(page.data.message, longMessage)
  assert.equal(page.data.messageSize, 28)
})

test('拼句器按开头、事情、号码和补充短句组合成自然句子', () => {
  const { page } = loadPage()
  page.openBuilder()
  page.selectBuilderLead({ currentTarget: { dataset: { text: '请问' } } })
  page.selectBuilderAction({ currentTarget: { dataset: { text: '取件码是' } } })
  page.appendBuilderDigit({ currentTarget: { dataset: { digit: '2' } } })
  page.appendBuilderDigit({ currentTarget: { dataset: { digit: '0' } } })
  page.appendBuilderDigit({ currentTarget: { dataset: { digit: '1' } } })
  page.toggleBuilderAddition({ currentTarget: { dataset: { text: '请慢一点' } } })
  page.toggleBuilderAddition({ currentTarget: { dataset: { text: '谢谢' } } })
  assert.equal(page.data.builderDraft, '请问取件码是201，请慢一点，谢谢')
  page.toggleBuilderAddition({ currentTarget: { dataset: { text: '谢谢' } } })
  assert.equal(page.data.builderDraft, '请问取件码是201，请慢一点')
  page.builderBackspace()
  assert.equal(page.data.builderDraft, '请问取件码是201')
  page.selectBuilderAction({ currentTarget: { dataset: { text: '找教室' } } })
  assert.equal(page.data.builderDraft, '请问找教室201')
  page.clearBuilderDraft()
  assert.equal(page.data.builderCanSubmit, false)
  page.selectBuilderLead({ currentTarget: { dataset: { text: '请帮我' } } })
  page.selectBuilderAction({ currentTarget: { dataset: { text: '联系辅导员' } } })
  page.submitBuilder()
  assert.equal(page.data.message, '请帮我联系辅导员')
  page.undoMessage()
  assert.equal(page.data.screen, 'home')
})

test('拼句三个类别都支持添加和删除自定义短句', () => {
  const { page, answerModal } = loadPage()
  page.openBuilder()
  page.openBuilderCustom({ currentTarget: { dataset: { type: 'lead' } } })
  page.updateBuilderPhraseDraft(input('麻烦'))
  page.saveBuilderCustomPhrase()
  assert.equal(page.data.screen, 'builder')
  assert.deepEqual(page.data.customBuilderPhrases.leads, ['麻烦'])
  assert.ok(page.data.builderLeadOptions.some((option) => option.text === '麻烦' && option.custom))

  page.openBuilderCustom({ currentTarget: { dataset: { type: 'addition' } } })
  page.updateBuilderPhraseDraft(input('请帮我确认'))
  page.saveBuilderCustomPhrase()
  assert.ok(page.data.builderAdditionOptions.some((option) => option.text === '请帮我确认' && option.custom))

  page.selectBuilderLead({ currentTarget: { dataset: { text: '麻烦' } } })
  page.selectBuilderAction({ currentTarget: { dataset: { text: '打印资料' } } })
  page.toggleBuilderAddition({ currentTarget: { dataset: { text: '请帮我确认' } } })
  assert.equal(page.data.builderDraft, '麻烦打印资料，请帮我确认')
  page.deleteBuilderCustomPhrase({ currentTarget: { dataset: { type: 'lead', text: '麻烦' } } })
  answerModal(true)
  assert.deepEqual(page.data.customBuilderPhrases.leads, [])
  assert.equal(page.data.builderLead, '')
  assert.ok(!page.data.builderLeadOptions.some((option) => option.text === '麻烦'))
})

test('可新建自定义场景、添加短句、收藏并在重启后恢复', () => {
  const storage = new Map()
  const first = loadPage(storage)
  first.page.openNewScene()
  first.page.updateSceneLabel(input('校医院'))
  first.page.saveCustomScene()
  const sceneId = first.page.data.sceneId
  assert.ok(sceneId.startsWith('scene-'))
  assert.equal(first.page.data.screen, 'scenes')
  assert.equal(first.page.data.customSceneSelected, true)
  assert.ok(first.page.data.sceneOptions.some(({ id }) => id === sceneId))

  first.page.openNewScenePhrase()
  first.page.updateScenePhraseDraft(input('请问校医院怎么走？'))
  first.page.saveScenePhrase()
  const phraseId = first.page.data.customScenes[0].phrases[0].id
  assert.ok(phraseId.startsWith('scene-phrase-'))
  assert.equal(first.page.data.visiblePhrases[0].text, '请问校医院怎么走？')
  first.page.toggleFavorite(entry(phraseId))
  assert.ok(first.page.data.favoritePhrases.some(({ id }) => id === phraseId))

  const second = loadPage(storage)
  assert.equal(second.page.data.customScenes[0].label, '校医院')
  second.page.selectScene(entry(sceneId))
  assert.equal(second.page.data.visiblePhrases[0].text, '请问校医院怎么走？')
  second.page.deleteCustomScene()
  second.answerModal(true)
  assert.deepEqual(second.page.data.customScenes, [])
  assert.ok(!second.page.data.favoritePhrases.some(({ id }) => id === phraseId))
})

test('结束交流或继续交流会回到本次对话开始前的页面', () => {
  const { page } = loadPage()
  page.switchScreen(screen('scenes'))
  page.selectScene(entry('library'))
  page.showPhrase(entry('library-return'))
  page.endConversation()
  assert.equal(page.data.screen, 'scenes')
  assert.equal(page.data.sceneId, 'library')

  page.switchScreen(screen('flow'))
  page.showServiceStep(entry('arrive'))
  page.endConversation()
  assert.equal(page.data.screen, 'flow')

  page.switchScreen(screen('phrases'))
  page.showPhrase(entry('library-thanks'))
  page.openReply()
  page.showQuickReply({ currentTarget: { dataset: { text: '好的，谢谢' } } })
  page.continueConversation()
  assert.equal(page.data.screen, 'phrases')

  page.switchScreen(screen('home'))
  page.showPhrase(entry('general-type'))
  page.endConversation()
  assert.equal(page.data.screen, 'home')
})
test('顶级栏目可切换沟通、场景、办事和更多页面', () => {
  const { page } = loadPage()
  page.switchScreen(screen('scenes'))
  assert.equal(page.data.screen, 'scenes')
  page.switchScreen(screen('flow'))
  assert.equal(page.data.screen, 'flow')
  page.switchScreen(screen('phrases'))
  assert.equal(page.data.screen, 'phrases')
  page.switchScreen(screen('home'))
  assert.equal(page.data.screen, 'home')
  page.switchScreen(screen('board'))
  assert.equal(page.data.screen, 'home')
})

test('收藏短语直接显示在主页，并可一键移除', () => {
  const { page } = loadPage()
  page.toggleFavorite(entry('general-write'))
  assert.deepEqual(page.data.favoritePhrases.map(({ id }) => id), [...starterFavoriteIds, 'general-write'])
  assert.equal(page.data.visiblePhrases[1].saved, true)
  page.toggleFavorite(entry('general-write'))
  assert.deepEqual(page.data.favoritePhrases.map(({ id }) => id), starterFavoriteIds)
  assert.equal(page.data.visiblePhrases[1].saved, false)
  page.toggleFavorite(entry('starter-screen'))
  assert.ok(!page.data.favoriteIds.includes('starter-screen'))
  page.restoreStarterFavorites()
  assert.ok(page.data.favoriteIds.includes('starter-screen'))
})

test('快速确认可逐条移除并恢复，且不写入临时消息', () => {
  const storage = new Map()
  const { page } = loadPage(storage)
  page.removeQuickReply(entry('wait'))
  assert.deepEqual(page.data.userQuickReplies.map(({ id }) => id), ['understood', 'thanks', 'repeat'])
  assert.deepEqual(storage.get(storageKey).quickReplyIds, ['understood', 'thanks', 'repeat'])
  page.restoreQuickReplies()
  assert.deepEqual(page.data.userQuickReplies.map(({ id }) => id), allQuickReplyIds)
  assert.equal(page.data.message, '')
})

test('自建短语直接显示在主页，可展示、收藏、删除并在重启后恢复', () => {
  const storage = new Map()
  const first = loadPage(storage)
  const { page } = first
  page.openNewPhrase()
  page.updateCustomDraft(input('请带我去校医院。'))
  page.saveCustomPhrase()
  const id = page.data.customCards[0].id
  assert.ok(id.startsWith('custom-'))
  assert.equal(page.data.screen, 'phrases')
  assert.equal(page.data.customPhrases[0].text, '请带我去校医院。')

  page.switchScreen(screen('home'))
  assert.equal(page.data.customPhrases[0].text, '请带我去校医院。')
  page.showPhrase(entry(id))
  assert.equal(page.data.message, '请带我去校医院。')
  page.undoMessage()
  page.toggleFavorite(entry(id))
  assert.deepEqual(page.data.favoritePhrases.map(({ id: phraseId }) => phraseId), [...starterFavoriteIds, id])

  const second = loadPage(storage)
  assert.equal(second.page.data.customPhrases[0].text, '请带我去校医院。')
  assert.deepEqual(second.page.data.favoritePhrases.map(({ id: phraseId }) => phraseId), [...starterFavoriteIds, id])
  second.page.deleteCustomPhrase(entry(id))
  second.answerModal(false)
  assert.equal(second.page.data.customCards.length, 1)
  second.page.deleteCustomPhrase(entry(id))
  second.answerModal(true)
  assert.equal(second.page.data.customCards.length, 0)
  assert.deepEqual(second.page.data.favoritePhrases.map(({ id: phraseId }) => phraseId), starterFavoriteIds)
  assert.deepEqual(storage.get(storageKey), {
    favoriteIds: starterFavoriteIds,
    starterFavoritesSeeded: true,
    onboardingCompleted: true,
    quickReplyIds: allQuickReplyIds,
    fontLevel: 0,
    highContrast: false,
    customCards: [],
    customScenes: [],
    customBuilderPhrases: { leads: [], actions: [], additions: [] },
  })
})

test('场景短语与快速确认可直接展示，单步撤回可恢复原句', () => {
  const { page } = loadPage()
  page.showPhrase(entry('general-screen'))
  assert.equal(page.data.message, '')
  page.showPhrase(entry('general-write'))
  page.openReply()
  page.showQuickReply({ currentTarget: { dataset: { text: '好的，谢谢' } } })
  assert.equal(page.data.isReply, true)
  page.undoMessage()
  assert.equal(page.data.message, '请写下来给我看')
  assert.equal(page.data.isReply, false)
  assert.equal(page.data.undoState.hasPrevious, false)
})

test('全屏展示可进入退出，撤回或结束交流都会清理展示状态', () => {
  const { page } = loadPage()
  page.showPhrase(entry('general-type'))
  page.enterDisplay()
  assert.equal(page.data.displayOnly, true)
  page.exitDisplay()
  assert.equal(page.data.displayOnly, false)
  page.enterDisplay()
  page.undoMessage()
  assert.equal(page.data.screen, 'home')
  assert.equal(page.data.displayOnly, false)
  page.showPhrase(entry('general-wait'))
  page.enterDisplay()
  page.endConversation()
  assertCleared(page)
})

test('重启时清理非法自建短语、失效收藏和未知快速确认', () => {
  const storage = new Map([[storageKey, {
    favoriteIds: ['general-type', 'custom-good', 'custom-missing', 'unknown', 7],
    starterFavoritesSeeded: true,
    onboardingCompleted: true,
    quickReplyIds: ['wait', 'unknown', 'wait', 3],
    fontLevel: 9,
    highContrast: 'true',
    customCards: [
      { id: 'custom-good', text: '  保留这一条  ' },
      { id: 'custom-good', text: '重复 ID' },
      { id: 'bad-id', text: 'ID 不合法' },
      { id: 'custom-long', text: '长'.repeat(161) },
    ],
  }]])
  const { page } = loadPage(storage)
  assert.deepEqual(page.data.favoriteIds, ['general-type', 'custom-good'])
  assert.deepEqual(page.data.quickReplyIds, ['wait'])
  assert.deepEqual(page.data.userQuickReplies, [{ id: 'wait', text: '请稍等' }])
  assert.deepEqual(page.data.customCards, [{ id: 'custom-good', text: '保留这一条' }])
  assert.deepEqual(storage.get(storageKey), {
    favoriteIds: ['general-type', 'custom-good'],
    starterFavoritesSeeded: true,
    onboardingCompleted: true,
    quickReplyIds: ['wait'],
    fontLevel: 0,
    highContrast: false,
    customCards: [{ id: 'custom-good', text: '保留这一条' }],
    customScenes: [],
    customBuilderPhrases: { leads: [], actions: [], additions: [] },
  })
})

test('切到后台时清除当前句、草稿、撤回与展示状态', () => {
  const storage = new Map()
  const { page } = loadPage(storage)
  page.selectScene(entry('parcel'))
  page.openCompose()
  page.updateDraft(input('取件码 2-8-19'))
  page.submitDraft()
  page.openReply()
  page.updateDraft(input('未展示的回复'))
  page.updateKeyboard({ detail: { height: 300 } })
  page.enterDisplay()
  page.onHide()
  assertCleared(page)
  assert.equal(storage.size, 0)
})

test('收藏与显示偏好可恢复，缓存不保存临时消息', () => {
  const storage = new Map()
  const { page } = loadPage(storage)
  page.toggleFavorite(entry('library-return'))
  page.openCompose()
  page.updateDraft(input('仅当次使用的句子'))
  page.submitDraft()
  page.cycleFontSize()
  page.toggleContrast()
  assert.equal(page.data.messageSize, 72)
  const expectedFavorites = [...starterFavoriteIds, 'library-return']
  assert.deepEqual([...storage], [[storageKey, {
    favoriteIds: expectedFavorites,
    starterFavoritesSeeded: true,
    onboardingCompleted: true,
    quickReplyIds: allQuickReplyIds,
    fontLevel: 1,
    highContrast: true,
    customCards: [],
    customScenes: [],
    customBuilderPhrases: { leads: [], actions: [], additions: [] },
  }]])
  page.onHide()
  assertCleared(page)
  const { page: reopened, answerModal } = loadPage(storage)
  assert.equal(reopened.data.fontLevel, 1)
  assert.equal(reopened.data.highContrast, true)
  assert.ok(reopened.data.favoritePhrases.some(({ id }) => id === 'library-return'))
  reopened.clearFavorites()
  answerModal(true)
  reopened.resetDisplay()
  assert.deepEqual(reopened.data.favoritePhrases, [])
  assert.deepEqual(storage.get(storageKey), {
    favoriteIds: [],
    starterFavoritesSeeded: true,
    onboardingCompleted: true,
    quickReplyIds: allQuickReplyIds,
    fontLevel: 0,
    highContrast: false,
    customCards: [],
    customScenes: [],
    customBuilderPhrases: { leads: [], actions: [], additions: [] },
  })
})

test('Web 版使用浏览器系统语音并支持男女声切换', () => {
  assert.match(webSource, /window\.speechSynthesis/)
  assert.match(webSource, /window\.ZhiyinTts \|\| !synth/)
  assert.ok(!webSource.includes('art.src = scene.image.slice(1)'))
  assert.ok(webSource.includes("art.src = scene.image.startsWith('/') ? scene.image.slice(1) : scene.image"))
  assert.match(webSource, /new SpeechSynthesisUtterance/)
  assert.match(webSource, /utterance\.pitch = mode === 'male' \? 0\.72 : 1\.12/)
  assert.match(webSource, /voiceschanged/)
  assert.match(webSource, /window\.ZhiyinTts/)
})
test('Web 返回键覆盖确认、展示、编辑器、引导、四栏目和沟通板', () => {
  const backBody = webSource.slice(webSource.lastIndexOf('window.zhiyinBack'))
  const order = [
    'dialog.open',
    'page.data.displayOnly',
    'page.data.editor',
    "page.data.screen === 'onboarding'",
    "page.data.screen === 'builderCustom'",
    "page.data.screen === 'builder'",
    "page.data.screen === 'scenes'",
    "page.data.screen === 'flow'",
    "page.data.screen === 'phrases'",
    "page.data.screen === 'newScene'",
    "page.data.screen === 'newScenePhrase'",
    "page.data.screen === 'newPhrase'",
    "page.data.screen === 'guide'",
    "page.data.screen === 'board'",
  ].map((token) => backBody.indexOf(token))
  assert.ok(order.every((index) => index >= 0), String(order))
  assert.deepEqual(order, [...order].sort((a, b) => a - b))
})

test('Android TTS 优先离线并允许系统中文回退，页面主动同步语音状态', () => {
  assert.match(androidSource, /findVoiceForMode\(String voiceMode\)/)
  assert.match(androidSource, /inferVoiceGender\(Voice voice\)/)
  assert.match(androidSource, /0\.60f : 1\.12f/)
  assert.match(androidSource, /setLanguage\(Locale\.SIMPLIFIED_CHINESE\)/)
  assert.match(androidSource, /onPageFinished\(WebView view, String url\)/)
  assert.match(webSource, /scheduleTtsPoll\(\)/)
  assert.match(webSource, /window\.ZhiyinTts\.status\(\)/)
  assert.match(webSource, /ttsStatus !== 'ready'/)
  assert.match(webHtml, /id="display-tts-speak"/)
  assert.match(webHtml, /data-voice="male"/)
  assert.match(webHtml, /data-voice="female"/)
  assert.ok(androidSource.includes('new ConfigBridge(), "ZhiyinConfig"'))
  assert.match(androidSource, /Intent.ACTION_CREATE_DOCUMENT/)
  assert.match(androidSource, /Intent.ACTION_OPEN_DOCUMENT/)
  assert.match(webHtml, /id="onboarding"/)
  assert.match(webHtml, /data-action="exportConfig"/)
  assert.match(webHtml, /data-action="importConfig"/)
})









