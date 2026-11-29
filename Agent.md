# 织音 · 产品项目指引

## 当前状态

截至 2026 年 11 月 29 日，织音 v1.5.0 已同时具备 ARM64 Android 安装包和可直接部署的 Web 1.0.0 静态网页体验版。

- 安装包：`D:/桌面/AI/织音-公益小程序/dist/zhiyin-1.5.0-android.apk`
- 包名：`app.zhiyin.campus`
- 版本：`versionCode 7` / `versionName 1.5.0`
- 最低系统：Android 10（API 29）；目标系统：Android 16（API 36）
- 文件大小：238,974 字节
- SHA-256：`DEBC5458FA0E3BB7BA0E03FF10421B266DA1D7CD73DB8AFD83A7E984F4FC498C`
- 网络：未申请 `INTERNET` 权限，页面、词库、插画、偏好和自建短语均在本机使用。
- 网页入口：`D:/桌面/AI/织音-公益小程序/docs/index.html`
- 网页部署包：`D:/桌面/AI/织音-公益小程序/dist/织音-网页体验版.zip`
- GitHub Pages：`.github/workflows/pages.yml` 发布 `docs/`，部署说明见根目录 `README.md`。
- 网页朗读：使用 `speechSynthesis`；男／女声优先匹配对应中文音色，并以 `0.72f / 1.12f` 音调校正。

iOS 尚不能在当前 Windows 环境构建。生成 IPA 需要 macOS、Xcode、Apple 开发者团队和签名权限。`app/web/` 已保持适合后续迁移到 WKWebView 的普通 HTML/CSS/JavaScript 结构，但当前不宣称已有 iOS 安装包。

产品需求源于 `D:/AI_Software/Codex/2026-11-18/gei/outputs/织音-微信小程序产品计划书.docx`。后续确认需求变更时，更新对应条目、验收标准和阶段状态。

## 产品定位与主流程

织音是免费、打开即用的校园大字沟通板，服务聋人、听障及有言语沟通需求的同学，也供校园窗口工作人员使用。两人递接同一部手机，在食堂、图书馆、快递站等窗口面对面交流。

点选、输入或拼出一句话 → 大字展示 → 对方同机回复 → 继续交流或结束。

## v1.5.0 范围

| 页面 | 功能与交互 |
| --- | --- |
| 首次引导 | 全新安装第一次打开时分 3 步介绍写一句／拼一句、收藏和自建短语、回复与朗读。完成或跳过后写入本机；已有 v1.3 及更早偏好的升级用户不会重复看到。 |
| 顶部栏目 | 固定显示「沟通／场景／办事／更多」四栏，主功能留在沟通首页，场景词库、办事流程和次要管理功能各自分页，减少长页面滚动。 |
| 沟通首页 | 首屏显示「写一句」「拼一句」「新建短语」；默认收藏的 4 条通用短句和自建短语以双列卡片直接显示，点卡片展示，点「移除／收藏」即可管理。 |
| 拼句器 | 按「开头 → 要办的事情 → 号码或金额 → 可选补充」组合句子；开头、事情为单选槽位，补充短句可多次叠加。三个类别均支持添加和删除自定义短句，并支持大号数字、退格、清空和 160 字截断。 |
| 场景 | 通用、食堂、图书馆、快递站各 6 条预设短句；支持新建自定义场景，并在场景内添加、展示、收藏和删除短句。 |
| 办事 | 按「到窗口 → 说明需求 → 提供信息 → 确认下一步 → 道谢」排列 5 条校园短句，点选即展示。 |
| 更多 | 管理自建短语；逐条移除或恢复 4 条快速确认；清除收藏、恢复默认收藏短语和显示设置；查看新手引导与使用说明；在页面底部导出／导入包含自定义场景和自定义拼句的 JSON 配置。 |
| 沟通板 | 大字展示；对方回复、快速确认、继续交流、单步撤回、全屏展示、字号、高对比、结束交流。全屏时保留大字、可选朗读、撤回与退出。 |

- 单步撤回规则：首次展示后撤回回到首页；对方回复后撤回，恢复原句并恢复为「给对方看的话」。撤回只支持一步。
- 「结束交流」和「继续交流」会回到本次对话开始前的页面：从场景进入回场景，从办事进入回办事，从更多进入回更多，只有主页发起的交流才回主页。
- 点击「结束交流」或将 App 切到后台时，清除当前消息、草稿、回复状态、撤回历史和全屏状态；不在存储中写入临时文本。
- 偏好持久化 `favoriteIds`、`starterFavoritesSeeded`、`quickReplyIds`、`fontLevel`、`highContrast`、`customCards`、`customScenes`、`customBuilderPhrases`、`onboardingCompleted`。启动时清理非法自建短语、重复 ID、无效收藏和未知快速确认 ID。
- 原快速沟通卡中的 4 条通用短句作为首次默认收藏保留；用户可逐条移除，也可在「更多」中恢复默认收藏。快速确认文字同样可移除和恢复。
- 自建短语 ID 以 `custom-` 开头，文本去除首尾空白后必须为 1–160 个 Unicode 字符。
- Android TTS 优先选择无需联网的中文音色；找不到具体音色时回退到系统简体中文语言。页面主动轮询原生语音状态，解决初始化通知早于页面加载导致「系统正常但按钮不可用」的竞态。男／女选项优先匹配系统男／女中文音色，并以 `0.60f / 1.12f` 音调校正作为兜底。
- 页面、词库和七张插画随包安装。启动无需登录、网络或微信 AppID。

