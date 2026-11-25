import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Eyebrow, H1, Mark, Pop, Rise } from '../ui';

export const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const a = interpolate(frame, [95, 115], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const b = interpolate(frame, [105, 125], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      {/* privacy beat */}
      <AbsoluteFill style={{ opacity: a }}>
        <Pop delay={0} style={{ position: 'absolute', left: PAD, top: 170, width: 640 }}>
          <Img src={staticFile('ink/privacy.webp')} style={{ width: '100%', mixBlendMode: 'multiply' }} />
        </Pop>
        <div style={{ position: 'absolute', left: PAD + 720, top: 330, display: 'grid', gap: 22, width: 900 }}>
          <Eyebrow>Privacy</Eyebrow>
          <H1 size={84} delay={6}>Nothing leaves <span style={{ color: colors.accent }}>your machine.</span></H1>
          <Rise delay={30} style={{ fontFamily: fonts.body, fontSize: 28, color: colors.muted, lineHeight: 1.4 }}>No servers, no accounts, no telemetry. The log clears when the browser does.</Rise>
        </div>
      </AbsoluteFill>
      {/* call to action */}
      <AbsoluteFill style={{ opacity: b, alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 30, transform: `translateY(${(1 - b) * 30}px)` }}>
          <Mark size={150} />
          <div style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: 108, letterSpacing: '-.035em', lineHeight: 1, color: colors.fg }}>
            The Inter<span style={{ color: colors.accent }}>vene</span>
          </div>
          <div style={{ fontFamily: fonts.body, fontSize: 30, color: colors.muted }}>Stop waiting on the backend.</div>
          <div style={{ marginTop: 14, display: 'flex', gap: 18, alignItems: 'center' }}>
            <div style={{ background: colors.accent, color: '#fff', fontFamily: fonts.body, fontWeight: 600, fontSize: 30, padding: '20px 36px', borderRadius: 16 }}>Add to Chrome</div>
            <div style={{ fontFamily: fonts.mono, fontSize: 20, letterSpacing: '.12em', textTransform: 'uppercase', color: colors.faint }}>Free · Chrome Web Store</div>
          </div>
          <div style={{ marginTop: 10, fontFamily: fonts.mono, fontSize: 24, color: colors.muted }}><span style={{ color: colors.accent }}>$ </span>npx the-intervene install</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
