import React, { useState, type Dispatch, type SetStateAction } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Sparkles } from 'lucide-react-native';
import { DEFAULT_PLEDGE_STATEMENT, SESSION_NUMBER_SETTINGS } from '@wallwishes/session-config';
import { FIELDS_CONFIG_KEYS, getWallStyleOption, type EngagementConfig, type FieldsConfig, type KioskConfig, type ThemeMode } from '@wallwishes/types';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { ImageUploadCard } from './ImageUploadCard';
import { M3Chip } from './M3Chip';
import { M3SegmentedButtons } from './M3SegmentedButtons';
import { M3SliderRow } from './M3SliderRow';
import { M3SwitchRow } from './M3SwitchRow';
import { M3TextField } from './M3TextField';
import { WallColorFields } from './BrandingFields';
import { SeedColorPicker } from './SeedColorPicker';
import { WallStyleGalleryModal, WallStylePreviewSwatch } from './WallStyleGalleryModal';

export function SessionBrandingSection({
  title,
  subtitle,
  statement,
  logoDataUrl,
  seedColor,
  defaultTheme,
  setTitle,
  setSubtitle,
  setStatement,
  setLogoDataUrl,
  setSeedColor,
  setDefaultTheme,
  optional = false,
}: {
  title: string;
  subtitle: string;
  statement: string;
  logoDataUrl: string | null;
  seedColor: string;
  defaultTheme: ThemeMode;
  setTitle: (value: string) => void;
  setSubtitle: (value: string) => void;
  setStatement: (value: string) => void;
  setLogoDataUrl: (value: string | null) => void;
  setSeedColor: (hex: string) => void;
  setDefaultTheme: (mode: ThemeMode) => void;
  optional?: boolean;
}) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.section}>
      <M3TextField
        label={optional ? 'Event Title (Optional)' : 'Event Title'}
        placeholder={optional ? 'Community Pledge Wall' : 'Required event title'}
        maxLength={120}
        value={title}
        onChangeText={setTitle}
      />
      <M3TextField
        label={optional ? 'Host / Subtitle (Optional)' : 'Host / Subtitle'}
        placeholder={optional ? 'e.g. Innovation Summit 2026' : ''}
        maxLength={160}
        value={subtitle}
        onChangeText={setSubtitle}
      />
      <M3TextField
        label={optional ? 'Pledge Statement (Optional)' : 'Pledge Statement'}
        placeholder={optional ? DEFAULT_PLEDGE_STATEMENT : ''}
        multiline
        numberOfLines={2}
        maxLength={320}
        value={statement}
        onChangeText={setStatement}
      />
      <ImageUploadCard kind="logo" value={logoDataUrl} onChange={setLogoDataUrl} />
      <SeedColorPicker value={seedColor} onChange={setSeedColor} />
      <View style={styles.fieldGroup}>
        <Text style={[styles.groupLabel, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
          Default Display Theme
        </Text>
        <M3SegmentedButtons
          value={defaultTheme}
          onChange={setDefaultTheme}
          options={[
            { value: 'light', label: 'Light Mode' },
            { value: 'dark', label: 'Dark Mode' },
          ]}
        />
      </View>
    </View>
  );
}

