const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

(async () => {
  const FPS = Number(process.env.FPS || 30);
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
    deviceScaleFactor: 2
  });

  const page = await context.newPage();

  // Hijack AudioContext -> OfflineAudioContext so headless Linux renders 100% pure digital WAV audio without a sound card
  await page.addInitScript(() => {
    window.__offlineContexts = [];
    window.__virtualAudioTime = 0;

    const RealOfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const RealAudioCtx = window.AudioContext || window.webkitAudioContext;

    if (RealOfflineCtx && RealAudioCtx) {
      const ProxyAudioContext = function (options) {
        const sampleRate = (options && options.sampleRate) || 44100;
        // Allocate up to 90s stereo offline buffer (instant in memory, trimmed to exact duration later)
        const offline = new RealOfflineCtx(2, sampleRate * 90, sampleRate);

        // Allow AI scripts that schedule sounds relative to ctx.currentTime to use our stepped timeline clock
        Object.defineProperty(offline, 'currentTime', {
          get: () => window.__virtualAudioTime
        });
        offline.state = 'running';
        offline.resume = () => Promise.resolve();
        offline.suspend = () => Promise.resolve();
        offline.close = () => Promise.resolve();

        window.__offlineContexts.push(offline);
        return offline;
      };

      ProxyAudioContext.prototype = RealOfflineCtx.prototype;
      window.AudioContext = ProxyAudioContext;
      window.webkitAudioContext = ProxyAudioContext;
    }
  });

  const fileUrl = 'file://' + path.resolve(__dirname, 'index.html');
  await page.goto(fileUrl, { waitUntil: 'networkidle' });

  const detectedDuration = await page.evaluate(async () => {
    await document.fonts.ready;

    // Trigger common unlock/start events so AI initializes its AudioContext
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown'].forEach((evt) => {
      try {
        document.dispatchEvent(new Event(evt, { bubbles: true }));
        document.body.dispatchEvent(new Event(evt, { bubbles: true }));
      } catch (_) {}
    });

    if (typeof window.initAudio === 'function') try { window.initAudio(); } catch (_) {}
    if (typeof window.unlockAudio === 'function') try { window.unlockAudio(); } catch (_) {}

    return (
      window.TOTAL_DURATION ||
      window.DURATION ||
      window.duration ||
      (window.gsap && window.gsap.globalTimeline && window.gsap.globalTimeline.duration()) ||
      0
    );
  });

  const DURATION = Number(process.env.DURATION || (detectedDuration > 5 && detectedDuration <= 180 ? detectedDuration : 47));
  const TOTAL_FRAMES = Math.ceil(DURATION * FPS);
  console.log(`Rendering ${DURATION}s (${TOTAL_FRAMES} frames) at ${FPS} FPS...`);

  // Pause CSS/GSAP auto-playback so we control every frame deterministically
  await page.evaluate(() => {
    document.getAnimations().forEach((a) => a.pause());
    if (window.gsap && window.gsap.globalTimeline) window.gsap.globalTimeline.pause();
  });

  // Step through all frames once first so any time-triggered SFX inside renderAtTime(t) get scheduled onto the OfflineAudioContext
  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const t = frame / FPS;
    await page.evaluate((time) => {
      window.__virtualAudioTime = time;
      try {
        if (typeof window.renderAtTime === 'function') window.renderAtTime(time);
        else if (typeof window.seek === 'function') window.seek(time);
        else if (typeof window.setTime === 'function') window.setTime(time);
        else if (typeof window.update === 'function') window.update(time);
        else if (window.gsap && window.gsap.globalTimeline) window.gsap.globalTimeline.time(time, false);
        document.getAnimations().forEach((anim) => { anim.currentTime = time * 1000; });
      } catch (_) {}
    }, t);
  }

  // Render the OfflineAudioContext(s) directly to a lossless 16-bit stereo WAV file
  const wavBase64 = await page.evaluate(async (dur) => {
    const contexts = window.__offlineContexts || [];
    if (contexts.length === 0) return null;

    const sampleRate = 44100;
    const targetSamples = Math.ceil(dur * sampleRate);
    const mixL = new Float32Array(targetSamples);
    const mixR = new Float32Array(targetSamples);
    let hasAudio = false;

    for (const ctx of contexts) {
      try {
        const rendered = await ctx.startRendering();
        const chL = rendered.getChannelData(0);
        const chR = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : chL;
        const len = Math.min(targetSamples, rendered.length);

        for (let i = 0; i < len; i++) {
          mixL[i] += chL[i];
          mixR[i] += chR[i];
          if (!hasAudio && (Math.abs(chL[i]) > 0.0001 || Math.abs(chR[i]) > 0.0001)) {
            hasAudio = true;
          }
        }
      } catch (_) {}
    }

    if (!hasAudio) return null;

    // Encode PCM to WAV
    const dataLength = targetSamples * 4;
    const buffer = new ArrayBuffer(44 + dataLength);
    const view = new DataView(buffer);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataLength, true);

    let offset = 44;
    for (let i = 0; i < targetSamples; i++) {
      const sL = Math.max(-1, Math.min(1, mixL[i]));
      const sR = Math.max(-1, Math.min(1, mixR[i]));
      view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7FFF, true);
      view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7FFF, true);
      offset += 4;
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }, DURATION);

  if (wavBase64) {
    fs.writeFileSync('effects-only.wav', Buffer.from(wavBase64, 'base64'));
    console.log('Rendered pure digital Web Audio SFX -> effects-only.wav');
  } else {
    const silentWav = spawn('ffmpeg', [
      '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', String(DURATION), 'effects-only.wav'
    ]);
    await new Promise((r) => silentWav.on('close', r));
    console.log('No Web Audio nodes scheduled -> generated silent effects-only.wav');
  }

  // Reload clean page for visual rendering so no duplicate DOM/animation state carries over
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.getAnimations().forEach((a) => a.pause());
    if (window.gsap && window.gsap.globalTimeline) window.gsap.globalTimeline.pause();
  });

  // Render 4K MP4 with exact audio synced
  const ffmpeg4k = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(FPS),
    '-i', '-',
    '-i', 'effects-only.wav',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'medium',
    '-crf', '16',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    'output-4k.mp4'
  ]);

  ffmpeg4k.stderr.on('data', () => {});

  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const t = frame / FPS;
    await page.evaluate((time) => {
      try {
        if (typeof window.renderAtTime === 'function') window.renderAtTime(time);
        else if (typeof window.seek === 'function') window.seek(time);
        else if (typeof window.setTime === 'function') window.setTime(time);
        else if (typeof window.update === 'function') window.update(time);
        else if (window.gsap && window.gsap.globalTimeline) window.gsap.globalTimeline.time(time, false);
        document.getAnimations().forEach((anim) => { anim.currentTime = time * 1000; });
      } catch (_) {}
    }, t);

    const pngBuffer = await page.screenshot({ type: 'png', animations: 'allow' });
    ffmpeg4k.stdin.write(pngBuffer);
  }

  ffmpeg4k.stdin.end();
  await new Promise((res, rej) => ffmpeg4k.on('close', (c) => (c === 0 ? res() : rej(new Error(`4K render failed: ${c}`)))));

  // Downscale to crisp 1080p MP4
  const ffmpeg1080 = spawn('ffmpeg', [
    '-y',
    '-i', 'output-4k.mp4',
    '-vf', 'scale=1080:1920:flags=lanczos',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-c:a', 'copy',
    'output-1080p.mp4'
  ]);
  await new Promise((res, rej) => ffmpeg1080.on('close', (c) => (c === 0 ? res() : rej(new Error(`1080p render failed: ${c}`)))));

  await browser.close();
  console.log('Success: output-4k.mp4, output-1080p.mp4, and effects-only.wav ready.');
})();
