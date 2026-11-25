import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { colors, fonts } from './theme';

export const Mark: React.FC<{ size: number; draw?: number }> = ({ size, draw = 1 }) => {
  // draw: 0..1 progress for the stroke segments
  const seg = (len: number) => ({ strokeDasharray: len, strokeDashoffset: len * (1 - Math.min(1, Math.max(0, draw))) });
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="mkbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c82ff" /><stop offset="1" stopColor="#4f46e5" /></linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="30" fill="url(#mkbg)" />
      <path d="M22 84 H48" stroke="#fff" strokeWidth="14" strokeLinecap="round" fill="none" style={seg(26)} />
      <path d="M48 84 L80 44" stroke="#c7d2fe" strokeWidth="14" strokeLinecap="round" fill="none" style={seg(52)} />
      <path d="M80 44 H106" stroke="#fff" strokeWidth="14" strokeLinecap="round" fill="none" style={seg(26)} />
      <circle cx="64" cy="64" r="11" fill="#fff" opacity={draw > 0.6 ? 1 : 0} />
      <circle cx="64" cy="64" r="5" fill="#4f46e5" opacity={draw > 0.6 ? 1 : 0} />
    </svg>
  );
};

export const useRise = (delay: number, opts: { distance?: number; damping?: number } = {}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: opts.damping ?? 18, stiffness: 120, mass: 0.8 } });
  const opacity = interpolate(frame - delay, [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return { opacity, transform: `translateY(${(1 - p) * (opts.distance ?? 28)}px)` };
};

export const Rise: React.FC<{ delay?: number; distance?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ delay = 0, distance, style, children }) => {
  const s = useRise(delay, { distance });
  return <div style={{ ...s, ...style }}>{children}</div>;
};

export const Pop: React.FC<{ delay?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ delay = 0, style, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 14, stiffness: 160, mass: 0.7 } });
  const opacity = interpolate(frame - delay, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <div style={{ opacity, transform: `scale(${0.85 + 0.15 * p})`, transformOrigin: 'center', ...style }}>{children}</div>;
};

export const Eyebrow: React.FC<{ children: React.ReactNode; delay?: number }> = ({ children, delay = 0 }) => (
  <Rise delay={delay} style={{ fontFamily: fonts.body, fontSize: 20, letterSpacing: '.16em', textTransform: 'uppercase', color: colors.accent, fontWeight: 600 }}>{children}</Rise>
);

export const H1: React.FC<{ children: React.ReactNode; delay?: number; size?: number; style?: React.CSSProperties }> = ({ children, delay = 0, size = 88, style }) => (
  <Rise delay={delay} style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: size, lineHeight: 0.98, letterSpacing: '-.03em', color: colors.fg, ...style }}>{children}</Rise>
);

export const Serif: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ fontFamily: fonts.serif, fontStyle: 'italic', fontWeight: 400, color: colors.accent, letterSpacing: 0, ...style }}>{children}</span>
);

export const Typewriter: React.FC<{ text: string; start: number; cps?: number; style?: React.CSSProperties; caret?: boolean }> = ({ text, start, cps = 24, style, caret = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chars = Math.max(0, Math.floor(((frame - start) / fps) * cps));
  const shown = text.slice(0, chars);
  const blink = Math.floor(frame / 15) % 2 === 0;
  return (
    <span style={style}>
      {shown}
      {caret ? <span style={{ display: 'inline-block', width: 3, height: '1em', background: colors.accent, verticalAlign: '-0.15em', marginLeft: 3, opacity: blink || chars < text.length ? 1 : 0 }} /> : null}
    </span>
  );
};

export const Tag: React.FC<{ children: React.ReactNode; color?: string; bg?: string }> = ({ children, color = colors.accent, bg = colors.accentSoft }) => (
  <span style={{ fontFamily: fonts.mono, fontSize: 18, letterSpacing: '.1em', textTransform: 'uppercase', color, background: bg, padding: '6px 12px', borderRadius: 8, fontWeight: 600 }}>{children}</span>
);

export const Code: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <pre style={{ margin: 0, background: colors.code, color: colors.codeMuted, borderRadius: 16, padding: '22px 26px', fontFamily: fonts.mono, fontSize: 22, lineHeight: 1.55, whiteSpace: 'pre', ...style }}>{children}</pre>
);
