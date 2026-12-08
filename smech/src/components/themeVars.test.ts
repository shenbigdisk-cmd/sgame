import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guard against CSS custom properties that are used but never defined.
 *
 * `--chassis-accent` was referenced in sixteen rules and defined in none, so
 * every one of those declarations was invalid at computed-value time: buttons
 * lost their background but kept their dark text. It only showed on some
 * phones because the fallback differs per engine.
 */
const CSS_FILES = ['src/index.css', 'src/components/console.css', 'src/components/cockpit.css'];

/** Every component, because any of them may supply a custom property inline. */
const componentSources = (dir: string): string[] =>
  readdirSync(resolve(process.cwd(), dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return componentSources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

describe('theme variables', () => {
  it('defines every custom property that the stylesheets use', () => {
    const defined = new Set<string>();
    const used = new Map<string, string>();

    for (const file of CSS_FILES) {
      const css = readFileSync(resolve(process.cwd(), file), 'utf8');
      // definitions: `--name: value`
      for (const match of css.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) defined.add(match[1]);
      // usages *without* a fallback are the dangerous ones: `var(--x, red)`
      // still renders red when --x is missing, but bare `var(--x)` makes the
      // whole declaration invalid at computed-value time
      for (const match of css.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)\s*\)/g)) {
        if (!used.has(match[1])) used.set(match[1], file);
      }
    }
    // components may supply values through inline styles, either quoted
    // (`{'--x': v}`) or via a computed key (`{['--x']: v}`)
    for (const file of componentSources('src')) {
      const src = readFileSync(resolve(process.cwd(), file), 'utf8');
      // `{'--x': v}`, `{['--x']: v}` and `{['--x' as string]: v}`
      for (const hit of src.matchAll(/['"[\s]*(--[a-zA-Z0-9-]+)(?:['"\]]|['"]\s+as\s+string['"\]])?\s*:/g)) defined.add(hit[1]);
    }

    const missing = [...used.keys()].filter((name) => !defined.has(name)).sort();
    // `defined` above accepts inline injection, which is why this test alone
    // would have passed while --chassis-accent was missing: Menu supplies it
    // only for the console screen, not for the rules in index.css that run
    // before any component paints. The sharper check is the next test.
    expect(missing, `undefined custom properties used by ${used.get(missing[0] ?? '') ?? 'css'}`).toEqual([]);
  });

  /**
   * A property that a component injects is only safe *inside that component's
   * subtree*. Rules in index.css that style the pre-React shell (and any
   * element before the provider paints) must carry their own value.
   */
  it('keeps a real value for the shell-level properties index.css relies on', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    for (const name of ['--chassis-accent']) {
      expect(css, `${name} needs a value that does not depend on a component`).toMatch(
        new RegExp(`${name}\\s*:\\s*#`),
      );
    }
  });
});
