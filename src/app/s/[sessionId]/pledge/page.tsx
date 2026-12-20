'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Dialog, IconButton, LoadingIndicator, TextField, Tooltip, useSnackbar } from 'm3-expressive-react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  PenLine,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  Smartphone,
  Unlock,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import { AnimatedSignature } from '@/components/AnimatedSignature';
import { ReviewCard } from '@/components/ReviewReveal';
import { MAX_REVIEW_LENGTH } from '@/lib/review';
import { QrCodeCard } from '@/components/QrCodeCard';
import { SignaturePad } from '@/components/SignaturePad';
import { ThemeToggle } from '@/components/ThemeToggle';
import { shareKeepsakePng } from '@/lib/keepsake-client';
import { kioskColors, kioskPresentation } from '@/lib/branding';
import { isKioskLocked } from '@/lib/session-config';
import { useKioskScreen } from '@/lib/live-session/react';
import { isVisiblePledge, normalizeFieldsConfig } from '@/lib/types';
import { buildPublicUrl, withBasePath } from '@/lib/url';

export default function PledgeKioskPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const { show } = useSnackbar();
  const {
    session, loading, notFound, theme: mode, submitting, submittedPledge, submittedOffline,
    countdown, countdownPaused, isOnline, queuedCount, syncingQueue, unlockedLocally, attractVisible, resetVersion, actions,
  } = useKioskScreen(sessionId);
  const { pauseCountdown: setCountdownPaused, reset: resetKioskForm } = actions;

  // Form state
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [sigError, setSigError] = useState(false);

  // Post-submit kiosk confirmation state
  const [keepsakeBusy, setKeepsakeBusy] = useState(false);
  const [showKeepsakeQr, setShowKeepsakeQr] = useState(false);
  const [keepsakeQrDataUrl, setKeepsakeQrDataUrl] = useState('');

  // Kiosk lock & attract state
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState('');

  // UI extras
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const isReview = session?.submission_type === 'textarea';
  const syncOfflineQueue = async (notify = false) => {
    const synced = await actions.syncQueue();
    if (notify && synced > 0) void show(`Synced ${synced} offline ${isReview ? 'review' : 'pledge'}${synced === 1 ? '' : 's'}`);
  };

  useEffect(() => {
    actions.suspendIdle(qrOpen || pinDialogOpen);
  }, [actions, qrOpen, pinDialogOpen]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    setName('');
    setOrganization('');
    setEmail('');
    setPhone('');
    setMessage('');
    setReviewText('');
    setRating(null);
    setPaths([]);
    setSigError(false);
    setShowKeepsakeQr(false);
    setKeepsakeQrDataUrl('');
  }, [resetVersion, sessionId]);

  useEffect(() => {
    if (
      !showKeepsakeQr ||
      !submittedPledge ||
      submittedOffline ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const keepsakeUrl = buildPublicUrl(
      window.location.origin,
      `/s/${sessionId}/keepsake/${submittedPledge.id}`
    );
    QRCode.toDataURL(keepsakeUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then(setKeepsakeQrDataUrl)
      .catch(() => {});
  }, [showKeepsakeQr, submittedPledge, submittedOffline, sessionId]);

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

    if (isReview ? !reviewText.trim() : paths.length === 0) {
      setSigError(true);
      void show(isReview ? 'Please write your review before submitting' : 'Please draw your signature before submitting');
      return;
    }

    const fc = normalizeFieldsConfig(session.fields_config);
    const payload = {
      name: fc.name.enabled ? name.trim() : '',
      organization: fc.organization.enabled ? organization.trim() || null : null,
      email: fc.email.enabled ? email.trim() || null : null,
      phone: fc.phone.enabled ? phone.trim() || null : null,
      message: fc.message.enabled ? message.trim() || null : null,
      ...(isReview ? { review_text: reviewText.trim(), rating, paths: [] as string[] } : { paths }),
    };

    const error = await actions.submit(payload);
    if (error) void show(error);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <LoadingIndicator size={56} />
        <p className="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
          Loading kiosk…
        </p>
      </div>
    );
  }

  if (notFound || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-brand text-2xl font-bold">Session Not Found</h1>
        <p className="max-w-md text-sm text-[var(--md-sys-color-on-surface-variant)]">
          The session <span className="font-mono font-semibold">{sessionId}</span> does not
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
        <p>This session is archived and no longer accepting {isReview ? 'reviews' : 'pledges'}.</p>
        <Link href={`/s/${session.id}/showcase`}>
          View the showcase
        </Link>
      </main>
    );
  }

  const fc = normalizeFieldsConfig(session.fields_config);
  const kioskConfig = session.kiosk_config;
  const logo = kioskConfig.logo_data_url || session.logo_data_url;
  const heading = kioskConfig.heading || session.title;
  const welcome = kioskConfig.welcome_text || session.pledge_statement;
  const background = kioskConfig.background_data_url;
  const presentation = kioskPresentation(kioskConfig);
  const kioskStyle = {
    ...Object.fromEntries(Object.entries(kioskColors(kioskConfig)).map(([key, value]) => [`--md-sys-color-${key}`, value])),
    color: 'var(--md-sys-color-on-surface)',
    '--color-amber-500': presentation.rating,
    backgroundImage: background ? `url("${background}")` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
  const kioskLocked = isKioskLocked(kioskConfig, unlockedLocally);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const kioskUrl = origin ? buildPublicUrl(origin, `/s/${session.id}/pledge`) : '';
  const publicReceipt = submittedPledge && !submittedOffline && isVisiblePledge(submittedPledge);
  const svgDownloadUrl = publicReceipt
    ? withBasePath(
        `/api/sessions/${session.id}/pledges/${submittedPledge.id}/${isReview ? 'artwork' : 'signature'}?format=svg`
      )
    : '';

  const startLongPressUnlock = () => {
    actions.beginLongPress(() => { void show('Kiosk controls unlocked'); });
  };

  const cancelLongPressUnlock = () => {
    if (actions.cancelLongPress() && kioskLocked && !kioskConfig.has_unlock_pin) {
      void show('Press and hold Lock for 2.5s to unlock staff controls');
    }
  };

  const submitPinUnlock = async () => {
    const error = await actions.verifyPin(pinAttempt);
    if (error) {
      setPinError(error);
      return;
    }
    setPinDialogOpen(false);
    setPinAttempt('');
    setPinError('');
    void show('Kiosk controls unlocked');
  };

  const handlePinUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPinUnlock();
  };

  return (
    <div style={kioskStyle} className="min-h-screen flex flex-col bg-[var(--md-sys-color-surface)]">
      {/* Expressive Kiosk Header */}
      <header className="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            {logo && (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-black/10">
                <img
                  src={logo}
                  alt={heading}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="break-words font-brand text-lg font-bold text-[var(--md-sys-color-on-surface)] sm:text-xl">
                {heading}
              </h1>
              {session.subtitle && (
                <p className="truncate text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
                  {session.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {(!isOnline || queuedCount > 0) && (
              <button
                type="button"
                onClick={() => isOnline && void syncOfflineQueue(true)}
                disabled={!isOnline || syncingQueue}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-80"
              >
                {!isOnline ? (
                  <WifiOff className="h-3.5 w-3.5" />
                ) : (
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
                )}
                <span>
                  {!isOnline
                    ? `Offline${queuedCount > 0 ? ` · ${queuedCount} queued` : ''}`
                    : `${queuedCount} pending sync`}
                </span>
              </button>
            )}

            {kioskLocked ? (
              kioskConfig.has_unlock_pin ? (
                <Tooltip text="Staff Unlock (PIN)">
                  <IconButton
                    type="button"
                    variant="standard"
                    size="sm"
                    aria-label="Unlock Kiosk Controls"
                    onClick={() => {
                      setPinAttempt('');
                      setPinError('');
                      setPinDialogOpen(true);
                    }}
                    icon={<Lock className="h-5 w-5" />}
                  />
                </Tooltip>
              ) : (
                <Tooltip text="Hold 2.5s for Staff Unlock">
                  <IconButton
                    type="button"
                    variant="standard"
                    size="sm"
                    aria-label="Hold to Unlock Kiosk Controls"
                    onPointerDown={startLongPressUnlock}
                    onPointerUp={cancelLongPressUnlock}
                    onPointerLeave={cancelLongPressUnlock}
                    onPointerCancel={cancelLongPressUnlock}
                    icon={<Lock className="h-5 w-5" />}
                  />
                </Tooltip>
              )
            ) : (
              <>
                {kioskConfig.lock_enabled && (
                  <Tooltip text="Lock Kiosk Controls">
                    <IconButton
                      type="button"
                      variant="tonal"
                      size="sm"
                      aria-label="Lock Kiosk Controls"
                      onClick={actions.lock}
                      icon={<Unlock className="h-5 w-5" />}
                    />
                  </Tooltip>
                )}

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

                <ThemeToggle variant="standard" size="sm" onChange={actions.changeTheme} />
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Intake Workspace */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-4 px-4 py-4 sm:px-8 sm:py-5">
        {welcome && (
          <div className="rounded-[24px] bg-[var(--md-sys-color-primary-container)] px-6 py-3.5 text-center text-[var(--md-sys-color-on-primary-container)] shadow-sm">
            <p className="break-words font-brand text-base font-semibold sm:text-lg">
              “{welcome}”
            </p>
          </div>
        )}

        <Card
          variant="elevated"
          className="rounded-[28px] p-5 sm:p-6 bg-[var(--md-sys-color-surface-container-low)]"
        >
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {(fc.name.enabled || fc.organization.enabled || fc.email.enabled || fc.phone.enabled) && (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
                {fc.name.enabled && (
                  <TextField
                    variant="outlined"
                    style={{ minWidth: 0 }}
                    label={fc.name.label}
                    required={fc.name.required}
                    maxLength={100}
                    placeholder="Enter your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={submitting}
                    supportingText={
                      session.show_pledge_names
                        ? undefined
                        : 'Saved for event records only — not shown on the showcase wall.'
                    }
                  />
                )}

                {fc.organization.enabled && (
                  <TextField
                    variant="outlined"
                    style={{ minWidth: 0 }}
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
                    style={{ minWidth: 0 }}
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
                    style={{ minWidth: 0 }}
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
            )}

            {fc.message.enabled && (
              <TextField
                variant="outlined"
                style={{ minWidth: 0 }}
                label={isReview && fc.message.label === 'Personal Pledge Note' ? 'Personal Review Note' : fc.message.label}
                required={fc.message.required}
                multiline
                rows={2}
                placeholder={isReview ? 'Add a personal note...' : 'Write a brief personal commitment...'}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
              />
            )}

            {isReview ? (
              <div className="space-y-3">
                <label htmlFor="guest-review" className="block text-sm font-semibold">Your review</label>
                <textarea id="guest-review" required maxLength={MAX_REVIEW_LENGTH} rows={6} value={reviewText} onChange={(event) => { setReviewText(event.target.value); if (event.target.value.trim()) setSigError(false); }} disabled={submitting} aria-invalid={sigError} aria-describedby="review-counter" placeholder="Share your experience..." className="w-full resize-y rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-base leading-relaxed text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[var(--md-sys-color-primary)]/20" />
                <div className="flex items-center justify-between gap-3">
                  <span id="review-counter" className="text-xs text-[var(--md-sys-color-on-surface-variant)]">{reviewText.length}/{MAX_REVIEW_LENGTH}</span>
                  <div role="group" aria-label="Optional star rating" className="flex flex-wrap items-center gap-1"><span className="mr-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">Optional rating</span>{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" disabled={submitting} aria-label={`${value} star${value === 1 ? '' : 's'}`} aria-pressed={rating === value} onClick={() => setRating((previous) => previous === value ? null : value)} className={`rounded p-1 text-2xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] ${rating != null && value <= rating ? 'text-amber-500' : 'text-current/25'}`}>★</button>)}{rating != null && <button type="button" onClick={() => setRating(null)} className="ml-1 text-xs underline">Clear</button>}</div>
                </div>
              </div>
            ) : <SignaturePad onChange={handlePathsChange} resetSignal={resetVersion} disabled={submitting} error={sigError} />}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {isReview
                  ? session.require_moderation ? 'Your review will appear on the big screen after moderator approval.' : 'Your review appears live on the big screen immediately after submission.'
                  : session.require_moderation ? 'Your signature will appear on the big screen wall after moderator approval.' : 'Your signature appears live on the big screen wall immediately after submission.'}
              </span>

              <Button
                type="submit"
                style={{ maxWidth: '100%', height: 'auto', minHeight: 44, whiteSpace: 'normal', overflowWrap: 'anywhere' }}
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
                {submitting ? (isReview ? 'Submitting Review…' : 'Submitting Pledge…') : kioskConfig.submit_label || (isReview ? 'Submit Review' : 'Submit Pledge')}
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
              className="flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col items-center gap-5 overflow-y-auto rounded-[36px] bg-[var(--md-sys-color-surface-container-high)] p-7 text-center text-[var(--md-sys-color-on-surface)] shadow-2xl sm:p-10"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-md">
                {submittedOffline || submittedPledge.moderation_status === 'pending' ? (
                  <Clock className="h-9 w-9" />
                ) : (
                  <CheckCircle2 className="h-9 w-9" />
                )}
              </div>

              <div className="space-y-1">
                <h2 className="font-brand text-2xl font-extrabold sm:text-3xl">
                  {submittedPledge.name ? `Thank you, ${submittedPledge.name}!` : 'Thank you!'}
                </h2>
                <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                  {submittedOffline
                    ? `Saved safely on this device — will sync automatically to ${session.title} once reconnected.`
                    : submittedPledge.moderation_status === 'pending'
                      ? `Your ${isReview ? 'review' : 'pledge'} has been received and sent for moderator approval.`
                      : `Your ${isReview ? 'review' : 'pledge'} is now spotlighted and saved on the ${session.title} wall.`}
                </p>
              </div>

              <div className="w-full space-y-2">
                <div className="w-full rounded-3xl border border-[var(--md-sys-color-outline-variant)] bg-white p-5 shadow-inner">
                  {isReview
                    ? <ReviewCard text={submittedPledge.review_text ?? ''} rating={submittedPledge.rating} name={submittedPledge.name} organization={submittedPledge.organization} className="text-left shadow-none" />
                    : <AnimatedSignature strokeData={submittedPledge.signature_strokes} animate={true} inkColor="#111827" className="mx-auto h-36 w-full" />}
                </div>
                {!isReview && submittedPledge.organization && (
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
                  {countdownPaused
                    ? 'Auto-reset paused while keeping your card open'
                    : `Resetting kiosk for next guest in ${countdown}s…`}
                </p>
              </div>

              {showKeepsakeQr && keepsakeQrDataUrl && (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-3">
                  <img
                    src={keepsakeQrDataUrl}
                    alt="Scan to open keepsake card on phone"
                    className="h-36 w-36 rounded-xl bg-white p-1"
                  />
                  <span className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                    Scan with your phone to save &amp; share your keepsake card
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {session.engagement_config.keepsake_enabled && (
                  <Button
                    type="button"
                    variant="tonal"
                    size="sm"
                    disabled={keepsakeBusy}
                    onClick={async () => {
                      setKeepsakeBusy(true);
                      setCountdownPaused(true);
                      try {
                        const result = await shareKeepsakePng(session, submittedPledge, mode);
                        void show(
                          result === 'shared'
                            ? 'Keepsake ready to share!'
                            : 'Keepsake PNG downloaded'
                        );
                      } catch {
                        void show('Could not generate keepsake PNG');
                      } finally {
                        setKeepsakeBusy(false);
                        if (!showKeepsakeQr) setCountdownPaused(false);
                      }
                    }}
                    startIcon={<Share2 className="h-4 w-4" />}
                  >
                    {keepsakeBusy ? 'Preparing…' : 'Share Keepsake'}
                  </Button>
                )}

                {session.engagement_config.keepsake_enabled &&
                  publicReceipt && (
                    <Button
                      type="button"
                      variant={showKeepsakeQr ? 'filled' : 'outlined'}
                      size="sm"
                      onClick={() => {
                        const next = !showKeepsakeQr;
                        setShowKeepsakeQr(next);
                        setCountdownPaused(next);
                      }}
                      startIcon={<Smartphone className="h-4 w-4" />}
                    >
                      {showKeepsakeQr ? 'Hide Phone QR' : 'Send to Phone'}
                    </Button>
                  )}

                {svgDownloadUrl && (
                  <a href={svgDownloadUrl} download>
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      startIcon={<Download className="h-4 w-4" />}
                    >
                      Save SVG
                    </Button>
                  </a>
                )}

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

      {/* Idle Attract Overlay */}
      <AnimatePresence>
        {attractVisible && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="button"
            tabIndex={0}
            aria-label={isReview ? 'Tap anywhere to write a review' : 'Tap anywhere to start signing the pledge wall'}
            onClick={() => actions.dismissAttract()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                actions.dismissAttract();
              }
            }}
            style={background ? { backgroundImage: kioskStyle.backgroundImage, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
            className="fixed inset-0 z-40 flex cursor-pointer flex-col items-center justify-center-safe gap-6 overflow-y-auto py-6 bg-[var(--md-sys-color-surface)]/95 px-6 text-center backdrop-blur-md"
          >
            {logo && (
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-white p-3 shadow-md ring-1 ring-black/10">
                <img
                  src={logo}
                  alt={heading}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="max-w-2xl space-y-3 rounded-3xl break-words p-5" style={{ backgroundColor: presentation.panel ? 'var(--md-sys-color-surface-container-low)' : undefined }}>
              <div style={{ color: kioskConfig.surface_color || kioskConfig.text_color ? 'var(--md-sys-color-on-surface)' : undefined }}
                className="text-sm font-bold uppercase tracking-widest text-[var(--md-sys-color-primary)]">
                {heading}
              </div>
              <h2 className="font-brand text-3xl font-extrabold tracking-tight sm:text-5xl">
                {kioskConfig.attract_headline}
              </h2>
              {kioskConfig.attract_subtext && (
                <p className="text-base text-[var(--md-sys-color-on-surface-variant)] sm:text-xl">
                  {kioskConfig.attract_subtext}
                </p>
              )}
              {welcome && (
                <p className="pt-2 font-brand text-base italic text-[var(--md-sys-color-on-surface)] opacity-85 sm:text-lg">
                  “{welcome}”
                </p>
              )}
            </div>
            <div className="mt-2 inline-flex items-center gap-2.5 rounded-full bg-[var(--md-sys-color-primary)] px-7 py-3.5 text-base font-bold text-[var(--md-sys-color-on-primary)] shadow-lg">
              <PenLine className="h-5 w-5" />
              <span>{isReview ? 'Tap anywhere to review' : 'Tap anywhere to sign'}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Staff PIN Unlock Dialog */}
      <Dialog
        open={pinDialogOpen}
        onClose={() => setPinDialogOpen(false)}
        title="Staff Kiosk Unlock"
        actions={
          <>
            <Button type="button" variant="text" onClick={() => setPinDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="filled" onClick={submitPinUnlock}>
              Unlock
            </Button>
          </>
        }
      >
        <form onSubmit={handlePinUnlockSubmit} className="flex flex-col gap-3">
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Enter the 4–8 digit staff PIN to reveal kiosk navigation controls.
          </p>
          <TextField
            variant="outlined"
            type="password"
            label="Staff Unlock PIN"
            value={pinAttempt}
            onChange={(e) => {
              setPinAttempt(e.target.value);
              if (pinError) setPinError('');
            }}
            error={Boolean(pinError)}
            errorText={pinError}
            inputProps={{ inputMode: 'numeric', autoFocus: true, maxLength: 8 }}
          />
        </form>
      </Dialog>

      {/* BYOD Mobile QR Dialog */}
      <Dialog
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title={isReview ? 'Review From Your Own Device' : 'Sign From Your Own Device'}
        actions={
          <Button type="button" variant="filled" onClick={() => setQrOpen(false)}>
            Close
          </Button>
        }
      >
        <QrCodeCard
          title={isReview ? 'Review Kiosk QR' : 'Pledge Kiosk QR'}
          description={isReview ? 'Scan this QR code to write a review on your phone.' : 'Attendees can scan this QR code to submit their pledge from their phone.'}
          url={kioskUrl}
          filename={`wallwishes-${session.id}-kiosk-qr.png`}
        />
      </Dialog>
    </div>
  );
}
