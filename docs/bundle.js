window.mountZhiyin(function (Page, wx, require) {
const {
  scenes,
  phrasesById,
  starterPhrases,
  quickReplies,
  builderLeads,
  builderActions,
  builderAdditions,
  serviceSteps,
} = require('../../data/phrases')

const STORAGE_KEY = 'zhiyin-preferences'
const MAX_LENGTH = 160
const DEFAULT_SCENE = scenes[0].id
const FONT_LABELS = ['默认', '较大', '最大']
const EDITOR_CLOSED = { editor: '', draft: '', keyboardHeight: 0, canSubmit: false }
const EMPTY_UNDO = { hasPrevious: false, previousMessage: '', previousIsReply: false }
const DEFAULT_QUICK_REPLY_IDS = quickReplies.map(({ id }) => id)
const DEFAULT_STARTER_FAVORITE_IDS = starterPhrases.map(({ id }) => id)
const ONBOARDING_STEPS = [
  { title: '写一句，也能拼一句', text: '直接输入文字，或选择开头、事情和补充短句，快速组成一句自然的话。', tip: '需要号码时使用大号数字键。' },
  { title: '把常用短语放在手边', text: '在场景中收藏短句，收藏和自建短语会直接显示在沟通首页。', tip: '不想保留时，点卡片旁的「移除」即可。' },
  { title: '递出手机，也能朗读', text: '对方可以打字或点快速确认；沟通板支持全屏展示、朗读和男女声音切换。', tip: '结束后会回到这次交流开始前的页面。' },
]
let customIdSequence = 0

function clampText(value) {
  return Array.from(String(value)).slice(0, MAX_LENGTH).join('')
}

function sanitizeCustomCards(value) {
  const cards = []
  const ids = new Set()
  for (const card of Array.isArray(value) ? value : []) {
    if (!card || typeof card !== 'object') continue
    const { id, text } = card
    if (typeof id !== 'string' || !id.startsWith('custom-') || ids.has(id)) continue
    if (typeof text !== 'string') continue
    const trimmed = text.trim()
    if (!trimmed || Array.from(trimmed).length > MAX_LENGTH) continue
    ids.add(id)
    cards.push({ id, text: trimmed })
  }
  return cards
}

function sanitizeQuickReplyIds(value) {
  if (!Array.isArray(value)) return [...DEFAULT_QUICK_REPLY_IDS]
  const known = new Set(DEFAULT_QUICK_REPLY_IDS)
  const seen = new Set()
  return value.filter((id) => {
    if (typeof id !== 'string' || seen.has(id) || !known.has(id)) return false
    seen.add(id)
    return true
  })
}

function quickReplyList(quickReplyIds) {
  return quickReplies.filter(({ id }) => quickReplyIds.includes(id))
}

function sanitizeBuilderValues(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => {
      if (!item || Array.from(item).length > 40 || seen.has(item)) return false
      seen.add(item)
      return true
    })
    .slice(0, 40)
}

function sanitizeCustomBuilderPhrases(value) {
  const source = value && typeof value === 'object' ? value : {}
  return {
    leads: sanitizeBuilderValues(source.leads),
    actions: sanitizeBuilderValues(source.actions),
    additions: sanitizeBuilderValues(source.additions),
  }
}

function builderOptions(defaults, customValues) {
  return [
    ...defaults.map((text, index) => ({ id: `default-builder-${index}`, text, custom: false })),
    ...customValues.map((text, index) => ({ id: `custom-builder-${index}`, text, custom: true })),
  ]
}

function builderOptionData(customBuilderPhrases, selectedAdditions = []) {
  return {
    builderLeadOptions: builderOptions(builderLeads, customBuilderPhrases.leads),
    builderActionOptions: builderOptions(builderActions, customBuilderPhrases.actions),
    builderAdditionOptions: builderOptions(builderAdditions, customBuilderPhrases.additions)
      .map((option) => ({ ...option, selected: selectedAdditions.includes(option.text) })),
  }
}

function sanitizeCustomScenes(value) {
  const result = []
  const sceneIds = new Set()
  const phraseIds = new Set()
  for (const scene of Array.isArray(value) ? value : []) {
    if (!scene || typeof scene !== 'object') continue
    const id = scene.id
    const label = typeof scene.label === 'string' ? scene.label.trim() : ''
    if (typeof id !== 'string' || !id.startsWith('scene-') || sceneIds.has(id)) continue
    if (!label || Array.from(label).length > 20) continue
    const phrases = []
    for (const phrase of Array.isArray(scene.phrases) ? scene.phrases : []) {
      if (!phrase || typeof phrase !== 'object') continue
      const phraseId = phrase.id
      const text = typeof phrase.text === 'string' ? phrase.text.trim() : ''
      if (typeof phraseId !== 'string' || !phraseId.startsWith('scene-phrase-')
          || phraseIds.has(phraseId) || !text || Array.from(text).length > MAX_LENGTH) continue
      phraseIds.add(phraseId)
      phrases.push({ id: phraseId, text })
    }
    sceneIds.add(id)
    result.push({ id, label, phrases, custom: true })
  }
  return result
}

function allScenes(customScenes) {
  return [...scenes, ...customScenes]
}

function findScene(sceneId, customScenes) {
  return allScenes(customScenes).find(({ id }) => id === sceneId) || scenes[0]
}

function resolvePhrase(id, customCards, customScenes = []) {
  const scenePhrase = customScenes
    .flatMap((scene) => scene.phrases)
    .find((phrase) => phrase.id === id)
  return phrasesById[id]
    || starterPhrases.find((phrase) => phrase.id === id)
    || customCards.find((card) => card.id === id)
    || scenePhrase
    || null
}

function sanitizeFavoriteIds(value, customCards, customScenes = []) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  return value.filter((id) => {
    if (typeof id !== 'string' || seen.has(id) || !resolvePhrase(id, customCards, customScenes)) return false
    seen.add(id)
    return true
  })
}

