# 服务端已上线（2026-12-19）

对应 `docs/DEVELOPER-BRIEF.md` 第 2、3 节的服务端工作，已部署到 `pararouter.cn`（`/opt/xjtlu-runner/server`，PM2 `runner`）。
改动前的文件备份在服务器上：`src/*.bak-1797667583`，数据库备份 `data/pre-services-1797667583.db`。
服务端测试：`test/new-services.test.js`（7 项，本机与服务器上都通过）。

| # | 需求 | 服务端实现 | 小程序开关 |
| --- | --- | --- | --- |
| 1 | 帮我买：确认时跑手得小票 + 跑腿费，余款退学生 | 跑手完成时的 `note` 存为 `delivery_note`；结算时按 `小票金额 ¥x` 计算，余款登记部分退款，原路退回（`payment.js`、`partial-refunds.js`） | 无单独开关 |
| 2 | 帮我取：`pickup_code` 只给发布人和跑手 | 原本就是（`serializeOrder` 的 `showRecipient`） | — |
| 3/4 | 健身券 / 洗衣 / 拼车不按 1 小时取消 | 原本按 `task_due_at` 取消；现在没有 `expires_at` 的任务返回 `expires_at_ms = task_due_at` | — |
| 5 | 健身券到订场结束才自动确认 | `services.js autoConfirmAtMs`；订单返回 `auto_confirm_at_ms` | — |
| 6 | 两个校区之间的拼车，两边都能接 | 发布时识别并写 `cross_campus=1`；接单、大厅、我的订单都按「线上任务或跨校区拼车」放行 | `carpoolBothCampuses`（开） |
| 7 | 问卷 24 小时后自动确认 | 同 5 | — |
| — | 快递：需要送达时间、易碎、可放一楼大厅 | `deliver_by`、`fragile`、`lobby_ok` 随单保存并返回 | 无 |
| — | 加价 / 「要快一点」/ 给跑手小费 | 发单 `tip_cents`（原有档位）；等待接单自定义加价（任务也可以）；接单后到结算前的小费 `tip_request_key`（`raise.js`） | `extraOffer`（开） |
| — | 拼车「找同路」免费 | `free: true` 只允许找同路标题，不收钱直接进大厅 | `carpoolFree`（开） |
| — | 问卷找多人 | 父单 + 每人子单；`/api/orders/:id/finish` 提前结束；空位原路退回（`survey-pool.js`） | `surveyPool`（开） |
| — | 帮我买第二张照片 | 完成时 `photos`（最多 2 张）存 `delivery_photos` 并返回 | `buyDoorPhoto`（开） |

## 发布时拆分

所有开关都在 `utils/feature-flags.js`。只发部分功能时，把不发的开关改回 `false` 即可，服务端兼容老版本，不用回滚。
新版夜市没有开关：不发布时要像 `83890ea` 那样把它从 `app.json` 和入口里拿掉。
