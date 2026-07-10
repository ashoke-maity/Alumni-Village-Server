const fs = require('fs');
const path = require('path');
require('dotenv').config();

console.log("=== BREVO SMTP DIAGNOSTIC SUITE ===");
console.log("SMTP Server:", process.env.BREVO_SMTP_SERVER);
console.log("SMTP Port:", process.env.BREVO_SMTP_PORT);

const login = process.env.BREVO_LOGIN || '';
const password = process.env.BREVO_PASSWORD || '';

console.log("Loaded Login:", login);
console.log("Loaded Password (length " + password.length + "):", password ? password.substring(0, 10) + '...' : 'MISSING');

// Physically read .env
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  console.log("\n--- File Content ---");
  console.log(content);
} else {
  console.log("\nWARNING: .env file not found at " + envPath);
}

process.exit(0);
