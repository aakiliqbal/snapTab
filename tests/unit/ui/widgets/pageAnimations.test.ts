import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createWheelPageSwipeController } from "../../../../src/ui/widgets/shortcut-grid/pageAnimations";

describe("createWheelPageSwipeController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("commits exactly one page across a decaying macOS inertia tail and ignores tiny lift-off bounces", () => {
    const ctrl = createWheelPageSwipeController();
    let progress = 0;
    const commits: Array<{ target: number; direction: 1 | -1 }> = [];

    const send = (delta: number, dtMs = 16) => {
      vi.advanceTimersByTime(dtMs);
      ctrl.handle(
        delta,
        300,
        () => progress,
        (v) => { progress = v; },
        (target, direction) => { commits.push({ target, direction }); }
      );
    };

    // Single flick up/right with long monotonic inertia tail
    for (const d of [50, 48, 45, 40, 34, 28, 22, 16, 12, 8, 5, 3, 1, -2, -1]) {
      send(d);
    }
    vi.advanceTimersByTime(200);

    expect(commits).toEqual([{ target: 1, direction: 1 }]);
    ctrl.dispose();
  });

  it("advances cleanly on rapid consecutive same-direction flicks (including ramping starts)", () => {
    const ctrl = createWheelPageSwipeController();
    let progress = 0;
    const commits: number[] = [];

    const send = (delta: number, dtMs = 16) => {
      vi.advanceTimersByTime(dtMs);
      ctrl.handle(
        delta,
        280,
        () => progress,
        (v) => { progress = v; },
        (target) => {
          commits.push(target);
          progress = target;
        }
      );
    };

    // Flick 1 (0 -> 1)
    send(60, 200);
    send(55);
    send(40);
    send(14);
    send(6);
    expect(commits).toEqual([1]);

    // Flick 2 ramps right over the decaying tail inside <140ms (1 -> 2)
    send(18, 20);
    send(42, 16);
    send(60, 16);
    send(55, 16);
    expect(commits).toEqual([1, 2]);

    // Flick 3 after short pause (2 -> 3)
    send(65, 150);
    send(60, 16);
    send(45, 16);
    expect(commits).toEqual([1, 2, 3]);
    ctrl.dispose();
  });

  it("responds immediately to a strong direction reversal", () => {
    const ctrl = createWheelPageSwipeController();
    let progress = 0;
    const commits: number[] = [];

    const send = (delta: number, dtMs = 16) => {
      vi.advanceTimersByTime(dtMs);
      ctrl.handle(
        delta,
        280,
        () => progress,
        (v) => { progress = v; },
        (target) => {
          commits.push(target);
          progress = target;
        }
      );
    };

    send(75, 200);
    send(70);
    expect(commits).toEqual([1]);

    send(-75, 24);
    send(-70, 16);
    expect(commits).toEqual([1, 0]);
    ctrl.dispose();
  });
});
