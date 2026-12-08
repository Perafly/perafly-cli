/* Stand-in for `react`: effects run at once and their cleanups are kept for the test */

export const cleanups: (() => void)[] = [];

export const useEffect = (effect: () => void | (() => void)): void => {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
};
