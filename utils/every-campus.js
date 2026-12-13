// Orders both campuses see and can take, whichever campus they were posted on:
// - online tasks (2026-12-07, user): they can be done from anywhere
// - car pool rides between SIP and Taicang (2026-12-13, user): a driver from either campus can take them
// Used by the Jobs hall, its details, My orders and the red dot, so a job taken on the other campus stays visible.
module.exports = r => !!r && r.category === 'task' && (r.taskMode === 'online' || require('./carpool').betweenCampuses(r));
