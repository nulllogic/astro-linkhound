import type {IgnorePattern} from "./types.js";

export type Matcher = (values: string[], page: string) => boolean;

function escape(s: string): string {
  return s.replace(/[.+^${}()|[\]\\]/g, "\\$&");
}

/** `**` matches anything, `*` anything but `/`, `?` one character but `/`. */
export function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        re += ".*";
        i++;
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else {
      re += escape(c);
    }
  }
  return new RegExp(`^${re}$`);
}

export function createMatcher(patterns: IgnorePattern | IgnorePattern[] | undefined): Matcher {
  const list = patterns === undefined ? [] : Array.isArray(patterns) ? patterns : [patterns];
  if (list.length === 0) return () => false;

  const tests = list.map((p): ((value: string, page: string) => boolean) => {
    if (typeof p === "function") return (value, page) => p(value, {page});
    if (p instanceof RegExp) {
      // Drop the `g`/`y` flags: they make `test()` stateful
      const re = new RegExp(p.source, p.flags.replace(/[gy]/g, ""));
      return (value) => re.test(value);
    }
    const re = globToRegExp(p);
    return (value) => re.test(value);
  });

  return (values, page) => values.some((value) => tests.some((test) => test(value, page)));
}
