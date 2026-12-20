import { useState, type Dispatch, type SetStateAction } from 'react';
import { Pressable, Text, View } from 'react-native';
import { kioskColorOptions, kioskTextOptions, wallColorOptions } from '@wallwishes/branding';
import { getWallStyleOption, type EngagementConfig, type KioskConfig } from '@wallwishes/types';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3TextField } from './M3TextField';
import { ImageUploadCard } from './ImageUploadCard';
import { SeedColorPicker } from './SeedColorPicker';

function ColorFields<Key extends string>({ options, config, update }: {
  options: readonly (readonly [Key, string, string])[];
  config: Partial<Record<Key, string | null>>;
  update: (key: Key, value: string | null) => void;
}) {
  const { palette } = useAppTheme();
  const [active, setActive] = useState<Key | null>(null);
  return options.map(([key, label, fallback]) => (
    <View key={key} style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: active === key }}
          onPress={() => setActive(active === key ? null : key)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minHeight: 44 }}>
          <View style={{ backgroundColor: config[key] || fallback, width: 26, height: 26, borderRadius: 8, borderWidth: 1, borderColor: palette.outlineVariant }} />
          <Text style={{ flex: 1, color: palette.onSurface, fontFamily: FONTS.bodyMedium }}>{label}</Text>
          <Text style={{ color: palette.onSurfaceVariant }}>{config[key] || 'Auto'}</Text>
        </Pressable>
        {config[key] && <Pressable accessibilityRole="button" accessibilityLabel={`Reset ${label} color`}
          onPress={() => update(key, null)} hitSlop={6}><Text style={{ color: palette.primary }}>Reset</Text></Pressable>}
      </View>
      {active === key && <SeedColorPicker label={`${label} color`} value={config[key] || fallback} onChange={value => update(key, value)} />}
    </View>
  ));
}

export function WallColorFields({ config, setConfig }: {
  config: EngagementConfig;
  setConfig: Dispatch<SetStateAction<EngagementConfig>>;
}) {
  const { palette } = useAppTheme();
  return <View>
    <Text style={{ color: palette.onSurface, fontFamily: FONTS.bodyBold }}>Wall and spotlight colors</Text>
    <Text style={{ color: palette.onSurfaceVariant }}>Tap a color to customize it. A card color gives floating entries a solid background.</Text>
    <ColorFields options={wallColorOptions(getWallStyleOption(config.wall_style).preview)} config={config}
      update={(key, value) => setConfig(prev => ({ ...prev, [key]: value }))} />
  </View>;
}

export function KioskBrandingFields({ config, setConfig }: {
  config: KioskConfig;
  setConfig: Dispatch<SetStateAction<KioskConfig>>;
}) {
  const { palette } = useAppTheme();
  const [open, setOpen] = useState(false);
  const update = (patch: Partial<KioskConfig>) => setConfig(prev => ({ ...prev, ...patch }));
  return <View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ color: palette.onSurface, fontFamily: FONTS.brandBold }}>Kiosk branding</Text>
      <Text style={{ color: palette.primary }}>{open ? 'Close' : 'Customize'}</Text>
    </Pressable>
    {open && <>
      <Text style={{ color: palette.onSurfaceVariant }}>The kiosk uses the event logo, title and prompt unless you override them here.</Text>
      <ColorFields options={kioskColorOptions} config={config} update={(key, value) => update({ [key]: value })} />
      {kioskTextOptions.map(([key, label, maxLength]) =>
        <M3TextField key={key} label={label} maxLength={maxLength} value={config[key] ?? ''}
          onChangeText={value => update({ [key]: value })} />)}
      <ImageUploadCard kiosk kind="logo" value={config.logo_data_url ?? null} onChange={logo_data_url => update({ logo_data_url })} />
      <ImageUploadCard kiosk kind="background" value={config.background_data_url ?? null} onChange={background_data_url => update({ background_data_url })} />
    </>}
  </View>;
}
