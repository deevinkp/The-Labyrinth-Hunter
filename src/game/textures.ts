import * as THREE from 'three';

export interface ProceduralTextures {
  wallMap: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  ceilMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createNoiseCanvas(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, s: number) => void
): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  drawFn(ctx, size);
  return cv;
}

export function buildProceduralTextures(maxAniso: number): ProceduralTextures {
  const wallAlbedoCv = createNoiseCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#33383c';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * 48;
      ctx.fillStyle = 'rgba(10,12,15,0.55)';
      ctx.fillRect(0, r * rh, s, 4);
      for (let c = -1; c < 6; c++) {
        const x = c * 110 + offset;
        const shade = 42 + Math.floor(Math.random() * 26);
        ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 4})`;
        ctx.fillRect(x + 3, r * rh + 4, 104, rh - 6);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(x, r * rh, 4, rh);
      }
    }
    const img = ctx.getImageData(0, 0, s, s);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);

    // Damp moss patches near floor edge
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * s;
      const y = s - Math.random() * 140;
      const r = 12 + Math.random() * 34;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(34, 54, 30, 0.55)');
      g.addColorStop(1, 'rgba(34, 54, 30, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dried rust/blood stains
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * s;
      const y = 80 + Math.random() * 260;
      ctx.fillStyle = 'rgba(72, 18, 16, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y, 8 + Math.random() * 14, 16 + Math.random() * 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 2, y, 3, 28 + Math.random() * 44);
    }

    // Cracks
    ctx.strokeStyle = 'rgba(8, 9, 12, 0.78)';
    for (let i = 0; i < 7; i++) {
      let x = Math.random() * s;
      let y = Math.random() * s;
      ctx.lineWidth = 1 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (Math.random() - 0.5) * 44;
        y += 14 + Math.random() * 32;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });

  const wallBumpCv = createNoiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let r = 0; r < 8; r++) {
      const rh = s / 8;
      ctx.fillStyle = '#262626';
      ctx.fillRect(0, r * rh, s, 3);
      const off = (r % 2) * 24;
      for (let c = -1; c < 6; c++) ctx.fillRect(c * 55 + off, r * rh, 3, rh);
    }
    const img = ctx.getImageData(0, 0, s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.max(0, Math.min(255, img.data[i] + (Math.random() - 0.5) * 42));
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
  });

  const floorCv = createNoiseCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#1b1f22';
    ctx.fillRect(0, 0, s, s);
    const step = s / 4;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = 26 + Math.floor(Math.random() * 16);
        ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 3})`;
        ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
      }
    }
    const img = ctx.getImageData(0, 0, s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 18;
      img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
    for (let i = 0; i < 6; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 24 + Math.random() * 48;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(10, 14, 16, 0.5)');
      g.addColorStop(1, 'rgba(10, 14, 16, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const ceilCv = createNoiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#121518';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#090b0d';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath();
    ctx.moveTo(0, s / 2);
    ctx.lineTo(s, s / 2);
    ctx.moveTo(s / 2, 0);
    ctx.lineTo(s / 2, s);
    ctx.stroke();
  });

  const wallMap = new THREE.CanvasTexture(wallAlbedoCv);
  wallMap.colorSpace = THREE.SRGBColorSpace;
  wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.anisotropy = maxAniso;

  const wallBump = new THREE.CanvasTexture(wallBumpCv);
  wallBump.wrapS = wallBump.wrapT = THREE.RepeatWrapping;
  wallBump.anisotropy = maxAniso;

  const floorMap = new THREE.CanvasTexture(floorCv);
  floorMap.colorSpace = THREE.SRGBColorSpace;
  floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.anisotropy = maxAniso;

  const ceilMap = new THREE.CanvasTexture(ceilCv);
  ceilMap.colorSpace = THREE.SRGBColorSpace;
  ceilMap.wrapS = ceilMap.wrapT = THREE.RepeatWrapping;
  ceilMap.anisotropy = maxAniso;

  return {
    wallMap,
    wallBump,
    floorMap,
    ceilMap,
    dispose: () => {
      wallMap.dispose();
      wallBump.dispose();
      floorMap.dispose();
      ceilMap.dispose();
    },
  };
}
