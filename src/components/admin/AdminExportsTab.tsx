'use client';

import { useEffect, useState } from 'react';
import { Button, ButtonGroup, Card, TabPanel, useSnackbar } from 'm3-expressive-react';
import { Download, FileArchive, FileSpreadsheet, FileText, Image as ImageIcon, Monitor } from 'lucide-react';
import { downloadAttachment } from '@/lib/download-attachment';
import { createOrganizerClient, OrganizerRequestError } from '@/lib/organizer-client';
import { type ThemeMode } from '@/lib/types';
import type { SubmissionType } from '@/lib/review';

export function AdminExportsTab({ organizer, defaultTheme, submissionType = 'illustration', counts }: {
  organizer: ReturnType<typeof createOrganizerClient>;
  defaultTheme: ThemeMode;
  submissionType?: SubmissionType;
  counts: { total: number; visible: number };
}) {
  const { show } = useSnackbar();
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
  const [posterTheme, setPosterTheme] = useState<ThemeMode>(defaultTheme);
  useEffect(() => setPosterTheme(defaultTheme), [defaultTheme]);

  const handleDownloadExport = async (
    format: string,
    extraParams?: Record<string, string>
  ) => {
    setDownloadingFormat(format);
    try {
      const { blob, filename } = await organizer.export(format, extraParams);
      downloadAttachment({ blob, filename });
      void show(`Downloaded ${filename}`);
    } catch (error) {
      void show(error instanceof OrganizerRequestError ? error.message : 'Network error generating export');
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
  <TabPanel value="exports" className="pt-4">
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-brand text-lg font-bold">
            <FileText className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
            <span>CSV Spreadsheet (.csv)</span>
          </div>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            UTF-8 spreadsheet of all {counts.total} submissions including contact fields,
            status, timestamps, {submissionType === 'textarea' ? 'review text, and rating' : 'and signature artwork'}.
          </p>
        </div>
        <Button
          type="button"
          variant="tonal"
          disabled={downloadingFormat !== null}
          onClick={() => void handleDownloadExport('csv')}
          startIcon={<Download className="h-4 w-4" />}
        >
          {downloadingFormat === 'csv' ? 'Preparing CSV…' : 'Download CSV'}
        </Button>
      </Card>

      <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-brand text-lg font-bold">
            <FileSpreadsheet className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
            <span>Excel Workbook (.xlsx)</span>
          </div>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Clean formatted Excel workbook with a styled header bar, frozen columns, and a
            Session Info summary tab.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outlined"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownloadExport('xlsx')}
            startIcon={<Download className="h-4 w-4" />}
          >
            {downloadingFormat === 'xlsx' ? 'Building…' : 'Table Only (.xlsx)'}
          </Button>
          <Button
            type="button"
            variant="filled"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownloadExport('xlsx-images')}
            startIcon={<ImageIcon className="h-4 w-4" />}
          >
            {downloadingFormat === 'xlsx-images'
              ? submissionType === 'textarea' ? 'Rendering Reviews…' : 'Rendering Signatures…'
              : `With Embedded ${submissionType === 'textarea' ? 'Reviews' : 'Signatures'} (.xlsx)`}
          </Button>
        </div>
      </Card>

      <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-brand text-lg font-bold">
            <FileArchive className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
            <span>Complete Archive Bundle (.zip)</span>
          </div>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Everything in one download: CSV, Excel with embedded {submissionType === 'textarea' ? 'reviews' : 'signatures'},{' '}
            <span className="font-mono">session-info.json</span>, plus individual{' '}
            <span className="font-mono">SVG</span> and <span className="font-mono">PNG</span>{' '}
            art files for every submission.
          </p>
        </div>
        <Button
          type="button"
          variant="filled"
          disabled={downloadingFormat !== null}
          onClick={() => void handleDownloadExport('zip')}
          startIcon={<Download className="h-4 w-4" />}
        >
          {downloadingFormat === 'zip' ? 'Packaging ZIP…' : 'Download Full ZIP Bundle'}
        </Button>
      </Card>

      <Card variant="outlined" className="flex flex-col justify-between gap-4 rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-low)]">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-brand text-lg font-bold">
              <Monitor className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
              <span>{submissionType === 'textarea' ? 'Review Wall Poster Snapshot' : 'Pledge Wall Poster Snapshot'}</span>
            </div>
            <ButtonGroup
              variant="connected"
              size="xs"
              selectionMode="single"
              selectionRequired
              value={posterTheme}
              onChange={(_ev, val) => {
                if (val === 'light' || val === 'dark') setPosterTheme(val);
              }}
              aria-label="Poster export theme"
            >
              <Button type="button" value="light" variant="outlined" size="xs">
                Light
              </Button>
              <Button type="button" value="dark" variant="outlined" size="xs">
                Dark
              </Button>
            </ButtonGroup>
          </div>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Print-ready showcase wall layout of all {counts.visible} visible pledges in your
            event colors.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="tonal"
            disabled={downloadingFormat !== null}
            onClick={() =>
              void handleDownloadExport('poster-svg', { theme: posterTheme })
            }
            startIcon={<Download className="h-4 w-4" />}
          >
            {downloadingFormat === 'poster-svg' ? 'Building…' : 'Poster SVG'}
          </Button>
          <Button
            type="button"
            variant="tonal"
            disabled={downloadingFormat !== null}
            onClick={() =>
              void handleDownloadExport('poster-png', { theme: posterTheme })
            }
            startIcon={<Download className="h-4 w-4" />}
          >
            {downloadingFormat === 'poster-png' ? 'Rendering 4K…' : 'Poster 4K PNG'}
          </Button>
          <Button
            type="button"
            variant="filled"
            disabled={downloadingFormat !== null}
            onClick={() =>
              void handleDownloadExport('poster-pdf', { theme: posterTheme })
            }
            startIcon={<Download className="h-4 w-4" />}
          >
            {downloadingFormat === 'poster-pdf' ? 'Creating PDF…' : 'Poster PDF'}
          </Button>
        </div>
      </Card>
    </div>
  </TabPanel>
  );
}
