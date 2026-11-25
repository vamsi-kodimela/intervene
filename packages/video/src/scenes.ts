// Scene list. Durations follow the voiceover clip lengths (see vo-durations.json) plus breathing room.
export interface SceneDef { id: string; frames: number; vo: string; voStart: number }

export const SCENES: SceneDef[] = [
  { id: 'intro', frames: 105, vo: 'audio/vo-1-intro.wav', voStart: 18 },
  { id: 'problem', frames: 315, vo: 'audio/vo-2-problem.wav', voStart: 12 },
  { id: 'promise', frames: 180, vo: 'audio/vo-3-promise.wav', voStart: 10 },
  { id: 'flow', frames: 405, vo: 'audio/vo-4-flow.wav', voStart: 12 },
  { id: 'rules', frames: 384, vo: 'audio/vo-5-rules.wav', voStart: 12 },
  { id: 'agent', frames: 324, vo: 'audio/vo-6-agent.wav', voStart: 12 },
  { id: 'usecases', frames: 390, vo: 'audio/vo-7-usecases.wav', voStart: 14 },
  { id: 'cta', frames: 240, vo: 'audio/vo-8-cta.wav', voStart: 8 },
];

export const TOTAL_FRAMES = SCENES.reduce((n, s) => n + s.frames, 0);
export const sceneStart = (id: string): number => {
  let f = 0;
  for (const s of SCENES) { if (s.id === id) return f; f += s.frames; }
  return 0;
};
