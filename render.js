<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>GrowBiz — Accountability (4K 47s Emerald Studio Reel)</title>
  <link rel="preconnect" href="https://googleapis.com">
  <link rel="preconnect" href="https://gstatic.com" crossorigin>
  <link href="https://googleapis.com" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #030806;
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      overflow: hidden;
    }
    canvas {
      height: 100vh;
      width: auto;
      aspect-ratio: 9 / 16;
      background: #06100B;
    }
  </style>
</head>
<body>
  <canvas id="stage" width="2160" height="3840"></canvas>

  <script>
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    const W = 2160, H = 3840;
    const TOTAL_DURATION = 47.0;

    const BG_TOP = '#050D09';
    const BG_MID = '#0A1911';
    const BG_BOT = '#030805';
    const EMERALD = '#3BF58F';
    const EMERALD_DARK = '#0B8A49';
    const WHITE = '#FFFFFF';
    const MUTED = 'rgba(255, 255, 255, 0.72)';

    const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const easeOutExpo = (t) => t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t));
    const easeOutBack = (t) => {
      const c1 = 1.70158, c3 = c1 + 1;
      const x = clamp(t);
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    };
    const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    function spring(t, duration = 0.75, damping = 6.2, freq = 10.5) {
      if (t <= 0) return 0;
      if (t >= duration) return 1;
      const p = t / duration;
      return 1 - Math.exp(-damping * p) * Math.cos(freq * p);
    }

    function drawFittedDisplay(text, cx, cy, targetSize, maxW, gradientMode = true, align = 'center') {
      ctx.save();
      let fontSize = targetSize;
      ctx.font = `400 ${fontSize}px Anton, Impact, sans-serif`;
      const measured = ctx.measureText(text).width;
      if (measured > maxW) {
        fontSize = Math.floor(fontSize * (maxW / measured));
        ctx.font = `400 ${fontSize}px Anton, Impact, sans-serif`;
      }
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';

      if (gradientMode) {
        const g = ctx.createLinearGradient(0, cy - fontSize * 0.45, 0, cy + fontSize * 0.45);
        g.addColorStop(0.0, '#FFFFFF');
        g.addColorStop(0.58, '#D8FDEB');
        g.addColorStop(1.0, EMERALD);
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = WHITE;
      }

      ctx.shadowColor = 'rgba(59, 245, 143, 0.25)';
      ctx.shadowBlur = 45;
      ctx.fillText(text, cx, cy);
      ctx.restore();
      return fontSize;
    }

    function drawGlassPanel(x, y, w, h, r, borderAlpha = 0.42, fillAlpha = 0.09) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 70;
      ctx.shadowOffsetY = 28;

      const bgGrad = ctx.createLinearGradient(x, y, x + w, y + h);
      bgGrad.addColorStop(0, `rgba(255, 255, 255, ${fillAlpha * 1.4})`);
      bgGrad.addColorStop(0.5, `rgba(59, 245, 143, ${fillAlpha * 0.8})`);
      bgGrad.addColorStop(1, `rgba(10, 30, 20, ${fillAlpha * 2.5})`);

      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      const rimGrad = ctx.createLinearGradient(x, y, x + w, y + h);
      rimGrad.addColorStop(0, `rgba(255, 255, 255, ${borderAlpha})`);
      rimGrad.addColorStop(0.5, `rgba(59, 245, 143, ${borderAlpha * 0.85})`);
      rimGrad.addColorStop(1, `rgba(255, 255, 255, ${borderAlpha * 0.35})`);
      ctx.lineWidth = 4;
      ctx.strokeStyle = rimGrad;
      ctx.stroke();

      const spec = ctx.createLinearGradient(0, y, 0, y + h * 0.35);
      spec.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
      spec.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = spec;
      ctx.beginPath();
      ctx.roundRect(x + 8, y + 8, w - 16, h * 0.32, Math.max(8, r - 8));
      ctx.fill();
      ctx.restore();
    }

    function drawEmeraldBadge3D(x, y, radius, angle = 0, symbol = '✓') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      const halo = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 1.55);
      halo.addColorStop(0, 'rgba(59, 245, 143, 0.35)');
      halo.addColorStop(1, 'rgba(59, 245, 143, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.55, 0, Math.PI * 2);
      ctx.fill();

      const bodyGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
      bodyGrad.addColorStop(0, '#8CFFC0');
      bodyGrad.addColorStop(0.45, EMERALD);
      bodyGrad.addColorStop(1, EMERALD_DARK);

      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.42, radius * 0.65, radius * 0.28, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fill();

      ctx.fillStyle = '#04120A';
      ctx.font = `800 ${Math.round(radius * 0.95)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, 0, 6);
      ctx.restore();
    }

    function drawStudioStage(t, gridAlpha = 0.55) {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, BG_TOP);
      bg.addColorStop(0.55, BG_MID);
      bg.addColorStop(1, BG_BOT);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const horizonY = 2380;
      const floorH = H - horizonY;

      ctx.save();
      const shaft1 = ctx.createLinearGradient(W * 0.3, 0, W * 0.55, horizonY);
      shaft1.addColorStop(0, 'rgba(59, 245, 143, 0.14)');
      shaft1.addColorStop(1, 'rgba(59, 245, 143, 0)');
      ctx.fillStyle = shaft1;
      ctx.beginPath();
      ctx.moveTo(320, 0);
      ctx.lineTo(1080, 0);
      ctx.lineTo(1650, horizonY);
      ctx.lineTo(150, horizonY);
      ctx.closePath();
      ctx.fill();

      const hGlow = ctx.createRadialGradient(W / 2, horizonY, 40, W / 2, horizonY, 1250);
      hGlow.addColorStop(0, 'rgba(59, 245, 143, 0.26)');
      hGlow.addColorStop(1, 'rgba(59, 245, 143, 0)');
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, horizonY - 600, W, 1200);

      ctx.strokeStyle = `rgba(59, 245, 143, ${gridAlpha * 0.28})`;
      ctx.lineWidth = 3;
      for (let i = -12; i <= 12; i++) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + i * 110, horizonY);
        ctx.lineTo(W / 2 + i * 460, H);
        ctx.stroke();
      }
      const scroll = (t * 0.35) % 1;
      for (let r = 0; r < 11; r++) {
        const p = Math.pow((r + scroll) / 11, 1.85);
        const y = horizonY + p * floorH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      for (let p = 0; p < 18; p++) {
        const px = ((p * 397 + t * 32) % W);
        const py = ((p * 613 - t * 45 + H) % (horizonY + 200));
        const rad = 4 + (p % 4) * 2;
        ctx.fillStyle = `rgba(59, 245, 143, ${0.18 + (p % 3) * 0.1})`;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawCaption(words, highlightIdx, localT) {
      ctx.save();
      const y = 3420;
      const pop = spring(localT, 0.35);
      ctx.translate(W / 2, y + (1 - pop) * 16);

      ctx.font = '700 68px Inter, -apple-system, sans-serif';
      const fullStr = words.join(' ');
      const fullW = ctx.measureText(fullStr).width;
      const pillW = Math.min(W - 160, fullW + 140);

      drawGlassPanel(-pillW / 2, -68, pillW, 136, 68, 0.32, 0.12);

      let cursorX = -fullW / 2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      words.forEach((word, i) => {
        ctx.fillStyle = i === highlightIdx ? EMERALD : WHITE;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 16;
        ctx.fillText(word, cursorX, 3);
        cursorX += ctx.measureText(word + ' ').width;
      });
      ctx.restore();
    }

    function drawAnamorphicTransition(progress) {
      if (progress <= 0 || progress >= 1) return;
      const alpha = Math.sin(progress * Math.PI);
      ctx.save();
      ctx.fillStyle = `rgba(59, 245, 143, ${alpha * 0.18})`;
      ctx.fillRect(0, 0, W, H);
      const streak = ctx.createLinearGradient(0, H * 0.48, 0, H * 0.52);
      streak.addColorStop(0, 'rgba(59, 245, 143, 0)');
      streak.addColorStop(0.5, `rgba(255, 255, 255, ${alpha * 0.75})`);
      streak.addColorStop(1, 'rgba(59, 245, 143, 0)');
      ctx.fillStyle = streak;
      ctx.fillRect(0, H * 0.42, W, H * 0.16);
      ctx.restore();
    }

    // =========================================================
    // DETERMINISTIC 47.0s RENDERER (6 SHOTS @ ~7.8s EACH)
    // =========================================================
    window.renderAtTime = function (t) {
      drawStudioStage(t, 0.55);

      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(780, 120, 600, 14, 7);
      ctx.fill();

      ctx.fillStyle = EMERALD;
      ctx.beginPath();
      ctx.roundRect(780, 120, Math.max(14, 600 * clamp(t / TOTAL_DURATION)), 14, 7);
      ctx.fill();

      // ---------------------------------------------------------
      // SHOT 1 (0.0s - 7.8s): HOOK + ODOMETER ROLL + SOLO TRAP CARDS
      // ---------------------------------------------------------
      if (t < 7.8) {
        const lt = t;
        const zoom = 1 + lt * 0.01;
        ctx.save();
