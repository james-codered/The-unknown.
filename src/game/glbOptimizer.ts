/**
 * Lossless-geometry binary GLB 2.0 texture optimizer.
 *
 * Re-encodes and downscales ONLY embedded image bufferViews (PNG/JPEG/WebP)
 * via browser Canvas while copying every mesh, vertex, normal, skin, bone,
 * morph target, material definition, and animation track byte-for-byte intact.
 */

export interface OptimizeGlbOptions {
  maxDimension: number; // e.g. 1024 (balanced) or 512 (ultra-light)
  jpegQuality?: number; // opaque color/roughness/ORM textures (default 0.85)
  normalQuality?: number; // normal maps preserved at higher quality (default 0.92)
  onProgress?: (current: number, total: number, detail: string) => void;
}

export interface OptimizeGlbResult {
  buffer: ArrayBuffer;
  fileName: string;
  originalBytes: number;
  optimizedBytes: number;
  texturesProcessed: number;
  texturesResized: number;
  imagesWithAlphaPreserved: number;
  preservedClipCount: number;
  preservedBoneHintCount: number;
  preservedMorphTargetCount: number;
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
  [key: string]: unknown;
}

interface GltfImage {
  name?: string;
  mimeType?: string;
  bufferView?: number;
  uri?: string;
  [key: string]: unknown;
}

interface GltfTexture {
  source?: number;
  sampler?: number;
  extensions?: Record<string, unknown>;
  [key: string]: unknown;
}

interface GltfMaterial {
  alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
  normalTexture?: { index: number };
  pbrMetallicRoughness?: {
    baseColorTexture?: { index: number };
    metallicRoughnessTexture?: { index: number };
  };
  [key: string]: unknown;
}

interface GltfJson {
  asset?: { version?: string; generator?: string };
  buffers?: Array<{ byteLength: number; uri?: string }>;
  bufferViews?: GltfBufferView[];
  accessors?: Array<{ bufferView?: number; sparse?: { indices?: { bufferView?: number }; values?: { bufferView?: number } } }>;
  images?: GltfImage[];
  textures?: GltfTexture[];
  materials?: GltfMaterial[];
  animations?: unknown[];
  skins?: Array<{ joints?: number[] }>;
  meshes?: Array<{ primitives?: Array<{ targets?: unknown[] }> }>;
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  [key: string]: unknown;
}

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

function padTo4(len: number): number {
  return (len + 3) & ~3;
}

async function decodeImageFromBytes(
  bytes: Uint8Array,
  mimeType: string,
): Promise<{ width: number; height: number; source: CanvasImageSource; cleanup: () => void }> {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy], { type: mimeType || 'image/png' });

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        width: bitmap.width,
        height: bitmap.height,
        source: bitmap,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode embedded texture image.'));
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      source: img,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function detectCanvasAlpha(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): boolean {
  // Sample a fast grid of pixels (max 64x64) to detect any meaningful transparency
  const sampleStepX = Math.max(1, Math.floor(w / 64));
  const sampleStepY = Math.max(1, Math.floor(h / 64));
  const imgData = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y += sampleStepY) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x += sampleStepX) {
      if (imgData[rowOff + x * 4 + 3] < 250) {
        return true;
      }
    }
  }
  return false;
}

