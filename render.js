const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const FPS = 30;
  const DURATION_SEC = 47.0;
  const TOTAL_FRAMES = Math.round(FPS * DURATION_SEC);
  const FRAMES_DIR = path.resolve(__dirname, 'frames');

  if (fs.existsSync(FRAMES_DIR)) fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAMES_DIR);

  const browser = await chromium.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--window-size=1080,1920'
    ]
  });

  const context = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 2
  });

  const page = await context.newPage();
  await page.goto('file://' + path.resolve(__dirname, 'index.html'), { waitUntil: 'domcontentloaded' });

  console.log('1/3 Rendering offline 48kHz WAV sound design...');
  const wavBase64 = await page.evaluate(async (durationSec) => {
    return await window.renderOfflineWAV(durationSec);
  }, DURATION_SEC);
  fs.writeFileSync('effects-only.wav', Buffer.from(wavBase64, 'base64'));

  console.log(`2/3 Rendering ${TOTAL_FRAMES} deterministic 4K frames (30 fps)...`);
  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const t = frame / FPS;
    const dataUrl = await page.evaluate((timeSec) => {
      window.renderAtTime(timeSec);
      return document.getElementById('stage').toDataURL('image/jpeg', 0.94);
    }, t);

    const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    const frameName = `frame_${String(frame).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(FRAMES_DIR, frameName), Buffer.from(base64Data, 'base64'));

    if (frame % 150 === 0) {
      console.log(`   Progress: ${frame}/${TOTAL_FRAMES} frames (${t.toFixed(1)}s)`);
    }
  }

  await browser.close();

  console.log('3/3 Encoding 4K MP4 & 1080p MP4 with FFmpeg...');
  execSync(
    `ffmpeg -y -framerate ${FPS} -i "${FRAMES_DIR}/frame_%05d.jpg" -i effects-only.wav ` +
    `-c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -r ${FPS} ` +
    `-c:a aac -b:a 256k -ar 48000 -movflags +faststart output-4k.mp4`,
    { stdio: 'inherit' }
  );

  execSync(
    `ffmpeg -y -i output-4k.mp4 -vf "scale=1080:1920:flags=lanczos" ` +
    `-c:v libx264 -preset fast -crf 19 -pix_fmt yuv420p -c:a copy -movflags +faststart output-1080p.mp4`,
    { stdio: 'inherit' }
  );

  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  console.log('Complete! Built output-4k.mp4, output-1080p.mp4, and effects-only.wav.');
})();