function phraseList(sceneId, favoriteIds, customCards, customScenes = []) {
  const scene = findScene(sceneId, customScenes)
  return {
    sceneId: scene.id,
    phraseHeading: `${scene.label}用语`,
    customSceneSelected: scene.custom === true,
    visiblePhrases: scene.phrases.map((phrase) => ({
      ...phrase,
      saved: favoriteIds.includes(phrase.id),
    })),
  }
}

function favoritePhraseList(favoriteIds, customCards, customScenes = []) {
  return favoriteIds
    .map((id) => resolvePhrase(id, customCards, customScenes))
    .filter(Boolean)
    .map((phrase) => ({ ...phrase, saved: true }))
}

function customPhraseList(customCards, favoriteIds) {
  return customCards.map((card) => ({
    ...card,
    saved: favoriteIds.includes(card.id),
  }))
}

function textSize(text, level) {
  const length = Array.from(text).length
  const base = length <= 12 ? 64 : length <= 28 ? 48 : length <= 60 ? 36 : 28
  return base + level * 8
}

Page({
  data: {
    screen: 'home',
    ...EDITOR_CLOSED,
    onboardingSteps: ONBOARDING_STEPS,
    onboardingStep: 0,
    onboardingCurrent: ONBOARDING_STEPS[0],
    onboardingCompleted: false,
    maxLength: MAX_LENGTH,
    sceneId: DEFAULT_SCENE,
    scenes,
    sceneOptions: scenes,
    customScenes: [],
    favoriteIds: DEFAULT_STARTER_FAVORITE_IDS,
    favoritePhrases: favoritePhraseList(DEFAULT_STARTER_FAVORITE_IDS, []),
    ...phraseList(DEFAULT_SCENE, [], []),
    fontLevel: 0,
    fontLabels: FONT_LABELS,
    highContrast: false,
    message: '',
    sessionScreen: 'home',
    messageSize: 64,
    isReply: false,
    displayOnly: false,
    undoState: EMPTY_UNDO,
    quickReplies,
    quickReplyIds: DEFAULT_QUICK_REPLY_IDS,
    userQuickReplies: quickReplyList(DEFAULT_QUICK_REPLY_IDS),
    builderLeads,
    builderActions,
    builderAdditions,
    customBuilderPhrases: { leads: [], actions: [], additions: [] },
    ...builderOptionData({ leads: [], actions: [], additions: [] }),
    builderLead: '',
    builderAction: '',
    builderDigits: '',
    builderSelectedAdditions: [],
    builderCustomType: '',
    builderCustomTitle: '',
    builderPhraseDraft: '',
    builderPhraseCanSave: false,
    numberKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    builderDraft: '',
    builderCanSubmit: false,
    serviceSteps,
    customCards: [],
    customPhrases: [],
    customDraft: '',
    customCanSave: false,
    sceneLabelDraft: '',
    sceneLabelCanSave: false,
    scenePhraseDraft: '',
    scenePhraseCanSave: false,
  },
  onLoad() {
    let stored
    try {
      stored = wx.getStorageSync(STORAGE_KEY)
    } catch {
      stored = null
    }
    const source = stored && typeof stored === 'object' ? stored : {}
    const customCards = sanitizeCustomCards(source.customCards)
    const customScenes = sanitizeCustomScenes(source.customScenes)
    const customBuilderPhrases = sanitizeCustomBuilderPhrases(source.customBuilderPhrases)
    let favoriteIds = sanitizeFavoriteIds(source.favoriteIds, customCards, customScenes)
    const starterFavoritesSeeded = source.starterFavoritesSeeded === true
    if (!starterFavoritesSeeded) {
      favoriteIds = [...new Set([...DEFAULT_STARTER_FAVORITE_IDS, ...favoriteIds])]
    }
    const quickReplyIds = sanitizeQuickReplyIds(source.quickReplyIds)
    const onboardingCompleted = Object.prototype.hasOwnProperty.call(source, 'onboardingCompleted')
      ? source.onboardingCompleted === true
      : Boolean(stored && typeof stored === 'object')
    const fontLevel = Number.isInteger(source.fontLevel)
      && source.fontLevel >= 0 && source.fontLevel < FONT_LABELS.length
      ? source.fontLevel
      : 0
    const preferences = {
      favoriteIds,
      starterFavoritesSeeded: true,
      onboardingCompleted,
      quickReplyIds,
      fontLevel,
      highContrast: source.highContrast === true,
      customCards,
      customScenes,
      customBuilderPhrases,
    }

    if (stored && typeof stored === 'object') {
      try {
        wx.setStorageSync(STORAGE_KEY, preferences)
      } catch {
        // Reading the app must still work when local preference repair cannot be saved.
      }
    }

    this.setData({
      ...preferences,
      screen: onboardingCompleted ? 'home' : 'onboarding',
      onboardingStep: 0,
      onboardingCurrent: ONBOARDING_STEPS[0],
      sceneOptions: allScenes(customScenes),
      ...phraseList(DEFAULT_SCENE, favoriteIds, customCards, customScenes),
      favoritePhrases: favoritePhraseList(favoriteIds, customCards, customScenes),
      customPhrases: customPhraseList(customCards, favoriteIds),
      userQuickReplies: quickReplyList(quickReplyIds),
      ...builderOptionData(customBuilderPhrases),
    })
  },

  onHide() {
    if (this.data.screen === 'onboarding') return
    this.endConversation()
  },

  previousOnboarding() {
    const onboardingStep = Math.max(0, this.data.onboardingStep - 1)
    this.setData({ onboardingStep, onboardingCurrent: ONBOARDING_STEPS[onboardingStep] })
  },

  nextOnboarding() {
    if (this.data.onboardingStep >= ONBOARDING_STEPS.length - 1) {
      this.finishOnboarding()
      return
    }
    const onboardingStep = this.data.onboardingStep + 1
    this.setData({ onboardingStep, onboardingCurrent: ONBOARDING_STEPS[onboardingStep] })
  },

  finishOnboarding() {
    if (this.savePreferences({ onboardingCompleted: true })) {
      this.setData({ screen: 'home', onboardingStep: 0, onboardingCurrent: ONBOARDING_STEPS[0] })
    }
  },

  skipOnboarding() {
    this.finishOnboarding()
  },
  switchScreen({ currentTarget: { dataset } }) {
    if (!['home', 'scenes', 'flow', 'phrases'].includes(dataset.screen)) return
    if (this.data.editor) return
    this.setData({ screen: dataset.screen })
  },

  selectScene({ currentTarget: { dataset } }) {
    const sceneId = dataset.id
    if (!allScenes(this.data.customScenes).some(({ id }) => id === sceneId)) return
    this.setData({
      ...phraseList(sceneId, this.data.favoriteIds, this.data.customCards, this.data.customScenes),
    })
  },

  openNewScene() {
    this.setData({ screen: 'newScene', sceneLabelDraft: '', sceneLabelCanSave: false })
  },

  updateSceneLabel({ detail: { value } }) {
    const sceneLabelDraft = Array.from(String(value)).slice(0, 20).join('')
    this.setData({ sceneLabelDraft, sceneLabelCanSave: sceneLabelDraft.trim().length > 0 })
  },

  saveCustomScene() {
    const label = this.data.sceneLabelDraft.trim()
    if (!label) return
    if (allScenes(this.data.customScenes).some((scene) => scene.label === label)) {
      wx.showToast({ title: '已经有同名场景', icon: 'none' })
      return
    }
    customIdSequence += 1
    const scene = {
      id: `scene-${Date.now().toString(36)}-${customIdSequence.toString(36)}`,
      label,
      phrases: [],
      custom: true,
    }
    const customScenes = [...this.data.customScenes, scene]
    if (this.savePreferences({ customScenes })) {
      this.setData({
        screen: 'scenes',
        ...phraseList(scene.id, this.data.favoriteIds, this.data.customCards, customScenes),
      })
      wx.showToast({ title: '已添加场景', icon: 'none' })
    }
  },

  deleteCustomScene() {
    const scene = this.data.customScenes.find(({ id }) => id === this.data.sceneId)
    if (!scene) return
    wx.showModal({
      title: '删除这个自定义场景？',
      content: `「${scene.label}」及其中 ${scene.phrases.length} 条短句将被删除。`,
      confirmText: '删除',
      confirmColor: '#8A3534',
      success: ({ confirm }) => {
        if (!confirm) return
        const removedIds = new Set(scene.phrases.map(({ id }) => id))
        const customScenes = this.data.customScenes.filter(({ id }) => id !== scene.id)
        const favoriteIds = this.data.favoriteIds.filter((id) => !removedIds.has(id))
        if (this.savePreferences({ customScenes, favoriteIds })) {
          wx.showToast({ title: '已删除场景', icon: 'none' })
        }
      },
    })
  },

  openNewScenePhrase() {
    if (!this.data.customSceneSelected) return
    this.setData({ screen: 'newScenePhrase', scenePhraseDraft: '', scenePhraseCanSave: false })
  },

  updateScenePhraseDraft({ detail: { value } }) {
    const scenePhraseDraft = clampText(value)
    this.setData({ scenePhraseDraft, scenePhraseCanSave: scenePhraseDraft.trim().length > 0 })
  },

  saveScenePhrase() {
    const text = this.data.scenePhraseDraft.trim()
    const customScenes = this.data.customScenes.map((scene) => {
      if (scene.id !== this.data.sceneId) return scene
      customIdSequence += 1
      return {
        ...scene,
        phrases: [
          ...scene.phrases,
          {
            id: `scene-phrase-${Date.now().toString(36)}-${customIdSequence.toString(36)}`,
            text,
          },
        ],
      }
    })
    if (text && customScenes.some((scene) => scene.id === this.data.sceneId)
        && this.savePreferences({ customScenes })) {
      this.setData({ screen: 'scenes' })
      wx.showToast({ title: '已添加场景短句', icon: 'none' })
    }
  },

  deleteScenePhrase({ currentTarget: { dataset } }) {
    const id = dataset.id
    const owner = this.data.customScenes.find((scene) => scene.phrases.some((phrase) => phrase.id === id))
    if (!owner) return
    const customScenes = this.data.customScenes.map((scene) => ({
      ...scene,
      phrases: scene.phrases.filter((phrase) => phrase.id !== id),
    }))
    wx.showModal({
      title: '删除这条场景短句？',
      content: '删除后也会从主页收藏中移除。',
      confirmText: '删除',
      confirmColor: '#8A3534',
      success: ({ confirm }) => {
        if (!confirm) return
        const favoriteIds = this.data.favoriteIds.filter((savedId) => savedId !== id)
        if (this.savePreferences({ customScenes, favoriteIds })) {
          wx.showToast({ title: '已删除短句', icon: 'none' })
        }
      },
    })
  },

  toggleFavorite({ currentTarget: { dataset } }) {
    const id = dataset.id
    if (!resolvePhrase(id, this.data.customCards, this.data.customScenes)) return
    const { favoriteIds } = this.data
    this.savePreferences({
      favoriteIds: favoriteIds.includes(id)
        ? favoriteIds.filter((savedId) => savedId !== id)
        : [...favoriteIds, id],
    })
  },

  showPhrase({ currentTarget: { dataset } }) {
    const phrase = resolvePhrase(dataset.id, this.data.customCards, this.data.customScenes)
    if (phrase) this.showMessage(phrase.text, false)
  },

  showServiceStep({ currentTarget: { dataset } }) {
    const step = serviceSteps.find(({ id }) => id === dataset.id)
    if (step) this.showMessage(step.text, false)
  },

  openCompose() {
    this.setData({ editor: 'compose', draft: '', canSubmit: false })
  },

  openReply() {
    if (!this.data.message) return
    this.setData({ editor: 'reply', draft: '', canSubmit: false })
  },

  updateDraft({ detail: { value } }) {
    if (!this.data.editor) return
    const draft = clampText(value)
    this.setData({ draft, canSubmit: draft.trim().length > 0 })
  },

  updateKeyboard({ detail: { height } }) {
    if (this.data.editor && height !== this.data.keyboardHeight) {
      this.setData({ keyboardHeight: height })
    }
  },

  submitDraft() {
    if (!this.data.editor || !this.data.canSubmit) return
    this.showMessage(this.data.draft.trim(), this.data.editor === 'reply')
  },

  showQuickReply({ currentTarget: { dataset } }) {
    if (this.data.editor !== 'reply' || !dataset.text) return
    this.showMessage(dataset.text, true)
  },

  removeQuickReply({ currentTarget: { dataset } }) {
    const id = dataset.id
    if (!this.data.quickReplyIds.includes(id)) return
    if (this.savePreferences({
      quickReplyIds: this.data.quickReplyIds.filter((replyId) => replyId !== id),
    })) {
      wx.showToast({ title: '已移除快速确认', icon: 'none' })
    }
  },

  restoreQuickReplies() {
    if (this.savePreferences({ quickReplyIds: DEFAULT_QUICK_REPLY_IDS })) {
      wx.showToast({ title: '已恢复全部快速确认', icon: 'none' })
    }
  },

  cancelEditor() {
    this.closeEditor()
  },

  closeEditor(updates = {}) {
    if (this.data.keyboardHeight) wx.hideKeyboard()
    this.setData({ ...EDITOR_CLOSED, ...updates })
  },

  showMessage(message, isReply) {
    const text = clampText(message).trim()
    if (!text) return
    const previous = this.data.screen === 'board' && this.data.message
      ? {
          hasPrevious: true,
          previousMessage: this.data.message,
          previousIsReply: this.data.isReply,
        }
      : {
          hasPrevious: true,
          previousMessage: '',
          previousIsReply: false,
        }
    const sessionScreen = this.data.screen === 'board'
      ? this.data.sessionScreen
      : ['home', 'scenes', 'flow', 'phrases'].includes(this.data.screen)
        ? this.data.screen
        : 'home'
    this.closeEditor({
      screen: 'board',
      message: text,
      messageSize: textSize(text, this.data.fontLevel),
      isReply,
      displayOnly: false,
      undoState: previous,
      sessionScreen,
      builderDraft: '',
      builderCanSubmit: false,
      customDraft: '',
      customCanSave: false,
    })
  },

  undoMessage() {
    if (!this.data.undoState.hasPrevious) return
    const { previousMessage, previousIsReply } = this.data.undoState
    if (!previousMessage) {
      this.closeEditor({
        screen: 'home',
        message: '',
        isReply: false,
        displayOnly: false,
        undoState: EMPTY_UNDO,
      })
      return
    }
    this.closeEditor({
      screen: 'board',
      message: previousMessage,
      messageSize: textSize(previousMessage, this.data.fontLevel),
      isReply: previousIsReply,
      displayOnly: false,
      undoState: EMPTY_UNDO,
    })
  },

  continueConversation() {
    const returnScreen = this.data.sessionScreen || 'home'
    this.closeEditor({
      screen: returnScreen,
      message: '',
      isReply: false,
      displayOnly: false,
      undoState: EMPTY_UNDO,
      sessionScreen: 'home',
    })
  },

  endConversation() {
    if (this.data.editor || this.data.screen === 'newPhrase') wx.hideKeyboard()
    const returnScreen = this.data.sessionScreen || 'home'
    const sceneId = this.data.sceneId
    this.setData({
      ...EDITOR_CLOSED,
      screen: returnScreen,
      message: '',
      isReply: false,
      displayOnly: false,
      undoState: EMPTY_UNDO,
      sessionScreen: 'home',
      builderDraft: '',
      builderCanSubmit: false,
      customDraft: '',
      customCanSave: false,
      sceneId,
      ...phraseList(sceneId, this.data.favoriteIds, this.data.customCards, this.data.customScenes),
    })
  },

  openBuilder() {
    this.setData({
      screen: 'builder',
      builderLead: '',
      builderAction: '',
      builderDigits: '',
      builderSelectedAdditions: [],
      builderAdditionOptions: builderAdditions.map((text) => ({ text, selected: false })),
      builderDraft: '',
      builderCanSubmit: false,
      displayOnly: false,
    })
  },

  selectBuilderLead({ currentTarget: { dataset } }) {
    this.rebuildBuilderDraft({
      builderLead: this.data.builderLead === dataset.text ? '' : dataset.text,
    })
  },

  selectBuilderAction({ currentTarget: { dataset } }) {
    this.rebuildBuilderDraft({
      builderAction: this.data.builderAction === dataset.text ? '' : dataset.text,
    })
  },

  appendBuilderDigit({ currentTarget: { dataset } }) {
    if (typeof dataset.digit !== 'string') return
    this.rebuildBuilderDraft({
      builderDigits: clampText(this.data.builderDigits + dataset.digit),
    })
  },

  toggleBuilderAddition({ currentTarget: { dataset } }) {
    const text = dataset.text
    if (typeof text !== 'string') return
    const selected = this.data.builderSelectedAdditions
    this.rebuildBuilderDraft({
      builderSelectedAdditions: selected.includes(text)
        ? selected.filter((item) => item !== text)
        : [...selected, text],
    })
  },

  rebuildBuilderDraft(updates = {}) {
    const lead = Object.prototype.hasOwnProperty.call(updates, 'builderLead')
      ? updates.builderLead : this.data.builderLead
    const action = Object.prototype.hasOwnProperty.call(updates, 'builderAction')
      ? updates.builderAction : this.data.builderAction
    const digits = Object.prototype.hasOwnProperty.call(updates, 'builderDigits')
      ? updates.builderDigits : this.data.builderDigits
    const selected = Object.prototype.hasOwnProperty.call(updates, 'builderSelectedAdditions')
      ? updates.builderSelectedAdditions : this.data.builderSelectedAdditions
    const base = `${lead}${action}${digits}`.trim()
    const additions = selected.join('，')
    const builderDraft = base && additions ? `${base}，${additions}` : base || additions
    this.setData({
      ...updates,
      builderDraft,
      builderCanSubmit: builderDraft.length > 0,
      builderAdditionOptions: builderOptions(builderAdditions, this.data.customBuilderPhrases.additions)
        .map((option) => ({ ...option, selected: selected.includes(option.text) })),
    })
  },

  builderBackspace() {
    const selected = this.data.builderSelectedAdditions
    if (selected.length) {
      this.rebuildBuilderDraft({ builderSelectedAdditions: selected.slice(0, -1) })
    } else if (this.data.builderDigits) {
      this.rebuildBuilderDraft({
        builderDigits: Array.from(this.data.builderDigits).slice(0, -1).join(''),
      })
    } else if (this.data.builderAction) {
      this.rebuildBuilderDraft({ builderAction: '' })
    } else if (this.data.builderLead) {
      this.rebuildBuilderDraft({ builderLead: '' })
    }
  },

  clearBuilderDraft() {
    this.rebuildBuilderDraft({
      builderLead: '',
      builderAction: '',
      builderDigits: '',
      builderSelectedAdditions: [],
    })
  },

  submitBuilder() {
    if (!this.data.builderCanSubmit) return
    this.showMessage(this.data.builderDraft.trim(), false)
  },

  closeBuilder() {
    this.setData({
      screen: 'home',
      builderLead: '',
      builderAction: '',
      builderDigits: '',
      builderSelectedAdditions: [],
      builderDraft: '',
      builderCanSubmit: false,
    })
  },
  openBuilderCustom({ currentTarget: { dataset } }) {
    const titles = { lead: '自定义开头', action: '自定义事情', addition: '自定义补充短句' }
    const type = dataset.type
    if (!titles[type]) return
    this.setData({
      screen: 'builderCustom',
      builderCustomType: type,
      builderCustomTitle: titles[type],
      builderPhraseDraft: '',
      builderPhraseCanSave: false,
    })
  },

  updateBuilderPhraseDraft({ detail: { value } }) {
    const builderPhraseDraft = Array.from(String(value)).slice(0, 40).join('')
    this.setData({
      builderPhraseDraft,
      builderPhraseCanSave: builderPhraseDraft.trim().length > 0,
    })
  },

  saveBuilderCustomPhrase() {
    const text = this.data.builderPhraseDraft.trim()
    const keyMap = { lead: 'leads', action: 'actions', addition: 'additions' }
    const key = keyMap[this.data.builderCustomType]
    if (!text || !key) return
    const defaults = { leads: builderLeads, actions: builderActions, additions: builderAdditions }[key]
    const current = this.data.customBuilderPhrases[key]
    if ([...defaults, ...current].includes(text)) {
      wx.showToast({ title: '已经有相同短句', icon: 'none' })
      return
    }
    const customBuilderPhrases = {
      ...this.data.customBuilderPhrases,
      [key]: [...current, text],
    }
    if (this.savePreferences({ customBuilderPhrases })) {
      this.setData({ screen: 'builder', builderPhraseDraft: '', builderPhraseCanSave: false })
      wx.showToast({ title: '已添加自定义短句', icon: 'none' })
    }
  },

  deleteBuilderCustomPhrase({ currentTarget: { dataset } }) {
    const keyMap = { lead: 'leads', action: 'actions', addition: 'additions' }
    const key = keyMap[dataset.type]
    const text = dataset.text
    if (!key || typeof text !== 'string') return
    wx.showModal({
      title: '删除自定义短句？',
      content: `「${text}」将从拼句选择中移除。`,
      confirmText: '删除',
      confirmColor: '#8A3534',
      success: ({ confirm }) => {
        if (!confirm) return
        const customBuilderPhrases = {
          ...this.data.customBuilderPhrases,
          [key]: this.data.customBuilderPhrases[key].filter((item) => item !== text),
        }
        if (!this.savePreferences({ customBuilderPhrases })) return
        const updates = {}
        if (dataset.type === 'lead' && this.data.builderLead === text) updates.builderLead = ''
        if (dataset.type === 'action' && this.data.builderAction === text) updates.builderAction = ''
        if (dataset.type === 'addition') {
          updates.builderSelectedAdditions = this.data.builderSelectedAdditions.filter((item) => item !== text)
        }
        if (Object.keys(updates).length) this.rebuildBuilderDraft(updates)
      },
    })
  },

  cancelBuilderCustom() {
    this.setData({ screen: 'builder', builderPhraseDraft: '', builderPhraseCanSave: false })
  },

  enterDisplay() {
    if (this.data.message) this.setData({ displayOnly: true })
  },

  exitDisplay() {
    this.setData({ displayOnly: false })
  },

  openScenes() {
    this.setData({ screen: 'scenes' })
  },

  openFlow() {
    this.setData({ screen: 'flow' })
  },

  closeFlow() {
    this.setData({ screen: 'home' })
  },

  openPhrases() {
    this.setData({ screen: 'phrases' })
  },

  closePhrases() {
    this.setData({ screen: 'home' })
  },

  openNewPhrase() {
    this.setData({
      screen: 'newPhrase',
      customDraft: '',
      customCanSave: false,
    })
  },

  updateCustomDraft({ detail: { value } }) {
    const customDraft = clampText(value)
    this.setData({ customDraft, customCanSave: customDraft.trim().length > 0 })
  },

  saveCustomPhrase() {
    const text = this.data.customDraft.trim()
    if (!text || Array.from(text).length > MAX_LENGTH) return
    let id
    do {
      customIdSequence += 1
      id = `custom-${Date.now().toString(36)}-${customIdSequence.toString(36)}`
    } while (this.data.customCards.some((card) => card.id === id))
    const customCards = [...this.data.customCards, { id, text }]
    if (this.savePreferences({ customCards })) {
      this.setData({ screen: 'phrases', customDraft: '', customCanSave: false })
      wx.showToast({ title: '已保存短语', icon: 'none' })
    }
  },

  deleteCustomPhrase({ currentTarget: { dataset } }) {
    const id = dataset.id
    const card = this.data.customCards.find(({ id: cardId }) => cardId === id)
    if (!card) return
    wx.showModal({
      title: '删除这条短语？',
      content: `「${card.text}」将从本机删除。`,
      confirmText: '删除',
      confirmColor: '#8A3534',
      success: ({ confirm }) => {
        if (!confirm) return
        const customCards = this.data.customCards.filter(({ id: cardId }) => cardId !== id)
        const favoriteIds = this.data.favoriteIds.filter((savedId) => savedId !== id)
        if (this.savePreferences({ customCards, favoriteIds })) {
          wx.showToast({ title: '已删除短语', icon: 'none' })
        }
      },
    })
  },

  cancelNewPhrase() {
    if (this.data.customDraft) wx.hideKeyboard()
    this.setData({ screen: 'phrases', customDraft: '', customCanSave: false })
  },

  cycleFontSize() {
    const fontLevel = (this.data.fontLevel + 1) % FONT_LABELS.length
    this.savePreferences({ fontLevel })
  },

  toggleContrast() {
    this.savePreferences({ highContrast: !this.data.highContrast })
  },

  openOnboardingHelp() {
    this.setData({
      screen: 'onboarding',
      onboardingStep: 0,
      onboardingCurrent: ONBOARDING_STEPS[0],
    })
  },

  openGuide() {
    this.setData({ screen: 'guide' })
  },

  closeGuide() {
    this.setData({ screen: 'phrases' })
  },

  clearFavorites() {
    if (!this.data.favoriteIds.length) return
    wx.showModal({
      title: '清除收藏？',
      content: '主页「我的收藏」中的短语将全部移除。',
      confirmText: '清除',
      confirmColor: '#343D76',
      success: ({ confirm }) => {
        if (confirm && this.savePreferences({ favoriteIds: [] })) {
          wx.showToast({ title: '已清除收藏', icon: 'none' })
        }
      },
    })
  },

  restoreStarterFavorites() {
    const favoriteIds = [...new Set([...DEFAULT_STARTER_FAVORITE_IDS, ...this.data.favoriteIds])]
    if (this.savePreferences({ favoriteIds })) {
      wx.showToast({ title: '已恢复默认收藏', icon: 'none' })
    }
  },

  resetDisplay() {
    if (this.savePreferences({ fontLevel: 0, highContrast: false })) {
      wx.showToast({ title: '已恢复默认显示', icon: 'none' })
    }
  },

  exportConfig() {
    if (typeof wx.exportConfig !== 'function') {
      wx.showToast({ title: '当前版本不支持导出', icon: 'none' })
      return
    }
    const config = {
      format: 'zhiyin-config',
      version: 2,
      exportedAt: new Date().toISOString(),
      preferences: {
        favoriteIds: this.data.favoriteIds,
        quickReplyIds: this.data.quickReplyIds,
        fontLevel: this.data.fontLevel,
        highContrast: this.data.highContrast,
        customCards: this.data.customCards,
        customScenes: this.data.customScenes,
        customBuilderPhrases: this.data.customBuilderPhrases,
        onboardingCompleted: this.data.onboardingCompleted,
      },
    }
    wx.exportConfig(JSON.stringify(config))
  },

  importConfig() {
    if (typeof wx.importConfig !== 'function') {
      wx.showToast({ title: '当前版本不支持导入', icon: 'none' })
      return
    }
    wx.importConfig()
  },

  importConfigData(raw) {
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      wx.showToast({ title: '配置文件格式不正确', icon: 'none' })
      return false
    }
    const source = parsed && typeof parsed === 'object' && parsed.preferences
      ? parsed.preferences : parsed
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      wx.showToast({ title: '配置文件内容无效', icon: 'none' })
      return false
    }
    const customCards = sanitizeCustomCards(source.customCards)
    const customScenes = sanitizeCustomScenes(source.customScenes)
    const customBuilderPhrases = sanitizeCustomBuilderPhrases(source.customBuilderPhrases)
    const favoriteIds = sanitizeFavoriteIds(
      Array.isArray(source.favoriteIds) ? source.favoriteIds : DEFAULT_STARTER_FAVORITE_IDS,
      customCards,
      customScenes,
    )
    const quickReplyIds = sanitizeQuickReplyIds(source.quickReplyIds)
    const fontLevel = Number.isInteger(source.fontLevel)
      && source.fontLevel >= 0 && source.fontLevel < FONT_LABELS.length
      ? source.fontLevel
      : 0
    const imported = this.savePreferences({
      favoriteIds,
      quickReplyIds,
      fontLevel,
      highContrast: source.highContrast === true,
      customCards,
      customScenes,
      customBuilderPhrases,
      onboardingCompleted: source.onboardingCompleted !== false,
    })
    if (imported) {
      this.setData({ screen: 'phrases', onboardingStep: 0 })
      wx.showToast({ title: '配置已导入', icon: 'none' })
    }
    return imported
  },
  savePreferences(changes) {
    const {
      sceneId,
      favoriteIds,
      onboardingCompleted,
      quickReplyIds,
      fontLevel,
      highContrast,
      customCards,
      customScenes,
      customBuilderPhrases,
      builderSelectedAdditions,
      message,
    } = this.data
    const nextCustomCards = sanitizeCustomCards(
      Object.prototype.hasOwnProperty.call(changes, 'customCards') ? changes.customCards : customCards,
    )
    const nextCustomScenes = sanitizeCustomScenes(
      Object.prototype.hasOwnProperty.call(changes, 'customScenes') ? changes.customScenes : customScenes,
    )
    const nextCustomBuilderPhrases = sanitizeCustomBuilderPhrases(
      Object.prototype.hasOwnProperty.call(changes, 'customBuilderPhrases')
        ? changes.customBuilderPhrases : customBuilderPhrases,
    )
    const nextFavoriteIds = sanitizeFavoriteIds(
      Object.prototype.hasOwnProperty.call(changes, 'favoriteIds') ? changes.favoriteIds : favoriteIds,
      nextCustomCards,
      nextCustomScenes,
    )
    const nextQuickReplyIds = sanitizeQuickReplyIds(
      Object.prototype.hasOwnProperty.call(changes, 'quickReplyIds')
        ? changes.quickReplyIds : quickReplyIds,
    )
    const preferences = {
      favoriteIds: nextFavoriteIds,
      starterFavoritesSeeded: true,
      onboardingCompleted: Object.prototype.hasOwnProperty.call(changes, 'onboardingCompleted')
        ? changes.onboardingCompleted === true : onboardingCompleted,
      quickReplyIds: nextQuickReplyIds,
      fontLevel: Object.prototype.hasOwnProperty.call(changes, 'fontLevel')
        ? changes.fontLevel : fontLevel,
      highContrast: Object.prototype.hasOwnProperty.call(changes, 'highContrast')
        ? changes.highContrast : highContrast,
      customCards: nextCustomCards,
      customScenes: nextCustomScenes,
      customBuilderPhrases: nextCustomBuilderPhrases,
    }
    try {
      wx.setStorageSync(STORAGE_KEY, preferences)
    } catch {
      wx.showToast({ title: '未能保存，请重试', icon: 'none' })
      return false
    }
    this.setData({
      ...preferences,
      sceneOptions: allScenes(nextCustomScenes),
      ...phraseList(sceneId, nextFavoriteIds, nextCustomCards, nextCustomScenes),
      favoritePhrases: favoritePhraseList(nextFavoriteIds, nextCustomCards, nextCustomScenes),
      customPhrases: customPhraseList(nextCustomCards, nextFavoriteIds),
      userQuickReplies: quickReplyList(nextQuickReplyIds),
      ...builderOptionData(nextCustomBuilderPhrases, builderSelectedAdditions),
      messageSize: textSize(message, preferences.fontLevel),
    })
    return true
  },
})











}, {"scenes":[{"id":"general","label":"通用","image":"/assets/general.png","phrases":[{"id":"general-type","text":"我们可以打字交流吗？"},{"id":"general-write","text":"请写下来给我看"},{"id":"general-wait","text":"请稍等一下。"},{"id":"general-repeat","text":"麻烦再写一遍，可以吗？"},{"id":"general-next","text":"请问我下一步要怎么做？"},{"id":"general-understood","text":"我明白了，谢谢你。"}]},{"id":"canteen","label":"食堂","image":"/assets/canteen.png","phrases":[{"id":"canteen-order","text":"我想要一份这个。"},{"id":"canteen-takeout","text":"请帮我打包"},{"id":"canteen-price","text":"请问一共多少钱？"},{"id":"canteen-spicy","text":"这个菜辣吗？"},{"id":"canteen-no-pepper","text":"请不要放辣椒。"},{"id":"canteen-card","text":"我可以刷校园卡吗？"}]},{"id":"library","label":"图书馆","image":"/assets/library.png","phrases":[{"id":"library-return","text":"请问在哪里还书？"},{"id":"library-borrow","text":"我想借这本书。"},{"id":"library-find","text":"请帮我查一下这本书在哪里。"},{"id":"library-renew","text":"我可以续借这本书吗？"},{"id":"library-confirm","text":"请帮我确认是否还书成功。"},{"id":"library-thanks","text":"谢谢"}]},{"id":"parcel","label":"快递站","image":"/assets/parcel.png","phrases":[{"id":"parcel-code","text":"我来取件，请看我的取件码"},{"id":"parcel-where","text":"请问这个包裹在哪里取？"},{"id":"parcel-check","text":"请帮我核对一下这个包裹。"},{"id":"parcel-missing","text":"我没有找到这个包裹。"},{"id":"parcel-send","text":"我想寄这个包裹。"},{"id":"parcel-pay","text":"请问寄件费用是多少？"}]}],"phrasesById":{"general-type":{"id":"general-type","text":"我们可以打字交流吗？"},"general-write":{"id":"general-write","text":"请写下来给我看"},"general-wait":{"id":"general-wait","text":"请稍等一下。"},"general-repeat":{"id":"general-repeat","text":"麻烦再写一遍，可以吗？"},"general-next":{"id":"general-next","text":"请问我下一步要怎么做？"},"general-understood":{"id":"general-understood","text":"我明白了，谢谢你。"},"canteen-order":{"id":"canteen-order","text":"我想要一份这个。"},"canteen-takeout":{"id":"canteen-takeout","text":"请帮我打包"},"canteen-price":{"id":"canteen-price","text":"请问一共多少钱？"},"canteen-spicy":{"id":"canteen-spicy","text":"这个菜辣吗？"},"canteen-no-pepper":{"id":"canteen-no-pepper","text":"请不要放辣椒。"},"canteen-card":{"id":"canteen-card","text":"我可以刷校园卡吗？"},"library-return":{"id":"library-return","text":"请问在哪里还书？"},"library-borrow":{"id":"library-borrow","text":"我想借这本书。"},"library-find":{"id":"library-find","text":"请帮我查一下这本书在哪里。"},"library-renew":{"id":"library-renew","text":"我可以续借这本书吗？"},"library-confirm":{"id":"library-confirm","text":"请帮我确认是否还书成功。"},"library-thanks":{"id":"library-thanks","text":"谢谢"},"parcel-code":{"id":"parcel-code","text":"我来取件，请看我的取件码"},"parcel-where":{"id":"parcel-where","text":"请问这个包裹在哪里取？"},"parcel-check":{"id":"parcel-check","text":"请帮我核对一下这个包裹。"},"parcel-missing":{"id":"parcel-missing","text":"我没有找到这个包裹。"},"parcel-send":{"id":"parcel-send","text":"我想寄这个包裹。"},"parcel-pay":{"id":"parcel-pay","text":"请问寄件费用是多少？"}},"starterPhrases":[{"id":"starter-screen","text":"请看屏幕"},{"id":"starter-slow","text":"请慢一点"},{"id":"starter-write","text":"请写下来"},{"id":"starter-again","text":"请再说一次"}],"quickReplies":[{"id":"understood","text":"明白了"},{"id":"thanks","text":"好的，谢谢"},{"id":"wait","text":"请稍等"},{"id":"repeat","text":"请再说一次"}],"builderLeads":["我想","我需要","请问","请帮我"],"builderActions":["借这本书","打印资料","找教室","取快递","去校医院","联系辅导员","取件码是","联系电话是","费用是"],"builderAdditions":["请慢一点","请写下来","可以吗？","谢谢"],"serviceSteps":[{"id":"arrive","label":"到窗口","text":"我到窗口了，请帮我办理。"},{"id":"explain","label":"说明需求","text":"我想说明一下需要办理的事情。"},{"id":"provide","label":"提供信息","text":"请问需要我提供什么信息？"},{"id":"confirm","label":"确认下一步","text":"请问下一步要怎么做？"},{"id":"thanks","label":"道谢","text":"明白了，谢谢。"}]})
