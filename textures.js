import * as THREE from 'three';

let maxAnisotropy = 1;

export function initTextureFactory(renderer) {
  if (renderer && renderer.capabilities) {
    maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  }
}

export function configureCanvasTexture(canvas, options = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = maxAnisotropy;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  if (options.repeatX || options.repeatY) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(options.repeatX || 1, options.repeatY || 1);
  }
  texture.needsUpdate = true;
  return texture;
}

function drawNoiseToCanvas(canvas, baseColor, variance) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const baseR = (baseColor >> 16) & 0xff;
  const baseG = (baseColor >> 8) & 0xff;
  const baseB = baseColor & 0xff;

  for (let i = 0; i < data.length; i += 4) {
    const dr = Math.round((Math.random() * 2 - 1) * variance);
    const dg = Math.round((Math.random() * 2 - 1) * variance);
    const db = Math.round((Math.random() * 2 - 1) * variance);
    data[i] = Math.min(255, Math.max(0, baseR + dr));
    data[i + 1] = Math.min(255, Math.max(0, baseG + dg));
    data[i + 2] = Math.min(255, Math.max(0, baseB + db));
    data[i + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  return ctx;
}

export function makeNoiseTexture(baseColor, variance, width = 256, height = 256, repeatOptions = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  drawNoiseToCanvas(canvas, baseColor, variance);
  return configureCanvasTexture(canvas, repeatOptions);
}

export function makeScanlineTexture(repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  for (let y = 0; y < canvas.height; y++) {
    ctx.fillStyle = y % 2 === 0 ? '#111315' : '#1a1d20';
    ctx.fillRect(0, y, canvas.width, 1);
  }

  return configureCanvasTexture(canvas, { repeatX, repeatY });
}

export function makeConcreteTexture(repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = drawNoiseToCanvas(canvas, 0x555555, 20);

  // Subtle darker concrete splotches
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const r = 8 + Math.random() * 26;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(38, 38, 38, ${(0.08 + Math.random() * 0.12).toFixed(2)})`;
    ctx.fill();
  }

  return configureCanvasTexture(canvas, { repeatX, repeatY });
}

export function makeCarpetTexture(repeatX = 2, repeatY = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = drawNoiseToCanvas(canvas, 0x222222, 8);

  // Vertical office-carpet striations
  for (let x = 0; x < canvas.width; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(x, 0, 2, canvas.height);
  }

  return configureCanvasTexture(canvas, { repeatX, repeatY });
}

export function makeTileTexture(repeatX = 3, repeatY = 3) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = drawNoiseToCanvas(canvas, 0x626668, 7);

  ctx.strokeStyle = '#3c3f41';
  ctx.lineWidth = 3;
  const step = 64;
  for (let p = 0; p <= 256; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  return configureCanvasTexture(canvas, { repeatX, repeatY });
}

function drawScreenCanvas(canvas, lines, cursorVisible) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#050806';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7ee787';
  ctx.textBaseline = 'top';

  const startX = 18;
  let y = 20;
  const lineHeight = 20;

  const safeLines = Array.isArray(lines) ? lines : [String(lines || '')];
  for (let i = 0; i < safeLines.length; i++) {
    ctx.fillText(safeLines[i], startX, y);
    y += lineHeight;
  }

  if (cursorVisible) {
    const lastLine = safeLines.length > 0 ? safeLines[safeLines.length - 1] : '';
    const textWidth = ctx.measureText(lastLine).width;
    const cursorX = Math.min(canvas.width - 20, startX + textWidth + 4);
    const cursorY = Math.max(20, y - lineHeight);
    ctx.fillStyle = '#7ee787';
    ctx.fillRect(cursorX, cursorY, 8, 14);
  }
}

export function makeScreenTexture(lines, cursorVisible = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  drawScreenCanvas(canvas, lines, cursorVisible);
  const texture = configureCanvasTexture(canvas);
  texture.userData.update = (nextLines, nextCursorVisible) => {
    drawScreenCanvas(canvas, nextLines, nextCursorVisible);
    texture.needsUpdate = true;
  };
  return texture;
}

function drawExitSignCanvas(canvas, text) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0a2a0a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#1f5a24';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  const label = String(text || 'EXIT').toUpperCase();
  let fontSize = 64;
  ctx.font = `bold ${fontSize}px Inter, sans-serif`;
  while (ctx.measureText(label).width > canvas.width - 36 && fontSize > 22) {
    fontSize -= 4;
    ctx.font = `bold ${fontSize}px Inter, sans-serif`;
  }

  ctx.fillStyle = '#7ee787';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
}

export function makeExitSignTexture(text = 'EXIT') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  drawExitSignCanvas(canvas, text);
  const texture = configureCanvasTexture(canvas);
  texture.userData.update = (nextText) => {
    drawExitSignCanvas(canvas, nextText);
    texture.needsUpdate = true;
  };
  return texture;
}

function drawNamePlateCanvas(canvas, name) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2b2d30';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#5c6066';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  const label = String(name || 'OPERATOR').toUpperCase();
  let fontSize = 36;
  ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  while (ctx.measureText(label).width > canvas.width - 40 && fontSize > 16) {
    fontSize -= 2;
    ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  }

  ctx.fillStyle = '#f2f4f7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2);
}

export function makeNamePlateTexture(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  drawNamePlateCanvas(canvas, name);
  const texture = configureCanvasTexture(canvas);
  texture.userData.update = (nextName) => {
    drawNamePlateCanvas(canvas, nextName);
    texture.needsUpdate = true;
  };
  return texture;
}

export function makeStickyNoteTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5e09a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle adhesive strip at top
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  ctx.fillRect(0, 0, canvas.width, 28);

  ctx.fillStyle = '#222426';
  ctx.font = 'italic 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || 'verify #7'), canvas.width / 2, canvas.height / 2 + 8, canvas.width - 24);

  return configureCanvasTexture(canvas);
}

function drawWallTextCanvas(canvas, text) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#36393c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#55595e';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

  const label = String(text || 'PROTOCOL 7 — SECTOR 3');
  let fontSize = 26;
  ctx.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
  while (ctx.measureText(label).width > canvas.width - 36 && fontSize > 12) {
    fontSize -= 2;
    ctx.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
  }

  ctx.fillStyle = '#d4d8dd';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2);
}

export function makeWallTextTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  drawWallTextCanvas(canvas, text);
  const texture = configureCanvasTexture(canvas);
  texture.userData.update = (nextText) => {
    drawWallTextCanvas(canvas, nextText);
    texture.needsUpdate = true;
  };
  return texture;
}

export function makeVendingFrontTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = drawNoiseToCanvas(canvas, 0x2d3238, 8);

  // Delivery chute
  ctx.fillStyle = '#111315';
  ctx.fillRect(28, 390, 140, 68);
  ctx.strokeStyle = '#4d535c';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 390, 140, 68);

  // Keypad panel on right
  ctx.fillStyle = '#191c20';
  ctx.fillRect(184, 210, 52, 130);
  ctx.fillStyle = '#7ee787';
  ctx.fillRect(192, 220, 36, 16);
  ctx.fillStyle = '#9aa1a9';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillRect(192 + c * 13, 248 + r * 18, 9, 12);
    }
  }

  return configureCanvasTexture(canvas);
}
