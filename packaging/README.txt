FPE · Full Process Engineer
==========================

双击 FPE.exe 打开 React 桌面客户端。

客户端会：
  - 启动本地服务 http://127.0.0.1:8787
  - 在独立 Electron 窗口中加载 React 工作台
  - 不打开浏览器，没有地址栏或标签页
  - 点击右上角 × 隐藏到托盘，不退出
  - 左击托盘图标恢复窗口；右击托盘图标选择“退出 FPE”才真正退出
  - 真正退出时才停止由它启动的本地服务
  - 再次打开时复用已运行的服务

目录说明：
  FPE.exe                    Electron 桌面客户端
  resources/app.asar         Electron 主进程
  node.exe                   Node.js 24 运行时
  dist/                      React 与服务端构建产物
  skills/                    阶段专家技能与许可证
  data/                      SQLite、项目工作区、加密密钥
  logs/                      electron.log / server.log
  LICENSE                    Electron MIT
  LICENSES.chromium.html     Chromium 第三方许可证

数据备份：
  关闭客户端后备份整个 data/ 目录。

注意：
  当前为本地单操作者应用；角色头不是登录认证。
  data/.secret 用于解密模型 Key 和运维敏感资料，请和 data/ 一起备份。
  请保持整个目录结构，不要只复制 FPE.exe。
  移动目录后，旧项目数据库中的绝对工作区路径会失效；请保持目录位置，或重新打包。
