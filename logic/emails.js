// Builds the emails. Customer text is always shown as plain text.
function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatWhen(date, time) {
  const day = new Date(`${date}T00:00:00Z`);
  const part = (options) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(day);
  const [hour, minute] = time.split(':').map(Number);
  const clockText = `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
  return `${part({ weekday: 'long' })}, ${day.getUTCDate()} ${part({ month: 'long' })} at ${clockText}`;
}

function emailPage(settings, lines, button) {
  const paragraphs = lines.map((line) => `<p style="margin:0 0 14px">${line}</p>`).join('');
  const link = button
    ? `<p style="margin:22px 0"><a href="${escapeHtml(button.url)}" style="background:#0f5c55;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none">${escapeHtml(button.text)}</a></p>`
    : '';
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c2b2a;max-width:520px">${paragraphs}${link}`
    + `<p style="margin:26px 0 0;font-size:13px;color:#5d6b69">${escapeHtml(settings.business_name)}</p></div>`;
}

function buildEmail(kind, settings, booking, task, links) {
  const name = escapeHtml(booking.customer_name);
  const service = escapeHtml(settings.service_name);
  const business = escapeHtml(settings.business_name);
  const when = formatWhen(booking.date, booking.start_time);
  if (kind === 'booking_received') {
    return {
      to: booking.email,
      subject: `Your booking at ${settings.business_name}: ${when}`,
      html: emailPage(settings, [
        `Hi ${name},`,
        `Your ${service} at ${business} is booked for <strong>${when}</strong>.`,
        escapeHtml(settings.confirm_text),
      ], { url: `${links.site}/customer.html#t=${booking.customer_token}`, text: 'Confirm or cancel' }),
    };
  }
  throw new Error(`Unknown email: ${kind}`);
}

if (typeof module !== 'undefined') module.exports = { buildEmail, formatWhen, escapeHtml };
