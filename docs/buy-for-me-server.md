# Buy for me: second finishing photo (server task)

2026-12-10 (user): a Buy for me runner finishes with **two** photos, the receipt (proves the money) and the bag at the
student's door (proves the delivery). The app side is built and held behind `buyDoorPhoto:false` in
`utils/feature-flags.js` until the server below is live.

## What the app sends

`POST /api/orders/:id/status`

```json
{ "status": "completed", "photo": "<receipt url>", "photos": ["<receipt url>", "<door url>"], "note": "Receipt total ¥12.00" }
```

- `photo` stays the receipt, so older app versions and the current server keep working.
- `photos` is sent only when there are two, in this order: `[receipt, door]`.

## What the server needs to do

1. On `status: completed`, accept an optional `photos` array (at most 2 uploaded proof URLs) and store it, for example
   in a `delivery_photos` JSON column. Keep `delivery_photo` = `photo` as today.
2. Return it on the order as `delivery_photos: [...]` (an empty array when there are none) to the poster and the runner.
3. Optional: require two photos when the order title starts with `Buy for me · ` / `帮我买 · `.

Then set `buyDoorPhoto:true`.

## Still open, also server side

The receipt refund is shown but not paid: on confirm the student sees "¥x back to you", but the server still pays the
runner the full amount held. It should pay the runner receipt total + fee and refund the rest (see utils/buy-for-me.js).

# Buy for me: Already ordered (2026-12-13, check on the real server)

The student ordered and paid in the shop's app; the runner only picks it up. `POST /api/orders` sends `type: "other"` with
`pickup_code` (up to 20 characters) and a `title` that starts with `Pick up for me · ` / `帮我取 · ` and ends in `· already ordered` / `· 已下单`. The price is only the runner fee.

The server needs to keep `pickup_code` on `type: "other"` orders and return it only to the publisher and the runner who
took the order, as it does for parcels. It must not appear in the open orders list.
