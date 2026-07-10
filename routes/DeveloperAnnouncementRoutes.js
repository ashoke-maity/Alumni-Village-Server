const express = require("express");
const router = express.Router();
const {
    createAnnouncement,
    getAnnouncements,
    updateAnnouncement,
    deleteAnnouncement,
} = require("../controllers/DeveloperAnnouncementController");

const verifyToken = require('../middlewares/developerAuthMiddleware');

router.post("/developer/create-announcement", verifyToken, createAnnouncement);
router.get("/developer/get-announcements", verifyToken, getAnnouncements);
router.put("/developer/update-announcement/:id", verifyToken, updateAnnouncement);
router.delete("/developer/delete-announcement/:id", verifyToken, deleteAnnouncement);

module.exports = router;
