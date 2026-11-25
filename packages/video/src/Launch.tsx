import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { SCENES, TOTAL_FRAMES } from './scenes';
import { colors } from './theme';
import { Intro } from './scenes/Intro';
import { Problem } from './scenes/Problem';
import { Promise as PromiseScene } from './scenes/Promise';
import { Flow } from './scenes/Flow';
import { Rules } from './scenes/Rules';
import { Agent } from './scenes/Agent';
import { UseCases } from './scenes/UseCases';
import { Cta } from './scenes/Cta';

const COMPONENTS: Record<string, React.FC> = { intro: Intro, problem: Problem, promise: PromiseScene, flow: Flow, rules: Rules, agent: Agent, usecases: UseCases, cta: Cta };

const Fade: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 10, frames - 14, frames - 2], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

export const Launch: React.FC = () => {
  let at = 0;
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <Audio src={staticFile('audio/music.mp3')} volume={(f) => interpolate(f, [0, 40, TOTAL_FRAMES - 90, TOTAL_FRAMES - 5], [0, 0.16, 0.16, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
      {SCENES.map((s) => {
        const C = COMPONENTS[s.id];
        const from = at; at += s.frames;
        return (
          <Sequence key={s.id} from={from} durationInFrames={s.frames} name={s.id}>
            <Fade frames={s.frames}><C /></Fade>
            <Sequence from={s.voStart} name={`vo-${s.id}`}><Audio src={staticFile(s.vo)} volume={1} /></Sequence>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
