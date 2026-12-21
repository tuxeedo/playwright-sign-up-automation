# playwright-sign-up-automation
# Automated Multi-Step Agency Signup Flow

This project contains a fully automated, end-to-end Playwright script that completes the 4-step agency signup process on `https://authorized-partner.vercel.app/` with **zero manual intervention**. 

It automatically handles complex UI elements (custom dropdowns, masked phone inputs, file uploads) and intercepts the 6-digit email verification (OTP) code using a dynamic disposable inbox provider, allowing the entire flow to run unattended.

## 1. Prerequisites

Before running the automation, ensure you have the following installed on your machine:
* **Node.js**: Version 18 or higher (LTS recommended). [Download here](https://nodejs.org/)
* **npm**: Comes bundled with Node.js.
* **Git**: For cloning the repository.
* **FFmpeg** *(Optional)*: Required only if you want to convert the recorded `.webm` video to `.mp4` for submission.

## 2. Environment & Setup

The automation is built using modern web testing standards. Below is the technical stack and driver configuration:

| Component | Technology / Version | Details |
| :--- | :--- | :--- |
| **Language** | TypeScript `^5.5.0` | Compiled via `ts-node` / Playwright runner |
| **Runtime** | Node.js `^20.x` | Executes the test runner and API polling |
| **Framework** | Playwright Test `^1.49.0` | Core automation and assertion library |
| **Browser Driver** | Chromium | Auto-installed and managed by Playwright |
| **Data Generation** | `@faker-js/faker ^9.0.0` | Generates realistic, unique test data per run |
| **Viewport** | Desktop (1280x800) | Configured in `playwright.config.ts` |

## 3. Installation

Open your terminal, navigate to the project root directory, and run the following commands to install dependencies and the required browser binaries:

'''bash
# Install all Node.js dependencies
npm install

# Download the Chromium browser binary required by Playwright
npx playwright install chromium

## 4. for running
npm run test:headed 
for report 
 npx playwright show-report
