# Booking & Follow-up Automation

A small business loses customers when a booking is forgotten or when nobody calls after a missed visit. This project takes care of both with n8n, Google Sheets, Google Calendar and Gmail.

**Live page:** https://mobeennisar5-boop.github.io/booking-followup-automation/

This is a portfolio project. "Demo Business" is not real and every booking is test data.

## Works now

- The booking page shows only free times.
- A booking is saved in Google Sheets, added to Google Calendar and confirmed by email.
- Two people can never get the same time.
- In demo mode, only allowed test emails can book.

## Coming next

- Confirm or cancel from the email, and a reminder before the visit
- A staff task after a missed visit, and a manager alert if it is forgotten
- A Monday report

## How it works

```
Booking page (GitHub Pages)
   -> ngrok (only /webhook/ is open)
      -> n8n on my computer
         -> Google Sheets  (the main record)
         -> Google Calendar
         -> Gmail
```

### How double booking is stopped

Checking "is it free?" and then saving is not enough, because two people can check at the same moment. So the workflow:

1. saves the booking as `checking`
2. reads the Sheet again
3. lets the first row for that time win. It becomes `booked`, and every later one becomes `rejected`

`scripts/check-double-booking.js` sends many bookings for one time at the same moment. On a test n8n with a stand-in for Google, 20 of 20 rounds had exactly one winner.

## Folders

| Folder | What is inside |
|---|---|
| `docs/` | The web pages |
| `logic/` | The rules, in plain JavaScript |
| `tests/` | Tests for the rules |
| `workflows/` | n8n workflows to import |
| `sheet/` | Starting tabs for the Google Sheet |
| `scripts/` | Build, start and check scripts |

The code inside the n8n workflows is made from `logic/`, so the tested code and the running code are the same.

## Run the tests

```
node --test
```

## Set it up yourself

1. Install n8n 2.50.22 with Node.js 24.
2. Make a Google Sheet with four tabs named Settings, Bookings, Follow-ups and Reports, and import the files from `sheet/`. Put your email in `allowed_emails`.
3. In n8n, connect Google Sheets, Gmail and Google Calendar. Keep the default names, such as "Google Sheets account".
4. Run `node scripts/build-workflows.js` with `SHEET_ID` set to your Sheet's ID, then import the files from `import-me/` and publish them.
5. Put your n8n address in `docs/config.js`.

## Limits

- The demo runs on my computer, so the page says "Demo is offline" when it is off.
- Google Sheets is fine for one small business, but a database would be better for a busy one.
