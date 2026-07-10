const Event = require('../models/AdminEventModel');
const cloudinary = require('../config/cloudinary');

const streamifier = require('streamifier');

const DeveloperCreateEvent = async (req, res) => {
    try {
        console.log("DeveloperCreateEvent Request Body:", req.body);
        if (req.file) console.log("DeveloperCreateEvent File:", req.file.originalname);

        const {
            eventName,
            eventDate,
            eventLocation,
            eventDescription,
            eventSummary,
        } = req.body;

        let mediaUrl = null;
        let mediaPublicId = null;
        let mediaResourceType = null;

        // If media is present, upload to Cloudinary
        if (req.file) {
            const uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    { resource_type: 'auto', folder: "events_media" },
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

        const newEvent = new Event({
            eventName,
            eventDate,
            eventLocation,
            eventDescription,
            eventSummary,
            mediaUrl,
            mediaPublicId,
            mediaResourceType,
            developerId: req.developer._id, // Attach developerId from authenticated developer
        });

        await newEvent.save();

        const io = req.app.get("io");
        if (io) {
            io.emit("new_event", newEvent);
        }

        res.status(201).json({ message: 'Event created successfully', event: newEvent });
    } catch (error) {
        console.error("Error creating event:", error);
        res.status(500).json({ message: 'Error creating event', error: error.message });
    }
};

// developer can fetch their own events (or all events)
// AdminGetEvents fetched all events. Developer mirrors this.
const DeveloperGetEvents = async (req, res) => {
    try {
        const events = await Event.find().sort({ eventDate: -1 });
        res.status(200).json({ message: 'Events fetched successfully', events });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching events', error: error.message });
    }
};

// developer can update their own event
const DeveloperUpdateEvent = async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`DeveloperUpdateEvent called for ID: ${id}`);

        const {
            eventName,
            eventDate,
            eventLocation,
            eventDescription,
            eventSummary,
        } = req.body;

        let mediaUrl = null;
        let mediaPublicId = null;
        let mediaResourceType = null;

        // If new media is uploaded, update it on Cloudinary
        if (req.file) {
            // Delete previous media from Cloudinary if exists
            const event = await Event.findById(id);
            if (event && event.mediaPublicId && event.mediaResourceType && typeof event.mediaPublicId === 'string' && event.mediaPublicId.trim() !== '') {
                try {
                    console.log('Deleting previous media from Cloudinary:', event.mediaPublicId, 'with resource type:', event.mediaResourceType);
                    await cloudinary.uploader.destroy(event.mediaPublicId, { resource_type: event.mediaResourceType });
                } catch (delErr) {
                    console.warn('Failed to delete previous media from Cloudinary:', delErr.message);
                }
            } else {
                console.log('No previous mediaPublicId/resourceType found for event:', id);
            }
            const uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    { resource_type: 'auto', folder: "events_media" },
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

        // Find and update the event
        const updatedEvent = await Event.findByIdAndUpdate(
            id,
            {
                eventName,
                eventDate,
                eventLocation,
                eventDescription,
                eventSummary,
                ...(mediaUrl && { mediaUrl }), // only set if mediaUrl exists
                ...(mediaPublicId && { mediaPublicId }),
                ...(mediaResourceType && { mediaResourceType }),
            },
            { new: true }
        );

        if (!updatedEvent) {
            return res.status(404).json({ message: 'Event not found' });
        }

        res.status(200).json({ message: 'Event updated successfully', event: updatedEvent });
    } catch (error) {
        console.error("Error updating event:", error);
        res.status(500).json({ message: 'Error updating event', error: error.message });
    }
};

// developer can delete own event
const DeveloperDeleteEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const event = await Event.findById(id);
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }

        // Ensure developer owns this event or it is an admin event
        if (event.developerId && event.developerId.toString() !== req.developer._id.toString()) {
            return res.status(403).json({ message: "Not authorized to delete this event" });
        }
        // Delete media from Cloudinary if present
        if (event.mediaPublicId) {
            try {
                await cloudinary.uploader.destroy(event.mediaPublicId, {
                    resource_type: event.mediaResourceType || 'image',
                });
            } catch (err) {
                console.warn('Failed to delete event media from Cloudinary:', err.message);
            }
        }
        await Event.findByIdAndDelete(id);
        res.status(200).json({ message: 'Event deleted successfully', event });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting event', error: error.message });
    }
};


module.exports = { DeveloperCreateEvent, DeveloperGetEvents, DeveloperDeleteEvent, DeveloperUpdateEvent };
