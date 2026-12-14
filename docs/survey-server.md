# Survey: what the server needs (2026-12-14)

A student posts a questionnaire. Another student fills it in and sends a screenshot of the finish page.
The app side is done (`utils/survey.js`, switch `tcSurveyForm` in `utils/feature-flags.js`).

## What the app sends

`POST /api/orders` with no new fields:

- `type: other`, `task_mode: online`
- `title`: `Survey · Food on campus · 5 min · any student` / `填问卷 · 校园餐饮 · 约 5 分钟 · 所有同学`
- `description`: the survey link on the first line, then the student's note (200 characters in all)
- `images`: the survey's QR code, if the student added one

The runner finishes with `photo` = the screenshot. The app does not let them finish without it.

## Needed before release

Let runners from the other campus accept online tasks. This is the same request as for Gym coupon
(`gym-coupon-expiry-server.md`): both campuses see a survey, but `CAMPUS_MISMATCH` stops the other one from taking it.

## Worth adding later

1. **More than one answer per post.** An order has one runner, so a post gets one answer today, and the student posts and pays
   again for each one. A survey usually needs 20 or more. The server would need a number of places on an order, one payment for all
   of them, one proof and one confirmation per runner, and a refund for the places nobody takes.
2. **One answer per runner.** Until then, the same runner can take two posts of the same survey. Please refuse a runner who has
   already finished a survey with the same title from the same student.
3. **Hide the link until a runner accepts.** The app does not show it in Jobs, but `description` is in the open orders list.
