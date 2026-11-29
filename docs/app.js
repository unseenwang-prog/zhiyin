'use strict'

// Browser fallback for the native Android TTS bridge.
;(() => {
  const synth = window.speechSynthesis
  if (window.ZhiyinTts || !synth || typeof window.SpeechSynthesisUtterance !== 'function') return

  let voices = []
  const refreshVoices = () => {
    try {
      voices = synth.getVoices()
    } catch {
      voices = []
    }
  }
  const isChinese = (voice) => /^(zh|cmn|yue)/i.test(voice.lang || '')
  const malePattern = /(male|\bman\b|男|yunxi|yunyang|yunjian|kangkang|zhiwei|long|liang)/i
  const femalePattern = /(female|\bwoman\b|女|xiaoxiao|xiaoyi|xiaohan|huihui|ting-?ting|mei-?jia|sin-?ji|yaoyao)/i

  function pickVoice(mode) {
    refreshVoices()
    const candidates = voices.filter(isChinese)
    if (!candidates.length) return null
    const wanted = mode === 'male' ? malePattern : femalePattern
    const unwanted = mode === 'male' ? femalePattern : malePattern
    return candidates
      .map((voice, index) => ({
        voice,
        index,
        score: (wanted.test(voice.name) ? 4 : 0)
          + (voice.localService ? 1 : 0)
          - (unwanted.test(voice.name) ? 3 : 0),
      }))
      .sort((left, right) => right.score - left.score || left.index - right.index)[0].voice
  }

  function notify(state, requestId) {
    if (typeof window.zhiyinTtsChanged === 'function') {
      window.zhiyinTtsChanged(state, requestId)
    }
  }

  window.ZhiyinTts = {
    status: () => 'ready',
    speak(text, mode, requestId) {
      const utterance = new SpeechSynthesisUtterance(String(text))
      const voice = pickVoice(mode)
      if (voice) utterance.voice = voice
      utterance.lang = voice && voice.lang ? voice.lang : 'zh-CN'
      utterance.pitch = mode === 'male' ? 0.72 : 1.12
      utterance.rate = 1
      utterance.onstart = () => notify('started', requestId)
      utterance.onend = () => notify('ended', requestId)
      utterance.onerror = () => notify('error', requestId)
      synth.cancel()
      synth.speak(utterance)
    },
    stop() {
      synth.cancel()
    },
  }

  refreshVoices()
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', refreshVoices)
  } else {
    synth.onvoiceschanged = refreshVoices
  }
})()
window.mountZhiyin = (definePage, catalog) => {
  const $ = (selector) => document.querySelector(selector)
  const screens = Array.from(document.querySelectorAll('.screen'))
  const navItems = Array.from(document.querySelectorAll('[data-action="switchScreen"]'))
  const draft = $('#draft')
  const customDraft = $('#custom-draft')
  const builderPhraseDraft = $('#builder-phrase-draft')
  const sceneLabelDraft = $('#scene-label-draft')
  const scenePhraseDraft = $('#scene-phrase-draft')
  const message = $('#message')
  const dialog = $('#confirm')
  const toast = $('#toast')
  const speakButtons = [$('#tts-speak'), $('#display-tts-speak')]
  const voiceButtons = Array.from(document.querySelectorAll('[data-action="selectTtsVoice"]'))
  let confirm
  let toastTimer
  let currentScreen
  let mountedPage
  let ttsPollTimer
  let ttsPollAttempts = 0
  const TTS_VOICE_KEY = 'zhiyin-tts-voice'
  const storedTtsVoice = localStorage.getItem(TTS_VOICE_KEY)
  let ttsVoice = storedTtsVoice === 'male' ? 'male' : 'female'
  let ttsStatus = window.ZhiyinTts ? String(window.ZhiyinTts.status()) : 'unsupported'
  let ttsSpeaking = false
  let ttsError = false
  let ttsSequence = 0
  let activeTtsRequestId = ''

  function renderTts(messageText) {
    const available = Boolean(messageText.trim()) && ttsStatus === 'ready'
    for (const speak of speakButtons) {
      speak.textContent = ttsSpeaking ? '停止朗读' : '朗读'
      speak.disabled = !available
    }
    for (const voice of voiceButtons) {
      voice.setAttribute('aria-pressed', String(voice.dataset.voice === ttsVoice))
    }
    const notes = {
      loading: '正在连接系统中文语音…',
      ready: '优先匹配系统中文男女音色并校正音调；离线语音包可在手机设置中安装。',
      'voice-missing': '系统未提供中文语音。请到手机设置中安装中文语音包。',
      error: '系统语音初始化失败，请检查手机的文字转语音设置。',
      unsupported: '当前浏览器不支持系统朗读，请使用 Chrome、Edge 或 Safari 新版浏览器。',
    }
    $('#tts-note').textContent = ttsStatus === 'ready' && ttsError
      ? '朗读失败，请检查系统中文语音和媒体音量。'
      : notes[ttsStatus] || notes.error
  }

  function applyTtsStatus(status) {
    if (!['loading', 'ready', 'voice-missing', 'error', 'unsupported'].includes(status)) {
      status = 'error'
    }
    ttsStatus = status
    if (status === 'ready') ttsError = false
    if (status !== 'loading') clearTimeout(ttsPollTimer)
    renderTts(message.textContent)
  }

  function refreshTtsStatus() {
    if (!window.ZhiyinTts) {
      applyTtsStatus('unsupported')
      return
    }
    try {
      applyTtsStatus(String(window.ZhiyinTts.status()))
    } catch {
      applyTtsStatus('error')
    }
  }

  function scheduleTtsPoll() {
    clearTimeout(ttsPollTimer)
    ttsPollAttempts = 0
    const tick = () => {
      refreshTtsStatus()
      if (ttsStatus === 'loading' && ttsPollAttempts++ < 40) {
        ttsPollTimer = setTimeout(tick, 500)
      }
    }
    tick()
  }

  function stopTts() {
    activeTtsRequestId = ''
    ttsSpeaking = false
    if (window.ZhiyinTts) window.ZhiyinTts.stop()
    renderTts(message.textContent)
  }

  function toggleTts() {
    if (ttsSpeaking) {
      stopTts()
      return
    }
    if (ttsStatus !== 'ready') refreshTtsStatus()
    const text = message.textContent.trim()
    if (!text || ttsStatus !== 'ready' || !window.ZhiyinTts) return
    activeTtsRequestId = String(++ttsSequence)
    ttsError = false
    ttsSpeaking = true
    renderTts(text)
    window.ZhiyinTts.speak(text, ttsVoice, activeTtsRequestId)
  }

  function selectTtsVoice(voice) {
    if (voice !== 'male' && voice !== 'female') return
    if (voice === ttsVoice) return
    stopTts()
    ttsVoice = voice
    localStorage.setItem(TTS_VOICE_KEY, ttsVoice)
    renderTts(message.textContent)
  }

  window.zhiyinTtsAvailability = (status) => {
    applyTtsStatus(String(status))
    if (String(status) === 'loading') scheduleTtsPoll()
  }
  window.zhiyinTtsChanged = (state, requestId) => {
    if (requestId !== activeTtsRequestId) return
    if (state === 'started') {
      ttsSpeaking = true
      ttsError = false
    } else {
      ttsSpeaking = false
      activeTtsRequestId = ''
      if (state === 'error') ttsError = true
    }
    renderTts(message.textContent)
  }

  const wx = {
    getStorageSync(key) {
      return JSON.parse(localStorage.getItem(key))
    },
    setStorageSync(key, value) {
      localStorage.setItem(key, JSON.stringify(value))
    },
    exportConfig(json) {
      let payload = json
      try {
        const config = JSON.parse(json)
        config.ttsVoice = ttsVoice
        payload = JSON.stringify(config)
      } catch {}
      if (window.ZhiyinConfig && window.ZhiyinConfig.exportConfig) {
        window.ZhiyinConfig.exportConfig(payload)
        return
      }
      const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'zhiyin-config.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.textContent = '配置已导出'
      clearTimeout(toastTimer)
      toastTimer = setTimeout(() => { toast.textContent = '' }, 1800)
    },
    importConfig() {
      if (window.ZhiyinConfig && window.ZhiyinConfig.importConfig) {
        window.ZhiyinConfig.importConfig()
        return
      }
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'application/json,.json'
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0]
        if (!file) return
        importConfigPayload(await file.text())
      })
      fileInput.click()
    },
    hideKeyboard() {
      draft.blur()
      customDraft.blur()
      builderPhraseDraft.blur()
      sceneLabelDraft.blur()
      scenePhraseDraft.blur()
    },
    showModal({ title, content, confirmText, success }) {
      $('#confirm-title').textContent = title
      $('#confirm-content').textContent = content
      $('#confirm-submit').textContent = confirmText
      dialog.returnValue = ''
      confirm = success
      dialog.showModal()
    },
    showToast({ title }) {
      toast.textContent = title
      clearTimeout(toastTimer)
      toastTimer = setTimeout(() => { toast.textContent = '' }, 1800)
    },
  }

  function importConfigPayload(raw) {
    let parsed
    try {
      parsed = JSON.parse(raw)
      if (parsed && (parsed.ttsVoice === 'male' || parsed.ttsVoice === 'female')) {
        ttsVoice = parsed.ttsVoice
        localStorage.setItem(TTS_VOICE_KEY, ttsVoice)
        renderTts(message.textContent)
      }
    } catch {
      // Let the shared page validation report malformed files consistently.
    }
    return mountedPage && mountedPage.importConfigData(raw)
  }

  function button(action, className, text) {
    const element = document.createElement('button')
    element.type = 'button'
    element.dataset.action = action
    element.className = className
    element.textContent = text
    return element
  }

  function span(className, text) {
    const element = document.createElement('span')
    element.className = className
    element.textContent = text
    return element
  }

  function renderNav(data) {
    const activeScreen = data.screen === 'guide' ? 'phrases' : data.screen
    for (const item of navItems) {
      const active = item.dataset.screen === activeScreen
      item.classList.toggle('active', active)
      item.setAttribute('aria-pressed', String(active))
    }
  }

  function renderOnboarding(data) {
    const current = data.onboardingCurrent || data.onboardingSteps[0]
    const lastStep = data.onboardingStep >= data.onboardingSteps.length - 1
    $('#onboarding-progress').textContent = `第 ${data.onboardingStep + 1} / ${data.onboardingSteps.length} 步`
    $('#onboarding-title').textContent = current.title
    $('#onboarding-description').textContent = current.text
    $('#onboarding-tip').textContent = current.tip
    const dots = $('#onboarding-dots')
    dots.textContent = ''
    data.onboardingSteps.forEach((step, index) => {
      const dot = span('onboarding-dot', '')
      dot.classList.toggle('active', index === data.onboardingStep)
      dots.appendChild(dot)
    })
    $('#onboarding-back').hidden = data.onboardingStep === 0
    $('#onboarding-skip-first').hidden = data.onboardingStep !== 0
    $('#onboarding-skip').hidden = data.onboardingStep === 0
    $('#onboarding-next').textContent = lastStep ? '开始使用' : '下一步'
  }
  function renderPhraseRows(container, phrases, { removable = false, deletable = false, sceneDeletable = false } = {}) {
    const active = container.contains(document.activeElement) ? document.activeElement.dataset : null
    container.textContent = ''
    for (const { id, text, saved } of phrases) {
      const row = document.createElement('div')
      row.className = 'phrase-row'
      const phrase = button('showPhrase', 'phrase-button', text)
      phrase.setAttribute('aria-label', `展示：${text}`)
      const arrow = span('chevron', '')
      arrow.setAttribute('aria-hidden', 'true')
      phrase.appendChild(arrow)
      phrase.dataset.id = id
      row.appendChild(phrase)
      let alternate
      if (removable) {
        alternate = button('toggleFavorite', 'remove-button', '移除')
        alternate.setAttribute('aria-label', `从收藏移除：${text}`)
      } else if (deletable || sceneDeletable) {
        alternate = button(deletable ? 'deleteCustomPhrase' : 'deleteScenePhrase', 'delete-button', '删除')
        alternate.setAttribute('aria-label', `删除短语：${text}`)
        const save = button('toggleFavorite', saved ? 'save-button saved' : 'save-button', saved ? '已收藏' : '收藏')
        save.dataset.id = id
        save.setAttribute('aria-label', `${saved ? '取消收藏' : '收藏'}：${text}`)
        save.setAttribute('aria-pressed', String(saved))
        row.appendChild(save)
      } else {
        alternate = button('toggleFavorite', saved ? 'save-button saved' : 'save-button', saved ? '已收藏' : '收藏')
        alternate.setAttribute('aria-label', `${saved ? '取消收藏' : '收藏'}：${text}`)
        alternate.setAttribute('aria-pressed', String(saved))
      }
      alternate.dataset.id = id
      row.appendChild(alternate)
      container.appendChild(row)
      if (active && active.id === id) {
        const next = active.action === 'toggleFavorite'
          ? row.querySelector('[data-action="toggleFavorite"]')
          : (active.action === 'deleteCustomPhrase' || active.action === 'deleteScenePhrase')
            ? row.querySelector('[data-action="deleteCustomPhrase"], [data-action="deleteScenePhrase"]') : phrase
        if (next) next.focus()
      }
    }
  }

  function renderHomeCards(container, phrases, { removable = false } = {}) {
    container.textContent = ''
    if (!phrases.length) return
    const grid = document.createElement('div')
    grid.className = 'home-phrase-grid'
    for (const { id, text, saved } of phrases) {
      const card = document.createElement('div')
      card.className = 'home-phrase-card'
      const main = button('showPhrase', 'home-phrase-main', text)
      main.dataset.id = id
      main.setAttribute('aria-label', `展示短语：${text}`)
      const tool = button(
        'toggleFavorite',
        saved && !removable ? 'home-phrase-tool saved' : 'home-phrase-tool',
        removable ? '移除' : saved ? '已收藏' : '收藏',
      )
      tool.dataset.id = id
      tool.setAttribute('aria-label', `${removable ? '从收藏移除' : saved ? '取消收藏' : '收藏'}：${text}`)
      tool.setAttribute('aria-pressed', String(Boolean(saved)))
      card.append(main, tool)
      grid.appendChild(card)
    }
    container.appendChild(grid)
  }

  function renderHome(data) {
    $('#favorite-count').textContent = `${data.favoritePhrases.length} 条`
    $('#empty-favorites').hidden = data.favoritePhrases.length !== 0
    renderHomeCards($('#favorite-phrases'), data.favoritePhrases, { removable: true })
    $('#empty-home-custom').hidden = data.customPhrases.length !== 0
    renderHomeCards($('#home-custom-phrases'), data.customPhrases)
    $('#clear-favorites').disabled = data.favoriteIds.length === 0
  }

  function renderScenes(data) {
    const sceneList = $('#scenes-list')
    sceneList.textContent = ''
    for (const scene of data.sceneOptions) {
      const tile = button('selectScene', `scene-button${scene.custom ? ' custom-scene' : ''}`, scene.label)
      tile.dataset.id = scene.id
      if (scene.id === data.sceneId) tile.classList.add('selected')
      tile.setAttribute('aria-pressed', String(scene.id === data.sceneId))
      if (scene.image) {
        const art = document.createElement('img')
        art.className = 'scene-art'
        art.src = scene.image.startsWith('/') ? scene.image.slice(1) : scene.image
        art.alt = ''
        tile.insertBefore(art, tile.firstChild)
      } else {
        tile.insertBefore(span('scene-symbol', '自'), tile.firstChild)
      }
      sceneList.appendChild(tile)
    }
    $('#custom-scene-actions').hidden = !data.customSceneSelected
    $('#phrase-heading').textContent = data.phraseHeading
    $('#empty-scene-phrases').hidden = data.visiblePhrases.length !== 0
    $('#phrases').hidden = data.visiblePhrases.length === 0
    renderPhraseRows($('#phrases'), data.visiblePhrases, { sceneDeletable: data.customSceneSelected })
  }

  function renderCustomPhrases(data) {
    $('#empty-custom').hidden = data.customPhrases.length !== 0
    renderPhraseRows($('#custom-phrases'), data.customPhrases, { deletable: true })
  }

  function renderQuickReplies(data) {
    const editorList = $('#quick-replies')
    editorList.textContent = ''
    for (const reply of data.userQuickReplies) {
      const shortcut = button('showQuickReply', 'secondary', reply.text)
      shortcut.dataset.text = reply.text
      editorList.appendChild(shortcut)
    }
    $('#empty-quick-replies-editor').hidden = data.userQuickReplies.length !== 0

    const manageList = $('#quick-manage-list')
    manageList.textContent = ''
    for (const reply of data.userQuickReplies) {
      const row = document.createElement('div')
      row.className = 'quick-manage-row'
      row.appendChild(span('', reply.text))
      const remove = button('removeQuickReply', 'quick-remove-button', '移除')
      remove.dataset.id = reply.id
      remove.setAttribute('aria-label', `移除快速确认：${reply.text}`)
      row.appendChild(remove)
      manageList.appendChild(row)
    }
    $('#empty-quick-replies').hidden = data.userQuickReplies.length !== 0
  }

  function renderBuilderOptions(data) {
    const fill = (selector, action, options) => {
      const container = $(selector)
      container.textContent = ''
      for (const option of options) {
        const tile = button(action, `secondary builder-part${option.selected ? ' selected' : ''}${option.custom ? ' custom-option' : ''}`, option.text)
        tile.dataset.text = option.text
        tile.setAttribute('aria-pressed', String(Boolean(option.selected)))
        container.appendChild(tile)
      }
    }
    fill('#builder-leads', 'selectBuilderLead', data.builderLeadOptions)
    fill('#builder-actions', 'selectBuilderAction', data.builderActionOptions)
    fill('#builder-additions', 'toggleBuilderAddition', data.builderAdditionOptions)
    const lists = [
      ['#custom-builder-leads', 'lead', data.customBuilderPhrases.leads],
      ['#custom-builder-actions', 'action', data.customBuilderPhrases.actions],
      ['#custom-builder-additions', 'addition', data.customBuilderPhrases.additions],
    ]
    for (const [selector, type, values] of lists) {
      const list = $(selector)
      list.textContent = ''
      list.hidden = values.length === 0
      for (const text of values) {
        const row = document.createElement('div')
        row.className = 'custom-word-row'
        row.appendChild(span('', text))
        const remove = button('deleteBuilderCustomPhrase', 'custom-word-delete', '删除')
        remove.dataset.type = type
        remove.dataset.text = text
        row.appendChild(remove)
        list.appendChild(row)
      }
    }
  }

  function renderBuilder(data) {
    const text = $('#builder-text')
    text.textContent = data.builderDraft
    text.hidden = !data.builderDraft
    $('#builder-placeholder').hidden = Boolean(data.builderDraft)
    $('#builder-count').textContent = `${data.builderDraft.length} / ${data.maxLength} 字`
    $('#builder-submit').disabled = !data.builderCanSubmit
    for (const item of $('#builder-leads').children) {
      const selected = item.dataset.text === data.builderLead
      item.classList.toggle('selected', selected)
      item.setAttribute('aria-pressed', String(selected))
    }
    for (const item of $('#builder-actions').children) {
      const selected = item.dataset.text === data.builderAction
      item.classList.toggle('selected', selected)
      item.setAttribute('aria-pressed', String(selected))
    }
    const selectedAdditions = new Set(data.builderSelectedAdditions)
    for (const item of $('#builder-additions').children) {
      const selected = selectedAdditions.has(item.dataset.text)
      item.classList.toggle('selected', selected)
      item.setAttribute('aria-pressed', String(selected))
    }
  }

  function renderNewPhrase(data) {
    if (customDraft.value !== data.customDraft) customDraft.value = data.customDraft
    $('#custom-count').textContent = `${data.customDraft.length} / ${data.maxLength} 字`
    $('#custom-save').disabled = !data.customCanSave
  }

  function renderCustomForms(data) {
    $('#builder-custom-title').textContent = data.builderCustomTitle
    if (builderPhraseDraft.value !== data.builderPhraseDraft) builderPhraseDraft.value = data.builderPhraseDraft
    $('#builder-phrase-count').textContent = `${data.builderPhraseDraft.length} / 40 字`
    $('#builder-phrase-save').disabled = !data.builderPhraseCanSave
    if (sceneLabelDraft.value !== data.sceneLabelDraft) sceneLabelDraft.value = data.sceneLabelDraft
    $('#scene-label-count').textContent = `${data.sceneLabelDraft.length} / 20 字`
    $('#scene-label-save').disabled = !data.sceneLabelCanSave
    if (scenePhraseDraft.value !== data.scenePhraseDraft) scenePhraseDraft.value = data.scenePhraseDraft
    $('#scene-phrase-count').textContent = `${data.scenePhraseDraft.length} / ${data.maxLength} 字`
    $('#scene-phrase-save').disabled = !data.scenePhraseCanSave
  }

  function render(data, changes) {
    const nextScreen = data.editor ? 'editor' : data.screen
    const changedScreen = nextScreen !== currentScreen
    if (nextScreen !== 'board' && ttsSpeaking) stopTts()
    if (changedScreen) {
      for (const screen of screens) screen.hidden = screen.id !== nextScreen
      currentScreen = nextScreen
    }
    renderNav(data)
    renderOnboarding(data)
    renderHome(data)
    renderScenes(data)
    renderCustomPhrases(data)
    renderQuickReplies(data)
    renderBuilderOptions(data)
    renderBuilder(data)
    renderNewPhrase(data)
    renderCustomForms(data)

    if (message.textContent !== data.message) {
      if (message.textContent) stopTts()
      message.textContent = data.message
      $('.board-scroll').scrollTop = 0
    }
    renderTts(data.message)
    message.style.fontSize = `${data.messageSize}px`
    $('.board-title').textContent = data.isReply ? '对方的回复' : '给对方看的话'
    $('#board .body-note').textContent = data.isReply ? '把手机递回给对方' : '请把手机递给对方'
    $('#continue').hidden = !data.isReply
    $('#reply').className = data.isReply ? 'secondary' : 'primary'
    $('#undo').hidden = !data.undoState.hasPrevious
    $('#display-undo').hidden = !data.undoState.hasPrevious
    $('#board').classList.toggle('high-contrast', data.highContrast)
    $('#board').classList.toggle('display-only', data.displayOnly)
    $('#board-heading').hidden = data.displayOnly
    $('#board-footer').hidden = data.displayOnly
    $('#display-dock').hidden = !data.displayOnly
    $('#font .setting-value').textContent = data.fontLabels[data.fontLevel]
    $('#contrast .setting-value').textContent = data.highContrast ? '已开启' : '已关闭'
    $('#contrast').setAttribute('aria-pressed', String(data.highContrast))

    if ('draft' in changes && draft.value !== data.draft) draft.value = data.draft
    if (!data.editor) draft.blur()
    $('#character-count').textContent = `${data.draft.length} / ${data.maxLength} 字`
    $('#submit').disabled = !data.canSubmit

    if (!changedScreen) return
    if (data.editor) {
      const replying = data.editor === 'reply'
      $('#editor-title').textContent = replying ? '对方回复' : '写一句'
      $('#shortcuts').hidden = !replying
      draft.placeholder = replying ? '在这里输入回复' : '在这里输入想说的话'
      draft.setAttribute('aria-label', replying ? '回复文字' : '要展示的文字')
      $('#editor').scrollTop = 0
    } else {
      $(`#${nextScreen}`).scrollTop = 0
      if (nextScreen === 'builder') $('#builder').scrollTop = 0
    }
    $(`#${nextScreen} h1`).focus({ preventScroll: true })
  }

  window.zhiyinConfigImported = (json) => importConfigPayload(json)
  window.zhiyinConfigExportResult = (status) => {
    const notes = { success: '配置已导出', cancelled: '已取消导出', error: '导出失败，请重试' }
    toast.textContent = notes[status] || notes.error
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toast.textContent = '' }, 1800)
  }
  window.zhiyinConfigImportResult = (status) => {
    if (status === 'cancelled') return
    toast.textContent = status === 'error' ? '导入失败，请检查配置文件' : '配置已导入'
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toast.textContent = '' }, 1800)
  }

  function mount(page) {
    mountedPage = page
    page.setData = (changes) => {
      Object.assign(page.data, changes)
      render(page.data, changes)
    }
    for (const scene of catalog.scenes) {
      const tile = button('selectScene', 'scene-button', scene.label)
      tile.dataset.id = scene.id
      const art = document.createElement('img')
      art.className = 'scene-art'
      art.src = scene.image.startsWith('/') ? scene.image.slice(1) : scene.image
      art.alt = ''
      tile.insertBefore(art, tile.firstChild)
      $('#scenes-list').appendChild(tile)
    }
    catalog.serviceSteps.forEach((step, index) => {
      const tile = button('showServiceStep', 'flow-step', '')
      tile.dataset.id = step.id
      const number = span('flow-step-number', String(index + 1))
      number.setAttribute('aria-hidden', 'true')
      const copy = document.createElement('span')
      copy.className = 'flow-step-copy'
      copy.append(span('flow-step-label', step.label), span('flow-step-text', step.text))
      const arrow = span('chevron', '')
      arrow.setAttribute('aria-hidden', 'true')
      tile.append(number, copy, arrow)
      $('#flow-list').appendChild(tile)
    })
    for (const digit of page.data.numberKeys) {
      const key = button('appendBuilderDigit', 'number-key', digit)
      key.dataset.digit = digit
      key.setAttribute('aria-label', `数字${digit}`)
      $('#number-pad').appendChild(key)
    }
    const backspace = button('builderBackspace', 'number-key utility-key', '⌫')
    backspace.setAttribute('aria-label', '退格')
    const clear = button('clearBuilderDraft', 'number-key utility-key clear-key', '清空')
    $('#number-pad').append(backspace, clear)

    const syncDraft = () => page.updateDraft({ detail: { value: draft.value } })
    draft.addEventListener('input', (event) => { if (!event.isComposing) syncDraft() })
    draft.addEventListener('compositionend', syncDraft)
    const syncCustomDraft = () => page.updateCustomDraft({ detail: { value: customDraft.value } })
    customDraft.addEventListener('input', (event) => { if (!event.isComposing) syncCustomDraft() })
    customDraft.addEventListener('compositionend', syncCustomDraft)
    builderPhraseDraft.addEventListener('input', () => page.updateBuilderPhraseDraft({ detail: { value: builderPhraseDraft.value } }))
    sceneLabelDraft.addEventListener('input', () => page.updateSceneLabel({ detail: { value: sceneLabelDraft.value } }))
    scenePhraseDraft.addEventListener('input', () => page.updateScenePhraseDraft({ detail: { value: scenePhraseDraft.value } }))
    document.addEventListener('click', (event) => {
      const target = event.target.closest('button[data-action]')
      if (!target || target.disabled) return
      if (target.dataset.action === 'toggleTts') toggleTts()
      else if (target.dataset.action === 'selectTtsVoice') selectTtsVoice(target.dataset.voice)
      else page[target.dataset.action]({ currentTarget: target })
    })
    dialog.addEventListener('close', () => {
      const action = confirm
      confirm = null
      if (action) action({ confirm: dialog.returnValue === 'confirm' })
    })

    window.zhiyinReset = () => {
      stopTts()
      if (dialog.open) dialog.close('cancel')
      page.onHide()
      $('#home').scrollTop = 0
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) window.zhiyinReset()
    })
    window.addEventListener('pagehide', window.zhiyinReset)

    window.zhiyinBack = () => {
      if (dialog.open) dialog.close('cancel')
      else if (page.data.displayOnly) page.exitDisplay()
      else if (page.data.editor) page.cancelEditor()
      else if (page.data.screen === 'onboarding') {
        if (page.data.onboardingStep > 0) page.previousOnboarding()
        else page.skipOnboarding()
      }
      else if (page.data.screen === 'builderCustom') page.cancelBuilderCustom()
      else if (page.data.screen === 'builder') page.closeBuilder()
      else if (page.data.screen === 'scenes') page.switchScreen({ currentTarget: { dataset: { screen: 'home' } } })
      else if (page.data.screen === 'flow') page.switchScreen({ currentTarget: { dataset: { screen: 'home' } } })
      else if (page.data.screen === 'phrases') page.switchScreen({ currentTarget: { dataset: { screen: 'home' } } })
      else if (page.data.screen === 'newScene' || page.data.screen === 'newScenePhrase') page.openScenes()
      else if (page.data.screen === 'newPhrase') page.cancelNewPhrase()
      else if (page.data.screen === 'guide') page.closeGuide()
      else if (page.data.screen === 'board') page.endConversation()
      else return false
      return true
    }
    renderTts(message.textContent)
    page.onLoad()
    scheduleTtsPoll()
  }

  Object.setPrototypeOf(catalog.phrasesById, null)
  definePage(mount, wx, () => catalog)
}




