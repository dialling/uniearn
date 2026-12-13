# Car pool: server work (2026-12-09)

The Car pool post page (pages/task-post, utils/carpool.js) has two choices. Both post as `task` orders; the
route, time and people count travel in the title, and the ride time is `task_due_at`.

## Take me to
A student with a car drives the poster. Any verified runner can take it. The poster offers a price from ¥2.
Nothing new is needed on the server.

## Go together (needs the server)
Students going the same way share a taxi. The user decided (2026-12-09) that Uniearn charges nothing: the
riders split the fare in person.

The client is ready but held behind `utils/feature-flags.js` `carpoolFree` (false). When it is on, the
create request for a Go together post sends:

- `price_cents: 0`, `unit_reward_cents: 0`
- `free: true`
- the title starts with `Car pool · Go together: ` / `拼车·找同路：`

The server should:

1. Accept a task with `free: true` and price 0 (today a missing price falls back to a default and the
   order is charged).
2. Skip prepay: no `/api/pay/prepay`, `payment_status` paid or not needed, so the order goes straight to the hall.
3. Pay nobody at confirmation (no settlement, no platform fee).
4. Allow `free: true` only for car pool Go together titles, so other tasks cannot be posted for free.

Then turn `carpoolFree` on. Until then the form shows Go together as Coming soon (2026-12-13, user).

## Rides between SIP and Taicang (2026-12-13, needs the server)
The user wants these rides in both campuses' Jobs. The app already loads the other campus's pending orders and
keeps the car pool posts with one end on the other campus (`utils/every-campus.js`, `utils/carpool.js`
`betweenCampuses`).

A runner accepts with `{ campus: <the runner's campus> }`, so for these rides the server should:

1. Not answer `CAMPUS_MISMATCH` on `POST /api/orders/:id/accept`. Same request as for online tasks
   (docs/gym-coupon-expiry-server.md).
2. Return the ride to its runner in `GET /api/orders/mine` and `GET /api/trips`, whichever campus is asked for.

A ride is between the campuses when the title starts with `Car pool ·` / `拼车·` and its From or To is
on the campus the order was not posted on: the campus itself (`TC campus` / `太仓校区` on a SIP order, `SIP campus` /
`园区校区` on a Taicang order), a building or gate there (`Building D, TC campus` / `太仓校区 D栋`), or a dorm there, which has no campus name:
`Building 1`-`Building 7` / `1号楼`-`7号楼` are Taicang; `Wenyuan`, `Wenxing`, `Wencui`, `Wenhui` / `文缘`, `文星`, `文萃`, `文荟`,
alone or with a building (`Wenyuan D01`), are SIP.
If this is not live at release, set `carpoolBothCampuses` to false in `utils/feature-flags.js`.
