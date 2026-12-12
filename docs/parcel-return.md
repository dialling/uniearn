# 快递退件（宿舍 → 驿站）· 后端接口说明

前端已完成，但 `utils/feature-flags.js` 的 `parcelReturn` 保持 `false`，等后端支持下面的字段后再打开。
在此之前打开会出问题：服务端会丢掉方向，跑手看到的是普通取件，会跑错方向。

## 需要后端做的

1. `orders` 表新增 `parcel_direction`，取值 `pickup`（默认）或 `return`，只对 `type = express` 有效。
2. `POST /api/orders` 接收 `parcel_direction`。退件时其他字段含义不变：
   - `pickup_location` 仍是驿站（退件时是终点）
   - `delivery_location` / `area` / `floor` / `dorm_type` 仍是宿舍（退件时是起点）
   - `pickup_code` 是退件码，可以为空（用户可能只上传截图到 `images`）
   这样房间号隐藏、性别限制、高楼层加价等现有规则都不用改。
3. 所有返回订单的接口都带上 `parcel_direction`：大厅列表、我的订单、单个订单、行程内的订单。
4. 退件不能加入顺路行程（行程是驿站 → 宿舍）：`parcel_direction = return` 且带 `trip_id` 时应拒绝。
5. 服务端生成的通知文案如写了「送到宿舍」，退件时应改为「送到驿站」。

## 上线步骤

后端部署后，用真实接口发一单退件，确认返回里有 `parcel_direction: "return"`，再把 `parcelReturn` 改为 `true`。