function canvasToBytes(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Canvas failed to encode ${mimeType} texture.`));
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch(reject);
      },
      mimeType,
      quality,
    );
  });
}

function collectNonImageBufferViews(json: GltfJson): Set<number> {
  const used = new Set<number>();
  (json.accessors ?? []).forEach((acc) => {
    if (typeof acc.bufferView === 'number') used.add(acc.bufferView);
    if (typeof acc.sparse?.indices?.bufferView === 'number') {
      used.add(acc.sparse.indices.bufferView);
    }
    if (typeof acc.sparse?.values?.bufferView === 'number') {
      used.add(acc.sparse.values.bufferView);
    }
  });
  return used;
}

function classifyImageUsage(json: GltfJson): {
  normalImageIndices: Set<number>;
  alphaImageIndices: Set<number>;
} {
  const normalImageIndices = new Set<number>();
  const alphaImageIndices = new Set<number>();
  const textures = json.textures ?? [];

  const getSource = (texIdx?: number): number | null => {
    if (typeof texIdx !== 'number') return null;
    const t = textures[texIdx];
    if (!t) return null;
    if (typeof t.source === 'number') return t.source;
    const webpExt = t.extensions?.['EXT_texture_webp'] as { source?: number } | undefined;
    return typeof webpExt?.source === 'number' ? webpExt.source : null;
  };

  (json.materials ?? []).forEach((mat) => {
    const nSrc = getSource(mat.normalTexture?.index);
    if (nSrc !== null) normalImageIndices.add(nSrc);
    if (mat.alphaMode === 'MASK' || mat.alphaMode === 'BLEND') {
      const bSrc = getSource(mat.pbrMetallicRoughness?.baseColorTexture?.index);
      if (bSrc !== null) alphaImageIndices.add(bSrc);
    }
  });

  return { normalImageIndices, alphaImageIndices };
}

export async function optimizeGlbTextures(
  inputBuffer: ArrayBuffer,
  options: OptimizeGlbOptions,
): Promise<OptimizeGlbResult> {
  const {
    maxDimension,
    jpegQuality = 0.85,
    normalQuality = 0.92,
    onProgress,
  } = options;

  if (inputBuffer.byteLength < 20) {
    throw new Error('GLB file is too small or corrupted.');
  }

  const view = new DataView(inputBuffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  if (magic !== GLB_MAGIC || version !== 2) {
    throw new Error('Only binary glTF 2.0 (.glb) files are supported.');
  }

  // Locate JSON and BIN chunks
  let offset = 12;
  let jsonBytes: Uint8Array | null = null;
  let binBytes: Uint8Array | null = null;

  while (offset + 8 <= inputBuffer.byteLength) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(inputBuffer.byteLength, dataStart + chunkLen);

    if (chunkType === CHUNK_JSON) {
      jsonBytes = new Uint8Array(inputBuffer, dataStart, dataEnd - dataStart);
    } else if (chunkType === CHUNK_BIN) {
      binBytes = new Uint8Array(inputBuffer, dataStart, dataEnd - dataStart);
    }
    offset = dataStart + chunkLen;
  }

  if (!jsonBytes || !binBytes) {
    throw new Error('GLB is missing its JSON or binary data chunk.');
  }

  const jsonText = new TextDecoder().decode(jsonBytes);
  const json: GltfJson = JSON.parse(jsonText);

  const bufferViews = json.bufferViews ?? [];
  const images = json.images ?? [];
  const protectedViews = collectNonImageBufferViews(json);
  const { normalImageIndices, alphaImageIndices } = classifyImageUsage(json);

  const replacementByView = new Map<number, Uint8Array>();
  let texturesProcessed = 0;
  let texturesResized = 0;
  let imagesWithAlphaPreserved = 0;

  const totalImages = images.length;

  for (let i = 0; i < totalImages; i++) {
    const imgDef = images[i];
    const bvIdx = imgDef.bufferView;
    if (typeof bvIdx !== 'number' || !bufferViews[bvIdx] || protectedViews.has(bvIdx)) {
      continue;
    }
    if (replacementByView.has(bvIdx)) {
      continue;
    }

    const bv = bufferViews[bvIdx];
    if (bv.buffer !== 0) continue;

    const srcStart = bv.byteOffset ?? 0;
    const srcEnd = srcStart + bv.byteLength;
    if (srcEnd > binBytes.byteLength) continue;

    const originalSlice = binBytes.subarray(srcStart, srcEnd);
    const originalMime = imgDef.mimeType || 'image/png';
    texturesProcessed++;

    onProgress?.(
      texturesProcessed,
      totalImages,
      `Optimizing texture ${texturesProcessed}/${totalImages}...`,
    );

    // Yield briefly to keep Android UI responsive between heavy decodes
    await new Promise((r) => window.setTimeout(r, 8));

    let decoded: { width: number; height: number; source: CanvasImageSource; cleanup: () => void };
    try {
      decoded = await decodeImageFromBytes(originalSlice, originalMime);
    } catch {
      // Leave undecodable image untouched rather than breaking the GLB
      continue;
    }

    const canvas = document.createElement('canvas');
    try {
      const { width, height } = decoded;
      const maxSide = Math.max(width, height);
      const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));
      if (scale < 1) texturesResized++;

      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

      const isNormal = normalImageIndices.has(i);
      const mustKeepAlpha =
        alphaImageIndices.has(i) ||
        (originalMime !== 'image/jpeg' && detectCanvasAlpha(ctx, targetW, targetH));

      let targetMime = 'image/jpeg';
      let encoded: Uint8Array;

      if (mustKeepAlpha) {
        targetMime = 'image/png';
        encoded = await canvasToBytes(canvas, 'image/png');
        imagesWithAlphaPreserved++;
      } else {
        encoded = await canvasToBytes(
          canvas,
          'image/jpeg',
          isNormal ? normalQuality : jpegQuality,
        );
      }

      // Only replace if we actually shrank the byte size OR downscaled resolution
      if (encoded.byteLength < originalSlice.byteLength || scale < 1) {
        replacementByView.set(bvIdx, encoded);
        // Update mimeType on all images pointing to this bufferView
        images.forEach((otherImg) => {
          if (otherImg.bufferView === bvIdx) {
            otherImg.mimeType = targetMime;
          }
        });
      }
    } finally {
      decoded.cleanup();
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  // Rebuild BIN chunk copying every non-image bufferView byte-for-byte intact
  // with guaranteed 4-byte alignment on every bufferView offset.
  let totalBinLength = 0;
  const newOffsets = new Array<number>(bufferViews.length);
  const newLengths = new Array<number>(bufferViews.length);

  for (let i = 0; i < bufferViews.length; i++) {
    const bv = bufferViews[i];
    const replaced = replacementByView.get(i);
    const len = replaced ? replaced.byteLength : bv.byteLength;
    newOffsets[i] = totalBinLength;
    newLengths[i] = len;
    totalBinLength += padTo4(len);
  }

  const outBin = new Uint8Array(totalBinLength);
  for (let i = 0; i < bufferViews.length; i++) {
    const bv = bufferViews[i];
    const replaced = replacementByView.get(i);
    if (replaced) {
      outBin.set(replaced, newOffsets[i]);
    } else {
      const start = bv.byteOffset ?? 0;
      outBin.set(binBytes.subarray(start, start + bv.byteLength), newOffsets[i]);
    }
    bv.byteOffset = newOffsets[i];
    bv.byteLength = newLengths[i];
  }

  if (json.buffers && json.buffers[0]) {
    json.buffers[0].byteLength = outBin.byteLength;
  }

  // Cleanly re-pack GLB header + JSON chunk + BIN chunk
  const newJsonRaw = new TextEncoder().encode(JSON.stringify(json));
  const newJsonPaddedLen = padTo4(newJsonRaw.byteLength);
  const newJsonChunk = new Uint8Array(newJsonPaddedLen);
  newJsonChunk.fill(0x20); // spaces per glTF 2.0 spec
  newJsonChunk.set(newJsonRaw, 0);

  const totalGlbBytes = 12 + 8 + newJsonChunk.byteLength + 8 + outBin.byteLength;
  const outBuf = new ArrayBuffer(totalGlbBytes);
  const outView = new DataView(outBuf);
  const outU8 = new Uint8Array(outBuf);

  // Header
  outView.setUint32(0, GLB_MAGIC, true);
  outView.setUint32(4, 2, true);
  outView.setUint32(8, totalGlbBytes, true);

  // Chunk 0: JSON
  outView.setUint32(12, newJsonChunk.byteLength, true);
  outView.setUint32(16, CHUNK_JSON, true);
  outU8.set(newJsonChunk, 20);

  // Chunk 1: BIN
  const binHeaderStart = 20 + newJsonChunk.byteLength;
  outView.setUint32(binHeaderStart, outBin.byteLength, true);
  outView.setUint32(binHeaderStart + 4, CHUNK_BIN, true);
  outU8.set(outBin, binHeaderStart + 8);

  const preservedMorphTargetCount = (json.meshes ?? []).reduce((sum, m) => {
    const prims = m.primitives ?? [];
    return sum + prims.filter((p) => Array.isArray(p.targets) && p.targets.length > 0).length;
  }, 0);

  const preservedBoneHintCount = (json.skins ?? []).reduce(
    (sum, s) => sum + (s.joints?.length ?? 0),
    0,
  );

  return {
    buffer: outBuf,
    fileName: 'daniel-formal-mobile.glb',
    originalBytes: inputBuffer.byteLength,
    optimizedBytes: totalGlbBytes,
    texturesProcessed,
    texturesResized,
    imagesWithAlphaPreserved,
    preservedClipCount: json.animations?.length ?? 0,
    preservedBoneHintCount,
    preservedMorphTargetCount,
  };
}