## 视觉与无障碍基线

- 使用暖白 `#FAF7EF`、深靛蓝 `#343D76` 和墨黑 `#252534`。四个场景使用原有校园插画与文字标签，杏色 `#F4D6BE` 用于插画点缀。
- 沟通文字用系统中文字体，按句长采用 64、48、36 或 28 px。较大和最大两档分别在对应字号上增加 8 px 和 16 px。
- 主要按钮触控区域不小于 48 × 48 px；数字键高度为 58 px。正文对比度目标至少 4.5∶1。
- 已检查 390 × 844 手机视口下的首页、拼句器、全屏展示、快速确认与撤回、自建短语页面，无横向溢出。真机仍需覆盖实际键盘、TalkBack、底部安全区和系统大字号。

## Stage 规划

| 阶段 | 范围与验收 | 状态 |
| --- | --- | --- |
| Stage 0–3 · 首版功能 | 计划书梳理、场景词库、两人同机交流、收藏、显示偏好、图文说明。 | 已完成 |
| Stage 4 · 沟通工具扩展 | 拼句器、数字键、五步办事流程、全屏展示、单步撤回、自建短语和持久化。 | 已完成 |
| Stage 5 · Android 交付与真机验收 | 1.5.0 ARM64 APK 通过 20 项逻辑测试、浏览器交互检查、编译、签名、ZIP 对齐、包名、版本和无网络权限核验。使用真实 ARM64 手机安装后验收系统 TTS、男女声、键盘、TalkBack、安全区和后台清理。 | APK 已完成；真机验收待执行 |
| Stage 6 · iOS 构建与分发 | 在具备 macOS、Xcode 和 Apple 签名权限后，用 WKWebView 复用页面资源，核对真机主流程、键盘和 VoiceOver，生成 TestFlight/IPA 构建。 | 待构建环境及签名权限 |
| Stage 7 · Web 体验与分享 | 发布可直接打开及部署的 docs/ 静态站点，补齐浏览器系统 TTS；提供 WorkBuddy 上传包和 GitHub Pages 工作流。 | 已完成 |

## 架构与开发

- `miniprogram/data/phrases.js`：场景、默认收藏短句、快速确认、实用拼句组和办事流程词库。
- `miniprogram/pages/index/`：双端共享的页面状态机、WXML 结构和 WXSS 样式。
- `app/web/`：Android WebView 实际加载的 HTML、JavaScript 和附加样式。
- `app/android/`：Android Java WebView 外壳、系统 TTS 桥接和 Manifest。
- `app/build-web.js`：将词库和小程序页面逻辑合并为可离线加载的 `bundle.js`。
- `tests/index.test.js`：Node.js 状态机与数据验收测试。
- `app/build-android.ps1`：编译、D8、APK 打包、ZIP 对齐和签名。

当前目录不是 Git 仓库，不为交付引入提交操作。根目录的 `$null` 文件与本项目无关，应保留。

## 构建与验证

构建需要 Node.js、JDK 21、Android Platform 36 和 Build Tools 36.0.0。脚本读取 `ANDROID_HOME`，未设置时使用本机 `C:/Users/Administrator/Tools/ZhiyinAndroidSdk`，也可用 `-SdkRoot` 指定。

```powershell
node --test tests/index.test.js
node app/build-web.js docs
pwsh -NoProfile -File app/build-android.ps1
```

- 更新时保持包名，提升 `app/android/AndroidManifest.xml` 中的 `versionCode`，并复用首次打包的私钥。签名文件位于 `%LOCALAPPDATA%\Zhiyin\signing`，密码由 Windows 为当前用户加密。迁移打包环境前妥善备份私钥和可恢复的密码。
- 1.5.0 与 Web 1.0.0 已通过 21 项 Node.js 测试、`node --check`、390 × 844 浏览器交互回归、直接打开文件、浏览器朗读参数、APK v3 签名、ZIP 对齐、包名、版本和无 `INTERNET` 权限检查。
- 当前未连接 Android 真机，因此实际 TTS 音色、系统语音包、键盘、TalkBack 和不同厂商 WebView 兼容性仍属 Stage 5 真机验收事项。

## 开发记录

