# Developer brief: new Taicang design

14 December 2026 · branch `ui-design`

The new Taicang pages are finished on the app side. Before they can go live, someone needs to merge this branch with
`main`, add the missing server support, and test with real payments. Please do not release the branch as it is.

**What is new:** the service grid on Jobs, and the post pages for Trash run, Laundry, Gym coupon, Shopping (Buy for me and
Pick up for me), Car pool and Survey, plus Yuni's first-time tips for them.

**What was tested:** all ten Taicang order types went from post to confirmed in the browser preview, which uses a
simulated server. Real payment, refunds and accepting on pararouter.cn were not tested.

## 1. Merge with `main`

`ui-design` does not have the newest 19 commits on `main` (up to `b63d15f`), and 19 files conflict. Merge `main` into
`ui-design` first, fix the conflicts there, then open the pull request.

- Keep both sides. Main has the parcel return, wallet, takeaway and floor fixes; this branch has the new design.
- `utils/feature-flags.js`: keep every switch from both branches, including `parcelReturn:true`.
- `utils/xp-orders.js`: both branches have the Extra large fix (`oversized` / `xlarge`). Keep it once.
- Parcel note: this branch sends `description` for every parcel. Main sends it only for returns, so the note on a normal
  parcel is lost. Keep this branch's version.

Conflicts are in: `pages/create`, `pages/jobs`, `pages/request`, `pages/requests`, `pages/route-edit`, `pages/takeaway`,
`pages/trip`, `utils/feature-flags.js`, `utils/order-copy.js`, `utils/public-order.js`, `utils/runner-trip-card.js`,
`utils/workflow.js`, `utils/xp-orders.js` and `tests/task-and-wallet-fixes.test.js`.

## 2. Server work needed before release

The server code was not checked for this brief. If something below already works, just confirm it.

| # | What the server must do | Why | Details |
| --- | --- | --- | --- |
| 1 | **Buy for me:** on confirm, pay the runner the receipt total plus the fee, and refund the rest to the student | The app tells the student unspent money comes back, but the server pays the runner the full amount | `buy-for-me-server.md` |
| 2 | **Pick up for me:** keep `pickup_code` on `type: other` orders, and show it only to the student and their runner | The runner needs the number; it must never appear in the open orders list | `buy-for-me-server.md` |
| 3 | **Gym coupon and Laundry:** do not cancel after 1 hour. If nobody accepts by `task_due_at`, cancel and refund in full | Students book for later days | `gym-coupon-expiry-server.md`, `laundry-server.md` |
| 4 | **Car pool:** use the same rule as 3 | A ride can be posted up to 6 days ahead | New request, not in the other files |
| 5 | **Gym coupon:** auto-confirm when the booked session ends, not 2 hours after the QR code is sent | The student can only check the booking when they arrive | `gym-coupon-expiry-server.md` |
| 6 | **Both campuses:** let runners from the other campus accept online tasks and rides between SIP and Taicang, and return those orders in their lists | Both campuses see these jobs; a `CAMPUS_MISMATCH` error would stop them accepting | `carpool-server.md`, `gym-coupon-expiry-server.md`, `survey-server.md` |
| 7 | **Survey:** accept an order with an empty `recipient_phone` | The survey page no longer asks for a phone number; if the server refuses it, nobody can post a survey | `survey-server.md` |
| 8 | **Survey:** auto-confirm 24 hours after the screenshot is sent, not 2, and accept reports until then | The app shows 24 hours to both students | `survey-server.md` |

## 3. Server work that can come later

These are hidden, or simply missing for the runner, until the server supports them.

| What the server must do | In the app now | Details |
| --- | --- | --- |
| **Parcels:** save and return the needed-by time, fragile, and "ground-floor lobby is fine" | Students can choose them, but runners never see them. This also affects SIP and `main` | `parcel-server.md` |
| **Extra offers:** raise an offer, add extra when posting a parcel, tip a runner | Hidden | `parcel-server.md` |
| **Go together:** accept free ¥0 car pools with no payment | Shown as Coming soon | `carpool-server.md` |
| **Survey for many people:** one budget split equally, each runner once, open until the target is reached | The people and budget part of the form is hidden; one post gets one answer | `survey-server.md` |
| **Buy for me:** accept a second photo, of the bag at the door | Only the receipt photo is asked for | `buy-for-me-server.md` |

## 4. Switches

All are in `utils/feature-flags.js`.

| Switch | Now | What to do |
| --- | --- | --- |
| `carpoolBothCampuses` | on | Turn **off** if item 6 is not ready at release |
| `extraOffer` | off | Turn on when all three extra offers work |
| `carpoolFree` | off | Turn on when free car pools work |
| `surveyPool` | off | Turn on when surveys for many people work |
| `buyDoorPhoto` | off | Turn on when the server keeps two photos |
| `tcSurveyForm` | on | Turning it off gives Survey the plain task form |
| `tcServiceGrid` | on | Turning it off brings back the old Taicang Jobs page, without the new services |

There is no separate switch for Shopping. If items 1 and 2 are not ready, hide the Shopping tile or wait to release.

## 5. Check the app size

Run `npm run size`. The main package is 2.07 MiB of source on this branch and 1.80 MiB on `main`. WeChat's limit is 2 MB
after it compiles the code, so check the real size in WeChat DevTools after the merge. If it is too big, move pages into
subpackages.

Two tests fail on this branch, and both also fail on `main`: `upload-package` (the project's own 1.8 MiB size limit) and
`yuni-stage` (a sound test).

## 6. Test before release

Use the trial version on a real phone, with small real payments, on a student and a runner account.

- [ ] Post, accept, finish and confirm each of the ten Taicang order types
- [ ] Survey for many people (after `surveyPool` is on): two runners take it, neither can take it twice, each gets one share, and it closes at the target
- [ ] Survey: the runner can copy the link and open the QR code on a real phone
- [ ] Buy for me: spend less than the limit, then check the runner's pay and the student's refund
- [ ] Pick up for me: the number is hidden before a runner accepts, and visible to them after
- [ ] Gym coupon, Laundry and Car pool for tomorrow: still open after 1 hour
- [ ] An order nobody accepts: cancelled and refunded in full
- [ ] A ride from Taicang to SIP, accepted by a SIP runner, and one the other way
- [ ] Parcels: the runner sees the note, and Extra large stays Extra large
- [ ] SIP: post and finish a takeaway and a parcel, because some shared pages changed
- [ ] Everything above in both Chinese and English

## Questions for the team

1. What does the server charge for a **small parcel in Taicang**? The form says ¥2. Recent completed SIP
   orders were almost all ¥3, and there were no Taicang parcels to compare.
2. Is it OK to use the **shop logos** in Shopping? They are trademarks.
3. What are the **SIP teaching building names**? Car pool only lists the three SIP gates for now.

To click through the design without WeChat, run `npm run preview` and open http://127.0.0.1:4180.

The simulated server in this branch is an older version than the one used for testing, so the preview is good for checking
the design, not the order rules. Campus separation, booking times, rides between campuses and problem reports may behave
differently there. Use the real server for those.
