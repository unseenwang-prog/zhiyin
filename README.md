# 织音 · 网页体验版

织音是一款面向校园面对面交流的大字沟通应用，服务聋人、听障人士及不便口语表达者，也方便校园窗口工作人员回应。

本仓库包含可直接运行的网页版和 Android 1.5.0 安装包。网页版复用当前产品的完整功能：写一句、拼句、场景、办事流程、收藏、自定义场景、自定义拼句词条、对话回复、全屏展示、系统朗读、配置导出导入和首次引导。

## 在线体验

[https://unseenwang-prog.github.io/zhiyin/](https://unseenwang-prog.github.io/zhiyin/)

## 直接体验

打开 `docs/index.html` 即可本地体验。

也可以在本目录运行：

```powershell
python -m http.server 8080 --directory docs
```

然后访问 `http://127.0.0.1:8080/`。建议使用新版 Chrome、Edge 或 Safari。

## 上传到 WorkBuddy 等资料库

上传 `dist/织音-网页体验版.zip` 即可。压缩包根目录已经包含 `index.html`、脚本、样式和插画资源，无需安装依赖或连接数据库。

如果平台需要选择网站入口，请选择 `index.html`。

## 部署到 GitHub Pages

仓库已包含 `.github/workflows/pages.yml`，会发布 `docs` 目录。

1. 将本项目上传到一个 GitHub 仓库。
2. 打开仓库的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 中选择 **GitHub Actions**。
4. 打开 **Actions**，运行或等待 `Deploy Zhiyin Web` 完成。
5. 在 Pages 页面获取公开体验链接。

也可以不使用自动流程：在 Pages 中选择 **Deploy from a branch**，分支选 `main`，目录选 `/docs`。

## 网页能力说明

- 数据保存在当前浏览器的 `localStorage`，换浏览器或清除网站数据后不会保留。
- 配置可在「更多」页面导出和导入；导出文件包含收藏、自建短语、场景、拼句词条和显示设置。
- 朗读调用浏览器的系统语音。系统未安装中文语音时，实际音色和可用性会因设备而异；男／女声会优先匹配对应中文音色，并使用音调校正作兜底。
- 页面不需要服务器接口，词库和插画随静态站点一起提供；首次打开或刷新页面时仍需要能够访问站点。
- Android APK：`docs/assets/zhiyin-1.5.0-android.apk`。

## 重新生成网页

修改 `app/web/` 或 `miniprogram/` 后运行：

```powershell
node --test tests/index.test.js
node app/build-web.js docs
```

构建会生成或更新 `docs/index.html`、`docs/app.js`、`docs/bundle.js`、`docs/style.css` 和插画资源。