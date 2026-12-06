# 健身券帮订场：到订场时间才自动取消（后端改动说明）

2026-12-07 · 写给后端（`xjtlu-run-no-run/server/`）

## 用户要求

健身券帮订场的单**不要 1 小时无人接单自动取消**；只有**过了要订的场次时间**还没人接，才自动取消并全额退款。

## 这种单长什么样

- `type = other`（任务），标题以 `Gym coupon · ` 或 `健身券 · ` 开头，例如
  `Gym coupon · Badminton · SIP · Fri 11 Dec 16:00–17:00`。
- `task_due_at` = 第一个场次的开始时间（毫秒），小程序发单时已经带上。它是完整的日期 + 时间，不是只有钟点：
  订 12月11日 16:00 的单，12月7日 17:00 不会取消，到 12月11日 16:00 才取消。

## 想要的处理

1. 发单时不给这种单 1 小时的到期时间（不进 `TIMED_TYPES` 那套计时）。
2. 到期时间 = `task_due_at`：
   - 订单返回 `expires_at_ms = task_due_at`（小程序 `toRequest` 读它作为 `closesAt`）；
   - 到了 `task_due_at` 订单还是 `pending` → 自动取消、全额退款，原因用现有的 `超时无人接单`。
3. **一定要退款**（用户 2026-12-07 特别强调）：走和现在「超时无人接单」一样的退款流程：
   - 通过微信支付原路退回学生**实际付的钱**（`pay_amount_cents`，含后来加价的部分；用了优惠券就是折后金额）；
   - 用了平台优惠券的，把券退回给学生（现有超时取消怎么退券就怎么退）；
   - 订单 `status = cancelled`、`cancel_reason = 超时无人接单`，`payment_status` 先 `refunding`，微信退款成功后 `refunded`，并写 `refunded_at`；
   - 退款失败要能重试（和现有超时退款一致），不能停在「已取消但没退钱」。
4. 已被接单的不受影响（跑手完成或取消走原流程）。

小程序收到 `cancelled` + `payment_status = refunded` 会显示「已退款」和退款金额，
原因显示「超时无人接单，已自动取消」（`utils/xp-orders.js`、`utils/customer-cancel-reasons.js`，`tests/xp-expiry-refund.test.js` 已覆盖）。

> 以后最好给任务加一个正式的 `service` 字段（如 `gym`），不用再靠标题判断。

## 两个校区都能看到、都能接（用户 2026-12-07 要求）

订场是在西浦 App 线上完成的，所以健身券单现在以 `task_mode = online` 发出。
小程序大厅会多拉一次另一个校区的 `GET /api/orders?status=pending&campus=<另一校区>`，只留线上任务。
服务端请确认：**另一个校区的跑手接线上任务（`POST /api/orders/:id/accept`）不会因为校区不同被拒绝。**
小程序接单时带 `{ campus: 跑手当前校区 }`；预览里的模拟服务端对不同校区返回 `CAMPUS_MISMATCH`，所以现在另一个校区能看到但接不了。
请对 `task_mode = online` 的任务跳过这个校区检查（2026-12-07 走查发现）。

## 小程序这边（已改，分支 ui-design）

- 接单大厅：过了订场时间的健身券单不再显示（`utils/gym-coupon.js` `past()`）。
- 「我的订单」卡片和任务页：写「保留到订场时间 12月11日 周五 16:00」；
  服务端返回 `expires_at_ms` 后再加上「到时无人接单将自动取消并全额退款」。
- 服务端如果仍给 1 小时到期（`expires_at_ms` 早于 `task_due_at`），小程序照常显示服务端的时间，不会假装能保留到订场时间。
