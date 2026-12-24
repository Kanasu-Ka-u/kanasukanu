// POST /api/send-otp  { name, email, school, role }
// Generates a 6-digit OTP, emails it via Resend, and returns a signed
// token (HMAC of email+otp+expiry). The OTP itself is only ever sent by
// email (or, in demo mode only, returned to the browser for testing).
// No database needed: verify-otp.js recomputes the same signature.
//
// Env vars (set in Vercel > Project > Settings > Environment Variables):
//   SENDGRID_API_KEY no-domain path: free SendGrid key. Sender must be a
//                    Single Sender Identity verified in SendGrid
//                    (default: kanasukanu@outlook.com) — no domain needed.
//   RESEND_API_KEY   alternative if you later verify a domain in Resend.
//   OTP_FROM         sender address (SendGrid: the verified single sender,
//                    default kanasukanu@outlook.com; Resend:
//                    "Name <no-reply@yourdomain.com>" on a verified domain)
//   OTP_SECRET       long random string used to sign OTPs (set a real one!)
//   ALLOW_DEMO_OTP   "true" to return the OTP in the response for testing
const crypto = require('crypto');

const OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Best-effort in-memory rate limit (per warm serverless instance).
const hits = new Map();
function rateLimited(email) {
  const now = Date.now();
  const list = (hits.get(email) || []).filter(function (t) { return now - t < 3600e3; });
  list.push(now);
  hits.set(email, list);
  return list.length > 5;
}

function getSecret() {
  return process.env.OTP_SECRET || process.env.SENDGRID_API_KEY || process.env.RESEND_API_KEY || 'dev-only-change-this-secret';
}
function sign(email, otp, exp) {
  return crypto.createHmac('sha256', getSecret())
    .update(email.toLowerCase() + '|' + otp + '|' + exp).digest('hex');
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
// Returns true if an email provider is configured and accepted the mail,
// false if no provider is configured. Throws on provider errors.
async function sendEmail(msg) {
  if (process.env.SENDGRID_API_KEY) {
    const r = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + process.env.SENDGRID_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: msg.to }] }],
        from: { email: fromEmail(), name: 'Kanasu Kaadu Tools' },
        subject: msg.subject,
        content: [
          { type: 'text/plain', value: msg.text },
          { type: 'text/html', value: msg.html || msg.text }
        ]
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
        to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html
      })
    });
    if (!r.ok) throw new Error('Resend ' + r.status + ' ' + await r.text());
    return true;
  }
  return false;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const body = parseBody(req);
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  if (name.length < 2) return res.status(400).json({ ok: false, error: 'Please enter your full name.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  if (rateLimited(email)) return res.status(429).json({ ok: false, error: 'Too many codes requested for this email. Please wait a while and try again.' });

  const otp = String(crypto.randomInt(100000, 1000000));
  const exp = Date.now() + OTP_TTL_MS;
  const token = sign(email, otp, exp);

  let sent = false;
  try {
    sent = await sendEmail({
      to: email,
      subject: 'Your verification code: ' + otp,
      text: 'Hi ' + name + ',\n\nYour verification code for Free AI Tools for Schools is: ' + otp +
        '\n\nIt expires in 10 minutes. If you did not request this, please ignore this email.\n',
      html: '<div style="font-family:sans-serif;max-width:480px">' +
        '<h2 style="margin:0 0 8px">Verify your email</h2>' +
        '<p>Hi ' + name + ', use this code to continue to <b>Free AI Tools for Schools</b>:</p>' +
        '<p style="font-size:34px;font-weight:800;letter-spacing:8px;margin:16px 0">' + otp + '</p>' +
        '<p style="color:#666">It expires in 10 minutes. If you did not request this, please ignore this email.</p></div>'
    });
  } catch (e) {
    console.error('OTP email failed:', e.message);
    return res.status(502).json({ ok: false, error: 'Could not send the verification email. Please try again in a few minutes.' });
  }
  if (sent) return res.status(200).json({ ok: true, token: token, exp: exp });

  // No email provider configured: demo mode so the owner can test the flow.
  // Enable explicitly with ALLOW_DEMO_OTP=true (local dev is also allowed).
  if (process.env.ALLOW_DEMO_OTP === 'true' || process.env.NODE_ENV !== 'production') {
    return res.status(200).json({ ok: true, demo: true, demoOtp: otp, token: token, exp: exp });
  }
  return res.status(503).json({ ok: false, error: 'Email verification is not configured yet. Please ask the site owner to set SENDGRID_API_KEY in Vercel.' });
};
