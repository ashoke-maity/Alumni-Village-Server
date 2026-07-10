const nodemailer = require("nodemailer");
require("dotenv").config();

async function test() {
  console.log("=== NODEMAILER BREVO DIRECT DIAGNOSTIC ===");
  console.log("Login:", process.env.BREVO_LOGIN);
  console.log("Password Length:", process.env.BREVO_PASSWORD ? process.env.BREVO_PASSWORD.length : 0);
  
  // Try sending using corrected EMAIL_FROM
  const transporter = nodemailer.createTransport({
    host: "smtp-relay.brevo.com",
    port: 587,
    secure: false,
    auth: {
      user: process.env.BREVO_LOGIN,
      pass: process.env.BREVO_PASSWORD,
    },
  });

  const mailOptions = {
    from: `"Alumni Connect" <alumnivillagesupport@gmail.com>`, // override sender to gmail.com
    to: "ashokemaity092@gmail.com",
    subject: "SMTP Diagnostic Test",
    text: "This is a direct test of the Brevo SMTP connection after correcting the sender email.",
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log("SUCCESS! Message sent: %s", info.messageId);
  } catch (error) {
    console.error("FAILED! Error details:", error);
  }
  process.exit(0);
}

test();
