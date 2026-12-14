# Survey: what the server needs (2026-12-14)

A student posts a questionnaire. Another student fills it in and sends a screenshot of the finish page.
The app side is done (`utils/survey.js`, switch `tcSurveyForm` in `utils/feature-flags.js`).

## What the app sends

`POST /api/orders` with no new fields:

- `type: other`, `task_mode: online`
- `title`: `Survey · Food on campus · 6–10 questions` / `填问卷 · 校园餐饮 · 6–10 道题`
- `recipient_phone`: the student's number, so the runner can call. The form asks for it only when none is saved. Show it only to the student and to runners who took the survey
- `description`: the survey link on the first line, then the student's note (200 characters in all)
- `images`: the survey's QR code, if the student added one

The runner finishes with `photo` = the screenshot. The app does not let them finish without it.

## Needed before release

Let runners from the other campus accept online tasks. This is the same request as for Gym coupon
(`gym-coupon-expiry-server.md`): both campuses see a survey, but `CAMPUS_MISMATCH` stops the other one from taking it.

**Auto-confirm after 24 hours, not 2.** When the runner sends the screenshot, the student has 24 hours (from `completed_at`) to confirm
or report a problem; then the order confirms itself and pays the runner. Accept reports for the same 24 hours. An open report pauses it,
as for every order. A survey is a `type: other` order whose title starts with `Survey ·` or `填问卷 ·`. The app already shows this time,
so with the old 2 hours the runner would be paid earlier than the page says and the student could no longer report. For a survey for many
people, each runner's order has its own 24 hours, and the post closes when the last one is confirmed.

## One post for many people (the app is ready, switched off)

The student sets how many people they need and one budget. ¥10 for 10 people pays ¥1 to each one who finishes. The post stays open
until all 10 have finished, and each runner can take it once. Turn on `surveyPool` in `utils/feature-flags.js` when the server does all
of this. While it is off, the form has no "People needed" and a post is one answer for one runner, as before.

**The idea:** the post is a parent order. Each runner who takes it gets an order of their own, worth one share. That order goes through
the usual steps (accept, finish with a screenshot, confirm, auto-confirm, report, chat), so those routes need no change.

1. **Create.** `POST /api/orders` adds `target_count` (2 to 200) and `share_cents`; `price_cents` is the whole budget and always equals
   `target_count × share_cents`. Check this on the server. One payment covers the budget. The budget is at
   least ¥3 and each share at least 20 fen (¥0.20). The campus minimum applies to the budget, not to a share. The app rounds
   a share down to a whole fen, so the charge can be a little under ¥3: ¥3 for 7 people is 7 × ¥0.42 = ¥2.94. Please accept that.
2. **Accept.** `POST /api/orders/:id/accept` on the parent creates the runner's order and returns **that** order, with
   `parent_order_id` and `price_cents` = one share. It copies the title, description, images, campus and `task_mode`.
   Do it in one transaction, so two runners cannot take the last place. Refuse with `ALREADY_JOINED` if this runner already has an
   order from this post, also when it is finished, and with `ORDER_TAKEN` when no place is left.
3. **Places.** A place is used by every order of the post that is not cancelled, returned or refunded. When a runner gives the job
   back, or a report ends in a refund, the place opens again.
4. **Finish.** When `target_count` of the runners' orders are confirmed, the parent becomes confirmed. The parent itself pays nobody.
   Do not cancel the parent after 1 hour.
5. **Finish early.** `POST /api/orders/:id/finish` on the parent, from the student who posted it, while it is `pending`. Set
   `ended_early_at`, refund the places nobody took right away and refuse new runners with `ORDER_TAKEN`. Runners who already took it
   carry on and are paid as usual. The parent becomes confirmed when the last of them is confirmed, or at once if there is nobody to
   wait for, also when nobody took it. If a runner gives the job back after this, do not open the place again: refund it too.
   Do it in one transaction with accept. The app has no cancel button for these posts, only Finish.
6. **Return on the parent:** `target_count`, `share_cents`, `taken_count`, `done_count`, `joined_by_me` (for the signed-in runner),
   `ended_early_at` and `refund_cents`. Its status stays `pending` until it is finished, also when every place is taken.
7. **Lists.** `GET /api/orders/mine` returns the student the parent and all of its runners' orders, each with `parent_order_id`.
   The public lists return the parent only, never another runner's order, and leave out a parent that was finished early.

## Worth adding later

**Hide the link until a runner accepts.** The app does not show it in Jobs, but `description` is in the open orders list.
