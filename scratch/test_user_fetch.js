const { pool, dbConnect } = require('../config/db');
const userDatabase = require('../models/userModel');

async function test() {
  await dbConnect();
  try {
    const userId = '83ee98f1-67cf-4415-b4df-344d6aabec4b';
    
    // Simulate what the controller receives
    const profile = {
      FirstName: "Ayush",
      LastName: "Gupta",
      Email: "ashokemaity853@gmail.com",
      Phone: "9876543210",
      Location: "Kolkata, India",
      Title: "Software Engineer",
      Bio: "This is my updated bio with at least 20 characters long.",
      PassoutYear: "2026",
      profileImage: null,
      gender: "male",
      dateOfBirth: "2000-01-01",
      permanentAddress: "Permanent Address",
      currentAddress: "Current Address",
      alternateEmail: "alt@gmail.com",
      rollNumber: "221003003071",
      course: "B.Tech",
      department: "CSE-AIML",
      semester: "8",
      currentYear: "4",
      section: "A",
      batch: "2026",
      cgpa: "9.0",
      Skills: ["JavaScript", "React", "Node.js"],
      Experience: [],
      Education: [],
      SocialLinks: {
        LinkedIn: "https://linkedin.com",
        GitHub: "https://github.com",
        Twitter: "",
        Portfolio: ""
      }
    };

    let updateData = {};
    const profileData = profile; // Simulating JSON.parse(req.body.profileData)

    if (profileData.FirstName) updateData.FirstName = profileData.FirstName;
    if (profileData.LastName) updateData.LastName = profileData.LastName;
    if (profileData.Email) updateData.Email = profileData.Email;
    if (profileData.Phone) updateData.Phone = profileData.Phone;
    if (profileData.Location) updateData.Location = profileData.Location;
    if (profileData.Title) updateData.Title = profileData.Title;
    if (profileData.Bio) updateData.bio = profileData.Bio;
    if (profileData.PassoutYear) updateData.PassoutYear = profileData.PassoutYear;
    if (profileData.Skills) updateData.Skills = profileData.Skills;
    if (profileData.Experience) updateData.Experience = profileData.Experience;
    if (profileData.Education) updateData.Education = profileData.Education;
    if (profileData.SocialLinks) updateData.SocialLinks = profileData.SocialLinks;

    console.log("=== SIMULATED UPDATE DATA ===");
    console.log(updateData);

    const updatedUser = await userDatabase.findByIdAndUpdate(
      userId,
      updateData,
      { new: true }
    );

    console.log("=== UPDATE SUCCESS ===");
    console.log(updatedUser);
  } catch (err) {
    console.error("=== UPDATE ERROR ===");
    console.error(err);
  }
  process.exit(0);
}

test();
