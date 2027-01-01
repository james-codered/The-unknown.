import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: {
    repeatX?: number;
    repeatY?: number;
    srgb?: boolean;
    anisotropy?: number;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (options.repeatX || options.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = options.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#4e3f32';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col++) {
      const x = col * 256 + offset;
      const shade = 68 + ((row * 17 + col * 29) & 15) - 7;
      ctx.fillStyle = `rgb(${shade + 14}, ${shade - 1}, ${shade - 14})`;
      ctx.fillRect(x, y, 254, plankH - 2);

      // Subtle wood grain lines
      ctx.strokeStyle = `rgba(30, 20, 12, 0.22)`;
      ctx.lineWidth = 1;
      for (let g = 0; g < 10; g++) {
        ctx.beginPath();
        const gy = y + 6 + g * 5.5;
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(
          x + 80,
          gy + Math.sin(row + g) * 2.5,
          x + 170,
          gy - Math.cos(row + g) * 2.5,
          x + 254,
          gy,
        );
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(20, 14, 10, 0.45)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
  }
  return finalizeTexture(c, { repeatX: 3, repeatY: 3, anisotropy });
}

export function createPlasterWallTexture(
  baseHex = '#c5bfb4',
  anisotropy = 4,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const a = Math.random() * 0.06;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(20,22,26,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(c, { repeatX: 2, repeatY: 1, anisotropy });
}

export function createConcreteTexture(
  dark = false,
  anisotropy = 4,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = dark ? '#2a2f36' : '#595d61';
  ctx.fillRect(0, 0, 512, 512);

  // Tile seams
  ctx.strokeStyle = dark ? 'rgba(10,12,15,0.55)' : 'rgba(28,30,34,0.4)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Grit & subtle stains
  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = dark ? 35 + Math.random() * 35 : 70 + Math.random() * 55;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.16)`;
    ctx.fillRect(x, y, Math.random() * 4 + 1, Math.random() * 4 + 1);
  }

  return finalizeTexture(c, { repeatX: 4, repeatY: 4, anisotropy });
}

export function createWetAsphaltTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#1f2329';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 22 + Math.random() * 34;
    ctx.fillStyle = `rgba(${s},${s + 2},${s + 5},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Damp sheen patches
  for (let p = 0; p < 12; p++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const r = 40 + Math.random() * 80;
    const grad = ctx.createRadialGradient(gx, gy, 5, gx, gy, r);
    grad.addColorStop(0, 'rgba(95, 112, 134, 0.24)');
    grad.addColorStop(1, 'rgba(30, 34, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dashed lane lines
  ctx.fillStyle = 'rgba(220, 214, 196, 0.45)';
  for (let y = 20; y < 512; y += 96) {
    ctx.fillRect(252, y, 8, 52);
  }

  return finalizeTexture(c, { repeatX: 1, repeatY: 6, anisotropy });
}

export function createMarbleTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#252a30';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle marble veining
  for (let v = 0; v < 26; v++) {
    ctx.strokeStyle =
      v % 3 === 0 ? 'rgba(180,175,165,0.12)' : 'rgba(110,122,135,0.11)';
    ctx.lineWidth = Math.random() * 2.5 + 0.5;
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.3) * 90;
      y += (Math.random() - 0.3) * 90;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(10,12,14,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  return finalizeTexture(c, { repeatX: 4, repeatY: 4, anisotropy });
}

export function createBuildingFacadeTexture(
  variant: 'warm' | 'cool' | 'dark' = 'cool',
  anisotropy = 4,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 512);
  const bg =
    variant === 'warm' ? '#4f4a45' : variant === 'dark' ? '#242931' : '#36414d';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal mullions
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = 'rgba(12,14,18,0.45)';
    ctx.fillRect(0, y, 256, 4);
  }
  // Windows
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = (row * 13 + col * 7 + (variant === 'warm' ? 3 : 1)) % 5 === 0;
      const warmWindow = (row + col) % 3 === 0;
      const wx = 10 + col * 40;
      const wy = 8 + row * 32;
      if (lit) {
        ctx.fillStyle = warmWindow
          ? 'rgba(224, 192, 132, 0.78)'
          : 'rgba(164, 190, 212, 0.55)';
      } else {
        ctx.fillStyle =
          variant === 'dark'
            ? 'rgba(18, 26, 36, 0.85)'
            : 'rgba(30, 44, 58, 0.82)';
      }
      ctx.fillRect(wx, wy, 30, 20);
    }
  }
  return finalizeTexture(c, { repeatX: 1, repeatY: 1, anisotropy });
}

