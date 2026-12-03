(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const POINTER_ANGLE = -Math.PI / 2;

  class SoundFX {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    tick(pitchMultiplier = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 * pitchMultiplier, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.035);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.04);
      } catch (_err) {
        // Ignore audio errors
      }
    }

    win() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        try {
          const start = ctx.currentTime + idx * 0.075;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.09, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.3);
        } catch (_err) {
          // Ignore
        }
      });
    }

    secretPing(step) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400 + step * 70, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } catch (_err) {
        // Ignore
      }
    }
  }

  class FateWheel {
    constructor(canvas, pointerEl, soundFX) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.pointerEl = pointerEl;
      this.soundFX = soundFX;
      this.items = [];
      this.rotation = 0;
      this.isSpinning = false;
      this.logicalSize = canvas.width;
      this.configureDPI();
    }

    configureDPI() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const base = parseInt(this.canvas.getAttribute('width'), 10) || 340;
      this.logicalSize = base;
      this.canvas.width = base * dpr;
      this.canvas.height = base * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setItems(items) {
      this.items = items || [];
      this.draw();
    }

    getSliceAtRotation(rot) {
      if (!this.items.length) return 0;
      const sliceAngle = TAU / this.items.length;
      const rel = (((POINTER_ANGLE - rot) % TAU) + TAU) % TAU;
      return Math.floor(rel / sliceAngle) % this.items.length;
    }

    draw() {
      const ctx = this.ctx;
      const size = this.logicalSize;
      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2 - 12;

      ctx.clearRect(0, 0, size, size);

      if (!this.items.length) return;

      const count = this.items.length;
      const sliceAngle = TAU / count;

      // Outer shadow rim
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 3, 0, TAU);
      ctx.fillStyle = '#181512';
      ctx.fill();
      ctx.restore();

      for (let i = 0; i < count; i++) {
        const start = this.rotation + i * sliceAngle;
        const end = start + sliceAngle;
        const item = this.items[i];

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, start, end);
        ctx.closePath();
        ctx.fillStyle = item.color;
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = '#181512';
        ctx.stroke();

        // Slice Label (always upright & clear of the center hub)
        ctx.save();
        ctx.translate(cx, cy);
        const midAngle = (((start + sliceAngle / 2) % TAU) + TAU) % TAU;
        const flipText = midAngle > Math.PI / 2 && midAngle < (3 * Math.PI) / 2;
        ctx.rotate(flipText ? midAngle + Math.PI : midAngle);
        ctx.textAlign = flipText ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = item.textColor || '#FFFDF8';

        const fontSize = count <= 2 ? 15 : count <= 6 ? 14 : 12;
        ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", sans-serif`;

        const innerClearance = 38;
        const outerMargin = 16;
        const maxTextWidth = radius - innerClearance - outerMargin;
        let label = String(item.label || '');
        if (ctx.measureText(label).width > maxTextWidth) {
          while (label.length > 3 && ctx.measureText(label + '…').width > maxTextWidth) {
            label = label.slice(0, -1);
          }
          label = label.trim() + '…';
        }

        const xPos = flipText ? -(radius - outerMargin) : (radius - outerMargin);
        ctx.fillText(label, xPos, 0);
        ctx.restore();
      }

      // Outer rim ring + brass studs
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#181512';
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const angle = this.rotation + i * sliceAngle;
        const px = cx + Math.cos(angle) * (radius - 2);
        const py = cy + Math.sin(angle) * (radius - 2);
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, TAU);
        ctx.fillStyle = '#FAF6EE';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#181512';
        ctx.stroke();
      }
    }

    wobblePointer(strength) {
      if (!this.pointerEl) return;
      this.pointerEl.style.transform = `translateX(-50%) rotate(${strength}deg)`;
      clearTimeout(this._wobbleTimer);
      this._wobbleTimer = setTimeout(() => {
        if (this.pointerEl) {
          this.pointerEl.style.transform = 'translateX(-50%) rotate(0deg)';
        }
      }, 65);
    }

    spin(options = {}) {
      if (this.isSpinning || !this.items.length) {
        return Promise.resolve(null);
      }

      this.isSpinning = true;
      const count = this.items.length;
      const sliceAngle = TAU / count;
      const duration = options.duration || 4100;

      let targetIndex;
      if (
        typeof options.riggedIndex === 'number' &&
        options.riggedIndex >= 0 &&
        options.riggedIndex < count
      ) {
        targetIndex = options.riggedIndex;
      } else {
        targetIndex = Math.floor(Math.random() * count);
      }

      // Land comfortably inside the target slice (18% - 82% of slice width)
      const sliceOffset = 0.18 + Math.random() * 0.64;
      const targetRel = (targetIndex + sliceOffset) * sliceAngle;
      const desiredBase = (((POINTER_ANGLE - targetRel) % TAU) + TAU) % TAU;
      const currentMod = (((this.rotation % TAU) + TAU) % TAU);
      const deltaMod = ((desiredBase - currentMod) + TAU) % TAU;
      const extraTurns = (6 + Math.floor(Math.random() * 3)) * TAU;

      const startRotation = this.rotation;
      const finalRotation = startRotation + extraTurns + deltaMod;
      const startTime = performance.now();
      let lastSlice = this.getSliceAtRotation(startRotation);

      return new Promise((resolve) => {
        const frame = (now) => {
          const elapsed = now - startTime;
          const t = Math.min(elapsed / duration, 1);
          // Quartic ease-out for natural wheel friction
          const eased = 1 - Math.pow(1 - t, 4);
          this.rotation = startRotation + (finalRotation - startRotation) * eased;
          this.draw();

          const currentSlice = this.getSliceAtRotation(this.rotation);
          if (currentSlice !== lastSlice) {
            lastSlice = currentSlice;
            this.wobblePointer(-16);
            if (this.soundFX) {
              this.soundFX.tick(1 + (1 - t) * 0.25);
            }
          }

          if (t < 1) {
            requestAnimationFrame(frame);
          } else {
            this.rotation = finalRotation;
            this.draw();
            this.isSpinning = false;
            const landedIndex = this.getSliceAtRotation(this.rotation);
            resolve({
              index: landedIndex,
              item: this.items[landedIndex]
            });
          }
        };

        requestAnimationFrame(frame);
      });
    }
  }

  global.SquadWheel = {
    SoundFX,
    FateWheel
  };
})(window);
