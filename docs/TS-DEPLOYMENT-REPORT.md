# TypeScript 版本部署验证

日期：2026-12-03，Asia/Shanghai。

目标：现有 `http://127.0.0.1:3082/`，容器 `dsh-superagent-prototype-superagent-1`。

已将 TS 编译包安装到现有 superagent profile，运行入口改为 `lib/index.js`。宿主前端资源已更新，宿主 `pnpm typecheck`、`pnpm build` 均通过。主容器及现有 loopback-forwarder 均已重启。

## 接口验证

| 检查 | 实际结果 |
| --- | --- |
| 错误密钥 | 401 unauthorized |
| 接收条件不匹配 | 202 filtered / receive_conditions |
| 映射字段类型错误 | 400 invalid_field_type:message |
| 正常请求 | 202 queued |
| 认证查询回执 | 200 stored，attempts=0 |
| 测试来源清理 | 已移除临时来源 |
| 原配置保留 | 所有来源 value、策略及评估配置与部署前快照一致 |

验证事件 ID：`38d1b512-4893-4ab8-ac15-93e8b65af4a1`。测试未授权自动发送者，未要求模型执行业务任务。

## 页面验证

实际浏览器刷新 3082 后，Webhook 来源卡片、认证字段、事件接收条件、JSON 字段映射正常显示；添加来源后出现未保存草稿，放弃修改可移除草稿。评估页 openlist 标签、上传文件事件、AND 条件组合及准入选择正常显示，布局无明显异常。

## 部署与回滚文件

容器内安装包：`/home/node/.dsh/plugin-packages/dsh-superagent-webhook-bridge-1.1.10-ts-20261203.tgz`。

容器内备份目录：`/home/node/.dsh/plugin-packages/ts-migration-backup-20261203/`，包含旧插件、宿主 UI 和构建、profile 清单与 lockfile、部署前设置快照和接口验证结果。设置快照仅存于容器内，包含私密配置。

本次更新作用于当前运行容器及其 profile 卷；未修改原 Docker 镜像或 compose 配置。重新创建容器时需将宿主前端更新纳入新镜像。