export function createDeparturesBoardTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(1024, 384);
  ctx.fillStyle = '#111418';
  ctx.fillRect(0, 0, 1024, 384);

  ctx.strokeStyle = '#333b45';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 1004, 364);

  ctx.fillStyle = '#c8a25a';
  ctx.font = '600 28px "IBM Plex Mono", monospace';
  ctx.fillText('ASTER CENTRAL — DEPARTURES', 44, 64);

  ctx.fillStyle = '#7e8792';
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText('TIME      DESTINATION            PLATFORM    STATUS', 44, 108);

  const rows = [
    ['04:17', 'OLD HARBOR LINE', 'PLAT 03', 'SUSPENDED', true],
    ['--:--', 'WESTBROOK ANNEX', 'PLAT 01', 'OFFLINE', false],
    ['--:--', 'MERIDIAN LOOP', 'PLAT 02', 'CANCELLED', false],
    ['--:--', 'NORTHGATE YARD', 'PLAT 04', 'CLOSED', false],
  ] as const;

  rows.forEach((r, idx) => {
    const y = 166 + idx * 54;
    ctx.fillStyle = r[4] ? 'rgba(200, 162, 90, 0.14)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(34, y - 34, 956, 44);
    ctx.fillStyle = r[4] ? '#f2d38a' : '#7b828b';
    ctx.font = r[4]
      ? '600 30px "IBM Plex Mono", monospace'
      : '500 24px "IBM Plex Mono", monospace';
    ctx.fillText(r[0], 46, y);
    ctx.fillText(r[1], 220, y);
    ctx.fillText(r[2], 620, y);
    ctx.fillText(r[3], 795, y);
  });

  const tex = finalizeTexture(c, { anisotropy });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createErasedPhotoTexture(
  unaltered = false,
  anisotropy = 4,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 384);

  // Morning riverfront backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, 240);
  sky.addColorStop(0, '#4f6477');
  sky.addColorStop(1, '#9ca3a6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 240);

  // Distant Aster City skyline silhouettes
  ctx.fillStyle = '#33404c';
  const towers = [
    [20, 120, 42, 120],
    [70, 88, 38, 152],
    [118, 110, 52, 130],
    [190, 74, 46, 166],
    [260, 102, 54, 138],
    [340, 84, 40, 156],
    [392, 116, 68, 124],
    [465, 96, 40, 144],
  ];
  towers.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));

  // River & pier railing
  ctx.fillStyle = '#2d3944';
  ctx.fillRect(0, 220, 512, 55);
  ctx.fillStyle = '#484f55';
  ctx.fillRect(0, 275, 512, 109);
  ctx.strokeStyle = '#6c747c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.lineTo(512, 260);
  ctx.stroke();

  // Daniel (left figure)
  ctx.fillStyle = '#1f252c'; // jacket
  ctx.beginPath();
  ctx.roundRect(120, 198, 102, 160, 18);
  ctx.fill();
  // Bent right arm reaching toward erased gap
  ctx.fillRect(206, 206, 56, 24);
  ctx.fillStyle = '#5a3a28'; // skin tone
  ctx.beginPath();
  ctx.ellipse(171, 156, 30, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141312'; // short neat hair
  ctx.beginPath();
  ctx.ellipse(171, 134, 30, 18, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#181412';
  ctx.beginPath();
  ctx.arc(160, 154, 3, 0, Math.PI * 2);
  ctx.arc(182, 154, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(171, 167, 10, 0.2, Math.PI - 0.2);
  ctx.stroke();

  if (unaltered) {
    // Elias Vance standing right beside Daniel!
    ctx.fillStyle = '#3d454c';
    ctx.beginPath();
    ctx.roundRect(256, 190, 98, 168, 18);
    ctx.fill();
    ctx.fillStyle = '#d2b295';
    ctx.beginPath();
    ctx.ellipse(305, 146, 28, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a221d';
    ctx.beginPath();
    ctx.ellipse(305, 122, 29, 20, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#181818';
    ctx.beginPath();
    ctx.arc(294, 144, 3, 0, Math.PI * 2);
    ctx.arc(316, 144, 3, 0, Math.PI * 2);
    ctx.fill();
    // Key tag marked 017
    ctx.fillStyle = '#c8a25a';
    ctx.fillRect(280, 292, 22, 16);
    ctx.fillStyle = '#14171c';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('017', 283, 303);
  } else {
    // Eerie blurred/erased void where Elias was digitally painted out
    const smudge = ctx.createRadialGradient(304, 240, 12, 304, 240, 92);
    smudge.addColorStop(0, 'rgba(130, 134, 138, 0.9)');
    smudge.addColorStop(0.55, 'rgba(105, 112, 118, 0.55)');
    smudge.addColorStop(1, 'rgba(105, 112, 118, 0)');
    ctx.fillStyle = smudge;
    ctx.fillRect(228, 102, 160, 250);

    // Subtle photographic seam
    ctx.strokeStyle = 'rgba(235, 228, 210, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(256, 112);
    ctx.lineTo(256, 355);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Aged print border
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 18;
  ctx.strokeRect(0, 0, 512, 384);

  const tex = finalizeTexture(c, { anisotropy });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createServerRackTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 512);
  ctx.fillStyle = '#11151b';
  ctx.fillRect(0, 0, 256, 512);

  for (let row = 0; row < 20; row++) {
    const y = 14 + row * 24;
    ctx.fillStyle = '#1c222b';
    ctx.fillRect(16, y, 224, 18);
    ctx.fillStyle = '#0a0d11';
    ctx.fillRect(24, y + 4, 140, 10);

    // Subtle muted gold & cool slate indicators
    for (let led = 0; led < 4; led++) {
      const lx = 178 + led * 14;
      const active = (row * 7 + led * 3) % 4 !== 0;
      ctx.fillStyle = active
        ? led === 3 && row % 5 === 0
          ? '#c8a25a'
          : '#5c829e'
        : '#222831';
      ctx.fillRect(lx, y + 6, 8, 5);
    }
  }
  return finalizeTexture(c, { anisotropy });
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.6)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(
  topHex: string,
  midHex: string,
  bottomHex: string,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(64, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topHex);
  g.addColorStop(0.55, midHex);
  g.addColorStop(1, bottomHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSurfaceBumpTexture(
  pattern: 'wood' | 'concrete' | 'plaster' | 'marble',
  repeatX = 3,
  repeatY = 3,
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'wood') {
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, y + 30, 256, 2);
      ctx.strokeStyle = 'rgba(215,215,215,0.28)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const gy = y + 4 + g * 4.5;
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(85, gy + 1.8, 170, gy - 1.8, 256, gy);
        ctx.stroke();
      }
    }
  } else if (pattern === 'concrete') {
    for (let i = 0; i < 2400; i++) {
      const v = 96 + Math.floor(Math.random() * 68);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else if (pattern === 'marble') {
    ctx.strokeStyle = '#505050';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    for (let v = 0; v < 14; v++) {
      ctx.strokeStyle = 'rgba(220,220,220,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, Math.random() * 256);
      ctx.lineTo(Math.random() * 256, Math.random() * 256);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 1800; i++) {
      const v = 110 + Math.floor(Math.random() * 38);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
  }

  return finalizeTexture(c, { repeatX, repeatY, srgb: false, anisotropy: 2 });
}

export function createCorporateSignTexture(
  title = 'MERIDIAN PLAZA',
  subtitle = 'RESEARCH & ARCHIVE DIVISION',
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(1024, 256);
  ctx.fillStyle = '#12161c';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#39414d';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 996, 228);

  ctx.fillStyle = '#c8a25a';
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 512, 128);

  ctx.fillStyle = '#9ea6b0';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(subtitle, 512, 184);

  const tex = finalizeTexture(c, { anisotropy: 4 });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createMonitorScreenTexture(variant: 'security' | 'medical' = 'security'): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 160);
  ctx.fillStyle = '#0c1218';
  ctx.fillRect(0, 0, 256, 160);

  if (variant === 'security') {
    ctx.strokeStyle = '#3a576e';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, 114, 68);
    ctx.strokeRect(134, 8, 114, 68);
    ctx.strokeRect(8, 84, 114, 68);
    ctx.strokeRect(134, 84, 114, 68);

    ctx.fillStyle = '#c8a25a';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('CAM 01 ATRIUM', 14, 24);
    ctx.fillText('CAM 02 ELEVATOR', 140, 24);
    ctx.fillText('SUB-B CORRIDOR', 14, 100);
    ctx.fillText('VAULT 017 LOCK', 140, 100);

    // Mini grid bars
    ctx.fillStyle = 'rgba(104, 148, 182, 0.25)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(16, 36 + i * 8, 86, 4);
      ctx.fillRect(142, 36 + i * 8, 80, 4);
    }
  } else {
    ctx.strokeStyle = '#5c96bd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 10; x < 246; x += 6) {
      const y = 78 + Math.sin(x * 0.11) * (x % 36 === 0 ? 34 : 10);
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#c8a25a';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('SUBJECT 017 — RECALL DRIFT', 18, 28);
    ctx.fillStyle = '#7ea3bd';
    ctx.fillText('BASELINE: PARTIAL   STATUS: ACTIVE', 18, 138);
  }

  const tex = finalizeTexture(c, { anisotropy: 2 });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createVolumetricBeamTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(128, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(232, 206, 152, 0.28)');
  g.addColorStop(0.55, 'rgba(205, 195, 175, 0.08)');
  g.addColorStop(1, 'rgba(205, 195, 175, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function createSkinTextureSet(
  baseHex = '#623c29',
  size = 512,
  anisotropy = 4,
): PbrTextureSet {
  const rand = seededRand(4021);
  const [r, g, b] = hexToRgb(baseHex);

  const [cMap, ctxM] = createCanvas(size, size);
  const [cBump, ctxB] = createCanvas(size, size);
  const [cRough, ctxR] = createCanvas(size, size);

  ctxM.fillStyle = `rgb(${r},${g},${b})`;
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(165,165,165)'; // ~0.65 roughness
  ctxR.fillRect(0, 0, size, size);

  // Broad warm melanin/undertone mottling
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 18 + rand() * 52;
    const delta = (rand() - 0.5) * 18;
    const warm = rand() > 0.5 ? 6 : -4;
    const grad = ctxM.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${Math.round(r + delta + warm)},${Math.round(g + delta * 0.85)},${Math.round(b + delta * 0.7)},0.09)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxM.fillStyle = grad;
    ctxM.beginPath();
    ctxM.arc(x, y, rad, 0, Math.PI * 2);
    ctxM.fill();
  }

  // Fine skin pores & subtle relief
  const poreCount = Math.round((size * size) / 14);
  for (let i = 0; i < poreCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const dark = rand() > 0.45;
    const pr = 0.6 + rand() * 1.1;
    ctxM.fillStyle = dark ? 'rgba(28,14,8,0.09)' : 'rgba(176,120,86,0.05)';
    ctxM.fillRect(x, y, pr, pr);
    const bv = dark ? 104 + Math.floor(rand() * 18) : 138 + Math.floor(rand() * 20);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, pr, pr);
    const rv = dark ? 182 : 148;
    ctxR.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    ctxR.fillRect(x, y, pr * 1.6, pr * 1.6);
  }

  return {
    map: finalizeTexture(cMap, { repeatX: 1, repeatY: 1, anisotropy }),
    bumpMap: finalizeTexture(cBump, { repeatX: 1, repeatY: 1, srgb: false, anisotropy }),
    roughnessMap: finalizeTexture(cRough, { repeatX: 1, repeatY: 1, srgb: false, anisotropy }),
  };
}

