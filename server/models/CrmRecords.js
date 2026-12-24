const mongoose = require("mongoose");
const { Schema } = mongoose;
const ref = { type: Schema.Types.ObjectId, ref: "Customer", required: true };
const text = (maxlength, required = false) => ({ type: String, trim: true, maxlength, required, default: required ? undefined : "" });
const date = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ };
const points = { type: Number, required: true, min: 0, max: 1000000000, validate: Number.isSafeInteger };
const options = { timestamps: true };
const referral = new Schema({
  referrerId: ref, referredId: ref, date, status: {type: String, enum: ["Pending", "Converted", "Rewarded", "Rejected"], required:true},
  points, notes: text(2000)
}, options);
referral.index({referrerId:1,referredId:1},{unique:true});
const reward = new Schema({
  customerId: ref, date, type: {type:String, enum:["Earned","Redeemed","Adjustment"],required:true},
  points: {...points,min:1}, reason:text(300,true), reference:text(150), notes:text(2000)
}, options);
reward.index({customerId:1,date:1});
const membership = new Schema({
  customerId: {...ref, unique:true}, plan:{type:String,enum:["Silver","Gold Elite","Diamond Privilege"],required:true},
  startDate:date, expiryDate:date, status:{type:String, enum:["Active","Suspended","Expired"],required:true},
  benefits:text(1000)
}, options);
const notification = new Schema({
  title:text(150,true), message:text(2500,true), category:{type:String,enum:["Membership","Follow-up","Rewards","Invoice","Referral","System"],required:true},
  priority:{type:String,enum:["Low","Medium","High"],default:"Medium"}, customer:text(150),
  read:{type:Boolean,default:false}
}, options);
module.exports = {
  Referral: mongoose.model("Referral",referral), Reward: mongoose.model("Reward",reward),
  Membership: mongoose.model("Membership",membership), Notification: mongoose.model("Notification",notification)
};
