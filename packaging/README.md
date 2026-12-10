# FPE Windows 桌面客户端

FPE 的 Windows 客户端是 **React 19 + Electron 45** 独立桌面窗口。它不调用浏览器，不显示地址栏或标签页；主进程启动本地 Node 服务，窗口加载 React 工作台。

## 构建

```powershell
npm run package:win
```

或：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File packaging/build-portable.ps1
```

## 产物

```text
release/FPE/
  FPE.exe                    Electron 桌面客户端
  resources/app.asar         React/Electron 主进程
  node.exe                   Node.js 24 本地服务
  dist/                      React 前端 + API 服务端
  skills/                    阶段技能与许可证
  data/                      SQLite、项目工作区、.secret
  logs/                      electron.log / server.log
  app.ico
  README.txt
  LICENSE                    Electron MIT
  LICENSES.chromium.html     Chromium 第三方许可证
```

## 客户端行为

- 双击 FPE.exe：启动/复用本地服务，打开独立窗口。
- 点击右上角 ×：隐藏到系统托盘，不退出、不停止服务。
- 左击托盘图标：恢复主窗口。
- 右击托盘图标：菜单中包含「打开 FPE」「在浏览器打开」「退出 FPE」。
- 「退出 FPE」才会停止由客户端启动的 Node 服务。
- 再次打开：复用 8787 上已经运行的服务。
- React 页面通过 `http://127.0.0.1:8787/` 加载，但只存在于独立窗口内。
- 外部链接交给系统浏览器，不在应用内导航。

## 数据快照

构建时调用 `packaging/snapshot-data.mjs`：

1. `VACUUM INTO` 生成无 WAL 的 fpe.db；
2. 复制 `.secret` 与 data/projects；
3. 把 projects.workspace_path 和 documents.storage_path 改写到 release 目录；
4. 校验没有旧绝对路径残留。

构建前必须停止 8787 上的服务，否则脚本会拒绝打包。

## 注意

- data/.secret 用于解密模型 Key 和运维敏感资料，必须和 data 一起备份。
- 打包目录包含当前演示数据；不要把含真实客户资料的 data 分发给他人。
- FPE.exe 依赖同目录的 node.exe、dist、skills、data 和 resources。
- Electron 包约 446 MB，主要来自 Chromium 运行时。
- 移动目录后，数据库中的绝对工作区路径可能失效；保持位置，或重新打包。
