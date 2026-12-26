// Enemy AI: state machine, vision cone + LOS, hearing, multi-floor pathfinding, doors, hiding checks, dance device.
import * as THREE from 'three';
import { MODES, DEVICE, PLAYER } from './config.js';
import { PATROL_POINTS, HIDING_SPOTS, STAIRS, DOORS, levelY, roomAt } from './layout.js';
import { floorAt, moveCapsule, circleHits, floorLevel } from './physics.js';
import { segmentBlocked } from './nav.js';

const FOV_HALF = Math.cos(THREE.MathUtils.degToRad(40));
const BASE_RANGE = 8.5;          // sight range in the dark with no torch (was 11.5 — he spotted you across the house)
const MAX_RANGE = 12.5;          // hard cap, even with torch + running
const CHASE_MEMORY = 4.0;        // seconds he keeps hunting after losing sight of you
const CHASE_GIVEUP_RANGE = 7.0;  // lost sight AND you are this far away → he gives up after a moment
const CHASE_STAMINA = 13.0;      // longest single sprint before he drops to a fast walk to catch his breath
const CATCH_DIST = 0.95;

export class Enemy {
  constructor(game, assets) {
    this.game = game;
    this.group = new THREE.Group(); this.group.name = 'Enemy';
    this.modelYawOffset = 0;
    game.scene.add(this.group);
    this._bindCharacter(assets);
    this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.targetSpeed = 0;
    this.state = 'PATROL'; this.stateTime = 0; this.prevState = '';
    this.path = null; this.pathIndex = 0; this.goal = null; this.repathTimer = 0;
    this.listenTimer = 0; this.listenBaseYaw = 0; this.scanPhase = 0;
    this.searchTimer = 0; this.searchCenter = null; this.searchTarget = null;
    this.lastKnownPos = new THREE.Vector3(); this.hasLastKnown = false;
    this.seenHide = null; // { id, time }
    this.danceTimer = 0; this.grace = 0; this.graceMax = 0;
    this.hasLOS = false; this.distToPlayer = 99; this.lostTimer = 0; this.awareness = 0;
    this.chaseTimer = 0; this.chaseBest = 99; this._visionRange = BASE_RANGE;
    this.stuckTimer = 0; this.stuckCount = 0; this.stuckPos = new THREE.Vector3(); this.stuckCheck = 0;
    this.stepTimer = 0; this.stateLog = []; this.danceCount = 0; this.catchLock = false;
    this.followHold = 0; this.waitAfterSeenHide = 0;
    this.modeDef = MODES.easy;
    this.debugForceState = null;
  }

  // ------------------------------------------------------------- character model
  // Attach a character's model + clips (the original Boy at construction, or the Man when selected).
  // Swapping characters only touches the model, mixer and actions; AI state and position are untouched.
  _bindCharacter(assets) {
    if (this.mixer) { this.mixer.stopAllAction(); if (this.model) this.mixer.uncacheRoot(this.model); }
    if (this.model && this.model.parent) this.model.parent.remove(this.model);
    this.assets = assets;
    this.meta = assets.meta;
    this.model = assets.model;
    this.model.rotation.set(0, this.modelYawOffset, 0);
    this.group.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.walkAction = this.mixer.clipAction(assets.walkClip);
    this.danceAction = this.mixer.clipAction(assets.danceClip);
    this.walkAction.play(); this.danceAction.play();
    this.danceAction.weight = 0; this.walkAction.weight = 1;
    this.danceAction.timeScale = 1;
    this.walkAction.timeScale = 1;
    // Optional catch-kick clip (character 2). Driven manually only during the caught sequence.
    this.kickAction = assets.kickClip ? this.mixer.clipAction(assets.kickClip) : null;
    this.kickDuration = assets.kickClip ? assets.kickClip.duration : 0;
    if (this.kickAction) { this.kickAction.setLoop(THREE.LoopOnce, 1); this.kickAction.clampWhenFinished = true; }
    this.kicking = false;
    this.animMode = 'walk';
    this.modelScale = this.meta.scale || 1;
    this.baseWalkSpeed = (this.meta.walk.baseWalkSpeed || 1.14) * this.modelScale;
    this.blend = 0; // 0 walk, 1 dance
  }
  setCharacter(assets) {
    if (!assets || assets === this.assets) return;
    this._bindCharacter(assets);
  }

  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get eyePos() { return new THREE.Vector3(this.pos.x, this.pos.y + 1.6, this.pos.z); }
  get hasKick() { return !!this.kickAction; }
  isBlind() { return this.state === 'DANCE' || this.grace > 0; }

