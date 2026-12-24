(function (root) {
  'use strict';
  const General = (root.General = root.General || {});

  /**
   * Deterministic MT19937 PRNG mirroring C++ std::mt19937.
   */
  class Rng {
    constructor(seed = 5489) {
      this.mt = new Uint32Array(624);
      this.index = 624;
      this.hasSpareNormal = false;
      this.spareNormal = 0;
      this.seed(seed);
    }

    seed(s) {
      let v = (Number(s) >>> 0);
      this.mt[0] = v;
      for (let i = 1; i < 624; i++) {
        const prev = this.mt[i - 1] ^ (this.mt[i - 1] >>> 30);
        this.mt[i] = (Math.imul(1812433253, prev) + i) >>> 0;
      }
      this.index = 624;
      this.hasSpareNormal = false;
    }

    twist() {
      for (let i = 0; i < 624; i++) {
        const y = ((this.mt[i] & 0x80000000) | (this.mt[(i + 1) % 624] & 0x7fffffff)) >>> 0;
        let x = this.mt[(i + 397) % 624] ^ (y >>> 1);
        if ((y & 1) !== 0) {
          x ^= 0x9908b0df;
        }
        this.mt[i] = x >>> 0;
      }
      this.index = 0;
    }

    nextUint32() {
      if (this.index >= 624) this.twist();
      let y = this.mt[this.index++];
      y ^= y >>> 11;
      y ^= (y << 7) & 0x9d2c5680;
      y ^= (y << 15) & 0xefc60000;
      y ^= y >>> 18;
      return y >>> 0;
    }

    /** Uniform real in [0, 1) */
    nextFloat() {
      return this.nextUint32() / 4294967296.0;
    }

    /** Uniform integer in [min, max] inclusive */
    int(min, max) {
      if (max <= min) return min;
      const span = (max - min + 1) >>> 0;
      return min + Math.floor(this.nextFloat() * span);
    }

    /** Uniform real in [min, max) */
    real(min, max) {
      return min + this.nextFloat() * (max - min);
    }

    /** Normal distribution using Box-Muller transform */
    normal(mean = 0, stdDev = 1) {
      if (this.hasSpareNormal) {
        this.hasSpareNormal = false;
        return mean + stdDev * this.spareNormal;
      }
      let u = 0;
      let v = 0;
      while (u <= 1e-12) u = this.nextFloat();
      v = this.nextFloat();
      const mag = Math.sqrt(-2.0 * Math.log(u));
      const z0 = mag * Math.cos(2.0 * Math.PI * v);
      const z1 = mag * Math.sin(2.0 * Math.PI * v);
      this.spareNormal = z1;
      this.hasSpareNormal = true;
      return mean + stdDev * z0;
    }

    /** In-place Fisher-Yates shuffle */
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = this.int(0, i);
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }
  }

  General.Rng = Rng;
})(typeof globalThis !== 'undefined' ? globalThis : window);
