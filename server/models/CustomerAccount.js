const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  customer: {type:mongoose.Schema.Types.ObjectId, ref:"Customer", required:true, unique:true},
  code: {type:String, required:true, unique:true},
  mobile: {type:String,unique:true,sparse:true,match:/^[6-9][0-9]{9}$/},
  pending: {name:String,email:String},
  passwordHash: String,
  verifiedAt: Date,
  verifiedBy: {type:mongoose.Schema.Types.ObjectId,ref:"User"},
  setupHash: String, // legacy fields removed on approval or reset
  setupUntil: Date,
  sessionHash: {type:String,index:true},
  sessionUntil: Date,
  wishlist: [{type:mongoose.Schema.Types.ObjectId,ref:"Product"}]
}, {timestamps:true});
module.exports = mongoose.model("CustomerAccount",schema);
