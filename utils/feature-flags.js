// 外卖/夜市的「可接受送至宿舍一楼大厅」保留代码但关闭；未经用户明确要求不得打开 lobbyDelivery。
// 快递代取按用户要求开放这个选项（parcelLobbyDelivery）。
// 快递退件（宿舍 → 驿站）：服务端支持 parcel_direction 字段之前保持关闭，否则跑手会把退件当成普通取件。
// 预览（preview-web）里会自动打开。接口说明见 docs/parcel-return.md。
module.exports={lobbyDelivery:false,parcelLobbyDelivery:true,parcelReturn:false};
