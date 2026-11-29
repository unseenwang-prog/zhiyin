const scenes = [
  {
    id: 'general',
    label: '通用',
    image: '/assets/general.png',
    phrases: [
      { id: 'general-type', text: '我们可以打字交流吗？' },
      { id: 'general-write', text: '请写下来给我看' },
      { id: 'general-wait', text: '请稍等一下。' },
      { id: 'general-repeat', text: '麻烦再写一遍，可以吗？' },
      { id: 'general-next', text: '请问我下一步要怎么做？' },
      { id: 'general-understood', text: '我明白了，谢谢你。' },
    ],
  },
  {
    id: 'canteen',
    label: '食堂',
    image: '/assets/canteen.png',
    phrases: [
      { id: 'canteen-order', text: '我想要一份这个。' },
      { id: 'canteen-takeout', text: '请帮我打包' },
      { id: 'canteen-price', text: '请问一共多少钱？' },
      { id: 'canteen-spicy', text: '这个菜辣吗？' },
      { id: 'canteen-no-pepper', text: '请不要放辣椒。' },
      { id: 'canteen-card', text: '我可以刷校园卡吗？' },
    ],
  },
  {
    id: 'library',
    label: '图书馆',
    image: '/assets/library.png',
    phrases: [
      { id: 'library-return', text: '请问在哪里还书？' },
      { id: 'library-borrow', text: '我想借这本书。' },
      { id: 'library-find', text: '请帮我查一下这本书在哪里。' },
      { id: 'library-renew', text: '我可以续借这本书吗？' },
      { id: 'library-confirm', text: '请帮我确认是否还书成功。' },
      { id: 'library-thanks', text: '谢谢' },
    ],
  },
  {
    id: 'parcel',
    label: '快递站',
    image: '/assets/parcel.png',
    phrases: [
      { id: 'parcel-code', text: '我来取件，请看我的取件码' },
      { id: 'parcel-where', text: '请问这个包裹在哪里取？' },
      { id: 'parcel-check', text: '请帮我核对一下这个包裹。' },
      { id: 'parcel-missing', text: '我没有找到这个包裹。' },
      { id: 'parcel-send', text: '我想寄这个包裹。' },
      { id: 'parcel-pay', text: '请问寄件费用是多少？' },
    ],
  },
]

const starterPhrases = [
  { id: 'starter-screen', text: '请看屏幕' },
  { id: 'starter-slow', text: '请慢一点' },
  { id: 'starter-write', text: '请写下来' },
  { id: 'starter-again', text: '请再说一次' },
]
const quickReplies = [
  { id: 'understood', text: '明白了' },
  { id: 'thanks', text: '好的，谢谢' },
  { id: 'wait', text: '请稍等' },
  { id: 'repeat', text: '请再说一次' },
]

const builderLeads = ['我想', '我需要', '请问', '请帮我']

const builderActions = ['借这本书', '打印资料', '找教室', '取快递', '去校医院', '联系辅导员', '取件码是', '联系电话是', '费用是']

const builderAdditions = ['请慢一点', '请写下来', '可以吗？', '谢谢']

const serviceSteps = [
  { id: 'arrive', label: '到窗口', text: '我到窗口了，请帮我办理。' },
  { id: 'explain', label: '说明需求', text: '我想说明一下需要办理的事情。' },
  { id: 'provide', label: '提供信息', text: '请问需要我提供什么信息？' },
  { id: 'confirm', label: '确认下一步', text: '请问下一步要怎么做？' },
  { id: 'thanks', label: '道谢', text: '明白了，谢谢。' },
]

const phrasesById = Object.create(null)
for (const { phrases } of scenes) {
  for (const phrase of phrases) {
    phrasesById[phrase.id] = phrase
  }
}

module.exports = {
  scenes,
  phrasesById,
  starterPhrases,
  quickReplies,
  builderLeads,
  builderActions,
  builderAdditions,
  serviceSteps,
}



