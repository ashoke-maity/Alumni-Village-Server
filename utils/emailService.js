const nodemailer = require("nodemailer");
require("dotenv").config();

let transporter = null;

const initializeTransporter = () => {
  if (process.env.BREVO_SMTP_SERVER && process.env.BREVO_LOGIN && process.env.BREVO_PASSWORD) {
    if (process.env.BREVO_PASSWORD.startsWith("xkeysib-")) {
      console.log("Brevo API key detected (xkeysib-). Using Brevo HTTP API directly instead of SMTP relay.");
      return;
    }

    try {
      transporter = nodemailer.createTransport({
        host: process.env.BREVO_SMTP_SERVER,
        port: parseInt(process.env.BREVO_SMTP_PORT) || 587,
        secure: false, // false for 587
        auth: {
          user: process.env.BREVO_LOGIN,
          pass: process.env.BREVO_PASSWORD,
        },
      });
      console.log("Nodemailer SMTP relay initialized for Brevo.");
    } catch (err) {
      console.error("Failed to initialize Nodemailer SMTP transporter:", err.message);
    }
  }
};

initializeTransporter();

// Send via Brevo HTTP API using native fetch
const sendMailViaApi = async (to, subject, html, text) => {
  const apiKey = process.env.BREVO_PASSWORD || process.env.BREVO_API_KEY;
  let fromAddress = process.env.EMAIL_FROM || process.env.BREVO_LOGIN || "no-reply@alumniconnect.info";
  if (fromAddress.endsWith("@gamil.com")) {
    fromAddress = fromAddress.replace("@gamil.com", "@gmail.com");
  }

  const payload = {
    sender: { name: "Alumni Village", email: fromAddress },
    to: [{ email: to }],
    subject: subject,
    htmlContent: html,
    textContent: text
  };

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const responseData = await response.json();

  if (!response.ok) {
    throw new Error(responseData.message || `HTTP error! status: ${response.status}`);
  }

  console.log("Email sent successfully via Brevo HTTP API. Message ID:", responseData.messageId);
  return responseData;
};

