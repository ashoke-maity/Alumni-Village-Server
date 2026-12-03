const jwt = require('jsonwebtoken');
const adminDatabase = require("../models/adminModel");
const { checkPortalAccess } = require("./systemControlMiddleware");
const verifyToken = async (req, res, next) => {
  try {
    const access = await checkPortalAccess("admin");
    if (!access.allowed) {
      return res.status(access.statusCode).json({
        status: 0,
        code: access.code,
        controlKey: access.controlKey,
        msg: access.msg,
      });
    }
  } catch (err) {
    console.error("Admin portal access check failed:", err);
  }

  let token;
  let authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ msg: "No token, authorization denied" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const admin = await adminDatabase.findById(decoded.id).select("-Password"); // do not select password
    // console.log("Fetched Admin from DB:", admin); debug statement
    if (!admin) {
      return res.status(404).json({ msg: "Admin not found" });
    }
    // Check tokenVersion
    if (typeof decoded.tokenVersion === 'number' && admin.tokenVersion !== decoded.tokenVersion) {
      return res.status(401).json({ msg: "Session expired. Please login again." });
    }
    req.admin = admin; // Now real admin details
    // console.log("The decoded admin is: ", req.admin); debug statement
    next();
  } catch (error) {
    console.error("Admin Auth Middleware Error:", error.message);
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ msg: "Token expired", expired: true });
    }
    res.status(401).json({ msg: "Token is not valid" });
  }
}

module.exports = verifyToken;