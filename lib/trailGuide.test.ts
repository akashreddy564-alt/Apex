import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { freshGuide, guideView, stepGuide, type GuideEvent, type GuideRoute, type GuideState } from './trailGuide.ts';
import { pointAlong, trailLine, type LonLat } from './trailLine.ts';

const LAT = 36.5;
const LON = -118.2;
const M_LAT = 1 / 111_195;
const M_LON = M_LAT / Math.cos((LAT * Math.PI) / 180);
/** Metres east and north of a corner, as a point. */
const xy = (x: number, y: number): LonLat => [LON + x * M_LON, LAT + y * M_LAT];

const route = (path: LonLat[], over: Partial<GuideRoute> = {}): GuideRoute => ({
  trailId: 't', name: 'Test Trail', path, profile: [], loop: false, stops: [], ...over,
});

class Walk {
  state: GuideState = freshGuide();
  t = 1_000;
  events: Exclude<GuideEvent, null>[] = [];
  readonly route: GuideRoute;
  constructor(route: GuideRoute) {
    this.route = route;
  }
  at(p: LonLat, accuracy = 6, seconds = 8) {
    this.t += seconds * 1000;
    const out = stepGuide(this.state, this.route, { longitude: p[0], latitude: p[1], accuracy, timestamp: this.t });
    this.state = out.state;
    if (out.event) this.events.push(out.event);
    return this;
  }
  /** Along the line in 10 m steps, `side` metres off it. */
  along(from: number, to: number, side = 0) {
    const line = trailLine(this.route.path)!;
    const dir = Math.sign(to - from);
    for (let m = from; (to - m) * dir >= 0; m += 10 * dir) {
      const p = pointAlong(line, m);
      this.at([p[0], p[1] + side * M_LAT]);
    }
    return this;
  }
  get view() {
    return guideView(this.route, this.state);
  }
}

const straight = route([xy(0, 0), xy(3000, 0)], {
  profile: [{ distance_m: 0, elevation_m: 1000 }, { distance_m: 1500, elevation_m: 1300 }, { distance_m: 2000, elevation_m: 1250 }, { distance_m: 3000, elevation_m: 1500 }],
  stops: [{ name: 'Lake', atM: 1500 }],
});
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

describe('distance left', () => {
  it('counts down to the end, with the next stop and the climb still ahead', () => {
    const { view } = new Walk(straight).along(0, 1000);
    assert.equal(view.left?.label, 'To the end of the trail');
    near(view.left!.distanceM, 2000, 5);
    near(view.left!.climbM!, 100 + 250, 3);
    assert.equal(view.next?.name, 'Lake');
    near(view.next!.distanceM, 500, 5);
    near(view.next!.climbM!, 100, 3);
  });

  it('names the summit a trail ends on, once', () => {
    const walk = new Walk(route([xy(0, 0), xy(3000, 0)], { stops: [{ name: 'Test Peak', atM: 2990 }] })).along(0, 500);
    assert.equal(walk.view.left?.label, 'To Test Peak');
    assert.equal(walk.view.next, null);
  });

  it('turns round with you on an out and back', () => {
    const { view } = new Walk(straight).along(0, 2000).along(2000, 1000);
    assert.equal(view.left?.label, 'Back to the start');
    near(view.left!.distanceM, 1000, 5);
    near(view.left!.climbM!, 0, 1);
    assert.equal(view.next, null);
  });

  it('works from the far end too', () => {
    const { view } = new Walk(straight).along(3000, 2500);
    assert.equal(view.left?.label, 'To the end of the trail');
    near(view.left!.distanceM, 2500, 5);
  });

  it('stays on your leg of a tight switchback', () => {
    // Two 400 m legs, 30 m apart.
    const walk = new Walk(route([xy(0, 0), xy(400, 0), xy(400, 30), xy(0, 30)])).along(0, 200);
    // GPS drifts most of the way to the other leg.
    walk.at(xy(210, 18), 20).at(xy(220, 19), 20);
    near(walk.state.alongM, 220, 25);
    assert.deepEqual(walk.events, []);
  });

  it('goes all the way round a loop, past where the line joins', () => {
    const loop = route([xy(0, 0), xy(500, 0), xy(500, 500), xy(0, 500), xy(0, 0)], { loop: true });
    const walk = new Walk(loop).along(1500, 2000).along(0, 500);
    assert.equal(walk.view.left?.label, 'Back to where you started');
    near(walk.view.left!.distanceM, 1000, 25);
    const other = new Walk(loop).along(500, 0).along(1990, 1500);
    near(other.view.left!.distanceM, 1000, 25);
  });

  it('says nothing until it knows which way you are walking', () => {
    assert.equal(new Walk(straight).along(1000, 1030).view.left, null);
  });
});