  reset(spawn, modeDef) {
    this.modeDef = modeDef;
    this.pos.set(spawn.x, spawn.y, spawn.z); this.yaw = spawn.yaw ?? 0;
    this.speed = 0; this.targetSpeed = 0;
    this.path = null; this.pathIndex = 0; this.goal = null; this.repathTimer = 0;
    this.seenHide = null; this.danceTimer = 0; this.grace = 0; this.catchLock = false;
    this.hasLastKnown = false; this.lostTimer = 0; this.awareness = 0; this.danceCount = 0;
    this.chaseTimer = 0; this.chaseBest = 99;
    this.blend = 0; this.animMode = 'walk'; this.danceAction.weight = 0; this.walkAction.weight = 1;
    this.kicking = false; if (this.kickAction) { this.kickAction.stop(); this.kickAction.weight = 0; }
    this.danceAction.stop(); this.walkAction.reset().play();
    this.group.position.copy(this.pos); this.group.rotation.y = this.yaw;
    this._setState('PATROL');
    this._pickPatrolTarget(true);
  }

  _setState(s) {
    if (this.state === s) return;
    this.prevState = this.state; this.state = s; this.stateTime = 0;
    this.stateLog.push({ t: +this.game.elapsed.toFixed(2), s, prev: this.prevState });
    if (this.stateLog.length > 60) this.stateLog.shift();
    if (this.game.ui && this.game.ui.onEnemyState) this.game.ui.onEnemyState(s);
  }

  // ------------------------------------------------------------- perception
  _checkVision(now) {
    const p = this.game.player;
    if (this.isBlind() || this.modeDef.neverCatch) return false;
    if (p.hiding) return false;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dy = p.pos.y - this.pos.y;
    const distXZ = Math.hypot(dx, dz);
    if (Math.abs(dy) > 2.6) return false;
    let range = BASE_RANGE;
    if (p.crouched) range *= 0.72;
    if (p.torchOn) range *= 1.15;
    if (p.moveSpeed > 3.0) range *= 1.12;
    range = Math.min(range, MAX_RANGE);
    this._visionRange = range;
    if (distXZ > range) return false;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const dot = (dx * fx + dz * fz) / (distXZ || 1);
    if (dot < FOV_HALF && distXZ > 1.5) return false;
    const eye = this.eyePos;
    const targetY = p.pos.y + (p.crouched ? 0.85 : 1.35);
    if (segmentBlocked(eye.x, eye.y, eye.z, p.pos.x, targetY, p.pos.z, this.game.getOccluders())) return false;
    return true;
  }

  hearNoise(noise) {
    if (this.isBlind()) return;
    if (this.modeDef.neverCatch) return; // tutorial follows regardless
    const dx = noise.x - this.pos.x, dz = noise.z - this.pos.z, dy = Math.abs(noise.y - this.pos.y);
    let radius = noise.radius;
    if (dy > 2.0) radius *= 0.78;       // muffled across floors
    const dist = Math.hypot(dx, dz) + dy * 0.4;
    if (dist > radius) return;
    if (this.state === 'CHASE') {
      if (!this.hasLOS) { this.lastKnownPos.set(noise.x, noise.y, noise.z); this.hasLastKnown = true; }
      return;
    }
    // React by investigating the noise.
    this.lastKnownPos.set(noise.x, noise.y, noise.z); this.hasLastKnown = true;
    this._setState('INVESTIGATE');
    this.goal = { x: noise.x, y: noise.y, z: noise.z };
    this._repath();
    if (this.game.ui) this.game.ui.onEnemyHeard(noise);
  }

