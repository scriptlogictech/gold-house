
const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  login,
  logout,
  getMe,
} = require("../controllers/authController");

const { authMiddleware } = require("../middleware/authMiddleware");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again later.",
  },
});

router.post("/login", loginLimiter, login);
router.post("/logout", logout);
router.get("/me", authMiddleware, getMe);

router.get("/session",(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(!req.cookies?.goldhouse_token)return res.json({success:true,user:null});
  return authMiddleware(req,res,next);
},getMe);
module.exports = router;
module.exports.loginLimiter=loginLimiter;
