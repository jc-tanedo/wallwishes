'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import { Button, ButtonGroup, Chip, Slider, Switch, TextField } from 'm3-expressive-react';
import { ChevronRight, Sparkles } from 'lucide-react';
import { FIELDS_CONFIG_KEYS, getWallStyleOption, type EngagementConfig, type FieldsConfig, type KioskConfig } from '@/lib/types';
import { DEFAULT_PLEDGE_STATEMENT } from '@/lib/session-config';
import { DEFAULT_REVIEW_PROMPT, DEFAULT_REVIEW_TITLE, type SubmissionType } from '@/lib/review';
import { WallColorFields } from './BrandingFields';
import { WallStyleGalleryDialog, WallStyleThumbnail } from '@/components/WallStyleGalleryDialog';

export function SessionSafetyFields({ kioskConfig, setKioskConfig, requireModeration, setRequireModeration, customAttractText = false }: {
  kioskConfig: KioskConfig;
  setKioskConfig: Dispatch<SetStateAction<KioskConfig>>;
  requireModeration: boolean;
  setRequireModeration(value: boolean): void;
  customAttractText?: boolean;
}) {
  return (
    <>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm font-semibold">
          <div>
            <div>Pre-Moderation (Approval Queue)</div>
            <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              Require moderator approval before new pledges show live.
            </p>
          </div>
          <Switch
            selected={requireModeration}
            onChange={(_ev, value) => setRequireModeration(value)}
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm font-semibold">
          <div>
            <div>Kiosk Lock Mode</div>
            <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              Hide QR/screen controls on kiosk stands behind a staff lock.
            </p>
          </div>
          <Switch
            selected={kioskConfig.lock_enabled}
            onChange={(_ev, value) =>
              setKioskConfig((prev) => ({ ...prev, lock_enabled: value }))
            }
          />
        </label>
      </div>

      {kioskConfig.lock_enabled && (
        <TextField
          variant="outlined"
          style={{ minWidth: 0 }}
          label="Staff Unlock PIN (4–8 digits, optional)"
          maxLength={8}
          placeholder="Leave blank for 2.5s press-and-hold unlock"
          supportingText="Optional 4–8 digit numeric PIN. Pair with OS Guided Access / kiosk mode for full browser lockdown."
          inputProps={{ inputMode: 'numeric' }}
          value={kioskConfig.unlock_pin}
          onChange={(e) =>
            setKioskConfig((prev) => ({ ...prev, unlock_pin: e.target.value }))
          }
        />
      )}

      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
        <label className="flex items-center justify-between gap-4 text-sm font-semibold">
          <div>
            <div>Idle Attract Screen</div>
            <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              Clear abandoned inputs and show a full-screen invite after inactivity.
            </p>
          </div>
          <Switch
            selected={kioskConfig.attract_enabled}
            onChange={(_ev, value) =>
              setKioskConfig((prev) => ({ ...prev, attract_enabled: value }))
            }
          />
        </label>

        {kioskConfig.attract_enabled && (
          <div className="flex flex-col gap-4 pt-1">
            <div className="space-y-2">
              <div className="flex justify-between text-sm font-semibold">
                <span>Idle Timeout</span>
                <span className="font-mono">{kioskConfig.attract_idle_seconds}s</span>
              </div>
              <Slider
                min={15}
                max={300}
                step={5}
                value={kioskConfig.attract_idle_seconds}
                onChange={(_ev, val) =>
                  setKioskConfig((prev) => ({
                    ...prev,
                    attract_idle_seconds: Number(val),
                  }))
                }
              />
            </div>

            {customAttractText && <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
              <TextField
                variant="outlined"
                style={{ minWidth: 0 }}
                label="Attract Headline"
                required
                maxLength={120}
                value={kioskConfig.attract_headline}
                onChange={(e) =>
                  setKioskConfig((prev) => ({
                    ...prev,
                    attract_headline: e.target.value,
                  }))
                }
              />
              <TextField
                variant="outlined"
                style={{ minWidth: 0 }}
                label="Attract Subtext"
                maxLength={240}
                value={kioskConfig.attract_subtext}
                onChange={(e) =>
                  setKioskConfig((prev) => ({
                    ...prev,
                    attract_subtext: e.target.value,
                  }))
                }
              />
            </div>}
          </div>
        )}
      </div>
    </>
  );
}