  // ------------------------------------------------------------- pathing
  _repath(goalOverride = null) {
    const g = goalOverride || this.goal || this.lastKnownPos;
    if (!g) { this.path = null; return false; }
    const level = floorLevel(g.y);
    let p = this.game.nav.findPath(this.pos, g, { goalLevel: level });
    if (!p) p = this.game.nav.findPath(this.pos, g, {});
    if (!p) { this.path = null; return false; }
    this.path = p; this.pathIndex = 0;
    // skip a waypoint very close to current pos
    if (this.path.length > 1 && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < 0.22 && Math.abs(this.path[0].y - this.pos.y) < 0.6) this.pathIndex = 1;
    return true;
  }

  _pickPatrolTarget(initial = false) {
    const rng = this.game.rng;
    const p = this.game.player;
    const playerFloor = floorLevel(p.pos.y);
    const pool = PATROL_POINTS.filter((pt) => {
      if (this.goal && Math.hypot(pt.x - this.goal.x, pt.z - this.goal.z) < 2.5) return false;
      if (pt.floor === 'basement' && this.modeDef.id === 'tutorial' && initial) return true;
      return true;
    });
    for (let attempt = 0; attempt < 10; attempt++) {
      let pick;
      if (rng() < 0.45) { const same = pool.filter((pt) => pt.floor === playerFloor); pick = (same.length ? same : pool)[Math.floor(rng() * (same.length ? same.length : pool.length))]; }
      else pick = pool[Math.floor(rng() * pool.length)];
      const target = { x: pick.x, y: pick.y, z: pick.z };
      if (initial) {
        this.goal = target;
        if (this._repath()) return true;
      } else {
        // only travel if not too far (keeps patrol local & lively)
        const d = Math.hypot(target.x - this.pos.x, target.z - this.pos.z) + Math.abs(target.y - this.pos.y);
        if (d > 16 && attempt < 7) continue;
        this.goal = target;
        if (this._repath()) return true;
      }
    }
    // fallback nearest patrol point
    let best = PATROL_POINTS[0], bd = 1e9;
    for (const pt of PATROL_POINTS) { const d = Math.hypot(pt.x - this.pos.x, pt.y - this.pos.y, pt.z - this.pos.z); if (d < bd) { bd = d; best = pt; } }
    this.goal = { x: best.x, y: best.y, z: best.z };
    this._repath();
  }

  _openDoorsAhead() {
    const H = this.game.house;
    for (const d of DOORS) {
      if (d.kind === 'arch' || d.enemyBlocked) continue;
      const door = H.doors[d.id]; if (!door || door.open || door.locked) continue;
      if (Math.abs(this.pos.y - levelY(d.level)) > 1.7) continue;
      const dist = Math.hypot(this.pos.x - d.x, this.pos.z - d.z);
      if (dist < 1.5 + d.w * 0.5) this.game.enemyOpenDoor(d.id);
    }
  }

