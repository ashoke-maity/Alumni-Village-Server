const express = require("express");
const router = express.Router();
const {
  postJobByAdmin,
  deleteJobByAdmin,
  getJobsPostedByAdmin,
  EditJobsByAdmin,
  saveAdminJob,
  unsaveJob,
  likeAdminJob,
} = require("../controllers/AdminJobController");

const verifyToken = require("../middlewares/adminAuthMiddleware");
const verifyUserToken = require("../middlewares/userAuthMiddleware");
const upload = require("../middlewares/uploadMiddleware");
const { requireControl } = require("../middlewares/systemControlMiddleware");
const checkJobControl = requireControl("admin_job_posting_enabled", "Job postings have been temporarily disabled by the Super Admin.");

// POST job by admin (with image upload)
router.post("/admin/jobs", verifyToken, checkJobControl, upload.single("logo"), postJobByAdmin);

// GET all jobs posted by admin
router.get("/admin/jobs", verifyToken, getJobsPostedByAdmin);

// Edit job by admin
router.put("/admin/jobs/:id", verifyToken, checkJobControl, upload.single("logo"), EditJobsByAdmin);

// DELETE job by id
router.delete("/admin/jobs/:id", verifyToken, checkJobControl, deleteJobByAdmin);

module.exports = router;