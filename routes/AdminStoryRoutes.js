const express = require("express");
const router = express.Router();
const { createStory, getAllStories, deleteStory, EditStory, } = require("../controllers/AdminStoryController");
const verifyToken = require("../middlewares/adminAuthMiddleware");
const upload = require("../middlewares/uploadMiddleware");
const { requireControl } = require("../middlewares/systemControlMiddleware");
const checkStoryControl = requireControl("admin_story_posting_enabled", "Success story publishing has been temporarily disabled by the Super Admin.");

// Admin post success stories with media upload support
router.post("/admin/write/stories", verifyToken, checkStoryControl, upload.single("media"), createStory);

// Admin get all stories
router.get("/admin/view/stories", verifyToken, getAllStories);

// Admin delete story by id
router.delete("/admin/delete/story/:id", verifyToken, checkStoryControl, deleteStory);

// Admin edit story
router.put("/admin/edit/story/:id", verifyToken, checkStoryControl, upload.single("media"), EditStory);

module.exports = router;
