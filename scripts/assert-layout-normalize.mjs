var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/splaytree/dist/splaytree.umd.cjs
var require_splaytree_umd = __commonJS({
  "node_modules/splaytree/dist/splaytree.umd.cjs"(exports, module) {
    (function(h, c) {
      typeof exports == "object" && typeof module < "u" ? module.exports = c() : typeof define == "function" && define.amd ? define(c) : (h = typeof globalThis < "u" ? globalThis : h || self, h.SplayTree = c());
    })(exports, (function() {
      "use strict";
      class h {
        constructor(t, e) {
          this.next = null, this.key = t, this.data = e, this.left = null, this.right = null;
        }
      }
      function c(n, t) {
        return n > t ? 1 : n < t ? -1 : 0;
      }
      function u(n, t, e) {
        const r = new h(null, null);
        let i = r, l = r;
        for (; ; ) {
          const o = e(n, t.key);
          if (o < 0) {
            if (t.left === null) break;
            if (e(n, t.left.key) < 0) {
              const s = t.left;
              if (t.left = s.right, s.right = t, t = s, t.left === null) break;
            }
            l.left = t, l = t, t = t.left;
          } else if (o > 0) {
            if (t.right === null) break;
            if (e(n, t.right.key) > 0) {
              const s = t.right;
              if (t.right = s.left, s.left = t, t = s, t.right === null) break;
            }
            i.right = t, i = t, t = t.right;
          } else break;
        }
        return i.right = t.left, l.left = t.right, t.left = r.right, t.right = r.left, t;
      }
      function _(n, t, e, r) {
        const i = new h(n, t);
        if (e === null) return i.left = i.right = null, i;
        e = u(n, e, r);
        const l = r(n, e.key);
        return l < 0 ? (i.left = e.left, i.right = e, e.left = null) : l >= 0 && (i.right = e.right, i.left = e, e.right = null), i;
      }
      function d(n, t, e) {
        let r = null, i = null;
        if (t) {
          t = u(n, t, e);
          const l = e(t.key, n);
          l === 0 ? (r = t.left, i = t.right) : l < 0 ? (i = t.right, t.right = null, r = t) : (r = t.left, t.left = null, i = t);
        }
        return { left: r, right: i };
      }
      function w(n, t, e) {
        return t === null ? n : (n === null || (t = u(n.key, t, e), t.left = n), t);
      }
      function a(n, t, e, r, i) {
        if (n) {
          r(`${t}${e ? "\u2514\u2500\u2500 " : "\u251C\u2500\u2500 "}${i(n)}
`);
          const l = t + (e ? "    " : "\u2502   ");
          n.left && a(n.left, l, false, r, i), n.right && a(n.right, l, true, r, i);
        }
      }
      class x {
        constructor(t = c) {
          this._root = null, this._size = 0, this._comparator = t;
        }
        insert(t, e) {
          return this._size++, this._root = _(t, e, this._root, this._comparator);
        }
        add(t, e) {
          const r = new h(t, e);
          this._root === null && (r.left = r.right = null, this._size++, this._root = r);
          const i = this._comparator, l = u(t, this._root, i), o = i(t, l.key);
          return o === 0 ? this._root = l : (o < 0 ? (r.left = l.left, r.right = l, l.left = null) : o > 0 && (r.right = l.right, r.left = l, l.right = null), this._size++, this._root = r), this._root;
        }
        remove(t) {
          this._root = this._remove(t, this._root, this._comparator);
        }
        _remove(t, e, r) {
          let i;
          return e === null ? null : (e = u(t, e, r), r(t, e.key) === 0 ? (e.left === null ? i = e.right : (i = u(t, e.left, r), i.right = e.right), this._size--, i) : e);
        }
        pop() {
          let t = this._root;
          if (t) {
            for (; t.left; ) t = t.left;
            return this._root = u(t.key, this._root, this._comparator), this._root = this._remove(t.key, this._root, this._comparator), { key: t.key, data: t.data };
          }
          return null;
        }
        findStatic(t) {
          let e = this._root;
          const r = this._comparator;
          for (; e; ) {
            const i = r(t, e.key);
            if (i === 0) return e;
            i < 0 ? e = e.left : e = e.right;
          }
          return null;
        }
        find(t) {
          return this._root && (this._root = u(t, this._root, this._comparator), this._comparator(t, this._root.key) !== 0) ? null : this._root;
        }
        contains(t) {
          let e = this._root;
          const r = this._comparator;
          for (; e; ) {
            const i = r(t, e.key);
            if (i === 0) return true;
            i < 0 ? e = e.left : e = e.right;
          }
          return false;
        }
        forEach(t, e) {
          let r = this._root;
          const i = [];
          let l = false;
          for (; !l; ) r !== null ? (i.push(r), r = r.left) : i.length !== 0 ? (r = i.pop(), t.call(e, r), r = r.right) : l = true;
          return this;
        }
        range(t, e, r, i) {
          const l = [], o = this._comparator;
          let s = this._root, f;
          for (; l.length !== 0 || s; ) if (s) l.push(s), s = s.left;
          else {
            if (s = l.pop(), f = o(s.key, e), f > 0) break;
            if (o(s.key, t) >= 0 && r.call(i, s)) return this;
            s = s.right;
          }
          return this;
        }
        keys() {
          const t = [];
          return this.forEach(({ key: e }) => {
            t.push(e);
          }), t;
        }
        values() {
          const t = [];
          return this.forEach(({ data: e }) => {
            t.push(e);
          }), t;
        }
        min() {
          return this._root ? this.minNode(this._root).key : null;
        }
        max() {
          return this._root ? this.maxNode(this._root).key : null;
        }
        minNode(t = this._root) {
          if (t) for (; t.left; ) t = t.left;
          return t;
        }
        maxNode(t = this._root) {
          if (t) for (; t.right; ) t = t.right;
          return t;
        }
        at(t) {
          let e = this._root, r = false, i = 0;
          const l = [];
          for (; !r; ) if (e) l.push(e), e = e.left;
          else if (l.length > 0) {
            if (e = l.pop(), i === t) return e;
            i++, e = e.right;
          } else r = true;
          return null;
        }
        next(t) {
          let e = this._root, r = null;
          if (t.right) {
            for (r = t.right; r.left; ) r = r.left;
            return r;
          }
          const i = this._comparator;
          for (; e; ) {
            const l = i(t.key, e.key);
            if (l === 0) break;
            l < 0 ? (r = e, e = e.left) : e = e.right;
          }
          return r;
        }
        prev(t) {
          let e = this._root, r = null;
          if (t.left !== null) {
            for (r = t.left; r.right; ) r = r.right;
            return r;
          }
          const i = this._comparator;
          for (; e; ) {
            const l = i(t.key, e.key);
            if (l === 0) break;
            l < 0 ? e = e.left : (r = e, e = e.right);
          }
          return r;
        }
        clear() {
          return this._root = null, this._size = 0, this;
        }
        toList() {
          return y(this._root);
        }
        load(t, e = [], r = false) {
          let i = t.length;
          const l = this._comparator;
          if (r && m(t, e, 0, i - 1, l), this._root === null) this._root = p(t, e, 0, i), this._size = i;
          else {
            const o = z(this.toList(), k(t, e), l);
            i = this._size + i, this._root = g({ head: o }, 0, i);
          }
          return this;
        }
        isEmpty() {
          return this._root === null;
        }
        get size() {
          return this._size;
        }
        get root() {
          return this._root;
        }
        toString(t = (e) => String(e.key)) {
          const e = [];
          return a(this._root, "", true, (r) => e.push(r), t), e.join("");
        }
        update(t, e, r) {
          const i = this._comparator;
          let { left: l, right: o } = d(t, this._root, i);
          i(t, e) < 0 ? o = _(e, r, o, i) : l = _(e, r, l, i), this._root = w(l, o, i);
        }
        split(t) {
          return d(t, this._root, this._comparator);
        }
        *[Symbol.iterator]() {
          let t = this._root;
          const e = [];
          let r = false;
          for (; !r; ) t !== null ? (e.push(t), t = t.left) : e.length !== 0 ? (t = e.pop(), yield t, t = t.right) : r = true;
        }
      }
      function p(n, t, e, r) {
        const i = r - e;
        if (i > 0) {
          const l = e + Math.floor(i / 2), o = n[l], s = t[l], f = new h(o, s);
          return f.left = p(n, t, e, l), f.right = p(n, t, l + 1, r), f;
        }
        return null;
      }
      function k(n, t) {
        const e = new h(null, null);
        let r = e;
        for (let i = 0; i < n.length; i++) r = r.next = new h(n[i], t[i]);
        return r.next = null, e.next;
      }
      function y(n) {
        let t = n;
        const e = [];
        let r = false;
        const i = new h(null, null);
        let l = i;
        for (; !r; ) t ? (e.push(t), t = t.left) : e.length > 0 ? (t = l = l.next = e.pop(), t = t.right) : r = true;
        return l.next = null, i.next;
      }
      function g(n, t, e) {
        const r = e - t;
        if (r > 0) {
          const i = t + Math.floor(r / 2), l = g(n, t, i), o = n.head;
          return o.left = l, n.head = n.head.next, o.right = g(n, i + 1, e), o;
        }
        return null;
      }
      function z(n, t, e) {
        const r = new h(null, null);
        let i = r, l = n, o = t;
        for (; l !== null && o !== null; ) e(l.key, o.key) < 0 ? (i.next = l, l = l.next) : (i.next = o, o = o.next), i = i.next;
        return l !== null ? i.next = l : o !== null && (i.next = o), r.next;
      }
      function m(n, t, e, r, i) {
        if (e >= r) return;
        const l = n[e + r >> 1];
        let o = e - 1, s = r + 1;
        for (; ; ) {
          do
            o++;
          while (i(n[o], l) < 0);
          do
            s--;
          while (i(n[s], l) > 0);
          if (o >= s) break;
          let f = n[o];
          n[o] = n[s], n[s] = f, f = t[o], t[o] = t[s], t[s] = f;
        }
        m(n, t, e, s, i), m(n, t, s + 1, r, i);
      }
      return x;
    }));
  }
});

