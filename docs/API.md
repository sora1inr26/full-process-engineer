# FPE API

所有 API 前缀为 /api。除 /health、/bootstrap、/events/stream 外，请求都需要请求头：

~~~http
x-fpe-role: admin | pm | dev | tester | deployer | runner
~~~

缺省视为 admin。错误统一返回：

~~~json
{
  "error": {
    "code": "forbidden",
    "message": "该操作需要角色：pm。当前角色为 dev。",
    "details": null
  }
}
~~~

## 系统

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | /health | 健康检查、队列状态 |
| GET | /bootstrap | 角色、阶段、模型角色元数据 |
| GET | /dashboard | 总览统计、项目摘要、动态、经验 |
| GET | /events/stream | SSE 事件流 |

## 项目与材料

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| GET | /projects | 任意 | 项目摘要列表 |
| POST | /projects | pm/dev/admin | 新建项目 |
| GET | /projects/:id | 任意 | 项目完整详情（含产物、任务、审核、模型路由） |
| PATCH | /projects/:id | pm/admin | 更新项目设置 |
| DELETE | /projects/:id | 仅 admin | 永久删除项目、数据库记录与工作区（有任务/测试/部署时拒绝） |
| POST | /projects/:id/archive | pm/admin | 归档 |
| POST | /projects/:id/complete | pm/admin | 标记完成 |
| POST | /projects/:id/documents | pm/dev/admin | 上传材料（multipart，字段 file） |
| DELETE | /projects/:id/documents/:docId | pm/admin | 删除材料 |
| GET | /projects/:id/documents/:docId/download | 任意 | 下载材料 |
| GET | /projects/:id/requirements.md | 任意 | 下载最终需求基线 Requirements.md |

## 需求

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | /projects/:id/requirements/generate | pm/admin | M1 → M2 生成，body: {feedback?, documentIds?} |
| POST | /projects/:id/requirements/review | pm/admin | body: {decision, feedback} |
| POST | /projects/:id/requirements/reopen | pm/admin | 重新打开审核 |

## 开发

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | /projects/:id/development/plan | dev/admin | 生成计划，body: {feedback?} |
| POST | /projects/:id/development/plan/review | dev/admin | body: {decision, feedback} |
| POST | /projects/:id/development/generate | dev/admin | 生成代码，body: {notes?} |
| POST | /projects/:id/development/audit | dev/admin | 重试完成度审计 |
| POST | /projects/:id/development/submit | dev/admin | DEV 验收并提交测试，body: {feedback?, command?} |

## 测试

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | /projects/:id/testing/cases/generate | tester/admin | 重新生成用例，body: {feedback?} |
| POST | /projects/:id/testing/cases/review | tester/admin | body: {decision, feedback} |
| POST | /projects/:id/testing/run | tester/admin | 执行测试，body: {command?} |
| POST | /projects/:id/testing/manual-fail | tester/admin | 人工判定不通过，body: {reason, severity?} |
| POST | /projects/:id/testing/defects/:defectId/fix | dev/admin | 自动修复 |
| POST | /projects/:id/testing/defects/:defectId/close | tester/admin | 关闭缺陷 |

## 部署

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | /projects/:id/deployment/plan | deployer/admin | 生成计划 |
| POST | /projects/:id/deployment/plan/review | deployer/admin | body: {decision, feedback} |
| POST | /projects/:id/deployment/execute | deployer/admin | body: {command?, url?} |
| POST | /projects/:id/deployment/verify | deployer/admin | body: {manual?, note?} |

## 运维

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | /projects/:id/operations/requests | runner/admin | body: {title, description, priority} |
| POST | /projects/:id/operations/requests/:requestId/plan | runner/admin | 生成计划 |
| POST | /projects/:id/operations/requests/:requestId/review | runner/admin | body: {decision, feedback} |
| PATCH | /projects/:id/operations/requests/:requestId/tasks/:taskId | runner/admin | body: {done} |
| POST | /projects/:id/operations/requests/:requestId/check | runner/admin | 健康巡检 |
| GET | /projects/:id/operations/assets | runner/admin | 配置项与文档列表（默认脱敏） |
| POST | /projects/:id/operations/assets/config | runner/admin | 新增配置项，body 见下 |
| POST | /projects/:id/operations/assets/document | runner/admin | 上传运维文档（multipart，≤5 MB） |
| PATCH | /projects/:id/operations/assets/:assetId | runner/admin | 更新配置项/元数据 |
| DELETE | /projects/:id/operations/assets/:assetId | runner/admin | 删除运维资料 |
| GET | /projects/:id/operations/assets/:assetId/reveal | runner/admin | 解密查看配置值/文档文本，并写审计事件 |
| GET | /projects/:id/operations/assets/:assetId/download | runner/admin | 下载运维文档 |
| POST | /projects/:id/operations/advice | runner/admin | 运维助手，body: {question, allowSecrets?} |
| PATCH | /projects/:id/maintenance | pm/runner/admin | 维护周期，body: {mode: long_term/until, endDate?, note?} |
| POST | /projects/:id/operations/reminders | pm/runner/admin | 新增到期倒计时，body: {title, category, dueDate, notes?} |
| PATCH | /projects/:id/operations/reminders/:reminderId | pm/runner/admin | 完成/重新打开，body: {done} |
| DELETE | /projects/:id/operations/reminders/:reminderId | pm/runner/admin | 删除倒计时 |
| POST | /projects/:id/operations/automate | runner/admin | 执行自动化命令，body: {command, configIds[], requestId?} |

配置项 body：

~~~json
{
  "name": "Azure 生产订阅",
  "category": "azure",
  "environment": "production",
  "envName": "AZURE_SUBSCRIPTION_ID",
  "value": "...",
  "isSecret": true,
  "notes": "轮换说明"
}
~~~

自动化命令使用选中配置的 envName 注入环境变量，命令本身不包含密钥。运行记录在 project.opsRuns 中。

## 变更

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | /projects/:id/change-requests | 任意 | body: {title, description, priority} |
| POST | /projects/:id/change-requests/:changeId/analyze | pm/admin | 影响分析 |
| POST | /projects/:id/change-requests/:changeId/review | pm/admin | body: {decision, feedback} |

## 经验

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| GET | /knowledge?q= | 任意 | 搜索经验 |
| POST | /knowledge | pm/dev/admin | 手动沉淀 |
| POST | /projects/:id/retro | pm/dev/admin | 生成项目复盘 |

## 工作区

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| GET | /projects/:id/workspace | 任意 | 文件树 |
| GET | /projects/:id/workspace/file?path= | 任意 | 读取文件 |
| PUT | /projects/:id/workspace/file | dev/admin | 保存文件，body: {path, content} |

## 模型与设置

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| GET | /settings | 任意 | 全局路由、技能目录、版本 |
| PUT | /settings | pm/dev/admin | 保存全局路由 |
| GET | /projects/:id/settings/models | pm/admin | 项目级有效路由 |
| PUT | /projects/:id/settings/models | pm/admin | 项目级覆盖（支持部分角色） |
| POST | /settings/test | 对应权限 | body: {role, projectId?} |

项目级覆盖 body：

~~~json
{
  "modelRoutes": {
    "coder": {
      "inherit": false,
      "provider": "openai",
      "model": "gpt-4.1",
      "baseUrl": "https://api.openai.com/v1",
      "temperature": 0.2,
      "apiKey": "..."
    },
    "tester": { "inherit": true }
  }
}
~~~

只提交要修改的角色即可；inherit: true 会删除该项目覆盖。

## 任务

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | /runs/:runId | 查询单个模型任务 |
