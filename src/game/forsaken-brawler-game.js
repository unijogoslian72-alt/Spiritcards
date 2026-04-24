import { ABILITY_MAX_CD, BUTTONS, MAP_H, MAP_W, TREES, VIEW_H, VIEW_W } from './config/constants.js';
import { clamp, dist, rand, worldToScreen } from '../core/utils.js';

export class ForsakenBrawlerGame {
  constructor(ctx, input, characterDef) {
    this.ctx = ctx;
    this.input = input;
    this.characterDef = characterDef;

    this.decor = Array.from({ length: 220 }, () => ({
      x: rand(10, MAP_W - 10),
      y: rand(10, MAP_H - 10),
      t: Math.random() > 0.5 ? 'leaf' : 'stone',
      s: rand(1.5, 3.5),
    }));

    const save = JSON.parse(localStorage.getItem('forsaken_brawler_save') || '{}');
    this.bestWave = save.bestWave || 1;
    this.bestComboSaved = save.bestCombo || 0;

    this.camera = { x: 0, y: 0 };
    this.player = this.makePlayer();
    this.enemies = [];
    this.enemyProjectiles = [];
    this.playerProjectiles = [];
    this.damageTexts = [];
    this.particles = [];

    this.timePlayed = 0;
    this.wave = 1;
    this.survivalLeft = 0;
    this.spawnQueue = [];
    this.waveClearTimer = 0;
    this.gameState = 'start';
    this.shake = 0;
    this.damageFlash = 0;
    this.lockPulse = 0;
  }

  makePlayer() {
    return {
      x: 540,
      y: 620,
      r: 14,
      speed: 90,
      hp: 100,
      maxHp: 100,
      facing: 0,
      invuln: 0,
      cd: { punch: 0, relentless: 0, creator: 0, overcome: 0 },
      lockedTargetId: null,
      combo: 0,
      comboTimer: 0,
      comboPopup: 0,
      bestCombo: 0,
      alive: true,
    };
  }

  saveProgress() {
    this.bestWave = Math.max(this.bestWave, this.wave);
    this.bestComboSaved = Math.max(this.bestComboSaved, this.player.bestCombo);
    localStorage.setItem('forsaken_brawler_save', JSON.stringify({ bestWave: this.bestWave, bestCombo: this.bestComboSaved }));
  }

  startRun() {
    this.player = this.makePlayer();
    this.enemies = [];
    this.enemyProjectiles = [];
    this.playerProjectiles = [];
    this.damageTexts = [];
    this.particles = [];
    this.timePlayed = 0;
    this.wave = 1;
    this.waveClearTimer = 0;
    this.shake = 0;
    this.damageFlash = 0;
    this.queueWave();
    this.gameState = 'playing';
  }

  queueWave() {
    const mix = ['hat', 'hat', 'hat', 'hat', 'hat', 'hat', 'eye', 'eye', 'eye', 'eye', 'proj', 'proj', 'proj', 'healer'];
    mix.push(['hat', 'eye', 'proj'][Math.floor(rand(0, 3))]);
    this.survivalLeft = mix.length;
    this.spawnQueue = mix.map((t, i) => ({ t, at: i * 1.5 }));
    this.waveStartTime = this.timePlayed;
  }

