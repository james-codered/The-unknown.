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
