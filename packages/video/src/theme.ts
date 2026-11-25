import { loadFont as loadBricolage } from '@remotion/google-fonts/BricolageGrotesque';
import { loadFont as loadInstrument } from '@remotion/google-fonts/InstrumentSerif';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadMono } from '@remotion/google-fonts/JetBrainsMono';

const bricolage = loadBricolage('normal', { weights: ['700', '800'], subsets: ['latin'] });
const instrument = loadInstrument('italic', { weights: ['400'], subsets: ['latin'] });
const inter = loadInter('normal', { weights: ['400', '500', '600'], subsets: ['latin'] });
const mono = loadMono('normal', { weights: ['400', '500', '600'], subsets: ['latin'] });

export const fonts = {
  display: `${bricolage.fontFamily}, Inter, system-ui, sans-serif`,
  serif: `${instrument.fontFamily}, Georgia, serif`,
  body: `${inter.fontFamily}, system-ui, sans-serif`,
  mono: `${mono.fontFamily}, ui-monospace, monospace`,
};

export const colors = {
  bg: '#ffffff',
  bg2: '#f7f7f9',
  fg: '#111318',
  muted: '#5b6070',
  faint: '#8a8f9e',
  line: '#e6e7ec',
  line2: '#d4d6de',
  accent: '#4f46e5',
  accentSoft: '#eef0ff',
  ok: '#0f7a5a',
  warn: '#a15c07',
  bad: '#c0264b',
  code: '#111318',
  codeFg: '#e8e9ee',
  codeMuted: '#9ba0b0',
};

export const W = 1920;
export const H = 1080;
export const FPS = 30;
export const PAD = 140;
