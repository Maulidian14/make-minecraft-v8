// Local verification for HOLLOWFLIP: drives headless Chrome over the DevTools protocol, checks the
// game's rules through window.__hollowflip, and captures the screenshots from ?shot= scenes.
//   node tools/probe.mjs check
//   node tools/probe.mjs shots
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ORIGIN = 'http://127.0.0.1:8099';
const PORT = 9333;
const WIDTH = 1280;
const HEIGHT = 720;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function launchChrome() {
  const profile = join(process.cwd(), '.chrome-probe');
  rmSync(profile, { recursive: true, force: true });
  const child = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', () => {});
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return { child, info: await res.json() };
    } catch {
      // not up yet
    }
    await wait(100);
  }
  throw new Error('Chrome did not open its debugging port');
}

class Client {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.pending = new Map();
    this.nextId = 0;
    this.events = [];
    this.sessionId = null;
    this.logs = [];
  }

  ready() {
    return new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = (event) => reject(new Error(`socket error ${event.message ?? ''}`));
    });
  }

  send(method, params = {}) {
    const id = (this.nextId += 1);
    const message = { id, method, params };
    if (this.sessionId) message.sessionId = this.sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(message));
    });
  }

  listen() {
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const entry = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(`${message.error.message} (${message.error.code})`));
        else entry.resolve(message.result);
        return;
      }
      if (message.method === 'Runtime.exceptionThrown') {
        const detail = message.params.exceptionDetails;
        this.logs.push(`EXCEPTION ${detail.text} ${detail.exception?.description ?? ''}`);
      }
      if (message.method === 'Runtime.consoleAPICalled') {
        const text = message.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
        this.logs.push(`console.${message.params.type}: ${text}`);
      }
      if (message.method === 'Log.entryAdded') {
        this.logs.push(`log.${message.params.entry.level}: ${message.params.entry.text}`);
      }
    };
  }

  async attachToPage() {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    this.sessionId = sessionId;
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Log.enable');
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }

  async goto(url) {
    await this.send('Page.navigate', { url });
    await wait(300);
  }

  async waitFor(predicate, timeout = 25000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      try {
        if (await this.evaluate(predicate)) return true;
      } catch {
        // page still booting
      }
      await wait(120);
    }
    return false;
  }
}

