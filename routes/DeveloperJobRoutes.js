const express = require("express");
const router = express.Router();
const {
    postJobByDeveloper,
    deleteJobByDeveloper,
    getJobsPostedByDeveloper,
    EditJobsByDeveloper,
} = require("../controllers/DeveloperJobController");

const verifyToken = require("../middlewares/developerAuthMiddleware");
const upload = require("../middlewares/uploadMiddleware");

// POST job by developer (with image upload)
router.post("/developer/jobs", verifyToken, upload.single("logo"), postJobByDeveloper);

// GET all jobs posted by developer
// Note: Frontend charts might look for /admin/view/jobs, but AdminJobRoutes uses /admin/jobs
// I will keep /developer/jobs consistent with Admin
router.get("/developer/jobs", verifyToken, getJobsPostedByDeveloper);

// Edit job by developer
router.put("/developer/jobs/:id", verifyToken, upload.single("logo"), EditJobsByDeveloper);

// DELETE job by id
router.delete("/developer/jobs/:id", verifyToken, deleteJobByDeveloper);

module.exports = router;
