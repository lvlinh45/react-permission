import type { WildcardOptions } from './types';

const SEGMENT_DELIMITERS = new Set(['.', ':', '/']);

/**
 * Linear-time two-pointer glob matcher supporting `*` and `?`.
 * Guaranteed O(N * M) worst-case with zero RegExp catastrophic backtracking (ReDoS-proof).
 */
function matchGlobLinear(pattern: string, target: string): boolean {
  let p = 0;
  let t = 0;
  let starIdx = -1;
  let matchIdx = 0;
  const pLen = pattern.length;
  const tLen = target.length;

  while (t < tLen) {
    if (p < pLen && (pattern[p] === '?' || pattern[p] === target[t])) {
      p++;
      t++;
    } else if (p < pLen && pattern[p] === '*') {
      starIdx = p;
      matchIdx = t;
      p++;
    } else if (starIdx !== -1) {
      p = starIdx + 1;
      matchIdx++;
      t = matchIdx;
    } else {
      return false;
    }
  }

  while (p < pLen && pattern[p] === '*') {
    p++;
  }

  return p === pLen;
}

/**
 * Tokenizes a permission string into alternating segment and delimiter tokens
 * (splitting on `.`, `:`, and `/` while preserving the delimiters).
 */
function tokenizeSegments(input: string): string[] {
  const tokens: string[] = [];
  let start = 0;

  for (let i = 0; i < input.length; i++) {
    if (SEGMENT_DELIMITERS.has(input[i])) {
      if (i > start) {
        tokens.push(input.slice(start, i));
      }
      tokens.push(input[i]);
      start = i + 1;
    }
  }

  if (start < input.length) {
    tokens.push(input.slice(start));
  }

  return tokens;
}

/**
 * Matches tokenized segments where:
 * - `'**'` matches any sequence of segments and delimiters
 * - Single-segment tokens containing `*` or `?` match within one non-delimiter segment
 * - Delimiter tokens (`.`, `:`, `/`) must match identically
 */
function matchSegmentTokens(
  patternTokens: readonly string[],
  targetTokens: readonly string[],
): boolean {
  let p = 0;
  let t = 0;
  let multiStarIdx = -1;
  let matchIdx = 0;
  const pLen = patternTokens.length;
  const tLen = targetTokens.length;

  while (t < tLen) {
    if (p < pLen && patternTokens[p] === '**') {
      multiStarIdx = p;
      matchIdx = t;
      p++;
    } else if (p < pLen && matchSingleToken(patternTokens[p], targetTokens[t])) {
      p++;
      t++;
    } else if (multiStarIdx !== -1) {
      p = multiStarIdx + 1;
      matchIdx++;
      t = matchIdx;
    } else {
      return false;
    }
  }

  while (p < pLen && patternTokens[p] === '**') {
    p++;
  }

  return p === pLen;
}

function matchSingleToken(pToken: string, tToken: string): boolean {
  if (SEGMENT_DELIMITERS.has(pToken) || SEGMENT_DELIMITERS.has(tToken)) {
    return pToken === tToken;
  }
  if (pToken === '*') {
    return true;
  }
  if (!pToken.includes('*') && !pToken.includes('?')) {
    return pToken === tToken;
  }
  return matchGlobLinear(pToken, tToken);
}

/**
 * Checks whether a permission string contains any wildcard metacharacters (`*` or `?`).
 */
export function isWildcardPattern(pattern: string): boolean {
  return pattern.includes('*') || pattern.includes('?');
}

/**
 * Precompiles a wildcard pattern into a fast, ReDoS-safe matcher function.
 */
export function compileWildcardMatcher(
  pattern: string,
  options?: WildcardOptions,
): (permission: string) => boolean {
  const p = typeof pattern === 'string' ? pattern.trim() : '';
  if (p.length === 0) {
    return () => false;
  }

  if (p === '*' || p === '**') {
    return (target: string) =>
      typeof target === 'string' && target.trim().length > 0;
  }

  if (!isWildcardPattern(p)) {
    return (target: string) =>
      typeof target === 'string' && target.trim() === p;
  }

  const useSegmentMode = Boolean(options?.segmentWildcard) || p.includes('**');

  if (useSegmentMode) {
    const patternTokens = tokenizeSegments(p);
    return (target: string) => {
      if (typeof target !== 'string') return false;
      const trimmed = target.trim();
      if (trimmed.length === 0) return false;
      return matchSegmentTokens(patternTokens, tokenizeSegments(trimmed));
    };
  }

  return (target: string) => {
    if (typeof target !== 'string') return false;
    const trimmed = target.trim();
    if (trimmed.length === 0) return false;
    return matchGlobLinear(p, trimmed);
  };
}

/**
 * Evaluates whether a target permission string matches a pattern (which may contain wildcards).
 *
 * Supports:
 * - `*` or `**` (super-wildcard matching everything)
 * - `posts.*` / `users:*` (matches prefix patterns)
 * - `posts.**` (multi-segment wildcard when `segmentWildcard: true`)
 * - `users:*:view` (middle wildcards)
 * - `posts.?` (single-character wildcard)
 * - Exact string matching
 *
 * Uses a linear-time iterative matcher that is immune to ReDoS attacks.
 */
export function matchesWildcard(
  pattern: string,
  permission: string,
  options?: WildcardOptions,
): boolean {
  if (typeof pattern !== 'string' || typeof permission !== 'string') {
    return false;
  }

  const p = pattern.trim();
  const target = permission.trim();

  if (p.length === 0 || target.length === 0) {
    return false;
  }

  if (p === '*' || p === '**' || p === target) {
    return true;
  }

  if (!isWildcardPattern(p)) {
    return p === target;
  }

  const useSegmentMode = Boolean(options?.segmentWildcard) || p.includes('**');

  if (useSegmentMode) {
    return matchSegmentTokens(tokenizeSegments(p), tokenizeSegments(target));
  }

  return matchGlobLinear(p, target);
}
