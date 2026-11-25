import React from 'react';
import { AbsoluteFill } from 'remotion';
import { colors, fonts, PAD } from '../theme';
import { Code, Eyebrow, H1, Rise, Tag } from '../ui';

const CARDS = [
  { tag: 'mock', title: 'Answer it yourself', code: <>
    <b style={{ color: colors.codeFg }}>GET /api/orders</b> → <i style={{ color: '#34d399', fontStyle: 'normal' }}>200</i>{'\n'}{'{ '}<u style={{ color: '#a5aaff', textDecoration: 'none' }}>"orders"</u>: [] {'}'}</> },
  { tag: 'modify', title: 'Patch the real response', code: <>
    <b style={{ color: colors.codeFg }}>GET /api/me</b> → real, then{'\n'}<i style={{ color: '#34d399', fontStyle: 'normal' }}>set</i> plan "enterprise"</> },
  { tag: 'sequence', title: 'Nth call, Nth answer', code: <>
    #1 pending{'\n'}#2 pending{'\n'}#3 <i style={{ color: '#34d399', fontStyle: 'normal' }}>captured</i></> },
  { tag: 'collection', title: 'A whole fake resource', code: <>
    GET  → list{'\n'}POST → <i style={{ color: '#34d399', fontStyle: 'normal' }}>201</i> stored{'\n'}DELETE /:id → 204</> },
];

export const Rules: React.FC = () => (
  <AbsoluteFill style={{ background: colors.bg }}>
    <div style={{ position: 'absolute', left: PAD, top: 120, display: 'grid', gap: 22 }}>
      <Eyebrow>Rules</Eyebrow>
      <H1 size={76}>Four kinds of rule. <span style={{ color: colors.accent }}>No code.</span></H1>
    </div>
    <div style={{ position: 'absolute', left: PAD, right: PAD, top: 390, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 28 }}>
      {CARDS.map((c, i) => (
        <Rise key={c.tag} delay={40 + i * 55} distance={50} style={{ border: `1px solid ${colors.line}`, borderRadius: 24, padding: 30, display: 'grid', gap: 18, alignContent: 'start', background: colors.bg }}>
          <div><Tag>{c.tag}</Tag></div>
          <div style={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 34, letterSpacing: '-.02em', color: colors.fg }}>{c.title}</div>
          <Code style={{ fontSize: 20 }}>{c.code}</Code>
        </Rise>
      ))}
    </div>
    <Rise delay={290} style={{ position: 'absolute', left: PAD, bottom: 110, fontFamily: fonts.body, fontSize: 30, color: colors.muted }}>
      Group them into scenarios. Flip "Empty state" or "Acme demo" with one switch.
    </Rise>
  </AbsoluteFill>
);
