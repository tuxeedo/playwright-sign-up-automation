# Signup automation: Authorized Partner

Automates the whole agency signup on https://authorized-partner.vercel.app with no manual steps:
terms, account details, email OTP, agency details, experience, verification and document upload.

## Environment
- Language: TypeScript
- Framework: Playwright Test 1.63.0
- Browser/driver: the Chromium build bundled with Playwright 1.63.0
- Test data: @faker-js/faker 9
- Video conversion: ffmpeg-static 5
- Node.js: 20 or newer

## Prerequisites
Node.js and an internet connection (the site and the disposable email service must be reachable).

## Run
    npm install
    npx playwright install chromium
    npm run test:headed      # or: npm test (no window)

## Output
- `test_report.pdf`: result, duration, environment, test data and screenshots
- `demo_video.mp4`: recording of the run
- `submission/`: screenshots and `test_data_used.json`

## Test data and accounts
No existing account is needed. Each run creates a new one:
- Name, agency name, address, website, phone and registration number are randomly generated
- Email: a new disposable inbox (mail.tm, with Guerrilla Mail as backup), used to read the OTP
- Password (test only): `Partner@2026!`
- Upload: a generated 1x1 PNG

The data for a successful run is in `submission/test_data_used.json` and in the report.