  // Move along current path. Returns true when arrived or no path.
  _followPath(dt, speed) {
    if (!this.path || this.pathIndex >= this.path.length) { this.targetSpeed = 0; return true; }
    const wp = this.path[this.pathIndex];
    let dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
    const distXZ = Math.hypot(dx, dz), dy = wp.y - this.pos.y;
    if (distXZ < 0.3 && Math.abs(dy) < 0.9) {
      this.pathIndex++;
      if (this.pathIndex >= this.path.length) { this.targetSpeed = 0; return true; }
      return false;
    }
    // If waypoint is on another floor and we're basically at the stair end, advance.
    if (distXZ < 0.12) { this.pathIndex++; return false; }
    const ux = dx / distXZ, uz = dz / distXZ;
    this._face(Math.atan2(ux, uz), dt, 9);
    this.targetSpeed = speed;
    const colliders = this.game.house.activeColliders;
    const step = speed * dt;
    const res = moveCapsule(this.pos, ux * step, uz * step, 1.78, 0.31, colliders, 0.55);
    const moved = Math.hypot(res.x - this.pos.x, res.z - this.pos.z);
    this.pos.x = res.x; this.pos.y = res.y; this.pos.z = res.z;
    if (moved < step * 0.25) {
      this.stuckTimer += dt;
      this._openDoorsAhead();
      if (this.stuckTimer > 0.55) {
        this.stuckCount++; this.stuckTimer = 0;
        // try sidestep: nudge sideways and repath
        const side = (this.stuckCount % 2 ? 1 : -1) * 0.35;
        const sx = -uz * side, sz = ux * side;
        const r2 = moveCapsule(this.pos, sx * 0.25, sz * 0.25, 1.78, 0.31, colliders, 0.55);
        this.pos.x = r2.x; this.pos.y = r2.y; this.pos.z = r2.z;
        this._repath();
        if (this.stuckCount >= 4) { this._stuckRecover(); }
      }
    } else { this.stuckTimer = 0; if (this.stuckCount > 0 && moved > step * 0.7) this.stuckCount = Math.max(0, this.stuckCount - dt * 0.5); }
    return false;
  }

  _stuckRecover() {
    this.stuckCount = 0;
    // choose nearest nav node and snap onto it (small, safe recovery), then repath.
    const n = this.game.nav.nearestNode(this.pos.x, this.pos.y, this.pos.z, { maxDist: 2.5, requireWalkable: false });
    if (n) { this.pos.set(n.x, n.y, n.z); }
    if (this.state === 'CHASE' || this.state === 'FOLLOW' || this.state === 'INVESTIGATE') this._repath();
    else this._pickPatrolTarget();
  }