const CHECK = `(() => {
  const api = window.__hollowflip;
  if (!api) return { error: 'no game handle' };
  const g = api.game;
  const out = {};
  const ctrl = (over = {}) => ({ forward: 0, strafe: 0, jump: false, sprint: false, dig: false, place: false, flip: false, slot: -1, wheel: 0, actions: 0, dx: 0, dy: 0, ...over });
  const run = (n, over) => { for (let i = 0; i < n; i += 1) g.step(1 / 60, ctrl(over)); };

  g.begin(4242);
  out.modeAfterBegin = g.run.mode;
  out.shardsInWorld = g.world.worldState.shards.length;
  run(90);
  const body = g.player.body;
  out.grounded = body.onGround;
  out.gravity = body.gravityDir;
  out.spawnY = Math.round(body.y * 100) / 100;

  // Mining straight down: the block under the feet.
  body.pitch = -1.45;
  g.updateAim();
  const aim = g.run.aim;
  out.aimAtFeet = aim ? { x: aim.x, y: aim.y, z: aim.z } : null;
  const before = g.run.dug;
  run(1, { dig: true });
  out.mined = g.run.dug > before;
  out.holeOpened = aim ? g.world.get(aim.x, aim.y, aim.z) === 0 : false;

  // Building: aim at the top face of the ground two blocks ahead and click.
  const yaw = g.player.body.yaw;
  const tx = Math.floor(g.player.body.x + 0.31 + Math.sin(yaw) * 2.4);
  const tz = Math.floor(g.player.body.z + 0.31 - Math.cos(yaw) * 2.4);
  const groundY = Math.round(g.player.body.y) - 1;
  const packed = g.run.pack[3];
  g.run.slot = 1;
  g.run.aim = { x: tx, y: groundY, z: tz, nx: 0, ny: 1, nz: 0 };
  g.build();
  out.placedCount = g.run.placed;
  out.stoneSpent = packed - g.run.pack[3];
  out.placedBlock = g.world.get(tx, groundY + 1, tz) === 3;

  // A block may not be placed where the explorer is standing.
  const insideX = Math.floor(g.player.body.x);
  const insideY = Math.floor(g.player.body.y);
  const insideZ = Math.floor(g.player.body.z);
  const beforeBlock = g.run.placed;
  g.run.aim = { x: insideX, y: insideY - 1, z: insideZ, nx: 0, ny: 1, nz: 0 };
  g.build();
  out.refusesInsideBody = g.run.placed === beforeBlock;

  // The twist: flux buys the fall upward, and the body lands on a solid face above it.
  g.run.flux = 100;
  const ok = g.flipGravity(false);
  out.flipAllowed = ok;
  out.inverted = g.player.body.gravityDir === 1 && g.run.inverted;
  out.riseVelocity = g.player.body.vy > 0;
  run(30);
  out.fluxDrains = g.run.flux < 100;

  // Flux spent: gravity lets go by itself.
  g.run.flux = 0.2;
  run(6);
  out.autoReverts = g.player.body.gravityDir === -1;

  // The void is fatal, and the run can restart.
  g.player.teleport(48, -40, 48);
  run(1);
  out.lostInVoid = g.run.mode === 'lost';
  g.begin(99);
  out.restart = g.run.mode === 'play' && g.run.shards === 0;

  // Every ceiling shard is really hanging under the ceiling island.
  const shards = g.world.worldState.shards;
  out.ceilingShards = shards.filter((s) => s.y > 36).length;
  out.floorShards = shards.filter((s) => s.y <= 36).length;

  // A mined shard scores, counts and restores flux.
  const shard = shards.find((s) => g.world.get(s.x, s.y, s.z) === 7);
  g.run.shards = 0;
  g.run.score = 0;
  g.run.flux = 40;
  if (shard) {
    g.run.aim = { ...shard, nx: 0, ny: 1, nz: 0 };
    g.mine();
  }
  out.shardScored = g.run.shards === 1 && g.run.score === 100;
  out.fluxRestored = g.run.flux === 62;
  out.shardBlocksLeft = g.world.worldState.shards.filter((s) => g.world.get(s.x, s.y, s.z) === 7).length;

  // Winning: the twelfth shard ends the run and pays a time bonus.
  g.begin(777);
  g.run.shards = 11;
  g.run.time = 60;
  g.run.score = 1500;
  const last = g.world.worldState.shards.find((s) => g.world.get(s.x, s.y, s.z) === 7);
  g.run.aim = { ...last, nx: 0, ny: 1, nz: 0 };
  g.mine();
  out.won = g.run.mode === 'won';
  out.winBonus = g.run.bonus;
  out.winScore = g.run.score;
  out.playerInsideBlock = g.player.blocked(g.player.body.x, g.player.body.y, g.player.body.z);
  return out;
})()`;

const SHOTS = [
  { name: '4-title.jpg', query: '?shot=title' },
  { name: '1-hollow.jpg', query: '?shot=world' },
  { name: '2-build.jpg', query: '?shot=build' },
  { name: '3-flip.jpg', query: '?shot=flip' },
];

