const nodemailer = require('nodemailer');


let transporterPromise = null;

async function getTransporter() {
  if (transporterPromise) return transporterPromise;

  transporterPromise = (async () => {
    if (process.env.SMTP_HOST && process.env.SMTP_USER) {
      return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
    }

    // Fallback to Ethereal test account for development
    const testAccount = await nodemailer.createTestAccount();
    return nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: { user: testAccount.user, pass: testAccount.pass }
    });
  })();

  return transporterPromise;
}

async function sendOtpEmail(to, subject, text, html) {
  try {
    
    const transporter = await getTransporter();
    const from = process.env.SMTP_USER;
    const info = await transporter.sendMail({ from, to, subject, text, html });

    // If using Ethereal (or test transport), get preview URL
    let previewUrl = null;
    try {
      previewUrl = nodemailer.getTestMessageUrl(info) || null;
      if (previewUrl) console.log('[Mail Preview]', previewUrl);
    } catch (e) {}

    return { info, previewUrl };
  } catch (err) {
    console.error('Failed to send email', err);
    throw err;
  }
}

module.exports = { sendOtpEmail };
