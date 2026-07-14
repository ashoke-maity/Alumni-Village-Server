const dotenv = require("dotenv").config();
const Announcement = require("../models/AdminAnnouncementModel");

// create announcement
const createAnnouncement = async (req, res) => {
    try {
        const { title, content, target } = req.body;
        if (!title || !content) {
            return res
                .status(400)
                .json({ message: "Title and content are required" });
        }
        const newAnnouncement = new Announcement({
            title,
            content,
            isActive: true,
            target: target || 'user',
            developerId: req.developer._id // Track developer ownership
        });
        await newAnnouncement.save();

        // Emit newAnnouncement socket event
        req.app.get("io").emit("newAnnouncement", newAnnouncement);

        return res
            .status(201)
            .json({
                message: "Announcement created successfully",
                announcement: newAnnouncement,
            });
    } catch (error) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

// get all announcements
const getAnnouncements = async (req, res) => {
    try {
        const announcements = await Announcement.find().sort({ createdAt: -1 });
        return res.status(200).json({ announcements });
    } catch (error) {
        console.error("Error fetching announcements:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

// update announcement
const updateAnnouncement = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, content } = req.body;
        const announcement = await Announcement.findById(id);
        if (!announcement) {
            return res.status(404).json({ message: "Announcement not found" });
        }
        // Ensure developer owns this announcement
        if (!announcement.developerId || announcement.developerId.toString() !== req.developer._id.toString()) {
            return res.status(403).json({ message: "Not authorized to update this announcement" });
        }

        const updatedAnnouncement = await Announcement.findByIdAndUpdate(
            id,
            { title, content },
            { new: true }
        );
        if (!updatedAnnouncement) {
            return res.status(404).json({ message: "Announcement not found" });
        }

        // Emit announcementEdited socket event
        req.app.get("io").emit("announcementEdited", updatedAnnouncement);

        return res.status(200).json({
            message: "Announcement updated successfully",
            announcement: updatedAnnouncement,
        });
    } catch (error) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

// delete announcement
const deleteAnnouncement = async (req, res) => {
    try {
        const { id } = req.params;
        const announcement = await Announcement.findById(id);
        if (!announcement) {
            return res.status(404).json({ message: "Announcement not found" });
        }
        // Ensure developer owns this announcement or it is an admin announcement
        // If developerId exists, it MUST match the current developer. 
        // If developerId is missing (Admin post), allow deletion.
        if (announcement.developerId && announcement.developerId.toString() !== req.developer._id.toString()) {
            return res.status(403).json({ message: "Not authorized to delete this announcement" });
        }

        await Announcement.findByIdAndDelete(id);

        // Emit announcementDeleted socket event
        req.app.get("io").emit("announcementDeleted", id);

        const deletedAnnouncement = announcement; // For response compatibility
        if (!deletedAnnouncement) {
            return res.status(404).json({ message: "Announcement not found" });
        }
        return res.status(200).json({
            message: "Announcement deleted successfully",
            announcement: deletedAnnouncement,
        });
    } catch (error) {
        return res.status(500).json({ message: "Internal server error" });
    }
};


module.exports = {
    createAnnouncement,
    getAnnouncements,
    updateAnnouncement,
    deleteAnnouncement,
};
