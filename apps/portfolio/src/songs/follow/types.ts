// All indices are zero-based. Times are eighth notes from the start of
// the corresponding playback passage, including pickups. Each printed
// chord gets its own time, independent of the first sung word of the line.
export type LineCue = [section: number, line: number, start: number, ...chords: number[]];
export type FollowMap = Record<string, LineCue[][]>;