  _face(targetYaw, dt, rate = 8) {
    let d = targetYaw - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * rate);
  }
  _facePos(x, z, dt, rate = 8) { this._face(Math.atan2(x - this.pos.x, z - this.pos.z), dt, rate); }

  // ------------------------------------------------------------- dance device
  startDance() {
    this._setState('DANCE');
    this.danceTimer = DEVICE.danceTime;
    this.grace = 0; this.seenHide = null; this.path = null; this.targetSpeed = 0; this.speed = 0;
    this.danceCount++;
    this._switchAnim('dance');
    return true;
  }
  _switchAnim(mode) { if (this.animMode !== mode) { this.animMode = mode; } }

  // ------------------------------------------------------------- kick (character 2 catch)
  // Plays the authored kick clip from the top, on its own, until stopKick()/reset().
  startKick() {
    if (!this.kickAction) return false;
    this.kicking = true; this.animMode = 'kick';
    this.blend = 0; this.speed = 0; this.targetSpeed = 0;
    this.walkAction.stop(); this.walkAction.weight = 0;
    this.danceAction.stop(); this.danceAction.weight = 0;
    this.kickAction.reset(); this.kickAction.weight = 1; this.kickAction.timeScale = 1; this.kickAction.play();
    return true;
  }
  // Advance the kick by dt (call with the same dt the frame uses). Returns the clip time.
  stepKick(dt, timeScale = 1) {
    if (!this.kickAction) return 0;
    this.kickAction.timeScale = timeScale;
    this.mixer.update(dt);
    return this.kickAction.time;
  }
  stopKick() {
    if (!this.kickAction || !this.kicking) return;
    this.kicking = false; this.animMode = 'walk';
    this.kickAction.stop(); this.kickAction.weight = 0;
    this.danceAction.stop(); this.danceAction.weight = 0;
    this.walkAction.reset(); this.walkAction.weight = 1; this.walkAction.play();
    this.blend = 0;
  }

  // ------------------------------------------------------------- main update
  update(dt) {
    if (this.kicking) return; // the catch kick owns the rig until stopKick()/reset()
    this.stateTime += dt; this.repathTimer -= dt;
    const p = this.game.player, mode = this.modeDef;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dy = p.pos.y - this.pos.y;
    this.distToPlayer = Math.hypot(dx, dz) + Math.abs(dy) * 0.5;

    if (this.grace > 0) this.grace = Math.max(0, this.grace - dt);
    if (this.state === 'DANCE') {
      this.danceTimer -= dt; this.targetSpeed = 0; this.speed = 0;
      // spin slowly? no - pure dance clip
      if (this.danceTimer <= 0) {
        this.danceTimer = 0; this.grace = DEVICE.safetyTime; this.graceMax = DEVICE.safetyTime;
        this._switchAnim('walk');
        this._setState('LISTEN'); this.listenTimer = DEVICE.safetyTime; this.listenBaseYaw = this.yaw; this.scanPhase = 0;
        if (this.game.onDanceEnd) this.game.onDanceEnd();
      }
      this._applyAnim(dt);
      return;
    }

    // ---- Perception
    // Seeing is not the same as being spotted: he has to notice you first. Close up (and in your torch
    // light) that takes a heartbeat; at the far edge of his sight it takes a clear moment or two, so you
    // can slip behind cover before he commits to a chase.
    const canSee = this._checkVision(this.game.elapsed);
    const tutorial = !!mode.neverCatch;
    this.hasLOS = canSee;
    if (canSee) {
      this.lastKnownPos.copy(p.pos); this.hasLastKnown = true;
      const closeness = Math.max(0, Math.min(1, 1 - (this.distToPlayer - 2.2) / Math.max(1, this._visionRange - 2.2)));
      const rate = 0.55 + 2.6 * closeness;
      this.awareness = Math.min(1, this.awareness + dt * rate);
    } else {
      this.awareness = Math.max(0, this.awareness - dt * 0.4);
    }

    if (tutorial) {
      // Tutorial: roams and follows, stops 2m away, never catches.
      if (this.state !== 'FOLLOW' && this.state !== 'LISTEN' && this.distToPlayer < 13.5) {
        this._setState('FOLLOW'); this.repathTimer = 0; this.followHold = 0;
      }
      if (this.state === 'FOLLOW') {
        if (p.hiding) {
          const spot = HIDING_SPOTS.find((h) => h.id === p.hiding);
          if (spot) {
            if (!this.goal || this.goal.x !== spot.enter[0] || this.goal.z !== spot.enter[1]) {
              this.goal = { x: spot.enter[0], y: levelY(spot.level), z: spot.enter[1] }; this._repath();
            }
            const arrived = this._followPath(dt, mode.enemy.investigate);
            const dSpot = Math.hypot(this.pos.x - spot.enter[0], this.pos.z - spot.enter[1]);
            if (arrived || dSpot < 1.5) {
              this.targetSpeed = 0; this._facePos(spot.x, spot.z, dt, 5);
              this.followHold += dt;
              if (this.followHold > 3.0) { this.followHold = 0; this.goal = null; this._setState('PATROL'); this._pickPatrolTarget(); }
            } else this.followHold = 0;
          }
        } else {
          this.followHold = 0;
          const stop = mode.enemy.followStop;
          if (this.distToPlayer <= stop + 0.05) {
            this.targetSpeed = 0; this._facePos(p.pos.x, p.pos.z, dt, 6);
            if (this.stateTime > 0) { /* hold */ }
          } else {
            if (this.repathTimer <= 0) { this.repathTimer = 0.45; this.goal = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; this._repath(); }
            this._followPath(dt, this.distToPlayer > 7 ? mode.enemy.investigate : mode.enemy.chase);
            // hard safety: never get closer than stop-0.25m
            const d2 = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
            if (d2 < stop - 0.25 && Math.abs(dy) < 1.5) { const ux = (this.pos.x - p.pos.x) / (d2 || 1), uz = (this.pos.z - p.pos.z) / (d2 || 1); const r = moveCapsule(this.pos, ux * 0.02, uz * 0.02, 1.78, 0.31, this.game.house.activeColliders, 0.55); this.pos.set(r.x, r.y, r.z); }
          }
          if (this.distToPlayer > 19) { this._setState('PATROL'); this._pickPatrolTarget(); }
        }
        this._openDoorsAhead();
        this._applyAnim(dt);
        return;
      }
    } else if (canSee && this.awareness >= 1 && this.state !== 'CHASE') {
      // Spotted (only once he has actually noticed you) → chase
      this._setState('CHASE'); this.lostTimer = 0; this.repathTimer = 0; this.seenHide = null;
      this.chaseTimer = 0; this.chaseBest = this.distToPlayer; this.searchTimer = 0;
      if (this.game.ui) this.game.ui.onSpotted();
    }

    switch (this.state) {
      case 'PATROL': {
        if (this.listenTimer > 0) {
          // brief pause at patrol point before choosing next
          this.targetSpeed = 0; this.listenTimer -= dt;
          this._scan(dt);
          if (this.listenTimer <= 0) this._pickPatrolTarget();
        } else {
          const arrived = this._followPath(dt, mode.enemy.patrol);
          if (arrived) { this._setState('LISTEN'); this.listenTimer = 1.2 + this.game.rng() * 1.8; this.listenBaseYaw = this.yaw; this.scanPhase = 0; }
        }
        break;
      }
      case 'LISTEN': {
        this.targetSpeed = 0;
        this._scan(dt);
        this.listenTimer -= dt;
        if (this.listenTimer <= 0) { this._setState('PATROL'); this.listenTimer = 0; this._pickPatrolTarget(); }
        break;
      }
      case 'INVESTIGATE': {
        if (!this.goal) this.goal = { x: this.lastKnownPos.x, y: this.lastKnownPos.y, z: this.lastKnownPos.z };
        if (this.repathTimer <= 0 && (!this.path || this.pathIndex >= this.path.length)) { this.repathTimer = 0.8; this._repath(); }
        const arrived = this._followPath(dt, mode.enemy.investigate);
        const dGoal = Math.hypot(this.pos.x - this.goal.x, this.pos.z - this.goal.z);
        if (arrived || dGoal < 0.55) {
          this._setState('SEARCH'); this.searchTimer = 4.5 + this.game.rng() * 2.5; this.searchCenter = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
          this.searchTarget = null; this.repathTimer = 0;
        }
        break;
      }
      case 'SEARCH': {
        this.searchTimer -= dt;
        // Priority: hiding spot the player was seen entering
        if (this.seenHide && p.hiding === this.seenHide.id) {
          const spot = HIDING_SPOTS.find((h) => h.id === this.seenHide.id);
          if (spot) {
            const ex = spot.enter[0], ez = spot.enter[1], ey = levelY(spot.level);
            const dEnt = Math.hypot(this.pos.x - ex, this.pos.z - ez) + Math.abs(this.pos.y - ey) * 0.5;
            if (dEnt > 1.15) {
              if (this.repathTimer <= 0 || !this.path) { this.repathTimer = 0.5; this.goal = { x: ex, y: ey, z: ez }; this._repath(); }
              this._followPath(dt, mode.enemy.investigate);
            } else {
              this.targetSpeed = 0; this._facePos(spot.x, spot.z, dt, 7);
              this.waitAfterSeenHide += dt;
              if (this.waitAfterSeenHide > 0.55) {
                // Found the hiding player!
                if (p.hiding === spot.id) { this.game.onCaught('found_hiding'); }
                this.seenHide = null; this.waitAfterSeenHide = 0;
              }
            }
            break;
          }
        }
        if (this.searchTimer <= 0) { this.seenHide = null; this._setState('RETURN'); this.goal = null; this._pickReturnTarget(); break; }
        if (this.searchTarget) {
          if (this.repathTimer <= 0) { this.repathTimer = 0.6; this.goal = { ...this.searchTarget }; this._repath(); }
          const arrived = this._followPath(dt, mode.enemy.search);
          if (arrived || Math.hypot(this.pos.x - this.searchTarget.x, this.pos.z - this.searchTarget.z) < 0.5) { this.searchTarget = null; this.repathTimer = 0; }
        } else {
          this.targetSpeed = 0; this._scan(dt, 1.6);
          if (this.stateTime > 0.8 && this.game.rng() < dt * 0.9) {
            // wander to a random nearby hiding spot or point
            const nearby = HIDING_SPOTS.filter((h) => { const hy = levelY(h.level); return Math.hypot(h.enter[0] - this.pos.x, h.enter[1] - this.pos.z) < 5.5 && Math.abs(hy - this.pos.y) < 1.0; });
            if (nearby.length && this.game.rng() < 0.6) {
              const h = nearby[Math.floor(this.game.rng() * nearby.length)];
              this.searchTarget = { x: h.enter[0], y: levelY(h.level), z: h.enter[1] }; this.repathTimer = 0;
            } else {
              const a = this.game.rng() * Math.PI * 2, r = 1.5 + this.game.rng() * 2;
              const tx = this.pos.x + Math.cos(a) * r, tz = this.pos.z + Math.sin(a) * r;
              const f = floorAt(tx, tz, this.pos.y);
              if (f && Math.abs(f.y - this.pos.y) < 0.4 && f.kind !== 'stairs') { this.searchTarget = { x: tx, y: f.y, z: tz }; this.repathTimer = 0; }
            }
          }
        }
        break;
      }
      case 'CHASE': {
        this._openDoorsAhead();
        this.chaseTimer += dt;
        const dToP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        if (this.hasLOS) {
          this.lostTimer = 0;
          this.lastKnownPos.copy(p.pos); this.hasLastKnown = true;
          if (dToP < this.chaseBest) this.chaseBest = dToP;
        } else this.lostTimer += dt;
        if (p.hiding) {
          // If we saw the player enter a hiding spot, go check it; else lose them after a beat.
          if (this.seenHide && this.seenHide.id === p.hiding) {
            this._setState('SEARCH'); this.searchTimer = 7; this.waitAfterSeenHide = 0; this.repathTimer = 0; this.path = null;
            break;
          }
          if (this.lostTimer > 0.7) { this._giveUpChase(); break; }
          this.targetSpeed = 0; this._scan(dt, 1.5);
          break;
        }
        // Giving up: lost sight for a few seconds, or lost sight AND you already got well away, or he has
        // been sprinting for a long time and has to slow to a fast walk to catch his breath.
        const giveUp = this.hasLOS
          ? (this.chaseTimer > CHASE_STAMINA)
          : (this.lostTimer > CHASE_MEMORY || (this.chaseTimer > 1.2 && this.lostTimer > 0.9 && this.distToPlayer > CHASE_GIVEUP_RANGE));
        if (giveUp) { this._giveUpChase(); break; }
        // Hunt the last place he actually SAW you — never your live position through walls.
        if (this.repathTimer <= 0) {
          this.repathTimer = 0.3;
          const lk = (this.hasLastKnown && !this.hasLOS) ? this.lastKnownPos : p.pos;
          this.goal = { x: lk.x, y: lk.y, z: lk.z };
          this._repath();
          if (!this.path) { this._giveUpChase(); break; }
        }
        const arrived = this._followPath(dt, mode.enemy.chase);
        if (arrived && !this.hasLOS) { this._giveUpChase(); break; }
        if (!this.catchLock && !this.isBlind() && this.hasLOS && dToP < CATCH_DIST && Math.abs(p.pos.y - this.pos.y) < 1.4) {
          this.catchLock = true;
          this.game.onCaught('caught');
        }
        break;
      }
      case 'FOLLOW': {
        // fallback if tutorial state left over in easy: go patrol
        this._setState('PATROL'); this._pickPatrolTarget();
        break;
      }
      case 'RETURN': {
        const arrived = this._followPath(dt, mode.enemy.patrol);
        const dGoal = this.goal ? Math.hypot(this.pos.x - this.goal.x, this.pos.z - this.goal.z) : 0;
        if (arrived || dGoal < 0.6) { this._setState('LISTEN'); this.listenTimer = 0.9 + this.game.rng() * 1.4; this.listenBaseYaw = this.yaw; this.scanPhase = 0; }
        break;
      }
      default: this._setState('PATROL'); this._pickPatrolTarget();
    }

    this._applyAnim(dt);
  }

  // Lost the player: walk to the last place he saw them (if that is not right here), look around, then
  // go back to patrolling. Called when a chase times out, when he loses sight at range, or on arrival.
  _giveUpChase() {
    this.awareness = 0; this.chaseTimer = 0; this.lostTimer = 0;
    const lk = this.hasLastKnown ? this.lastKnownPos : null;
    const dLk = lk ? Math.hypot(lk.x - this.pos.x, lk.z - this.pos.z) + Math.abs(lk.y - this.pos.y) * 0.5 : 0;
    if (lk && dLk > 1.4) {
      this.goal = { x: lk.x, y: lk.y, z: lk.z };
      this._setState('INVESTIGATE'); this.repathTimer = 0; this.path = null; this._repath();
      if (!this.path) this._searchHere(3.2 + this.game.rng() * 1.6);
    } else {
      this._searchHere(3.6 + this.game.rng() * 2.2);
    }
  }

  _searchHere(seconds) {
    this._setState('SEARCH');
    this.searchTimer = seconds; this.searchTarget = null; this.repathTimer = 0;
    this.searchCenter = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
  }

  _pickReturnTarget() {
    const rng = this.game.rng;
    const pts = PATROL_POINTS.slice().sort((a, b) => Math.hypot(a.x - this.pos.x, a.z - this.pos.z) + Math.abs(a.y - this.pos.y) * 2 - (Math.hypot(b.x - this.pos.x, b.z - this.pos.z) + Math.abs(b.y - this.pos.y) * 2));
    for (let i = 0; i < Math.min(4, pts.length); i++) {
      const pick = pts[Math.floor(rng() * Math.min(5, pts.length))];
      this.goal = { x: pick.x, y: pick.y, z: pick.z };
      if (this._repath()) return;
    }
    this.goal = { x: pts[0].x, y: pts[0].y, z: pts[0].z }; this._repath();
  }

  _scan(dt, amp = 0.85, rate = 1.25) {
    this.scanPhase += dt * rate;
    this.yaw = this.listenBaseYaw + Math.sin(this.scanPhase) * amp;
  }

  _applyAnim(dt) {
    if (this.kicking) return;
    // Smooth speed toward target
    this.speed += (this.targetSpeed - this.speed) * Math.min(1, dt * 8);
    const moving = this.speed > 0.12;
    const wantDance = this.animMode === 'dance';
    this.blend += ((wantDance ? 1 : 0) - this.blend) * Math.min(1, dt * 7);
    // weights
    this.walkAction.weight = 1 - this.blend; this.danceAction.weight = this.blend;
    if (wantDance && !this.danceAction.isRunning()) { this.danceAction.reset().play(); }
    if (wantDance) { this.danceAction.paused = false; }
    else if (this.blend < 0.02) { this.danceAction.paused = true; }
    // walk playback rate matches movement; faster when chasing
    const ts = moving ? Math.min(2.7, Math.max(0.4, this.speed / this.baseWalkSpeed)) : 0.12;
    this.walkAction.timeScale = ts;
    this.mixer.update(dt);
    // pose
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    // footsteps (positional)
    if (moving) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        const chase = this.state === 'CHASE' || this.state === 'FOLLOW';
        this.stepTimer = Math.max(0.26, 0.52 / Math.max(0.6, this.speed / 1.15));
        this.game.audio.play('enemyStep', { pos: { x: this.pos.x, y: this.pos.y + 0.08, z: this.pos.z }, vol: chase ? 1.25 : 0.85 });
      }
    } else this.stepTimer = 0.1;
  }
}
