# Yuque → Markdown Downloader (Chrome 扩展)

一个本地 Chrome 浏览器插件：在你打开语雀文档页时，输入 `book_id`，插件会调用语雀接口 `https://www.yuque.com/api/docs` 拉取文档 JSON，将返回的 `data.content`（lake 格式 HTML）转换为 Markdown，并下载 `.md` 文件。

## 功能

- 在语雀文档页点击插件
- 输入 `book_id`
- 点击「拉取并下载 Markdown」
  - 请求：`/api/docs/<docSlug>?book_id=<book_id>`
  - 解析：取 `data.content`
  - 转换：lake HTML → Markdown
  - 下载：`<title>.md`（会自动做文件名清理）
- 也支持「仅复制 Markdown 到剪贴板」

## 安装（开发者模式）

1. 打开 Chrome：`chrome://extensions`
2. 右上角开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本目录：`yuque-md-downloader-extension`

## 使用说明

1. 打开一个语雀文档页面，例如：
   - `https://www.yuque.com/lgdsunday/cbt5mq/iogi9figsygcv0x3`
2. 点击浏览器工具栏里的插件图标
3. 输入 `book_id`（例如：`41382127`）
4. 点击「拉取并下载 Markdown」

如果接口返回 401/403，通常表示文档需要登录权限：请先在浏览器里登录语雀后再试。

## 文件结构

- `manifest.json`：扩展声明（MV3）
- `popup.html` / `popup.css` / `popup.js`：插件弹窗
- `lakeToMarkdown.js`：lake HTML → Markdown 转换器（无第三方依赖）