describe('leaving the trail', () => {
  it('warns once, says which way back, and notices you return', () => {
    const walk = new Walk(straight).along(0, 500);
    for (let y = 20; y <= 200; y += 10) walk.at(xy(500, y));
    assert.deepEqual(walk.events, ['left']);
    assert.equal(walk.view.off?.toward, 'south');
    near(walk.view.off!.distanceM, 200, 5);
    assert.equal(walk.view.left, null);
    for (let y = 200; y >= 0; y -= 10) walk.at(xy(500, y));
    assert.deepEqual(walk.events, ['left', 'returned']);
    // Leaving again is a new departure.
    for (let y = 20; y <= 200; y += 10) walk.at(xy(500, y));
    assert.deepEqual(walk.events, ['left', 'returned', 'left']);
  });

  it('stays quiet in the parking lot, before you reach the trail', () => {
    const walk = new Walk(straight);
    for (let x = -400; x < -60; x += 10) walk.at(xy(x, 100));
    assert.deepEqual(walk.events, []);
    assert.equal(walk.view.status, 'waiting');
  });

  it('ignores one bad fix, poor GPS, and a trail drawn a little off', () => {
    const walk = new Walk(straight).along(0, 300, 30);
    walk.at(xy(310, 150)).at(xy(320, 10));
    for (let i = 0; i < 10; i++) walk.at(xy(330 + i * 5, 65), 30);
    for (let i = 0; i < 10; i++) walk.at(xy(380 + i * 5, 300), 80);
    assert.deepEqual(walk.events, []);
  });

  it('stays quiet at the car, at a viewpoint past the end, and on the path in to a loop', () => {
    const wait = (walk: Walk, x: number, y: number) => {
      for (let i = 0; i < 15; i++) walk.at(xy(x, y), 8);
      return walk;
    };
    const home = new Walk(straight).along(0, 3000).along(3000, 0);
    for (let x = 0; x >= -100; x -= 10) home.at(xy(x, 0));
    assert.deepEqual(wait(home, -100, 0).events, []);

    const view = new Walk(straight).along(0, 3000);
    for (let x = 3000; x <= 3150; x += 10) view.at(xy(x, 0));
    assert.deepEqual(wait(view, 3150, 0).events, []);

    // Joined partway round, by a path from the parking lot.
    const loop = new Walk(route([xy(0, 0), xy(800, 0), xy(800, 800), xy(0, 800), xy(0, 0)], { loop: true })).along(400, 800);
    loop.along(800, 3200).along(0, 400);
    for (let y = 0; y >= -120; y -= 10) loop.at(xy(400, y));
    assert.deepEqual(wait(loop, 400, -120).events, []);
  });

  it('still warns when you wander far from the end', () => {
    const walk = new Walk(straight).along(0, 3000);
    for (let x = 3000; x <= 3600; x += 10) walk.at(xy(x, 0));
    assert.deepEqual(walk.events, ['left']);
  });

  it('never gives the all-clear just for being near the trailhead', () => {
    const walk = new Walk(straight).along(0, 600);
    for (let y = 10; y <= 150; y += 10) walk.at(xy(600, y));
    for (let x = 600; x >= 100; x -= 10) walk.at(xy(x, 150));
    for (let i = 0; i < 15; i++) walk.at(xy(100, 150));
    assert.deepEqual(walk.events, ['left']);
    assert.notEqual(walk.view.offTrail, null);
    walk.at(xy(100, 5)).at(xy(100, 5)).at(xy(100, 5)).at(xy(100, 5));
    assert.deepEqual(walk.events, ['left', 'returned']);
  });

  it('gives a canyon’s bouncing GPS longer before it warns', () => {
    const walk = new Walk(straight).along(0, 300);
    // 90 m off by a phone claiming 20 m: likely the GPS, unless it lasts.
    for (let i = 0; i < 4; i++) walk.at(xy(300, 90), 20);
    assert.deepEqual(walk.events, []);
    for (let i = 0; i < 4; i++) walk.at(xy(300, 90), 20);
    assert.deepEqual(walk.events, ['left']);
  });

  it('points the way to the trail until you reach it', () => {
    const walk = new Walk(straight).at(xy(200, 300));
    assert.equal(walk.view.toTrail?.toward, 'south');
    near(walk.view.toTrail!.distanceM, 300, 5);
    walk.along(200, 300);
    assert.equal(walk.view.toTrail, null);
  });

  it('needs time as well as fixes, so a burst cannot set it off', () => {
    const walk = new Walk(straight).along(0, 300);
    for (let i = 0; i < 5; i++) walk.at(xy(300, 100), 6, 2);
    assert.deepEqual(walk.events, []);
  });

  it('does not count fixes from before a long pause', () => {
    const walk = new Walk(straight).along(0, 300).at(xy(300, 100)).at(xy(300, 100));
    walk.at(xy(300, 100), 6, 3600);
    assert.deepEqual(walk.events, []);
  });

  it('counts a cut across a switchback as still on the trail', () => {
    const walk = new Walk(route([xy(0, 0), xy(400, 0), xy(400, 100), xy(0, 100)])).along(0, 200);
    for (let y = 0; y <= 100; y += 10) walk.at(xy(200, y));
    for (let x = 200; x >= 100; x -= 10) walk.at(xy(x, 100));
    assert.deepEqual(walk.events, []);
    near(walk.state.alongM, 800, 30);
  });
});

describe('odd input', () => {
  it('ignores late fixes and a trail with no line', () => {
    const walk = new Walk(straight).along(0, 300);
    const before = walk.state;
    assert.equal(stepGuide(before, straight, { longitude: LON, latitude: LAT, accuracy: 5, timestamp: 1 }).state, before);
    const state = freshGuide();
    assert.equal(stepGuide(state, route([]), { longitude: LON, latitude: LAT, accuracy: 5, timestamp: 1 }).state, state);
  });
});
