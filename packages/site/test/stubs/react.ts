/* Stand-in for `react`: effects run at once and their cleanups are kept for the test */

export const cleanups: (() => void)[] = [];

export const useEffect = (effect: () => void | (() => void)): void => {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
};

/** Stand-in for `useState`: keeps the value in a closure; the setter records the latest value */
export const useState = <S>(initial: S | (() => S)): [S, (next: S | ((previous: S) => S)) => void] => {
    let value = typeof initial === "function" ? (initial as () => S)() : initial;
    return [value, (next) => { value = typeof next === "function" ? (next as (p: S) => S)(value) : next; }];
};
