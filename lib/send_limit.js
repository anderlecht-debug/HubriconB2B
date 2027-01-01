/**
 * How long one message may take to go out. Each is marked as sent before it goes and unmarked if it fails, so one that hangs
 * must fail by itself: left hanging, it would stay marked when the pass ends, and nobody would ever get it.
 */
export const SEND_MS = 15000;
export const sendLimit = () => AbortSignal.timeout(SEND_MS);
