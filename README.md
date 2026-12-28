# DSH Web Plugins

[English](README.en.md) · [MIT 许可证](LICENSE) · [下载 Release](https://github.com/timecatbit/dsh-web-plugins/releases/latest) · [更新日志](CHANGELOG.md)

DeepSeek Harness（DSH）的**源码与更新索引仓库**。三个插件可单独安装、更新和回退：Pocket UI 负责手机上的界面，Passkey Proxy 负责访问入口和登录，IM Gateway 让你在微信、飞书等聊天软件里使用 DSH。本仓库本身不用当作插件安装。

本仓库提供独立 `dsh web` 和 [DeepSeek Harness 官方桌面 App](https://www.deepseek.com/en/harness/) 的安装说明。桌面版用它自己的插件管理器安装；Safari 则用于把可访问的 DSH 网页加到主屏幕或程序坞。

| 插件 | 包名 | 作用 |
| --- | --- | --- |
| [DSH Pocket UI](https://github.com/timecatbit/dsh-pocket-ui) | `@timecatbit/dsh-pocket-ui` | 手机布局、侧栏、聊天输入和主屏幕图标 |
| [DSH Passkey Proxy](https://github.com/timecatbit/dsh-passkey-proxy) | `@timecatbit/dsh-passkey-proxy` | 局域网和 HTTPS 访问入口，密码和 Passkey 登录 |
| [DSH IM Gateway](https://github.com/timecatbit/dsh-im-gateway) | `@timecatbit/dsh-im-gateway` | 在微信、飞书、钉钉、QQ、Telegram 等聊天软件里使用 DSH |

## 这几个仓库怎么用

- **本仓库**维护 [统一插件索引](plugin-index.json)、[手机布局补丁](plugins/mobile-layout)、[代理源码](plugins/passkey-proxy/dsh-proxy)、[IM 网关源码](plugins/im-gateway)、[构建说明](BUILDING.md)和[合集发行记录](https://github.com/timecatbit/dsh-web-plugins/releases)。DSH 的「发现」从这里读取三个插件的版本；已添加过的索引地址可以继续用。
- **三个插件仓库**各自发布可直接安装的构建包、单插件使用说明和问题反馈入口。只想下载或使用其中一个插件，去对应仓库即可；不需要克隆本仓库。
- **怎么选**：网页已经能访问，只想优化手机界面，装 Pocket UI；需要局域网访问、密码或 Passkey，装 Passkey Proxy；想在聊天软件里给 agent 发消息，装 IM Gateway。需要几个就分别装几个。

<a id="测试范围"></a>

## 支持范围与已测试版本

**支持范围：DSH `0.2.1-rc.5` 及之后的所有版本。** 三个插件从 Pocket UI 0.1.16、Passkey Proxy 0.1.9、IM Gateway 0.3.4 起声明 `>=0.2.1-rc.5`，DSH 发布新版后可以直接安装和启用，不用等这里更新。插件依赖 DSH 的界面和服务接口，没测过的新版本可能出现显示或连接问题；遇到问题请到对应插件仓库提 issue，修复后发布新版。

**已测试版本**是实际装上测过的版本。你的 DSH 版本不在表里，只表示还没测过。DSH「发现」里插件卡片上的「已测 DSH …」标签也是这份列表。

| 环境 | 已测试的 DSH 版本 |
| --- | --- |
| 独立 Web 版（`dsh web`） | `0.2.1-rc.5`、`0.2.2-rc.1`、`0.2.2-rc.2`、`0.2.2-rc.3`、`0.2.2-rc.5`、`0.2.3-alpha.2`、`0.3.0-rc.1`、`0.4.0-rc.1` |
| 官方 macOS 桌面版（Apple Silicon） | `0.2.2-rc.1`（IM Gateway 未测） |
| 官方 Windows 桌面版 | `0.2.2-rc.5` |

独立 Web 版测过的系统：Ubuntu 24.04、Ubuntu 26.04、Windows 11。Windows 桌面版用的是 DeepSeek 官网的安装包，它自带 pnpm 11。

命令行版的 Node.js 版本以 DSH CLI 要求为准，官方桌面 App 自带运行环境。

<a id="安装"></a>

## 安装与更新

### 在 DSH 里安装和更新

1. 从 **DSH 左侧栏**打开「插件」。找到「实验性插件」一栏，列表里没有目标开关就点该栏右侧「更多」。DSH `0.2.1-rc.5` 的开关叫 **「自定义插件市场」**，`0.2.2-rc.1` 及之后叫 **「自定义插件索引」**。打开开关。
2. 进入「发现 → 添加索引源」，粘贴下面的地址。一个 profile 只需添加一次，三个插件共用：

   ```text
   https://raw.githubusercontent.com/timecatbit/dsh-web-plugins/main/plugin-index.json
   ```

3. 点 **DSH Pocket UI**、**DSH Passkey Proxy** 或 **DSH IM Gateway** 的卡片标题，进入「版本」选新版并安装。看到「有更新」时也走这条路径，由你确认更新。同一包名之前通过 `.tgz` 安装过，可直接覆盖，不用先卸载；从旧包名升级见[下文](#从旧包名升级)。按 DSH 提示启用插件或重启当前实例。

### 手动安装：官方桌面 App

1. 在 App 左侧点「插件 → 添加插件」；「设置 → 内置插件」是查看列表的入口。
2. 粘贴所需安装包的完整地址，一次装一个：

   ```text
   https://github.com/timecatbit/dsh-pocket-ui/releases/download/v0.2.3/timecatbit-dsh-pocket-ui-0.2.3.tgz
   https://github.com/timecatbit/dsh-passkey-proxy/releases/download/v0.2.3/timecatbit-dsh-passkey-proxy-0.2.3.tgz
   https://github.com/timecatbit/dsh-im-gateway/releases/download/v0.4.2/timecatbit-dsh-im-gateway-0.4.2.tgz
   ```

3. 也可以下载 `.tgz` 后在同一输入框填入文件的绝对路径。安装后点「立即启用」。如果 App 提示重启，完全退出后重新打开。别用系统 npm 安装的 `dsh` CLI 往 `desktop` profile 装包；它不管理桌面 App 的插件。
4. 若要让手机访问**这个桌面实例**，还要给它提供一个手机能访问的网页入口。用本仓库代理时，在桌面 App 的「设置 → Passkey Proxy」里设置账号密码，开启「允许局域网设备访问」，并在「高级」里开启「认证后自动进入 DSH」。保存后用手机打开 `http://电脑的局域网IP:代理端口`。也可给代理配置 HTTPS 后使用 Passkey。三个插件互不依赖；Pocket UI 单独安装不会开启远程入口。

### 手动安装：独立 `dsh web`

在运行 `dsh web` 的机器上安装。用与网页进程相同的系统账号和 `DSH_HOME`（默认 `~/.dsh`）；如果用了自定义网页 profile，将命令中的 `web` 换成实际名称。

从 [Release](https://github.com/timecatbit/dsh-web-plugins/releases/latest) 下载需要的 `.tgz`，进入下载目录，然后按需执行：

```bash
# 手机布局
dsh plugin --profile web add "$PWD/timecatbit-dsh-pocket-ui-0.2.3.tgz"

# Passkey 代理
dsh plugin --profile web add "$PWD/timecatbit-dsh-passkey-proxy-0.2.3.tgz"

# IM 网关
dsh plugin --profile web add "$PWD/timecatbit-dsh-im-gateway-0.4.2.tgz"
```

安装后**重启对应的 `dsh web` 进程**，再重新打开网页。只刷新页面不会挂载新装的插件。**手机布局不需要 Passkey、代理插件或域名。** 继续用原有 DSH 地址和登录方式即可；如果该网页已允许局域网访问，也可以用局域网 IP 和端口。

### 从旧包名升级

从 Pocket UI 0.2.0、Passkey Proxy 0.2.0、IM Gateway 0.4.0 起，三个插件改用本项目自己的包名：

| 插件 | 旧包名 | 新包名 |
| --- | --- | --- |
| DSH Pocket UI | `dsh-ui-mobile` | `@timecatbit/dsh-pocket-ui` |
| DSH Passkey Proxy | `@smanx/dsh-proxy` | `@timecatbit/dsh-passkey-proxy` |
| DSH IM Gateway | `dsh-im-gateway` | `@timecatbit/dsh-im-gateway` |

DSH 按包名区分插件，新版不会覆盖旧版。先移除旧包名的插件，再装新版，否则同一个插件会装两份，两个代理还会抢同一个端口。独立 `dsh web` 先停掉网页进程，移除装过的旧包（只写你装过的）：

```bash
dsh plugin --profile web remove dsh-ui-mobile @smanx/dsh-proxy dsh-im-gateway
```

然后按上面的步骤安装新版，再启动 `dsh web`。桌面 App 先在插件管理里移除旧插件，再添加新版。

- **自动保留**：Passkey Proxy 的账号密码、Passkey 和端口（`DSH_HOME` 下的 `dsh-proxy.json`、`dsh-proxy-auth.json`）；IM Gateway 的渠道配置、微信等登录状态和定时提醒（`DSH_HOME/dsh-im-gateway/`）。
- **需要重选**：Pocket UI 的主屏幕图标，在「设置 → Pocket UI」里选一次即可。也可以直接改 profile 目录里的 `cordis.patch.yml`：把 `id: dsh-ui-mobile` 改成 `id: dsh-pocket-ui`，下一行改成 `name: "@timecatbit/dsh-pocket-ui"`。

## 用 Safari 保存为网页 App

1. 用 Safari 打开手机或 Mac 能访问的 **DSH 网页地址**。已配置 Passkey 代理的，打开平时登录用的 HTTPS 地址。保存日常访问地址，避免把带 `?token=` 的启动链接加到桌面。
2. **iPhone / iPad**：点「分享」→「添加到主屏幕」，如果看到「作为网页 App 打开」，将它开启，再点「添加」。以后从主屏幕图标打开。[Apple 操作说明](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios)
3. **Mac（macOS Sonoma 14 或更新版本）**：Safari 菜单栏选「文件 → 添加到程序坞」，或点分享按钮后选「添加到程序坞」。[Apple 操作说明](https://support.apple.com/104996)

图标打开的仍是保存时的网页地址。Safari 不会安装插件，也不会修改 Electron 的 profile。布局主要在宽度小于 768 CSS 像素时生效，也适配部分触屏横屏窗口；普通桌面宽窗口看不到手机侧栏等变化。

## 配置 Passkey 代理

桌面版将代理设置和 Passkey 记录存到 `~/.dsh/profiles/desktop/`，自动跟随桌面宿主的端口。不会自动导入旧的全局代理配置。桌面版默认监听 `127.0.0.1`，也默认关闭代理代办 DSH 启动令牌校验；两项都可以在设置里按需开启。

独立 `dsh web` 保留原来的 `~/.dsh/dsh-proxy.json`、Passkey 记录和默认设置。共用同一 `DSH_HOME` 的独立网页 profile 仍共用这份配置。两种入口的默认代理端口都是 `3081`；同机同时运行时，请给它们设置不同端口。代理自己的认证始终有效。不要把未加 TLS 的入口直接暴露到公网。

1. 第一次在**服务器原来的 DSH 网页**打开「设置 → Passkey Proxy」，设置代理账号和密码。未配置时代理拒绝未登录请求。密码登录默认开启，Passkey 可选。
2. **只用局域网**：打开 `http://服务器IP:3081`（或自己的代理端口）。浏览器把账号密码交给代理，代理验证后签发登录 Cookie，再把请求转发给 DSH。HTTP 不加密，只在可信局域网使用。启用「认证后自动进入 DSH」时，代理会在认证成功后代办 DSH 自己的启动令牌校验。
3. **要用 HTTPS 或 Passkey**：把自己的 HTTPS 域名反代到代理端口。反代须保留原始 `Host`、设置 `X-Forwarded-Proto: https` 并支持 WebSocket。填写完整 HTTPS 地址，例如 `https://dsh.example.com`。反代在同机、通过 `127.0.0.1` 或 `::1` 连接时，可以不填反代 IP；留空只信任这两个地址。
4. **反代在另一台机器或用容器地址连接**：填写 DSH 实际收到的来源 IP。找不到时，先保存域名，从另一标签页打开它一次，再回到设置点「检查最近的反代来源」。核对后手动填写；检测结果不会自动加入信任列表。
5. 打开「Passkey 登录」开关，在 HTTPS 域名用密码登录一次，进入「管理 Passkey」注册并试用。最多 5 个。你可以随后关闭密码登录；关闭后，**局域网 HTTP 也不能用密码登录**。密码仍用于验证添加或移除 Passkey，但不能用于登录。系统会拒绝关闭两种方式，或在仅允许 Passkey 时移除最后一个可用凭据。

HTTPS 域名和 Passkey 开关相互独立：可以保留 HTTPS、关闭 Passkey，只用密码登录。设置 `DSH_PROXY_PASSKEY_ORIGIN` 和 `DSH_PROXY_TLS_PROXIES` 时，域名及来源地址由环境变量管理，网页上只读，登录开关仍可修改。更改域名或可信来源前，先保留或重新开启密码登录。

## 使用 IM 网关

安装并重启后，打开「设置 → IM Gateway」连接渠道。微信点「连接（扫码）」，用手机扫页面上的二维码；飞书、QQ、钉钉、企业微信可以「扫码接入机器人」；其他平台按卡片里的官方文档填写凭据。默认任何能给机器人发消息的人都能驱动你的 agent，机器人账号公开时要关掉默认放行。聊天命令、安全说明和与原版的区别见 [DSH IM Gateway](https://github.com/timecatbit/dsh-im-gateway)。

## 回退与源码

- 回退时，把上一版的可信 `.tgz` 装回同一个 profile，再重启对应的 DSH 实例。三个插件可以分别回退。
- 退回不支持登录开关的旧版代理时，旧版不会保留「仅 Passkey」策略。
- 代理设置和凭据记录、IM 网关的渠道凭据（`dsh-im-gateway/` 目录）保存在各自部署的 DSH 数据目录。备份时妥善保管；不要把数据文件或服务配置提交到仓库。
- [代理源码](plugins/passkey-proxy) · [手机布局构建补丁](plugins/mobile-layout) · [IM 网关源码](plugins/im-gateway) · [构建说明](BUILDING.md)

## 许可证与致谢

本仓库和三个插件仓库均采用 [MIT 许可证](LICENSE)。代理基于 [smanx/dsh-proxy](https://github.com/smanx/dsh-proxy) 0.1.7；手机布局基于 [jasondu/dsh-ui-mobile](https://github.com/jasondu/dsh-ui-mobile) 0.1.8；IM 网关基于 [zhuiyueya/dsh-im-gateway](https://github.com/zhuiyueya/dsh-im-gateway) 0.3.3。三个安装包保留各自的上游版权声明；代理另附[第三方依赖许可证](plugins/passkey-proxy/THIRD-PARTY-NOTICES.md)。