// Main send mail function with SMTP and API fallbacks
const sendMailFn = async (to, subject, html, text) => {
  const { isSmtpEnabled } = require("../controllers/ControlRoomController");
  const smtpOn = await isSmtpEnabled();
  if (!smtpOn) {
    throw new Error("Email service (SMTP) is currently disabled by the Super Admin.");
  }

  const isApiKey = process.env.BREVO_PASSWORD && process.env.BREVO_PASSWORD.startsWith("xkeysib-");
  
  if (isApiKey) {
    return await sendMailViaApi(to, subject, html, text);
  }

  try {
    if (!transporter) {
      initializeTransporter();
    }
    if (!transporter) {
      throw new Error("SMTP transporter not initialized. Falling back to HTTP API.");
    }

    let fromAddress = process.env.EMAIL_FROM || process.env.BREVO_LOGIN || "no-reply@alumniconnect.info";
    if (fromAddress.endsWith("@gamil.com")) {
      fromAddress = fromAddress.replace("@gamil.com", "@gmail.com");
    }

    const mailOptions = {
      from: `"Alumni Connect" <${fromAddress}>`,
      to: to,
      subject: subject,
      text: text,
      html: html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("Email sent successfully via Brevo SMTP relay: %s", info.messageId);
    return info;
  } catch (smtpError) {
    console.warn("Brevo SMTP relay failed, attempting HTTP API fallback... Error:", smtpError.message);
    try {
      return await sendMailViaApi(to, subject, html, text);
    } catch (apiError) {
      console.error("Brevo API fallback also failed. Error details:", apiError.message);
      throw new Error("Email sending failed on both SMTP and HTTP API: " + apiError.message);
    }
  }
};

const sendAdminResetLink = async ({ to, name, resetLink }) => {
  const subject = "Reset Your Admin Password";
  const html = `
    <p>Hello ${name},</p>
    <p>We received a request to reset the password for your admin account on the <strong>Alumni Connect</strong> platform.</p>
    <p>If you initiated this request, click the button below to set a new password:</p>
    <p>
      <a href="${resetLink}" style="padding: 10px 15px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 5px;">
        Reset Your Password
      </a>
    </p>
    <p>If you did not request a password reset, you can safely ignore this message. No changes will be made to your account.</p>
    <p><strong>Note:</strong> This link will expire in 15 minutes for security purposes.</p>
    <p>Need help? Contact our support team anytime.</p>
    <p>Best regards,<br/>The Alumni Connect Team</p>
  `;
  const text = `
    Hello ${name},

    We received a request to reset your Alumni Connect admin password.

    If you made this request, use the link below to set a new password:
    ${resetLink}

    This link will expire in 15 minutes.

    If you didn't request this, you can safely ignore this email.

    Thank you,
    The Alumni Connect Team
  `;

  await sendMailFn(to, subject, html, text);
};

const sendInvitationEmail = async (email, firstName, lastName, token, password, adminId) => {
  const baseUrl = process.env.ADMIN_CLIENT_ROUTE || "http://localhost:5174";
  const invitationLink = `${baseUrl}/admin-portal/admin/login`;

  const subject = "Invitation to Access the Administrative Portal of Alumni Village";

  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const passwordDisplay = password || "As generated by developer";

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6; color: #333;">
      <p>Respected ${fullName},</p>

      <p>We hope this message finds you well.</p>

      <p>We would like to extend an invitation to access the <a href="${invitationLink}" style="font-weight: bold; color: #2563eb; text-decoration: none;">Administrative Portal</a> of <strong>TIG-ALUMNI Village</strong>, developed to centrally manage official communications, events, opportunities, and other institutional updates.</p>

      <p>The portal has been designed to support streamlined administration and ensure structured dissemination of information within the campus community. Your guidance and oversight as an administrator would be invaluable to the effective functioning of this platform.</p>

      <p>Access credentials for the administrative portal have been prepared and are provided below for your reference:</p>

      <div style="background-color: #f9fafb; padding: 15px; border-radius: 5px; border: 1px solid #e5e7eb; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Admin ID:</strong> ${adminId || 'Not specified'}</p>
        <p style="margin: 5px 0;"><strong>Login Email:</strong> ${email}</p>
        <p style="margin: 5px 0;"><strong>Password:</strong> ${passwordDisplay}</p>
        <p style="margin: 5px 0; font-size: 0.9em; color: #666;">(Link: <a href="${invitationLink}" style="color: #2563eb;">${invitationLink}</a>)</p>
      </div>

      <p>We sincerely look forward to your kind cooperation and guidance.</p>

      <p>Warm Regards,<br>Techno India Group</p>
    </div>
  `;

  const text = `
    Respected ${fullName},

    We hope this message finds you well.

    We would like to extend an invitation to access the Administrative Portal of ALUMNI Village, developed to centrally manage official communications, events, opportunities, and other institutional updates.

    The portal has been designed to support streamlined administration and ensure structured dissemination of information within the campus community. Your guidance and oversight as an administrator would be invaluable to the effective functioning of this platform.

    Access credentials for the administrative portal have been prepared and are provided below for your reference:

    Admin ID: ${adminId || 'Not specified'}
    Login Email: ${email}
    Password: ${passwordDisplay}
    Link: ${invitationLink}

    We sincerely look forward to your kind cooperation and guidance.

    Warm Regards,
    Techno India Group
  `;

  await sendMailFn(email, subject, html, text);
};

const sendUserInvitationEmail = async (
  email,
  firstName,
  lastName,
  token,
  password,
  role
) => {
  const baseUrl =
    process.env.CLIENT_ROUTE;
  const invitationLink = `${baseUrl}/accept-invite?token=${token}`;

  let salutation = "Respected Sir/Ma'am";
  if (role === "alumni") {
    salutation = "Respected Alumni";
  } else if (role === "student") {
    salutation = "Dear Student";
  } else if (role === "faculty") {
    salutation = "Respected Sir/Ma'am";
  }

  const subject = "Invitation to the official Digital Connectivity Platform of Techno India Group: Access Credentials";

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
      <p>${salutation},</p>

      <p>This is to formally inform you that ALUMNI VILLAGE has been established as the official digital platform of Techno India Group to facilitate structured communication, information sharing, and professional engagement among the former and current members of the organization.</p>

      <p>Your account has been created on the platform. The login credentials are provided below:</p>

      <p>
        <strong>Registered Email:</strong> ${email}<br>
        <strong>Password:</strong> ${password}
      </p>

      <p>You are requested to access the platform using the link provided below and complete the onboarding process, in accordance with the prescribed guidelines.</p>

      <div style="margin: 20px 0;">
        <a href="${invitationLink}" style="background-color: #2563eb; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Accept Invitation</a>
      </div>
      
      <p style="font-size: 0.9em; color: #555;">(Link: <a href="${invitationLink}">${invitationLink}</a>)</p>

      <p>Your cooperation and participation are duly expected.</p>

      <p>Yours faithfully,<br>Techno India Group</p>
    </div>
  `;

  const text = `
${salutation},

This is to formally inform you that ALUMNI VILLAGE has been established as the official digital platform of Techno India Group to facilitate structured communication, information sharing, and professional engagement among the former and current members of the organization.

Your account has been created on the platform. The login credentials are provided below:

Registered Email: ${email}
Password: ${password}

You are requested to access the platform using the link provided below and complete the onboarding process, in accordance with the prescribed guidelines.

Accept Invitation: ${invitationLink}

Your cooperation and participation are duly expected.

Yours faithfully,
Techno India Group
  `;

  await sendMailFn(email, subject, html, text);
};

module.exports = {
  sendAdminResetLink,
  sendInvitationEmail,
  sendUserInvitationEmail,
};
