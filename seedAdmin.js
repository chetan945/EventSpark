// seedAdmin.js — run this once to create/update your admin login credentials
// Usage: node seedAdmin.js <username> <password>

require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

const username = process.argv[2];
const password = process.argv[3];

if (!username || !password || password.length < 8 || password.length > 128) {
  console.log('Usage: node seedAdmin.js <username> <password> (password must be 8–128 characters)');
  process.exit(1);
}

(async () => {
  try {
    await db.ready;
    const hash = bcrypt.hashSync(password, 12);
    const existing = await db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username);
    if (existing) {
      await db.prepare('UPDATE admin_users SET password_hash = ? WHERE username = ?').run(hash, username);
      console.log(`✅ Admin user '${username}' password updated successfully.`);
    } else {
      await db.prepare('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)').run(username, hash);
      console.log(`✅ Admin user '${username}' created. You can now log in to the Admin Portal (admin.html).`);
    }
  } catch (err) {
    console.error(`❌ Could not configure admin user: ${err.message}`);
    process.exitCode = 1;
  }
})();
