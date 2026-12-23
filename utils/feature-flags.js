// 外卖/夜市的「可接受送至宿舍一楼大厅」保留代码但关闭；未经用户明确要求不得打开 lobbyDelivery。
// 快递代取按用户要求开放这个选项（parcelLobbyDelivery）。
// 2026-12-06: Taicang Jobs page service grid (utils/campus-services.js). Set false to go back to the old Jobs page.
// 2026-12-06: tcBanner = banner space at the top of the Taicang Jobs page. Set false to hide it.
// 2026-12-06: tcCompactDone = Done tab on Taicang as one-line rows by day, 50 at a time. Set false for the full Done cards.
// 2026-12-06: tcNoFilter = no Filter button on Taicang Jobs; the type chips (All/Takeaway/Parcels/Any task) stay. Set false to bring Filter back.
// 2026-12-06: tcTrashForm = Trash run post page asks only building + room (door plate), optional photo and note; no Offline/Online. Set false for the plain task form.
// 2026-12-07: tcLaundryForm = Laundry post page asks Wash / Dry and the dorm room door (utils/laundry.js). Set false for the plain task form.
// 2026-12-06: tcGymForm = Gym coupon post page asks sports centre first, then sport, day and time (utils/gym-coupon.js). Set false for the plain task form.
// 2026-12-09 (user): carpoolFree = Car pool · Go together posts for free (¥0, no payment). Keep false until the server accepts it (docs/carpool-server.md).
// 2026-12-10 (user): buyDoorPhoto = Buy for me finishes with two photos, the receipt and the bag at the door. Keep false until the server keeps two photos (docs/buy-for-me-server.md).
// 2026-12-13 (user): carpoolBothCampuses = rides between SIP and Taicang show in both campuses' Jobs. The server must let a runner from the other campus take them (docs/carpool-server.md); set false if it does not yet.
// 2026-12-13: extraOffer = "Add to your offer" on a waiting order, "Need it faster?" on the parcel form and the runner tip on a task. The server has no endpoint for them yet (docs/parcel-server.md): the buttons ended in an error, and the parcel form showed a total that was never charged. Set true once it does.
// 2026-12-14 (user): tcSurveyForm = Survey, a Taicang service: another student fills in your questionnaire (utils/survey.js). Set false for the plain task form.
// 2026-12-14 (user): surveyPool = one survey post for many people, with one budget split between them. Needs the server (docs/survey-server.md);
// until then a survey post is one answer for one runner. The browser preview turns it on by itself.// 快递退件（宿舍 → 驿站）：服务端已支持 parcel_direction 字段，现已开启。接口说明见 docs/parcel-return.md。
// 2026-12-23 (user): sipServiceGrid = the same Jobs page on SIP (service grid, banner, compact Done) with takeaway, parcels, night market, gym coupon and shopping. Set false for the old SIP Jobs page.
// 2026-12-19: the server now supports all of them (pararouter.cn, src/services.js, survey-pool.js, partial-refunds.js, raise.js tips):
// surveyPool, extraOffer, buyDoorPhoto and carpoolFree are on; carpoolBothCampuses stays on. Split per feature at release time.
module.exports={sipServiceGrid:true,tcSurveyForm:true,surveyPool:true,extraOffer:true,carpoolBothCampuses:true,buyDoorPhoto:true,carpoolFree:true,lobbyDelivery:false,parcelLobbyDelivery:true,tcServiceGrid:true,tcBanner:true,tcCompactDone:true,tcNoFilter:true,tcTrashForm:true,tcGymForm:true,tcLaundryForm:true,parcelReturn:true};
