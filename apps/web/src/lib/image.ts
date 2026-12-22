import { MAX_IMAGE_SIZE_BYTES } from '@cleanloop/shared';

export interface ProcessedImageResult {
  file: File;
  previewUrl: string;
  originalBytes: number;
  processedBytes: number;
  exifStripped: boolean;
}

/**
 * Re-encodes selected/captured photos via HTMLCanvasElement:
 * 1. Strips ALL EXIF metadata (camera make, timestamp, embedded GPS tags) on device.
 * 2. Scales down oversized mobile camera photos (max 1600px) to save mobile bandwidth.
 * 3. Outputs WebP or JPEG under the 5 MB limit.
 */
export async function compressAndStripExif(inputFile: File): Promise<ProcessedImageResult> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(inputFile.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP image file.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(inputFile);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode image. Please try another photo.'));
    image.src = dataUrl;
  });

  const maxDim = 1600;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image preparation.');
  }

  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
      'image/jpeg',
      0.84
    );
  });

  if (blob.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('Compressed image still exceeds 5 MB. Please take a lower-resolution photo.');
  }

  const cleanFile = new File([blob], `cleanloop-evidence-${Date.now()}.jpg`, {
    type: 'image/jpeg',
  });

  return {
    file: cleanFile,
    previewUrl: URL.createObjectURL(cleanFile),
    originalBytes: inputFile.size,
    processedBytes: cleanFile.size,
    exifStripped: true,
  };
}