export function WallStyleSelector({ engagementConfig, setEngagementConfig, size = 'sm' }: {
  engagementConfig: EngagementConfig;
  setEngagementConfig: Dispatch<SetStateAction<EngagementConfig>>;
  size?: 'xs' | 'sm';
}) {
  const [open, setOpen] = useState(false);
  const current = engagementConfig.wall_style ?? 'classic';
  const selectedOption = getWallStyleOption(current);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Showcase wall style: ${selectedOption.label}. Open style gallery`}
        onClick={() => setOpen(true)}
        className={[
          'flex w-full items-center gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/60 text-left transition-colors cursor-pointer hover:border-[var(--md-sys-color-outline)] hover:bg-[var(--md-sys-color-surface-container)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]',
          size === 'xs' ? 'p-2' : 'p-2.5',
        ].join(' ')}
      >
        <WallStyleThumbnail
          style={current}
          layout={engagementConfig.wall_layout}
          compact
          className={size === 'xs' ? 'h-10 w-16 shrink-0 rounded-lg' : 'h-12 w-20 shrink-0 rounded-xl'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-brand text-sm font-bold text-[var(--md-sys-color-on-surface)]">
              {selectedOption.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[10px] font-semibold text-[var(--md-sys-color-on-secondary-container)]">
              <Sparkles className="h-2.5 w-2.5" />
              {selectedOption.animationLabel}
            </span>
          </div>
          <p
            className={
              size === 'xs'
                ? 'truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]'
                : 'mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]'
            }
          >
            {selectedOption.description}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-0.5 pr-1 text-xs font-semibold text-[var(--md-sys-color-primary)]">
          <span>Browse</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </span>
      </button>

      <WallColorFields config={engagementConfig} setConfig={setEngagementConfig} />
      <WallStyleGalleryDialog
        open={open}
        value={current}
        wallLayout={engagementConfig.wall_layout}
        onSelect={(wall_style) => setEngagementConfig((prev) => ({ ...prev, wall_style }))}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function SessionEngagementFields({ engagementConfig, setEngagementConfig, showLayout = true, submissionType = 'illustration' }: {
  engagementConfig: EngagementConfig;
  submissionType?: SubmissionType;
  setEngagementConfig: Dispatch<SetStateAction<EngagementConfig>>;
  showLayout?: boolean;
}) {
  return (
    <>

      <div className={showLayout ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : 'flex flex-col gap-4'}>
        {showLayout && <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
          <div>
            <div className="text-sm font-semibold">Showcase Wall Layout</div>
            <p className="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Choose structured columns or an organic wall collage.
            </p>
          </div>
          <ButtonGroup
            variant="connected"
            size="sm"
            selectionMode="single"
            selectionRequired
            value={engagementConfig.wall_layout}
            onChange={(_ev, val) => {
              if (val === 'grid' || val === 'collage') {
                setEngagementConfig((prev) => ({
                  ...prev,
                  wall_layout: val,
                }));
              }
            }}
          >
            <Button type="button" value="grid" variant="outlined" size="sm">
              Dynamic Grid
            </Button>
            <Button type="button" value="collage" variant="outlined" size="sm">
              Organic Collage
            </Button>
          </ButtonGroup>
          <div>
            <div className="text-sm font-semibold">Showcase Wall Style</div>
            <p className="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Pick a themed surface with matching showcase animations and poster exports. Floating ink is only available in Classic.
            </p>
          </div>
          <WallStyleSelector engagementConfig={engagementConfig} setEngagementConfig={setEngagementConfig} />
        </div>}

        <label className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm font-semibold">
          <div>
            <div>Live Message Ticker</div>
            <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              Rotate optional guest-written notes along the bottom of Showcase.
            </p>
          </div>
          <Switch
            selected={engagementConfig.show_message_ticker}
            onChange={(_ev, value) =>
              setEngagementConfig((prev) => ({
                ...prev,
                show_message_ticker: value,
              }))
            }
          />
        </label>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
        <label className="flex items-center justify-between gap-4 text-sm font-semibold">
          <div>
            <div>Digital Keepsake Card</div>
            <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              Let guests share or download a branded social card with QR phone handoff.
            </p>
          </div>
          <Switch
            selected={engagementConfig.keepsake_enabled}
            onChange={(_ev, value) =>
              setEngagementConfig((prev) => ({
                ...prev,
                keepsake_enabled: value,
              }))
            }
          />
        </label>

        {engagementConfig.keepsake_enabled && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4 pt-1">
            <TextField
              variant="outlined"
              style={{ minWidth: 0 }}
              label="Keepsake Headline"
              required
              maxLength={80}
              value={engagementConfig.keepsake_headline}
              onChange={(e) =>
                setEngagementConfig((prev) => ({
                  ...prev,
                  keepsake_headline: e.target.value,
                }))
              }
            />
            <TextField
              variant="outlined"
              style={{ minWidth: 0 }}
              label="Event Hashtag (optional)"
              maxLength={48}
              placeholder="#ClimateSummit26"
              value={engagementConfig.keepsake_hashtag}
              onChange={(e) =>
                setEngagementConfig((prev) => ({
                  ...prev,
                  keepsake_hashtag: e.target.value,
                }))
              }
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
        <label className="flex items-center justify-between gap-4 text-sm font-semibold">
          <div>
            <div>{submissionType === 'textarea' ? 'Review Goal Progress Bar' : 'Pledge Goal Progress Bar'}</div>
            <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              Show live goal progress on Showcase and celebrate target milestones.
            </p>
          </div>
          <Switch
            selected={engagementConfig.goal_enabled}
            onChange={(_ev, value) =>
              setEngagementConfig((prev) => ({ ...prev, goal_enabled: value }))
            }
          />
        </label>

        {engagementConfig.goal_enabled && (
          <div className="flex flex-col gap-4 pt-1">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
              <TextField
                variant="outlined"
                style={{ minWidth: 0 }}
                type="number"
                label={`Target ${submissionType === 'textarea' ? 'Reviews' : 'Pledges'}`}
                inputProps={{ min: 5, max: 100000 }}
                value={String(engagementConfig.goal_target)}
                onChange={(e) =>
                  setEngagementConfig((prev) => ({
                    ...prev,
                    goal_target: Number(e.target.value) || 5,
                  }))
                }
              />
              <TextField
                variant="outlined"
                style={{ minWidth: 0 }}
                label="Goal Label"
                required
                maxLength={60}
                value={engagementConfig.goal_label}
                onChange={(e) =>
                  setEngagementConfig((prev) => ({
                    ...prev,
                    goal_label: e.target.value,
                  }))
                }
              />
            </div>
            <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--md-sys-color-outline-variant)] px-4 py-3 text-sm font-semibold">
              <div>
                <div>Milestone Celebrations</div>
                <p className="mt-0.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
                  Celebrate at 25%, 50%, 75%, and 100% of your pledge goal.
                </p>
              </div>
              <Switch
                selected={engagementConfig.milestones_enabled}
                onChange={(_ev, value) =>
                  setEngagementConfig((prev) => ({
                    ...prev,
                    milestones_enabled: value,
                  }))
                }
              />
            </label>
          </div>
        )}
      </div>
    </>
  );
}

const intakeLabels = {
  name: 'Full Name',
  organization: 'Org / Role',
  email: 'Email',
  phone: 'Phone',
  message: 'Pledge Note',
} as const;

const intakeFieldTitles = {
  name: 'Full Name Field',
  organization: 'Organization Field',
  email: 'Email Field',
  phone: 'Phone Field',
  message: 'Message Field',
} as const;

export function SessionIntakeFields({ fields, onChange, compact = false, submissionType = 'illustration' }: {
  fields: FieldsConfig;
  submissionType?: SubmissionType;
  onChange(key: keyof FieldsConfig, change: Partial<FieldsConfig[keyof FieldsConfig]>): void;
  compact?: boolean;
}) {
  if (compact) return (
    <div className="flex flex-wrap gap-2">
      {FIELDS_CONFIG_KEYS.map((key) => (
        <Chip key={key} type="button" variant="filter" label={key === 'message' && submissionType === 'textarea' && fields.message.label === 'Personal Pledge Note' ? 'Extra Note' : intakeLabels[key]} selected={fields[key].enabled}
          onChange={() => onChange(key, { enabled: !fields[key].enabled })} />
      ))}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {FIELDS_CONFIG_KEYS.map((key) => {
        const field = fields[key];
        return (
          <div
            key={key}
            className="flex flex-col gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">{intakeFieldTitles[key]}</span>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs">
                  <span>Enabled</span>
                  <Switch
                    selected={field.enabled}
                    onChange={(_ev, v) => onChange(key, { enabled: v })}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <span>Required</span>
                  <Switch
                    selected={field.required}
                    disabled={!field.enabled}
                    onChange={(_ev, v) => onChange(key, { required: v })}
                  />
                </label>
              </div>
            </div>
            <TextField
              variant="outlined"
              style={{ minWidth: 0 }}
              label="Field Label"
              disabled={!field.enabled}
              value={field.label}
              onChange={(e) => onChange(key, { label: e.target.value })}
            />
          </div>
        );
      })}
    </div>
  );
}

export function SessionBrandingFields({ title, subtitle, statement, setDraftTitle, setDraftSubtitle, setDraftStatement, submissionType = 'illustration', optional = false }: {
  title: string;
  subtitle: string;
  statement: string;
  setDraftTitle(value: string): void;
  setDraftSubtitle(value: string): void;
  setDraftStatement(value: string): void;
  submissionType?: SubmissionType;
  optional?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
        <TextField
          variant="outlined"
          style={{ minWidth: 0 }}
          label={optional ? 'Event Title (Optional)' : 'Event Title'}
          required={!optional}
          placeholder={optional ? submissionType === 'textarea' ? DEFAULT_REVIEW_TITLE : 'Community Pledge Wall' : undefined}
          value={title}
          onChange={(e) => setDraftTitle(e.target.value)}
        />
        <TextField
          variant="outlined"
          style={{ minWidth: 0 }}
          label={optional ? 'Host / Subtitle (Optional)' : 'Host / Subtitle'}
          placeholder={optional ? 'e.g. Innovation Summit 2026' : undefined}
          value={subtitle}
          onChange={(e) => setDraftSubtitle(e.target.value)}
        />
      </div>

      <TextField
        variant="outlined"
        style={{ minWidth: 0 }}
        label={optional ? submissionType === 'textarea' ? 'Review Prompt (Optional)' : 'Pledge Statement (Optional)' : submissionType === 'textarea' ? 'Review Prompt' : 'Pledge Statement'}
        placeholder={optional ? submissionType === 'textarea' ? DEFAULT_REVIEW_PROMPT : DEFAULT_PLEDGE_STATEMENT : undefined}
        multiline
        rows={2}
        value={statement}
        onChange={(e) => setDraftStatement(e.target.value)}
      />
    </div>
  );
}
