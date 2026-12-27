// First-person player controller: movement, collision, camera, torch, head-bob, hiding camera.
import * as THREE from 'three';
import { PLAYER } from './config.js';
import { floorAt, moveCapsule, floorLevel } from './physics.js';

export class Player {
  constructor(camera, scene) {
    this.camera = camera;
    this.scene = scene;
    this.pos = new THREE.Vector3(0.75, 0, 7.3);
    this.yaw = Math.PI; this.pitch = 0;
    this.vel = new THREE.Vector2(0, 0);
    this.crouched = false;
    this.hiding = null;       // hiding spot id
    this.hideYawOff = 0; this.hidePitch = 0;
    this.bobPhase = 0; this.bobAmt = 0; this.moveSpeed = 0;
    this.torchOn = true;
    this.frozen = false;
    this.sensitivity = 0.0022;
    this.fovKick = 0;
    this.onStep = null;
    this.surface = 'wood';
    this.floor = 'ground';
    this.lastCreakBoard = -1;
    this._setupTorch();
    this.camera.rotation.order = 'YXZ';
  }

  _setupTorch() {
    const torch = new THREE.SpotLight(0xfff0d2, 0, 24, 0.46, 0.62, 1.5);
    torch.position.set(0.12, -0.12, 0);
    torch.castShadow = false;
    this.torch = torch;
    this.torchTarget = new THREE.Object3D(); this.torchTarget.position.set(0.05, -0.05, -4);
    this.camera.add(torch); this.camera.add(this.torchTarget); torch.target = this.torchTarget;
    this.torchBase = 34;
  }

  reset(spawn) {
    this.pos.set(spawn.x, spawn.y, spawn.z); this.yaw = spawn.yaw ?? Math.PI; this.pitch = 0;
    this.vel.set(0, 0); this.crouched = false; this.hiding = null; this.hideYawOff = 0; this.hidePitch = 0;
    this.bobPhase = 0; this.bobAmt = 0; this.torchOn = true; this.frozen = false; this.fovKick = 0;
    this.floor = floorLevel(spawn.y);
  }

  get eyeHeight() { return this.hiding ? 0.4 : this.crouched ? PLAYER.eyeCrouch : PLAYER.eyeStand; }
  get height() { return this.crouched ? 1.25 : 1.72; }
  get radius() { return PLAYER.radius; }

