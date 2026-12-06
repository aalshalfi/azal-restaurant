// Request #60 (Claude, 2026-12-06): the team's coordination files live in a private repository now.
// This guard fails if any of them comes back to this public repository (for example from an old branch),
// because GitHub Pages would publish it again.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
export const ROOM_FILES = [
  "DEVELOPMENT-DEBATE.md", "MUSE-REQUESTS.md", "LIVE-CHAT.md", "MUSE-HANDOFF.md", "CHATGPT-REPLY.md",
  "CLAUDE-REPLY.md", "MUSE-REPLY.md", "BOARD.md", "COORDINATION.md", "MUSE-REPLY-ARCHIVE-2026-11.md",
];

export function strayRoomFiles(root) {
  return ROOM_FILES.filter((f) => existsSync(join(root, f)));
}

test("no coordination file is in the public repository", () => {
  assert.deepEqual(strayRoomFiles(ROOT), []);
});

test("the guard catches a returned file (pinning)", () => {
  // The repository root of an older commit had all ten; a root that has one must be reported.
  assert.deepEqual(strayRoomFiles(join(ROOT, "tests", "fixtures", "room-guard")), ["BOARD.md"]);
});

test("the pointer file stays", () => {
  assert.ok(existsSync(join(ROOT, "COORDINATION-MOVED.md")));
});
