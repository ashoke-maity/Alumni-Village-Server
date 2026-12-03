const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const adminDatabase = require("../models/adminModel");
const AdminInvitation = require("../models/AdminInvitationModel");
const generateComplexPassword = require("./passwordGenerator");
const { sendInvitationEmail } = require("./emailService");

/**
 * Validates, creates an admin account + accepted invitation record, and sends credentials email.
 * Generates a password and lets the model assign AdminID when omitted by the caller.
 */
async function createAndSendAdminInvitation({ firstName, lastName, email, password, adminId, invitedBy }) {
  const trimmedFirstName = firstName ? String(firstName).trim() : "";
  const trimmedLastName = lastName ? String(lastName).trim() : "";
  const normalizedEmail = email ? String(email).trim().toLowerCase() : "";

  if (!trimmedFirstName || !normalizedEmail) {
    return {
      statusCode: 400,
      body: {
        status: 0,
        msg: "First name and email are required",
      },
    };
  }

  const existingAdmin = await adminDatabase.findOne({ Email: normalizedEmail });
  if (existingAdmin) {
    return {
      statusCode: 400,
      body: {
        status: 0,
        msg: "An admin with this email already exists",
      },
    };
  }

  const existingInvitation = await AdminInvitation.findOne({ email: normalizedEmail });
  if (existingInvitation) {
    return {
      statusCode: 400,
      body: {
        status: 0,
        msg: "An invitation has already been sent to this email",
      },
    };
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 24);

  const rawPassword = (password && String(password).trim()) || generateComplexPassword();
  const hashedPassword = await bcrypt.hash(rawPassword, 10);

  const newAdminData = {
    FirstName: trimmedFirstName,
    LastName: trimmedLastName,
    Email: normalizedEmail,
    Password: hashedPassword,
    plainPassword: rawPassword,
    Role: "admin",
    useEmailLogin: true,
  };
  if (adminId && String(adminId).trim()) {
    newAdminData.AdminID = String(adminId).trim();
  }

  const newAdmin = new adminDatabase(newAdminData);
  await newAdmin.save();

  const invitation = new AdminInvitation({
    firstName: trimmedFirstName,
    lastName: trimmedLastName,
    email: normalizedEmail,
    token,
    expiresAt,
    invitedBy,
    status: "accepted",
    acceptedAt: new Date(),
  });
  try {
    await invitation.save();
  } catch (invError) {
    if (newAdmin._id) {
      await adminDatabase.findByIdAndDelete(newAdmin._id).catch(() => {});
    }
    throw invError;
  }

  try {
    await sendInvitationEmail(
      normalizedEmail,
      trimmedFirstName,
      trimmedLastName,
      token,
      rawPassword,
      newAdmin.AdminID
    );
  } catch (emailError) {
    console.error("Email sending failed:", emailError);
  }

  return {
    statusCode: 201,
    body: {
      status: 1,
      msg: "Invitation sent successfully",
      invitation: {
        _id: invitation._id,
        id: invitation._id,
        firstName: invitation.firstName,
        lastName: invitation.lastName,
        email: invitation.email,
        token: invitation.token,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
      },
    },
  };
}

module.exports = { createAndSendAdminInvitation };