// node_modules/polygon-clipping/dist/polygon-clipping.cjs.js
var require_polygon_clipping_cjs = __commonJS({
  "node_modules/polygon-clipping/dist/polygon-clipping.cjs.js"(exports, module) {
    "use strict";
    var SplayTree = require_splaytree_umd();
    function _interopDefaultLegacy(e) {
      return e && typeof e === "object" && "default" in e ? e : { "default": e };
    }
    var SplayTree__default = /* @__PURE__ */ _interopDefaultLegacy(SplayTree);
    var isInBbox = (bbox, point) => {
      return bbox.ll.x <= point.x && point.x <= bbox.ur.x && bbox.ll.y <= point.y && point.y <= bbox.ur.y;
    };
    var getBboxOverlap = (b1, b2) => {
      if (b2.ur.x < b1.ll.x || b1.ur.x < b2.ll.x || b2.ur.y < b1.ll.y || b1.ur.y < b2.ll.y) return null;
      const lowerX = b1.ll.x < b2.ll.x ? b2.ll.x : b1.ll.x;
      const upperX = b1.ur.x < b2.ur.x ? b1.ur.x : b2.ur.x;
      const lowerY = b1.ll.y < b2.ll.y ? b2.ll.y : b1.ll.y;
      const upperY = b1.ur.y < b2.ur.y ? b1.ur.y : b2.ur.y;
      return {
        ll: {
          x: lowerX,
          y: lowerY
        },
        ur: {
          x: upperX,
          y: upperY
        }
      };
    };
    var epsilon$1 = Number.EPSILON;
    if (epsilon$1 === void 0) epsilon$1 = Math.pow(2, -52);
    var EPSILON_SQ = epsilon$1 * epsilon$1;
    var cmp = (a, b) => {
      if (-epsilon$1 < a && a < epsilon$1) {
        if (-epsilon$1 < b && b < epsilon$1) {
          return 0;
        }
      }
      const ab = a - b;
      if (ab * ab < EPSILON_SQ * a * b) {
        return 0;
      }
      return a < b ? -1 : 1;
    };
    var PtRounder = class {
      constructor() {
        this.reset();
      }
      reset() {
        this.xRounder = new CoordRounder();
        this.yRounder = new CoordRounder();
      }
      round(x, y) {
        return {
          x: this.xRounder.round(x),
          y: this.yRounder.round(y)
        };
      }
    };
    var CoordRounder = class {
      constructor() {
        this.tree = new SplayTree__default["default"]();
        this.round(0);
      }
      // Note: this can rounds input values backwards or forwards.
      //       You might ask, why not restrict this to just rounding
      //       forwards? Wouldn't that allow left endpoints to always
      //       remain left endpoints during splitting (never change to
      //       right). No - it wouldn't, because we snap intersections
      //       to endpoints (to establish independence from the segment
      //       angle for t-intersections).
      round(coord) {
        const node = this.tree.add(coord);
        const prevNode = this.tree.prev(node);
        if (prevNode !== null && cmp(node.key, prevNode.key) === 0) {
          this.tree.remove(coord);
          return prevNode.key;
        }
        const nextNode = this.tree.next(node);
        if (nextNode !== null && cmp(node.key, nextNode.key) === 0) {
          this.tree.remove(coord);
          return nextNode.key;
        }
        return coord;
      }
    };
    var rounder = new PtRounder();
    var epsilon = 11102230246251565e-32;
    var splitter = 134217729;
    var resulterrbound = (3 + 8 * epsilon) * epsilon;
    function sum(elen, e, flen, f, h) {
      let Q, Qnew, hh, bvirt;
      let enow = e[0];
      let fnow = f[0];
      let eindex = 0;
      let findex = 0;
      if (fnow > enow === fnow > -enow) {
        Q = enow;
        enow = e[++eindex];
      } else {
        Q = fnow;
        fnow = f[++findex];
      }
      let hindex = 0;
      if (eindex < elen && findex < flen) {
        if (fnow > enow === fnow > -enow) {
          Qnew = enow + Q;
          hh = Q - (Qnew - enow);
          enow = e[++eindex];
        } else {
          Qnew = fnow + Q;
          hh = Q - (Qnew - fnow);
          fnow = f[++findex];
        }
        Q = Qnew;
        if (hh !== 0) {
          h[hindex++] = hh;
        }
        while (eindex < elen && findex < flen) {
          if (fnow > enow === fnow > -enow) {
            Qnew = Q + enow;
            bvirt = Qnew - Q;
            hh = Q - (Qnew - bvirt) + (enow - bvirt);
            enow = e[++eindex];
          } else {
            Qnew = Q + fnow;
            bvirt = Qnew - Q;
            hh = Q - (Qnew - bvirt) + (fnow - bvirt);
            fnow = f[++findex];
          }
          Q = Qnew;
          if (hh !== 0) {
            h[hindex++] = hh;
          }
        }
      }
      while (eindex < elen) {
        Qnew = Q + enow;
        bvirt = Qnew - Q;
        hh = Q - (Qnew - bvirt) + (enow - bvirt);
        enow = e[++eindex];
        Q = Qnew;
        if (hh !== 0) {
          h[hindex++] = hh;
        }
      }
      while (findex < flen) {
        Qnew = Q + fnow;
        bvirt = Qnew - Q;
        hh = Q - (Qnew - bvirt) + (fnow - bvirt);
        fnow = f[++findex];
        Q = Qnew;
        if (hh !== 0) {
          h[hindex++] = hh;
        }
      }
      if (Q !== 0 || hindex === 0) {
        h[hindex++] = Q;
      }
      return hindex;
    }
    function estimate(elen, e) {
      let Q = e[0];
      for (let i = 1; i < elen; i++) Q += e[i];
      return Q;
    }
    function vec(n) {
      return new Float64Array(n);
    }
    var ccwerrboundA = (3 + 16 * epsilon) * epsilon;
    var ccwerrboundB = (2 + 12 * epsilon) * epsilon;
    var ccwerrboundC = (9 + 64 * epsilon) * epsilon * epsilon;
    var B = vec(4);
    var C1 = vec(8);
    var C2 = vec(12);
    var D = vec(16);
    var u = vec(4);
    function orient2dadapt(ax, ay, bx, by, cx, cy, detsum) {
      let acxtail, acytail, bcxtail, bcytail;
      let bvirt, c, ahi, alo, bhi, blo, _i, _j, _0, s1, s0, t1, t0, u3;
      const acx = ax - cx;
      const bcx = bx - cx;
      const acy = ay - cy;
      const bcy = by - cy;
      s1 = acx * bcy;
      c = splitter * acx;
      ahi = c - (c - acx);
      alo = acx - ahi;
      c = splitter * bcy;
      bhi = c - (c - bcy);
      blo = bcy - bhi;
      s0 = alo * blo - (s1 - ahi * bhi - alo * bhi - ahi * blo);
      t1 = acy * bcx;
      c = splitter * acy;
      ahi = c - (c - acy);
      alo = acy - ahi;
      c = splitter * bcx;
      bhi = c - (c - bcx);
      blo = bcx - bhi;
      t0 = alo * blo - (t1 - ahi * bhi - alo * bhi - ahi * blo);
      _i = s0 - t0;
      bvirt = s0 - _i;
      B[0] = s0 - (_i + bvirt) + (bvirt - t0);
      _j = s1 + _i;
      bvirt = _j - s1;
      _0 = s1 - (_j - bvirt) + (_i - bvirt);
      _i = _0 - t1;
      bvirt = _0 - _i;
      B[1] = _0 - (_i + bvirt) + (bvirt - t1);
      u3 = _j + _i;
      bvirt = u3 - _j;
      B[2] = _j - (u3 - bvirt) + (_i - bvirt);
      B[3] = u3;
      let det = estimate(4, B);
      let errbound = ccwerrboundB * detsum;
      if (det >= errbound || -det >= errbound) {
        return det;
      }
      bvirt = ax - acx;
      acxtail = ax - (acx + bvirt) + (bvirt - cx);
      bvirt = bx - bcx;
      bcxtail = bx - (bcx + bvirt) + (bvirt - cx);
      bvirt = ay - acy;
      acytail = ay - (acy + bvirt) + (bvirt - cy);
      bvirt = by - bcy;
      bcytail = by - (bcy + bvirt) + (bvirt - cy);
      if (acxtail === 0 && acytail === 0 && bcxtail === 0 && bcytail === 0) {
        return det;
      }
      errbound = ccwerrboundC * detsum + resulterrbound * Math.abs(det);
      det += acx * bcytail + bcy * acxtail - (acy * bcxtail + bcx * acytail);
      if (det >= errbound || -det >= errbound) return det;
      s1 = acxtail * bcy;
      c = splitter * acxtail;
      ahi = c - (c - acxtail);
      alo = acxtail - ahi;
      c = splitter * bcy;
      bhi = c - (c - bcy);
      blo = bcy - bhi;
      s0 = alo * blo - (s1 - ahi * bhi - alo * bhi - ahi * blo);
      t1 = acytail * bcx;
      c = splitter * acytail;
      ahi = c - (c - acytail);
      alo = acytail - ahi;
      c = splitter * bcx;
      bhi = c - (c - bcx);
      blo = bcx - bhi;
      t0 = alo * blo - (t1 - ahi * bhi - alo * bhi - ahi * blo);
      _i = s0 - t0;
      bvirt = s0 - _i;
      u[0] = s0 - (_i + bvirt) + (bvirt - t0);
      _j = s1 + _i;
      bvirt = _j - s1;
      _0 = s1 - (_j - bvirt) + (_i - bvirt);
      _i = _0 - t1;
      bvirt = _0 - _i;
      u[1] = _0 - (_i + bvirt) + (bvirt - t1);
      u3 = _j + _i;
      bvirt = u3 - _j;
      u[2] = _j - (u3 - bvirt) + (_i - bvirt);
      u[3] = u3;
      const C1len = sum(4, B, 4, u, C1);
      s1 = acx * bcytail;
      c = splitter * acx;
      ahi = c - (c - acx);
      alo = acx - ahi;
      c = splitter * bcytail;
      bhi = c - (c - bcytail);
      blo = bcytail - bhi;
      s0 = alo * blo - (s1 - ahi * bhi - alo * bhi - ahi * blo);
      t1 = acy * bcxtail;
      c = splitter * acy;
      ahi = c - (c - acy);
      alo = acy - ahi;
      c = splitter * bcxtail;
      bhi = c - (c - bcxtail);
      blo = bcxtail - bhi;
      t0 = alo * blo - (t1 - ahi * bhi - alo * bhi - ahi * blo);
      _i = s0 - t0;
      bvirt = s0 - _i;
      u[0] = s0 - (_i + bvirt) + (bvirt - t0);
      _j = s1 + _i;
      bvirt = _j - s1;
      _0 = s1 - (_j - bvirt) + (_i - bvirt);
      _i = _0 - t1;
      bvirt = _0 - _i;
      u[1] = _0 - (_i + bvirt) + (bvirt - t1);
      u3 = _j + _i;
      bvirt = u3 - _j;
      u[2] = _j - (u3 - bvirt) + (_i - bvirt);
      u[3] = u3;
      const C2len = sum(C1len, C1, 4, u, C2);
      s1 = acxtail * bcytail;
      c = splitter * acxtail;
      ahi = c - (c - acxtail);
      alo = acxtail - ahi;
      c = splitter * bcytail;
      bhi = c - (c - bcytail);
      blo = bcytail - bhi;
      s0 = alo * blo - (s1 - ahi * bhi - alo * bhi - ahi * blo);
      t1 = acytail * bcxtail;
      c = splitter * acytail;
      ahi = c - (c - acytail);
      alo = acytail - ahi;
      c = splitter * bcxtail;
      bhi = c - (c - bcxtail);
      blo = bcxtail - bhi;
      t0 = alo * blo - (t1 - ahi * bhi - alo * bhi - ahi * blo);
      _i = s0 - t0;
      bvirt = s0 - _i;
      u[0] = s0 - (_i + bvirt) + (bvirt - t0);
      _j = s1 + _i;
      bvirt = _j - s1;
      _0 = s1 - (_j - bvirt) + (_i - bvirt);
      _i = _0 - t1;
      bvirt = _0 - _i;
      u[1] = _0 - (_i + bvirt) + (bvirt - t1);
      u3 = _j + _i;
      bvirt = u3 - _j;
      u[2] = _j - (u3 - bvirt) + (_i - bvirt);
      u[3] = u3;
      const Dlen = sum(C2len, C2, 4, u, D);
      return D[Dlen - 1];
    }
    function orient2d(ax, ay, bx, by, cx, cy) {
      const detleft = (ay - cy) * (bx - cx);
      const detright = (ax - cx) * (by - cy);
      const det = detleft - detright;
      const detsum = Math.abs(detleft + detright);
      if (Math.abs(det) >= ccwerrboundA * detsum) return det;
      return -orient2dadapt(ax, ay, bx, by, cx, cy, detsum);
    }
    var crossProduct = (a, b) => a.x * b.y - a.y * b.x;
    var dotProduct = (a, b) => a.x * b.x + a.y * b.y;
    var compareVectorAngles = (basePt, endPt1, endPt2) => {
      const res = orient2d(basePt.x, basePt.y, endPt1.x, endPt1.y, endPt2.x, endPt2.y);
      if (res > 0) return -1;
      if (res < 0) return 1;
      return 0;
    };
    var length = (v) => Math.sqrt(dotProduct(v, v));
    var sineOfAngle = (pShared, pBase, pAngle) => {
      const vBase = {
        x: pBase.x - pShared.x,
        y: pBase.y - pShared.y
      };
      const vAngle = {
        x: pAngle.x - pShared.x,
        y: pAngle.y - pShared.y
      };
      return crossProduct(vAngle, vBase) / length(vAngle) / length(vBase);
    };
    var cosineOfAngle = (pShared, pBase, pAngle) => {
      const vBase = {
        x: pBase.x - pShared.x,
        y: pBase.y - pShared.y
      };
      const vAngle = {
        x: pAngle.x - pShared.x,
        y: pAngle.y - pShared.y
      };
      return dotProduct(vAngle, vBase) / length(vAngle) / length(vBase);
    };
    var horizontalIntersection = (pt, v, y) => {
      if (v.y === 0) return null;
      return {
        x: pt.x + v.x / v.y * (y - pt.y),
        y
      };
    };
    var verticalIntersection = (pt, v, x) => {
      if (v.x === 0) return null;
      return {
        x,
        y: pt.y + v.y / v.x * (x - pt.x)
      };
    };
    var intersection$1 = (pt1, v1, pt2, v2) => {
      if (v1.x === 0) return verticalIntersection(pt2, v2, pt1.x);
      if (v2.x === 0) return verticalIntersection(pt1, v1, pt2.x);
      if (v1.y === 0) return horizontalIntersection(pt2, v2, pt1.y);
      if (v2.y === 0) return horizontalIntersection(pt1, v1, pt2.y);
      const kross = crossProduct(v1, v2);
      if (kross == 0) return null;
      const ve = {
        x: pt2.x - pt1.x,
        y: pt2.y - pt1.y
      };
      const d1 = crossProduct(ve, v1) / kross;
      const d2 = crossProduct(ve, v2) / kross;
      const x1 = pt1.x + d2 * v1.x, x2 = pt2.x + d1 * v2.x;
      const y1 = pt1.y + d2 * v1.y, y2 = pt2.y + d1 * v2.y;
      const x = (x1 + x2) / 2;
      const y = (y1 + y2) / 2;
      return {
        x,
        y
      };
    };
    var SweepEvent = class _SweepEvent {
      // for ordering sweep events in the sweep event queue
      static compare(a, b) {
        const ptCmp = _SweepEvent.comparePoints(a.point, b.point);
        if (ptCmp !== 0) return ptCmp;
        if (a.point !== b.point) a.link(b);
        if (a.isLeft !== b.isLeft) return a.isLeft ? 1 : -1;
        return Segment.compare(a.segment, b.segment);
      }
      // for ordering points in sweep line order
      static comparePoints(aPt, bPt) {
        if (aPt.x < bPt.x) return -1;
        if (aPt.x > bPt.x) return 1;
        if (aPt.y < bPt.y) return -1;
        if (aPt.y > bPt.y) return 1;
        return 0;
      }
      // Warning: 'point' input will be modified and re-used (for performance)
      constructor(point, isLeft) {
        if (point.events === void 0) point.events = [this];
        else point.events.push(this);
        this.point = point;
        this.isLeft = isLeft;
      }
      link(other) {
        if (other.point === this.point) {
          throw new Error("Tried to link already linked events");
        }
        const otherEvents = other.point.events;
        for (let i = 0, iMax = otherEvents.length; i < iMax; i++) {
          const evt = otherEvents[i];
          this.point.events.push(evt);
          evt.point = this.point;
        }
        this.checkForConsuming();
      }
      /* Do a pass over our linked events and check to see if any pair
       * of segments match, and should be consumed. */
      checkForConsuming() {
        const numEvents = this.point.events.length;
        for (let i = 0; i < numEvents; i++) {
          const evt1 = this.point.events[i];
          if (evt1.segment.consumedBy !== void 0) continue;
          for (let j = i + 1; j < numEvents; j++) {
            const evt2 = this.point.events[j];
            if (evt2.consumedBy !== void 0) continue;
            if (evt1.otherSE.point.events !== evt2.otherSE.point.events) continue;
            evt1.segment.consume(evt2.segment);
          }
        }
      }
      getAvailableLinkedEvents() {
        const events = [];
        for (let i = 0, iMax = this.point.events.length; i < iMax; i++) {
          const evt = this.point.events[i];
          if (evt !== this && !evt.segment.ringOut && evt.segment.isInResult()) {
            events.push(evt);
          }
        }
        return events;
      }
      /**
       * Returns a comparator function for sorting linked events that will
       * favor the event that will give us the smallest left-side angle.
       * All ring construction starts as low as possible heading to the right,
       * so by always turning left as sharp as possible we'll get polygons
       * without uncessary loops & holes.
       *
       * The comparator function has a compute cache such that it avoids
       * re-computing already-computed values.
       */
      getLeftmostComparator(baseEvent) {
        const cache = /* @__PURE__ */ new Map();
        const fillCache = (linkedEvent) => {
          const nextEvent = linkedEvent.otherSE;
          cache.set(linkedEvent, {
            sine: sineOfAngle(this.point, baseEvent.point, nextEvent.point),
            cosine: cosineOfAngle(this.point, baseEvent.point, nextEvent.point)
          });
        };
        return (a, b) => {
          if (!cache.has(a)) fillCache(a);
          if (!cache.has(b)) fillCache(b);
          const {
            sine: asine,
            cosine: acosine
          } = cache.get(a);
          const {
            sine: bsine,
            cosine: bcosine
          } = cache.get(b);
          if (asine >= 0 && bsine >= 0) {
            if (acosine < bcosine) return 1;
            if (acosine > bcosine) return -1;
            return 0;
          }
          if (asine < 0 && bsine < 0) {
            if (acosine < bcosine) return -1;
            if (acosine > bcosine) return 1;
            return 0;
          }
          if (bsine < asine) return -1;
          if (bsine > asine) return 1;
          return 0;
        };
      }
    };
    var segmentId = 0;
    var Segment = class _Segment {
      /* This compare() function is for ordering segments in the sweep
       * line tree, and does so according to the following criteria:
       *
       * Consider the vertical line that lies an infinestimal step to the
       * right of the right-more of the two left endpoints of the input
       * segments. Imagine slowly moving a point up from negative infinity
       * in the increasing y direction. Which of the two segments will that
       * point intersect first? That segment comes 'before' the other one.
       *
       * If neither segment would be intersected by such a line, (if one
       * or more of the segments are vertical) then the line to be considered
       * is directly on the right-more of the two left inputs.
       */
      static compare(a, b) {
        const alx = a.leftSE.point.x;
        const blx = b.leftSE.point.x;
        const arx = a.rightSE.point.x;
        const brx = b.rightSE.point.x;
        if (brx < alx) return 1;
        if (arx < blx) return -1;
        const aly = a.leftSE.point.y;
        const bly = b.leftSE.point.y;
        const ary = a.rightSE.point.y;
        const bry = b.rightSE.point.y;
        if (alx < blx) {
          if (bly < aly && bly < ary) return 1;
          if (bly > aly && bly > ary) return -1;
          const aCmpBLeft = a.comparePoint(b.leftSE.point);
          if (aCmpBLeft < 0) return 1;
          if (aCmpBLeft > 0) return -1;
          const bCmpARight = b.comparePoint(a.rightSE.point);
          if (bCmpARight !== 0) return bCmpARight;
          return -1;
        }
        if (alx > blx) {
          if (aly < bly && aly < bry) return -1;
          if (aly > bly && aly > bry) return 1;
          const bCmpALeft = b.comparePoint(a.leftSE.point);
          if (bCmpALeft !== 0) return bCmpALeft;
          const aCmpBRight = a.comparePoint(b.rightSE.point);
          if (aCmpBRight < 0) return 1;
          if (aCmpBRight > 0) return -1;
          return 1;
        }
        if (aly < bly) return -1;
        if (aly > bly) return 1;
        if (arx < brx) {
          const bCmpARight = b.comparePoint(a.rightSE.point);
          if (bCmpARight !== 0) return bCmpARight;
        }
        if (arx > brx) {
          const aCmpBRight = a.comparePoint(b.rightSE.point);
          if (aCmpBRight < 0) return 1;
          if (aCmpBRight > 0) return -1;
        }
        if (arx !== brx) {
          const ay = ary - aly;
          const ax = arx - alx;
          const by = bry - bly;
          const bx = brx - blx;
          if (ay > ax && by < bx) return 1;
          if (ay < ax && by > bx) return -1;
        }
        if (arx > brx) return 1;
        if (arx < brx) return -1;
        if (ary < bry) return -1;
        if (ary > bry) return 1;
        if (a.id < b.id) return -1;
        if (a.id > b.id) return 1;
        return 0;
      }
      /* Warning: a reference to ringWindings input will be stored,
       *  and possibly will be later modified */
      constructor(leftSE, rightSE, rings, windings) {
        this.id = ++segmentId;
        this.leftSE = leftSE;
        leftSE.segment = this;
        leftSE.otherSE = rightSE;
        this.rightSE = rightSE;
        rightSE.segment = this;
        rightSE.otherSE = leftSE;
        this.rings = rings;
        this.windings = windings;
      }
      static fromRing(pt1, pt2, ring) {
        let leftPt, rightPt, winding;
        const cmpPts = SweepEvent.comparePoints(pt1, pt2);
        if (cmpPts < 0) {
          leftPt = pt1;
          rightPt = pt2;
          winding = 1;
        } else if (cmpPts > 0) {
          leftPt = pt2;
          rightPt = pt1;
          winding = -1;
        } else throw new Error(`Tried to create degenerate segment at [${pt1.x}, ${pt1.y}]`);
        const leftSE = new SweepEvent(leftPt, true);
        const rightSE = new SweepEvent(rightPt, false);
        return new _Segment(leftSE, rightSE, [ring], [winding]);
      }
      /* When a segment is split, the rightSE is replaced with a new sweep event */
      replaceRightSE(newRightSE) {
        this.rightSE = newRightSE;
        this.rightSE.segment = this;
        this.rightSE.otherSE = this.leftSE;
        this.leftSE.otherSE = this.rightSE;
      }
      bbox() {
        const y1 = this.leftSE.point.y;
        const y2 = this.rightSE.point.y;
        return {
          ll: {
            x: this.leftSE.point.x,
            y: y1 < y2 ? y1 : y2
          },
          ur: {
            x: this.rightSE.point.x,
            y: y1 > y2 ? y1 : y2
          }
        };
      }
      /* A vector from the left point to the right */
      vector() {
        return {
          x: this.rightSE.point.x - this.leftSE.point.x,
          y: this.rightSE.point.y - this.leftSE.point.y
        };
      }
      isAnEndpoint(pt) {
        return pt.x === this.leftSE.point.x && pt.y === this.leftSE.point.y || pt.x === this.rightSE.point.x && pt.y === this.rightSE.point.y;
      }
      /* Compare this segment with a point.
       *
       * A point P is considered to be colinear to a segment if there
       * exists a distance D such that if we travel along the segment
       * from one * endpoint towards the other a distance D, we find
       * ourselves at point P.
       *
       * Return value indicates:
       *
       *   1: point lies above the segment (to the left of vertical)
       *   0: point is colinear to segment
       *  -1: point lies below the segment (to the right of vertical)
       */
      comparePoint(point) {
        if (this.isAnEndpoint(point)) return 0;
        const lPt = this.leftSE.point;
        const rPt = this.rightSE.point;
        const v = this.vector();
        if (lPt.x === rPt.x) {
          if (point.x === lPt.x) return 0;
          return point.x < lPt.x ? 1 : -1;
        }
        const yDist = (point.y - lPt.y) / v.y;
        const xFromYDist = lPt.x + yDist * v.x;
        if (point.x === xFromYDist) return 0;
        const xDist = (point.x - lPt.x) / v.x;
        const yFromXDist = lPt.y + xDist * v.y;
        if (point.y === yFromXDist) return 0;
        return point.y < yFromXDist ? -1 : 1;
      }
      /**
       * Given another segment, returns the first non-trivial intersection
       * between the two segments (in terms of sweep line ordering), if it exists.
       *
       * A 'non-trivial' intersection is one that will cause one or both of the
       * segments to be split(). As such, 'trivial' vs. 'non-trivial' intersection:
       *
       *   * endpoint of segA with endpoint of segB --> trivial
       *   * endpoint of segA with point along segB --> non-trivial
       *   * endpoint of segB with point along segA --> non-trivial
       *   * point along segA with point along segB --> non-trivial
       *
       * If no non-trivial intersection exists, return null
       * Else, return null.
       */
      getIntersection(other) {
        const tBbox = this.bbox();
        const oBbox = other.bbox();
        const bboxOverlap = getBboxOverlap(tBbox, oBbox);
        if (bboxOverlap === null) return null;
        const tlp = this.leftSE.point;
        const trp = this.rightSE.point;
        const olp = other.leftSE.point;
        const orp = other.rightSE.point;
        const touchesOtherLSE = isInBbox(tBbox, olp) && this.comparePoint(olp) === 0;
        const touchesThisLSE = isInBbox(oBbox, tlp) && other.comparePoint(tlp) === 0;
        const touchesOtherRSE = isInBbox(tBbox, orp) && this.comparePoint(orp) === 0;
        const touchesThisRSE = isInBbox(oBbox, trp) && other.comparePoint(trp) === 0;
        if (touchesThisLSE && touchesOtherLSE) {
          if (touchesThisRSE && !touchesOtherRSE) return trp;
          if (!touchesThisRSE && touchesOtherRSE) return orp;
          return null;
        }
        if (touchesThisLSE) {
          if (touchesOtherRSE) {
            if (tlp.x === orp.x && tlp.y === orp.y) return null;
          }
          return tlp;
        }
        if (touchesOtherLSE) {
          if (touchesThisRSE) {
            if (trp.x === olp.x && trp.y === olp.y) return null;
          }
          return olp;
        }
        if (touchesThisRSE && touchesOtherRSE) return null;
        if (touchesThisRSE) return trp;
        if (touchesOtherRSE) return orp;
        const pt = intersection$1(tlp, this.vector(), olp, other.vector());
        if (pt === null) return null;
        if (!isInBbox(bboxOverlap, pt)) return null;
        return rounder.round(pt.x, pt.y);
      }
      /**
       * Split the given segment into multiple segments on the given points.
       *  * Each existing segment will retain its leftSE and a new rightSE will be
       *    generated for it.
       *  * A new segment will be generated which will adopt the original segment's
       *    rightSE, and a new leftSE will be generated for it.
       *  * If there are more than two points given to split on, new segments
       *    in the middle will be generated with new leftSE and rightSE's.
       *  * An array of the newly generated SweepEvents will be returned.
       *
       * Warning: input array of points is modified
       */
      split(point) {
        const newEvents = [];
        const alreadyLinked = point.events !== void 0;
        const newLeftSE = new SweepEvent(point, true);
        const newRightSE = new SweepEvent(point, false);
        const oldRightSE = this.rightSE;
        this.replaceRightSE(newRightSE);
        newEvents.push(newRightSE);
        newEvents.push(newLeftSE);
        const newSeg = new _Segment(newLeftSE, oldRightSE, this.rings.slice(), this.windings.slice());
        if (SweepEvent.comparePoints(newSeg.leftSE.point, newSeg.rightSE.point) > 0) {
          newSeg.swapEvents();
        }
        if (SweepEvent.comparePoints(this.leftSE.point, this.rightSE.point) > 0) {
          this.swapEvents();
        }
        if (alreadyLinked) {
          newLeftSE.checkForConsuming();
          newRightSE.checkForConsuming();
        }
        return newEvents;
      }
      /* Swap which event is left and right */
      swapEvents() {
        const tmpEvt = this.rightSE;
        this.rightSE = this.leftSE;
        this.leftSE = tmpEvt;
        this.leftSE.isLeft = true;
        this.rightSE.isLeft = false;
        for (let i = 0, iMax = this.windings.length; i < iMax; i++) {
          this.windings[i] *= -1;
        }
      }
      /* Consume another segment. We take their rings under our wing
       * and mark them as consumed. Use for perfectly overlapping segments */
      consume(other) {
        let consumer = this;
        let consumee = other;
        while (consumer.consumedBy) consumer = consumer.consumedBy;
        while (consumee.consumedBy) consumee = consumee.consumedBy;
        const cmp2 = _Segment.compare(consumer, consumee);
        if (cmp2 === 0) return;
        if (cmp2 > 0) {
          const tmp = consumer;
          consumer = consumee;
          consumee = tmp;
        }
        if (consumer.prev === consumee) {
          const tmp = consumer;
          consumer = consumee;
          consumee = tmp;
        }
        for (let i = 0, iMax = consumee.rings.length; i < iMax; i++) {
          const ring = consumee.rings[i];
          const winding = consumee.windings[i];
          const index2 = consumer.rings.indexOf(ring);
          if (index2 === -1) {
            consumer.rings.push(ring);
            consumer.windings.push(winding);
          } else consumer.windings[index2] += winding;
        }
        consumee.rings = null;
        consumee.windings = null;
        consumee.consumedBy = consumer;
        consumee.leftSE.consumedBy = consumer.leftSE;
        consumee.rightSE.consumedBy = consumer.rightSE;
      }
      /* The first segment previous segment chain that is in the result */
      prevInResult() {
        if (this._prevInResult !== void 0) return this._prevInResult;
        if (!this.prev) this._prevInResult = null;
        else if (this.prev.isInResult()) this._prevInResult = this.prev;
        else this._prevInResult = this.prev.prevInResult();
        return this._prevInResult;
      }
      beforeState() {
        if (this._beforeState !== void 0) return this._beforeState;
        if (!this.prev) this._beforeState = {
          rings: [],
          windings: [],
          multiPolys: []
        };
        else {
          const seg = this.prev.consumedBy || this.prev;
          this._beforeState = seg.afterState();
        }
        return this._beforeState;
      }
      afterState() {
        if (this._afterState !== void 0) return this._afterState;
        const beforeState = this.beforeState();
        this._afterState = {
          rings: beforeState.rings.slice(0),
          windings: beforeState.windings.slice(0),
          multiPolys: []
        };
        const ringsAfter = this._afterState.rings;
        const windingsAfter = this._afterState.windings;
        const mpsAfter = this._afterState.multiPolys;
        for (let i = 0, iMax = this.rings.length; i < iMax; i++) {
          const ring = this.rings[i];
          const winding = this.windings[i];
          const index2 = ringsAfter.indexOf(ring);
          if (index2 === -1) {
            ringsAfter.push(ring);
            windingsAfter.push(winding);
          } else windingsAfter[index2] += winding;
        }
        const polysAfter = [];
        const polysExclude = [];
        for (let i = 0, iMax = ringsAfter.length; i < iMax; i++) {
          if (windingsAfter[i] === 0) continue;
          const ring = ringsAfter[i];
          const poly = ring.poly;
          if (polysExclude.indexOf(poly) !== -1) continue;
          if (ring.isExterior) polysAfter.push(poly);
          else {
            if (polysExclude.indexOf(poly) === -1) polysExclude.push(poly);
            const index2 = polysAfter.indexOf(ring.poly);
            if (index2 !== -1) polysAfter.splice(index2, 1);
          }
        }
        for (let i = 0, iMax = polysAfter.length; i < iMax; i++) {
          const mp = polysAfter[i].multiPoly;
          if (mpsAfter.indexOf(mp) === -1) mpsAfter.push(mp);
        }
        return this._afterState;
      }
      /* Is this segment part of the final result? */
      isInResult() {
        if (this.consumedBy) return false;
        if (this._isInResult !== void 0) return this._isInResult;
        const mpsBefore = this.beforeState().multiPolys;
        const mpsAfter = this.afterState().multiPolys;
        switch (operation.type) {
          case "union": {
            const noBefores = mpsBefore.length === 0;
            const noAfters = mpsAfter.length === 0;
            this._isInResult = noBefores !== noAfters;
            break;
          }
          case "intersection": {
            let least;
            let most;
            if (mpsBefore.length < mpsAfter.length) {
              least = mpsBefore.length;
              most = mpsAfter.length;
            } else {
              least = mpsAfter.length;
              most = mpsBefore.length;
            }
            this._isInResult = most === operation.numMultiPolys && least < most;
            break;
          }
          case "xor": {
            const diff = Math.abs(mpsBefore.length - mpsAfter.length);
            this._isInResult = diff % 2 === 1;
            break;
          }
          case "difference": {
            const isJustSubject = (mps) => mps.length === 1 && mps[0].isSubject;
            this._isInResult = isJustSubject(mpsBefore) !== isJustSubject(mpsAfter);
            break;
          }
          default:
            throw new Error(`Unrecognized operation type found ${operation.type}`);
        }
        return this._isInResult;
      }
    };
    var RingIn = class {
      constructor(geomRing, poly, isExterior) {
        if (!Array.isArray(geomRing) || geomRing.length === 0) {
          throw new Error("Input geometry is not a valid Polygon or MultiPolygon");
        }
        this.poly = poly;
        this.isExterior = isExterior;
        this.segments = [];
        if (typeof geomRing[0][0] !== "number" || typeof geomRing[0][1] !== "number") {
          throw new Error("Input geometry is not a valid Polygon or MultiPolygon");
        }
        const firstPoint = rounder.round(geomRing[0][0], geomRing[0][1]);
        this.bbox = {
          ll: {
            x: firstPoint.x,
            y: firstPoint.y
          },
          ur: {
            x: firstPoint.x,
            y: firstPoint.y
          }
        };
        let prevPoint = firstPoint;
        for (let i = 1, iMax = geomRing.length; i < iMax; i++) {
          if (typeof geomRing[i][0] !== "number" || typeof geomRing[i][1] !== "number") {
            throw new Error("Input geometry is not a valid Polygon or MultiPolygon");
          }
          let point = rounder.round(geomRing[i][0], geomRing[i][1]);
          if (point.x === prevPoint.x && point.y === prevPoint.y) continue;
          this.segments.push(Segment.fromRing(prevPoint, point, this));
          if (point.x < this.bbox.ll.x) this.bbox.ll.x = point.x;
          if (point.y < this.bbox.ll.y) this.bbox.ll.y = point.y;
          if (point.x > this.bbox.ur.x) this.bbox.ur.x = point.x;
          if (point.y > this.bbox.ur.y) this.bbox.ur.y = point.y;
          prevPoint = point;
        }
        if (firstPoint.x !== prevPoint.x || firstPoint.y !== prevPoint.y) {
          this.segments.push(Segment.fromRing(prevPoint, firstPoint, this));
        }
      }
      getSweepEvents() {
        const sweepEvents = [];
        for (let i = 0, iMax = this.segments.length; i < iMax; i++) {
          const segment = this.segments[i];
          sweepEvents.push(segment.leftSE);
          sweepEvents.push(segment.rightSE);
        }
        return sweepEvents;
      }
    };
    var PolyIn = class {
      constructor(geomPoly, multiPoly) {
        if (!Array.isArray(geomPoly)) {
          throw new Error("Input geometry is not a valid Polygon or MultiPolygon");
        }
        this.exteriorRing = new RingIn(geomPoly[0], this, true);
        this.bbox = {
          ll: {
            x: this.exteriorRing.bbox.ll.x,
            y: this.exteriorRing.bbox.ll.y
          },
          ur: {
            x: this.exteriorRing.bbox.ur.x,
            y: this.exteriorRing.bbox.ur.y
          }
        };
        this.interiorRings = [];
        for (let i = 1, iMax = geomPoly.length; i < iMax; i++) {
          const ring = new RingIn(geomPoly[i], this, false);
          if (ring.bbox.ll.x < this.bbox.ll.x) this.bbox.ll.x = ring.bbox.ll.x;
          if (ring.bbox.ll.y < this.bbox.ll.y) this.bbox.ll.y = ring.bbox.ll.y;
          if (ring.bbox.ur.x > this.bbox.ur.x) this.bbox.ur.x = ring.bbox.ur.x;
          if (ring.bbox.ur.y > this.bbox.ur.y) this.bbox.ur.y = ring.bbox.ur.y;
          this.interiorRings.push(ring);
        }
        this.multiPoly = multiPoly;
      }
      getSweepEvents() {
        const sweepEvents = this.exteriorRing.getSweepEvents();
        for (let i = 0, iMax = this.interiorRings.length; i < iMax; i++) {
          const ringSweepEvents = this.interiorRings[i].getSweepEvents();
          for (let j = 0, jMax = ringSweepEvents.length; j < jMax; j++) {
            sweepEvents.push(ringSweepEvents[j]);
          }
        }
        return sweepEvents;
      }
    };
    var MultiPolyIn = class {
      constructor(geom, isSubject) {
        if (!Array.isArray(geom)) {
          throw new Error("Input geometry is not a valid Polygon or MultiPolygon");
        }
        try {
          if (typeof geom[0][0][0] === "number") geom = [geom];
        } catch (ex) {
        }
        this.polys = [];
        this.bbox = {
          ll: {
            x: Number.POSITIVE_INFINITY,
            y: Number.POSITIVE_INFINITY
          },
          ur: {
            x: Number.NEGATIVE_INFINITY,
            y: Number.NEGATIVE_INFINITY
          }
        };
        for (let i = 0, iMax = geom.length; i < iMax; i++) {
          const poly = new PolyIn(geom[i], this);
          if (poly.bbox.ll.x < this.bbox.ll.x) this.bbox.ll.x = poly.bbox.ll.x;
          if (poly.bbox.ll.y < this.bbox.ll.y) this.bbox.ll.y = poly.bbox.ll.y;
          if (poly.bbox.ur.x > this.bbox.ur.x) this.bbox.ur.x = poly.bbox.ur.x;
          if (poly.bbox.ur.y > this.bbox.ur.y) this.bbox.ur.y = poly.bbox.ur.y;
          this.polys.push(poly);
        }
        this.isSubject = isSubject;
      }
      getSweepEvents() {
        const sweepEvents = [];
        for (let i = 0, iMax = this.polys.length; i < iMax; i++) {
          const polySweepEvents = this.polys[i].getSweepEvents();
          for (let j = 0, jMax = polySweepEvents.length; j < jMax; j++) {
            sweepEvents.push(polySweepEvents[j]);
          }
        }
        return sweepEvents;
      }
    };
    var RingOut = class _RingOut {
      /* Given the segments from the sweep line pass, compute & return a series
       * of closed rings from all the segments marked to be part of the result */
      static factory(allSegments) {
        const ringsOut = [];
        for (let i = 0, iMax = allSegments.length; i < iMax; i++) {
          const segment = allSegments[i];
          if (!segment.isInResult() || segment.ringOut) continue;
          let prevEvent = null;
          let event = segment.leftSE;
          let nextEvent = segment.rightSE;
          const events = [event];
          const startingPoint = event.point;
          const intersectionLEs = [];
          while (true) {
            prevEvent = event;
            event = nextEvent;
            events.push(event);
            if (event.point === startingPoint) break;
            while (true) {
              const availableLEs = event.getAvailableLinkedEvents();
              if (availableLEs.length === 0) {
                const firstPt = events[0].point;
                const lastPt = events[events.length - 1].point;
                throw new Error(`Unable to complete output ring starting at [${firstPt.x}, ${firstPt.y}]. Last matching segment found ends at [${lastPt.x}, ${lastPt.y}].`);
              }
              if (availableLEs.length === 1) {
                nextEvent = availableLEs[0].otherSE;
                break;
              }
              let indexLE = null;
              for (let j = 0, jMax = intersectionLEs.length; j < jMax; j++) {
                if (intersectionLEs[j].point === event.point) {
                  indexLE = j;
                  break;
                }
              }
              if (indexLE !== null) {
                const intersectionLE = intersectionLEs.splice(indexLE)[0];
                const ringEvents = events.splice(intersectionLE.index);
                ringEvents.unshift(ringEvents[0].otherSE);
                ringsOut.push(new _RingOut(ringEvents.reverse()));
                continue;
              }
              intersectionLEs.push({
                index: events.length,
                point: event.point
              });
              const comparator = event.getLeftmostComparator(prevEvent);
              nextEvent = availableLEs.sort(comparator)[0].otherSE;
              break;
            }
          }
          ringsOut.push(new _RingOut(events));
        }
        return ringsOut;
      }
      constructor(events) {
        this.events = events;
        for (let i = 0, iMax = events.length; i < iMax; i++) {
          events[i].segment.ringOut = this;
        }
        this.poly = null;
      }
      getGeom() {
        let prevPt = this.events[0].point;
        const points = [prevPt];
        for (let i = 1, iMax = this.events.length - 1; i < iMax; i++) {
          const pt2 = this.events[i].point;
          const nextPt2 = this.events[i + 1].point;
          if (compareVectorAngles(pt2, prevPt, nextPt2) === 0) continue;
          points.push(pt2);
          prevPt = pt2;
        }
        if (points.length === 1) return null;
        const pt = points[0];
        const nextPt = points[1];
        if (compareVectorAngles(pt, prevPt, nextPt) === 0) points.shift();
        points.push(points[0]);
        const step = this.isExteriorRing() ? 1 : -1;
        const iStart = this.isExteriorRing() ? 0 : points.length - 1;
        const iEnd = this.isExteriorRing() ? points.length : -1;
        const orderedPoints = [];
        for (let i = iStart; i != iEnd; i += step) orderedPoints.push([points[i].x, points[i].y]);
        return orderedPoints;
      }
      isExteriorRing() {
        if (this._isExteriorRing === void 0) {
          const enclosing = this.enclosingRing();
          this._isExteriorRing = enclosing ? !enclosing.isExteriorRing() : true;
        }
        return this._isExteriorRing;
      }
      enclosingRing() {
        if (this._enclosingRing === void 0) {
          this._enclosingRing = this._calcEnclosingRing();
        }
        return this._enclosingRing;
      }
      /* Returns the ring that encloses this one, if any */
      _calcEnclosingRing() {
        let leftMostEvt = this.events[0];
        for (let i = 1, iMax = this.events.length; i < iMax; i++) {
          const evt = this.events[i];
          if (SweepEvent.compare(leftMostEvt, evt) > 0) leftMostEvt = evt;
        }
        let prevSeg = leftMostEvt.segment.prevInResult();
        let prevPrevSeg = prevSeg ? prevSeg.prevInResult() : null;
        while (true) {
          if (!prevSeg) return null;
          if (!prevPrevSeg) return prevSeg.ringOut;
          if (prevPrevSeg.ringOut !== prevSeg.ringOut) {
            if (prevPrevSeg.ringOut.enclosingRing() !== prevSeg.ringOut) {
              return prevSeg.ringOut;
            } else return prevSeg.ringOut.enclosingRing();
          }
          prevSeg = prevPrevSeg.prevInResult();
          prevPrevSeg = prevSeg ? prevSeg.prevInResult() : null;
        }
      }
    };
    var PolyOut = class {
      constructor(exteriorRing) {
        this.exteriorRing = exteriorRing;
        exteriorRing.poly = this;
        this.interiorRings = [];
      }
      addInterior(ring) {
        this.interiorRings.push(ring);
        ring.poly = this;
      }
      getGeom() {
        const geom = [this.exteriorRing.getGeom()];
        if (geom[0] === null) return null;
        for (let i = 0, iMax = this.interiorRings.length; i < iMax; i++) {
          const ringGeom = this.interiorRings[i].getGeom();
          if (ringGeom === null) continue;
          geom.push(ringGeom);
        }
        return geom;
      }
    };
    var MultiPolyOut = class {
      constructor(rings) {
        this.rings = rings;
        this.polys = this._composePolys(rings);
      }
      getGeom() {
        const geom = [];
        for (let i = 0, iMax = this.polys.length; i < iMax; i++) {
          const polyGeom = this.polys[i].getGeom();
          if (polyGeom === null) continue;
          geom.push(polyGeom);
        }
        return geom;
      }
      _composePolys(rings) {
        const polys = [];
        for (let i = 0, iMax = rings.length; i < iMax; i++) {
          const ring = rings[i];
          if (ring.poly) continue;
          if (ring.isExteriorRing()) polys.push(new PolyOut(ring));
          else {
            const enclosingRing = ring.enclosingRing();
            if (!enclosingRing.poly) polys.push(new PolyOut(enclosingRing));
            enclosingRing.poly.addInterior(ring);
          }
        }
        return polys;
      }
    };
    var SweepLine = class {
      constructor(queue) {
        let comparator = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : Segment.compare;
        this.queue = queue;
        this.tree = new SplayTree__default["default"](comparator);
        this.segments = [];
      }
      process(event) {
        const segment = event.segment;
        const newEvents = [];
        if (event.consumedBy) {
          if (event.isLeft) this.queue.remove(event.otherSE);
          else this.tree.remove(segment);
          return newEvents;
        }
        const node = event.isLeft ? this.tree.add(segment) : this.tree.find(segment);
        if (!node) throw new Error(`Unable to find segment #${segment.id} [${segment.leftSE.point.x}, ${segment.leftSE.point.y}] -> [${segment.rightSE.point.x}, ${segment.rightSE.point.y}] in SweepLine tree.`);
        let prevNode = node;
        let nextNode = node;
        let prevSeg = void 0;
        let nextSeg = void 0;
        while (prevSeg === void 0) {
          prevNode = this.tree.prev(prevNode);
          if (prevNode === null) prevSeg = null;
          else if (prevNode.key.consumedBy === void 0) prevSeg = prevNode.key;
        }
        while (nextSeg === void 0) {
          nextNode = this.tree.next(nextNode);
          if (nextNode === null) nextSeg = null;
          else if (nextNode.key.consumedBy === void 0) nextSeg = nextNode.key;
        }
        if (event.isLeft) {
          let prevMySplitter = null;
          if (prevSeg) {
            const prevInter = prevSeg.getIntersection(segment);
            if (prevInter !== null) {
              if (!segment.isAnEndpoint(prevInter)) prevMySplitter = prevInter;
              if (!prevSeg.isAnEndpoint(prevInter)) {
                const newEventsFromSplit = this._splitSafely(prevSeg, prevInter);
                for (let i = 0, iMax = newEventsFromSplit.length; i < iMax; i++) {
                  newEvents.push(newEventsFromSplit[i]);
                }
              }
            }
          }
          let nextMySplitter = null;
          if (nextSeg) {
            const nextInter = nextSeg.getIntersection(segment);
            if (nextInter !== null) {
              if (!segment.isAnEndpoint(nextInter)) nextMySplitter = nextInter;
              if (!nextSeg.isAnEndpoint(nextInter)) {
                const newEventsFromSplit = this._splitSafely(nextSeg, nextInter);
                for (let i = 0, iMax = newEventsFromSplit.length; i < iMax; i++) {
                  newEvents.push(newEventsFromSplit[i]);
                }
              }
            }
          }
          if (prevMySplitter !== null || nextMySplitter !== null) {
            let mySplitter = null;
            if (prevMySplitter === null) mySplitter = nextMySplitter;
            else if (nextMySplitter === null) mySplitter = prevMySplitter;
            else {
              const cmpSplitters = SweepEvent.comparePoints(prevMySplitter, nextMySplitter);
              mySplitter = cmpSplitters <= 0 ? prevMySplitter : nextMySplitter;
            }
            this.queue.remove(segment.rightSE);
            newEvents.push(segment.rightSE);
            const newEventsFromSplit = segment.split(mySplitter);
            for (let i = 0, iMax = newEventsFromSplit.length; i < iMax; i++) {
              newEvents.push(newEventsFromSplit[i]);
            }
          }
          if (newEvents.length > 0) {
            this.tree.remove(segment);
            newEvents.push(event);
          } else {
            this.segments.push(segment);
            segment.prev = prevSeg;
          }
        } else {
          if (prevSeg && nextSeg) {
            const inter = prevSeg.getIntersection(nextSeg);
            if (inter !== null) {
              if (!prevSeg.isAnEndpoint(inter)) {
                const newEventsFromSplit = this._splitSafely(prevSeg, inter);
                for (let i = 0, iMax = newEventsFromSplit.length; i < iMax; i++) {
                  newEvents.push(newEventsFromSplit[i]);
                }
              }
              if (!nextSeg.isAnEndpoint(inter)) {
                const newEventsFromSplit = this._splitSafely(nextSeg, inter);
                for (let i = 0, iMax = newEventsFromSplit.length; i < iMax; i++) {
                  newEvents.push(newEventsFromSplit[i]);
                }
              }
            }
          }
          this.tree.remove(segment);
        }
        return newEvents;
      }
      /* Safely split a segment that is currently in the datastructures
       * IE - a segment other than the one that is currently being processed. */
      _splitSafely(seg, pt) {
        this.tree.remove(seg);
        const rightSE = seg.rightSE;
        this.queue.remove(rightSE);
        const newEvents = seg.split(pt);
        newEvents.push(rightSE);
        if (seg.consumedBy === void 0) this.tree.add(seg);
        return newEvents;
      }
    };
    var POLYGON_CLIPPING_MAX_QUEUE_SIZE = typeof process !== "undefined" && process.env.POLYGON_CLIPPING_MAX_QUEUE_SIZE || 1e6;
    var POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS = typeof process !== "undefined" && process.env.POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS || 1e6;
    var Operation = class {
      run(type, geom, moreGeoms) {
        operation.type = type;
        rounder.reset();
        const multipolys = [new MultiPolyIn(geom, true)];
        for (let i = 0, iMax = moreGeoms.length; i < iMax; i++) {
          multipolys.push(new MultiPolyIn(moreGeoms[i], false));
        }
        operation.numMultiPolys = multipolys.length;
        if (operation.type === "difference") {
          const subject = multipolys[0];
          let i = 1;
          while (i < multipolys.length) {
            if (getBboxOverlap(multipolys[i].bbox, subject.bbox) !== null) i++;
            else multipolys.splice(i, 1);
          }
        }
        if (operation.type === "intersection") {
          for (let i = 0, iMax = multipolys.length; i < iMax; i++) {
            const mpA = multipolys[i];
            for (let j = i + 1, jMax = multipolys.length; j < jMax; j++) {
              if (getBboxOverlap(mpA.bbox, multipolys[j].bbox) === null) return [];
            }
          }
        }
        const queue = new SplayTree__default["default"](SweepEvent.compare);
        for (let i = 0, iMax = multipolys.length; i < iMax; i++) {
          const sweepEvents = multipolys[i].getSweepEvents();
          for (let j = 0, jMax = sweepEvents.length; j < jMax; j++) {
            queue.insert(sweepEvents[j]);
            if (queue.size > POLYGON_CLIPPING_MAX_QUEUE_SIZE) {
              throw new Error("Infinite loop when putting segment endpoints in a priority queue (queue size too big).");
            }
          }
        }
        const sweepLine = new SweepLine(queue);
        let prevQueueSize = queue.size;
        let node = queue.pop();
        while (node) {
          const evt = node.key;
          if (queue.size === prevQueueSize) {
            const seg = evt.segment;
            throw new Error(`Unable to pop() ${evt.isLeft ? "left" : "right"} SweepEvent [${evt.point.x}, ${evt.point.y}] from segment #${seg.id} [${seg.leftSE.point.x}, ${seg.leftSE.point.y}] -> [${seg.rightSE.point.x}, ${seg.rightSE.point.y}] from queue.`);
          }
          if (queue.size > POLYGON_CLIPPING_MAX_QUEUE_SIZE) {
            throw new Error("Infinite loop when passing sweep line over endpoints (queue size too big).");
          }
          if (sweepLine.segments.length > POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS) {
            throw new Error("Infinite loop when passing sweep line over endpoints (too many sweep line segments).");
          }
          const newEvents = sweepLine.process(evt);
          for (let i = 0, iMax = newEvents.length; i < iMax; i++) {
            const evt2 = newEvents[i];
            if (evt2.consumedBy === void 0) queue.insert(evt2);
          }
          prevQueueSize = queue.size;
          node = queue.pop();
        }
        rounder.reset();
        const ringsOut = RingOut.factory(sweepLine.segments);
        const result = new MultiPolyOut(ringsOut);
        return result.getGeom();
      }
    };
    var operation = new Operation();
    var union = function(geom) {
      for (var _len = arguments.length, moreGeoms = new Array(_len > 1 ? _len - 1 : 0), _key = 1; _key < _len; _key++) {
        moreGeoms[_key - 1] = arguments[_key];
      }
      return operation.run("union", geom, moreGeoms);
    };
    var intersection = function(geom) {
      for (var _len2 = arguments.length, moreGeoms = new Array(_len2 > 1 ? _len2 - 1 : 0), _key2 = 1; _key2 < _len2; _key2++) {
        moreGeoms[_key2 - 1] = arguments[_key2];
      }
      return operation.run("intersection", geom, moreGeoms);
    };
    var xor = function(geom) {
      for (var _len3 = arguments.length, moreGeoms = new Array(_len3 > 1 ? _len3 - 1 : 0), _key3 = 1; _key3 < _len3; _key3++) {
        moreGeoms[_key3 - 1] = arguments[_key3];
      }
      return operation.run("xor", geom, moreGeoms);
    };
    var difference = function(subjectGeom) {
      for (var _len4 = arguments.length, clippingGeoms = new Array(_len4 > 1 ? _len4 - 1 : 0), _key4 = 1; _key4 < _len4; _key4++) {
        clippingGeoms[_key4 - 1] = arguments[_key4];
      }
      return operation.run("difference", subjectGeom, clippingGeoms);
    };
    var index = {
      union,
      intersection,
      xor,
      difference
    };
    module.exports = index;
  }
});

