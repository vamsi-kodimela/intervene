import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { colors, fonts } from '../theme';
import { Mark, Rise } from '../ui';

export const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 140, mass: 0.8 } });
  const draw = interpolate(frame, [6, 40], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const shift = spring({ frame: frame - 30, fps, config: { damping: 18, stiffness: 110 } });
  return (
    <AbsoluteFill style={{ background: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 44, transform: `translateX(${-shift * 150}px)` }}>
        <div style={{ transform: `scale(${0.6 + 0.4 * pop})`, opacity: pop }}>
          <Mark size={168} draw={draw} />
        </div>
        <div style={{ overflow: 'hidden', width: shift * 760 }}>
          <div style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: 112, letterSpacing: '-.035em', lineHeight: 1, color: colors.fg, whiteSpace: 'nowrap' }}>
            The Inter<span style={{ color: colors.accent }}>vene</span>
          </div>
        </div>
      </div>
      <Rise delay={52} style={{ position: 'absolute', bottom: 260, fontFamily: fonts.mono, fontSize: 22, letterSpacing: '.18em', textTransform: 'uppercase', color: colors.muted }}>
        Chrome extension · MCP server · on-device
      </Rise>
    </AbsoluteFill>
  );
};