  spawnEnemy(type) {
    const padding = 120;
    const edge = Math.floor(rand(0, 4));
    let x;
    let y;
    if (edge === 0) {
      x = rand(-padding, -30);
      y = rand(-padding, MAP_H + padding);
    } else if (edge === 1) {
      x = rand(MAP_W + 30, MAP_W + padding);
      y = rand(-padding, MAP_H + padding);
    } else if (edge === 2) {
      x = rand(-padding, MAP_W + padding);
      y = rand(-padding, -30);
    } else {
      x = rand(-padding, MAP_W + padding);
      y = rand(MAP_H + 30, MAP_H + padding);
    }

    const scaleHp = 1 + (this.wave - 1) * 0.1;
    const scaleSpeed = 1 + (this.wave - 1) * 0.05;
    const base = {
      hat: { hp: 60, speed: 55, dmg: 8, atkCd: 1.2, range: 35 },
      eye: { hp: 45, speed: 70, dmg: 12, atkCd: 0.9, range: 30 },
      proj: { hp: 40, speed: 40, dmg: 10, atkCd: 2.0, range: 180 },
      healer: { hp: 80, speed: 58, dmg: 0, atkCd: 3.0, range: 120 },
    }[type];

    this.enemies.push({
      id: Math.random().toString(36).slice(2),
      type,
      x,
      y,
      r: 14,
      hp: Math.round(base.hp * scaleHp),
      maxHp: Math.round(base.hp * scaleHp),
      speed: base.speed * scaleSpeed,
      dmg: base.dmg,
      atkCd: base.atkCd,
      range: base.range,
      atkTimer: rand(0, 0.6),
      facing: 0,
      alive: true,
    });
  }

  playerMultiplier() {
    return Math.min(8, 1 + this.player.combo * 0.1);
  }

  getLockedTarget() {
    if (!this.player.lockedTargetId) return null;
    return this.enemies.find((e) => e.id === this.player.lockedTargetId && e.alive && e.type !== 'healer') || null;
  }

  cycleTarget() {
    const alive = this.enemies.filter((e) => e.alive && e.type !== 'healer');
    if (!alive.length) {
      this.player.lockedTargetId = null;
      return;
    }
    alive.sort((a, b) => dist(a, this.player) - dist(b, this.player));
    if (!this.player.lockedTargetId) {
      this.player.lockedTargetId = alive[0].id;
      return;
    }
    const idx = alive.findIndex((e) => e.id === this.player.lockedTargetId);
    this.player.lockedTargetId = alive[(idx + 1) % alive.length].id;
  }

  attackDir() {
    const lock = this.getLockedTarget();
    if (lock) {
      const dx = lock.x - this.player.x;
      const dy = lock.y - this.player.y;
      const m = Math.hypot(dx, dy) || 1;
      return { x: dx / m, y: dy / m };
    }
    const j = this.input.normalized();
    if (j.m > 0) return { x: j.x, y: j.y };
    return { x: Math.cos(this.player.facing), y: Math.sin(this.player.facing) };
  }

  dealDamage(target, amount, srcX, srcY, knock = 0) {
    if (!target.alive) return;
    target.hp -= amount;
    this.damageTexts.push({ x: target.x, y: target.y - 16, t: 0.8, val: Math.round(amount) });

    for (let i = 0; i < 4; i += 1) {
      this.particles.push({ x: srcX, y: srcY, vx: rand(-55, 55), vy: rand(-55, 55), t: 0.3 });
    }

    if (knock) {
      const dx = target.x - srcX;
      const dy = target.y - srcY;
      const m = Math.hypot(dx, dy) || 1;
      target.x += (dx / m) * knock;
      target.y += (dy / m) * knock;
    }

    if (target !== this.player) {
      this.player.combo += 1;
      this.player.comboTimer = 2;
      this.player.comboPopup = 1.5;
      this.player.bestCombo = Math.max(this.player.bestCombo, this.player.combo);
    }

    if (target.hp <= 0) {
      target.alive = false;
      if (target !== this.player) {
        this.survivalLeft = Math.max(0, this.survivalLeft - 1);
        for (let i = 0; i < 16; i += 1) {
          this.particles.push({ x: target.x, y: target.y, vx: rand(-120, 120), vy: rand(-120, 120), t: 0.6, dead: true });
        }
      }
    }
  }

  punch() {
    if (this.player.cd.punch > 0) return;
    this.player.cd.punch = 0.3;
    const d = this.attackDir();
    this.player.facing = Math.atan2(d.y, d.x);

    this.enemies.forEach((e) => {
      if (!e.alive || e.type === 'healer') return;
      const to = { x: e.x - this.player.x, y: e.y - this.player.y };
      const m = Math.hypot(to.x, to.y);
      if (m > 46) return;
      const dot = (to.x / (m || 1)) * d.x + (to.y / (m || 1)) * d.y;
      if (dot > 0.35) this.dealDamage(e, 10 * this.playerMultiplier(), e.x, e.y, 40);
    });
  }