// src/app/editor/business/plugin.ts
var BUSINESS_PLUGIN_ID = "infinite-canvas";
var BUSINESS_NODE_TYPES = {
  productImage: `${BUSINESS_PLUGIN_ID}.product-image`,
  templateImage: `${BUSINESS_PLUGIN_ID}.template-image`,
  dxf: `${BUSINESS_PLUGIN_ID}.dxf`,
  review: `${BUSINESS_PLUGIN_ID}.review`,
  /** 用料表：多张核对表的汇总（拼接，一行对一行；行带 origin 回指来源） */
  sheet: `${BUSINESS_PLUGIN_ID}.sheet`,
  /**
   * 轮廓（**自动提取专用**）。
   * 用户 2026-11-08 裁定拆成两个节点：
   *   · 轮廓节点 = 机器从图纸提轮廓（本类型）
   *   · 手绘轮廓 = 钢笔工具画（另一个节点类型，本轮不做）
   * 所以本节点**不带任何手绘/挖孔/矩形/布尔能力**。
   */
  contour: `${BUSINESS_PLUGIN_ID}.contour`,
  /**
   * 排版（排样工作台）。
   * 接两条线：核对表（数据：分类/数量/rid）+ DXF 或轮廓（几何）。
   * 一次排一组（按核对表「类别」列分组）；结果可反写利用率到用料表。
   * 连线规则见 businessFlow.ts（dxf/sheet/contour → nesting → costing）。
   */
  nesting: `${BUSINESS_PLUGIN_ID}.nesting`,
  /**
   * 变换（改规格 / 尺寸 / 单价 / 利用率）。
   * 用户 2026-11-10 定稿：独立业务节点，连线 用料表 → 变换 → BOM。
   * 算法逐字移植自 CostPro-AI/src/labor-test/costingTransform.js。
   */
  transform: `${BUSINESS_PLUGIN_ID}.transform`
};

