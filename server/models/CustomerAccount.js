const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  customer: {type:mongoose.Schema.Types.ObjectId, ref:"Customer", required:true, unique:true},
  code: {type:String, required:true, unique:true},
  passwordHash: String,
  setupHash: String,
  setupUntil: Date,
  sessionHash: {type:String,index:true},
  sessionUntil: Date,
  wishlist: [{type:mongoose.Schema.Types.ObjectId,ref:"Product"}]
}, {timestamps:true});
module.exports = mongoose.model("CustomerAccount",schema);
