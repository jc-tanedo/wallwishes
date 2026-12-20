'use client';

import { Button, Card } from 'm3-expressive-react';
import { Save } from 'lucide-react';
import { canFloat, classicSurface, wallInk } from '@/lib/branding';
import { getReviewGrid, getWallStyle } from '@/lib/wall-styles';
import { isVisiblePledge, DEFAULT_SHOWCASE_BACKGROUND, type PledgeRecord, type SessionAdmin, type SessionPublic, type ShowcaseBackground } from '@/lib/types';
import { AnimatedSignature } from './AnimatedSignature';
import { ReviewCard } from './ReviewReveal';
import { LogoUploader } from './LogoUploader';
import { ShowcaseBackgroundLayer } from './ShowcaseBackgroundLayer';

const adjustments = [
  { key: 'opacity', label: 'Opacity', min: 0, max: 100, unit: '%' },
  { key: 'x', label: 'Horizontal offset', min: -100, max: 100, unit: '%' },
  { key: 'y', label: 'Vertical offset', min: -100, max: 100, unit: '%' },
  { key: 'scale', label: 'Scale', min: 25, max: 300, unit: '%' },
  { key: 'rotation', label: 'Rotation', min: -180, max: 180, unit: '°' },
] as const;

interface ShowcaseBackgroundEditorProps {
  session: SessionPublic | SessionAdmin;
  pledges: PledgeRecord[];
  background: ShowcaseBackground | null;
  onChange: (background: ShowcaseBackground | null) => void;
  onSave: () => void;
  saving: boolean;
}

export function ShowcaseBackgroundEditor({
  session, pledges, background, onChange, onSave, saving,
}: ShowcaseBackgroundEditorProps) {
  const previewPledges = pledges.filter(isVisiblePledge).slice(0, 6);
  const colors = session.engagement_config;
  const theme = getWallStyle(colors.wall_style, colors);
  const floating = session.floating_signatures && canFloat(colors);
  const surface = theme || floating ? undefined : classicSurface(colors, false);
  const ink = theme?.inkColor ?? wallInk(colors, floating);
  const reviewGrid = session.submission_type === 'textarea' ? getReviewGrid(theme) : undefined;

  return (
    <form
      onSubmit={(event) => { event.preventDefault(); onSave(); }}
      className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
    >
      <Card variant="outlined" className="flex flex-col gap-5 rounded-[24px] p-5">
        <LogoUploader
          kind="background"
          value={background?.image_data_url ?? null}
          onChange={(image) => onChange(image
            ? { ...DEFAULT_SHOWCASE_BACKGROUND, ...background, image_data_url: image }
            : null)}
        />

        {background && (
          <>
            <label className="flex items-center justify-between gap-4 text-sm font-medium">
              Image fit
              <select
                className="rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] px-3 py-2"
                value={background.fit}
                onChange={(event) => onChange({
                  ...background,
                  fit: event.target.value === 'contain' ? 'contain' : 'cover',
                })}
              >
                <option value="cover">Fill wall</option>
                <option value="contain">Fit entire image</option>
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              {adjustments.map(({ key, label, min, max, unit }) => (
                <label key={key} className="flex flex-col gap-2 text-sm font-medium">
                  <span className="flex justify-between gap-2">
                    <span>{label}</span>
                    <span className="font-mono">{background[key]}{unit}</span>
                  </span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={background[key]}
                    onChange={(event) => onChange({ ...background, [key]: event.target.valueAsNumber })}
                    className="w-full accent-[var(--md-sys-color-primary)]"
                  />
                </label>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {background && (
            <Button
              type="button"
              variant="outlined"
              onClick={() => onChange({ ...DEFAULT_SHOWCASE_BACKGROUND, image_data_url: background.image_data_url })}
            >
              Reset adjustments
            </Button>
          )}
          <Button
            type="submit"
            variant="filled"
            disabled={saving}
            startIcon={<Save className="h-4 w-4" />}
          >
            {saving ? 'Saving…' : 'Save Background'}
          </Button>
        </div>
      </Card>

      <Card variant="outlined" className="flex flex-col gap-3 rounded-[24px] p-5">
        <h2 className="font-brand text-lg font-bold">Wall preview <span className="text-xs font-normal">16:9</span></h2>
        <div
          style={{ background: theme?.boardBackground ?? colors.board_color, '--color-amber-500': colors.accent_color } as React.CSSProperties}
          className="relative flex aspect-video flex-col overflow-hidden rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]"
        >
          <ShowcaseBackgroundLayer background={background} />
          {session.show_showcase_header && (
            <div className="showcase-header-colors relative flex items-center gap-2 px-3 py-2">
              {session.logo_data_url && <img src={session.logo_data_url} alt="" className="h-6 w-6 object-contain" />}
              <span className="truncate text-sm font-bold">{session.title}</span>
            </div>
          )}
          <div className="relative grid min-h-0 flex-1 grid-cols-3 auto-rows-fr gap-2 p-3">
            {previewPledges.map((pledge) => (
              <div key={pledge.id} style={{ background: theme?.cardBackground(pledge.id) ?? surface, color: ink,
                borderColor: colors.accent_color ?? undefined,
                padding: reviewGrid ? 0 : undefined,
              }} className={[
                'flex min-h-0 flex-col items-center justify-center p-2',
                !theme && !floating && 'rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)]',
              ].filter(Boolean).join(' ')}>
                <div style={{
                  backgroundColor: surface,
                  ...reviewGrid,
                }} className={[
                  'flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden',
                  !theme && !floating && session.submission_type !== 'textarea' && 'rounded-lg bg-white',
                ].filter(Boolean).join(' ')}>
                  {session.submission_type === 'textarea'
                    ? <ReviewCard compact fit cardStyle={{ color: ink ?? 'inherit' }} text={pledge.review_text ?? ''} rating={pledge.rating} name={session.show_pledge_names ? pledge.name : null} organization={pledge.organization} className="col-start-2 row-start-2 h-full min-h-0 shadow-none" />
                    : <AnimatedSignature strokeData={pledge.signature_strokes} inkColor={ink ?? (floating ? 'var(--md-sys-color-on-surface)' : '#111827')} className="h-full w-full" />}
                </div>
                {session.submission_type !== 'textarea' && session.show_pledge_names && pledge.name && <span className="w-full truncate text-center text-xs">{pledge.name}</span>}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </form>
  );
}
