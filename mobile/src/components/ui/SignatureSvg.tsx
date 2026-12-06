import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { SignatureStrokeData } from '@wallwishes/types';

export function SignatureSvg({
  strokeData,
  inkColor = '#111827',
  style,
}: {
  strokeData: SignatureStrokeData;
  inkColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const paths = strokeData.paths ?? [];
  const viewBox = strokeData.viewBox || '0 0 800 320';

  return (
    <View style={[styles.wrap, style]}>
      <Svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
      >
        {paths.map((d, index) => (
          <Path key={index} d={d} fill={inkColor} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