// src/app/editor/business/businessFlow.ts
var FUTURE_NODE_TYPES = {
  contour: BUSINESS_NODE_TYPES.contour,
  nesting: BUSINESS_NODE_TYPES.nesting,
  costing: "infinite-canvas.costing",
  bom: "infinite-canvas.bom"
};
var BUSINESS_ROLE_OF_TYPE = {
  [BUSINESS_NODE_TYPES.productImage]: "product",
  [BUSINESS_NODE_TYPES.templateImage]: "template",
  [BUSINESS_NODE_TYPES.dxf]: "dxf",
  [BUSINESS_NODE_TYPES.review]: "review",
  [BUSINESS_NODE_TYPES.sheet]: "sheet",
  [FUTURE_NODE_TYPES.contour]: "contour",
  [FUTURE_NODE_TYPES.nesting]: "nesting",
  /** 变换：改规格/尺寸/单价/利用率，下游只有 BOM（用户 2026-11-10 定稿） */
  [BUSINESS_NODE_TYPES.transform]: "transform",
  /**
   * ★ 2026-11-17 补漏：`BusinessRole` 声明了 `bom`、`BUSINESS_FLOW` 里也有 `Bom → []`，
   *   但这张映射表当初漏了 bom —— 后果是 `businessRoleOfType(bom)` 返回 null，
   *   BOM 卡被判成"非业务节点"：不能打组、不参与业务判定、连线契约也不校验它。
   *   （由「BOM 是终点没有下游，但两张 BOM 打组完全合理」这条口径测出来的。）
   */
  [FUTURE_NODE_TYPES.bom]: "bom"
};
var BUSINESS_FLOW = {
  [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf],
  [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.contour],
  /**
   * DXF 的下游。
   *
   * ★2026-11-14 撤销一次错误改动：这里曾补过 `contour`，**已退回**。
   *   理由见 contourNodes.tsx 的注释 —— DXF 连到轮廓卡在代码链路上不建帧、
   *   不产轮廓、也不影响绑定，给它开路只会多一条"连上但什么都不发生"的死路。
   *   本项目最忌讳的就是这种：用户连了线、界面没报错、数据却没动。
   */
  [BUSINESS_NODE_TYPES.dxf]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-09 用户口径：**核对表也要能直连排版**。
   *   源项目是 Review → [Contour, Sheet]（排版只从用料表来）；
   *   本项目的业务流是「DXF/轮廓 都过核对表，再由核对表把 分类+数量 交给排版」，
   *   所以把 nesting 加进核对表的下游。
   */
  [BUSINESS_NODE_TYPES.review]: [FUTURE_NODE_TYPES.contour, BUSINESS_NODE_TYPES.sheet, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：**用料表不再是排版的上游**。
   *   依据（代码本来就是这样，只是连线没摆对）：queries.ts:273-278
   *     「数据（分类/名称/尺寸/数量/行身份）来自核对表的行；几何来自 DXF 或轮廓」
   *     —— layoutModelOf 根本不读用料表。
   *   用料表的下游只有 BOM（将来加「变换」后是 变换 → BOM）。
   */
  /*
   * 用料表的下游：变换 / BOM / **排版**。
   * ★ 排版是 2026-11-11 补回来的 —— 原先只剩 [transform, bom]：
   *   做「用料表→变换→BOM」那条链时把 nesting 覆盖掉了（不是新增，是替换），
   *   结果从用料表拉线到空白处，菜单里根本不出现「排版」，用户接不上一维排版的数据源。
   *
   * ⚠ 这里只修「菜单给不给建」；「数据进哪个口」由节点声明的 ports 契约管
   *   （见 register.ts 的 BusinessPortSemantics）。
   */
  [BUSINESS_NODE_TYPES.sheet]: [
    BUSINESS_NODE_TYPES.transform,
    FUTURE_NODE_TYPES.bom,
    FUTURE_NODE_TYPES.nesting,
    /**
     * ★ 2026-11-14 补：用料表 → **轮廓**。
     *
     * 用户原话："端口只有核对表，但是连核对表也能实现，语义模糊"。
     * 实际是两处不一致：
     *   · 轮廓卡的 rows 口 accepts 只写 review（拉线吸附时用料表没候选）
     *   · 这里用料表的下游又没有 contour（下拉菜单里根本不给建这条线）
     * 而轮廓卡读行看的是 `sourceKind === "rows"`（contour.ts:60 起），
     * 核对表与用料表产的是**同一套 12 列行** → 数据侧本来就通，只是声明挡住了。
     *
     * 为什么必须允许：用料表 = 多张核对表的汇总，占位规划/矩形轮廓直接从汇总走
     * 才不用一张张核对表去连（用户 2026-11-14 要的"用料表直接自动创建矩形轮廓"）。
     */
    FUTURE_NODE_TYPES.contour
  ],
  /**
   * ★ 2026-11-10 用户定稿：变换 → BOM。
   *   变换的输出是与用料表**同构的 12 列行**（bomNodes.tsx 注释：
   *   「BOM 输入允许来自用料表 或 变换，同一套 12 列行契约，下游不用关心是谁」），
   *   所以 BOM 卡一行都不用改。
   *   用料表仍然可以直连 BOM（保留两条路）。
   */
  [BUSINESS_NODE_TYPES.transform]: [FUTURE_NODE_TYPES.bom],
  /**
   * ⚠ 这一条是**我们新增**，源项目 BUSINESS_FLOW 里没有 Contour 作为 key。
   * 理由（合理但是推断，不是抄）：轮廓的产物是排版/算料的输入。
   * 用户尚未裁定要不要留（已上报）；留着不会造成错误行为（nesting 未注册 → 菜单过滤掉），
   * 但**不能假装它是源项目口径**，所以在这里明写。
   */
  [FUTURE_NODE_TYPES.contour]: [FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：排版 → 变换（**利用率注入链首**）。
   *
   * 这里原本是"排版直连 BOM 的中间状态"，注释写着"等变换节点建好就改成指向变换，
   * 利用率注入的唯一入口是变换节点（甲方案）" —— 变换节点已建好，按定稿落地。
   *
   * 数据怎么走（用户 2026-11-10 第二轮确认「反写利用率属于变换一种」）：
   *   排版产出「每类物料的材料利用率」→（见 flow/producers.ts 的 nestingProducer）
   *   → 变换自动变成 setUtil 操作 → BOM。
   *   不再跨节点改用料表：断线即失效、每一类可单独撤销、上游不被污染。
   */
  [FUTURE_NODE_TYPES.nesting]: [BUSINESS_NODE_TYPES.transform],
  [FUTURE_NODE_TYPES.bom]: []
};

// src/app/editor/business/nodeLabels.ts
var LABEL_PRESETS = [
  { id: "canvas_label_preset_pending_check", name: "\u5F85\u6838\u5BF9", color: "#F7A74B", order: 0 },
  { id: "canvas_label_preset_checked", name: "\u5DF2\u6838\u5BF9", color: "#52992E", order: 1 },
  { id: "canvas_label_preset_needs_changes", name: "\u9700\u4FEE\u6539", color: "#F64E4B", order: 2 },
  { id: "canvas_label_preset_final", name: "\u5DF2\u5B9A\u7A3F", color: "#2698FF", order: 3 },
  { id: "canvas_label_preset_focus", name: "\u91CD\u70B9", color: "#9059FF", order: 4 }
];
var LABEL_PALETTE = LABEL_PRESETS.map((p) => p.color);
var PRESET_IDS = new Set(LABEL_PRESETS.map((p) => p.id));

// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS = [
  // 列顺序 = **老项目（CostPro-AI）的 12 列口径**（`AIAssistant.jsx:224`）：
  // 类别 名称 子部件名称 尺寸 数量 包板 等份 备注 利用率 单价 拆分 **工艺**
  // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，老项目就是这个）。
  { key: "category", zh: "\u7C7B\u522B", recognized: true },
  { key: "name", zh: "\u540D\u79F0", recognized: true },
  { key: "subPart", zh: "\u5B50\u90E8\u4EF6\u540D\u79F0", recognized: true },
  { key: "size", zh: "\u5C3A\u5BF8", recognized: true },
  { key: "qty", zh: "\u6570\u91CF", recognized: true },
  { key: "board", zh: "\u5305\u677F", recognized: false },
  { key: "portions", zh: "\u7B49\u4EFD", recognized: false },
  { key: "remark", zh: "\u5907\u6CE8", recognized: false },
  { key: "utilization", zh: "\u5229\u7528\u7387", recognized: false },
  { key: "unitPrice", zh: "\u5355\u4EF7", recognized: false },
  { key: "split", zh: "\u62C6\u5206", recognized: false },
  { key: "process", zh: "\u5DE5\u827A", recognized: true }
];
var REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
var COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
var REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
var FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);

