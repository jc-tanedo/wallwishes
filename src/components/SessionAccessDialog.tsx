'use client';

import React from 'react';
import { Button, Dialog } from 'm3-expressive-react';
import { Sparkles } from 'lucide-react';
import type { SessionAdmin, SessionPublic } from '@/lib/types';
import { SessionAccessCardButton, SessionSharePanel } from './SessionSharePanel';

export interface SessionAccessDialogProps {
  open: boolean;
  onClose: () => void;
  session: SessionPublic | SessionAdmin;
  adminToken: string;
}

export function SessionAccessDialog({
  open,
  onClose,
  session,
  adminToken,
}: SessionAccessDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<Sparkles className="h-6 w-6" />}
      title={`Session Ready — ${session.title}`}
      style={
        {
          '--md-dialog-container-max-width': '980px',
          '--md-dialog-container-min-width': '320px',
        } as React.CSSProperties
      }
      actions={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <SessionAccessCardButton session={session} adminToken={adminToken} />
          <Button type="button" variant="filled" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <SessionSharePanel session={session} adminToken={adminToken} showLinks />
    </Dialog>
  );
}
