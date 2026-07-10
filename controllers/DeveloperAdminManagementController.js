const adminDatabase = require('../models/adminModel');
const AdminInvitation = require("../models/AdminInvitationModel");
const bcrypt = require('bcryptjs');
const crypto = require("crypto");
const { sendInvitationEmail } = require("../utils/emailService");

// Get all admins
const getAllAdminsController = async (req, res) => {
    try {
        const admins = await adminDatabase.find({}, {
            FirstName: 1,
            LastName: 1,
            Email: 1,
            AdminID: 1,
            createdAt: 1,
            updatedAt: 1,
            isOnline: 1,
            lastSeen: 1,
            ProfileImage: 1,
            isOnline: 1,
            lastSeen: 1,
            ProfileImage: 1,
            Password: 1,
            plainPassword: 1
        }).sort({ createdAt: -1 });

        const formattedAdmins = admins.map(admin => ({
            _id: admin._id,
            FirstName: admin.FirstName,
            LastName: admin.LastName,
            Email: admin.Email,
            AdminID: admin.AdminID,
            createdAt: admin.createdAt,
            updatedAt: admin.updatedAt,
            isOnline: admin.isOnline || false,
            lastSeen: admin.lastSeen || null,
            ProfileImage: admin.ProfileImage,
            ProfileImage: admin.ProfileImage,
            Password: admin.plainPassword || "Hidden/Legacy (Hash: " + admin.Password.substring(0, 10) + "...)"
        }));

        res.status(200).json({
            status: 1,
            msg: "Admins fetched successfully",
            admins: formattedAdmins
        });

    } catch (error) {
        console.error('Error fetching admins:', error);
        res.status(500).json({
            status: 0,
            msg: "Failed to fetch admins. Please try again."
        });
    }
};

// Delete admin
const deleteAdminController = async (req, res) => {
    try {
        const { adminId } = req.params;
        // const currentDeveloperId = req.developer._id; 

        if (!adminId) {
            return res.status(400).json({
                status: 0,
                msg: "Admin ID is required"
            });
        }

        const adminToDelete = await adminDatabase.findById(adminId);
        if (!adminToDelete) {
            return res.status(404).json({
                status: 0,
                msg: "Admin not found"
            });
        }

        await adminDatabase.findByIdAndDelete(adminId);

        res.status(200).json({
            status: 1,
            msg: "Admin deleted successfully"
        });

    } catch (error) {
        console.error('Error deleting admin:', error);
        res.status(500).json({
            status: 0,
            msg: "Failed to delete admin. Please try again."
        });
    }
};

// Change admin password
const changeAdminPasswordController = async (req, res) => {
    try {
        const { adminId } = req.params;
        const { newPassword } = req.body;

        if (!adminId) {
            return res.status(400).json({
                status: 0,
                msg: "Admin ID is required"
            });
        }

        if (!newPassword || newPassword.length < 6) {
            return res.status(400).json({
                status: 0,
                msg: "New password must be at least 6 characters long"
            });
        }

        const adminToUpdate = await adminDatabase.findById(adminId);
        if (!adminToUpdate) {
            return res.status(404).json({
                status: 0,
                msg: "Admin not found"
            });
        }

        // Hash the new password
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

        // Update the password
        await adminDatabase.findByIdAndUpdate(
            adminId,
            { Password: hashedPassword, plainPassword: newPassword },
            { new: true }
        );

        res.status(200).json({
            status: 1,
            msg: "Password changed successfully"
        });

    } catch (error) {
        console.error('Error changing admin password:', error);
        res.status(500).json({
            status: 0,
            msg: "Failed to change password. Please try again."
        });
    }
};

