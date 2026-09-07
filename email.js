// email.js — sends confirmation ticket email with embedded QR code, contact emails, and newsletter welcome
const nodemailer = require('nodemailer');
const QRCode = require('qrcode');

function getTransporter() {
  const user = process.env.EMAIL_USER || process.env.SMTP_USER;
  const pass = process.env.EMAIL_PASS || process.env.SMTP_PASS;
  if (!user || !pass) return null;

  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_PORT || '587') === '465',
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

async function sendTicketEmail(reg) {
  try {
    const qrPayload = JSON.stringify({
      ticketCode: reg.ticket_code,
      event: reg.event_name,
      name: `${reg.first_name} ${reg.last_name}`,
      tickets: reg.ticket_count,
      tier: reg.tier_name || 'General Pass'
    });

    const qrBuffer = await QRCode.toBuffer(qrPayload, { width: 300, margin: 2 });
    const transporter = getTransporter();

    if (!transporter) {
      console.log(`[SIMULATED EMAIL] Ticket ${reg.ticket_code} confirmed for ${reg.email}. (Email transport skipped — configure EMAIL_USER & EMAIL_PASS in .env to send real emails)`);
      return { simulated: true, ticketCode: reg.ticket_code };
    }

    const html = `
      <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 540px; margin: 0 auto; background: #0c0c10; color: #f5f5f1; border: 1px solid #282832; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #ccff00 0%, #101014 100%); padding: 28px 24px; text-align: center; color: #08080a;">
          <h1 style="margin: 0; font-size: 26px; font-weight: 800; letter-spacing: 0.05em;">⚡ EVENTSPARK</h1>
          <p style="margin: 6px 0 0; font-size: 13px; font-weight: 600; text-transform: uppercase;">Official Authenticated Entry Pass</p>
        </div>
        <div style="padding: 28px 24px;">
          <h2 style="margin-top:0; color:#fff; font-size: 20px;">${reg.event_name}</h2>
          <table style="width:100%; font-size: 14px; color:#ddd; border-collapse: collapse; margin-top: 16px;">
            <tr style="border-bottom: 1px solid #222;"><td style="padding:10px 0; color:#888;">Ticket Pass Code</td><td style="text-align:right; font-weight:bold; color: #ccff00; font-family: monospace;">${reg.ticket_code}</td></tr>
            <tr style="border-bottom: 1px solid #222;"><td style="padding:10px 0; color:#888;">Access Tier</td><td style="text-align:right; font-weight:bold;">${reg.tier_name || 'General Pass'}</td></tr>
            <tr style="border-bottom: 1px solid #222;"><td style="padding:10px 0; color:#888;">Pass Holder</td><td style="text-align:right;">${reg.first_name} ${reg.last_name}</td></tr>
            <tr style="border-bottom: 1px solid #222;"><td style="padding:10px 0; color:#888;">Email</td><td style="text-align:right;">${reg.email}</td></tr>
            <tr style="border-bottom: 1px solid #222;"><td style="padding:10px 0; color:#888;">Phone</td><td style="text-align:right;">${reg.phone || 'N/A'}</td></tr>
            <tr style="border-bottom: 1px solid #222;"><td style="padding:10px 0; color:#888;">Passes / Seats</td><td style="text-align:right; font-weight:bold;">${reg.ticket_count}</td></tr>
            <tr><td style="padding:10px 0; color:#888;">Total Amount</td><td style="text-align:right; font-weight:bold; color: #fff;">₹${((reg.amount || 0) / 100).toLocaleString('en-IN')}</td></tr>
          </table>
          <div style="text-align:center; margin-top:28px; padding: 20px; background: #16161e; border-radius: 8px;">
            <img src="cid:ticketqr" alt="Ticket QR" width="200" height="200" style="border-radius: 6px; display: block; margin: 0 auto;" />
            <p style="font-size:12px; color:#999; margin:12px 0 0; font-family: monospace;">Present this holographic QR code at the entrance turnstile</p>
          </div>
        </div>
        <div style="background:#08080a; padding:16px; text-align:center; font-size:11px; color:#666; border-top: 1px solid #1a1a22;">
          EventSpark International Curatorial Collective // Code & Identity Registered
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"EventSpark" <${process.env.MAIL_FROM || process.env.EMAIL_USER || process.env.SMTP_USER}>`,
      to: reg.email,
      subject: `Your Pass — ${reg.event_name} (${reg.ticket_code})`,
      html,
      attachments: [
        { filename: 'ticket-qr.png', content: qrBuffer, cid: 'ticketqr' },
      ],
    });
    return { success: true };
  } catch (err) {
    console.error('Error in sendTicketEmail:', err.message);
    return { error: err.message };
  }
}

async function sendContactEmail(query) {
  try {
    const transporter = getTransporter();
    const recipient = process.env.CONTACT_RECEIVER || process.env.CONTACT_TO || process.env.EMAIL_USER || process.env.SMTP_USER;

    if (!transporter || !recipient) {
      console.log(`[SIMULATED EMAIL] Contact query from ${query.name} (${query.email}): "${query.subject}"`);
      return { simulated: true };
    }

    await transporter.sendMail({
      from: `"EventSpark Inquiries" <${process.env.MAIL_FROM || process.env.EMAIL_USER || process.env.SMTP_USER}>`,
      to: recipient,
      replyTo: query.email,
      subject: `[EventSpark Contact] ${query.subject}`,
      text: `New EventSpark inquiry\n\nName: ${query.name}\nEmail: ${query.email}\nSubject: ${query.subject}\n\nMessage:\n${query.message}`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#222;">
          <h2>New EventSpark Inquiry</h2>
          <p><b>Name:</b> ${query.name}</p>
          <p><b>Email:</b> ${query.email}</p>
          <p><b>Subject:</b> ${query.subject}</p>
          <p><b>Message:</b><br>${(query.message || '').replace(/\n/g, '<br>')}</p>
        </div>
      `
    });
    return { success: true };
  } catch (err) {
    console.error('Error in sendContactEmail:', err.message);
    return { error: err.message };
  }
}

async function sendNewsletterWelcome(email) {
  try {
    const transporter = getTransporter();
    if (!transporter) {
      console.log(`[SIMULATED EMAIL] Newsletter VIP confirmation for ${email}`);
      return { simulated: true };
    }

    await transporter.sendMail({
      from: `"EventSpark Editorial" <${process.env.MAIL_FROM || process.env.EMAIL_USER || process.env.SMTP_USER}>`,
      to: email,
      subject: 'Welcome to the Secret Dispatch // EventSpark VIP Frequency',
      text: 'Thanks for subscribing to the EventSpark VIP Dispatch. You will receive private unannounced coordinates, RSVP links, and vinyl releases every Thursday midnight.',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;background:#0c0c10;color:#f5f5f1;border-radius:12px;border:1px solid #222;">
          <h1 style="color:#ccff00;margin-top:0;">⚡ THE SECRET DISPATCH</h1>
          <p>You have been inducted into the private EventSpark frequency.</p>
          <p>Every Thursday at midnight, you will receive confidential RSVP links, secret subterranean warehouse coordinates, and archival recordings.</p>
          <p style="color:#888;font-size:12px;margin-top:24px;">No spam, ever. Unsubscribe anytime.<br><b>Curatorial Board // EventSpark</b></p>
        </div>
      `
    });
    return { success: true };
  } catch (err) {
    console.error('Error in sendNewsletterWelcome:', err.message);
    return { error: err.message };
  }
}

module.exports = { sendTicketEmail, sendContactEmail, sendNewsletterWelcome };
