import { LIGHTNING_PEAK, LIGHTNING_PERIOD } from '../scene-utils';

// The break and optical sizes belong to the line. Display and accessible
// text must stay in sync, including punctuation in the short closing lines.
export const headlines = [
  { lead: 'AI is replacing', end: 'entire industries', leadWidth: 0.47, width: 1, height: 1 },
  { lead: 'Traditional jobs', end: 'are disappearing', leadWidth: 0.506, width: 0.987, height: 0.99 },
  { lead: 'The wave', end: "doesn't wait", leadWidth: 0.338, width: 0.765, height: 1.08 },
  { lead: 'Millions of roles.', end: 'Automated.', leadWidth: 0.535, width: 0.677, height: 1.08 },
  { lead: 'Learn to', end: 'ride it.', leadWidth: 0.302, width: 0.5, height: 1.16 },
];

export type HeadlineState = number | 'transcript';

export const articleUrl = 'https://blog.turtleand.com/posts/built-to-adapt-ai/';
export const firstFrame = LIGHTNING_PEAK - 1.4;

// A negative index means a clean photograph. After Reset or Strike, wait
// for the next full bolt before starting the sequence. Pausing or changing
// tier never starts a new sequence.
export function headlineFrame(time: number, firstCycle = 0) {
  const cycle = Math.floor(time / LIGHTNING_PERIOD);
  const age = time - (cycle * LIGHTNING_PERIOD + LIGHTNING_PEAK);
  const index = cycle < firstCycle ? -1 : (cycle - firstCycle) % headlines.length;
  const readable = age >= -0.08 && age < 2.43;
  return { index, age, readable };
}