async function main() {
  const mode = process.argv[2] ?? 'check';
  const { child, info } = await launchChrome();
  const client = new Client(info.webSocketDebuggerUrl);
  client.listen();
  await client.ready();
  await client.attachToPage();

  try {
    if (mode === 'check') {
      // A shot page never starts the play loop, so the checks below own the simulation.
      await client.goto(`${ORIGIN}/?shot=title`);
      const booted = await client.waitFor('Boolean(window.__hollowflip)');
      if (!booted) {
        console.log('logs:', JSON.stringify(client.logs, null, 2));
        throw new Error('the game never booted');
      }
      await wait(700);
      const result = await client.evaluate(CHECK);
      console.log(JSON.stringify(result, null, 2));
      const titleShot = await client.evaluate("Boolean(document.getElementById('screen-title')) && !document.getElementById('screen-title').classList.contains('hidden')");
      console.log('titleScreenVisible:', titleShot);
      console.log('logs:', JSON.stringify(client.logs.slice(0, 40), null, 2));
    } else if (mode === 'play') {
      await client.goto(`${ORIGIN}/`);
      await client.waitFor('Boolean(window.__hollowflip)');
      await wait(600);
      const before = await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        return { mode: g.run.mode, titleHidden: document.getElementById('screen-title').classList.contains('hidden') };
      })()`);
      console.log('before start:', before);
      await client.evaluate("document.getElementById('btn-start').click()");
      await wait(700);
      const started = await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        return {
          mode: g.run.mode,
          hudVisible: document.getElementById('hud').classList.contains('visible'),
          titleHidden: document.getElementById('screen-title').classList.contains('hidden'),
          shards: g.run.shards,
          x: g.player.body.x, z: g.player.body.z,
        };
      })()`);
      console.log('after start:', started);
      await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))");
      await wait(1500);
      await client.evaluate("window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))");
      const moved = await client.evaluate(`(() => {
        const b = window.__hollowflip.game.player.body;
        return { x: b.x, z: b.z };
      })()`);
      console.log('after walking:', moved, 'moved:', Math.hypot(moved.x - started.x, moved.z - started.z) > 0.2);
      await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))");
      await wait(120);
      await client.evaluate("window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))");
      await wait(400);
      const flipped = await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        return {
          gravity: g.player.body.gravityDir,
          bannerShown: !document.getElementById('banner').classList.contains('hidden'),
          fluxWidth: document.getElementById('flux-fill').style.width,
          vy: Math.round(g.player.body.vy * 100) / 100,
        };
      })()`);
      console.log('after E:', flipped);
      const jumped = await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        g.player.teleport(48, -30, 48);
        return { y: g.player.body.y, gravity: g.player.body.gravityDir, mode: g.run.mode };
      })()`);
      console.log('teleported into the void:', jumped);
      await wait(700);
      console.log('void after 700ms:', await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        return { y: Math.round(g.player.body.y * 10) / 10, mode: g.run.mode, flux: Math.round(g.run.flux) };
      })()`));
      const dead = await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        return {
          mode: g.run.mode,
          lostShown: !document.getElementById('screen-lost').classList.contains('hidden'),
          lostScore: document.getElementById('lost-score').textContent,
          hudHidden: !document.getElementById('hud').classList.contains('visible'),
        };
      })()`);
      console.log('after the void:', dead);
      await client.evaluate("document.getElementById('btn-lost-again').click()");
      await wait(700);
      const restarted = await client.evaluate(`(() => {
        const g = window.__hollowflip.game;
        return { mode: g.run.mode, shards: g.run.shards, score: g.run.score, lostShown: !document.getElementById('screen-lost').classList.contains('hidden') };
      })()`);
      console.log('after restart:', restarted);
      console.log('logs:', JSON.stringify(client.logs.slice(0, 20), null, 2));
    } else {
      mkdirSync('screenshots', { recursive: true });
      const shotBytes = [];
      await client.goto(`${ORIGIN}/`);
      await client.waitFor('Boolean(window.__hollowflip)');
      for (const shot of SHOTS) {
        await client.goto(`${ORIGIN}/${shot.query}`);
        const ready = await client.waitFor('Boolean(window.__shotReady)');
        if (!ready) throw new Error(`${shot.query} never became ready`);
        await wait(250);
        const { data } = await client.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
        const bytes = Buffer.from(data, 'base64');
        // The scorer refuses a screenshot over 256 KiB or one that is not a real JPEG: catch it here.
        if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new Error(`${shot.name} is not a JPEG`);
        if (bytes.length > 262144) throw new Error(`${shot.name} is ${bytes.length} bytes, over the 256 KiB cap`);
        writeFileSync(join('screenshots', shot.name), bytes);
        shotBytes.push(bytes.length);
        console.log(`${shot.name}: ${bytes.length} bytes`);
      }
      const total = shotBytes.reduce((sum, n) => sum + n, 0);
      console.log(`screenshots: ${shotBytes.length} files, ${total} bytes (${(total / 1024).toFixed(0)} KiB)`);
      console.log('logs:', JSON.stringify(client.logs.slice(0, 40), null, 2));
    }
  } finally {
    try {
      child.kill();
    } catch {
      // already gone
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
