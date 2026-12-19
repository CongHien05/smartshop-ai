declare module 'node:test' {
  const test: (name: string, fn: () => void | Promise<void>) => void;
  export default test;
}

declare module 'node:assert/strict' {
  const assert: {
    ok: (value: unknown, message?: string) => void;
    equal: (actual: unknown, expected: unknown, message?: string) => void;
    notEqual: (actual: unknown, expected: unknown, message?: string) => void;
    deepEqual: (actual: unknown, expected: unknown, message?: string) => void;
    notDeepEqual: (actual: unknown, expected: unknown, message?: string) => void;
  };
  export default assert;
}

declare module 'node:fs' {
  const fs: {
    existsSync: (p: string) => boolean;
    readFileSync: ((p: string) => { toString: (encoding?: string) => string }) &
      ((p: string, encoding: 'utf8') => string);
  };
  export default fs;
}

declare module 'node:path' {
  const path: {
    resolve: (...paths: string[]) => string;
    join: (...paths: string[]) => string;
  };
  export default path;
}
