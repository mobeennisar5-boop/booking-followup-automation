const rows = {
  business_name: 'Demo Business', service_name: 'Consultation', slot_minutes: '30',
  open_days: 'Mon, Tue, Wed, Thu, Fri, Sat', open_time: '09:00', close_time: '17:00',
  closed_dates: '', timezone: 'Asia/Karachi', min_notice_hours: '2', max_days_ahead: '14',
  staff_email: 'me+staff@example.com', manager_email: 'me+manager@example.com', owner_email: 'me+owner@example.com',
  staff_reminder_hours: '24', manager_alert_hours: '48', demo_mode: 'yes', allowed_emails: 'me@example.com',
  confirm_text: 'Please confirm.', reminder_text: 'Reminder.', book_again_text: 'Book again.',
};
const settingRows = (changes = {}) =>
  Object.entries({ ...rows, ...changes }).map(([setting, value]) => ({ setting, value }));
const booking = (changes = {}) => ({
  booking_id: 'B1', customer_name: 'Ali', email: 'other@example.com', phone: '03001234567',
  date: '2027-01-11', start_time: '10:00', status: 'booked', customer_token: 'TOKEN', ...changes,
});
module.exports = { settingRows, booking };
