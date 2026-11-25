import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Eyebrow, H1, Pop, Rise, Typewriter } from '../ui';

const LINES = [
  ['list_requests', '/api/orders → 200, 12 items'],
  ['create_rule', 'GET /api/orders → { orders: [] }'],
  ['list_requests', 'mocked → 1 hit'],
  ['reload', 'empty state rendered ✓'],
];

export const Agent: React.FC = () => (
  <AbsoluteFill style={{ background: colors.bg }}>
    <div style={{ position: 'absolute', left: PAD, top: 120, width: 1000, display: 'grid', gap: 22 }}>
      <Eyebrow>AI-first</Eyebrow>
      <H1 size={76}>Describe the state. <span style={{ color: colors.accent }}>Your agent builds it.</span></H1>
    </div>
    <div style={{ position: 'absolute', left: PAD, top: 400, width: 980, display: 'grid', gap: 22 }}>
      <Rise delay={20} style={{ display: 'flex', alignItems: 'center', gap: 20, border: `1px solid ${colors.line2}`, borderRadius: 18, padding: '22px 28px', fontFamily: fonts.mono, fontSize: 28, color: colors.fg }}>
        <span style={{ fontSize: 16, letterSpacing: '.14em', color: colors.accent, fontWeight: 600 }}>ASK</span>
        <Typewriter text="Show me the orders page with zero orders." start={40} cps={26} />
      </Rise>
      <div style={{ background: colors.code, borderRadius: 18, padding: '26px 30px', display: 'grid', gap: 14, minHeight: 250 }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 15, letterSpacing: '.14em', textTransform: 'uppercase', color: '#6f7488' }}>claude code · the-intervene</div>
        {LINES.map(([tool, rest], i) => (
          <Rise key={tool + i} delay={120 + i * 38} distance={14} style={{ fontFamily: fonts.mono, fontSize: 24, color: colors.codeMuted, display: 'flex', gap: 18 }}>
            <span style={{ color: '#34d399', minWidth: 190 }}>{tool}</span><span>{rest}</span>
          </Rise>
        ))}
      </div>
    </div>
    <Pop delay={10} style={{ position: 'absolute', right: PAD - 40, top: 300, width: 680 }}>
      <Img src={staticFile('ink/agent.webp')} style={{ width: '100%', mixBlendMode: 'multiply' }} />
    </Pop>
  </AbsoluteFill>
);
