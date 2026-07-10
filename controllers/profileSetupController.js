const userDatabase = require("../models/userModel");
const jwt = require("jsonwebtoken");
const dotenv = require("dotenv").config();

// Handle profile setup submission
const setupProfile = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ status: 0, msg: "Unauthorized" });
    }

    const {
      bio,
      phoneNumber,
      contactNumber,
      collegeName,
      yearOfPassout,
      collegeStatus,
      startingYear,
      department,
      dateOfJoining,
      gender,
      dateOfBirth,
      emailAddress,
      alternateEmail,
      currentAddress,
      permanentAddress,
      linkedIn,
      github,
      twitter,
      portfolio,
      technicalSkills,
      softSkills,
      interests,
      domainExpertise,
      rollNumber,
      course,
      specialization,
      currentYear,
      section,
      accommodation,
      cgpa,
      certifications,
      workshops,
      projects,
      researchPapers,
      hackathons,
      resume,
      internshipExperience,
      lookingFor,
      emergencyContactName,
      emergencyContactNumber,
      emergencyContactRelationship,
      currentJobStatus,
      companyName,
      jobTitle,
      industry,
      yearsOfExperience,
      officeLocation,
      employmentType,
      startupName,
      startupRole,
      startupWebsite,
      startupDomain,
      universityName,
      universityCountry,
      higherStudiesCourse,
      thesisArea,
      availableFor,
      professionalSummary,
      publications,
      patents,
      awards,
      collegeAchievements,
      employeeId,
      designation,
      yearsOfExperienceFaculty,
      joiningYear,
      highestQualification,
      officeRoomNumber,
      consultationHours,
      subjectsTaught,
      areasOfExpertise,
      researchPublications,
      booksAuthored,
      projectsGuided,
      fundedProjects,
      researchInterests,
      professionalMemberships,
    } = req.body;

    // Basic validation
    if (!bio || bio.trim().length < 20) {
      return res.status(400).json({ status: 0, msg: "Bio must be at least 20 characters" });
    }
    // Phone number is optional; if provided, it must be 10 digits after removing non-digits
    if (phoneNumber) {
      const cleanedPhone = String(phoneNumber).replace(/\D/g, "");
      if (!/^\d{10}$/.test(cleanedPhone)) {
        return res.status(400).json({ status: 0, msg: "Phone number must be 10 digits" });
      }
    }
    // collegeName validation removed

    if (!collegeStatus) {
      return res.status(400).json({ status: 0, msg: "College status is required" });
    }

    // Status-specific validation
    // Status-specific validation
    const passoutYearVal = yearOfPassout || req.body.expectedGraduationYear;
    if (collegeStatus !== "faculty" && !passoutYearVal) {
      return res.status(400).json({ status: 0, msg: "Year of passout is required" });
    }
    if (collegeStatus === "student") {
      const startYearVal = startingYear || req.body.yearOfAdmission;
      if (!startYearVal) {
        return res.status(400).json({ status: 0, msg: "Starting year is required for students" });
      }
      if (!department || !department.trim()) {
        return res.status(400).json({ status: 0, msg: "Department is required for students" });
      }
    }
    if (collegeStatus === "faculty" && !dateOfJoining && !joiningYear) {
      return res.status(400).json({ status: 0, msg: "Date of joining is required for faculty" });
    }

    const update = {
      bio: bio.trim(),
      // collegeName: collegeName.trim(), // removed
      collegeStatus,
      profileSetupComplete: true,
    };

    // Only set phoneNumber if provided
    const phoneVal = contactNumber || phoneNumber;
    if (phoneVal) {
      update.phoneNumber = String(phoneVal).replace(/\D/g, "");
    }

    if (emailAddress) {
      const sanitizedEmail = String(emailAddress).trim().toLowerCase();
      update.Email = sanitizedEmail;
    }

    if (alternateEmail) update.alternateEmail = String(alternateEmail).trim();
    if (currentAddress) update.currentAddress = String(currentAddress).trim();
    if (permanentAddress) update.permanentAddress = String(permanentAddress).trim();
    if (gender) update.gender = String(gender).trim();
    if (dateOfBirth) update.dateOfBirth = new Date(dateOfBirth);
    if (linkedIn) update.linkedIn = String(linkedIn).trim();
    if (github) update.github = String(github).trim();
    if (twitter) update.twitter = String(twitter).trim();
    if (portfolio) update.portfolio = String(portfolio).trim();
    if (Array.isArray(technicalSkills)) update.technicalSkills = technicalSkills.filter(Boolean);
    if (Array.isArray(softSkills)) update.softSkills = softSkills.filter(Boolean);
    if (interests) update.interests = String(interests).trim();
    if (domainExpertise) update.domainExpertise = String(domainExpertise).trim();
    if (rollNumber) update.rollNumber = String(rollNumber).trim();
    if (course) update.course = String(course).trim();
    if (specialization) update.specialization = String(specialization).trim();
    if (currentYear) update.currentYear = String(currentYear).trim();
    if (section) update.section = String(section).trim();
    if (accommodation) update.accommodation = String(accommodation).trim();
    if (cgpa !== undefined) update.cgpa = Number(cgpa);
    if (Array.isArray(certifications)) update.certifications = certifications.filter(Boolean);
    if (workshops) update.workshops = String(workshops).trim();
    if (projects) update.projects = String(projects).trim();
    if (researchPapers) update.researchPapers = String(researchPapers).trim();
    if (hackathons) update.hackathons = String(hackathons).trim();
    if (resume) update.resume = String(resume).trim();
    if (internshipExperience) update.internshipExperience = String(internshipExperience).trim();
    if (Array.isArray(lookingFor)) update.lookingFor = lookingFor.filter(Boolean);
    if (emergencyContactName) update.emergencyContactName = String(emergencyContactName).trim();
    if (emergencyContactNumber) update.emergencyContactNumber = String(emergencyContactNumber).replace(/\D/g, "");
    if (emergencyContactRelationship) update.emergencyContactRelationship = String(emergencyContactRelationship).trim();
    if (currentJobStatus) update.currentJobStatus = String(currentJobStatus).trim();
    if (companyName) update.companyName = String(companyName).trim();
    if (jobTitle) update.jobTitle = String(jobTitle).trim();
    if (industry) update.industry = String(industry).trim();
    if (yearsOfExperience !== undefined) update.yearsOfExperience = Number(yearsOfExperience);
    if (officeLocation) update.officeLocation = String(officeLocation).trim();
    if (employmentType) update.employmentType = String(employmentType).trim();
    if (startupName) update.startupName = String(startupName).trim();
    if (startupRole) update.startupRole = String(startupRole).trim();
    if (startupWebsite) update.startupWebsite = String(startupWebsite).trim();
    if (startupDomain) update.startupDomain = String(startupDomain).trim();
    if (universityName) update.universityName = String(universityName).trim();
    if (universityCountry) update.universityCountry = String(universityCountry).trim();
    if (higherStudiesCourse) update.higherStudiesCourse = String(higherStudiesCourse).trim();
    if (thesisArea) update.thesisArea = String(thesisArea).trim();
    if (Array.isArray(availableFor)) update.availableFor = availableFor.filter(Boolean);
    if (professionalSummary) update.professionalSummary = String(professionalSummary).trim();
    if (publications) update.publications = String(publications).trim();
    if (patents) update.patents = String(patents).trim();
    if (awards) update.awards = String(awards).trim();
    if (collegeAchievements) update.collegeAchievements = String(collegeAchievements).trim();
    if (employeeId) update.employeeId = String(employeeId).trim();
    if (designation) update.designation = String(designation).trim();
    if (yearsOfExperienceFaculty !== undefined) update.yearsOfExperienceFaculty = Number(yearsOfExperienceFaculty);
    if (joiningYear !== undefined) update.joiningYear = Number(joiningYear);
    if (highestQualification) update.highestQualification = String(highestQualification).trim();
    if (officeRoomNumber) update.officeRoomNumber = String(officeRoomNumber).trim();
    if (consultationHours) update.consultationHours = String(consultationHours).trim();
    if (Array.isArray(subjectsTaught)) update.subjectsTaught = subjectsTaught.filter(Boolean);
    if (areasOfExpertise) update.areasOfExpertise = String(areasOfExpertise).trim();
    if (researchPublications) update.researchPublications = String(researchPublications).trim();
    if (booksAuthored) update.booksAuthored = String(booksAuthored).trim();
    if (projectsGuided) update.projectsGuided = String(projectsGuided).trim();
    if (fundedProjects) update.fundedProjects = String(fundedProjects).trim();
    if (researchInterests) update.researchInterests = String(researchInterests).trim();
    if (professionalMemberships) update.professionalMemberships = String(professionalMemberships).trim();
    if (req.body.profileImage) update.profileImage = String(req.body.profileImage).trim();

    // Map frontend aliases to backend model fields
    if (req.body.linkedin) update.linkedIn = String(req.body.linkedin).trim();
    if (req.body.portfolioWebsite) update.portfolio = String(req.body.portfolioWebsite).trim();
    if (req.body.hostelDayScholar) update.accommodation = String(req.body.hostelDayScholar).trim();
    if (req.body.achievementsDuringCollege) update.collegeAchievements = String(req.body.achievementsDuringCollege).trim();
    if (req.body.currentCompanyName) update.companyName = String(req.body.currentCompanyName).trim();
    if (req.body.country) update.universityCountry = String(req.body.country).trim();
    if (req.body.courseProgram) update.higherStudiesCourse = String(req.body.courseProgram).trim();
    if (req.body.thesisResearchArea) update.thesisArea = String(req.body.thesisResearchArea).trim();
    if (req.body.emergencyContactRelation) update.emergencyContactRelationship = String(req.body.emergencyContactRelation).trim();
    if (req.body.batch) update.batch = String(req.body.batch).trim();

    if (collegeStatus !== "faculty") {
      // Use passoutYearVal defined above
      const passoutYearVal = yearOfPassout || req.body.expectedGraduationYear;
      if (passoutYearVal) update.yearOfPassout = Number(passoutYearVal);
    }
    if (collegeStatus === "student") {
      const startYearVal = startingYear || req.body.yearOfAdmission;
      if (startYearVal) update.startingYear = Number(startYearVal);
      update.department = department.trim();
    }
    if (collegeStatus === "faculty") {
      if (dateOfJoining) {
        update.dateOfJoining = new Date(dateOfJoining);
      } else if (joiningYear) {
        update.dateOfJoining = new Date(`${joiningYear}-01-01`);
      }
    }

    const updatedUser = await userDatabase.findByIdAndUpdate(userId, update, { new: true });

    if (!updatedUser) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const token = jwt.sign(
      {
        id: updatedUser._id,
        Role: updatedUser.Role,
        FirstName: updatedUser.FirstName,
        LastName: updatedUser.LastName,
        Email: updatedUser.Email,
        tokenVersion: updatedUser.tokenVersion,
        profileSetupComplete: updatedUser.profileSetupComplete,
      },
      process.env.JWT_SECRET,
      { expiresIn: "365d" }
    );

    return res.status(200).json({ status: 1, msg: "Profile setup complete", user: updatedUser, token });
  } catch (err) {
    console.error("Profile Setup Error:", err);
    return res.status(500).json({ status: 0, msg: "Server error" });
  }
};

module.exports = { setupProfile };
