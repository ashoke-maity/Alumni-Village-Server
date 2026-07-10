const express = require("express");
const router = express.Router();
const { createStory, getAllStories, deleteStory, EditStory, } = require("../controllers/DeveloperStoryController");
const verifyToken = require("../middlewares/developerAuthMiddleware");
const upload = require("../middlewares/uploadMiddleware");

// Developer post success stories with media upload support
router.post("/developer/write/stories", verifyToken, upload.single("media"), createStory);

// Developer get all stories
// Note: Frontend uses /admin/view/stories logic, so we map to /developer/stories
router.get("/developer/stories", verifyToken, getAllStories);

// Developer delete story by id
router.delete("/developer/delete/story/:id", verifyToken, deleteStory);

// Developer edit story
router.put("/developer/edit/story/:id", verifyToken, upload.single("media"), EditStory);

module.exports = router;