// Send invitation to new admin
const sendInvitationController = async (req, res) => {
    try {
        const { firstName, lastName, email } = req.body;
        const invitedBy = req.developer._id; // From developer auth middleware

        if (!firstName || !lastName || !email) {
            return res.status(400).json({
                status: 0,
                msg: "First name, last name, and email are required",
            });
        }

        // Check if email already exists in admin database
        const existingAdmin = await adminDatabase.findOne({ Email: email.toLowerCase() });
        if (existingAdmin) {
            return res.status(400).json({
                status: 0,
                msg: "An admin with this email already exists",
            });
        }

        // Check if invitation already exists for this email
        const existingInvitation = await AdminInvitation.findOne({ email: email.toLowerCase() });
        if (existingInvitation) {
            return res.status(400).json({
                status: 0,
                msg: "An invitation has already been sent to this email",
            });
        }

        // Generate unique token
        const token = crypto.randomBytes(32).toString("hex");

        // Set expiration (24 hours from now)
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24);

        // Create Admin account immediately in database
        const hashedPassword = await bcrypt.hash(req.body.password, 10);
        const newAdmin = new adminDatabase({
            AdminID: req.body.adminId || `ADM${Date.now()}`,
            FirstName: firstName,
            LastName: lastName,
            Email: email.toLowerCase(),
            Password: hashedPassword,
            Role: "admin",
            useEmailLogin: true
        });
        await newAdmin.save();

        // Create invitation marked as accepted immediately
        const invitation = new AdminInvitation({
            firstName,
            lastName,
            email: email.toLowerCase(),
            token,
            expiresAt,
            invitedBy,
            status: "accepted",
            acceptedAt: new Date()
        });

        await invitation.save();

        // Send invitation email
        try {
            await sendInvitationEmail(email, firstName, lastName, token, req.body.password, req.body.adminId);
        } catch (emailError) {
            console.error("Email sending failed:", emailError);
        }

        res.status(201).json({
            status: 1,
            msg: "Invitation sent successfully",
            invitation: {
                id: invitation._id,
                firstName: invitation.firstName,
                lastName: invitation.lastName,
                email: invitation.email,
                token: invitation.token,
                status: invitation.status,
                expiresAt: invitation.expiresAt,
                createdAt: invitation.createdAt,
            },
        });

    } catch (error) {
        console.error("Error sending invitation:", error);
        res.status(500).json({
            status: 0,
            msg: "Failed to send invitation. Please try again.",
        });
    }
};


// Get all invitations
const getAllInvitationsController = async (req, res) => {
    try {
        // Note: We might not be able to populate 'invitedBy' if it references 'Admin' model 
        // but we stored a Developer ID in it. 
        // For now, let's try to find without populate or see if we can populate from Developer collection if needed.
        // But typically for display, if it's Mixed or ObjectId ref 'Admin', it won't find Developer.

        const invitations = await AdminInvitation.find({})
            .sort({ createdAt: -1 });

        const formattedInvitations = invitations.map((invitation) => ({
            id: invitation._id,
            firstName: invitation.firstName,
            lastName: invitation.lastName,
            email: invitation.email,
            status: invitation.status,
            expiresAt: invitation.expiresAt,
            acceptedAt: invitation.acceptedAt,
            // invitedBy: ... we might skip invitedBy name for now if not compatible
            createdAt: invitation.createdAt,
            isExpired: invitation.isExpired,
        }));

        res.status(200).json({
            status: 1,
            msg: "Invitations fetched successfully",
            invitations: formattedInvitations,
        });

    } catch (error) {
        console.error("Error fetching invitations:", error);
        res.status(500).json({
            status: 0,
            msg: "Failed to fetch invitations. Please try again.",
        });
    }
};

// Cancel invitation
const cancelInvitationController = async (req, res) => {
    try {
        const { invitationId } = req.params;

        const invitation = await AdminInvitation.findById(invitationId);
        if (!invitation) {
            return res.status(404).json({
                status: 0,
                msg: "Invitation not found",
            });
        }

        let adminDeleted = false;
        // If invitation is accepted, also delete the corresponding admin user
        if (invitation.status === "accepted") {
            const deletedAdmin = await adminDatabase.findOneAndDelete({ Email: invitation.email });
            if (deletedAdmin) {
                adminDeleted = true;
            }
        }

        await AdminInvitation.findByIdAndDelete(invitationId);

        res.status(200).json({
            status: 1,
            msg: `Invitation cancelled successfully${adminDeleted ? ' and admin account deleted' : ''}`,
        });

    } catch (error) {
        console.error("Error cancelling invitation:", error);
        res.status(500).json({
            status: 0,
            msg: "Failed to cancel invitation. Please try again.",
        });
    }
};

// Get next Admin ID
const getNextAdminIdController = async (req, res) => {
    try {
        const lastAdmin = await adminDatabase
            .findOne({})
            .sort({ createdAt: -1 });

        let nextNumber = 1;
        if (lastAdmin && lastAdmin.AdminID) {
            const lastNum = parseInt(lastAdmin.AdminID.replace("ADM", ""));
            if (!isNaN(lastNum)) nextNumber = lastNum + 1;
        }

        const nextAdminId = `ADM${String(nextNumber).padStart(3, "0")}`;

        res.status(200).json({
            status: 1,
            nextAdminId
        });
    } catch (error) {
        console.error("Error fetching next admin ID:", error);
        res.status(500).json({
            status: 0,
            msg: "Failed to fetch next admin ID",
        });
    }
};

module.exports = {
    getAllAdminsController,
    deleteAdminController,
    changeAdminPasswordController,
    sendInvitationController,
    getAllInvitationsController,
    cancelInvitationController,
    getNextAdminIdController
};
