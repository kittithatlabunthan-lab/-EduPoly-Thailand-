// Crisp QR Code Renderer & Printable Classroom Poster Exporter for เกมเศรษฐีอัจฉริยะ
// Uses qrcode-generator (MIT) loaded via CDN for 100% standard ISO/IEC 18004 scannable QR codes,
// with graceful fallback to QR image API if the CDN script is blocked.

/**
 * Render a QR code into a container element (renders crisp <canvas> or fallback <img>).
 * @param {HTMLElement} container
 * @param {string} text - URL to encode
 * @param {Object} options - { size: 240, quietZone: 4 }
 * @returns {HTMLCanvasElement|null}
 */
export function renderQRCode(container, text, options = {}) {
  if (!container) return null;
  const size = options.size || 240;
  const quietZone = options.quietZone ?? 4;
  container.innerHTML = '';

  if (typeof window.qrcode === 'function') {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text || window.location.href);
      qr.make();

      const count = qr.getModuleCount();
      const totalModules = count + quietZone * 2;
      // Use high-DPI internal resolution for sharp scanning on retina phones & projectors
      const scale = Math.max(4, Math.ceil((size * 2) / totalModules));
      const canvasSize = totalModules * scale;

      const canvas = document.createElement('canvas');
      canvas.width = canvasSize;
      canvas.height = canvasSize;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      canvas.style.maxWidth = '100%';
      canvas.style.height = 'auto';
      canvas.style.display = 'block';
      canvas.style.imageRendering = 'pixelated';

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasSize, canvasSize);

      ctx.fillStyle = '#0f172a';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect((c + quietZone) * scale, (r + quietZone) * scale, scale, scale);
          }
        }
      }

      container.appendChild(canvas);
      return canvas;
    } catch (_) {
      // Fall through to fallback image
    }
  }

  // Fallback if qrcode-generator script did not load
  const img = document.createElement('img');
  img.alt = 'QR Code ทางเข้าเกมเศรษฐีอัจฉริยะ';
  img.style.width = `${size}px`;
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  img.style.display = 'block';
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size * 2}x${size * 2}&margin=8&data=${encodeURIComponent(text || window.location.href)}`;
  container.appendChild(img);
  return null;
}

/**
 * Draw and download a kid-friendly classroom QR poster PNG (900x1180)
 * ready to share in LINE groups, project on screen, or print for the classroom wall.
 */
export function downloadQRPoster({ url, roomCode = '', title = 'เกมเศรษฐีอัจฉริยะ' }) {
  const W = 900;
  const H = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Soft pastel gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#dbeafe');
  bg.addColorStop(0.55, '#f0f7ff');
  bg.addColorStop(1, '#fef9c3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Header banner
  const headerGrad = ctx.createLinearGradient(40, 40, W - 40, 220);
  headerGrad.addColorStop(0, '#2563eb');
  headerGrad.addColorStop(0.55, '#4f46e5');
  headerGrad.addColorStop(1, '#7c3aed');
  drawRoundRect(ctx, 44, 40, W - 88, 190, 32, headerGrad);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px Prompt, sans-serif';
  ctx.fillText(`🎲 ${title}`, W / 2, 122);

  ctx.font = '500 28px Prompt, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fillText('สแกน QR Code ด้วยสมาร์ทโฟนเพื่อเข้าเล่นทันที!', W / 2, 174);

  ctx.font = '600 22px Prompt, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('🔢 คณิต   •   🔬 วิทย์   •   📖 ไทย   •   🔤 อังกฤษ   •   🌍 สังคม', W / 2, 212);

  // White QR card
  drawRoundRect(ctx, 90, 265, W - 180, 620, 36, '#ffffff', '#bfdbfe', 4);

  // Draw crisp QR directly onto poster canvas
  const qrSize = 460;
  const qrX = (W - qrSize) / 2;
  const qrY = 305;

  if (typeof window.qrcode === 'function') {
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const count = qr.getModuleCount();
    const qz = 3;
    const total = count + qz * 2;
    const cell = qrSize / total;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX, qrY, qrSize, qrSize);
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(
            Math.floor(qrX + (c + qz) * cell),
            Math.floor(qrY + (r + qz) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 26px Prompt, sans-serif';
    ctx.fillText('กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อสร้างภาพ QR', W / 2, qrY + qrSize / 2);
  }

  // Room code badge or scan label inside white card
  if (roomCode) {
    drawRoundRect(ctx, W / 2 - 210, 785, 420, 72, 20, '#eff6ff', '#2563eb', 3);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '700 40px Prompt, sans-serif';
    ctx.fillText(`รหัสห้อง: ${roomCode}`, W / 2, 835);
  } else {
    ctx.fillStyle = '#2563eb';
    ctx.font = '700 32px Prompt, sans-serif';
    ctx.fillText('📱 เปิดกล้องมือถือสแกนเพื่อเข้าเกมได้เลย!', W / 2, 832);
  }

  // 3 Steps footer card
  drawRoundRect(ctx, 44, 915, W - 88, 175, 26, '#ffffff', '#e2e8f0', 2);
  ctx.fillStyle = '#1e293b';
  ctx.font = '700 26px Prompt, sans-serif';
  ctx.fillText('ขั้นตอนการเข้าเล่นสำหรับนักเรียน', W / 2, 962);

  ctx.font = '500 23px Prompt, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('1. สแกน QR Code ด้านบน   →   2. ตั้งชื่อเล่น & เลือกตัวละคร   →   3. กดเข้าเล่น!', W / 2, 1012);

  ctx.font = '500 20px Prompt, sans-serif';
  ctx.fillStyle = '#64748b';
  const shortUrl = url.length > 64 ? url.slice(0, 61) + '...' : url;
  ctx.fillText(`ลิงก์ทางเข้า: ${shortUrl}`, W / 2, 1060);

  // Bottom credit
  ctx.font = '600 20px Prompt, sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('EduPoly Thailand • เกมเศรษฐีเพื่อการเรียนรู้ระดับประถมศึกษา', W / 2, 1140);

  const link = document.createElement('a');
  link.download = roomCode ? `edupoly-qr-room-${roomCode}.png` : 'edupoly-qr-entrance.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function drawRoundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 0) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lineWidth) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}
