const mongoose = require("mongoose");
const AdminJob = require("../models/AdminJobModel");

const getAllAdminJobsPublic = async (req, res) => {
  try {
    // Populate postedByAdmin with all relevant fields
    const jobs = await AdminJob.find()
      .sort({ createdAt: -1 })
      .populate({
        path: "postedByAdmin",
        select: "FirstName LastName Email Role ProfileImage"
      })
      .populate({
        path: "postedByDeveloper",
        select: "FirstName LastName Email Role ProfileImage"
      })
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage"
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage"
      });

    // Map jobs to only include the required fields for the client
    const jobsForClient = jobs.map(job => ({
      _id: job._id,
      jobTitle: job.jobTitle,
      description: job.description,
      location: job.location,
      jobType: job.jobType,
      salary: job.salary,
      requirements: job.requirements,
      deadline: job.deadline,
      applyLink: job.applyLink,
      logo: job.logo,
      postedByAdmin: job.postedByAdmin,
      postedByDeveloper: job.postedByDeveloper,
      likes: job.likes,
      comments: job.comments,
      savedBy: job.savedBy,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt
    }));
    res.status(200).json({ status: 1, jobs: jobsForClient });
  } catch (err) {
    res.status(500).json({ status: 0, msg: "Server error", error: err.message });
  }
};

module.exports = getAllAdminJobsPublic;
