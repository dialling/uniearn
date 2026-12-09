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

Then turn `carpoolFree` on.
