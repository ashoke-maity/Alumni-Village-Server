const adminDatabase = require('../models/adminModel');
const bcrypt = require('bcryptjs');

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
      ProfileImage: 1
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
      ProfileImage: admin.ProfileImage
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

// Update admin online status
const updateAdminOnlineStatusController = async (req, res) => {
  try {
    const { adminId, isOnline } = req.body;
    const currentAdminId = req.admin._id; // From auth middleware

    if (!adminId) {
      return res.status(400).json({
        status: 0,
        msg: "Admin ID is required"
      });
    }

    // Only allow admins to update their own status
    if (adminId !== currentAdminId.toString()) {
      return res.status(403).json({
        status: 0,
        msg: "You can only update your own online status"
      });
    }

    const updateData = {
      isOnline: isOnline,
      lastSeen: isOnline ? null : new Date()
    };

    const updatedAdmin = await adminDatabase.findByIdAndUpdate(
      adminId,
      updateData,
      { new: true }
    );

    if (!updatedAdmin) {
      return res.status(404).json({
        status: 0,
        msg: "Admin not found"
      });
    }

    res.status(200).json({
      status: 1,
      msg: "Online status updated successfully",
      admin: {
        _id: updatedAdmin._id,
        isOnline: updatedAdmin.isOnline,
        lastSeen: updatedAdmin.lastSeen
      }
    });

  } catch (error) {
    console.error('Error updating admin online status:', error);
    res.status(500).json({
      status: 0,
      msg: "Failed to update online status. Please try again."
    });
  }
};

// Delete admin
const deleteAdminController = async (req, res) => {
  try {
    const { adminId } = req.params;
    const currentAdminId = req.admin._id; // From auth middleware

    if (!adminId) {
      return res.status(400).json({
        status: 0,
        msg: "Admin ID is required"
      });
    }

    // Prevent admin from deleting themselves
    if (adminId === currentAdminId.toString()) {
      return res.status(400).json({
        status: 0,
        msg: "You cannot delete your own account"
      });
    }

    const adminToDelete = await adminDatabase.findById(adminId);
    if (!adminToDelete) {
      return res.status(404).json({
        status: 0,
        msg: "Admin not found"
      });
    }

    // Check if this is the last admin (prevent deleting all admins)
    const totalAdmins = await adminDatabase.countDocuments();
    if (totalAdmins <= 1) {
      return res.status(400).json({
        status: 0,
        msg: "Cannot delete the last admin account"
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
    const currentAdminId = req.admin._id; // From auth middleware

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

    // Prevent admin from changing their own password through this endpoint
    if (adminId === currentAdminId.toString()) {
      return res.status(400).json({
        status: 0,
        msg: "You cannot change your own password through this endpoint. Use the profile settings instead."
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
    const updatedAdmin = await adminDatabase.findByIdAndUpdate(
      adminId,
      { Password: hashedPassword },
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

module.exports = {
  getAllAdminsController,
  updateAdminOnlineStatusController,
  deleteAdminController,
  changeAdminPasswordController
}; 