/**
 * Front-centered cylindrical/spherical face texture.
 * u = 0.5 faces +Z (front center of face), u = 0 / 1 faces -Z (back of head / nape).
 * v = 0 (canvas bottom, y = size) is neck/chin edge; v = 1 (y = 0) is crown.
 */
export function createFaceTextureSet(
  baseHex = '#623c29',
  size = 512,
  anisotropy = 4,
): PbrTextureSet {
  const rand = seededRand(8173);
  const [r, g, b] = hexToRgb(baseHex);

  const [cMap, ctxM] = createCanvas(size, size);
  const [cBump, ctxB] = createCanvas(size, size);
  const [cRough, ctxR] = createCanvas(size, size);

  // Base fill
  ctxM.fillStyle = `rgb(${r},${g},${b})`;
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(164,164,164)';
  ctxR.fillRect(0, 0, size, size);

  // Subtle vertical warmth gradient (richer jaw/neck shadow, softer warmer midface)
  const vGrad = ctxM.createLinearGradient(0, 0, 0, size);
  vGrad.addColorStop(0, 'rgba(38,22,14,0.12)');
  vGrad.addColorStop(0.28, 'rgba(130,82,56,0.12)');
  vGrad.addColorStop(0.55, 'rgba(142,78,52,0.08)');
  vGrad.addColorStop(0.78, 'rgba(34,18,12,0.14)');
  vGrad.addColorStop(1, 'rgba(22,12,8,0.28)');
  ctxM.fillStyle = vGrad;
  ctxM.fillRect(0, 0, size, size);

  // Natural cheek & forehead highlights (soft organic radial gradients)
  const paintGlow = (
    ctx: CanvasRenderingContext2D,
    ux: number,
    vy: number,
    rx: number,
    ry: number,
    color: string,
  ) => {
    ctx.save();
    ctx.translate(ux * size, (1 - vy) * size);
    ctx.scale(rx, ry);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.5);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Subtle T-zone highlight & lower roughness (nose bridge + forehead + cheeks)
  paintGlow(ctxM, 0.5, 0.64, 0.18, 0.14, 'rgba(164,108,78,0.2)');
  paintGlow(ctxM, 0.41, 0.46, 0.12, 0.11, 'rgba(154,88,64,0.16)');
  paintGlow(ctxM, 0.59, 0.46, 0.12, 0.11, 'rgba(154,88,64,0.16)');
  paintGlow(ctxR, 0.5, 0.64, 0.18, 0.14, 'rgba(116,116,116,0.65)'); // slight forehead sheen
  paintGlow(ctxR, 0.5, 0.48, 0.08, 0.15, 'rgba(112,112,112,0.72)'); // nose bridge sheen
  paintGlow(ctxR, 0.41, 0.46, 0.11, 0.1, 'rgba(128,128,128,0.5)');
  paintGlow(ctxR, 0.59, 0.46, 0.11, 0.1, 'rgba(128,128,128,0.5)');

  // Under-eye socket depth shading (both eyes at u ≈ 0.445 / 0.555, v ≈ 0.54)
  paintGlow(ctxM, 0.442, 0.535, 0.075, 0.055, 'rgba(28,16,12,0.34)');
  paintGlow(ctxM, 0.558, 0.535, 0.075, 0.055, 'rgba(28,16,12,0.34)');
  paintGlow(ctxM, 0.442, 0.5, 0.068, 0.032, 'rgba(42,22,18,0.22)');
  paintGlow(ctxM, 0.558, 0.5, 0.068, 0.032, 'rgba(42,22,18,0.22)');

  // Subtle nasolabial folds & hollow beneath lower lip
  ctxM.strokeStyle = 'rgba(30,15,10,0.22)';
  ctxM.lineWidth = Math.max(2, size * 0.008);
  ctxM.lineCap = 'round';
  ctxM.beginPath();
  ctxM.moveTo(size * 0.465, size * 0.52);
  ctxM.quadraticCurveTo(size * 0.435, size * 0.585, size * 0.432, size * 0.65);
  ctxM.moveTo(size * 0.535, size * 0.52);
  ctxM.quadraticCurveTo(size * 0.565, size * 0.585, size * 0.568, size * 0.65);
  ctxM.stroke();
  paintGlow(ctxM, 0.5, 0.305, 0.07, 0.032, 'rgba(28,14,10,0.28)');

  // Softly blended temple, sideburn & nape taper fade into short black hair
  const fadeAlphaAt = (u: number, v: number): number => {
    const distFromFront = Math.abs(u - 0.5) * 2; // 0 front, 1 back
    // Hairline height sits higher at forehead (~0.72), drops around temples (~0.56) and back nape (~0.27)
    let hairStartV = 0.73;
    if (distFromFront > 0.25 && distFromFront <= 0.58) {
      const t = (distFromFront - 0.25) / 0.33;
      hairStartV = 0.73 - t * 0.22; // gentle temple contour down to sideburn area
    } else if (distFromFront > 0.58) {
      const t = (distFromFront - 0.58) / 0.42;
      hairStartV = 0.51 - t * 0.25; // smoothly drops at rear nape
    }
    if (v <= hairStartV - 0.06) return 0;
    const norm = Math.min(1, (v - (hairStartV - 0.06)) / 0.14);
    return norm * norm * 0.96;
  };

  // Paint fade region with fine coiled stippling for believable barber fade transition
  const step = Math.max(2, Math.floor(size / 220));
  for (let py = 0; py < size; py += step) {
    const v = 1 - py / size;
    for (let px = 0; px < size; px += step) {
      const u = px / size;
      const fa = fadeAlphaAt(u, v);
      if (fa > 0.02) {
        const density = fa * (0.65 + rand() * 0.35);
        if (rand() < density + 0.15) {
          ctxM.fillStyle = `rgba(16,14,14,${Math.min(0.95, fa * 0.92)})`;
          ctxM.fillRect(px, py, step, step);
          ctxB.fillStyle = `rgba(162,162,162,${fa * 0.55})`;
          ctxB.fillRect(px, py, step, step);
          ctxR.fillStyle = `rgba(225,225,225,${fa * 0.7})`;
          ctxR.fillRect(px, py, step, step);
        }
      }
    }
  }

  // Subtle sideburn edges
  const paintSideburn = (uCenter: number) => {
    for (let i = 0; i < 420; i++) {
      const u = uCenter + (rand() - 0.5) * 0.022;
      const v = 0.43 + rand() * 0.15;
      ctxM.fillStyle = `rgba(18,15,14,${0.2 + rand() * 0.42})`;
      ctxM.fillRect(u * size, (1 - v) * size, 1.8, 1.8);
    }
  };
  paintSideburn(0.325);
  paintSideburn(0.675);

  // Subtle neat 23-year-old beard/stubble shadow on jawline, chin & upper lip
  for (let i = 0; i < 1600; i++) {
    const u = 0.38 + rand() * 0.24;
    const du = Math.abs(u - 0.5) / 0.12;
    const jawV = 0.23 + du * du * 0.14 + (rand() - 0.5) * 0.08;
    if (rand() < 0.72) {
      ctxM.fillStyle = `rgba(20,14,12,${0.05 + rand() * 0.1})`;
      ctxM.fillRect(u * size, (1 - jawV) * size, 1.6, 1.6);
    }
  }
  // Upper lip subtle mustache shadow
  for (let i = 0; i < 320; i++) {
    const u = 0.46 + rand() * 0.08;
    const v = 0.375 + rand() * 0.032;
    ctxM.fillStyle = `rgba(22,15,12,${0.06 + rand() * 0.1})`;
    ctxM.fillRect(u * size, (1 - v) * size, 1.5, 1.5);
  }

  // Fine pore grain across entire face
  const pores = Math.round((size * size) / 16);
  for (let i = 0; i < pores; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const dark = rand() > 0.46;
    ctxM.fillStyle = dark ? 'rgba(22,11,6,0.08)' : 'rgba(182,126,90,0.04)';
    ctxM.fillRect(x, y, 1.1, 1.1);
    const bv = dark ? 110 : 144;
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
    ctxB.fillRect(x, y, 1.2, 1.2);
  }

  return {
    map: finalizeTexture(cMap, { repeatX: 1, repeatY: 1, anisotropy }),
    bumpMap: finalizeTexture(cBump, { repeatX: 1, repeatY: 1, srgb: false, anisotropy }),
    roughnessMap: finalizeTexture(cRough, { repeatX: 1, repeatY: 1, srgb: false, anisotropy }),
  };
}

