const AdminInvitation = require("../models/AdminInvitationModel");
const adminDatabase = require("../models/adminModel");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { sendInvitationEmail } = require("../utils/emailService");

// Send invitation to new admin
const sendInvitationController = async (req, res) => {
  try {
    const { firstName, lastName, email } = req.body;
    const invitedBy = req.admin._id; // From auth middleware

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
      // Continue even if email fails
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
    const invitations = await AdminInvitation.find({})
      .populate("invitedBy", "FirstName LastName Email")
      .sort({ createdAt: -1 });

    const formattedInvitations = invitations.map((invitation) => ({
      id: invitation._id,
      firstName: invitation.firstName,
      lastName: invitation.lastName,
      email: invitation.email,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      acceptedAt: invitation.acceptedAt,
      invitedBy: invitation.invitedBy ? {
        name: `${invitation.invitedBy.FirstName} ${invitation.invitedBy.LastName}`,
        email: invitation.invitedBy.Email,
      } : null,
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

// Verify invitation token
const verifyInvitationController = async (req, res) => {
  try {
    const { token } = req.params;

    const invitation = await AdminInvitation.findOne({ token });
    if (!invitation) {
      return res.status(404).json({
        status: 0,
        msg: "Invalid or expired invitation token",
      });
    }

    // Check if invitation is expired
    if (invitation.isExpired || new Date() > invitation.expiresAt) {
      return res.status(400).json({
        status: 0,
        msg: "Invitation has expired",
      });
    }

    // Check if invitation is already accepted
    if (invitation.status === "accepted") {
      return res.status(400).json({
        status: 0,
        msg: "Invitation has already been accepted",
      });
    }

    res.status(200).json({
      status: 1,
      msg: "Invitation is valid",
      invitation: {
        id: invitation._id,
        firstName: invitation.firstName,
        lastName: invitation.lastName,
        email: invitation.email,
        token: invitation.token,
        expiresAt: invitation.expiresAt,
      },
    });

  } catch (error) {
    console.error("Error verifying invitation:", error);
    res.status(500).json({
      status: 0,
      msg: "Failed to verify invitation. Please try again.",
    });
  }
};

// Validate invitation token (for frontend validation)
const validateInvitationController = async (req, res) => {
  try {
    const { token } = req.params;

    const invitation = await AdminInvitation.findOne({ token });
    if (!invitation) {
      return res.status(404).json({
        status: 0,
        msg: "Invalid or expired invitation token",
      });
    }

    // Check if invitation is expired
    if (invitation.isExpired || new Date() > invitation.expiresAt) {
      return res.status(400).json({
        status: 0,
        msg: "Invitation has expired",
      });
    }

    // Check if invitation is already accepted
    if (invitation.status === "accepted") {
      return res.status(400).json({
        status: 0,
        msg: "Invitation has already been accepted",
      });
    }

    res.status(200).json({
      status: 1,
      msg: "Invitation is valid",
      invitation: {
        id: invitation._id,
        firstName: invitation.firstName,
        lastName: invitation.lastName,
        email: invitation.email,
        token: invitation.token,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
      },
    });

  } catch (error) {
    console.error("Error validating invitation:", error);
    res.status(500).json({
      status: 0,
      msg: "Failed to validate invitation. Please try again.",
    });
  }
};

// Register admin with invitation
const registerWithInvitationController = async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({
        status: 0,
        msg: "Token and password are required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        status: 0,
        msg: "Password must be at least 8 characters long",
      });
    }

    // Check for uppercase letter
    if (!/[A-Z]/.test(password)) {
      return res.status(400).json({
        status: 0,
        msg: "Password must contain at least one uppercase letter (A-Z)",
      });
    }

    // Check for lowercase letter
    if (!/[a-z]/.test(password)) {
      return res.status(400).json({
        status: 0,
        msg: "Password must contain at least one lowercase letter (a-z)",
      });
    }

    // Check for number
    if (!/\d/.test(password)) {
      return res.status(400).json({
        status: 0,
        msg: "Password must contain at least one number (0-9)",
      });
    }

    // Check for special character
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return res.status(400).json({
        status: 0,
        msg: "Password must contain at least one special character (!@#$%^&*)",
      });
    }

    const invitation = await AdminInvitation.findOne({ token });
    if (!invitation) {
      return res.status(404).json({
        status: 0,
        msg: "Invalid or expired invitation token",
      });
    }

    // Check if invitation is expired
    if (invitation.isExpired || new Date() > invitation.expiresAt) {
      return res.status(400).json({
        status: 0,
        msg: "Invitation has expired",
      });
    }

    // Check if invitation is already accepted
    if (invitation.status === "accepted") {
      return res.status(400).json({
        status: 0,
        msg: "Invitation has already been accepted",
      });
    }

    // Check if email already exists in admin database
    const existingAdmin = await adminDatabase.findOne({ Email: invitation.email });
    if (existingAdmin) {
      return res.status(400).json({
        status: 0,
        msg: "An admin with this email already exists",
      });
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Create new admin
    const newAdmin = new adminDatabase({
      FirstName: invitation.firstName,
      LastName: invitation.lastName,
      Email: invitation.email,
      Password: hashedPassword,
      Role: "admin",
      Role: "admin",
      useEmailLogin: true, // Flag to indicate this admin should use email login
      plainPassword: password
    });

    await newAdmin.save();

    // Update invitation status
    invitation.status = "accepted";
    invitation.acceptedAt = new Date();
    await invitation.save();

    res.status(201).json({
      status: 1,
      msg: "Admin registered successfully",
      admin: {
        id: newAdmin._id,
        firstName: newAdmin.FirstName,
        lastName: newAdmin.LastName,
        email: newAdmin.Email,
        adminID: newAdmin.AdminID,
      },
    });

  } catch (error) {
    console.error("Error registering admin:", error);
    res.status(500).json({
      status: 0,
      msg: "Failed to register admin. Please try again.",
    });
  }
};

module.exports = {
  sendInvitationController,
  getAllInvitationsController,
  cancelInvitationController,
  verifyInvitationController,
  validateInvitationController,
  registerWithInvitationController,
}; 