const UserInvitation = require("../models/UserInvitationModel");
const User = require("../models/userModel");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { sendUserInvitationEmail } = require("../utils/emailService");

// Send invitation to new user
const sendUserInvitationController = async (req, res) => {
    try {
        const {
            firstName,
            lastName,
            email,
            password,
            role,
            graduationYear,
            admissionYear,
            department,
            course,
            specialization, // stream
            batch,
            rollNumber // studentId
        } = req.body;
        // const invitedBy = req.admin?._id; 

        if (!firstName || !lastName || !email || !password || !role) {
            return res.status(400).json({ status: 0, msg: "All fields are required" });
        }

        // Check if email already exists in user database
        const existingUser = await User.findOne({ Email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({ status: 0, msg: "A user with this email already exists" });
        }

        // Check if invitation already exists - clean up old ones
        await UserInvitation.deleteMany({ email: email.toLowerCase() });

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Generate token
        const token = crypto.randomBytes(32).toString("hex");

        // Set expiration (100 years - essentially never expire)
        const expiresAt = new Date();
        expiresAt.setFullYear(expiresAt.getFullYear() + 100);

        const invitation = new UserInvitation({
            firstName,
            lastName,
            email: email.toLowerCase(),
            password: hashedPassword,
            plainPassword: password,
            token,
            expiresAt,
            collegeStatus: role,
            graduationYear: graduationYear ? parseInt(graduationYear) : undefined,
            admissionYear: admissionYear ? parseInt(admissionYear) : undefined,
            department,
            course,
            specialization,
            batch,
            rollNumber
        });

        await invitation.save();

        // Send email
        let emailSent = false;
        try {
            await sendUserInvitationEmail(email, firstName, lastName, token, password, role);
            emailSent = true;
        } catch (emailError) {
            console.error("Email sending failed:", emailError.message);

            // Soft Fail: Don't delete the user, just log the link for the admin to copy manually
            const baseUrl = process.env.FRONTEND_BASE_URL || 'https://www.alumniconnect.info';
            const invitationLink = `${baseUrl}/accept-invite?token=${token}`;

            console.log("\n==================================================================");
            console.log("MANUAL INVITATION LINK (EMAIL FAILED):");
            console.log(invitationLink);
            console.log("==================================================================\n");
        }

        if (emailSent) {
            res.status(201).json({ status: 1, msg: "Invitation sent successfully" });
        } else {
            res.status(201).json({
                status: 1,
                msg: "User created, but email failed. Check server console for invitation link.",
                warning: true
            });
        }

    } catch (error) {
        console.error("Error sending user invitation:", error.message);
        res.status(500).json({ status: 0, msg: "Failed to create invitation" });
    }
};

// Accept user invitation (Create Account)
const acceptUserInvitationController = async (req, res) => {
    try {
        const { token } = req.body;

        if (!token) return res.status(400).json({ status: 0, msg: "Token is required" });

        const invitation = await UserInvitation.findOne({ token });
        if (!invitation) return res.status(404).json({ status: 0, msg: "Invalid or expired invitation" });

        // Prevent duplicate user creation if they are already registered
        const existingUser = await User.findOne({ Email: invitation.email.toLowerCase() });
        if (existingUser) {
            invitation.status = "accepted";
            await invitation.save();
            return res.status(400).json({ status: 0, msg: "A user with this email is already registered." });
        }

        // Create User
        const newUser = new User({
            FirstName: invitation.firstName,
            LastName: invitation.lastName,
            Email: invitation.email,
            Password: invitation.password, // Already hashed
            Role: "user",
            collegeStatus: invitation.collegeStatus,
            yearOfPassout: invitation.graduationYear,
            startingYear: invitation.admissionYear,
            department: invitation.department,
            course: invitation.course,
            specialization: invitation.specialization,
            batch: invitation.batch,
            rollNumber: invitation.rollNumber,
            emailVerified: true // Verified via invite link
        });

        await newUser.save();

        // Update invitation status instead of deleting
        invitation.status = "accepted";
        await invitation.save();

        res.status(201).json({ status: 1, msg: "Account created successfully" });

    } catch (error) {
        console.error("Error accepting invitation:", error);
        res.status(500).json({ status: 0, msg: "Failed to create account" });
    }
};


// Get all pending invitations
const getAllInvitationsController = async (req, res) => {
    try {
        console.log("getAllInvitationsController hit");
        const invitations = await UserInvitation.find().sort({ createdAt: -1 });
        console.log(`Found ${invitations.length} invitations`);
        res.status(200).json({ status: 1, data: invitations });
    } catch (error) {
        console.error("Error fetching invitations:", error);
        res.status(500).json({ status: 0, msg: "Failed to fetch invitations" });
    }
};

// Delete user invitation (cancel/remove)
const deleteUserInvitationController = async (req, res) => {
    try {
        const { invitationId } = req.params;
        console.log("=== DELETE USER INVITATION CONTROLLER HIT WITH ID ===", invitationId);

        if (!invitationId) {
            return res.status(400).json({ status: 0, msg: "Invitation ID is required" });
        }

        const invitation = await UserInvitation.findById(invitationId);
        if (!invitation) {
            return res.status(404).json({ status: 0, msg: "Invitation not found" });
        }

        await UserInvitation.findByIdAndDelete(invitationId);

        res.status(200).json({ status: 1, msg: "Invitation deleted successfully" });
    } catch (error) {
        console.error("Error deleting user invitation:", error);
        res.status(500).json({ status: 0, msg: "Failed to delete invitation" });
    }
};

module.exports = {
    sendUserInvitationController,
    acceptUserInvitationController,
    getAllInvitationsController,
    deleteUserInvitationController
};
