const jwt = require('jsonwebtoken');
const developerDatabase = require("../models/developerModel");
const verifyToken = async (req, res, next) => {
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
    const developer = await developerDatabase.findById(decoded.id);
    if (!developer) return res.status(401).json({ status: 0, msg: "Developer access denied" });
    if (decoded.tokenVersion !== developer.tokenVersion) {
      return res.status(401).json({ status: 0, msg: "Session expired, please login again" });
    }

    // Attach developer object to request
    req.developer = developer;
    // console.log("The decoded admin is: ", req.admin); debug statement
    next();
  } catch (error) {
    console.error("Developer Auth Middleware Error:", error.message);
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ msg: "Token expired", expired: true });
    }
    res.status(401).json({ msg: "Token is not valid" });
  }
}

module.exports = verifyToken;