- 2026-11-19 将首版移植到离线 Android App，建立打包脚本，生成并验证 1.0.0 签名 APK。
- 2026-11-24 增加 Android 系统 TTS：朗读／停止、离线中文语音筛选、男／女音调预设和会话／后台停止；生成 1.1.0 更新包。
- 2026-11-28 完成 v1.2.0：拼句器与大号数字键、五步办事流程、全屏展示、单步撤回、自建短语 CRUD 与持久化；13 项测试通过并生成签名 APK。
- 2026-11-28 完成 v1.3.0 可用性重构：四栏顶部导航、主页双列收藏与自建短语、12 条实用拼句短句、快速确认管理和默认收藏恢复；修复 TTS 初始化竞态并增加系统中文音色回退。
- 2026-11-28 完成 v1.3.1 体验修复：男声优先选用系统男性中文音色并使用更明显降调兜底；结束或继续交流回到本次对话发起页面；16 项测试通过并重新生成签名 APK。
- 2026-11-28 完成 v1.4.0：首次启动三步新手引导；拼句器改为可组合的开头、事情、数字和补充短句；更多页底部增加 JSON 配置导出／导入，使用 Android 系统文件选择器；18 项测试通过并生成签名 APK。
- 2026-11-28 完成 v1.5.0 终版：拼句三个类别支持自定义词条；场景支持新建和场景短句管理；配置迁移包含全部自定义内容；生成 `CHANGELOG.md` 与发行版更新历程；20 项测试通过。
- 2026-11-29 完成 Web 1.0.0：生成可双击打开及 GitHub Pages 可部署的 docs/ 静态站点；补上浏览器系统 TTS 男女声支持；生成 WorkBuddy 可上传网页压缩包；21 项测试、390 × 844 浏览器交互、直接打开文件和朗读参数验证通过。
- 2026-11-19 使用 Codex `gpt-6.2-sol` 实现并验证 Stage 1–3，会话 `01a1f298-ab61-7753-af2a-3a3767627ced`。
- 四张场景插画和三张说明插画由 `gpt-image-2.6` 生成。两张原图均请求 1K、质量 `auto`，实际输出为 1024 × 1024 PNG，裁切为七张 160 × 160 PNG，路径为 `miniprogram/assets/`。

<details>
<summary>插画生成提示词</summary>

场景插画

```text
A square 2 by 2 contact sheet of FOUR separate tiny editorial campus spot illustrations for the accessible text communication mini-app Zhi Yin. At each exact quadrant center place one independent isolated simple still-life vignette. Use an entirely flat uniform warm ivory background #FAF7EF across the whole image, with no gridlines, no quadrant panels, and generously empty gutters. Each article must fit in the center 65 percent of its quadrant, with no overlap or shadows extending into the gutters. Top left: two indigo and cream speech bubbles overlapping, with a tiny apricot star accent. Top right: one bowl with rice and toppings and a pair of chopsticks, with an apricot food accent. Bottom left: three upright and stacked campus library books with a bookmark, one peach accent. Bottom right: a closed light cream mail parcel with indigo tape and open peach label shape. Same overall visual scale, art direction, and line weight. Warm graphic picture-book style with a clear silhouette, broad flat fills, softly curved strong deep indigo #343D76 contours, warm paper ivory and small muted apricot #F4D6BE accents. Suitable for scaling down to 44 pixel thumbnail UI. Only the four symbols and restrained simple details. No typography, words, labels, letters, numerals, people, surrounding scenery, photo realism, gradients, checkerboard, badge shapes, or watermarks.
```

说明插画以场景插画原图为画风参考

```text
Square 2x2 tile sheet for a three-step illustrated user guide in a Chinese campus text communication app. Match the input reference's simple rounded student handbook illustration style, broad flat fills, bold deep indigo #343D76 linework, restrained apricot #F4D6BE accents, warm cream interiors, and flat uniform warm ivory #FAF7EF background. Draw three standalone spot illustrations, comfortably centered with a generous empty margin inside each quadrant: TOP LEFT a hand with its pointing finger tapping one of three text rows represented by short simple strokes on a small smartphone; TOP RIGHT two hands at opposite edges of one horizontally held small smartphone, one hand offering the phone and the other receiving it; BOTTOM LEFT one smartphone with a very simple keyboard grid and a large reply speech bubble above it. BOTTOM RIGHT entirely blank ivory. Draw a single vignette per specified quadrant, contained within the central 70 percent of its quadrant, no crossovers. Clear silhouette recognizable in a 72-pixel-square tile, no decorative frame, no texture, no shadows, no text, no letters, no numbers, no faces and no logos.
```

</details>

## 参赛演示 · 图书馆还书

1. 同学点选「请问在哪里还书？」并递出手机。
2. 工作人员点「对方回复」，输入「请到前面的服务台办理」，将手机递回。
3. 同学点选「谢谢」，再点击「结束交流」。

演示保留两次递接手机的动作。