  relentless() {
    if (this.player.cd.relentless > 0) return;
    this.player.cd.relentless = 0.8;
    for (let i = 0; i < 4; i += 1) {
      setTimeout(() => {
        if (this.gameState !== 'playing') return;
        const d = this.attackDir();
        this.enemies.forEach((e) => {
          if (!e.alive || e.type === 'healer') return;
          const to = { x: e.x - this.player.x, y: e.y - this.player.y };
          const m = Math.hypot(to.x, to.y);
          if (m > 54) return;
          const dot = (to.x / (m || 1)) * d.x + (to.y / (m || 1)) * d.y;
          if (dot > 0.2) this.dealDamage(e, 6 * this.playerMultiplier(), e.x, e.y, 20);
        });
      }, i * 100);
    }
  }

  useCreator() {
    if (this.player.cd.creator > 0) return;
    this.player.cd.creator = 1.6;
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI * 2 * i) / 6;
      this.playerProjectiles.push({
        x: this.player.x,
        y: this.player.y,
        vx: Math.cos(a) * 220,
        vy: Math.sin(a) * 220,
        t: 2.5,
        dmg: 15,
      });
    }
  }

  overcome() {
    if (this.player.cd.overcome > 0) return;
    const j = this.input.normalized();
    let dx = Math.cos(this.player.facing);
    let dy = Math.sin(this.player.facing);
    if (j.m > 0) {
      dx = j.x;
      dy = j.y;
    }
    this.player.x += dx * 80;
    this.player.y += dy * 80;
    this.player.invuln = 0.3;
    this.player.cd.overcome = 0.6;
    this.clampEntity(this.player);
  }

  clampEntity(entity) {
    entity.x = clamp(entity.x, entity.r, MAP_W - entity.r);
    entity.y = clamp(entity.y, entity.r, MAP_H - entity.r);

    for (const tree of TREES) {
      const dx = entity.x - tree.x;
      const dy = entity.y - tree.y;
      const m = Math.hypot(dx, dy);
      const min = entity.r + tree.r;
      if (m < min) {
        const nx = dx / (m || 1);
        const ny = dy / (m || 1);
        entity.x = tree.x + nx * min;
        entity.y = tree.y + ny * min;
      }
    }
  }

  onButton(key) {
    if (this.gameState !== 'playing') return;

    if (key === 'target') this.cycleTarget();
    else if (key === 'creator') this.useCreator();
    else if (key === 'overcome') this.overcome();
    else if (key === 'relentless') this.relentless();
    else if (key === 'punch') this.punch();
  }

  canTapStart() {
    if (this.gameState !== 'start') return false;
    this.startRun();
    return true;
  }

  canTapRestart() {
    if (this.gameState !== 'gameover') return false;
    this.saveProgress();
    this.startRun();
    return true;
  }

  update(dt) {
    if (this.gameState !== 'playing' && this.gameState !== 'waveclear') return;

    this.timePlayed += dt;

    if (this.gameState === 'playing') {
      if (this.spawnQueue.length) {
        this.spawnQueue = this.spawnQueue.filter((s) => {
          if (this.timePlayed - this.waveStartTime >= s.at) {
            this.spawnEnemy(s.t);
            return false;
          }
          return true;
        });
      }

      const j = this.input.normalized();
      this.player.x += j.x * this.player.speed * j.m * dt;
      this.player.y += j.y * this.player.speed * j.m * dt;
      if (j.m > 0.03) this.player.facing = Math.atan2(j.y, j.x);

      const lock = this.getLockedTarget();
      if (lock) this.player.facing = Math.atan2(lock.y - this.player.y, lock.x - this.player.x);

      Object.keys(this.player.cd).forEach((k) => {
        this.player.cd[k] = Math.max(0, this.player.cd[k] - dt);
      });
      this.player.invuln = Math.max(0, this.player.invuln - dt);

      this.player.comboTimer -= dt;
      if (this.player.comboTimer <= 0) this.player.combo = 0;
      this.player.comboPopup = Math.max(0, this.player.comboPopup - dt);

      this.clampEntity(this.player);

      this.updateEnemies(dt);
      this.updateProjectiles(dt);

      if (this.player.hp <= 0) {
        this.gameState = 'gameover';
        this.saveProgress();
      }

      if (this.survivalLeft <= 0 && this.enemies.every((e) => !e.alive)) {
        this.gameState = 'waveclear';
        this.waveClearTimer = 2;
      }
    }

    if (this.gameState === 'waveclear') {
      this.waveClearTimer -= dt;
      if (this.waveClearTimer <= 0) {
        this.wave += 1;
        this.player.hp = this.player.maxHp;
        this.enemies = [];
        this.enemyProjectiles = [];
        this.playerProjectiles = [];
        this.queueWave();
        this.gameState = 'playing';
      }
    }

    this.shake = Math.max(0, this.shake - dt);
    this.damageTexts.forEach((d) => {
      d.y -= 24 * dt;
      d.t -= dt;
    });
    this.damageTexts = this.damageTexts.filter((d) => d.t > 0);

    this.particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.t -= dt;
      p.vx *= 0.9;
      p.vy *= 0.9;
    });
    this.particles = this.particles.filter((p) => p.t > 0);
    this.damageFlash = Math.max(0, this.damageFlash - dt);
    this.lockPulse += dt * 4.2;
  }

  updateEnemies(dt) {
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      e.atkTimer -= dt;
      const dToPlayer = dist(e, this.player);

      if (e.type === 'healer') {
        const ideal = 120;
        if (dToPlayer > ideal + 15) {
          const dx = this.player.x - e.x;
          const dy = this.player.y - e.y;
          const m = Math.hypot(dx, dy) || 1;
          e.x += (dx / m) * e.speed * dt;
          e.y += (dy / m) * e.speed * dt;
        }
        if (e.atkTimer <= 0 && this.player.hp < 70) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
          e.atkTimer = 3;
          this.damageTexts.push({ x: this.player.x, y: this.player.y - 25, t: 0.8, val: '+5' });
          const ally = this.enemies.find((unit) => unit.alive && unit.type !== 'healer' && dist(unit, e) < 120 && unit.hp < unit.maxHp);
          if (ally) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 6);
            this.damageTexts.push({ x: ally.x, y: ally.y - 22, t: 0.8, val: '+6' });
          }
        }
      } else if (e.type === 'proj') {
        if (dToPlayer > 160) {
          const dx = this.player.x - e.x;
          const dy = this.player.y - e.y;
          const m = Math.hypot(dx, dy) || 1;
          e.x += (dx / m) * e.speed * dt;
          e.y += (dy / m) * e.speed * dt;
        } else if (dToPlayer < 120) {
          const dx = e.x - this.player.x;
          const dy = e.y - this.player.y;
          const m = Math.hypot(dx, dy) || 1;
          e.x += (dx / m) * e.speed * dt;
          e.y += (dy / m) * e.speed * dt;
        }

        if (e.atkTimer <= 0) {
          const dx = this.player.x - e.x;
          const dy = this.player.y - e.y;
          const m = Math.hypot(dx, dy) || 1;
          this.enemyProjectiles.push({ x: e.x, y: e.y, vx: (dx / m) * 180, vy: (dy / m) * 180, t: 4, dmg: e.dmg });
          e.atkTimer = e.atkCd;
        }
      } else {
        const dx = this.player.x - e.x;
        const dy = this.player.y - e.y;
        const m = Math.hypot(dx, dy) || 1;
        e.x += (dx / m) * e.speed * dt;
        e.y += (dy / m) * e.speed * dt;

        if (dToPlayer <= e.range && e.atkTimer <= 0) {
          if (this.player.invuln <= 0) {
            this.dealDamage(this.player, e.dmg, this.player.x, this.player.y, 26);
            this.shake = 0.2;
            this.damageFlash = 0.22;
            this.player.combo = 0;
            this.player.comboTimer = 0;
          }
          e.atkTimer = e.atkCd;
        }
      }

      e.facing = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      this.clampEntity(e);
    });
  }

  updateProjectiles(dt) {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i -= 1) {
      const p = this.enemyProjectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.t -= dt;

      if (dist(p, this.player) < this.player.r + 5) {
        if (this.player.invuln <= 0) {
          this.dealDamage(this.player, p.dmg, this.player.x, this.player.y, 18);
          this.shake = 0.2;
          this.damageFlash = 0.22;
          this.player.combo = 0;
          this.player.comboTimer = 0;
        }
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      if (p.t <= 0 || p.x < 0 || p.y < 0 || p.x > MAP_W || p.y > MAP_H) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }
      if (TREES.some((tree) => Math.hypot(p.x - tree.x, p.y - tree.y) < tree.r + 4)) {
        this.enemyProjectiles.splice(i, 1);
      }
    }

    for (let i = this.playerProjectiles.length - 1; i >= 0; i -= 1) {
      const p = this.playerProjectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.t -= dt;

      for (const e of this.enemies) {
        if (!e.alive || e.type === 'healer') continue;
        if (dist(p, e) < e.r + 5) {
          this.dealDamage(e, p.dmg * this.playerMultiplier(), e.x, e.y, 16);
          p.t = 0;
          break;
        }
      }

      if (p.t <= 0 || p.x < 0 || p.y < 0 || p.x > MAP_W || p.y > MAP_H) {
        this.playerProjectiles.splice(i, 1);
        continue;
      }
      if (TREES.some((tree) => Math.hypot(p.x - tree.x, p.y - tree.y) < tree.r + 3)) {
        this.playerProjectiles.splice(i, 1);
      }
    }
  }

  render() {
    const ctx = this.ctx;

    const jx = (Math.random() - 0.5) * 16 * this.shake;
    const jy = (Math.random() - 0.5) * 16 * this.shake;

    const targetCamX = clamp(this.player.x - VIEW_W / 2, 0, MAP_W - VIEW_W);
    const targetCamY = clamp(this.player.y - VIEW_H / 2, 0, MAP_H - VIEW_H);
    this.camera.x += (targetCamX - this.camera.x) * 0.1;
    this.camera.y += (targetCamY - this.camera.y) * 0.1;

    const cam = { x: this.camera.x - jx, y: this.camera.y - jy };

    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    if (this.gameState === 'start') {
      this.renderStart();
      return;
    }

    this.renderMap(cam);
    this.renderProjectiles(cam);

    const lock = this.getLockedTarget();
    if (lock) {
      const p = worldToScreen(lock.x, lock.y, cam);
      ctx.strokeStyle = '#ffef5a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, lock.r + 8 + Math.sin(this.lockPulse) * 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.enemies.filter((e) => e.alive).forEach((e) => this.renderEntity(e, cam));
    this.renderEntity(this.player, cam);

    this.renderParticles(cam);
    this.renderDamageTexts(cam);
    this.renderHUD();
    this.renderControls();
    this.renderPostFx();

    if (this.gameState === 'waveclear') {
      ctx.fillStyle = '#0009';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 42px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('WAVE CLEAR', VIEW_W / 2, VIEW_H / 2);
    }

    if (this.gameState === 'gameover') {
      ctx.fillStyle = '#8b0000aa';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px Arial';
      ctx.fillText('GAME OVER', VIEW_W / 2, VIEW_H / 2 - 30);
      ctx.font = '18px Arial';
      ctx.fillText(`Waves survived: ${this.wave}`, VIEW_W / 2, VIEW_H / 2 + 8);
      ctx.fillText('TAP TO RESTART', VIEW_W / 2, VIEW_H / 2 + 44);
      ctx.font = '14px Arial';
      ctx.fillText('Novo Jogo', VIEW_W / 2, VIEW_H / 2 + 70);
    }
  }

  renderStart() {
    const ctx = this.ctx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 36px Arial';
    ctx.fillText('FORSAKEN', VIEW_W / 2, VIEW_H / 2 - 70);
    ctx.fillText('BRAWLER', VIEW_W / 2, VIEW_H / 2 - 28);
    ctx.font = '16px Arial';
    const alpha = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillText('TAP TO START', VIEW_W / 2, VIEW_H / 2 + 28);
    ctx.fillStyle = '#aaa';
    ctx.font = '13px Arial';
    ctx.fillText(`Best Wave: ${this.bestWave} | Best Combo: ${this.bestComboSaved}`, VIEW_W / 2, VIEW_H / 2 + 60);
    ctx.fillText(`Character: ${this.characterDef.name}`, VIEW_W / 2, VIEW_H / 2 + 82);
  }

  renderMap(cam) {
    const ctx = this.ctx;
    const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    bg.addColorStop(0, '#2a6b30');
    bg.addColorStop(1, '#1b4e22');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const blue = worldToScreen(0, 0, cam);
    ctx.fillStyle = '#537b9f';
    ctx.fillRect(blue.x, blue.y, 300, 300);
    ctx.strokeStyle = '#6e93b6';
    ctx.strokeRect(blue.x, blue.y, 300, 300);

    const dirt = worldToScreen(0, 500, cam);
    ctx.fillStyle = '#b89165';
    ctx.fillRect(dirt.x, dirt.y, MAP_W, 160);
    ctx.strokeStyle = '#d4b188';
    ctx.strokeRect(dirt.x, dirt.y, MAP_W, 160);

    this.decor.forEach((d) => {
      const p = worldToScreen(d.x, d.y, cam);
      if (p.x < -6 || p.y < -6 || p.x > VIEW_W + 6 || p.y > VIEW_H + 6) return;
      ctx.fillStyle = d.t === 'leaf' ? '#2e7c34' : '#888';
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.s, 0, Math.PI * 2);
      ctx.fill();
    });

    TREES.forEach((tree) => {
      const p = worldToScreen(tree.x, tree.y, cam);
      ctx.fillStyle = '#6b3f24';
      ctx.fillRect(p.x - 5, p.y - 4, 10, 18);
      ctx.fillStyle = '#184d22';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 9, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0000002e';
      ctx.beginPath();
      ctx.ellipse(p.x + 2, p.y + tree.r * 0.75, tree.r * 0.9, tree.r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  renderEntity(e, cam) {
    const ctx = this.ctx;
    const p = worldToScreen(e.x, e.y, cam);

    ctx.fillStyle = '#00000050';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(e.facing || 0);

    if (e === this.player) this.characterDef.draw(ctx);
    else if (e.type === 'hat') {
      ctx.fillStyle = '#d6b48d';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(-10, -16, 20, 6);
      ctx.fillRect(-6, -22, 12, 7);
    } else if (e.type === 'eye') {
      ctx.fillStyle = '#4a1e1e';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f7b4b4';
      ctx.beginPath();
      ctx.ellipse(0, 1, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#630000';
      ctx.beginPath();
      ctx.arc(2, 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'proj') {
      ctx.fillStyle = '#888';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ddd';
      ctx.beginPath();
      ctx.arc(0, -1, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'healer') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d00';
      ctx.fillRect(-2, -6, 4, 12);
      ctx.fillRect(-6, -2, 12, 4);
    }
    ctx.restore();

    ctx.fillStyle = '#000a';
    ctx.fillRect(p.x - 24, p.y - 30, 48, 6);
    ctx.fillStyle = '#5cff6a';
    ctx.fillRect(p.x - 24, p.y - 30, 48 * clamp(e.hp / e.maxHp, 0, 1), 6);
    ctx.fillStyle = '#fff';
    ctx.font = '10px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`HP:${Math.max(0, Math.round(e.hp))}/${e.maxHp}`, p.x, p.y - 34);
  }

  renderProjectiles(cam) {
    const ctx = this.ctx;
    ctx.fillStyle = '#fff';
    this.enemyProjectiles.forEach((p) => {
      const s = worldToScreen(p.x, p.y, cam);
      ctx.shadowColor = '#ffffff88';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    ctx.fillStyle = '#acd5ff';
    this.playerProjectiles.forEach((p) => {
      const s = worldToScreen(p.x, p.y, cam);
      ctx.shadowColor = '#9cc8ff99';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  renderParticles(cam) {
    const ctx = this.ctx;
    this.particles.forEach((p) => {
      const s = worldToScreen(p.x, p.y, cam);
      ctx.fillStyle = p.dead ? `rgba(255,80,80,${p.t})` : `rgba(255,30,30,${p.t / 0.3})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.dead ? 2.6 : 2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  renderDamageTexts(cam) {
    const ctx = this.ctx;
    this.damageTexts.forEach((d) => {
      const s = worldToScreen(d.x, d.y, cam);
      ctx.fillStyle = `rgba(255,255,255,${clamp(d.t / 0.8, 0, 1)})`;
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`${d.val}`, s.x, s.y);
    });
  }

  renderHUD() {
    const ctx = this.ctx;

    ctx.fillStyle = '#52ff52';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(`Survival left: ${this.survivalLeft}`, 12, 24);

    ctx.fillStyle = '#b8b8b8';
    ctx.font = '12px Arial';
    ctx.fillText('Visible Hitboxes Off', 12, 42);

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 72, 8, 144, 28, 12);
    ctx.fill();

    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.font = '14px Arial';
    ctx.fillText(`Testing time: ${this.timePlayed.toFixed(1)}`, VIEW_W / 2, 27);

    if (this.player.combo > 0 && this.player.comboPopup > 0) {
      const px = VIEW_W / 2;
      const py = VIEW_H / 2 - 80;
      ctx.fillStyle = `rgba(0,0,0,${0.35 * (this.player.comboPopup / 1.5)})`;
      ctx.beginPath();
      ctx.roundRect(px - 90, py - 12, 180, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px Arial';
      ctx.fillText(`• Combo! ${this.player.combo} : ${this.playerMultiplier().toFixed(1)} •`, px, py + 6);
    }
  }

  renderControls() {
    const ctx = this.ctx;

    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff66';
    ctx.beginPath();
    ctx.arc(this.input.joystick.baseX, this.input.joystick.baseY, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9';
    ctx.beginPath();
    ctx.arc(this.input.joystick.baseX + this.input.joystick.x, this.input.joystick.baseY + this.input.joystick.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    Object.values(BUTTONS).forEach((b) => {
      ctx.fillStyle = `${b.color}cc`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px Arial';
      const lines = b.label.split('\n');
      lines.forEach((line, i) => {
        ctx.fillText(line, b.x, b.y + (i - (lines.length - 1) / 2) * 12 + 4);
      });

      const cooldownKey = this.buttonToCooldownKey(b.label);
      if (cooldownKey) {
        const maxCd = ABILITY_MAX_CD[cooldownKey];
        const currentCd = this.player.cd[cooldownKey];
        const ratio = maxCd > 0 ? clamp(currentCd / maxCd, 0, 1) : 0;
        if (ratio > 0) {
          ctx.fillStyle = '#0008';
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
          ctx.closePath();
          ctx.fill();
        }
      }
    });
  }

  buttonToCooldownKey(label) {
    if (label.includes('Punch')) return 'punch';
    if (label.includes('Relentless')) return 'relentless';
    if (label.includes('Use')) return 'creator';
    if (label.includes('Overcome')) return 'overcome';
    return null;
  }

  renderPostFx() {
    const ctx = this.ctx;
    if (this.damageFlash > 0) {
      ctx.fillStyle = `rgba(200,10,10,${this.damageFlash * 0.26})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.15, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.74);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
