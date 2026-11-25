import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Eyebrow, H1, Rise } from '../ui';

const LINES: [string, string][] = [
  ['Empty state?', 'Needs a seeded account.'],
  ['Checkout 500?', 'File a backend ticket.'],
  ['Enterprise demo?', 'Wait for staging.'],
];

export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <div style={{ position: 'absolute', left: PAD, top: 170, width: 980, display: 'grid', gap: 40 }}>
        <Eyebrow>The wall</Eyebrow>
        <H1 delay={6} size={92}>The app needs to be in a state <span style={{ color: colors.muted }}>it isn't in.</span></H1>
        <div style={{ display: 'grid', gap: 18, marginTop: 24 }}>
          {LINES.map(([q, a], i) => {
            const d = 90 + i * 34;
            const strike = interpolate(frame, [230 + i * 10, 250 + i * 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            return (
              <Rise key={q} delay={d} style={{ display: 'flex', gap: 22, alignItems: 'baseline', fontFamily: fonts.body, fontSize: 34 }}>
                <span style={{ fontWeight: 600, color: colors.fg }}>{q}</span>
                <span style={{ position: 'relative', color: colors.muted }}>
                  {a}
                  <span style={{ position: 'absolute', left: 0, top: '55%', height: 3, width: `${strike * 100}%`, background: colors.accent, borderRadius: 2 }} />
                </span>
              </Rise>
            );
          })}
        </div>
      </div>
      <Rise delay={20} distance={40} style={{ position: 'absolute', right: PAD - 40, top: 150, width: 720 }}>
        <Img src={staticFile('ink/pm.webp')} style={{ width: '100%', mixBlendMode: 'multiply' }} />
      </Rise>
    </AbsoluteFill>
  );
};
