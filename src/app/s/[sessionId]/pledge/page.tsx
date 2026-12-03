'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Dialog,
  IconButton,
  LoadingIndicator,
  TextField,
  Tooltip,
  useSnackbar,
} from 'm3-expressive-react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Maximize2,
  Minimize2,
  Monitor,
  QrCode,
  RotateCcw,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedSignature } from '@/components/AnimatedSignature';
import { useAppTheme } from '@/components/AppThemeProvider';
import { QrCodeCard } from '@/components/QrCodeCard';
import { SignaturePad } from '@/components/SignaturePad';
import { ThemeToggle } from '@/components/ThemeToggle';
import { saveRecentSession } from '@/lib/recent-sessions';
import type { PledgeRecord, SessionPublic } from '@/lib/types';
import { buildPublicUrl, withBasePath } from '@/lib/url';

export default function PledgeKioskPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const { setMode, setSeedColor } = useAppTheme();
  const { show } = useSnackbar();

  const [session, setSession] = useState<SessionPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [paths, setPaths] = useState<string[]>([]);
  const [sigError, setSigError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  // Post-submit kiosk confirmation state
  const [submittedPledge, setSubmittedPledge] = useState<PledgeRecord | null>(null);
  const [countdown, setCountdown] = useState(0);

  // UI extras
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(withBasePath(`/api/sessions/${sessionId}`));
        if (res.status === 404) {
          if (active) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load session');
        if (!active) return;

        const loaded: SessionPublic = data.session;
        setSession(loaded);
        setSeedColor(loaded.seed_color);

        try {
          if (!window.localStorage.getItem('wallwishes-theme-mode')) {
            setMode(loaded.default_theme, false);
          }
        } catch {
          setMode(loaded.default_theme, false);
        }

        saveRecentSession({
          sessionId: loaded.id,
          title: loaded.title,
          seedColor: loaded.seed_color,
          lastVisitedAt: new Date().toISOString(),
        });
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [sessionId, setMode, setSeedColor]);

  // Listen for live admin config changes over SSE
  useEffect(() => {
    if (!sessionId) return;
    const es = new EventSource(withBasePath(`/api/sessions/${sessionId}/events`));

    const handleSessionUpdated = (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data) as { session: SessionPublic };
        if (payload.session) {
          setSession(payload.session);
          setSeedColor(payload.session.seed_color);
        }
      } catch {
        // Ignore parse error
      }
    };

    es.addEventListener('session:updated', handleSessionUpdated);
    return () => {
      es.removeEventListener('session:updated', handleSessionUpdated);
      es.close();
    };
  }, [sessionId, setSeedColor]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const resetKioskForm = useCallback(() => {
    setName('');
    setOrganization('');
    setEmail('');
    setPhone('');
    setMessage('');
    setPaths([]);
    setSigError(false);
    setSubmittedPledge(null);
    setCountdown(0);
    setResetSignal((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!submittedPledge) return;
    if (countdown <= 0) {
      resetKioskForm();
      return;
    }
    const timer = setTimeout(() => {
      setCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [submittedPledge, countdown, resetKioskForm]);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      void show('Fullscreen mode is blocked by browser settings');
    }
  };

  const handlePathsChange = useCallback((nextPaths: string[]) => {
    setPaths(nextPaths);
    if (nextPaths.length > 0) {
      setSigError(false);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;

    if (paths.length === 0) {
      setSigError(true);
      void show('Please draw your signature before submitting');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(withBasePath(`/api/sessions/${session.id}/pledges`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          organization: organization.trim() || null,
          email: email.trim() || null,
          phone: phone.trim() || null,
          message: message.trim() || null,
          paths,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        void show(data.error || 'Could not submit your pledge');
        return;
      }

      setSubmittedPledge(data.pledge);
      setCountdown(session.kiosk_reset_seconds);
    } catch {
      void show('Network error submitting pledge — please try again');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <LoadingIndicator size={56} />
        <p className="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
          Loading pledge kiosk…
        </p>
      </div>
    );
  }

  if (notFound || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-brand text-2xl font-bold">Session Not Found</h1>
        <p className="max-w-md text-sm text-[var(--md-sys-color-on-surface-variant)]">
          The pledge session <span className="font-mono font-semibold">{sessionId}</span> does not
          exist or has been removed.
        </p>
        <Link href="/">
          <Button variant="filled" startIcon={<ArrowLeft className="h-4 w-4" />}>
            Back to Launcher
          </Button>
        </Link>
      </div>
    );
  }

  if (session.archived_at) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-brand text-3xl font-bold">{session.title}</h1>
        <p>This session is archived and no longer accepting pledges.</p>
        <Link href={`/s/${session.id}/showcase`}>
          View the showcase
        </Link>
      </main>
    );
  }

  const fc = session.fields_config;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const kioskUrl = origin ? buildPublicUrl(origin, `/s/${session.id}/pledge`) : '';
  const svgDownloadUrl = submittedPledge
    ? withBasePath(
        `/api/sessions/${session.id}/pledges/${submittedPledge.id}/signature?format=svg`
      )
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--md-sys-color-surface)]">
      {/* Expressive Kiosk Header */}
      <header className="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            {session.logo_data_url && (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-black/10">
                <img
                  src={session.logo_data_url}
                  alt={session.title}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate font-brand text-lg font-bold text-[var(--md-sys-color-on-surface)] sm:text-xl">
                {session.title}
              </h1>
              {session.subtitle && (
                <p className="truncate text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
                  {session.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Tooltip text="Share BYOD Mobile QR">
              <IconButton
                type="button"
                variant="tonal"
                size="sm"
                aria-label="Share Kiosk QR"
                onClick={() => setQrOpen(true)}
                icon={<QrCode className="h-5 w-5" />}
              />
            </Tooltip>

            <Tooltip text="Open Big Screen Wall">
              <Link href={`/s/${session.id}/showcase`} target="_blank">
                <IconButton
                  type="button"
                  variant="standard"
                  size="sm"
                  aria-label="Open Big Screen Showcase"
                  icon={<Monitor className="h-5 w-5" />}
                />
              </Link>
            </Tooltip>

            <Tooltip text={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
              <IconButton
                type="button"
                variant="standard"
                size="sm"
                aria-label="Toggle Fullscreen"
                onClick={handleToggleFullscreen}
                icon={
                  isFullscreen ? (
                    <Minimize2 className="h-5 w-5" />
                  ) : (
                    <Maximize2 className="h-5 w-5" />
                  )
                }
              />
            </Tooltip>

            <ThemeToggle variant="standard" size="sm" />
          </div>
        </div>
      </header>

      {/* Main Intake Workspace */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-4 px-4 py-4 sm:px-8 sm:py-5">
        {session.pledge_statement && (
          <div className="rounded-[24px] bg-[var(--md-sys-color-primary-container)] px-6 py-3.5 text-center text-[var(--md-sys-color-on-primary-container)] shadow-sm">
            <p className="font-brand text-base font-semibold sm:text-lg">
              “{session.pledge_statement}”
            </p>
          </div>
        )}

        <Card
          variant="elevated"
          className="rounded-[28px] p-5 sm:p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                variant="outlined"
                label="Full Name (optional)"
                maxLength={100}
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
              />

              {fc.organization.enabled && (
                <TextField
                  variant="outlined"
                  label={fc.organization.label}
                  required={fc.organization.required}
                  placeholder="Company, role, or city"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  disabled={submitting}
                />
              )}

              {fc.email.enabled && (
                <TextField
                  variant="outlined"
                  type="email"
                  label={fc.email.label}
                  required={fc.email.required}
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                />
              )}

              {fc.phone.enabled && (
                <TextField
                  variant="outlined"
                  type="tel"
                  label={fc.phone.label}
                  required={fc.phone.required}
                  placeholder="+1 555 0100"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={submitting}
                />
              )}
            </div>

            {fc.message.enabled && (
              <TextField
                variant="outlined"
                label={fc.message.label}
                required={fc.message.required}
                multiline
                rows={2}
                placeholder="Write a brief personal commitment..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
              />
            )}

            <SignaturePad
              onChange={handlePathsChange}
              resetSignal={resetSignal}
              disabled={submitting}
              error={sigError}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Your signature appears live on the big screen wall immediately after submission.
              </span>

              <Button
                type="submit"
                variant="filled"
                size="md"
                disabled={submitting}
                startIcon={
                  submitting ? (
                    <LoadingIndicator size={18} color="currentColor" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )
                }
              >
                {submitting ? 'Submitting Pledge…' : 'Submit Pledge'}
              </Button>
            </div>
          </form>
        </Card>
      </main>

      {/* Post-Submit Kiosk Confirmation Overlay */}
      <AnimatePresence>
        {submittedPledge && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="flex w-full max-w-xl flex-col items-center gap-5 rounded-[36px] bg-[var(--md-sys-color-surface-container-high)] p-7 text-center text-[var(--md-sys-color-on-surface)] shadow-2xl sm:p-10"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-md">
                <CheckCircle2 className="h-9 w-9" />
              </div>

              <div className="space-y-1">
                <h2 className="font-brand text-2xl font-extrabold sm:text-3xl">
                  {submittedPledge.name ? `Thank you, ${submittedPledge.name}!` : 'Thank you!'}
                </h2>
                <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                  Your pledge is now spotlighted and saved on the {session.title} wall.
                </p>
              </div>

              <div className="w-full space-y-2">
                <div className="w-full rounded-3xl border border-[var(--md-sys-color-outline-variant)] bg-white p-5 shadow-inner">
                  <AnimatedSignature
                    strokeData={submittedPledge.signature_strokes}
                    animate={true}
                    inkColor="#111827"
                    className="mx-auto h-36 w-full"
                  />
                </div>
                {submittedPledge.organization && (
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    {submittedPledge.organization}
                  </p>
                )}
              </div>

              {/* Auto-reset progress indicator */}
              <div className="w-full space-y-2">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
                  <div
                    className="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-all duration-1000 ease-linear"
                    style={{
                      width: `${Math.max(
                        0,
                        (countdown / Math.max(1, session.kiosk_reset_seconds)) * 100
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  Resetting kiosk for next guest in {countdown}s…
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <a href={svgDownloadUrl} download>
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    startIcon={<Download className="h-4 w-4" />}
                  >
                    Save Signature (SVG)
                  </Button>
                </a>

                <Button
                  type="button"
                  variant="filled"
                  size="sm"
                  onClick={resetKioskForm}
                  startIcon={<RotateCcw className="h-4 w-4" />}
                >
                  Ready for Next Guest
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BYOD Mobile QR Dialog */}
      <Dialog
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Sign From Your Own Device"
        actions={
          <Button type="button" variant="filled" onClick={() => setQrOpen(false)}>
            Close
          </Button>
        }
      >
        <QrCodeCard
          title="Pledge Kiosk QR"
          description="Attendees can scan this QR code to submit their pledge from their phone."
          url={kioskUrl}
          filename={`wallwishes-${session.id}-kiosk-qr.png`}
        />
      </Dialog>
    </div>
  );
}
