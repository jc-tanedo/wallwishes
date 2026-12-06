export interface ExportFileAdapters {
  writeCacheFile(filename: string, content: Uint8Array | string): Promise<string>;
  shareFile(
    uri: string,
    options?: { mimeType?: string; dialogTitle?: string; UTI?: string }
  ): Promise<void>;
  isSharingAvailable?(): Promise<boolean>;
}

function sanitizeFilename(rawName: string): string {
  const leaf = rawName.split(/[\\/]/).pop() ?? '';
  const cleaned = leaf.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned || 'wallwishes-export';
}

async function normalizeExportContent(
  data: Blob | ArrayBuffer | Uint8Array | string
): Promise<Uint8Array | string> {
  if (typeof data === 'string') return data;
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(await data.arrayBuffer());
}

function createExpoExportAdapters(): ExportFileAdapters {
  return {
    async writeCacheFile(filename, content) {
      const { File, Paths } = await import('expo-file-system');
      const file = new File(Paths.cache, filename);
      file.create({ intermediates: true, overwrite: true });
      await file.write(content);
      return file.uri;
    },
    async isSharingAvailable() {
      const Sharing = await import('expo-sharing');
      return Sharing.isAvailableAsync();
    },
    async shareFile(uri, options) {
      const Sharing = await import('expo-sharing');
      await Sharing.shareAsync(uri, options);
    },
  };
}

export async function saveAndShareFile(
  input: {
    data: Blob | ArrayBuffer | Uint8Array | string;
    filename: string;
    mimeType?: string;
    dialogTitle?: string;
    UTI?: string;
  },
  adapters?: ExportFileAdapters
): Promise<{ uri: string; shared: boolean }> {
  const resolved = adapters ?? createExpoExportAdapters();
  const safeName = sanitizeFilename(input.filename);
  const content = await normalizeExportContent(input.data);
  const uri = await resolved.writeCacheFile(safeName, content);

  const canShare = resolved.isSharingAvailable ? await resolved.isSharingAvailable() : true;
  if (!canShare) {
    return { uri, shared: false };
  }

  await resolved.shareFile(uri, {
    mimeType: input.mimeType,
    dialogTitle: input.dialogTitle,
    UTI: input.UTI,
  });

  return { uri, shared: true };
}
