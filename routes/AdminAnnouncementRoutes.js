const express = require("express");
const router = express.Router();
const {
  createAnnouncement,
  getAnnouncements,
  updateAnnouncement,
  deleteAnnouncement,
} = require("../controllers/AdminAnnouncementController");

const verifyToken = require('../middlewares/adminAuthMiddleware');
const { requireControl } = require('../middlewares/systemControlMiddleware');
const checkAnnControl = requireControl('admin_announcements_enabled', 'Admin announcements have been temporarily disabled by the Super Admin.');

router.post("/admin/create-announcement", verifyToken, checkAnnControl, createAnnouncement);
router.get("/admin/get-announcements", verifyToken, getAnnouncements);
router.put("/admin/update-announcement/:id", verifyToken, checkAnnControl, updateAnnouncement);
router.delete("/admin/delete-announcement/:id", verifyToken, checkAnnControl, deleteAnnouncement);

module.exports = router;