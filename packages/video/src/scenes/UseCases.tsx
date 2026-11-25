import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Eyebrow, H1, Pop } from '../ui';

const ITEMS = [
  { img: 'sales', role: 'Sales', line: 'Demo the plan the prospect is buying.', hi: [20, 120] },
  { img: 'eng', role: 'Engineering', line: 'Build the front end before the API exists.', hi: [0, 0] },
  { img: 'qa', role: 'QA', line: 'Reproduce any failure on demand.', hi: [135, 230] },
  { img: 'pm', role: 'Product', line: 'See every edge case before users do.', hi: [0, 0] },
  { img: 'design', role: 'Design', line: 'Review the real screen with real content.', hi: [0, 0] },
  { img: 'support', role: 'Support', line: "Replay a customer's bug with their data.", hi: [240, 360] },
];

export const UseCases: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <div style={{ position: 'absolute', left: PAD, top: 90, display: 'grid', gap: 18 }}>
        <Eyebrow>Who it's for</Eyebrow>
        <H1 size={68}>Built for the whole team.</H1>
      </div>
      <div style={{ position: 'absolute', left: PAD, right: PAD, top: 290, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 22 }}>
        {ITEMS.map((it, i) => {
          const on = frame >= it.hi[0] && frame < it.hi[1];
          return (
            <Pop key={it.img} delay={16 + i * 16} style={{ border: `2px solid ${on ? colors.accent : colors.line}`, borderRadius: 24, padding: '14px 24px 22px', display: 'grid', gridTemplateColumns: '150px 1fr', gap: 18, alignItems: 'center', background: on ? colors.accentSoft : colors.bg, transition: 'none' }}>
              <Img src={staticFile(`ink/${it.img}.webp`)} style={{ width: 150, height: 150, mixBlendMode: 'multiply', transform: 'scale(1.25)' }} />
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontFamily: fonts.mono, fontSize: 16, letterSpacing: '.14em', textTransform: 'uppercase', color: colors.accent, fontWeight: 600 }}>{it.role}</div>
                <div style={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 29, lineHeight: 1.12, letterSpacing: '-.02em', color: colors.fg }}>{it.line}</div>
              </div>
            </Pop>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