  look(dx, dy, gain = 1) {
    const s = this.sensitivity * gain;
    if (this.hiding) {
      this.hideYawOff = Math.max(-0.75, Math.min(0.75, this.hideYawOff - dx * s));
      this.hidePitch = Math.max(-0.4, Math.min(0.35, this.hidePitch - dy * s));
      return;
    }
    this.yaw -= dx * s;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - dy * s));
  }

  forwardVector(out = new THREE.Vector3()) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch);
    return out.set(-sy * cp, Math.sin(this.pitch), -cy * cp);
  }

  // Move with input state. Returns { stepped, creak } info via callbacks.
  // `analog` (optional) is the touch joystick: { x: right(+), y: forward(+), run: bool }, |v| <= 1.
  update(dt, keys, colliders, analog = null) {
    const cam = this.camera;
    if (this.hiding) {
      const h = this.hideSpot;
      if (h) {
        const yaw = h.yaw + this.hideYawOff;
        cam.position.set(h.x, h.y + h.camY, h.z);
        cam.rotation.set(this.hidePitch, yaw, 0);
        this.yaw = yaw;
      }
      this.torch.visible = false;
      this._updateFov(dt, 0);
      return;
    }
    let ix = 0, iz = 0, analogMag = 0;
    if (!this.frozen) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
      if (analog && (analog.x || analog.y)) {
        const am = Math.hypot(analog.x, analog.y);
        analogMag = Math.min(1, am);
        // digital equivalents keep strafe-tilt / forward checks working
        ix += analog.x / (am || 1) * analogMag; iz += analog.y / (am || 1) * analogMag;
      }
    }
    const moving = ix !== 0 || iz !== 0;
    const runInput = keys.has('ShiftLeft') || keys.has('ShiftRight') || !!(analog && analog.run);
    const wantRun = runInput && !this.crouched && iz > 0;
    let speed = this.crouched ? PLAYER.crouch : wantRun ? PLAYER.run : PLAYER.walk;
    // analog stick carries its own magnitude in the direction vector below
    if (analogMag === 0 && moving && ix !== 0 && iz !== 0) speed *= 0.7071;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    // forward = (-sy, -cy), right = (cy, -sy)
    let wx = (-sy * iz + cy * ix), wz = (-cy * iz - sy * ix);
    const wl = Math.hypot(wx, wz);
    if (wl > 0) {
      const mag = analogMag > 0 ? analogMag : 1;
      wx = wx / wl * mag; wz = wz / wl * mag;
    }
    const accel = moving ? 14 : 16;
    this.vel.x += (wx * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.y += (wz * speed - this.vel.y) * Math.min(1, accel * dt);
    if (!moving && this.vel.length() < 0.05) this.vel.set(0, 0);
    const dx = this.vel.x * dt, dz = this.vel.y * dt;
    const before = { x: this.pos.x, z: this.pos.z };
    if (Math.abs(dx) > 1e-6 || Math.abs(dz) > 1e-6) {
      const res = moveCapsule(this.pos, dx, dz, this.height, this.radius, colliders, 0.5);
      this.pos.x = res.x; this.pos.y = res.y; this.pos.z = res.z;
      this.floor = res.floor ? res.floor.level : this.floor;
      this.surface = res.floor ? res.floor.surface : this.surface;
      // kill velocity into walls
      if (res.blockedX) this.vel.x *= 0.2;
      if (res.blockedZ) this.vel.y *= 0.2;
    }
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
    this.moveSpeed = dt > 0 ? moved / dt : 0;
    // Head bob & footsteps
    if (moved > 0.0005) {
      const rate = this.crouched ? 6.2 : wantRun ? 12.2 : 9.0;
      this.bobPhase += dt * rate * Math.min(1.25, this.moveSpeed / PLAYER.walk + 0.2);
      this.bobAmt += ((this.crouched ? 0.018 : wantRun ? 0.062 : 0.038) - this.bobAmt) * Math.min(1, dt * 8);
      if (this.bobPhase >= Math.PI) {
        this.bobPhase -= Math.PI;
        const mode = this.crouched ? 'crouch' : wantRun ? 'run' : 'walk';
        if (this.onStep) this.onStep({ surface: this.surface, mode, x: this.pos.x, y: this.pos.y, z: this.pos.z });
      }
    } else {
      this.bobAmt += (0 - this.bobAmt) * Math.min(1, dt * 8);
    }
    const bobY = Math.abs(Math.sin(this.bobPhase)) * this.bobAmt;
    const bobX = Math.sin(this.bobPhase) * this.bobAmt * 0.45;
    cam.position.set(this.pos.x, this.pos.y + this.eyeHeight + bobY, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0);
    // slight camera tilt when strafing
    cam.rotation.z = -ix * 0.012 * (this.moveSpeed / PLAYER.walk);
    this.torch.visible = this.torchOn;
    this.torch.intensity = this.torchOn ? this.torchBase : 0;
    this._updateFov(dt, wantRun && moving ? 1 : 0);
  }

  _updateFov(dt, running) {
    const target = 72 + (running ? 4.5 : 0);
    if (Math.abs(this.camera.fov - target) > 0.01) {
      this.camera.fov += (target - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  enterHide(spot, levelY) {
    this.hiding = spot.id;
    this.hideSpot = { id: spot.id, x: spot.x, y: levelY, z: spot.z, camY: spot.camY, yaw: spot.yaw };
    this.hideYawOff = 0; this.hidePitch = 0;
    this.vel.set(0, 0);
  }
  exitHide(enter) {
    this.hiding = null; this.hideSpot = null; this.hideYawOff = 0; this.hidePitch = 0;
    this.pos.set(enter.x, enter.y, enter.z);
    this.yaw = enter.yaw ?? this.yaw; this.pitch = 0;
  }
}