export function createHairTextureSet(size = 512, anisotropy = 4): PbrTextureSet {
  const rand = seededRand(9917);
  const [cMap, ctxM] = createCanvas(size, size);
  const [cBump, ctxB] = createCanvas(size, size);
  const [cRough, ctxR] = createCanvas(size, size);

  ctxM.fillStyle = '#121010';
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(218,218,218)';
  ctxR.fillRect(0, 0, size, size);

  // Thousands of fine tight coiled micro-curls for realistic short natural Black hair
  const coils = Math.round((size * size) / 26);
  for (let i = 0; i < coils; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1.6 + rand() * 3.0;
    const shade = 14 + Math.floor(rand() * 28);
    ctxM.strokeStyle = `rgb(${shade + 2},${shade},${shade})`;
    ctxM.lineWidth = 1.2 + rand() * 1.1;
    ctxM.beginPath();
    ctxM.arc(x, y, rad, rand() * Math.PI, (1.2 + rand() * 0.9) * Math.PI);
    ctxM.stroke();

    const bv = 115 + Math.floor(rand() * 125);
    ctxB.strokeStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.lineWidth = 1.3 + rand() * 1.0;
    ctxB.beginPath();
    ctxB.arc(x, y, rad, 0, Math.PI * 1.5);
    ctxB.stroke();

    const rv = 188 + Math.floor(rand() * 54);
    ctxR.strokeStyle = `rgb(${rv},${rv},${rv})`;
    ctxR.lineWidth = 1.4;
    ctxR.beginPath();
    ctxR.arc(x, y, rad, 0, Math.PI * 1.5);
    ctxR.stroke();
  }

  return {
    map: finalizeTexture(cMap, { repeatX: 2, repeatY: 2, anisotropy }),
    bumpMap: finalizeTexture(cBump, { repeatX: 2, repeatY: 2, srgb: false, anisotropy }),
    roughnessMap: finalizeTexture(cRough, { repeatX: 2, repeatY: 2, srgb: false, anisotropy }),
  };
}