// src/app/editor/business/layout/metrics.ts
var NUL = String.fromCharCode(0);
function sheetDisplayOrder(nestOrders, count) {
  const identity = Array.from({ length: Math.max(0, count) }, (_, i) => i);
  if (!nestOrders || count <= 1) return identity;
  const keys = identity.map((i) => Number(nestOrders[i]));
  if (!keys.every((k) => Number.isFinite(k)) || new Set(keys).size !== keys.length) return identity;
  return identity.slice().sort((a, b) => keys[a] - keys[b]);
}

// src/app/editor/business/layout/virtualStrip.ts
var SHEET_GAP_MM = 100;
function normalizePolygonToOrigin(points) {
  if (!points.length) return [];
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of points) {
    if (Number.isFinite(x) && x < minX) minX = x;
    if (Number.isFinite(y) && y < minY) minY = y;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return [];
  return points.map(([x, y]) => [x - minX, y - minY]);
}
function buildVirtualStrip(placements, mode, plateL, plateW, edge, sheetCount, perContainerW, offsets, nestOrders) {
  const L = Math.max(1, plateL);
  const W = Math.max(1, plateW);
  const e = Math.max(0, edge);
  const isSheets = mode === "sheets";
  const usedMaxBin = placements.length ? Math.max(...placements.map((p) => p.bin)) : 0;
  const count = Math.max(1, sheetCount, usedMaxBin + 1);
  const g = SHEET_GAP_MM;
  const srcW = (i) => {
    const w = perContainerW?.[i];
    return Number.isFinite(Number(w)) && Number(w) > 0 ? Number(w) : L;
  };
  const offs = isSheets ? Array.isArray(offsets) && offsets.length === count && offsets.every((v) => Number.isFinite(Number(v))) ? offsets.map(Number) : (() => {
    const out2 = new Array(count).fill(0);
    let cursor = 0;
    for (const i of sheetDisplayOrder(nestOrders, count)) {
      out2[i] = cursor;
      cursor += srcW(i) + g;
    }
    return out2;
  })() : [0];
  const plates = isSheets ? Array.from({ length: count }, (_, i) => ({ index: i, x: offs[i], w: srcW(i), h: W })) : [{ index: 0, x: 0, w: L, h: W }];
  const out = placements.map((p) => {
    const plateX = isSheets ? offs[Math.min(Math.max(0, p.bin), offs.length - 1)] : 0;
    return {
      ...p,
      xMm: p.xMm + plateX + e,
      yMm: p.yMm + e
    };
  });
  const width = isSheets ? Math.max(1, ...plates.map((p) => p.x + p.w), (count - 1) * (L + g) + L) : L;
  return { placements: out, plates, width, height: W, offsets: offs };
}

