const jwt = require("jsonwebtoken");
const { checkPortalAccess } = require("./systemControlMiddleware");
const { getAccountBanRecord } = require("../utils/moderationDb");

const verifyUserToken = async (req, res, next) => {
  try {
    const access = await checkPortalAccess("user");
    if (!access.allowed) {
      return res.status(access.statusCode).json({
        status: 0,
        code: access.code,
        controlKey: access.controlKey,
        msg: access.msg,
      });
    }
  } catch (err) {
    console.error("User portal access check failed:", err);
  }

  const authHeader = req.headers.authorization;

  console.log("--- Auth Middleware Debug ---");
  console.log("Request URL:", req.originalUrl);
  console.log("Auth Header:", authHeader ? authHeader.substring(0, 30) + "..." : "MISSING");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    console.log("Auth failed: No 'Bearer ' token");
    return res.status(401).json({ status: 0, msg: "Access denied. No token provided." });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log("Token Decoded ID:", decoded.id);

    const userDatabase = require("../models/userModel");
    const user = await userDatabase.findById(decoded.id);

    if (!user) {
      console.log("Auth failed: User not found in DB for ID:", decoded.id);
      return res.status(401).json({ status: 0, msg: "Session expired. Please login again." });
    }

    const banRecord = await getAccountBanRecord("user", user._id || decoded.id);
    if (user.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || user.bannedReason || "Account banned by administration.";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your account has been banned. Reason: ${reason}`,
      });
    }

    console.log("User Found:", user.Email, "Type:", user.Role);

    /* 
    // Strict version check - re-enable after issues resolved
    if (user.tokenVersion !== decoded.tokenVersion) {
         return res.status(401).json({ status: 0, msg: "Session expired. Please login again." });
    } 
    */

    if (user.Role !== "user") {
      console.error(`Authorization Failed. UserID: ${user._id}, Role: '${user.Role}'. Expected 'user'.`);
      return res.status(403).json({ status: 0, msg: `Unauthorized: Role is '${user.Role || 'undefined'}' (expected 'user')` });
    }

    req.user = decoded;
    next();
  } catch (err) {
    console.error("Auth Middleware JWT Verify Error:", err.message);
    return res.status(401).json({ status: 0, msg: "Invalid or expired token: " + err.message, error: err.message });
  }
};

module.exports = verifyUserToken;
