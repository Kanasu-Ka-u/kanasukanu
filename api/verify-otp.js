// POST /api/verify-otp  { name, email, school, role, otp, token, exp }
// Recomputes the HMAC signature from send-otp.js and compares it in
// constant time. On success it (best-effort) notifies the owner:
//   - emails OWNER_EMAIL via SendGrid/Resend (if a mail key is set), and/or
//   - POSTs the registration JSON to REGISTRATION_WEBHOOK_URL
//     (e.g. a Google Apps Script URL that appends to a Google Sheet).
// A failed notification never blocks a correct OTP.
const crypto = require('crypto');

function getSecret() {
  return process.env.OTP_SECRET || process.env.SENDGRID_API_KEY || process.env.RESEND_API_KEY || 'dev-only-change-this-secret';
}
function sign(email, otp, exp) {
  return crypto.createHmac('sha256', getSecret())
    .update(String(email).toLowerCase() + '|' + otp + '|' + exp).digest('hex');
}
function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return req.body;
}
function fromEmail() {
  const raw = process.env.OTP_FROM || 'kanasukanu@outlook.com';
  const m = raw.match(/<([^>]+)>/);
  return (m ? m[1] : raw).trim();
}
// Same sender logic as send-otp.js. Returns false if no provider configured.
async function sendEmail(msg) {
  if (process.env.SENDGRID_API_KEY) {
    const r = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + process.env.SENDGRID_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: msg.to }] }],
        from: { email: fromEmail(), name: 'Kanasu Kaadu Tools' },
        subject: msg.subject,
        content: [{ type: 'text/plain', value: msg.text }]
      })
    });
    if (!r.ok) throw new Error('SendGrid ' + r.status + ' ' + await r.text());
    return true;
  }
  if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.OTP_FROM || 'Kanasu Kaadu Tools <onboarding@resend.dev>',
        to: [msg.to], subject: msg.subject, text: msg.text
      })
    });
    if (!r.ok) throw new Error('Resend ' + r.status + ' ' + await r.text());
    return true;
  }
  return false;
}
function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

async function notifyOwner(reg) {
  const tasks = [];
  if (process.env.REGISTRATION_WEBHOOK_URL) {
    tasks.push(fetch(process.env.REGISTRATION_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reg)
    }).catch(function (e) { console.error('Registration webhook failed:', e.message); }));
  }
  if (process.env.OWNER_EMAIL) {
    tasks.push(sendEmail({
      to: process.env.OWNER_EMAIL,
      subject: 'New registration: ' + reg.email,
      text: 'New verified registration for Free AI Tools for Schools\n\n' +
        'Name: ' + reg.name + '\nEmail: ' + reg.email + '\nRole: ' + reg.role +
        '\nSchool/Org: ' + (reg.school || '-') + '\nVerified at: ' + reg.verifiedAt + '\n'
    }).catch(function (e) { console.error('Owner notify email failed:', e.message); }));
  }
  await Promise.all(tasks);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const body = parseBody(req);
  const email = String(body.email || '').trim().toLowerCase();
  const otp = String(body.otp || '').trim();
  const exp = Number(body.exp || 0);
  if (!email || !/^\d{6}$/.test(otp) || !exp) {
    return res.status(400).json({ ok: false, error: 'Please enter the 6-digit code from your email.' });
  }
  if (Date.now() > exp) {
    return res.status(401).json({ ok: false, error: 'This code has expired. Please request a new one.' });
  }
  const expected = sign(email, otp, exp);
  if (!safeEqual(expected, body.token)) {
    return res.status(401).json({ ok: false, error: 'Incorrect code. Please check the code in your email and try again.' });
  }
  const reg = {
    name: String(body.name || '').trim(),
    email: email,
    school: String(body.school || '').trim(),
    role: String(body.role || '').trim(),
    verifiedAt: new Date().toISOString()
  };
  await notifyOwner(reg);
  return res.status(200).json({ ok: true, registration: reg });
};