export function SessionLayoutTimingSection({
  floatingSignatures,
  floatingDisabled,
  showShowcaseHeader,
  showPledgeNames,
  gridColumns,
  gridRows,
  pageIntervalSeconds,
  spotlightSeconds,
  kioskResetSeconds,
  setFloatingSignatures,
  setShowShowcaseHeader,
  setShowPledgeNames,
  setGridColumns,
  setGridRows,
  setPageIntervalSeconds,
  setSpotlightSeconds,
  setKioskResetSeconds,
}: {
  floatingSignatures: boolean;
  floatingDisabled: boolean;
  showShowcaseHeader: boolean;
  showPledgeNames: boolean;
  gridColumns: number;
  gridRows: number;
  pageIntervalSeconds: number;
  spotlightSeconds: number;
  kioskResetSeconds: number;
  setFloatingSignatures: (v: boolean) => void;
  setShowShowcaseHeader: (v: boolean) => void;
  setShowPledgeNames: (v: boolean) => void;
  setGridColumns: (v: number) => void;
  setGridRows: (v: number) => void;
  setPageIntervalSeconds: (v: number) => void;
  setSpotlightSeconds: (v: number) => void;
  setKioskResetSeconds: (v: number) => void;
}) {
  return (
    <View style={styles.section}>
      <M3SwitchRow
        title="Floating signatures"
        description="In Classic, show signatures without paper cards. Themed styles use their own board and card frames."
        disabled={floatingDisabled}
        value={!floatingDisabled && floatingSignatures}
        onValueChange={setFloatingSignatures}
      />
      <M3SwitchRow
        title="Show showcase header"
        description="Display your event title, logo, and pledge count along the top of the Big Screen."
        value={showShowcaseHeader}
        onValueChange={setShowShowcaseHeader}
      />
      <M3SwitchRow
        title="Show pledge names"
        description="Display signer names beneath each signature on the Wall."
        value={showPledgeNames}
        onValueChange={setShowPledgeNames}
      />

      <M3SliderRow
        label="Maximum Wall Columns"
        value={gridColumns}
        min={SESSION_NUMBER_SETTINGS.grid_columns.min}
        max={SESSION_NUMBER_SETTINGS.grid_columns.max}
        unit=" cols"
        helper="Starts at 2 columns and grows as pledges fill the wall."
        onChange={setGridColumns}
      />
      <M3SliderRow
        label="Wall Rows"
        value={gridRows}
        min={SESSION_NUMBER_SETTINGS.grid_rows.min}
        max={SESSION_NUMBER_SETTINGS.grid_rows.max}
        unit=" rows"
        onChange={setGridRows}
      />
      <M3SliderRow
        label="Page Cycle Interval"
        value={pageIntervalSeconds}
        min={SESSION_NUMBER_SETTINGS.page_interval_seconds.min}
        max={SESSION_NUMBER_SETTINGS.page_interval_seconds.max}
        unit="s"
        onChange={setPageIntervalSeconds}
      />
      <M3SliderRow
        label="Spotlight Duration"
        value={spotlightSeconds}
        min={SESSION_NUMBER_SETTINGS.spotlight_seconds.min}
        max={SESSION_NUMBER_SETTINGS.spotlight_seconds.max}
        unit="s"
        onChange={setSpotlightSeconds}
      />
      <M3SliderRow
        label="Kiosk Auto-Reset Delay"
        value={kioskResetSeconds}
        min={SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.min}
        max={SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.max}
        unit="s"
        onChange={setKioskResetSeconds}
      />
    </View>
  );
}

