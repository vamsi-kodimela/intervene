import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Eyebrow, H1, Mark, Rise } from '../ui';

// path: app → node → up → mock card ; straight-through ghost to the real API
const P = [
  [140, 320], [760, 320], [900, 200], [1500, 200],
] as const;
const segLen = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const LENS = [segLen(P[0], P[1]), segLen(P[1], P[2]), segLen(P[2], P[3])];
const TOTAL = LENS.reduce((a, b) => a + b, 0);
const pointAt = (t: number) => {
  let d = t * TOTAL;
  for (let i = 0; i < LENS.length; i++) {
    if (d <= LENS[i]) { const k = d / LENS[i]; return [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k]; }
    d -= LENS[i];
  }
  return [P[3][0], P[3][1]];
};

const Dot: React.FC<{ start: number; dur: number }> = ({ start, dur }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, start + dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (frame < start || frame > start + dur) return null;
  const [x, y] = pointAt(t);
  return <circle cx={x} cy={y} r={11} fill={colors.accent} />;
};

export const Flow: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const wire = interpolate(frame, [10, 60], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const cardIn = spring({ frame: frame - 150, fps, config: { damping: 14, stiffness: 150 } });
  const cross = interpolate(frame, [190, 215], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ghost = interpolate(frame, [150, 230], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const mono = { fontFamily: fonts.mono, fontSize: 22, letterSpacing: '.08em' } as const;
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <div style={{ position: 'absolute', left: PAD, top: 120, display: 'grid', gap: 22 }}>
        <Eyebrow>How it works</Eyebrow>
        <H1 size={76}>Answered before it leaves <span style={{ color: colors.accent }}>the page.</span></H1>
      </div>
      <Rise delay={10} style={{ position: 'absolute', left: PAD, top: 420, width: 1640 }}>
        <svg viewBox="0 0 1640 480" width={1640} height={480} style={{ overflow: 'visible' }}>
          {/* app */}
          <rect x="30" y="230" width="220" height="180" rx="22" fill={colors.bg2} stroke={colors.line2} strokeWidth="2" />
          <rect x="62" y="270" width="80" height="12" rx="6" fill={colors.line2} /><rect x="62" y="300" width="150" height="12" rx="6" fill={colors.line} /><rect x="62" y="330" width="110" height="12" rx="6" fill={colors.line} /><rect x="62" y="364" width="64" height="26" rx="8" fill={colors.accent} />
          <text x="140" y="205" textAnchor="middle" style={{ ...mono, fill: colors.fg, fontWeight: 600 }}>YOUR APP</text>
          <text x="450" y="296" textAnchor="middle" style={{ ...mono, fill: colors.muted }}>GET /api/orders</text>
          {/* wires */}
          <path d="M760 320 H1500" fill="none" stroke={colors.line2} strokeWidth="3" strokeDasharray="740" strokeDashoffset={740 * (1 - wire)} />
          <path d="M140 320 H760 L900 200 H1500" fill="none" stroke={colors.accent} strokeWidth="4" strokeDasharray={TOTAL} strokeDashoffset={TOTAL * (1 - wire)} />
          {/* node */}
          <g transform="translate(700 260)"><foreignObject width="120" height="120"><Mark size={120} /></foreignObject></g>
          <text x="760" y="430" textAnchor="middle" style={{ ...mono, fill: colors.fg, fontWeight: 600 }}>THE INTERVENE</text>
          {/* real api, bypassed */}
          <g opacity={0.55 + 0.45 * (1 - ghost) * 0}>
            <rect x="1340" y="280" width="270" height="80" rx="16" fill={colors.bg2} stroke={colors.line2} strokeWidth="2" />
            <text x="1475" y="328" textAnchor="middle" style={{ ...mono, fill: colors.muted }}>api.yourapp.com</text>
            <line x1="1360" y1="292" x2={1360 + 230 * cross} y2={292 + 56 * cross} stroke={colors.bad} strokeWidth="3" opacity="0.75" />
          </g>
          <text x="1475" y="400" textAnchor="middle" style={{ ...mono, fill: colors.faint, fontSize: 18 }} opacity={cross}>BYPASSED</text>
          {/* mock card */}
          <g transform={`translate(1240 ${40 + (1 - cardIn) * 30})`} opacity={cardIn}>
            <rect x="0" y="0" width="400" height="190" rx="22" fill={colors.bg} stroke={colors.accent} strokeWidth="3" />
            <rect x="24" y="24" width="150" height="34" rx="8" fill={colors.accentSoft} />
            <text x="99" y="47" textAnchor="middle" style={{ ...mono, fill: colors.accent, fontSize: 18, fontWeight: 600 }}>✓ MOCK 200</text>
            <text x="190" y="47" style={{ ...mono, fill: colors.muted, fontSize: 18 }}>empty state</text>
            <text x="24" y="104" style={{ fontFamily: fonts.mono, fontSize: 24, fill: colors.fg }}>{'{ "orders": [],'}</text>
            <text x="24" y="140" style={{ fontFamily: fonts.mono, fontSize: 24, fill: colors.fg }}>{'  "total": 0 }'}</text>
            <text x="24" y="172" style={{ ...mono, fill: colors.faint, fontSize: 16 }}>NO NETWORK · 0 MS</text>
          </g>
          <Dot start={70} dur={80} />
          <Dot start={230} dur={80} />
          <Dot start={330} dur={70} />
          {/* ghost dot going straight that fades */}
          {frame >= 160 && frame < 220 ? <circle cx={760 + (frame - 160) * 9} cy={320} r={8} fill={colors.faint} opacity={1 - (frame - 160) / 60} /> : null}
        </svg>
      </Rise>
      <Rise delay={240} style={{ position: 'absolute', left: PAD, bottom: 110, fontFamily: fonts.body, fontSize: 30, color: colors.muted }}>
        Mock a response, patch the real one, or play a sequence. The real API never notices.
      </Rise>
    </AbsoluteFill>
  );
};
