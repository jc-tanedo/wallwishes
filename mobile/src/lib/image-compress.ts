export const MAX_RAW_IMAGE_BYTES = 1_800_000;
export const MAX_IMAGE_DATA_URL_LENGTH = 2_800_000;

export type SupportedImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ImageSourceInput {
  uri: string;
  mimeType?: string | null;
  width?: number;
  height?: number;
  fileSize?: number | null;
}

export interface ImageFileReaderAdapter {
  readAsBase64(uri: string): Promise<{
    base64: string;
    mimeType?: string | null;
    sizeBytes?: number;
  }>;
}

export interface ImageManipulatorAdapter {
  manipulateToJpeg(options: {
    uri: string;
    maxDimension: number;
    compress: number;
    width?: number;
    height?: number;
  }): Promise<{
    uri: string;
    width: number;
    height: number;
    base64: string;
  }>;
}

export interface CompressedImageResult {
  dataUrl: string;
  mimeType: SupportedImageMime;
  sizeBytes: number;
  width?: number;
  height?: number;
  compressed: boolean;
}

const DEFAULT_COMPRESSION_STEPS: ReadonlyArray<{ maxDimension: number; compress: number }> = [
  { maxDimension: 1920, compress: 0.85 },
  { maxDimension: 1600, compress: 0.78 },
  { maxDimension: 1280, compress: 0.7 },
  { maxDimension: 960, compress: 0.6 },
  { maxDimension: 720, compress: 0.5 },
  { maxDimension: 512, compress: 0.4 },
];

export function estimateBase64Bytes(base64: string): number {
  const clean = base64.replace(/\s+/g, '');
  if (!clean) return 0;
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

function normalizeSupportedMime(
  mimeType?: string | null,
  uri?: string
): SupportedImageMime | null {
  const raw = mimeType?.split(';')[0].trim().toLowerCase();
  if (raw === 'image/png') return 'image/png';
  if (raw === 'image/jpeg' || raw === 'image/jpg') return 'image/jpeg';
  if (raw === 'image/webp') return 'image/webp';

  if (uri) {
    const cleanUri = uri.split('?')[0].toLowerCase();
    if (cleanUri.endsWith('.png')) return 'image/png';
    if (cleanUri.endsWith('.jpg') || cleanUri.endsWith('.jpeg')) return 'image/jpeg';
    if (cleanUri.endsWith('.webp')) return 'image/webp';
  }
  return null;
}

function buildDataUrl(mimeType: SupportedImageMime, base64: string): {
  dataUrl: string;
  sizeBytes: number;
} {
  const cleanBase64 = base64.replace(/[\r\n\s]+/g, '');
  return {
    dataUrl: `data:${mimeType};base64,${cleanBase64}`,
    sizeBytes: estimateBase64Bytes(cleanBase64),
  };
}

export function createExpoImageFileReader(): ImageFileReaderAdapter {
  return {
    async readAsBase64(uri) {
      const { File } = await import('expo-file-system');
      const file = new File(uri);
      const base64 = await file.base64();
      return {
        base64,
        mimeType: file.type || undefined,
        sizeBytes: file.size || undefined,
      };
    },
  };
}

export function createExpoImageManipulator(): ImageManipulatorAdapter {
  return {
    async manipulateToJpeg({ uri, maxDimension, compress, width, height }) {
      const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');

      let targetWidth = width;
      let targetHeight = height;

      if (!targetWidth || !targetHeight) {
        const probe = await ImageManipulator.manipulate(uri).renderAsync();
        targetWidth = probe.width;
        targetHeight = probe.height;
      }

      const context = ImageManipulator.manipulate(uri, {
        maxWidth: maxDimension,
        maxHeight: maxDimension,
      });

      if (targetWidth > 0 && targetHeight > 0 && Math.max(targetWidth, targetHeight) > maxDimension) {
        if (targetWidth >= targetHeight) {
          context.resize({ width: maxDimension });
        } else {
          context.resize({ height: maxDimension });
        }
      }

      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress,
        base64: true,
      });

      if (!saved.base64) {
        throw new Error('Image manipulator did not return base64 output');
      }

      return {
        uri: saved.uri,
        width: saved.width,
        height: saved.height,
        base64: saved.base64,
      };
    },
  };
}

export async function compressImageToDataUrl(
  source: ImageSourceInput,
  deps?: {
    fileReader?: ImageFileReaderAdapter;
    manipulator?: ImageManipulatorAdapter;
    maxRawBytes?: number;
    maxDataUrlLength?: number;
    steps?: ReadonlyArray<{ maxDimension: number; compress: number }>;
  }
): Promise<CompressedImageResult> {
  const fileReader = deps?.fileReader ?? createExpoImageFileReader();
  const manipulator = deps?.manipulator ?? createExpoImageManipulator();
  const maxRawBytes = deps?.maxRawBytes ?? MAX_RAW_IMAGE_BYTES;
  const maxDataUrlLength = deps?.maxDataUrlLength ?? MAX_IMAGE_DATA_URL_LENGTH;
  const steps = deps?.steps ?? DEFAULT_COMPRESSION_STEPS;

  const initialRead = await fileReader.readAsBase64(source.uri);
  const initialMime = normalizeSupportedMime(
    source.mimeType ?? initialRead.mimeType,
    source.uri
  );

  if (initialMime && initialRead.base64) {
    const initial = buildDataUrl(initialMime, initialRead.base64);
    const actualBytes = initialRead.sizeBytes ?? initial.sizeBytes;
    if (
      actualBytes > 0 &&
      actualBytes <= maxRawBytes &&
      initial.sizeBytes <= maxRawBytes &&
      initial.dataUrl.length <= maxDataUrlLength
    ) {
      return {
        dataUrl: initial.dataUrl,
        mimeType: initialMime,
        sizeBytes: initial.sizeBytes,
        width: source.width,
        height: source.height,
        compressed: false,
      };
    }
  }

  let lastBytes = initialRead.sizeBytes ?? estimateBase64Bytes(initialRead.base64);

  for (const step of steps) {
    const manipulated = await manipulator.manipulateToJpeg({
      uri: source.uri,
      maxDimension: step.maxDimension,
      compress: step.compress,
      width: source.width,
      height: source.height,
    });
    const encoded = buildDataUrl('image/jpeg', manipulated.base64);
    lastBytes = encoded.sizeBytes;
    if (encoded.sizeBytes <= maxRawBytes && encoded.dataUrl.length <= maxDataUrlLength) {
      return {
        dataUrl: encoded.dataUrl,
        mimeType: 'image/jpeg',
        sizeBytes: encoded.sizeBytes,
        width: manipulated.width,
        height: manipulated.height,
        compressed: true,
      };
    }
  }

  throw new Error(
    `Compressed image is still too large (${lastBytes.toLocaleString('en-US')} bytes; must be under ${maxRawBytes.toLocaleString('en-US')} bytes). Please choose a smaller image.`
  );
}