export function SessionSafetySection({
  kioskConfig,
  setKioskConfig,
  requireModeration,
  setRequireModeration,
  customAttractText = false,
}: {
  kioskConfig: KioskConfig;
  setKioskConfig: Dispatch<SetStateAction<KioskConfig>>;
  requireModeration: boolean;
  setRequireModeration: (value: boolean) => void;
  customAttractText?: boolean;
}) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.section}>
      <M3SwitchRow
        title="Pre-Moderation (Approval Queue)"
        description="Require moderator approval before new pledges show live."
        value={requireModeration}
        onValueChange={setRequireModeration}
      />
      <M3SwitchRow
        title="Kiosk Lock Mode"
        description="Hide QR/screen controls on kiosk stands behind a staff lock."
        value={kioskConfig.lock_enabled}
        onValueChange={(value) => setKioskConfig((prev) => ({ ...prev, lock_enabled: value }))}
      />

      {kioskConfig.lock_enabled && (
        <M3TextField
          label="Staff Unlock PIN (4–8 digits, optional)"
          placeholder="Leave blank for 2.5s press-and-hold unlock"
          supportingText="Optional 4–8 digit numeric PIN. Pair with OS Guided Access / Screen Pinning on stands."
          keyboardType="number-pad"
          maxLength={8}
          value={kioskConfig.unlock_pin}
          onChangeText={(text) => setKioskConfig((prev) => ({ ...prev, unlock_pin: text }))}
        />
      )}

      <View
        style={[
          styles.groupedBox,
          {
            borderColor: palette.outlineVariant,
            backgroundColor: palette.surfaceContainerLowest,
          },
        ]}
      >
        <M3SwitchRow
          boxed={false}
          title="Idle Attract Screen"
          description="Clear abandoned inputs and show a full-screen invite after inactivity."
          value={kioskConfig.attract_enabled}
          onValueChange={(value) =>
            setKioskConfig((prev) => ({ ...prev, attract_enabled: value }))
          }
        />

        {kioskConfig.attract_enabled && (
          <View style={styles.nestedControls}>
            <M3SliderRow
              label="Idle Timeout"
              value={kioskConfig.attract_idle_seconds}
              min={15}
              max={300}
              step={5}
              unit="s"
              onChange={(val) =>
                setKioskConfig((prev) => ({ ...prev, attract_idle_seconds: val }))
              }
            />
            {customAttractText && (
              <>
                <M3TextField
                  label="Attract Headline"
                  maxLength={120}
                  value={kioskConfig.attract_headline}
                  onChangeText={(text) =>
                    setKioskConfig((prev) => ({ ...prev, attract_headline: text }))
                  }
                />
                <M3TextField
                  label="Attract Subtext"
                  maxLength={240}
                  value={kioskConfig.attract_subtext}
                  onChangeText={(text) =>
                    setKioskConfig((prev) => ({ ...prev, attract_subtext: text }))
                  }
                />
              </>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

export function WallStyleSelector({ engagementConfig, setEngagementConfig }: {
  engagementConfig: EngagementConfig;
  setEngagementConfig: Dispatch<SetStateAction<EngagementConfig>>;
}) {
  const { palette } = useAppTheme();
  const [open, setOpen] = useState(false);
  const current = engagementConfig.wall_style ?? 'classic';
  const selectedOption = getWallStyleOption(current);

  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.groupLabel, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
        Showcase Wall Style
      </Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Showcase wall style: ${selectedOption.label}. Open style gallery`}
        style={({ pressed }) => [
          styles.styleTrigger,
          {
            borderColor: palette.outlineVariant,
            backgroundColor: palette.surfaceContainerLow,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <WallStylePreviewSwatch style={current} compact />
        <View style={styles.styleTriggerMeta}>
          <View style={styles.styleTriggerHeader}>
            <Text
              numberOfLines={1}
              style={[styles.styleTriggerTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}
            >
              {selectedOption.label}
            </Text>
            <View style={[styles.styleAnimPill, { backgroundColor: palette.secondaryContainer }]}>
              <Sparkles size={10} color={palette.onSecondaryContainer} />
              <Text
                numberOfLines={1}
                style={[styles.styleAnimText, { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyMedium }]}
              >
                {selectedOption.animationLabel}
              </Text>
            </View>
          </View>
          <Text
            numberOfLines={1}
            style={[styles.styleTriggerDesc, { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular }]}
          >
            {selectedOption.description}
          </Text>
        </View>
        <View style={styles.styleTriggerAction}>
          <Text style={[styles.styleTriggerActionText, { color: palette.primary, fontFamily: FONTS.bodyBold }]}>
            Gallery
          </Text>
          <ChevronRight size={16} color={palette.primary} />
        </View>
      </Pressable>

      <WallColorFields config={engagementConfig} setConfig={setEngagementConfig} />
      <WallStyleGalleryModal
        open={open}
        value={current}
        onSelect={(wall_style) => setEngagementConfig((prev) => ({ ...prev, wall_style }))}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

export function SessionEngagementSection({
  engagementConfig,
  setEngagementConfig,
  showLayout = true,
}: {
  engagementConfig: EngagementConfig;
  setEngagementConfig: Dispatch<SetStateAction<EngagementConfig>>;
  showLayout?: boolean;
}) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.section}>
      {showLayout && (
        <View
          style={[
            styles.groupedBox,
            {
              borderColor: palette.outlineVariant,
              backgroundColor: palette.surfaceContainerLowest,
            },
          ]}
        >
          <Text style={[styles.groupLabel, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
            Showcase Wall Layout
          </Text>
          <Text
            style={[
              styles.groupDesc,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            Choose structured columns or an organic signing collage.
          </Text>
          <M3SegmentedButtons
            value={engagementConfig.wall_layout}
            onChange={(val) => setEngagementConfig((prev) => ({ ...prev, wall_layout: val }))}
            options={[
              { value: 'grid', label: 'Dynamic Grid' },
              { value: 'collage', label: 'Organic Collage' },
            ]}
          />
          <WallStyleSelector engagementConfig={engagementConfig} setEngagementConfig={setEngagementConfig} />
        </View>
      )}

      <M3SwitchRow
        title="Live Message Ticker"
        description="Rotate written guest pledge notes along the bottom of Showcase."
        value={engagementConfig.show_message_ticker}
        onValueChange={(value) =>
          setEngagementConfig((prev) => ({ ...prev, show_message_ticker: value }))
        }
      />

      <View
        style={[
          styles.groupedBox,
          {
            borderColor: palette.outlineVariant,
            backgroundColor: palette.surfaceContainerLowest,
          },
        ]}
      >
        <M3SwitchRow
          boxed={false}
          title="Digital Keepsake Card"
          description="Let guests share or download a branded social card with QR phone handoff."
          value={engagementConfig.keepsake_enabled}
          onValueChange={(value) =>
            setEngagementConfig((prev) => ({ ...prev, keepsake_enabled: value }))
          }
        />
        {engagementConfig.keepsake_enabled && (
          <View style={styles.nestedControls}>
            <M3TextField
              label="Keepsake Headline"
              maxLength={80}
              value={engagementConfig.keepsake_headline}
              onChangeText={(text) =>
                setEngagementConfig((prev) => ({ ...prev, keepsake_headline: text }))
              }
            />
            <M3TextField
              label="Event Hashtag (optional)"
              placeholder="#ClimateSummit26"
              maxLength={48}
              autoCapitalize="none"
              value={engagementConfig.keepsake_hashtag}
              onChangeText={(text) =>
                setEngagementConfig((prev) => ({ ...prev, keepsake_hashtag: text }))
              }
            />
          </View>
        )}
      </View>

      <View
        style={[
          styles.groupedBox,
          {
            borderColor: palette.outlineVariant,
            backgroundColor: palette.surfaceContainerLowest,
          },
        ]}
      >
        <M3SwitchRow
          boxed={false}
          title="Pledge Goal Progress Bar"
          description="Show live goal progress on Showcase and celebrate target milestones."
          value={engagementConfig.goal_enabled}
          onValueChange={(value) =>
            setEngagementConfig((prev) => ({ ...prev, goal_enabled: value }))
          }
        />
        {engagementConfig.goal_enabled && (
          <View style={styles.nestedControls}>
            <M3TextField
              label="Target Pledges"
              keyboardType="number-pad"
              value={String(engagementConfig.goal_target)}
              onChangeText={(text) => {
                const digits = text.replace(/[^\d]/g, '');
                setEngagementConfig((prev) => ({
                  ...prev,
                  goal_target: digits ? Number(digits) : 5,
                }));
              }}
            />
            <M3TextField
              label="Goal Label"
              maxLength={60}
              value={engagementConfig.goal_label}
              onChangeText={(text) =>
                setEngagementConfig((prev) => ({ ...prev, goal_label: text }))
              }
            />
            <M3SwitchRow
              boxed={false}
              title="Milestone Celebrations"
              description="Celebrate at 25%, 50%, 75%, and 100% of goal."
              value={engagementConfig.milestones_enabled}
              onValueChange={(value) =>
                setEngagementConfig((prev) => ({ ...prev, milestones_enabled: value }))
              }
            />
          </View>
        )}
      </View>
    </View>
  );
}

const INTAKE_LABELS = {
  name: 'Full Name',
  organization: 'Org / Role',
  email: 'Email',
  phone: 'Phone',
  message: 'Pledge Note',
} as const;

const INTAKE_FIELD_TITLES = {
  name: 'Full Name Field',
  organization: 'Organization Field',
  email: 'Email Field',
  phone: 'Phone Field',
  message: 'Message Field',
} as const;

export function SessionIntakeSection({
  fields,
  onChange,
  compact = false,
}: {
  fields: FieldsConfig;
  onChange: (key: keyof FieldsConfig, change: Partial<FieldsConfig[keyof FieldsConfig]>) => void;
  compact?: boolean;
}) {
  const { palette } = useAppTheme();

  if (compact) {
    return (
      <View style={styles.chipRow}>
        {FIELDS_CONFIG_KEYS.map((key) => (
          <M3Chip
            key={key}
            label={INTAKE_LABELS[key]}
            selected={fields[key].enabled}
            onPress={() => onChange(key, { enabled: !fields[key].enabled })}
          />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.section}>
      {FIELDS_CONFIG_KEYS.map((key) => {
        const field = fields[key];
        return (
          <View
            key={key}
            style={[
              styles.groupedBox,
              {
                borderColor: palette.outlineVariant,
                backgroundColor: palette.surfaceContainerLowest,
              },
            ]}
          >
            <Text style={[styles.groupLabel, { color: palette.onSurface, fontFamily: FONTS.bodyBold }]}>
              {INTAKE_FIELD_TITLES[key]}
            </Text>
            <M3SwitchRow
              boxed={false}
              title="Enabled"
              value={field.enabled}
              onValueChange={(v) => onChange(key, { enabled: v })}
            />
            <M3SwitchRow
              boxed={false}
              title="Required"
              disabled={!field.enabled}
              value={field.required}
              onValueChange={(v) => onChange(key, { required: v })}
            />
            <M3TextField
              label="Field Label"
              editable={field.enabled}
              maxLength={60}
              value={field.label}
              onChangeText={(text) => onChange(key, { label: text })}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  fieldGroup: {
    gap: 8,
  },
  groupedBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  groupLabel: {
    fontSize: 14,
  },
  groupDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  nestedControls: {
    gap: 10,
    paddingTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  styleTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  styleTriggerMeta: {
    flex: 1,
    gap: 2,
  },
  styleTriggerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  styleTriggerTitle: {
    fontSize: 14,
  },
  styleAnimPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  styleAnimText: {
    fontSize: 10,
  },
  styleTriggerDesc: {
    fontSize: 12,
  },
  styleTriggerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  styleTriggerActionText: {
    fontSize: 12,
  },
});
