import type { GitStatus } from '../publicTypes';

type StatusMap = ReadonlyMap<string, GitStatus>;

// Bound the cost of copying pending replacements. Repeated edits to the same
// path use a single slot, and lookups never walk a chain of older states.
const MAX_OVERRIDES = 128;

// Only existing keys can be replaced here, so key order and size never change.
// Rows can read individual statuses without cloning the full map.
export class GitStatusOverrides implements StatusMap {
  #base: StatusMap;
  readonly #updates: Map<string, GitStatus>;

  constructor(previous: StatusMap, path: string, status: GitStatus) {
    if (previous instanceof GitStatusOverrides) {
      this.#base = previous.#base;
      this.#updates = new Map(previous.#updates);
    } else {
      this.#base = previous;
      this.#updates = new Map();
    }
    if (this.#updates.has(path) && this.#base.get(path) === status) {
      this.#updates.delete(path);
    } else {
      this.#updates.set(path, status);
    }
    if (this.#updates.size >= MAX_OVERRIDES) {
      this.#materialize();
    }
  }

  get size(): number {
    return this.#base.size;
  }

  get(path: string): GitStatus | undefined {
    return this.#updates.get(path) ?? this.#base.get(path);
  }

  has(path: string): boolean {
    return this.#base.has(path);
  }

  // A batch needs its own writable copy, including all pending replacements.
  copy(): Map<string, GitStatus> {
    const result = new Map(this.#base);
    for (const [path, status] of this.#updates) {
      result.set(path, status);
    }
    return result;
  }

  #materialize(): StatusMap {
    if (this.#updates.size > 0) {
      this.#base = this.copy();
      this.#updates.clear();
    }
    return this.#base;
  }

  keys(): MapIterator<string> {
    return this.#base.keys();
  }

  values(): MapIterator<GitStatus> {
    return this.#materialize().values();
  }

  entries(): MapIterator<[string, GitStatus]> {
    return this.#materialize().entries();
  }

  [Symbol.iterator](): MapIterator<[string, GitStatus]> {
    return this.entries();
  }

  forEach(
    callback: (status: GitStatus, path: string, map: StatusMap) => void,
    thisArg?: unknown
  ): void {
    for (const [path, status] of this) {
      callback.call(thisArg, status, path, this);
    }
  }
}
