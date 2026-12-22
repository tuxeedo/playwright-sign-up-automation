import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { chromium } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import ffmpeg from 'ffmpeg-static';

/** Builds test_report.pdf and demo_video.mp4 from what actually happened in the run. */
export default class SubmissionReporter implements Reporter {
  private runs: { test: TestCase; result: TestResult }[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    this.runs.push({ test, result });
  }

  async onExit() {
    const last = this.runs[this.runs.length - 1];
    if (!last) return;
    const { test, result } = last;
    const esc = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

    const video = result.attachments.find(a => a.name === 'video')?.path;
    fs.rmSync('demo_video.mp4', { force: true });
    if (video && ffmpeg) {
      try {
        execFileSync(ffmpeg, ['-y', '-i', video, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'demo_video.mp4'], { stdio: 'ignore' });
      } catch (e) {
        console.warn(`Could not create demo_video.mp4: ${(e as Error).message}`);
      }
    }

    const data = result.attachments.find(a => a.name === 'test-data')?.body?.toString();
    const shots = result.status === 'passed' && fs.existsSync('submission')
      ? ['step1_account', 'step2_agency', 'step3_experience', 'step4_verification', 'final_screen']
          .filter(n => fs.existsSync(`submission/${n}.png`))
      : [];
    const html = `<style>body{font:13px sans-serif}img{max-width:100%;border:1px solid #ccc}pre{white-space:pre-wrap}</style>
      <h1>Signup automation test report</h1>
      <p><b>Test:</b> ${esc(test.title)}<br><b>Result:</b> ${result.status.toUpperCase()}<br>
      <b>Run at:</b> ${result.startTime.toISOString()}<br><b>Duration:</b> ${(result.duration / 1000).toFixed(1)} s<br>
      <b>Site:</b> ${esc(test.parent.project()?.use.baseURL ?? '')}<br>
      <b>Environment:</b> Node ${process.version}, ${process.platform}, Chromium</p>
      ${result.error ? `<h2>Error</h2><pre>${esc(result.error.message ?? '')}</pre>` : ''}
      ${data ? `<h2>Test data used</h2><pre>${esc(data)}</pre>` : ''}
      ${shots.map(n => `<h2>${n}</h2><img src="data:image/png;base64,${fs.readFileSync(`submission/${n}.png`, 'base64')}">`).join('')}`;

    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.setContent(html);
    await page.pdf({ path: 'test_report.pdf', format: 'A4', margin: { top: '15mm', bottom: '15mm', left: '12mm', right: '12mm' } });
    await browser.close();
    console.log('Created test_report.pdf' + (fs.existsSync('demo_video.mp4') ? ' and demo_video.mp4' : ''));
  }
}
