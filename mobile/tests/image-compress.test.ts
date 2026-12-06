import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compressImageToDataUrl,
  MAX_IMAGE_DATA_URL_LENGTH,
  MAX_RAW_IMAGE_BYTES,
} from '@/lib/image-compress';

function makeBase64OfByteLength(byteCount: number): string {
  return 'A'.repeat(Math.ceil(byteCount / 3) * 4);
}

test('compressImageToDataUrl keeps valid small PNG/JPEG/WebP under 1_800_000 bytes intact', async () => {
  let manipulatorCalls = 0;
  const smallPngBase64 = makeBase64OfByteLength(120_000);

  const result = await compressImageToDataUrl(
    { uri: 'file:///tmp/logo.png', mimeType: 'image/png', width: 400, height: 400 },
    {
      fileReader: {
        readAsBase64: async () => ({ base64: smallPngBase64, mimeType: 'image/png' }),
      },
      manipulator: {
        manipulateToJpeg: async () => {
          manipulatorCalls++;
          throw new Error('Should not manipulate small valid PNG');
        },
      },
    }
  );

  assert.equal(manipulatorCalls, 0);
  assert.equal(result.compressed, false);
  assert.equal(result.mimeType, 'image/png');
  assert.equal(result.dataUrl, `data:image/png;base64,${smallPngBase64}`);
  assert.ok(result.sizeBytes <= MAX_RAW_IMAGE_BYTES);
  assert.ok(result.dataUrl.length <= MAX_IMAGE_DATA_URL_LENGTH);
});

test('compressImageToDataUrl progressively downscales oversized images until within byte and data URL limits', async () => {
  const attempts: Array<{ maxDimension: number; compress: number }> = [];
  const hugeBase64 = makeBase64OfByteLength(2_500_000);

  const result = await compressImageToDataUrl(
    { uri: 'file:///tmp/huge.jpg', mimeType: 'image/jpeg', width: 4000, height: 3000 },
    {
      fileReader: {
        readAsBase64: async () => ({ base64: hugeBase64, mimeType: 'image/jpeg' }),
      },
      manipulator: {
        manipulateToJpeg: async ({ maxDimension, compress }) => {
          attempts.push({ maxDimension, compress });
          // First two attempts remain too large; third fits
          const bytes = attempts.length < 3 ? 1_950_000 : 1_100_000;
          return {
            uri: `file:///tmp/step-${attempts.length}.jpg`,
            width: maxDimension,
            height: Math.round((maxDimension * 3) / 4),
            base64: makeBase64OfByteLength(bytes),
          };
        },
      },
    }
  );

  assert.equal(attempts.length, 3);
  assert.ok(attempts[1].maxDimension <= attempts[0].maxDimension);
  assert.ok(attempts[2].compress <= attempts[1].compress);
  assert.equal(result.compressed, true);
  assert.equal(result.mimeType, 'image/jpeg');
  assert.ok(result.sizeBytes <= MAX_RAW_IMAGE_BYTES);
  assert.ok(result.dataUrl.length <= MAX_IMAGE_DATA_URL_LENGTH);
});

test('compressImageToDataUrl rejects with descriptive error when final fallback still exceeds limit', async () => {
  const hugeBase64 = makeBase64OfByteLength(3_000_000);

  await assert.rejects(
    () =>
      compressImageToDataUrl(
        { uri: 'file:///tmp/massive.png', mimeType: 'image/png', width: 8000, height: 6000 },
        {
          fileReader: {
            readAsBase64: async () => ({ base64: hugeBase64, mimeType: 'image/png' }),
          },
          manipulator: {
            manipulateToJpeg: async ({ maxDimension }) => ({
              uri: 'file:///tmp/still-huge.jpg',
              width: maxDimension,
              height: maxDimension,
              base64: makeBase64OfByteLength(2_200_000),
            }),
          },
        }
      ),
    /too large|under/i
  );
});