// src/app/editor/business/layout/overlaps.ts
var import_polygon_clipping = __toESM(require_polygon_clipping_cjs(), 1);

// src/app/editor/business/layout/parse.ts
function identityOf(raw, ridByIndex) {
  const rawName = typeof raw.name === "string" ? raw.name : "";
  if (rawName) {
    const hash = rawName.indexOf("#");
    if (hash > 0) {
      const n = Number(rawName.slice(hash + 1));
      return { rid: rawName.slice(0, hash), copyIndex: Number.isFinite(n) ? n : null };
    }
    return { rid: rawName, copyIndex: null };
  }
  const idx = Number(raw.id ?? raw.item_id);
  if (Number.isFinite(idx) && ridByIndex[idx]) return { rid: ridByIndex[idx], copyIndex: null };
  return { rid: "", copyIndex: null };
}
function placementOf(raw, ridByIndex, fallbackCopy, bin) {
  const { rid, copyIndex } = identityOf(raw, ridByIndex);
  if (!rid) return null;
  const tr = raw.translation;
  let xMm = NaN;
  let yMm = NaN;
  if (Array.isArray(tr) && tr.length >= 2) {
    xMm = Number(tr[0]);
    yMm = Number(tr[1]);
  }
  if (!Number.isFinite(xMm) || !Number.isFinite(yMm)) {
    const pts = raw.points;
    if (!Array.isArray(pts) || !pts.length) return null;
    const xs = [];
    const ys = [];
    for (const q of pts) {
      if (!Array.isArray(q)) continue;
      const x = Number(q[0]);
      const y = Number(q[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        xs.push(x);
        ys.push(y);
      }
    }
    if (!xs.length) return null;
    xMm = Math.min(...xs);
    yMm = Math.min(...ys);
  }
  const angleRaw = Number(raw.rotation ?? raw.angle ?? raw.angleDeg ?? 0);
  const reflected = raw.reflected;
  return {
    rid,
    copyIndex: copyIndex ?? fallbackCopy,
    xMm,
    yMm,
    angleDeg: Number.isFinite(angleRaw) ? Number(angleRaw.toFixed(4)) : 0,
    ...reflected === true ? { reflected: true } : {},
    bin: binOfRaw(raw, bin)
  };
}
function maxXOfPl(raw) {
  const pts = raw.points;
  if (!Array.isArray(pts) || !pts.length) return null;
  let mx = -Infinity;
  for (const q of pts) {
    if (!Array.isArray(q)) continue;
    const x = Number(q[0]);
    if (Number.isFinite(x) && x > mx) mx = x;
  }
  return Number.isFinite(mx) ? mx : null;
}
function plateStatOf(st, i) {
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : void 0;
  };
  return {
    index: num(st.index) ?? i + 1,
    name: st.name ? String(st.name) : void 0,
    items: num(st.partCount) ?? 0,
    utilization: num(st.utilization),
    fillDensity: num(st.fillDensity),
    nestLengthMm: num(st.nestLengthMm),
    partAreaMm2: num(st.partAreaMm2),
    sheetAreaMm2: num(st.sheetAreaMm2),
    hasOffcut: st.hasOffcut === true,
    /**
     * 官方板尺寸（mm）—— 左上角引号里那串 `'2440x1220'` 就是它。
     * 后端 nestStats.js:115 产 `sheetDims: {w,h}`，这里原样透传，不换算、不猜。
     */
    ...st.sheetDims && typeof st.sheetDims === "object" ? { sheetDims: st.sheetDims } : {},
    /**
     * 后端给了就照用；**没给就留 undefined**（不填 false、不按末尾猜）。
     * 下游只经 metrics.lastSheetOf 消费（需同时有 nestOrder 才算可信）。
     */
    ...typeof st.isLast === "boolean" ? { isLast: st.isLast } : {},
    /** 引擎实际出板位次（新后端才有；lastSheetOf 凭它认定 isLast 可信）*/
    ...num(st.nestOrder) != null ? { nestOrder: num(st.nestOrder) } : {}
  };
}
function assignCopyIndex(list) {
  const seen = /* @__PURE__ */ new Map();
  return list.map((p) => {
    const used = seen.get(p.rid) ?? -1;
    const next = p.copyIndex != null && p.copyIndex > used ? p.copyIndex : used + 1;
    seen.set(p.rid, next);
    return { ...p, copyIndex: next };
  });
}
function binOfRaw(raw, fallback) {
  const n = Number(raw.sheetIndex ?? raw.sheet ?? fallback);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}
