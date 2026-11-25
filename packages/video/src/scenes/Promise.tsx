import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Pop, Rise, Serif } from '../ui';

export const Promise: React.FC = () => (
  <AbsoluteFill style={{ background: colors.bg }}>
    <div style={{ position: 'absolute', left: PAD, top: 250, width: 1000, display: 'grid', gap: 10 }}>
      <Rise delay={0} style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: 96, letterSpacing: '-.035em', lineHeight: 1, color: colors.fg }}>Put your app in</Rise>
      <Rise delay={10} style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: 96, letterSpacing: '-.035em', lineHeight: 1, color: colors.fg }}>any state,</Rise>
      <Rise delay={26} style={{ fontSize: 132, lineHeight: 1 }}><Serif>in seconds.</Serif></Rise>
      <Rise delay={60} style={{ marginTop: 36, fontFamily: fonts.body, fontSize: 30, color: colors.muted, maxWidth: 760, lineHeight: 1.4 }}>
        Mock, patch or replay any API response in Chrome. No tickets, no staging accounts.
      </Rise>
    </div>
    <Pop delay={14} style={{ position: 'absolute', right: PAD - 60, top: 120, width: 820 }}>
      <Img src={staticFile('ink/hero.webp')} style={{ width: '100%', mixBlendMode: 'multiply' }} />
    </Pop>
  </AbsoluteFill>
);