export function createEyeIrisTexture(size = 256): THREE.CanvasTexture {
  const rand = seededRand(1217);
  const [c, ctx] = createCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Warm off-white ivory sclera with gentle corner shading
  const sGrad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.5);
  sGrad.addColorStop(0, '#eeeae2');
  sGrad.addColorStop(0.68, '#e3ddd2');
  sGrad.addColorStop(1, '#c4b1a6');
  ctx.fillStyle = sGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle sclera micro-veins at outer rim
  ctx.strokeStyle = 'rgba(155,78,70,0.16)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * size * 0.48, cy + Math.sin(a) * size * 0.48);
    ctx.quadraticCurveTo(
      cx + Math.cos(a + 0.12) * size * 0.36,
      cy + Math.sin(a + 0.12) * size * 0.36,
      cx + Math.cos(a) * size * 0.25,
      cy + Math.sin(a) * size * 0.25,
    );
    ctx.stroke();
  }

  // Deep dark-brown African iris with radial fibers
  const irisR = size * 0.235;
  const iGrad = ctx.createRadialGradient(cx, cy, irisR * 0.35, cx, cy, irisR);
  iGrad.addColorStop(0, '#4a2d1b');
  iGrad.addColorStop(0.55, '#331d11');
  iGrad.addColorStop(0.88, '#1e120b');
  iGrad.addColorStop(1, '#0e0906');
  ctx.fillStyle = iGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + (rand() - 0.5) * 0.06;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(112,72,42,0.34)' : 'rgba(24,12,7,0.45)';
    ctx.lineWidth = 1.0 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * irisR * 0.42, cy + Math.sin(a) * irisR * 0.42);
    ctx.lineTo(cx + Math.cos(a) * irisR * 0.9, cy + Math.sin(a) * irisR * 0.9);
    ctx.stroke();
  }

  // Pupil + crisp subtle eye catchlight dot
  ctx.fillStyle = '#070606';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.46, 0, Math.PI * 2);
  ctx.fill();

  // Gentle upper-eyelid ambient shadow over top of sclera/iris
  const lidShadow = ctx.createLinearGradient(0, cy - size * 0.35, 0, cy + size * 0.05);
  lidShadow.addColorStop(0, 'rgba(26,14,10,0.42)');
  lidShadow.addColorStop(1, 'rgba(26,14,10,0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 0, size, size);

  const tex = finalizeTexture(c, { anisotropy: 4 });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createFabricTextureSet(
  baseHex: string,
  style: 'jacket' | 'shirt' | 'pants' | 'leather' | 'sneaker',
  size = 512,
  anisotropy = 4,
): PbrTextureSet {
  const rand = seededRand(
    style === 'jacket' ? 1103 : style === 'shirt' ? 2207 : style === 'pants' ? 3313 : style === 'leather' ? 4409 : 5501,
  );
  const [r, g, b] = hexToRgb(baseHex);

  const [cMap, ctxM] = createCanvas(size, size);
  const [cBump, ctxB] = createCanvas(size, size);
  const [cRough, ctxR] = createCanvas(size, size);

  ctxM.fillStyle = `rgb(${r},${g},${b})`;
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  const baseRough =
    style === 'leather' ? 118 : style === 'sneaker' ? 132 : style === 'jacket' ? 204 : 226;
  ctxR.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  ctxR.fillRect(0, 0, size, size);

  if (style === 'jacket' || style === 'pants') {
    // Diagonal twill weave + natural brushed micro-creases
    const step = style === 'jacket' ? 4 : 3;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const twill = ((x + y) / step) % 4;
        const delta = twill === 0 ? 7 : twill === 2 ? -6 : (rand() - 0.5) * 4;
        ctxM.fillStyle = `rgb(${Math.max(0, Math.min(255, Math.round(r + delta)))},${Math.max(0, Math.min(255, Math.round(g + delta)))},${Math.max(0, Math.min(255, Math.round(b + delta)))})`;
        ctxM.fillRect(x, y, step, step);
        const bv = 128 + Math.round(delta * 4.2);
        ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
        ctxB.fillRect(x, y, step, step);
      }
    }
    // Soft cloth drape/fold shading bands
    for (let i = 0; i < 14; i++) {
      const fx = rand() * size;
      const fy = rand() * size;
      const fw = 36 + rand() * 90;
      const fh = 12 + rand() * 34;
      ctxM.save();
      ctxM.translate(fx, fy);
      ctxM.rotate((rand() - 0.5) * 0.9);
      const dark = i % 2 === 0;
      const fg = ctxM.createLinearGradient(0, -fh, 0, fh);
      fg.addColorStop(0, 'rgba(0,0,0,0)');
      fg.addColorStop(0.5, dark ? 'rgba(8,10,14,0.16)' : 'rgba(220,225,232,0.06)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctxM.fillStyle = fg;
      ctxM.fillRect(-fw, -fh, fw * 2, fh * 2);
      ctxM.restore();

      ctxB.save();
      ctxB.translate(fx, fy);
      ctxB.rotate((rand() - 0.5) * 0.9);
      const bg = ctxB.createLinearGradient(0, -fh, 0, fh);
      bg.addColorStop(0, 'rgba(128,128,128,0)');
      bg.addColorStop(0.5, dark ? 'rgba(72,72,72,0.45)' : 'rgba(176,176,176,0.38)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      ctxB.fillStyle = bg;
      ctxB.fillRect(-fw, -fh, fw * 2, fh * 2);
      ctxB.restore();
    }
  } else if (style === 'shirt') {
    // Fine cotton jersey knit horizontal rows
    for (let y = 0; y < size; y += 3) {
      const shade = y % 6 === 0 ? 5 : -4;
      ctxM.fillStyle = `rgba(${shade > 0 ? 255 : 0},${shade > 0 ? 255 : 0},${shade > 0 ? 255 : 0},0.035)`;
      ctxM.fillRect(0, y, size, 1.5);
      const bv = shade > 0 ? 142 : 114;
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(0, y, size, 1.5);
    }
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctxM.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      ctxM.fillRect(x, y, 2, 1.2);
    }
  } else {
    // Pebbled leather / sneaker grain
    const pebbles = Math.round((size * size) / 36);
    for (let i = 0; i < pebbles; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 1.4 + rand() * 2.8;
      const delta = (rand() - 0.5) * 14;
      ctxM.fillStyle = `rgb(${Math.round(r + delta)},${Math.round(g + delta)},${Math.round(b + delta)})`;
      ctxM.beginPath();
      ctxM.arc(x, y, rad, 0, Math.PI * 2);
      ctxM.fill();
      const bv = 128 + Math.round(delta * 4);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.beginPath();
      ctxB.arc(x, y, rad, 0, Math.PI * 2);
      ctxB.fill();
      const rv = baseRough + Math.round((rand() - 0.5) * 32);
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxR.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  const repeat = style === 'jacket' || style === 'pants' ? 2 : style === 'shirt' ? 3 : 1;
  return {
    map: finalizeTexture(cMap, { repeatX: repeat, repeatY: repeat, anisotropy }),
    bumpMap: finalizeTexture(cBump, { repeatX: repeat, repeatY: repeat, srgb: false, anisotropy }),
    roughnessMap: finalizeTexture(cRough, { repeatX: repeat, repeatY: repeat, srgb: false, anisotropy }),
  };
}