function collectRaw(items, ridByIndex, bin) {
  const out = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw;
    if (r.transformation && !r.points) {
      const idx = Number(r.item_id);
      const rid = ridByIndex[idx] ?? "";
      if (!rid) continue;
      const t = r.transformation;
      out.push({
        rid,
        copyIndex: 0,
        xMm: Number(t.translation?.[0] ?? 0) || 0,
        yMm: Number(t.translation?.[1] ?? 0) || 0,
        angleDeg: Number(t.rotation ?? 0) || 0,
        ...t.reflected === true ? { reflected: true } : {},
        bin: binOfRaw(r, bin)
      });
      continue;
    }
    const one = placementOf(r, ridByIndex, 0, bin);
    if (one) out.push(one);
  }
  return out;
}
function rotatedMaxXOf(points, angleDeg) {
  if (!Array.isArray(points) || !points.length) return null;
  const rad = (Number(angleDeg) || 0) * (Math.PI / 180);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let mx = -Infinity;
  for (const q of points) {
    if (!Array.isArray(q)) continue;
    const x = Number(q[0]);
    const y = Number(q[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const rx = x * cos - y * sin;
    if (rx > mx) mx = rx;
  }
  return Number.isFinite(mx) ? mx : null;
}
function rightEdgeOf(raw, ridByIndex, partPoints) {
  const fromPoints = maxXOfPl(raw);
  if (fromPoints != null) return fromPoints;
  const tf = raw.transformation;
  const tr = raw.translation ?? tf?.translation;
  const x = Number(tr?.[0]);
  if (!Number.isFinite(x)) return null;
  const angle = Number(raw.rotation ?? tf?.rotation ?? raw.angle ?? raw.angleDeg ?? 0) || 0;
  const reflected = raw.reflected === true || tf?.reflected === true;
  const { rid } = identityOf(raw, ridByIndex);
  const idx = rid ? ridByIndex.indexOf(rid) : -1;
  const base = idx >= 0 ? partPoints?.[idx] : void 0;
  const pts = base && reflected ? base.map(([px, py]) => [px, -py]) : base;
  const span = pts ? rotatedMaxXOf(pts, angle) : null;
  return span == null ? x : x + span;
}

// src/app/editor/business/layout/place.ts
function stripContextOf(request) {
  const isSheets = request.mode === "sheets";
  const perContainerW = Array.isArray(request.containers) && request.containers.length ? request.containers.map((poly) => {
    let mn = Infinity;
    let mx = -Infinity;
    for (const q of poly) {
      const x = Number(Array.isArray(q) ? q[0] : 0);
      if (!Number.isFinite(x)) continue;
      if (x < mn) mn = x;
      if (x > mx) mx = x;
    }
    return Number.isFinite(mn) && mx > mn ? mx - mn : 0;
  }) : void 0;
  const partPoints = (request.parts ?? []).map((p) => normalizePolygonToOrigin(p.points ?? []));
  return {
    mode: request.mode,
    plateL: isSheets ? request.binLength : request.materialLengthMm ?? request.binLength,
    plateW: request.binWidth,
    edge: request.edgeSpacingMm,
    ...perContainerW ? { perContainerW } : {},
    /* sparrow 不返回官方 offsets（后端只有 NestFab 的 refX）→ 这里不给，走兜底 */
    ...partPoints.length ? { partPoints } : {}
  };
}
function buildPlateMetas(bins, rawList, edge, plateCount, placements, geom) {
  const rawByBin = /* @__PURE__ */ new Map();
  for (let i = 0; i < rawList.length; i += 1) {
    const raw = rawList[i];
    const binRaw = Number(raw.sheetIndex ?? raw.sheet ?? 0);
    const bin = Number.isFinite(binRaw) ? Math.max(0, Math.trunc(binRaw)) : 0;
    const right = rightEdgeOf(raw, geom?.ridByIndex ?? [], geom?.partPoints ?? null);
    if (right != null && right > (rawByBin.get(bin) ?? 0)) rawByBin.set(bin, right);
  }
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : void 0;
  };
  return Array.from({ length: plateCount }, (_unused, i) => {
    const inPlate = placements.filter((p) => p.bin === i);
    const bin = bins[i] ?? {};
    const agg = /* @__PURE__ */ new Map();
    for (const p of inPlate) agg.set(p.rid, (agg.get(p.rid) ?? 0) + 1);
    return {
      /* 后端逐板统计字段（含 isLast / nestOrder 原样透传）与预览同一个映射 */
      ...plateStatOf(bin, i),
      items: inPlate.length,
      parts: [...agg.entries()].map(([name, qty]) => ({ name, qty })),
      /*
       * ★ 2026-11-15：**已排长度优先用后端官方值 nestLengthMm**，前端几何只作退路。
       *
       * 为什么（实测）：前端自算右沿要懂"零件怎么旋转"，而 candidate 帧与最终帧给的
       *   原料不同（一个只有 transformation、一个有旋转后的 points）→ 同一个解算出
       *   两个值（best=1020.01 vs final=420.01），落库后反写利用率就不一致。
       *   后端 nestStats 的 nestLengthMm 两帧都算得出 420.01，且**已经含边距**
       *   （nestStats.js 里加过 edge），与用量口径同源。
       *   所以：引擎给的事实优先，前端量算是兜底 —— 这也正是"用后端返回的数据计算"。
       */
      usedMm: (() => {
        const official = num(bin.nestLengthMm);
        if (official != null && official > 0) return Math.round(official * 100) / 100;
        return Math.round(((rawByBin.get(i) ?? 0) + edge) * 100) / 100;
      })()
    };
  });
}
function resultLikeOfEvent(record) {
  const solution = record.solution ?? {};
  const placements = [];
  const layouts = Array.isArray(solution.layouts) ? solution.layouts : null;
  if (layouts) {
    layouts.forEach((layout, binIdx) => {
      const items = layout && Array.isArray(layout.placed_items) ? layout.placed_items : [];
      for (const item of items) placements.push({ ...item, sheetIndex: binIdx });
    });
  } else {
    const layout = solution.layout ?? {};
    const items = Array.isArray(layout.placed_items) ? layout.placed_items : [];
    for (const item of items) placements.push({ ...item, sheetIndex: 0 });
  }
  return {
    placements,
    /* 板数与条带长：事件里在顶层 costpro* 字段上（protocol.ts:28-31,50-51）*/
    sheets: record.costproSheets,
    /*
     * ★ 2026-11-15：套数也要透传，否则中间帧落库后 sets 恒为 1
     *   （实测 best.sets=1 vs final.sets=2）→ 排版用量不除套数 → 反写偏 N 倍。
     *   后端两个引擎都已在 result 里回显 sets，事件帧同样带（protocol 层原样传）。
     */
    sets: record.sets,
    stripWidth: record.costproStripWidth ?? solution.strip_width,
    costproSheets: record.costproSheets,
    costproPlateL: record.costproPlateL,
    costproPlateW: record.costproPlateW,
    costproGap: record.costproGap,
    costproSheetOffsets: record.costproSheetOffsets,
    costproContainers: record.costproContainers,
    costproPlates: record.costproPlates,
    costproStripWidth: record.costproStripWidth,
    costproStripLength: record.costproStripLength,
    nestSummary: record.nestSummary,
    nestStats: record.nestStats,
    /*
     * ★ 2026-11-10 修：逐板统计的**键名对齐**。
     *   candidate/live 帧里它叫 `nestStats`（后端 sparrowNativeService.js:759 与
     *   nestfabStreamService.js:362 都叫这个名字），而本文件的 normalizeOutcome
     *   只读 `resultRaw.bins`（L253）—— 两个名字对不上 → 归一化永远拿到空数组
     *   → nestSummary 汇总不出来 → 面板显示「0.00%, 1mm」、变换拿不到利用率。
     *   最终 result 里叫 `bins`，所以两处都要能读；这里把事件里的名字映射过去。
     */
    bins: record.nestStats,
    unplaced: record.unplaced,
    containerOverflow: record.containerOverflow
  };
}
function normalizeOutcome(resultRaw, ctx, ridByIndex) {
  const rawList = Array.isArray(resultRaw.placements) ? resultRaw.placements : [];
  const raw = collectRaw(rawList, ridByIndex, 0);
  if (!raw.length) return null;
  const withCopy = assignCopyIndex(raw);
  const sheetsRaw = Number(resultRaw.sheets);
  const sheetCount = Number.isFinite(sheetsRaw) && sheetsRaw > 0 ? Math.trunc(sheetsRaw) : Math.max(...withCopy.map((p) => p.bin)) + 1;
  const backendStripWidth = Number(resultRaw.stripWidth ?? resultRaw.strip_width ?? 0) || 0;
  const realSheets = ctx.mode === "strip" ? 1 : Number.isFinite(sheetsRaw) && sheetsRaw > 0 ? Math.trunc(sheetsRaw) : sheetCount;
  const officialBins = Array.isArray(resultRaw.bins) ? resultRaw.bins : [];
  const strip = buildVirtualStrip(
    withCopy,
    ctx.mode,
    ctx.plateL,
    ctx.plateW,
    ctx.edge,
    sheetCount,
    ctx.perContainerW,
    ctx.offsets,
    officialBins.map((b, i) => plateStatOf(b ?? {}, i).nestOrder)
  );
  const plates = buildPlateMetas(
    officialBins,
    rawList,
    ctx.edge,
    strip.plates.length,
    strip.placements,
    { ridByIndex, partPoints: ctx.partPoints }
  );
  const backendSummary = resultRaw.nestSummary;
  const nestSummary = (() => {
    if (backendSummary && typeof backendSummary === "object") {
      const nm = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      };
      return {
        sheetsUsed: nm(backendSummary.sheetsUsed),
        nests: nm(backendSummary.nests),
        partsNested: nm(backendSummary.partsNested),
        totalPartAreaMm2: nm(backendSummary.totalPartAreaMm2),
        usedSheetAreaMm2: nm(backendSummary.usedSheetAreaMm2),
        utilization: nm(backendSummary.utilization),
        nestLengthMm: nm(backendSummary.nestLengthMm),
        nestEfficiency: null
      };
    }
    const list = officialBins.filter(Boolean);
    if (!list.length) return void 0;
    const usedList = list.filter((b) => (Number(b.partCount) || 0) > 0);
    const totalPart = list.reduce((n, b) => n + (Number(b.partAreaMm2) || 0), 0);
    const usedArea = usedList.reduce((n, b) => n + (Number(b.sheetAreaMm2) || 0), 0);
    return {
      sheetsUsed: usedList.length,
      nests: strip.plates.length,
      partsNested: list.reduce((n, b) => n + (Number(b.partCount) || 0), 0),
      totalPartAreaMm2: Math.round(totalPart),
      usedSheetAreaMm2: Math.round(usedArea),
      utilization: usedArea > 0 ? totalPart / usedArea * 100 : 0,
      nestLengthMm: list.reduce((n, b) => n + (Number(b.nestLengthMm) || 0), 0),
      nestEfficiency: null
    };
  })();
  const engineRaw = String(resultRaw.engine ?? "").toLowerCase();
  return {
    engine: engineRaw.includes("nestfab") ? "nestfab" : "sparrow",
    mode: ctx.mode,
    /* sheets = 实际板数（报表口径）*/
    sheets: realSheets,
    /**
     * 套数 = **后端回显的请求值**（NestingRequest.sets）。
     * 缺字段时按 1，但**绝不回退到界面 params.sets** ——
     * 那样会把"当前参数"又请回来（用户实测：改套数不重排，反写跟着飘）。
     * 老结果没有这个字段 → 由 producer 判"缺数据"并明确提示，不猜。
     */
    sets: Math.max(1, Math.trunc(Number(resultRaw.sets) || 0) || 1),
    density: Number(resultRaw.density ?? 0) || 0,
    /* stripWidth = 后端条带总长（条带模式）；板材模式下它是单板宽，画框用 costproPlateL */
    stripWidth: backendStripWidth || strip.width,
    stripHeight: strip.height,
    placements: strip.placements,
    elapsedMs: Number(resultRaw.elapsedMs ?? 0) || 0,
    unplaced: Math.max(0, Math.trunc(Number(resultRaw.unplaced ?? 0) || 0)),
    /* costproSheets = 画几个框（板材 N 个 / 条带 1 个）*/
    costproSheets: strip.plates.length,
    costproPlateL: ctx.plateL,
    costproPlateW: ctx.plateW,
    costproGap: ctx.mode === "sheets" ? 100 : 0,
    costproStripLength: ctx.mode === "sheets" ? void 0 : ctx.plateL,
    costproPlates: plates,
    /* 每张板的 X 起点（与 buildVirtualStrip 摆零件用的是同一套）*/
    costproSheetOffsets: strip.offsets,
    ...nestSummary ? { nestSummary } : {},
    /* ── 不规则容器（后端 sparrowNativeService.js:1020-1021 / :981）──
       · containers：逐容器外接框。后端在容器模式下**用它们覆盖了 binWidth/binLength**（:568-575），
         所以画布尺寸必须信这个，不能信用户填的板宽板长。
       · containerOverflow：落在轮廓外的件数（引擎改善阶段已知问题）→ >0 提示用户。*/
    ...Array.isArray(resultRaw.stats?.containers) && resultRaw.stats.containers.length ? {
      costproContainers: resultRaw.stats.containers.map((c, i) => ({
        index: Number(c.index) || i,
        w: Number(c.w) || 0,
        h: Number(c.h) || 0,
        area: Number(c.area) || 0
      }))
    } : {},
    ...Number(resultRaw.containerOverflow) > 0 ? { containerOverflow: Math.trunc(Number(resultRaw.containerOverflow)) } : {},
    /* 条带可用宽度 = binWidth − 2×edge（solver.worker.ts:729 同式；板材模式无此概念）*/
    ...ctx.mode === "strip" ? { costproStripWidth: Math.max(1, ctx.plateW - 2 * ctx.edge) } : {}
  };
}

