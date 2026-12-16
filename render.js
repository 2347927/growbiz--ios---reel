const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

(async () => {
  const DURATION = Number(process.env.DURATION || 47);
  const FPS = Number(process.env.FPS || 30);
  const TOTAL_FRAMES = Math.ceil(DURATION * FPS);
  const WIDTH = 1080;
  const HEIGHT = 1920;

  const browser = await chromium.launch({
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--autoplay-policy=no-user-gesture-required',
      '--font-render-hinting=none',
      '--enable-font-antialiasing'
    ]
  });

  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2 // True 2160x3840 (4K) crispness for fonts, SVGs, and cards
  });

  const page = await context.newPage();

  // Hook into Web Audio API BEFORE page loads so we capture all AI-generated SFX
  await page.addInitScript(() => {
    window.__capturedAudioChunks = [];
    window.__audioContexts = [];

    const OrigAudioContext = window.AudioContext || window.webkitAudioContext;
    if (OrigAudioContext) {
      window.AudioContext = window.webkitAudioContext = function (...args) {
        const ctx = new OrigAudioContext(...args);
        const dest = ctx.createMediaStreamDestination();
        const origConnect = AudioNode.prototype.connect;

        // Tee every sound routed to speakers into our MediaStream recorder
        AudioNode.prototype.connect = function (target, ...rest) {
          if (target === ctx.destination) {
            origConnect.call(this, dest, ...rest);
          }
          return origConnect.call(this, target, ...rest);
        };

        const recorder = new MediaRecorder(dest.stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) window.__capturedAudioChunks.push(e.data);
        };
        recorder.start(100);

        window.__audioContexts.push({ ctx, recorder });
        return ctx;
      };
    }
  });

  const fileUrl = 'file://' + path.resolve(__dirname, 'index.html');
  await page.goto(fileUrl, { waitUntil: 'networkidle' });

  // Wait for custom web fonts & images so typography renders sharp from frame 1
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Simulate a user click to unlock AudioContext if the AI waited for interaction
    document.body.click();
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new Event('click'));
  });

  // 1. RECORD REAL-TIME WEB AUDIO SFX (Exact timing as designed by the AI)
  console.log(`Recording ${DURATION}s of Web Audio SFX...`);
  await page.evaluate(() => {
    // Restart animation from t=0 if AI supports a reset/start hook
    if (typeof window.start === 'function') window.start();
    if (typeof window.play === 'function') window.play();
    if (window.gsap && window.gsap.globalTimeline) window.gsap.globalTimeline.restart();
  });

  await page.waitForTimeout(DURATION * 1000 + 300);

  const audioBase64 = await page.evaluate(async () => {
    const blobs = [];
    for (const item of window.__audioContexts) {
      if (item.recorder.state !== 'inactive') {
        await new Promise((r) => {
          item.recorder.onstop = r;
          item.recorder.stop();
        });
      }
    }
    if (window.__capturedAudioChunks.length === 0) return null;
    const fullBlob = new Blob(window.__capturedAudioChunks, { type: 'audio/webm' });
    const buffer = await fullBlob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  });

  if (audioBase64) {
    fs.writeFileSync('raw_audio.webm', Buffer.from(audioBase64, 'base64'));
    const convWav = spawn('ffmpeg', ['-y', '-i', 'raw_audio.webm', '-ar', '44100', '-ac', '2', 'effects.wav']);
    await new Promise((r) => convWav.on('close', r));
    fs.unlinkSync('raw_audio.webm');
    console.log('Captured real Web Audio SFX -> effects.wav');
  } else {
    const silentWav = spawn('ffmpeg', [
      '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', String(DURATION), 'effects.wav'
    ]);
    await new Promise((r) => silentWav.on('close', r));
    console.log('No Web Audio detected -> generated clean silent effects.wav');
  }

  // 2. RENDER FRAME-PERFECT 4K VISUALS & TRANSITIONS
  console.log('Rendering 4K visual frames...');
  await page.evaluate(() => {
    document.getAnimations().forEach((a) => a.pause());
    if (window.gsap && window.gsap.globalTimeline) window.gsap.globalTimeline.pause();
  });

  const ffmpeg4k = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(FPS),
    '-i', '-',
    '-i', 'effects.wav',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'slow',
    '-crf', '16', // Ultra-high visual & typography bitrate
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    'reel_4k.mp4'
  ]);

  ffmpeg4k.stderr.on('data', () => {});

  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const t = frame / FPS;

    await page.evaluate((time) => {
      if (typeof window.renderAtTime === 'function') {
        window.renderAtTime(time);
      } else if (typeof window.seek === 'function') {
        window.seek(time);
      } else if (typeof window.setTime === 'function') {
        window.setTime(time);
      } else if (window.gsap && window.gsap.globalTimeline) {
        window.gsap.globalTimeline.time(time, false);
      }

      document.getAnimations().forEach((anim) => {
        anim.currentTime = time * 1000;
      });
    }, t);

    const pngBuffer = await page.screenshot({ type: 'png', animations: 'allow' });
    ffmpeg4k.stdin.write(pngBuffer);
  }

  ffmpeg4k.stdin.end();
  await new Promise((res, rej) => ffmpeg4k.on('close', (c) => (c === 0 ? res() : rej(new Error(`4K render failed: ${c}`)))));

  // 3. EXPORT CRISP 1080P VERSION WITH AUDIO
  const ffmpeg1080 = spawn('ffmpeg', [
    '-y',
    '-i', 'reel_4k.mp4',
    '-vf', 'scale=1080:1920:flags=lanczos',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-c:a', 'copy',
    'reel_1080p.mp4'
  ]);
  await new Promise((res, rej) => ffmpeg1080.on('close', (c) => (c === 0 ? res() : rej(new Error(`1080p render failed: ${c}`)))));

  await browser.close();
  console.log('Success: reel_4k.mp4, reel_1080p.mp4, and effects.wav ready.');
})();
