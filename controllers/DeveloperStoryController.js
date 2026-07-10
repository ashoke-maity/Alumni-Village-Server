const Story = require("../models/AdminStoryModel");
const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");

const createStory = async (req, res) => {
    try {
        const { title, storyBody } = req.body;
        let mediaUrl = null;
        let mediaPublicId = null;
        let mediaResourceType = null;
        if (req.file) {
            const resourceType = req.file.mimetype.startsWith("video/")
                ? "video"
                : "image";

            const uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    {
                        resource_type: resourceType,
                        folder: "stories",
                    },
                    (error, result) => {
                        if (error) return reject(error);
                        resolve(result);
                    }
                );
                streamifier.createReadStream(req.file.buffer).pipe(uploadStream);
            });
            mediaUrl = uploadResult.secure_url;
            mediaPublicId = uploadResult.public_id;
            mediaResourceType = uploadResult.resource_type;
        }
        // Attach developerId from logged-in developer
        const developerId = req.developer && req.developer.id ? req.developer.id : null;
        const newStory = new Story({
            title,
            storyBody,
            mediaUrl,
            mediaPublicId,
            mediaResourceType,
            developerId, // Save developerId
        });
        const savedStory = await newStory.save();

        const io = req.app.get("io");
        if (io) {
            io.emit("new_story", savedStory);
        }

        res.status(201).json({
            message: "Story submitted successfully!",
            story: savedStory,
        });
    } catch (error) {
        console.error("Error creating story:", error);
        res.status(500).json({ message: "Failed to submit story", error });
    }
};

// Get all stories
const getAllStories = async (req, res) => {
    try {
        const stories = await Story.find().sort({ createdAt: -1 }); // latest first
        res.status(200).json(stories);
    } catch (error) {
        console.error("Error fetching stories:", error);
        res.status(500).json({ message: "Failed to fetch stories", error });
    }
};

const deleteStory = async (req, res) => {
    try {
        const { id } = req.params;
        const story = await Story.findById(id);
        if (!story) {
            return res.status(404).json({ message: "Story not found" });
        }

        // Ensure developer owns this story or it is an admin story
        if (story.developerId && story.developerId.toString() !== req.developer.id.toString()) {
            return res.status(403).json({ message: "Not authorized to delete this story" });
        }
        // Delete media from Cloudinary if present
        if (story.mediaPublicId) {
            try {
                await cloudinary.uploader.destroy(story.mediaPublicId, {
                    resource_type: story.mediaResourceType || "image",
                });
            } catch (err) {
                console.warn("Failed to delete media from Cloudinary:", err.message);
            }
        }
        await Story.findByIdAndDelete(id);
        res.status(200).json({ message: "Story deleted successfully" });
    } catch (error) {
        console.error("Error deleting story:", error);
        res.status(500).json({ message: "Failed to delete story", error });
    }
};

// edit story
const EditStory = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, storyBody } = req.body;
        let mediaUrl = null;
        let mediaPublicId = null;
        let mediaResourceType = null;
        const story = await Story.findById(id);
        if (!story) {
            return res.status(404).json({ message: "Story not found" });
        }
        // If a new media file is uploaded, delete the old one from Cloudinary
        if (req.file) {
            if (story.mediaPublicId) {
                try {
                    await cloudinary.uploader.destroy(story.mediaPublicId, {
                        resource_type: story.mediaResourceType || "image",
                    });
                } catch (err) {
                    console.warn("Failed to delete old media from Cloudinary:", err.message);
                }
            }
            const resourceType = req.file.mimetype.startsWith("video/")
                ? "video"
                : "image";
            const uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    {
                        resource_type: resourceType,
                        folder: "stories",
                    },
                    (error, result) => {
                        if (error) return reject(error);
                        resolve(result);
                    }
                );
                streamifier.createReadStream(req.file.buffer).pipe(uploadStream);
            });
            mediaUrl = uploadResult.secure_url;
            mediaPublicId = uploadResult.public_id;
            mediaResourceType = uploadResult.resource_type;
        }
        const updateFields = {
            title,
            storyBody,
        };
        if (mediaUrl) {
            updateFields.mediaUrl = mediaUrl;
            updateFields.mediaPublicId = mediaPublicId;
            updateFields.mediaResourceType = mediaResourceType;
        }
        const updatedStory = await Story.findByIdAndUpdate(
            id,
            updateFields,
            { new: true }
        );
        if (!updatedStory) {
            return res.status(404).json({ message: "Story not found" });
        }
        res.status(200).json({
            message: "Story updated successfully!",
            story: updatedStory,
        });
    } catch (error) {
        console.error("Error updating story:", error);
        res.status(500).json({ message: "Failed to update story", error });
    }
};

module.exports = { createStory, getAllStories, deleteStory, EditStory, };