// scripts/assert-layout-normalize.ts
var pass = 0;
var failures = [];
function eq(name, actual, expected, evidence) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${a}
    \u671F\u671B=${b}
    \u4F9D\u636E=${evidence}`);
}
function near(name, actual, expected, eps, evidence) {
  if (Math.abs(actual - expected) <= eps) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${actual}
    \u671F\u671B=${expected}\xB1${eps}
    \u4F9D\u636E=${evidence}`);
}
var square = (x, y) => [
  [x, y],
  [x + 10, y],
  [x + 10, y + 10],
  [x, y + 10]
];
{
  const raw = {
    engine: "sparrow-native",
    sheets: 2,
    density: 0.8,
    stripWidth: 4880,
    elapsedMs: 1234,
    unplaced: 0,
    /* 后端是百分数（sparrowNativeService.js:508 `* 100`）*/
    utilization: 76.56,
    placements: [
      {
        key: "0-0",
        id: 0,
        name: "r1",
        /* ★ rotation 是**度**（sparrowNativeService.js:448 取值，:452 后端自己转弧度）*/
        rotation: 90,
        translation: [10, 20],
        sheetIndex: 0,
        points: square(10, 20),
        areaMm2: 100
      },
      {
        key: "0-1",
        id: 0,
        name: "r1",
        rotation: 0,
        translation: [40, 20],
        sheetIndex: 1,
        points: square(40, 20),
        areaMm2: 100
      }
    ]
  };
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2e3, edgeSpacingMm: 0 });
  const out = normalizeOutcome(raw, ctx, ["r1"]);
  if (!out) {
    failures.push("sparrow \u5F52\u4E00\u5316\u8FD4\u56DE null\uFF08\u4E0D\u5E94\u8BE5\uFF09");
  } else {
    near("\u540E\u7AEF\u5BC6\u5EA6\u539F\u6837\u4FDD\u7559", out.density, 0.8, 1e-9, "solution.density \u539F\u6837\u900F\u4F20\uFF0C\u4E0D\u5F53\u5229\u7528\u7387\u7528");
    eq("\u6761\u5E26\u5F20\u6570 = 1\uFF08\u4E0D\u6309\u95E8\u5E45\u5207\u6BB5\uFF09", out.sheets, 1, "sparrowNativeService.js \u6761\u5E26\u6574\u6761\u4E00\u5F20");
    eq("\u6761\u5E26\u603B\u957F", out.stripWidth, 4880, "sparrowNativeService.js:495");
    eq("\u4EF6\u6570", out.placements.length, 2, "\u4E24\u4EF6\u90FD\u8981\u4FDD\u7559");
    eq("\u7B2C\u4E00\u4EF6\u89D2\u5EA6\u539F\u6837\uFF08\u5EA6\uFF0C\u4E0D\u6362\u7B97\uFF09", out.placements[0].angleDeg, 90, "sparrowNativeService.js:448 rotation \u5373\u5EA6");
    eq("\u7B2C\u4E00\u4EF6 x", out.placements[0].xMm, 10, "translation[0]");
    eq("\u7B2C\u4E00\u4EF6 y", out.placements[0].yMm, 20, "translation[1]");
    eq("\u7B2C\u4E00\u4EF6\u677F\u53F7", out.placements[0].bin, 0, "sheetIndex");
    eq("\u7B2C\u4E8C\u4EF6\u677F\u53F7", out.placements[1].bin, 1, "sheetIndex");
    eq(
      "\u540C rid \u4E24\u4EF6\u7684 copyIndex",
      out.placements.map((p) => p.copyIndex),
      [0, 1],
      "qty>1 \u65F6\u540E\u7AEF\u5C55\u5F00\u6210\u591A\u4EF6\uFF08\u7528\u6237\u53E3\u5F84 2026-11-09 \u786E\u8BA4\uFF09"
    );
  }
}
{
  const raw = {
    engine: "nestfab",
    sheets: 1,
    density: 0.62,
    stripWidth: 1220,
    elapsedMs: 2e3,
    unplaced: 1,
    utilization: 62.5,
    placements: [
      {
        name: "r9#0",
        rotation: 45,
        translation: [5, 6],
        sheetIndex: 0,
        points: square(5, 6),
        areaMm2: 100
      },
      {
        name: "r9#1",
        rotation: 0,
        translation: [50, 6],
        sheetIndex: 0,
        points: square(50, 6),
        areaMm2: 100
      }
    ]
  };
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2e3, edgeSpacingMm: 0 });
  const out = normalizeOutcome(raw, ctx, []);
  if (!out) {
    failures.push("nestfab \u5F52\u4E00\u5316\u8FD4\u56DE null\uFF08\u4E0D\u5E94\u8BE5\uFF09");
  } else {
    eq("nestfab \u89D2\u5EA6\u4E0D\u6362\u7B97\uFF08\u5DF2\u662F\u5EA6\uFF09", out.placements[0].angleDeg, 45, "nestfabService.js parseResultCSV \u5DF2 \xD7180/\u03C0");
    eq("nestfab rid \u4ECE name \u62C6\u51FA", out.placements[0].rid, "r9", "name \u5F62\u5982 rid#copyIndex");
    eq(
      "nestfab copyIndex \u53D6 #\u540E\u6570\u5B57",
      out.placements.map((p) => p.copyIndex),
      [0, 1],
      "nestfabStreamService.js:100 `name = base#q`"
    );
    eq("unplaced \u900F\u4F20", out.unplaced, 1, "nestfabStreamService.js:383");
    eq("\u5F15\u64CE\u540D\u5F52\u4E00\u5316", out.engine, "nestfab", "");
  }
}
{
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2e3, edgeSpacingMm: 0 });
  const out = normalizeOutcome({ placements: [] }, ctx, []);
  eq("\u7A7A\u7ED3\u679C \u2192 null", out, null, "\u4E0A\u5C42\u636E\u6B64\u63D0\u793A\u300C\u96F6\u4EF6\u53EF\u80FD\u5168\u90E8\u6CA1\u6392\u8FDB\u53BB\u300D");
}
{
  const raw = {
    engine: "sparrow-native",
    mode: "sheets",
    sheets: 2,
    utilization: 80,
    density: 0.8,
    stripWidth: 2440,
    elapsedMs: 100,
    unplaced: 0,
    placements: [
      {
        name: "rA",
        translation: [100, 0],
        rotation: 0,
        sheetIndex: 0,
        points: [[100, 0], [150, 0], [150, 40], [100, 40]]
      },
      {
        name: "rB",
        translation: [20, 0],
        rotation: 0,
        sheetIndex: 1,
        points: [[20, 0], [35, 0], [35, 30], [20, 30]]
      }
    ],
    /* 后端 nestStats.js:104-123 的 bins 形状（利用率/密度都是百分数）*/
    bins: [
      /* 后端按引擎实际出板顺序标：入参第 1 张实际是第 2 个出板 → 它是最后一张 */
      {
        index: 1,
        nestOrder: 2,
        isLast: true,
        name: "Sheet 1",
        partCount: 1,
        utilization: 88.5,
        fillDensity: 91.2,
        nestLengthMm: 150,
        partAreaMm2: 2e6,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      },
      {
        index: 2,
        nestOrder: 1,
        isLast: false,
        name: "Sheet 2",
        partCount: 1,
        utilization: 12.3,
        fillDensity: 20,
        nestLengthMm: 35,
        partAreaMm2: 105e3,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      }
    ]
  };
  const ctx = stripContextOf({
    mode: "sheets",
    binWidth: 1220,
    binLength: 2440,
    edgeSpacingMm: 5
  });
  const out = normalizeOutcome(raw, ctx, ["rA", "rB"]);
  if (!out) throw new Error("\u5F52\u4E00\u5316\u8FD4\u56DE\u7A7A");
  const p0 = out.costproPlates?.[0];
  const p1 = out.costproPlates?.[1];
  eq("\u677F0 usedMm = 150 + 5", p0?.usedMm, 155, "solver.worker.ts:563 usedMm+EDGE");
  eq("\u677F1 usedMm = 35 + 5", p1?.usedMm, 40, "\u540C\u4E0A");
  eq("\u677F0 utilization \u900F\u4F20", p0?.utilization, 88.5, "nestStats.js:111 \u767E\u5206\u6570");
  eq("\u677F0 fillDensity \u900F\u4F20", p0?.fillDensity, 91.2, "nestStats.js:119 \u767E\u5206\u6570");
  eq("\u677F0 nestLengthMm \u900F\u4F20", p0?.nestLengthMm, 150, "nestStats.js:117");
  eq("\u677F0 hasOffcut \u900F\u4F20", p0?.hasOffcut, true, "nestStats.js:103");
  eq("\u677F0 name \u900F\u4F20", p0?.name, "Sheet 1", "nestStats.js:106");
  eq("isLast \u539F\u6837\u900F\u4F20\uFF08\u5B9E\u9645\u6700\u540E\u4E00\u5F20\u662F\u5165\u53C2\u7B2C 1 \u5F20\uFF09", [p0?.isLast, p1?.isLast], [true, false], "nestStats.js isLast");
  eq("nestOrder \u539F\u6837\u900F\u4F20", [p0?.nestOrder, p1?.nestOrder], [2, 1], "nestStats.js nestOrder");
  eq("\u5F52\u4E00\u5316\u7ED3\u679C\u4E0D\u5E26 utilization", "utilization" in out, false, "App.tsx:868-872 \u6D3E\u751F\u53E3\u5F84");
}
{
  const raw = {
    engine: "sparrow-native",
    mode: "sheets",
    sheets: 2,
    density: 87.5,
    stripWidth: 2e3,
    elapsedMs: 10,
    placements: [
      {
        name: "rA",
        translation: [100, 0],
        rotation: 0,
        sheetIndex: 0,
        points: [[100, 0], [150, 0], [150, 40], [100, 40]]
      },
      {
        name: "rA",
        translation: [200, 0],
        rotation: 0,
        sheetIndex: 0,
        points: [[200, 0], [250, 0], [250, 40], [200, 40]]
      },
      {
        name: "rB",
        translation: [20, 0],
        rotation: 0,
        sheetIndex: 1,
        points: [[20, 0], [35, 0], [35, 30], [20, 30]]
      }
    ],
    bins: [
      {
        index: 1,
        name: "Sheet 1",
        partCount: 2,
        utilization: 88.5,
        fillDensity: 91.2,
        nestLengthMm: 150,
        partAreaMm2: 2e6,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      },
      {
        index: 2,
        name: "Sheet 2",
        partCount: 1,
        utilization: 12.3,
        fillDensity: 20,
        nestLengthMm: 35,
        partAreaMm2: 105e3,
        sheetAreaMm2: 244e4,
        hasOffcut: true
      }
    ]
  };
  const ctx = stripContextOf({
    mode: "sheets",
    binWidth: 1220,
    binLength: 2440,
    edgeSpacingMm: 5
  });
  const out = normalizeOutcome(raw, ctx, ["rA", "rB"]);
  if (!out) throw new Error("\u5F52\u4E00\u5316\u8FD4\u56DE\u7A7A");
  near("density \u539F\u6837\u900F\u4F20\uFF08\u4E0D\u6298\u7B97\uFF09", out.density, 87.5, 1e-9, "solution.density \u662F\u540E\u7AEF\u539F\u503C\uFF0C\u5229\u7528\u7387\u53E6\u7B97");
  const sm = out.nestSummary;
  eq("sheetsUsed = \u6709\u96F6\u4EF6\u7684\u677F\u6570", sm?.sheetsUsed, 2, "worker L570 partCount>0");
  eq("nests = \u603B\u677F\u6570", sm?.nests, 2, "worker L575");
  eq("totalPartAreaMm2", sm?.totalPartAreaMm2, 2105e3, "worker L571 \u03A3partArea");
  eq("usedSheetAreaMm2", sm?.usedSheetAreaMm2, 488e4, "worker L572 \u03A3\u5DF2\u7528\u677F\u9762\u79EF");
  near("\u6574\u4F53\u5229\u7528\u7387\uFF08\u4E0D\u662F\u9664\u4EE5\u5168\u90E8\u677F\xD7\u5F20\u6570\uFF09", sm?.utilization ?? 0, 2105e3 / 488e4 * 100, 1e-9, "worker L579");
  eq("nestLengthMm = \u03A3", sm?.nestLengthMm, 185, "worker L580 150+35");
  eq("nestEfficiency \u6052 null", sm?.nestEfficiency, null, "\u5B98\u65B9\u539F\u751F\u7B97\u6CD5\u4E0D\u8F93\u51FA");
  eq("\u677F0 parts \u805A\u5408", out.costproPlates?.[0]?.parts, [{ name: "rA", qty: 2 }], "worker L564 Map \u805A\u5408");
  eq("\u677F1 parts", out.costproPlates?.[1]?.parts, [{ name: "rB", qty: 1 }], "\u540C\u4E0A");
  eq("\u677F\u6750\u65E0 stripWidth \u5B57\u6BB5", out.costproStripWidth, void 0, "worker L729 \u4EC5\u6761\u5E26\u5206\u652F");
}
{
  const raw = {
    engine: "nestfab",
    mode: "sheets",
    sheets: 1,
    density: 0.875,
    stripWidth: 2e3,
    placements: [{ name: "rA", translation: [10, 0], rotation: 0, sheetIndex: 0, points: [[10, 0], [60, 0], [60, 40], [10, 40]] }],
    bins: [{ index: 1, name: "Sheet 1", partCount: 1, utilization: 88.5, sheetAreaMm2: 244e4, partAreaMm2: 2e6 }]
  };
  const ctx = stripContextOf({ mode: "sheets", binWidth: 1220, binLength: 2440, edgeSpacingMm: 0 });
  const out = normalizeOutcome(raw, ctx, ["rA"]);
  eq("\u65E0 density \u65F6\u4E0D\u4EA7 utilization \u5B57\u6BB5", "utilization" in out, false, "\u6D3E\u751F\u804C\u8D23\u5DF2\u5916\u79FB");
  const raw2 = { ...raw, density: 0 };
  const out2 = normalizeOutcome(raw2, ctx, ["rA"]);
  eq("density=0 \u4E5F\u4E0D\u4EA7 utilization", "utilization" in (out2 ?? {}), false, "\u540C\u4E0A");
}
{
  const raw = {
    engine: "sparrow-native",
    mode: "strip",
    sheets: 2,
    density: 0.8,
    stripWidth: 3e3,
    placements: [{ name: "rA", translation: [10, 0], rotation: 0, sheetIndex: 0, points: [[10, 0], [60, 0], [60, 40], [10, 40]] }]
  };
  const ctx = stripContextOf({ mode: "strip", binWidth: 1e3, binLength: 1e3, materialLengthMm: 2440, edgeSpacingMm: 5 });
  const out = normalizeOutcome(raw, ctx, ["rA"]);
  eq("\u6761\u5E26\u53EF\u7528\u5BBD = 1000\u22122\xD75", out?.costproStripWidth, 990, "worker L729 binWidth\u22122\xD7edge");
}
console.log(`
[\u5F52\u4E00\u5316] \u901A\u8FC7 ${pass} \u6761`);
{
  const sheetsEvent = {
    kind: "event",
    type: "candidate",
    costproSheets: 2,
    costproPlateL: 1e3,
    costproPlateW: 600,
    costproGap: 100,
    solution: {
      layouts: [
        { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [10, 20] } }] },
        { placed_items: [{ item_id: 1, transformation: { rotation: 0, translation: [30, 40] } }] }
      ]
    }
  };
  const like1 = resultLikeOfEvent(sheetsEvent);
  const pl1 = like1.placements;
  eq("\u677F\u6750 candidate \u644A\u5E73\u540E 2 \u4EF6", pl1.length, 2, "App.tsx:1287 \u51BB\u7ED3\u6700\u4F18\u89E3");
  eq("\u7B2C 1 \u4EF6 sheetIndex", pl1[0].sheetIndex, 0, "layouts \u4E0B\u6807\uFF08\u6700\u7EC8 result \u540C\u540D\u952E\uFF09");
  eq("\u7B2C 2 \u4EF6 sheetIndex", pl1[1].sheetIndex, 1, "layouts \u4E0B\u6807\uFF08\u6700\u7EC8 result \u540C\u540D\u952E\uFF09");
  eq("sheets \u900F\u4F20", like1.sheets, 2, "protocol.ts:28");
  eq("plateL \u900F\u4F20", like1.costproPlateL, 1e3, "protocol.ts:29");
  const req2 = {
    parts: [
      { name: "r0", points: [[0, 0], [100, 0], [100, 100], [0, 100]], qty: 1 },
      { name: "r1", points: [[0, 0], [100, 0], [100, 100], [0, 100]], qty: 1 }
    ],
    binWidth: 600,
    binLength: 1e3,
    spacing: 0,
    edgeSpacingMm: 0,
    rotations: { kind: "continuous" },
    timeLimitSec: 5,
    mode: "sheets"
  };
  const ctx2 = stripContextOf(req2);
  const out2 = normalizeOutcome(like1, ctx2, ["r0", "r1"]);
  eq("\u677F\u6750 candidate \u80FD\u5F52\u4E00\u5316\u6210 outcome", !!out2, true, "\u5426\u5219\u300C\u5F53\u524D\u6700\u4F18\u89E3\u300D\u6309\u94AE\u65E0\u4ECE\u843D\u5E93");
  if (out2) {
    eq("outcome \u4EF6\u6570", out2.placements.length, 2, "\u540C\u4E0A");
    eq("outcome \u4E24\u4EF6\u5206\u5728\u4E24\u5F20\u677F", out2.placements.map((p) => p.bin), [0, 1], "\u4FEE\u524D candidate \u5168\u843D\u7B2C 1 \u5F20\u677F");
    eq("outcome mode", out2.mode, "sheets", "\u6709 layouts \u5C31\u662F\u677F\u6750");
    eq("outcome sheets", out2.sheets, 2, "\u53D6 costproSheets\uFF0C\u4E0D\u81EA\u5DF1\u91CD\u7B97");
  }
  const stripEvent = {
    kind: "event",
    type: "candidate",
    costproStripWidth: 800,
    solution: {
      strip_width: 800,
      layout: { placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [5, 6] } }] }
    }
  };
  const like2 = resultLikeOfEvent(stripEvent);
  const pl2 = like2.placements;
  eq("\u6761\u5E26 candidate \u644A\u5E73\u540E 1 \u4EF6", pl2.length, 1, "solution.layout.placed_items");
  eq("\u6761\u5E26 sheetIndex \u6052 0", pl2[0].sheetIndex, 0, "\u5355\u6761\u5E26\u65E0\u677F\u53F7");
  eq("stripWidth \u53D6 costproStripWidth", like2.stripWidth, 800, "protocol.ts:50");
}
if (failures.length) {
  console.error(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.error(`  \u2717 ${f}
`);
  process.exit(1);
}
console.log(`[\u5F52\u4E00\u5316] \u901A\u8FC7 ${pass} \u6761`);
{
  const req = {
    parts: [{ name: "a", points: square(0, 0), qty: 2 }],
    binWidth: 100,
    binLength: 200,
    materialLengthMm: 200,
    spacing: 0,
    edgeSpacingMm: 0,
    rotations: { kind: "discrete", degrees: [0] },
    timeLimitSec: 10,
    mode: "sheets",
    engine: "sparrow"
  };
  const ctx = stripContextOf(req);
  const record = {
    type: "candidate",
    solution: {
      layouts: [
        {
          placed_items: [
            { item_id: 0, transformation: { translation: [0, 0], rotation: 0 }, points: square(0, 0) },
            { item_id: 0, transformation: { translation: [20, 0], rotation: 0 }, points: square(20, 0) }
          ]
        }
      ],
      strip_width: 40
    },
    costproSheets: 1,
    costproPlateW: 100,
    costproPlateL: 200,
    // ★ 关键：事件里的名字是 nestStats
    nestStats: [
      {
        index: 1,
        name: "Sheet 1",
        partCount: 2,
        utilization: 68.5,
        fillDensity: 70,
        nestLengthMm: 40,
        partAreaMm2: 200,
        sheetAreaMm2: 2e4,
        hasOffcut: false
      }
    ]
  };
  const like = resultLikeOfEvent(record);
  eq(
    "candidate \u5E27\uFF1AnestStats \u5DF2\u6620\u5C04\u6210 bins",
    Array.isArray(like.bins) ? like.bins.length : 0,
    1,
    "place.ts resultLikeOfEvent\uFF08\u4FEE\uFF1Abins = record.nestStats\uFF09"
  );
  const outcome = normalizeOutcome(like, ctx, ["rid-a"]);
  eq(
    "candidate \u5E27\uFF1A\u80FD\u6C47\u603B\u51FA nestSummary",
    outcome?.nestSummary !== void 0,
    true,
    "normalizeOutcome \u4ECE bins \u6C47\u603B\uFF08place.ts:322-330\uFF09"
  );
  near(
    "candidate \u5E27\uFF1AnestSummary.utilization = 68.5",
    Number(outcome?.nestSummary?.utilization ?? 0),
    68.5,
    0.01,
    "\u540E\u7AEF bins[0].utilization \u539F\u503C"
  );
  near(
    "candidate \u5E27\uFF1A\u9010\u677F utilization \u4E5F\u5E26\u51FA\u6765",
    Number(outcome?.costproPlates?.[0]?.utilization ?? 0),
    68.5,
    0.01,
    "normalizeOutcome \u7684 plates[].utilization = bin.utilization"
  );
}
console.log("[\u5F52\u4E00\u5316] \u5168\u90E8\u901A\u8FC7 \u2705");
