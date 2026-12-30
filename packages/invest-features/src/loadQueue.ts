/** The time after which a list or user read fails, so a hung request cannot hold the loads after it. */
export const LOAD_TIMEOUT_MS = 30_000;

type Load<T> = {
  key: string;
  isStarted: boolean;
  answer?: Promise<T>;
  ended: Promise<void>;
};

/**
 * Runs the loads of one resource one at a time, so an older answer can never replace a newer one.
 *
 * A load that is asked for during another one starts after it, because the running answer can be
 * from before the change that the caller wants to see. Calls with the same key that wait share
 * one load, so many calls during a load add only one request.
 */
export const createLoadQueue = <T>() => {
  let last: Load<T> | null = null;

  const request = (key: string, load: () => Promise<T>): Promise<T> => {
    if (last?.answer && !last.isStarted && last.key === key) return last.answer;

    const previous = last;
    let end!: () => void;
    const entry: Load<T> = {
      key,
      isStarted: !previous,
      ended: new Promise((resolve) => { end = resolve; }),
    };
    last = entry;
    const start = async () => {
      entry.isStarted = true;
      try {
        return await load();
      } finally {
        if (last === entry) last = null;
        end();
      }
    };
    entry.answer = previous ? previous.ended.then(start) : start();
    return entry.answer;
  };

  return {
    request,
    isLoading: () => last !== null,
    /** Lets the next load start at once. Loads that already wait still run, so they must check their session. */
    reset: () => { last = null; },
  };
};
