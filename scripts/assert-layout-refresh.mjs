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
        const r2 = new h(null, null);
        let i = r2, l = r2;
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
        return i.right = t.left, l.left = t.right, t.left = r2.right, t.right = r2.left, t;
      }
      function _(n, t, e, r2) {
        const i = new h(n, t);
        if (e === null) return i.left = i.right = null, i;
        e = u(n, e, r2);
        const l = r2(n, e.key);
        return l < 0 ? (i.left = e.left, i.right = e, e.left = null) : l >= 0 && (i.right = e.right, i.left = e, e.right = null), i;
      }
      function d(n, t, e) {
        let r2 = null, i = null;
        if (t) {
          t = u(n, t, e);
          const l = e(t.key, n);
          l === 0 ? (r2 = t.left, i = t.right) : l < 0 ? (i = t.right, t.right = null, r2 = t) : (r2 = t.left, t.left = null, i = t);
        }
        return { left: r2, right: i };
      }
      function w(n, t, e) {
        return t === null ? n : (n === null || (t = u(n.key, t, e), t.left = n), t);
      }
      function a(n, t, e, r2, i) {
        if (n) {
          r2(`${t}${e ? "\u2514\u2500\u2500 " : "\u251C\u2500\u2500 "}${i(n)}
`);
          const l = t + (e ? "    " : "\u2502   ");
          n.left && a(n.left, l, false, r2, i), n.right && a(n.right, l, true, r2, i);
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
          const r2 = new h(t, e);
          this._root === null && (r2.left = r2.right = null, this._size++, this._root = r2);
          const i = this._comparator, l = u(t, this._root, i), o = i(t, l.key);
          return o === 0 ? this._root = l : (o < 0 ? (r2.left = l.left, r2.right = l, l.left = null) : o > 0 && (r2.right = l.right, r2.left = l, l.right = null), this._size++, this._root = r2), this._root;
        }
        remove(t) {
          this._root = this._remove(t, this._root, this._comparator);
        }
        _remove(t, e, r2) {
          let i;
          return e === null ? null : (e = u(t, e, r2), r2(t, e.key) === 0 ? (e.left === null ? i = e.right : (i = u(t, e.left, r2), i.right = e.right), this._size--, i) : e);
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
          const r2 = this._comparator;
          for (; e; ) {
            const i = r2(t, e.key);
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
          const r2 = this._comparator;
          for (; e; ) {
            const i = r2(t, e.key);
            if (i === 0) return true;
            i < 0 ? e = e.left : e = e.right;
          }
          return false;
        }
        forEach(t, e) {
          let r2 = this._root;
          const i = [];
          let l = false;
          for (; !l; ) r2 !== null ? (i.push(r2), r2 = r2.left) : i.length !== 0 ? (r2 = i.pop(), t.call(e, r2), r2 = r2.right) : l = true;
          return this;
        }
        range(t, e, r2, i) {
          const l = [], o = this._comparator;
          let s = this._root, f2;
          for (; l.length !== 0 || s; ) if (s) l.push(s), s = s.left;
          else {
            if (s = l.pop(), f2 = o(s.key, e), f2 > 0) break;
            if (o(s.key, t) >= 0 && r2.call(i, s)) return this;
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
          let e = this._root, r2 = false, i = 0;
          const l = [];
          for (; !r2; ) if (e) l.push(e), e = e.left;
          else if (l.length > 0) {
            if (e = l.pop(), i === t) return e;
            i++, e = e.right;
          } else r2 = true;
          return null;
        }
        next(t) {
          let e = this._root, r2 = null;
          if (t.right) {
            for (r2 = t.right; r2.left; ) r2 = r2.left;
            return r2;
          }
          const i = this._comparator;
          for (; e; ) {
            const l = i(t.key, e.key);
            if (l === 0) break;
            l < 0 ? (r2 = e, e = e.left) : e = e.right;
          }
          return r2;
        }
        prev(t) {
          let e = this._root, r2 = null;
          if (t.left !== null) {
            for (r2 = t.left; r2.right; ) r2 = r2.right;
            return r2;
          }
          const i = this._comparator;
          for (; e; ) {
            const l = i(t.key, e.key);
            if (l === 0) break;
            l < 0 ? e = e.left : (r2 = e, e = e.right);
          }
          return r2;
        }
        clear() {
          return this._root = null, this._size = 0, this;
        }
        toList() {
          return y(this._root);
        }
        load(t, e = [], r2 = false) {
          let i = t.length;
          const l = this._comparator;
          if (r2 && m(t, e, 0, i - 1, l), this._root === null) this._root = p(t, e, 0, i), this._size = i;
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
          return a(this._root, "", true, (r2) => e.push(r2), t), e.join("");
        }
        update(t, e, r2) {
          const i = this._comparator;
          let { left: l, right: o } = d(t, this._root, i);
          i(t, e) < 0 ? o = _(e, r2, o, i) : l = _(e, r2, l, i), this._root = w(l, o, i);
        }
        split(t) {
          return d(t, this._root, this._comparator);
        }
        *[Symbol.iterator]() {
          let t = this._root;
          const e = [];
          let r2 = false;
          for (; !r2; ) t !== null ? (e.push(t), t = t.left) : e.length !== 0 ? (t = e.pop(), yield t, t = t.right) : r2 = true;
        }
      }
      function p(n, t, e, r2) {
        const i = r2 - e;
        if (i > 0) {
          const l = e + Math.floor(i / 2), o = n[l], s = t[l], f2 = new h(o, s);
          return f2.left = p(n, t, e, l), f2.right = p(n, t, l + 1, r2), f2;
        }
        return null;
      }
      function k(n, t) {
        const e = new h(null, null);
        let r2 = e;
        for (let i = 0; i < n.length; i++) r2 = r2.next = new h(n[i], t[i]);
        return r2.next = null, e.next;
      }
      function y(n) {
        let t = n;
        const e = [];
        let r2 = false;
        const i = new h(null, null);
        let l = i;
        for (; !r2; ) t ? (e.push(t), t = t.left) : e.length > 0 ? (t = l = l.next = e.pop(), t = t.right) : r2 = true;
        return l.next = null, i.next;
      }
      function g(n, t, e) {
        const r2 = e - t;
        if (r2 > 0) {
          const i = t + Math.floor(r2 / 2), l = g(n, t, i), o = n.head;
          return o.left = l, n.head = n.head.next, o.right = g(n, i + 1, e), o;
        }
        return null;
      }
      function z(n, t, e) {
        const r2 = new h(null, null);
        let i = r2, l = n, o = t;
        for (; l !== null && o !== null; ) e(l.key, o.key) < 0 ? (i.next = l, l = l.next) : (i.next = o, o = o.next), i = i.next;
        return l !== null ? i.next = l : o !== null && (i.next = o), r2.next;
      }
      function m(n, t, e, r2, i) {
        if (e >= r2) return;
        const l = n[e + r2 >> 1];
        let o = e - 1, s = r2 + 1;
        for (; ; ) {
          do
            o++;
          while (i(n[o], l) < 0);
          do
            s--;
          while (i(n[s], l) > 0);
          if (o >= s) break;
          let f2 = n[o];
          n[o] = n[s], n[s] = f2, f2 = t[o], t[o] = t[s], t[s] = f2;
        }
        m(n, t, e, s, i), m(n, t, s + 1, r2, i);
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
    var isInBbox = (bbox2, point) => {
      return bbox2.ll.x <= point.x && point.x <= bbox2.ur.x && bbox2.ll.y <= point.y && point.y <= bbox2.ur.y;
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
    function sum(elen, e, flen, f2, h) {
      let Q, Qnew, hh, bvirt;
      let enow = e[0];
      let fnow = f2[0];
      let eindex = 0;
      let findex = 0;
      if (fnow > enow === fnow > -enow) {
        Q = enow;
        enow = e[++eindex];
      } else {
        Q = fnow;
        fnow = f2[++findex];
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
          fnow = f2[++findex];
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
            fnow = f2[++findex];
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
        fnow = f2[++findex];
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
        const cache2 = /* @__PURE__ */ new Map();
        const fillCache = (linkedEvent) => {
          const nextEvent = linkedEvent.otherSE;
          cache2.set(linkedEvent, {
            sine: sineOfAngle(this.point, baseEvent.point, nextEvent.point),
            cosine: cosineOfAngle(this.point, baseEvent.point, nextEvent.point)
          });
        };
        return (a, b) => {
          if (!cache2.has(a)) fillCache(a);
          if (!cache2.has(b)) fillCache(b);
          const {
            sine: asine,
            cosine: acosine
          } = cache2.get(a);
          const {
            sine: bsine,
            cosine: bcosine
          } = cache2.get(b);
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

// scripts/assert-layout-refresh.ts
import { existsSync, readFileSync } from "node:fs";

// src/app/editor/business/dxf/dxf-parser.js
function parsePairs(text) {
  var lines = String(text).split(/\r\n|\r|\n/);
  var pairs = [];
  var codeLines = 0;
  for (var i = 0; i + 1 < lines.length; i++) {
    var head = lines[i].trim();
    if (!head) continue;
    var code = parseInt(head, 10);
    if (isNaN(code) || String(code) !== head) continue;
    codeLines++;
    pairs.push({ code, value: lines[i + 1] });
    i++;
  }
  if (codeLines < 3) {
    var tokens = String(text).split(/[\s]+/);
    var alt = [];
    for (var k = 0; k + 1 < tokens.length; k++) {
      var c2 = parseInt(tokens[k], 10);
      if (isNaN(c2)) continue;
      alt.push({ code: c2, value: tokens[k + 1] });
      k++;
    }
    if (alt.length > pairs.length) return alt;
  }
  return pairs;
}
function parseDxf(text) {
  var pairs = parsePairs(text);
  var dxf = { insunits: 0, blocks: {}, entities: [] };
  var i = 0, section = null, blockName = null, inBlock = false;
  var entity = null, inEntity = false;
  function startEntity(name) {
    entity = { type: name };
    inEntity = true;
  }
  function endEntity() {
    if (entity && inEntity) {
      if (inBlock) {
        if (blockName !== null) {
          if (!dxf.blocks[blockName]) dxf.blocks[blockName] = [];
          dxf.blocks[blockName].push(entity);
        }
      } else if (entity.type !== "VERTEX") {
        dxf.entities.push(entity);
      }
    }
    entity = null;
    inEntity = false;
  }
  function setProp(e, c, val) {
    switch (c) {
      case 1:
        if (e.type === "TEXT" || e.type === "MTEXT") e.text = val;
        return true;
      case 2:
        e.blockName = String(val).trim();
        return true;
      case 7:
        e.style = val;
        return true;
      case 10:
        if (e.type === "LWPOLYLINE") {
          e.pts = e.pts || [];
          e.pts.push([parseFloat(val), null]);
        } else if (e.type === "SPLINE") {
          e.ctrl = e.ctrl || [];
          e.ctrl.push([parseFloat(val), null]);
        } else e.x = parseFloat(val);
        return true;
      case 20:
        if (e.type === "LWPOLYLINE") {
          var lp = e.pts && e.pts[e.pts.length - 1];
          if (lp) lp[1] = parseFloat(val);
        } else if (e.type === "SPLINE") {
          var sp = e.ctrl && e.ctrl[e.ctrl.length - 1];
          if (sp) sp[1] = parseFloat(val);
        } else e.y = parseFloat(val);
        return true;
      case 30:
        if (e.type === "SPLINE") {
          var sp2 = e.ctrl && e.ctrl[e.ctrl.length - 1];
          if (sp2) sp2[2] = parseFloat(val);
        } else e.z = parseFloat(val);
        return true;
      case 11:
        e.x2 = parseFloat(val);
        return true;
      case 21:
        e.y2 = parseFloat(val);
        return true;
      case 31:
        e.z2 = parseFloat(val);
        return true;
      case 40:
        if (e.type === "ARC" || e.type === "CIRCLE") e.r = parseFloat(val);
        else if (e.type === "TEXT" || e.type === "MTEXT") e.height = parseFloat(val);
        else if (e.type === "ELLIPSE") e.ratio = parseFloat(val);
        else if (e.type === "SPLINE") {
          e.knots = e.knots || [];
          e.knots.push(parseFloat(val));
        }
        return true;
      case 41:
        if (e.type === "ARC") e.startAngle = parseFloat(val);
        else if (e.type === "ELLIPSE") e.startParam = parseFloat(val);
        else if (e.type === "INSERT") e.xscale = parseFloat(val) || 1;
        return true;
      case 42:
        if (e.type === "ARC") e.endAngle = parseFloat(val);
        else if (e.type === "ELLIPSE") e.endParam = parseFloat(val);
        else if (e.type === "INSERT") e.yscale = parseFloat(val) || 1;
        return true;
      case 43:
        if (e.type === "INSERT") e.zscale = parseFloat(val) || 1;
        return true;
      case 50:
        if (e.type === "INSERT") e.rotation = parseFloat(val) || 0;
        else if (e.type === "TEXT") e.rotation = parseFloat(val) || 0;
        return true;
      case 70:
        e.flags = parseInt(val, 10) || 0;
        return true;
      case 71:
        e.degree = parseInt(val, 10);
        return true;
      case 90:
        e.count = parseInt(val, 10);
        return true;
      default:
        return false;
    }
  }
  while (i < pairs.length) {
    var p = pairs[i];
    if (p.code === 0) {
      var v = String(p.value).trim();
      if (v === "SECTION") {
        inBlock = false;
        blockName = null;
        if (i + 1 < pairs.length && pairs[i + 1].code === 2) {
          section = String(pairs[i + 1].value).trim();
          i += 2;
          continue;
        }
      } else if (v === "ENDSEC") {
        endEntity();
        inBlock = false;
        blockName = null;
        section = null;
      } else if (v === "EOF") {
        break;
      } else if (v === "BLOCK") {
        inBlock = true;
        blockName = null;
      } else if (v === "ENDBLK") {
        endEntity();
        inBlock = false;
        blockName = null;
      } else if (v === "VERTEX") {
        var container = null;
        if (entity && entity.type === "POLYLINE") container = entity;
        else if (entity && entity.container && entity.container.type === "POLYLINE") container = entity.container;
        if (container) {
          container.vertices = container.vertices || [];
          var vtx = { type: "VERTEX" };
          container.vertices.push(vtx);
          vtx.container = container;
          entity = vtx;
        } else {
          startEntity("VERTEX");
        }
      } else if (v === "SEQEND") {
        if (entity && entity.container) entity = entity.container;
      } else {
        endEntity();
        startEntity(v);
      }
    } else if (inEntity && entity) {
      if (entity.type === "VERTEX" && entity.container) {
        if (p.code === 10) entity.x = parseFloat(p.value);
        else if (p.code === 20) entity.y = parseFloat(p.value);
        else if (p.code === 30) entity.z = parseFloat(p.value);
      } else {
        setProp(entity, p.code, p.value);
      }
    } else if (section === "HEADER" && p.code === 9 && String(p.value).trim() === "$INSUNITS") {
      if (i + 1 < pairs.length && pairs[i + 1].code === 70) {
        dxf.insunits = parseInt(pairs[i + 1].value, 10) || 0;
        i++;
      }
    } else if (section === "BLOCKS" && p.code === 2 && blockName === null && !inEntity) {
      blockName = String(p.value).trim();
    }
    i++;
  }
  endEntity();
  return dxf;
}
function isBinaryDxf(text) {
  return /^AutoCAD Binary DXF/.test(text);
}
function polylinePoints(e) {
  if (e.type === "LWPOLYLINE") return (e.pts || []).filter(function(pt) {
    return pt[1] !== null;
  });
  return e.vertices ? e.vertices.map(function(v) {
    return [v.x, v.y];
  }) : [];
}
function flattenInsert(entity, dxf, out, depth) {
  if (depth > 5) return;
  var block = dxf.blocks[entity.blockName];
  if (!block) return;
  var ix = entity.x || 0, iy = entity.y || 0;
  var sx = entity.xscale || 1, sy = entity.yscale || 1;
  var rot = entity.rotation || 0;
  var cosR = Math.cos(degToRad(rot)), sinR = Math.sin(degToRad(rot));
  function transformPt(x, y) {
    var xr = x * cosR - y * sinR;
    var yr = x * sinR + y * cosR;
    return [ix + xr * sx, iy + yr * sy];
  }
  block.forEach(function(be) {
    if (be.type === "INSERT") {
      var sub = [];
      flattenInsert(be, dxf, sub, depth + 1);
      sub.forEach(function(se) {
        transformEntity(se, transformPt, out);
      });
    } else {
      transformEntity(be, transformPt, out);
    }
  });
}
function transformEntity(e, tf, out) {
  switch (e.type) {
    case "LINE": {
      var p1 = tf(e.x, e.y), p2 = tf(e.x2, e.y2);
      out.push({ type: "LINE", x: p1[0], y: p1[1], x2: p2[0], y2: p2[1] });
      break;
    }
    case "LWPOLYLINE":
    case "POLYLINE": {
      var pts = polylinePoints(e).map(function(pt) {
        var q = tf(pt[0], pt[1]);
        return { x: q[0], y: q[1] };
      });
      out.push({ type: "POLYLINE", vertices: pts, closed: (e.flags & 1) === 1 });
      break;
    }
    case "CIRCLE": {
      var c = tf(e.x, e.y);
      out.push({ type: "CIRCLE", x: c[0], y: c[1], r: e.r });
      break;
    }
    case "ARC": {
      var c2 = tf(e.x, e.y);
      out.push({ type: "ARC", x: c2[0], y: c2[1], r: e.r, startAngle: e.startAngle, endAngle: e.endAngle });
      break;
    }
    case "TEXT":
    case "MTEXT": {
      var t = tf(e.x, e.y);
      out.push({ type: e.type, x: t[0], y: t[1], height: e.height, text: e.text });
      break;
    }
    default:
      break;
  }
}
function dedupeContour(pts) {
  if (!pts || pts.length < 4) return pts;
  var out = [pts[0]];
  for (var i = 1; i < pts.length; i++) {
    var prev = out[out.length - 1];
    var cur = pts[i];
    if (Math.abs(cur[0] - prev[0]) > 1e-6 || Math.abs(cur[1] - prev[1]) > 1e-6) out.push(cur);
  }
  var first = out[0], last = out[out.length - 1];
  if (out.length > 3 && Math.abs(first[0] - last[0]) <= 1e-6 && Math.abs(first[1] - last[1]) <= 1e-6) out.pop();
  return out.length >= 3 ? out : pts;
}
function dist(a, b) {
  return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]));
}
function contourCenter(c) {
  var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  c.forEach(function(p) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  });
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}
function contourBBox(c) {
  var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  c.forEach(function(p) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  });
  return { w: maxX - minX, h: maxY - minY, x: minX, y: minY };
}
function pointInPoly(pts, x, y) {
  var inside = false;
  for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function connectElements(segments, threshold) {
  var ret = [];
  var remaining = segments.slice();
  while (remaining.length > 0) {
    var firstSeg = remaining.shift();
    var contour = firstSeg.points.slice();
    var selfClosed = false;
    {
      var fe = firstSeg.points[0], le = firstSeg.points[firstSeg.points.length - 1];
      selfClosed = dist(fe, le) < 1 || !!firstSeg.selfClosed;
    }
    var last = contour[contour.length - 1];
    var advanced = true;
    while (advanced) {
      advanced = false;
      var bestIdx = -1, bestScore = -Infinity, bestReverse = false;
      for (var i = 0; i < remaining.length; i++) {
        var e = remaining[i];
        var dStart = dist(e.points[0], last);
        var dEnd = dist(e.points[e.points.length - 1], last);
        var dmin = Math.min(dStart, dEnd);
        if (dmin < threshold) {
          var useRev = dEnd < dStart;
          var score = -dmin;
          if (contour.length >= 2 && e.points.length >= 2) {
            var p1 = contour[contour.length - 2], p2 = contour[contour.length - 1];
            var dirx = p2[0] - p1[0], diry = p2[1] - p1[1];
            var dirlen = Math.sqrt(dirx * dirx + diry * diry);
            var idx2 = useRev ? e.points.length - 2 : 1;
            var nx = e.points[idx2][0] - last[0], ny = e.points[idx2][1] - last[1];
            var len = Math.sqrt(nx * nx + ny * ny);
            if (dirlen > 0 && len > 0) {
              var cos = (dirx * nx + diry * ny) / (dirlen * len);
              score = cos * 10 - dmin * 0.1;
            }
          }
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
            bestReverse = useRev;
          }
        }
      }
      if (bestIdx >= 0) {
        var be = remaining[bestIdx];
        if (bestReverse) be.points = be.points.slice().reverse();
        for (var k = 1; k < be.points.length; k++) contour.push(be.points[k]);
        if (be.selfClosed) selfClosed = true;
        remaining.splice(bestIdx, 1);
        last = contour[contour.length - 1];
        advanced = true;
      }
    }
    contour.selfClosed = selfClosed;
    ret.push(contour);
  }
  return ret;
}
function fixTextEncoding(s) {
  if (typeof s !== "string" || s.length === 0) return s;
  if (typeof TextDecoder !== "undefined") {
    try {
      if (/[\uFFFD]/.test(s) || /[\u0080-\u00FF]/.test(s)) {
        var bytes = new Uint8Array(s.length);
        for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 255;
        var td = new TextDecoder("gbk");
        var fixed = td.decode(bytes);
        if (fixed && fixed.length > 0 && !/[\uFFFD]/.test(fixed)) return fixed;
      }
    } catch (e22) {
    }
  }
  return s;
}
function decodeDxfBytes(buf) {
  if (typeof TextDecoder === "undefined") {
    var raw = "";
    for (var i = 0; i < buf.length; i++) raw += String.fromCharCode(buf[i]);
    return raw;
  }
  try {
    var td8 = new TextDecoder("utf-8", { fatal: true });
    return td8.decode(buf);
  } catch (e) {
    try {
      var tdg = new TextDecoder("gbk");
      return tdg.decode(buf);
    } catch (e22) {
      var raw2 = "";
      for (var j = 0; j < buf.length; j++) raw2 += String.fromCharCode(buf[j]);
      return raw2;
    }
  }
}
function decodeMtextUnicodeEscapes(s) {
  return String(s == null ? "" : s).replace(/\\U\+([0-9A-Fa-f]{4})/g, function(_, hex) {
    return String.fromCharCode(parseInt(hex, 16));
  });
}
function cleanText(t) {
  return fixTextEncoding(decodeMtextUnicodeEscapes(t)).replace(/\\[A-Za-z][^;]*;/g, "").replace(/[{}\\]/g, " ").replace(/\s+/g, " ").trim();
}
function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (typeof Buffer !== "undefined" && Buffer.isBuffer && Buffer.isBuffer(input)) return new Uint8Array(input);
  return null;
}
function extractGeometry(text) {
  if (!text) throw new Error("invalid DXF content");
  var bytes = toUint8Array(text);
  if (bytes) {
    text = decodeDxfBytes(bytes);
  } else if (typeof text === "string" && /[\uFFFD]/.test(text)) {
    var raw = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) raw[i] = text.charCodeAt(i) & 255;
    text = decodeDxfBytes(raw);
  }
  if (typeof text !== "string" || text.length === 0) throw new Error("invalid DXF content");
  if (isBinaryDxf(text)) throw new Error("\u4E0D\u652F\u6301\u4E8C\u8FDB\u5236 DXF\uFF0C\u8BF7\u5728 CAD \u4E2D\u53E6\u5B58\u4E3A ASCII DXF");
  var t = text;
  var trimmed = t.replace(/^\uFEFF/, "").replace(/^\s+/, "");
  if (trimmed.startsWith("<") || t.indexOf("<div") !== -1 || t.indexOf("&lt;") !== -1) {
    var m = t.match(/0\s+SECTION[\s\S]*?0\s+EOF/);
    if (m && m[0].length > 20) {
      t = m[0];
    } else {
      throw new Error("\u65E0\u6CD5\u4ECE HTML \u5305\u88F9\u6587\u4EF6\u4E2D\u63D0\u53D6 DXF \u5185\u5BB9");
    }
  }
  var dxf = parseDxf(t);
  var segments = [];
  function addEntitySegments(e) {
    if (e.type === "POLYLINE" || e.type === "LWPOLYLINE") {
      var ppts = polylinePoints(e);
      if (ppts.length >= 2) {
        segments.push({ points: ppts, selfClosed: ((e.flags || 0) & 1) === 1 });
      }
    } else if (e.type === "LINE" && e.x !== void 0) {
      segments.push({ points: [[e.x, e.y], [e.x2, e.y2]] });
    }
  }
  dxf.entities.forEach(function(e) {
    if (e.type === "INSERT") {
      var sub = [];
      flattenInsert(e, dxf, sub, 0);
      sub.forEach(addEntitySegments);
    } else {
      addEntitySegments(e);
    }
  });
  var contours2 = connectElements(segments, 1);
  var closed = [];
  contours2.forEach(function(c) {
    if (c.length >= 3 && (dist(c[0], c[c.length - 1]) < 5 || c.selfClosed)) closed.push(c);
  });
  closed = closed.filter(function(c) {
    var bb = contourBBox(c);
    return bb.w >= 10 && bb.h >= 10 && bb.w * bb.h >= 200;
  });
  closed = closed.map(dedupeContour);
  var texts = [];
  dxf.entities.forEach(function(e) {
    if ((e.type === "TEXT" || e.type === "MTEXT") && (e.height || 2.5) >= 4 && e.x !== void 0) {
      texts.push(e);
    }
  });
  return { dxf, closed, texts };
}
function unitScaleToMM(insunits) {
  return insunits === 1 ? 25.4 : 1;
}
function bboxOfPoints(pts) {
  var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i];
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    w: maxX - minX,
    h: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2
  };
}
function convertParts(text) {
  var geo = extractGeometry(text);
  var scale = unitScaleToMM(geo.dxf.insunits);
  var contours2 = geo.closed.map(function(c, idx) {
    var pts = c.map(function(p) {
      return [p[0] * scale, p[1] * scale];
    });
    var bbox2 = bboxOfPoints(pts);
    return { index: idx, points: pts, bbox: bbox2, area: bbox2.w * bbox2.h };
  });
  var texts = [];
  geo.texts.forEach(function(e) {
    var ownerIndex = -1;
    for (var i = 0; i < geo.closed.length; i++) {
      if (pointInPoly(geo.closed[i], e.x, e.y)) {
        ownerIndex = i;
        break;
      }
    }
    if (ownerIndex < 0) {
      var best = -1, bestD = Infinity;
      for (var j = 0; j < geo.closed.length; j++) {
        var d = dist([e.x, e.y], contourCenter(geo.closed[j]));
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      ownerIndex = best;
    }
    var txt = cleanText(e.text || "");
    if (!txt) return;
    texts.push({
      text: txt,
      x: e.x * scale,
      y: e.y * scale,
      height: (e.height || 2.5) * scale,
      contourIndex: ownerIndex
      // -1 = 没有归属（游离文字）
    });
  });
  return {
    insunits: geo.dxf.insunits,
    unitScaleToMM: scale,
    contours: contours2,
    texts
  };
}

// src/app/editor/business/dxf/units.js
var mmToCm = (mm) => (Number(mm) || 0) / 10;
var fmtCm = (n) => {
  const v = Math.round((Number(n) || 0) * 10) / 10;
  return String(v);
};
function formatSizeCm(size, waste) {
  const main = `${fmtCm(mmToCm(size.wMm))}*${fmtCm(mmToCm(size.hMm))}`;
  if (!waste || !waste.wMm || !waste.hMm) return main;
  return `${main}\u7A7A${fmtCm(mmToCm(waste.wMm))}*${fmtCm(mmToCm(waste.hMm))}`;
}
var areaM2 = (wMm, hMm) => mmToCm(wMm) * mmToCm(hMm) / 1e4;

// src/app/editor/business/dxf/piece-id.js
var fnv1a64 = (str) => {
  let h1 = 2166136261;
  let h2 = 2216829733;
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 ^= c + i & 255;
    h2 = Math.imul(h2, 16777619) >>> 0;
  }
  return (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).slice(0, 12);
};
var r = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
};
var pointsOf = (part) => {
  const cands = [part?.points, part?.contour?.points, part?.outline?.points, part?.polygon];
  for (const c of cands) if (Array.isArray(c) && c.length) return c;
  return null;
};
var geometryDigestOf = (part) => {
  const bbox2 = part?.bbox || {};
  const parts = [
    `b:${r(bbox2.w)}x${r(bbox2.h)}`,
    `a:${r(part?.areaMm2)}`
  ];
  const pts = pointsOf(part);
  if (pts) {
    const norm = pts.map((p) => {
      const x = Array.isArray(p) ? p[0] : p?.x;
      const y = Array.isArray(p) ? p[1] : p?.y;
      return `${r(x)},${r(y)}`;
    });
    norm.sort();
    parts.push(`n:${norm.length}`);
    const sampled = norm.length > 600 ? norm.filter((_, i) => i % 3 === 0 || i === 0 || i === norm.length - 1) : norm;
    parts.push(`p:${sampled.join(";")}`);
  } else {
    parts.push("p:none");
  }
  const holes = Array.isArray(part?.holes) ? part.holes : [];
  if (holes.length) {
    const holeSigs = holes.map((h) => {
      const hb = h?.bbox || {};
      const hp = pointsOf(h);
      return `${r(hb.w)}x${r(hb.h)}n${hp ? hp.length : 0}`;
    });
    holeSigs.sort();
    parts.push(`h:${holeSigs.join(",")}`);
  }
  return parts.join("|");
};
var pieceIdOf = (part) => fnv1a64(geometryDigestOf(part));
var assignPieceIds = (parts = []) => {
  const seen = /* @__PURE__ */ new Map();
  return (Array.isArray(parts) ? parts : []).map((p) => {
    const pieceId = pieceIdOf(p);
    const n = (seen.get(pieceId) || 0) + 1;
    seen.set(pieceId, n);
    return { ...p, pieceId, pieceOccurrence: n };
  });
};

// src/app/editor/business/dxf/name-category.js
var CATEGORY_RULES = [
  [/木方|方木|木条|木料|落叶松/, "\u6728\u65B9"],
  [/夹板|板材|密度板|多层板|纤维板|封板|厘|\d+(?:\.\d+)?\s*(?:mm|毫米|cm|厘米)/i, "\u73AF\u4FDD\u677F\u6750"],
  [/海绵|海棉|泡棉|乳胶|记忆棉|棉毡|丝绵/, "\u6D77\u7EF5"],
  [/仿|人造革|超纤|西皮|生态皮|pu|pvc/i, "\u4EBA\u9020\u9769"],
  [/真皮|头层|牛皮/, "\u5934\u5C42\u725B\u76AE"],
  [/无纺布|毛里布|网布|酷布|拉布|辅布|里布|衬布|羽绒布|喷胶棉|魔术布|粘扣|白布|内袋/, "\u8F85\u5E03"],
  [/面布|绒布|棉麻|布/, "\u5E03\u7C7B"]
];
var fileNameOf = (pathOrName) => String(pathOrName || "").split(/[\\/]/).pop() || "";
var baseNameOf = (fileName) => String(fileName || "").replace(/\.(dxf|svg|plt|hpgl|nc|tap|gcode|ncg|jpg|jpeg|png|webp|bmp|gif|heic|heif|tif|tiff)$/i, "").trim();
function categoryFromText(text) {
  const s = String(text || "");
  if (!s) return "";
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(s)) return category;
  }
  return "";
}
function categoryFromFileName(fileName) {
  return categoryFromText(baseNameOf(fileNameOf(fileName)));
}
function nameFromFileName(fileName) {
  const base = baseNameOf(fileNameOf(fileName));
  if (!base) return "";
  const m = base.match(/(\d+(?:\.\d+)?)\s*厘/);
  if (m) return `${m[1]}MM`;
  return base.replace(/[-_\s（(]*\d+[)）]?$/, "").replace(/[（(]\s*(副本|复件|copy)\s*[)）]/gi, "").trim() || base;
}
function detectFromFileName(fileName) {
  return {
    category: categoryFromFileName(fileName),
    name: nameFromFileName(fileName)
  };
}

// src/app/editor/business/dxf/geometry.js
function pointInPolygon(point, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  const x = point[0];
  const y = point[1];
  let wn = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const j = (i + 1) % poly.length;
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    if (xi === x && yi === y) return true;
    if (yi <= y) {
      if (yj > y) {
        const isLeft = (xj - xi) * (y - yi) - (x - xi) * (yj - yi);
        if (isLeft > 0) wn += 1;
      }
    } else if (yj <= y) {
      const isLeft = (xj - xi) * (y - yi) - (x - xi) * (yj - yi);
      if (isLeft < 0) wn -= 1;
    }
  }
  return wn !== 0;
}
var bboxContains = (outer, inner) => inner.minX >= outer.minX - 0.01 && inner.maxX <= outer.maxX + 0.01 && inner.minY >= outer.minY - 0.01 && inner.maxY <= outer.maxY + 0.01;
function buildContainment(contours2) {
  const n = contours2.length;
  const parentOf = new Array(n).fill(-1);
  const areas = contours2.map((c) => c.bbox.w * c.bbox.h);
  for (let i = 0; i < n; i++) {
    const inner = contours2[i];
    let best = -1;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const outer = contours2[j];
      if (areas[j] <= areas[i]) continue;
      if (!bboxContains(outer.bbox, inner.bbox)) continue;
      if (!pointInPolygon(inner.points[0], outer.points)) continue;
      if (best < 0 || areas[j] < areas[best]) best = j;
    }
    parentOf[i] = best;
  }
  const childrenOf = {};
  for (let i = 0; i < n; i++) {
    if (parentOf[i] >= 0) (childrenOf[parentOf[i]] = childrenOf[parentOf[i]] || []).push(i);
  }
  return { parentOf, childrenOf };
}

// src/app/editor/business/dxf/parts.js
var PARSER_VERSION = "dxf-1";
var RE_ONLY_NUMBER = /^\d+(\.\d+)?$/;
var RE_DIM_ANNOTATION = /^\d+(\.\d+)?\s*[x×*]\s*\d+(\.\d+)?$/i;
var RE_FIELD_LABEL = /^[A-Za-z][A-Za-z0-9 .]*:?$/;
var RE_AREA_VALUE = /^\d+(\.\d+)?\s*(sq\.?\s*m|m2|m²)$/i;
var RE_QTY_ONLY = /^\d+\s*[对件块套张条根个]$/;
var RE_PAREN_ONLY = /^\(.*\)$/;
var RE_MATERIAL_LIST = /^[^，,]*[+＋][^，,]*$/;
var RE_PLACEHOLDER = /^(轮廓|未命名裁片)\s*\d*$/;
function isNotPieceName(s) {
  return RE_FIELD_LABEL.test(s) || RE_ONLY_NUMBER.test(s) || RE_DIM_ANNOTATION.test(s) || RE_AREA_VALUE.test(s) || RE_QTY_ONLY.test(s) || RE_PAREN_ONLY.test(s) || RE_MATERIAL_LIST.test(s) || RE_PLACEHOLDER.test(s);
}
function cleanPieceName(raw) {
  let t = String(raw || "").replace(/\\[A-Za-z][^;]*;/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/^[A-Za-z0-9\-.]+ +[Pp] */, "");
  t = t.replace(/[:：].*$/, "");
  const segs = t.split(" ");
  const q = segs.findIndex((x) => /^\d+\s*[对件块套张条根个]$/.test(x));
  if (q > 0) t = segs.slice(0, q).join(" ");
  return t.replace(/^\s*[Pp]\s+/, "").replace(/[:：]\s*$/, "").trim();
}
function pickNameAndMaterials(texts) {
  const list = Array.isArray(texts) ? texts : [];
  const materials = [];
  let pieceName = "";
  let annotation = "";
  const candidates = [];
  for (const t of list) {
    const raw = String(t?.text || "").trim();
    if (!raw) continue;
    let m;
    if (m = raw.match(/^Piece\s*Name\s*[:：]\s*(.+)$/i)) {
      pieceName = cleanFieldValue(m[1]);
      continue;
    }
    if (m = raw.match(/^Annotation\s*[:：]\s*(.+)$/i)) {
      annotation = cleanFieldValue(m[1]);
      continue;
    }
    if (/^(Style|Size|Sample|Quantity|Area)\b/i.test(raw)) continue;
    const cleaned = cleanPieceName(raw);
    if (!cleaned) continue;
    if (/\d\s*MM/i.test(cleaned)) {
      materials.push(cleaned);
      continue;
    }
    if (isNotPieceName(cleaned)) continue;
    candidates.push({ s: cleaned, h: Number(t?.height) || 0 });
  }
  if (!pieceName && candidates.length) {
    const maxH = Math.max(...candidates.map((c) => c.h));
    pieceName = candidates.filter((c) => c.h === maxH).sort((a, b) => b.s.length - a.s.length)[0].s;
  }
  return { name: pieceName, annotation, materials };
}
function cleanFieldValue(v) {
  return String(v || "").replace(/\\[A-Za-z][^;]*;/g, " ").replace(/\s+/g, " ").trim().replace(/^[@lL]\s*/, "").trim();
}
var byAreaDesc = (a, b) => b.areaMm2 - a.areaMm2;
function parseDxfToParts(input, { fileName = "", minAreaMm2 = 400 } = {}) {
  const geo = convertParts(input);
  const assembled = assembleParts({
    contours: geo.contours,
    texts: geo.texts,
    // [{ text, x, y, height, contourIndex }]
    minAreaMm2
  });
  return {
    fileName,
    source: "dxf",
    insunits: geo.insunits,
    unitScaleToMM: geo.unitScaleToMM,
    preset: detectFromFileName(fileName),
    ...assembled
  };
}
function assembleParts({ contours: contours2, texts = [], minAreaMm2 = 400 }) {
  const textsByContour = /* @__PURE__ */ new Map();
  let orphanTextCount = 0;
  for (const t of texts) {
    if (t.contourIndex >= 0) {
      if (!textsByContour.has(t.contourIndex)) textsByContour.set(t.contourIndex, []);
      textsByContour.get(t.contourIndex).push(t);
    } else {
      orphanTextCount += 1;
    }
  }
  const { parentOf, childrenOf } = buildContainment(contours2);
  const rootIndexes = contours2.map((_, i) => i).filter((i) => parentOf[i] < 0 || parentOf[parentOf[i]] >= 0);
  const parts = rootIndexes.map((i) => {
    const c = contours2[i];
    const holes = (childrenOf[i] || []).map((h) => contours2[h]);
    const biggestHole = holes.slice().sort((a, b) => b.bbox.w * b.bbox.h - a.bbox.w * a.bbox.h)[0] || null;
    const { name: pieceName, annotation, materials } = pickNameAndMaterials(textsByContour.get(c.index));
    const wMm = c.bbox.w;
    const hMm = c.bbox.h;
    const waste = biggestHole ? { wMm: biggestHole.bbox.w, hMm: biggestHole.bbox.h, bbox: biggestHole.bbox, holeCount: holes.length } : null;
    return {
      id: c.index,
      // 轮廓序号：稳定 key（预览图/高亮/删除都用它）
      pieceName,
      // 子部件名称 ← `Piece Name:` 的值（见 pickNameAndMaterials）
      // 位置/朝向标注 ← `Annotation:` 的值（如"左单位*1块反面"）→ 面板「工艺」列。
      // 用户口径 2026-10-13：这种位置标注要落到工艺里，不要挤在子部件名称那一列。
      spec: annotation || materials.join(" / "),
      wMm,
      hMm,
      sizeCm: formatSizeCm({ wMm, hMm }, waste),
      // 外形，有镂空时带「空W*H」
      areaM2: areaM2(wMm, hMm),
      qty: 1,
      // 与 Deepnest 一致：默认每片 1，合并同名同尺寸时累加
      waste,
      // 最大内孔（mm）；null = 没有镂空
      holes,
      // 全部内孔轮廓（预览图要画出来）
      points: c.points,
      // 外轮廓点（mm）
      bbox: c.bbox,
      areaMm2: wMm * hMm
    };
  });
  const kept = parts.filter((p) => p.areaMm2 >= minAreaMm2);
  const droppedCount = parts.length - kept.length;
  const sortedParts = assignPieceIds(kept.sort(byAreaDesc));
  return {
    parts: sortedParts,
    parserVersion: PARSER_VERSION,
    // P3：谁算的这份结果（复解析对比用）
    orphanTextCount,
    droppedCount,
    stats: {
      contourCount: kept.length,
      namedCount: kept.filter((p) => p.pieceName).length,
      specCount: kept.filter((p) => p.spec).length,
      holeCount: kept.filter((p) => p.waste).length,
      rawContourCount: contours2.length
    }
  };
}

// src/app/editor/business/dxf/sub-part-rules.js
var findCol = (headers, aliases) => {
  if (!Array.isArray(headers)) return -1;
  return headers.findIndex((h) => {
    const hs = String(h || "");
    return aliases.some((a) => hs.includes(a));
  });
};
var pick = (headers, aliases, fallback) => {
  const idx = findCol(headers, aliases);
  return idx >= 0 ? idx : fallback;
};
var applySubPartRules = (row, headers) => {
  if (!Array.isArray(row) || row.length === 0) return row;
  const SUB = pick(headers, ["\u5B50\u90E8\u4EF6", "Sub-part", "Sub-part Name"], 2);
  const NAME = pick(headers, ["\u540D\u79F0", "Name"], 1);
  const BOARD = pick(headers, ["\u5305\u677F", "Board"], 5);
  const EQUAL = pick(headers, ["\u7B49\u4EFD", "\u7B49\u5206", "Portions", "Equal"], 6);
  const SPLIT = pick(headers, ["\u62C6\u5206", "Split"], 10);
  const PROC = pick(headers, ["\u5DE5\u827A", "Process"], 11);
  const sub = String(row[SUB] || "").trim();
  const name = String(row[NAME] || "").trim();
  const kw = sub || name;
  const out = [...row];
  const fillIfEmpty = (idx, value) => {
    if (idx >= 0 && idx < out.length && !String(out[idx] ?? "").trim()) out[idx] = value;
  };
  const isArmrest = /[手扶]/.test(kw);
  if (SPLIT >= 0) {
    if (isArmrest) {
      if (!String(out[SPLIT] ?? "").trim()) out[SPLIT] = "\u5DE6\u624B,\u53F3\u624B";
    } else {
      const mapped = splitWordsFromProcess(out[PROC]);
      if (mapped.length && !String(out[SPLIT] ?? "").trim()) out[SPLIT] = mapped.join(",");
    }
  }
  if (!kw) return out;
  if (isArmrest) {
    fillIfEmpty(BOARD, "G");
    return out;
  }
  if (/面|前|后|底|上|下/.test(kw)) {
    fillIfEmpty(EQUAL, "1");
    return out;
  }
  fillIfEmpty(BOARD, "G");
  return out;
};
var SPLIT_PATTERNS = [
  /(?:左|中|右)(?:单|双|三|电)/g,
  // 左单 / 右双 / 中单 / 左电（电动位）
  /无扶(?:手)?(?:单|双|三)?/g,
  // 无扶单 / 无扶手 / 无扶
  /床头|床边|全套/g
  // 整组类
];
var splitRank = (w) => {
  const c = String(w || "")[0];
  if (c === "\u5DE6") return 0;
  if (c === "\u4E2D") return 1;
  if (c === "\u53F3") return 2;
  if (c === "\u65E0") return 3;
  return 4;
};
var splitWordsFromProcess = (text) => {
  const s = String(text || "");
  if (!s) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const re of SPLIT_PATTERNS) {
    for (const m of s.matchAll(re)) {
      const w = String(m[0] || "").trim();
      if (!w || seen.has(w)) continue;
      seen.add(w);
      out.push(w);
    }
  }
  out.sort((a, b) => splitRank(a) - splitRank(b));
  return out;
};

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function rowKeyParse(key) {
  const s = String(key ?? "");
  const bar = s.indexOf("|");
  if (bar <= 0) return null;
  const nodeId = s.slice(0, bar);
  const rowId = s.slice(bar + 1);
  return nodeId && rowId ? { nodeId, rowId } : null;
}
function rowIdOf(src) {
  if (!src) return null;
  if (src.rowId) return src.rowId;
  return rowKeyParse(src.identity)?.rowId ?? null;
}
function taskKeyOf(taskId) {
  const s = String(taskId || "");
  if (!s) return "notask";
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = (h << 5) + h + s.charCodeAt(i) >>> 0;
  }
  return h.toString(36).padStart(7, "0").slice(0, 8);
}
function ridOfTaskRow(taskId, rowIndex) {
  return `r${rowIndex}-p${taskKeyOf(taskId)}x${rowIndex}`;
}
var USER_ROW_PREFIX = "r-1-";
function protocolParamsOf(node) {
  return node.params?.protocolParams ?? {};
}
function normalizeBox(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return void 0;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return void 0;
  const c = (n) => Math.min(Math.max(n, 0), 1);
  const box = [c(nums[0]), c(nums[1]), c(nums[2]), c(nums[3])];
  if (box[2] - box[0] <= 1e-3 || box[3] - box[1] <= 1e-3) return void 0;
  return box;
}
function tableConfigOf(node) {
  const raw = protocolParamsOf(node).table;
  const fromData = node.data;
  const usable = (cand) => !!cand && Array.isArray(cand.columns) && Array.isArray(cand.rowCards);
  const src = usable(raw) ? raw : usable(fromData) ? fromData : { columns: [], rowCards: [] };
  const columns = src.columns.slice(0, TABLE_MAX_COLUMNS).map((c) => String(c ?? "").trim() || "\u672A\u547D\u540D\u5217");
  const normalizeCells = (cells) => columns.map((_x, i) => String(cells[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));
  const rawCards = Array.isArray(src.rowCards) ? src.rowCards : [];
  const rowCards = [];
  const used = /* @__PURE__ */ new Set();
  for (const card of rawCards.slice(0, TABLE_MAX_ROWS)) {
    const o = card && typeof card === "object" ? card : {};
    const rid = String(o.rid ?? "").trim();
    if (!rid) continue;
    if (used.has(rid)) continue;
    used.add(rid);
    const box = normalizeBox(card.box);
    const srcRaw = card.src;
    const src2 = srcRaw && typeof srcRaw === "object" ? {
      nodeId: String(srcRaw.nodeId ?? ""),
      identity: String(srcRaw.identity ?? ""),
      /*
       * ★ 2026-11-15：`rowId` 必须一起带出来。
       *   本函数一直是"挑字段"的写法 —— 上面注释就写着当年丢过 src/box 的教训。
       *   这次加语义字段 rowId 时我又漏了它：读一次就丢，
       *   判据退回比 identity 整串，等于白改（断言抓到）。
       *   规则：**src 加字段，这里必须同步加**，不许漏。
       */
      ...(srcRaw.rowId ?? "") !== "" ? { rowId: String(srcRaw.rowId) } : {}
    } : void 0;
    const originRaw = card.origin;
    const origin = originRaw && typeof originRaw === "object" ? {
      reviewNodeId: String(originRaw.reviewNodeId ?? ""),
      rid: String(originRaw.rid ?? "")
    } : void 0;
    const touchedRaw = card.touched;
    const touched = Array.isArray(touchedRaw) ? touchedRaw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : void 0;
    rowCards.push({
      rid,
      c: normalizeCells(Array.isArray(o.c) ? o.c : []),
      ...box ? { box } : {},
      ...touched && touched.length ? { touched } : {},
      /* ★ 2026-11-24 拆分来源（同上，挑字段写法必须同步加）*/
      ...typeof card.splitOf === "string" && card.splitOf.trim() ? { splitOf: card.splitOf.trim() } : {},
      ...src2 && src2.nodeId && src2.identity ? { src: src2 } : {},
      ...origin && origin.reviewNodeId && origin.rid ? { origin } : {}
    });
  }
  return {
    kind: "table",
    version: 1,
    columns,
    rows: rowCards.map((card) => card.c),
    rowCards,
    columnWidths: src.columnWidths,
    inputColumnWidths: src.inputColumnWidths,
    rowHeights: src.rowHeights,
    selectedRows: Array.isArray(src.selectedRows) ? src.selectedRows : [],
    mergedGroups: Array.isArray(src.mergedGroups) ? src.mergedGroups : []
  };
}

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

// src/app/editor/business/dxf/parse-dxf.ts
async function sha256OfBytes(bytes) {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const copy = new Uint8Array(bytes);
    const digest = await crypto.subtle.digest("SHA-256", copy);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return "";
}
function rowForPart(part, preset, rid) {
  const c = new Array(REVIEW_COLUMN_COUNT).fill("");
  c[COL.category] = preset.category || "";
  c[COL.name] = preset.name || "";
  c[COL.subPart] = part.pieceName || "";
  c[COL.size] = String(part.sizeCm || "").split("\u7A7A")[0];
  c[COL.qty] = String(part.qty || 1);
  c[COL.process] = part.spec || "";
  const filled = applySubPartRules(c, REVIEW_HEADERS) || c;
  return { rid, c: filled };
}
function parseDxfBytes(bytes, fileName, rowIdOf2) {
  const res = parseDxfToParts(bytes, { fileName });
  const rows = res.parts.map((part, index) => rowForPart(part, res.preset || {}, rowIdOf2(index)));
  const warnings = [];
  if (res.parts.length === 0) warnings.push(`${fileName} \u91CC\u6CA1\u627E\u5230\u95ED\u5408\u88C1\u7247`);
  if (res.droppedCount > 0) warnings.push(`\u6EE4\u6389\u788E\u6E23 ${res.droppedCount} \u4E2A`);
  if (res.orphanTextCount > 0) warnings.push(`${res.orphanTextCount} \u6761\u6587\u5B57\u6CA1\u5F52\u5C5E\u5230\u88C1\u7247`);
  return {
    rows,
    partIds: res.parts.map((part) => part.id),
    // 裁片稳定身份：`pieceId` + 重复片序号（第 2 片起带 #n，与老项目 pieceRefOf 同一写法）
    pieceKeys: res.parts.map((part) => {
      const id = String(part.pieceId || "");
      const occurrence = Number(part.pieceOccurrence) || 1;
      if (!id) return "";
      return occurrence > 1 ? `${id}#${occurrence}` : id;
    }),
    stats: res.stats,
    droppedCount: res.droppedCount || 0,
    parserVersion: res.parserVersion || PARSER_VERSION,
    warnings,
    parts: res.parts
  };
}

// src/app/editor/business/dxf/use-dxf-parts.ts
import { useEffect, useState, useSyncExternalStore } from "react";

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
function businessRoleOfType(nodeType) {
  if (!nodeType) return null;
  return BUSINESS_ROLE_OF_TYPE[nodeType] ?? null;
}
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

// src/app/editor/business/dxf/use-dxf-parts.ts
var cache = /* @__PURE__ */ new Map();
var pending = /* @__PURE__ */ new Map();
var failed = /* @__PURE__ */ new Set();
var version = 0;
var listeners = /* @__PURE__ */ new Set();
function bump() {
  version += 1;
  for (const l of [...listeners]) l();
}
function clearDxfPartsCache() {
  cache.clear();
  pending.clear();
  failed.clear();
  bump();
}
function subscribeDxfParts(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function dxfPartsVersion() {
  return version;
}
function dxfPartsFailed(path) {
  return failed.has(path);
}
function cachedDxfParts(path) {
  if (!path) return null;
  return cache.get(path) ?? null;
}
function primeDxfPartsCache(path, parts) {
  if (!path) return;
  cache.set(path, parts);
  failed.delete(path);
  bump();
}

// src/app/editor/business/layout/engineGeometry.ts
var import_polygon_clipping = __toESM(require_polygon_clipping_cjs(), 1);

// src/app/editor/business/layout/metrics.ts
var NUL = String.fromCharCode(0);
function utilIdentityKey(category, name, desc) {
  return `${String(category ?? "").trim()}${NUL}${String(name ?? "").trim()}${NUL}${String(desc ?? "").trim()}`;
}
function plateHasParts(p) {
  return Number(p.items) > 0 || Number(p.partAreaMm2) > 0;
}
function lastSheetOf(plates) {
  const list = plates ?? [];
  const used = list.map((p, pos) => ({ p, pos })).filter(({ p }) => plateHasParts(p));
  if (!used.length) return { ok: false, reason: "\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u4E86\u4EF6\u7684\u677F" };
  if (used.length === 1) return { ok: true, pos: used[0].pos };
  const flagged = used.filter(({ p }) => p.isLast === true && Number.isFinite(p.nestOrder));
  if (flagged.length === 1) return { ok: true, pos: flagged[0].pos };
  if (flagged.length > 1) return { ok: false, reason: "\u7ED3\u679C\u91CC\u6807\u4E86\u4E0D\u6B62\u4E00\u5F20\u6700\u540E\u4E00\u5F20\uFF0C\u6570\u636E\u5F02\u5E38\uFF0C\u8BF7\u91CD\u6392" };
  return { ok: false, reason: "\u8FD9\u4EFD\u6392\u7248\u7ED3\u679C\u6CA1\u6709 NestFab \u5B9E\u9645\u51FA\u677F\u987A\u5E8F\uFF08\u65E7\u7ED3\u679C\uFF09\uFF0C\u5206\u4E0D\u51FA\u54EA\u5F20\u6CA1\u6392\u6EE1\uFF0C\u8BF7\u91CD\u6392" };
}
function sheetNoOf(p, i = 0) {
  if (p && Number.isFinite(Number(p.nestOrder))) return Number(p.nestOrder);
  if (p && Number.isFinite(Number(p.index))) return Number(p.index);
  return i + 1;
}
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

// src/app/editor/business/layout/materialRules.ts
var ENTRIES = [
  /* 板材：定尺板 90° 转（板有长宽方向，常规开料只转 90°）*/
  { kind: "board", label: "\u677F\u6750", method: "sheet", match: ["\u677F\u6750", "\u5C01\u677F", "\u5939\u677F"], remarkDefaults: { v1: 1220, v2: 2440 }, rotations: "quarter" },
  /* 海绵：2000×v1 的块 */
  { kind: "sponge", label: "\u6D77\u7EF5", method: "sheet", match: ["\u6D77\u7EF5", "\u4E73\u80F6", "\u8BB0\u5FC6\u68C9"], remarkDefaults: { v1: 1500 }, rotations: "quarter" },
  /* 牛皮：皮张（不规则），自由旋转 —— 正反件也靠旋转控制（用户 2026-11-26）*/
  { kind: "leather", label: "\u725B\u76AE", method: "hide", match: ["\u5934\u5C42\u725B\u76AE"], remarkDefaults: { v1: 95 }, rotations: "free" },
  /* 革布：卷材按门幅（v1 米）排，0/180°（顺毛/纹路）*/
  { kind: "fabric", label: "\u9769\u5E03", method: "roll", match: ["\u4EBA\u9020\u9769", "\u5E03\u7C7B", "\u8F85\u5E03"], remarkDefaults: { v1: 1.4 }, rotations: "half" },
  { kind: "wood", label: "\u6728\u65B9", method: "1d", match: ["\u6728\u65B9"], remarkDefaults: { v1: 2e3 } }
];
var GENERIC_CATEGORIES = /* @__PURE__ */ new Set([
  "\u8BB0\u53F7\u7B14",
  "\u8F66\u7F1D\u7EBF",
  "\u5546\u6807",
  "\u8F66\u7F1D\u8F85\u6599",
  "\u62C9\u94FE\u5934",
  "\u8017\u6750",
  "\u9489\u67B6\u67AA\u9489",
  "\u6253\u5E95\u67AA\u9489",
  "\u626A\u5DE5\u67AA\u9489",
  "\u80F6\u6C34",
  "\u5F39\u7C27",
  "\u5F39\u7C27\u914D\u6599",
  "\u6253\u5E95\u8F85\u6599",
  "\u76D6\u9489\u6761",
  "\u5E95\u5E03",
  "\u87BA\u4E1D",
  "\u811A",
  "\u529F\u80FD\u4EF6",
  "\u8FDE\u63A5\u6263",
  "\u68C9\u888B",
  "\u7F16\u7EC7\u888B",
  "\u6C14\u6CE1\u888B",
  "\u65E0\u5C18\u888B",
  "\u5185\u888B",
  "\u5E73\u53E3\u7BB1",
  "\u642D\u53E3\u7BB1",
  "\u4E00\u9875\u7BB1",
  "\u5929\u5730\u7BB1",
  "\u7EB8\u677F",
  "\u62A4\u677F",
  "\u62A4\u89D2",
  "\u5305\u88C5\u8F85\u6599",
  "\u8F66\u5DE5\u4E1D\u68C9",
  "\u8F66\u5DE5\u7EBA\u5E03",
  "\u8F66\u5DE5\u9177\u5E03",
  "\u626A\u5DE5\u4E1D\u68C9",
  "\u5F00\u5F2F\u6599",
  "\u5F00\u76F4\u6599",
  "\u9489\u67B6",
  "\u5F00\u7EF5",
  "\u8D34\u7EF5",
  "\u88C1\u771F\u76AE",
  "\u88C1\u8F85\u6599",
  "\u88C1\u5DE5",
  "\u8F66\u5DE5",
  "\u8F66\u8F85\u6599",
  "\u626A\u5DE5",
  "\u5305\u88C5",
  "\u5145\u5305",
  "\u5206\u644A\u8D39\u7528",
  "\u56FA\u5B9A\u8D39\u7528",
  "\u62A4\u6761",
  "\u5229\u6DA6",
  "\u5377\u7EF5",
  "\u5377\u68C9",
  "\u586B\u5145\u7EF5",
  "\u68C9\u6BE1",
  "\u5E8A\u7F51",
  "\u5305\u88C5\u7EB8",
  "\u4E1D\u7EF5",
  "\u4E1D\u68C9",
  "\u88C1\u526A",
  "\u8F66\u7F1D",
  "\u9501\u8FB9",
  "\u5E8A\u57AB\u6253\u5E95",
  "\u6253\u5E95",
  "\u6263\u5E03",
  "\u56F4\u8FB9",
  "\u5145\u5305\u68C9",
  "\u8D39\u7528",
  "\u8FD0\u8F93\u8D39",
  "\u62A5\u4EF7\u7CFB\u7EDF",
  "\u8F66\u5DE5\u6D77\u7EF5",
  "\u526A\u7EF5",
  "\u8F66\u5185\u888B",
  /* 前端历史上按五金跳过、用户数据里见过的写法 */
  "\u6253\u5B54\u67AA\u9489",
  "\u62C9\u624B",
  "\u4E94\u91D1",
  "\u4E94\u91D1\u4EF6",
  /* 真实核对表（KS1075/1076/1077/1271 每张都有）：外购白胚、人工工序 —— 不是料，不排样 */
  "\u767D\u80DA",
  "\u5176\u4ED6\u4EBA\u5DE5"
]);
var GENERIC_REMARK_DEFAULTS = {
  \u5377\u68C9: { v1: 2.16 },
  \u5377\u7EF5: { v1: 2.16 },
  \u5305\u88C5\u7EB8: { v1: 2.16 },
  \u4E1D\u68C9: { v1: 2.16 },
  \u4E1D\u7EF5: { v1: 2.16 }
};
var CATEGORY_REMARK_DEFAULTS = {
  \u5C01\u677F: { v1: 1920, v2: 920 },
  \u5939\u677F: { v1: 1920, v2: 920 },
  \u4EBA\u9020\u9769: { v1: 1.4 },
  \u5E03\u7C7B: { v1: 1.42 },
  \u8F85\u5E03: { v1: 1.55 }
};
var entryOfKind = (kind) => ENTRIES.find((e) => e.kind === kind);
var ASSIGNABLE_KINDS = [
  ...ENTRIES.map((e) => ({ kind: e.kind, label: e.label })),
  { kind: "generic", label: "\u4E0D\u6392\u6837\uFF08\u4E94\u91D1/\u8F85\u6599\uFF09" }
];
function nestMethodOf(kind) {
  return entryOfKind(kind)?.method ?? "none";
}
function defaultRotationOf(kind) {
  return entryOfKind(kind)?.rotations;
}
function materialKindOf(category) {
  const c = String(category ?? "").trim();
  if (!c) return "unknown";
  for (const e of ENTRIES) if (e.match.some((m) => m === "\u6728\u65B9" ? c === m : c.includes(m))) return e.kind;
  return GENERIC_CATEGORIES.has(c) ? "generic" : "unknown";
}
function resolveKindOf(category, assigned) {
  const base = materialKindOf(category);
  if (base !== "unknown") return base;
  const pick2 = assigned?.[String(category ?? "").trim() || "\u672A\u5206\u7C7B"];
  return pick2 && pick2 !== "unknown" ? pick2 : "unknown";
}
var num = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function parenthesisContent(remark) {
  const s = String(remark ?? "");
  const m = s.match(/[（(]([^（）()]*)[）)]/);
  return m ? m[1] : "";
}
function remarkDefaultsOf(category, kind) {
  const c = String(category ?? "").trim();
  return CATEGORY_REMARK_DEFAULTS[c] ?? entryOfKind(kind)?.remarkDefaults ?? GENERIC_REMARK_DEFAULTS[c] ?? {};
}
function parseRemarkParams(remark, category, kind = materialKindOf(category)) {
  const text = parenthesisContent(remark);
  const nums = text.match(/\d+(\.\d+)?/g) ?? [];
  const d = remarkDefaultsOf(category, kind);
  const v1 = nums.length > 0 ? parseFloat(nums[0] ?? "") : 0;
  const v2 = nums.length > 1 ? parseFloat(nums[1] ?? "") : 0;
  const fromDefault = !v1 && !!d.v1 || !v2 && !!d.v2;
  return { v1: v1 || d.v1 || 0, v2: v2 || d.v2 || 0, text, fromDefault };
}
function bucketSpecOf(kind, ph) {
  const method = nestMethodOf(kind);
  const fromDefault = ph.fromDefault;
  if (method === "sheet") {
    return kind === "sponge" ? { method, widthMm: ph.v1, lengthMm: 2e3, fromDefault } : { method, widthMm: Math.min(ph.v1, ph.v2), lengthMm: Math.max(ph.v1, ph.v2), fromDefault };
  }
  if (method === "roll") return { method, widthMm: Math.round(ph.v1 * 1e3), fromDefault };
  if (method === "hide") return { method, version: ph.v1, fromDefault };
  if (method === "1d") return { method, stockMm: ph.v1, fromDefault };
  return { method: "none" };
}
function splitSize(size) {
  return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}
function materialDescOf(kind, row, ph) {
  const seg = splitSize(String(row[COL.size] ?? ""));
  const widCm = num(seg[1]);
  const thickCm = num(seg[2]);
  if (kind === "board") {
    const nameStr = String(row[COL.name] ?? "");
    const withUnit = [...nameStr.matchAll(/(\d+(?:\.\d+)?)\s*(?:mm|毫米|厘(?!米))/gi)];
    const thick = withUnit.length ? parseFloat(withUnit[withUnit.length - 1][1] ?? "0") || 0 : parseFloat(nameStr.match(/\d+(\.\d+)?/)?.[0] ?? "") || 0;
    return [ph.v1, ph.v2, thick].filter((x) => String(x ?? "") !== "").join("*");
  }
  if (kind === "sponge") return `2000*${ph.v1}*${thickCm * 10}`;
  if (kind === "wood") return `${ph.v1}*${widthOrZero(widCm) * 10}*${thickCm * 10}`;
  const text = String(ph.text ?? "").trim();
  return text || (ph.v1 > 0 ? String(ph.v1) : "");
}
function widthOrZero(w) {
  return Number.isFinite(w) ? w : 0;
}
function bucketKeyOf(category, name, desc) {
  return [category, name, desc].map((x) => String(x ?? "").trim()).join("|");
}

// src/app/editor/business/layout/params.ts
function rotationsOf(kind) {
  switch (kind) {
    case "free":
      return { kind: "continuous" };
    case "quarter":
      return { kind: "discrete", degrees: [0, 90, 180, 270] };
    case "half":
      return { kind: "discrete", degrees: [0, 180] };
    case "none":
    default:
      return { kind: "discrete", degrees: [0] };
  }
}
function modeOf(kind) {
  return kind === "strip" ? "strip" : "sheets";
}
function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function orientOf(part) {
  const o = part.orientation;
  return o && (o.rotations || o.mirror) ? `${o.rotations ?? ""}|${o.mirror ? "mirror" : ""}` : "";
}
var unmirroredCache = /* @__PURE__ */ new WeakMap();
function shapePointsOf(part) {
  const pts = part.points;
  if (!part.orientation?.mirror) return pts;
  let back = unmirroredCache.get(pts);
  if (!back) {
    back = pts.map(([x, y]) => [-x, y]);
    unmirroredCache.set(pts, back);
  }
  return back;
}
function partSignatureOf(part) {
  let g;
  if (part.points && part.points.length >= 3) g = shapeDigestOf(shapePointsOf(part));
  else if (part.geoLoading && isCurrentDigest(part.geoDigest)) g = part.geoDigest;
  if (!g) return null;
  const o = orientOf(part);
  return { g, q: Math.max(1, Math.round(Number(part.qty) || 1)), s: String(part.size ?? "").trim(), ...o ? { o } : {} };
}
function partsSignatureOf(parts) {
  const out = {};
  for (const p of parts) {
    const sig = partSignatureOf(p);
    if (sig && !(p.rid in out)) out[p.rid] = sig;
  }
  return out;
}
function skippedPartsText(skipped) {
  return skipped.map((s) => `\u300C${s.name}\u300D\uFF08${s.reason}\uFF09`).join("\uFF1B");
}
var MAX_COPIES = 500;
var MAX_SHEET_STOCK = 500;
function buildNestingRequest(input) {
  const { params, group, containers } = input;
  if (!group || group.parts.length === 0) {
    return { ok: false, error: "\u8FD9\u7EC4\u8FD8\u6CA1\u6709\u96F6\u4EF6\uFF1A\u5148\u8FDE\u6838\u5BF9\u8868\uFF08\u6570\u636E\uFF09\u4E0E DXF/\u8F6E\u5ED3\uFF08\u51E0\u4F55\uFF09" };
  }
  const loading = group.parts.filter((p) => p.geoLoading).length;
  if (loading) return { ok: false, error: `\u8FD8\u6709 ${loading} \u4E2A\u96F6\u4EF6\u7684\u51E0\u4F55\u5728\u52A0\u8F7D\uFF08DXF \u89E3\u6790\u4E2D\uFF09\uFF0C\u7A0D\u7B49\u51E0\u79D2\u518D\u6392` };
  if (group.missingGeo >= group.parts.length) {
    return { ok: false, error: "\u5168\u90E8\u96F6\u4EF6\u90FD\u7F3A\u51E0\u4F55\uFF1A\u628A DXF \u6216\u8F6E\u5ED3\u8FDE\u8FDB\u6765" };
  }
  const withGeo = group.parts.filter((p) => p.points && p.points.length >= 3);
  if (withGeo.length === 0) {
    return { ok: false, error: "\u6CA1\u6709\u53EF\u7528\u8F6E\u5ED3\uFF1A\u96F6\u4EF6\u70B9\u4E0D\u8DB3 3 \u4E2A\uFF0C\u68C0\u67E5 DXF/\u8F6E\u5ED3\u662F\u5426\u89E3\u6790\u6210\u529F" };
  }
  const skipped = [];
  const usable = withGeo.flatMap((p) => {
    const ring = prepareEngineRing(p.points);
    if (ring.ok) return [{ ...p, points: ring.points }];
    skipped.push({ rid: p.rid, name: p.name || p.rid, reason: ring.reason });
    return [];
  });
  if (usable.length === 0) {
    return { ok: false, error: `${skipped.length} \u4E2A\u96F6\u4EF6\u7684\u8F6E\u5ED3\u90FD\u65E0\u6CD5\u9001\u6392\uFF1A${skippedPartsText(skipped)}` };
  }
  const hasContainers = (containers?.length ?? 0) > 0;
  const wantOutline = params.containerKind === "outline";
  const isOutline = wantOutline || hasContainers;
  const mode = isOutline ? "sheets" : modeOf(params.containerKind);
  const outlineCount = isOutline ? containers?.length ?? 0 : 0;
  const isSheets = mode === "sheets";
  let binW;
  let binL;
  if (isOutline) {
    const boxes = (containers ?? []).map((c) => boundsOf(c.points));
    binL = Math.max(1, ...boxes.map((b) => b.w));
    binW = Math.max(1, ...boxes.map((b) => b.h));
  } else {
    binW = Math.max(1, params.binWidth);
    binL = isSheets ? Math.max(1, params.binLength) : binW;
  }
  if (params.engine === "nestfab" && mode === "strip") {
    return {
      ok: false,
      error: "NestFab \u4E0D\u652F\u6301\u8FDE\u7EED\u5377\u6750\uFF1A\u8BF7\u628A\u5BB9\u5668\u6539\u6210\u300C\u677F\u6750\u300D\uFF0C\u6216\u628A\u5F15\u64CE\u5207\u56DE sparrow"
    };
  }
  if (isOutline && outlineCount === 0) {
    return { ok: false, error: "\u9009\u4E86\u300C\u4E0D\u89C4\u5219\u5BB9\u5668\u300D\u4F46\u8FD8\u6CA1\u5BFC\u5165\u5BB9\u5668\u8F6E\u5ED3" };
  }
  if (isOutline && params.engine === "sparrow") {
  }
  if (!isOutline) {
    if (!(binW > 0) || !(binL > 0)) {
      return { ok: false, error: "\u677F\u6750\u5C3A\u5BF8\u65E0\u6548\uFF1A\u5BBD\u548C\u957F\u90FD\u8981\u5927\u4E8E 0" };
    }
  }
  if (!isOutline) {
    const edge = Math.max(0, params.margin);
    if (!(binW - 2 * edge > 0)) {
      return {
        ok: false,
        error: `\u8FB9\u8DDD\u8FC7\u5927\uFF08${edge}mm\uFF09\uFF1A\u6750\u6599\u5BBD ${binW}mm \u51CF\u53BB\u4E24\u4FA7\u8FB9\u8DDD\u540E\u5DF2\u65E0\u53EF\u7528\u533A\u57DF`
      };
    }
    if (!(binW - 2 * params.spacing > 0)) {
      return {
        ok: false,
        error: `\u95F4\u9699\u8FC7\u5927\uFF08${params.spacing}mm\uFF09\uFF1A\u6750\u6599\u5BBD ${binW}mm \u51CF\u53BB\u4E24\u4FA7\u95F4\u9699\u540E\u5DF2\u65E0\u53EF\u7528\u533A\u57DF`
      };
    }
  }
  const sets = Math.max(1, Math.round(params.sets || 1));
  const totalCopies = usable.reduce((n, p) => n + Math.max(1, Math.round(p.qty)) * sets, 0);
  if (totalCopies > MAX_COPIES) {
    return {
      ok: false,
      error: `\u603B\u4EF6\u6570 ${totalCopies} \u8D85\u8FC7\u4E0A\u9650 ${MAX_COPIES}\uFF1A\u8BF7\u51CF\u5C11\u751F\u4EA7\u5957\u6570\uFF08\u5F53\u524D ${sets} \u5957\uFF09`
    };
  }
  const sheetStock = params.engine === "nestfab" ? Math.min(MAX_SHEET_STOCK, Math.max(1, totalCopies)) : void 0;
  if (!isOutline) {
    const limitW = params.binWidth - 2 * Math.max(0, params.margin);
    const limitL = params.binLength - 2 * Math.max(0, params.margin);
    for (const part of usable) {
      const box = boundsOf(part.points);
      const fits = box.w <= limitW + 1e-6 && box.h <= limitL + 1e-6 || (part.orientation?.rotations ?? params.rotations) !== "none" && box.h <= limitW + 1e-6 && box.w <= limitL + 1e-6;
      if (!fits) {
        return {
          ok: false,
          error: `\u96F6\u4EF6\u300C${part.name || part.rid}\u300D\u5C3A\u5BF8 ${box.w.toFixed(1)}\xD7${box.h.toFixed(1)}mm \u8D85\u51FA\u53EF\u7528\u677F\u6750 ${limitW.toFixed(0)}\xD7${limitL.toFixed(0)}mm`
        };
      }
    }
  }
  const ordered = usable.slice().sort((a, b) => a.rid < b.rid ? -1 : a.rid > b.rid ? 1 : 0);
  const ridByIndex = ordered.map((p) => p.rid);
  const parts = ordered.map((p) => ({
    name: p.rid,
    /* nestfab 会生成 `${rid}#${copyIndex}`，回来能 split('#') 反查 */
    points: normalizePolygonToOrigin(p.points ?? []),
    qty: Math.max(1, Math.round(p.qty)) * sets,
    /* ★ GB-16 P6 D6 单件旋转覆盖（跟卡片走就不带，请求与以前逐字节相同）*/
    ...p.orientation?.rotations ? { rotations: rotationsOf(p.orientation.rotations) } : {}
  }));
  const request = {
    parts,
    binWidth: binW,
    binLength: binL,
    /** 用户填的"长"（材料长度）。条带模式画绿框用它（Workspace.tsx:396-399），
     *  但传给后端的 binLength 是 binWidth（solver.worker.ts:366）—— 两者必须分开存。 */
    materialLengthMm: Math.max(1, params.binLength),
    spacing: Math.max(0, params.spacing),
    /* ★ 套数显式发给后端（件数已乘过它，后端无法反推），并要求结果回显 ——
       producer 算反写要用它把"排版用量(N套)"换算到与净用量(单套)同单位。 */
    sets: Math.max(1, Math.round(params.sets) || 1),
    /* ★ 边距字段名是 edgeSpacingMm（不是 margin）—— nestfabStreamService.js:87 / sparrowNativeService.js:372
       ★ 用户拍板（2026-11-09 选 A「跟源项目等价」）：
         源项目容器模式**照传用户边距**（solver.worker.ts:626 `edgeSpacingMm: EDGE_SPACING_MM`），
         后端 sparrowNativeService.js:589-592 会把它按 0 处理并在 buildVirtualStrip 里加回去。
         所以这里也照传原值 —— 与源项目行为逐位一致（含那个 edge 偏移）。 */
    edgeSpacingMm: Math.max(0, params.margin),
    rotations: rotationsOf(params.rotations),
    /* ★ 时限唯一出口：按当前引擎取它自己那份挡位（老数据带错值也在这里被纠正）*/
    timeLimitSec: layoutTimeLimitSec(params),
    mode,
    engine: params.engine,
    ...sheetStock !== void 0 ? { sheetStock } : {},
    ...hasContainers ? {
      /* ⚠ 发请求前**必须归零**（幂等）：后端 sparrowNativeService.js:238-242 会
         把容器平移到左下角 (0,0) 再排；前端若发未归零的旧数据（中心坐标 -906..905），
         零件的坐标系与画布画的轮廓就会整体错开一个偏移量。 */
      containers: containers.map((c) => normalizePolygonToOrigin(c.points))
    } : {}
  };
  return {
    ok: true,
    request,
    ridByIndex,
    skipped,
    signature: partsSignatureOf(withGeo)
  };
}
function boundsOf(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { w: 0, h: 0 };
  return { w: maxX - minX, h: maxY - minY };
}
var DEFAULT_LAYOUT_PARAMS = {
  engine: "sparrow",
  containerKind: "sheet",
  /**
   * 板尺寸默认值（2026-11-14 语义掰正后）：
   *   binLength = X（界面「长」）→ 2440
   *   binWidth  = Y（界面「宽」）→ 1220
   *   → 界面默认显示「宽 1220 / 长 2440」，与用户惯用板型、以及他在官方 GUI 里
   *     手工新建板材容器时填的（宽 1220、长 2440）完全一致。
   * ⚠ 这不是"官方默认值"（官方默认板规格未确认，反编译里由工程文件带），
   *   是用户惯用值 —— 已按用户 2026-11-14 明确更正。
   */
  binWidth: 1220,
  binLength: 2440,
  rotations: "free",
  /**
   * 间隙默认 **10** —— 官方 GUI 实测默认值（用户截图：Part Spacing 10.000）。
   * 按用户要求：默认值必须**显示在控件里**（初始输入），不是藏在代码里当隐含默认。
   */
  spacing: 10,
  margin: 10,
  /*
   * ★ 2026-11-15 定稿：**两个引擎各自一份时档**，互不换算、可分别设置。
   *   默认都是"标准"，但含义不同：sparrow 标准 = 300 秒，NestFab 标准 = 60 秒。
   *   timeLimitSec 只是兼容字段/诊断显示，发请求不读它（读 layoutTimeLimitSec）。
   */
  timePresetByEngine: { sparrow: "standard", nestfab: "standard" },
  timeLimitSec: 300,
  sets: 1
};
var TIME_PRESETS_BY_ENGINE = {
  sparrow: [
    ["fast", "\u5FEB\u901F", 150],
    ["standard", "\u6807\u51C6", 300],
    ["deep", "\u6DF1\u5EA6", 600]
  ],
  nestfab: [
    ["fast", "\u5FEB\u901F", 30],
    ["standard", "\u6807\u51C6", 60],
    ["deep", "\u6DF1\u5EA6", 90]
  ]
};
var TIME_PRESETS = TIME_PRESETS_BY_ENGINE.sparrow;
function timePresetsOf(engine) {
  return TIME_PRESETS_BY_ENGINE[engine] ?? TIME_PRESETS_BY_ENGINE.sparrow;
}
function timeLimitSecOf(engine, preset) {
  const table = timePresetsOf(engine);
  return table.find(([k]) => k === preset)?.[2] ?? table[1][2];
}
function timePresetOf(engine, sec) {
  const table = timePresetsOf(engine);
  const target = Math.max(1, Number(sec) || 0);
  let key = table[1][0];
  let best = Infinity;
  for (const [k, , v] of table) {
    const d = Math.abs(Math.log(target / v));
    if (d < best) {
      best = d;
      key = k;
    }
  }
  return key;
}
function timePresetForKey(params) {
  const engine = params.engine === "nestfab" ? "nestfab" : "sparrow";
  return params.timePresetByEngine?.[engine] ?? timePresetOf(engine, params.timeLimitSec);
}
function layoutTimeLimitSec(params) {
  const engine = params.engine === "nestfab" ? "nestfab" : "sparrow";
  return timeLimitSecOf(engine, timePresetForKey(params));
}
var SPEC_FIELDS = ["containerKind", "binWidth", "binLength"];
function bucketParamsOf(layout, group) {
  const sources = {};
  const params = { ...DEFAULT_LAYOUT_PARAMS };
  const set = (k, v, src) => {
    if (v === void 0) return;
    params[k] = v;
    sources[k] = src;
  };
  for (const k of Object.keys(DEFAULT_LAYOUT_PARAMS)) sources[k] = "default";
  const card = layout?.params ?? {};
  for (const k of Object.keys(card)) {
    if (SPEC_FIELDS.includes(k)) continue;
    set(k, card[k], "card");
  }
  if (group) {
    const sp = group.spec;
    const fromRemark = "fromDefault" in sp && sp.fromDefault ? "default" : "remark";
    if (sp.method === "sheet") {
      set("containerKind", "sheet", "default");
      set("binWidth", sp.widthMm, fromRemark);
      set("binLength", sp.lengthMm, fromRemark);
    } else if (sp.method === "roll") {
      set("containerKind", "strip", "default");
      set("binWidth", sp.widthMm, fromRemark);
    } else if (sp.method === "hide") {
      set("containerKind", "outline", "default");
    }
    if (card.rotations === void 0) set("rotations", defaultRotationOf(group.kind), "default");
    const manual = layout?.paramsByBucket?.[group.key] ?? {};
    for (const k of Object.keys(manual)) set(k, manual[k], "manual");
  }
  const containers = group?.method === "hide" ? layout?.containers ?? [] : [];
  const specMismatch = group ? specMismatchOf(group.spec, params) : void 0;
  return { params, sources, containers, ...specMismatch ? { specMismatch } : {} };
}
function specMismatchOf(spec, p) {
  if (spec.method === "sheet" && p.containerKind === "sheet") {
    const a = [spec.widthMm, spec.lengthMm].sort((x, y) => x - y);
    const b = [p.binWidth, p.binLength].sort((x, y) => x - y);
    if (!(a[0] > 0 && a[1] > 0) || Math.abs(a[0] - b[0]) <= 0.5 && Math.abs(a[1] - b[1]) <= 0.5) return void 0;
    return { remark: `${spec.lengthMm}\xD7${spec.widthMm}`, now: `${p.binLength}\xD7${p.binWidth}`, bomRatio: b[0] * b[1] / (a[0] * a[1]) };
  }
  if (spec.method === "roll" && p.containerKind === "strip") {
    if (!(spec.widthMm > 0) || Math.abs(spec.widthMm - p.binWidth) <= 0.5) return void 0;
    return { remark: `\u95E8\u5E45 ${spec.widthMm}`, now: `\u95E8\u5E45 ${p.binWidth}`, bomRatio: p.binWidth / spec.widthMm };
  }
  return void 0;
}

// src/app/editor/business/layout/engineGeometry.ts
var BOX_EPS_MM = 0.01;
var AREA_REL_EPS = 1e-3;
var f = Math.fround;
function approxEqF32(a, b) {
  if (a === b) return true;
  if (Math.abs(a - b) <= 11920929e-14) return true;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat32(0, a);
  view.setFloat32(4, b);
  const ia = view.getInt32(0);
  const ib = view.getInt32(4);
  if (ia < 0 !== ib < 0) return false;
  return Math.abs(ia - ib) <= 4;
}
function edgesCollide(p1, p2, p3, p4) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const [x3, y3] = p3;
  const [x4, y4] = p4;
  if (Math.max(Math.min(x1, x2), Math.min(x3, x4)) > Math.min(Math.max(x1, x2), Math.max(x3, x4))) return false;
  if (Math.max(Math.min(y1, y2), Math.min(y3, y4)) > Math.min(Math.max(y1, y2), Math.max(y3, y4))) return false;
  const tNom = f(f(f(x2 - x4) * f(y4 - y3)) - f(f(y2 - y4) * f(x4 - x3)));
  const denom = f(f(f(x2 - x1) * f(y4 - y3)) - f(f(y2 - y1) * f(x4 - x3)));
  const uNom = f(f(f(x2 - x4) * f(y2 - y1)) - f(f(y2 - y4) * f(x2 - x1)));
  if (denom === 0) return false;
  const t = f(tNom / denom);
  const u = f(uNom / denom);
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
function signedArea(points) {
  let s = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}
function boxOf(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}
function engineRingIssue(points) {
  if (points.length < 3) return "\u8F6E\u5ED3\u70B9\u4E0D\u8DB3 3 \u4E2A";
  if (!points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return "\u8F6E\u5ED3\u91CC\u6709\u65E0\u6548\u5750\u6807";
  const ccw = signedArea(points) < 0 ? points.slice().reverse() : points.slice();
  const closed = normalizePolygonToOrigin(ccw);
  closed.push(closed[0]);
  const q = closed.map(([x, y]) => [f(x), f(y)]);
  if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
  const n0 = q.length;
  const drop = [];
  for (let i = 0; i < n0; i += 1) {
    const j = (i + 1) % n0;
    if (approxEqF32(q[i][0], q[j][0]) && approxEqF32(q[i][1], q[j][1])) drop.push(i);
  }
  for (const i of drop.reverse()) if (i < q.length) q.splice(i, 1);
  if (new Set(q.map(([x, y]) => `${x},${y}`)).size !== q.length) return "\u8F6E\u5ED3\u6709\u4E0D\u76F8\u90BB\u7684\u91CD\u590D\u9876\u70B9\uFF08\u5E38\u89C1\u4E8E\u540C\u4E00\u6761\u8F6E\u5ED3\u63CF\u4E86\u4E24\u904D\uFF09";
  if (q.length < 3) return "\u8F6E\u5ED3\u70B9\u4E0D\u8DB3 3 \u4E2A";
  const n = q.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (i + 1 === j || i === 0 && j === n - 1) continue;
      if (edgesCollide(q[i], q[(i + 1) % n], q[j], q[(j + 1) % n])) return `\u8F6E\u5ED3\u81EA\u76F8\u4EA4\uFF08\u7B2C ${i + 1}\u3001${j + 1} \u6761\u8FB9\u76F8\u4EA4\uFF09`;
    }
  }
  let sigma = 0;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    sigma = f(sigma + f(f(q[i][1] + q[j][1]) * f(q[i][0] - q[j][0])));
  }
  if (sigma === 0) return "\u8F6E\u5ED3\u9762\u79EF\u4E3A 0";
  return null;
}
var fmt = (v) => Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
var preparedCache = /* @__PURE__ */ new WeakMap();
function prepareEngineRing(points) {
  const hit = preparedCache.get(points);
  if (hit) return hit;
  const out = prepareUncached(points);
  preparedCache.set(points, out);
  return out;
}
function prepareUncached(points) {
  const issue = engineRingIssue(points);
  if (!issue) return { ok: true, points: points.map(([x, y]) => [x, y]), repaired: false };
  if (points.length < 3 || !points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return { ok: false, reason: issue };
  let merged;
  try {
    merged = import_polygon_clipping.default.union([points.map(([x, y]) => [x, y])]);
  } catch (e) {
    return { ok: false, reason: `${issue}\uFF0C\u81EA\u52A8\u5408\u5E76\u5931\u8D25\uFF08${e instanceof Error ? e.message : String(e)}\uFF09` };
  }
  if (merged.length !== 1) return { ok: false, reason: `${issue}\uFF0C\u5408\u5E76\u540E${merged.length ? `\u88C2\u6210 ${merged.length} \u5757` : "\u4EC0\u4E48\u90FD\u4E0D\u5269"}\uFF0C\u65E0\u6CD5\u5224\u65AD\u54EA\u5757\u662F\u96F6\u4EF6` };
  if (merged[0].length > 1) return { ok: false, reason: `${issue}\uFF0C\u5408\u5E76\u540E\u5E26 ${merged[0].length - 1} \u4E2A\u6D1E\uFF0C\u9001\u6392\u4F1A\u6539\u53D8\u9762\u79EF` };
  const outer = merged[0][0].map(([x, y]) => [x, y]);
  const last = outer[outer.length - 1];
  if (outer.length > 1 && last[0] === outer[0][0] && last[1] === outer[0][1]) outer.pop();
  const b0 = boxOf(points);
  const b1 = boxOf(outer);
  const boxDiff = Math.max(...b0.map((v, i) => Math.abs(v - b1[i])));
  if (!(boxDiff <= BOX_EPS_MM)) return { ok: false, reason: `${issue}\uFF0C\u5408\u5E76\u540E\u5916\u6846\u53D8\u4E86 ${fmt(boxDiff)}mm` };
  const rawArea = Math.abs(signedArea(points));
  const area = Math.abs(signedArea(outer));
  const turns = area > 0 ? Math.round(rawArea / area) : 0;
  if (!(turns >= 1) || Math.abs(rawArea / turns - area) > AREA_REL_EPS * area) {
    return { ok: false, reason: `${issue}\uFF0C\u5408\u5E76\u540E\u9762\u79EF\u5BF9\u4E0D\u4E0A\uFF08\u539F\u8F6E\u5ED3 ${fmt(rawArea / 100)}cm\xB2\uFF0C\u5408\u5E76\u540E ${fmt(area / 100)}cm\xB2\uFF09` };
  }
  const after = engineRingIssue(outer);
  if (after) return { ok: false, reason: `${issue}\uFF0C\u5408\u5E76\u540E\u4ECD\u4E0D\u5408\u683C\uFF1A${after}` };
  return { ok: true, points: outer, repaired: true };
}
var SHAPE_DIGEST_VERSION = 2;
var SENDABLE_PREFIX = `g${SHAPE_DIGEST_VERSION}:`;
var SKIPPED_PREFIX = `x${SHAPE_DIGEST_VERSION}:`;
var NOISE_PER_MM = 1e6;
var NOISE_PER_QUANT = 1e4;
var quantize = (mm) => Math.round(Math.round(mm * NOISE_PER_MM) / NOISE_PER_QUANT);
function area2(q) {
  let s = 0;
  for (let i = 0; i < q.length; i += 1) {
    const a = q[i];
    const b = q[(i + 1) % q.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s;
}
function canonicalRing(points) {
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of points) {
    if (Number.isFinite(x) && x < minX) minX = x;
    if (Number.isFinite(y) && y < minY) minY = y;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return [];
  let q = [];
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const p = [quantize(x - minX), quantize(y - minY)];
    const last = q[q.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) q.push(p);
  }
  while (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
  for (let changed = true; changed && q.length > 3; ) {
    changed = false;
    const keep = [];
    const n = q.length;
    for (let i = 0; i < n; i += 1) {
      const a = keep.length ? keep[keep.length - 1] : q[(i - 1 + n) % n];
      const b = q[i];
      const c = q[(i + 1) % n];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      const dup = b[0] === c[0] && b[1] === c[1];
      if (cross === 0 || dup) changed = true;
      else keep.push(b);
    }
    if (keep.length < 3) break;
    q = keep;
  }
  if (area2(q) < 0) q.reverse();
  let best = 0;
  const key = (s) => q.slice(s).concat(q.slice(0, s)).join(";");
  for (let i = 1; i < q.length; i += 1) {
    const a = q[i];
    const b = q[best];
    if (a[0] < b[0] || a[0] === b[0] && a[1] < b[1]) best = i;
    else if (a[0] === b[0] && a[1] === b[1] && key(i) < key(best)) best = i;
  }
  return q.slice(best).concat(q.slice(0, best));
}
function ringDigest(points) {
  const text = canonicalRing(points).map(([x, y]) => `${x},${y}`).join(";");
  return hash32(text) + hash32(`${text.length}|${text}`);
}
var digestCache = /* @__PURE__ */ new WeakMap();
function shapeDigestOf(points) {
  const hit = digestCache.get(points);
  if (hit) return hit;
  const ring = prepareEngineRing(points);
  const out = ring.ok ? SENDABLE_PREFIX + ringDigest(ring.points) : SKIPPED_PREFIX + ringDigest(points);
  digestCache.set(points, out);
  return out;
}
function containerDigestOf(points) {
  return SENDABLE_PREFIX + ringDigest(points);
}
function isSkippedDigest(digest) {
  return digest.startsWith(SKIPPED_PREFIX);
}
function isCurrentDigest(digest) {
  return !!digest && (digest.startsWith(SENDABLE_PREFIX) || digest.startsWith(SKIPPED_PREFIX));
}

// src/app/editor/business/dxf/rowId.ts
function dxfRowIdOf(sha256, index) {
  return ridOfTaskRow(String(sha256 ?? ""), index);
}
function legacyDxfRowIdOf(sha256, index) {
  return ridOfTaskRow(String(sha256 ?? "").slice(0, 8), index);
}

// src/app/editor/business/dxf/dxf-business.ts
async function buildDxfBusiness(args) {
  const { bytes, fileName, mimeType, path, sourceSha256, keepWaste } = args;
  const sha = sourceSha256 || await sha256OfBytes(bytes);
  const seed = sha || "nofile";
  const outcome = parseDxfBytes(bytes, fileName, (index) => dxfRowIdOf(seed, index));
  primeDxfPartsCache(path, outcome.parts);
  return {
    attachment: { path, fileName, mimeType: mimeType || "application/dxf" },
    rows: outcome.rows,
    dxf: {
      sourceSha256: sha,
      parserVersion: outcome.parserVersion,
      partIds: outcome.partIds,
      pieceKeys: outcome.pieceKeys,
      /* ★ 2026-11-27 几何指纹落库（与排版签名同一个函数）：刷新后几何还没解析完，排版结果也能当场判新鲜 */
      pieceDigests: outcome.parts.map((part) => shapeDigestOf(part.points)),
      stats: {
        partCount: outcome.parts.length,
        namedCount: outcome.stats.namedCount,
        holeCount: outcome.stats.holeCount
      },
      warnings: outcome.warnings,
      waste: keepWaste ?? {}
    }
  };
}

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
}
function withBusiness(node, patch) {
  const params = node.params ?? {};
  assertNoLegacyBusinessKeys(params, "withBusiness");
  const prev = businessOf(node) ?? {};
  const next = { ...prev, ...patch };
  const cleanParams = { ...params, business: next };
  for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];
  return {
    ...node,
    params: cleanParams,
    updatedAt: Date.now()
  };
}
var LEGACY_BUSINESS_KEYS = ["businessRole", "businessAttachment", "businessDxf", "businessReviewRows"];
function assertNoLegacyBusinessKeys(params, where) {
  if (!params) return;
  for (const k of LEGACY_BUSINESS_KEYS) {
    if (k in params) {
      throw new Error(
        `[\u4E1A\u52A1\u5951\u7EA6] ${where} \u5F80 params \u4E0A\u5199\u4E86\u65E7\u5B57\u6BB5 "${k}"\u3002\u4E1A\u52A1\u6570\u636E\u5FC5\u987B\u5199\u5728 params.business \u91CC\uFF08\u7528 withBusiness\uFF09\uFF0C\u65E7\u5B57\u6BB5\u4E0D\u4F1A\u88AB\u4EFB\u4F55\u8BFB\u53D6\u65B9\u8BFB\u5230\u3002`
      );
    }
  }
}

// src/app/editor/business/contour/frames.ts
function shortHash(value) {
  let h = 5381;
  for (let i = 0; i < value.length; i += 1) h = (h << 5) + h + value.charCodeAt(i) | 0;
  return (h >>> 0).toString(36);
}
function frameIdOf(source) {
  const identity = source.synthetic ? `synth:${source.synthetic.category}` : source.path;
  return `f-${source.nodeId}-${shortHash(identity)}`;
}

// src/app/editor/business/flow/source.ts
function inboundConnections(connections, nodeId) {
  return connections.filter((c) => c.to === nodeId);
}
function collectInboundSources(nodes, connections, nodeId, producers) {
  const ctx = { nodes, connections, producers };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (const conn of inboundConnections(connections, nodeId)) {
    const upstream = byId.get(conn.from);
    if (!upstream) continue;
    const produce2 = producers.get(nodeTypeOf(upstream));
    if (!produce2) continue;
    for (const source of produce2(upstream, ctx)) {
      out.push({
        ...source,
        /*
         * ★ 2026-11-24 改为**来源自己的口优先**。
         *
         * 原来连线优先（`conn.fromPort || source.fromPort`）：
         *   直连时两者本来就一致，没问题；但**组线**不是 ——
         *   组卡是容器，没有自己的端口语义，用户画一条「组 → 下游」的线时
         *   `fromPort` 可能被标成 image（实测：组里图片产出的 rows 被标成 image，
         *   见 2026-11-24 的 KS1315 画布诊断 `b9d00224@image`）。
         *   于是「这份数据从哪个口出来」这个字段被污染成组线的口。
         *
         * 字段定义就是「从产出者哪个口出来」→ 必须由产出者说了算。
         * 目前没有任何代码读取 FlowSource.fromPort（读 .fromPort 的地方
         * 全是 ConnectionModel / 画线 UI），所以这个修正不改变现有行为，
         * 只是把契约修回自洽，避免以后有人读它时被组线误导。
         */
        fromPort: String(source.fromPort || conn.fromPort || ""),
        // 落在接收方的哪个入口（端口契约据此过滤）
        toPort: String(conn.toPort ?? "")
      });
    }
  }
  return out;
}
function sourcesOfPort(sources, portId) {
  return sources.filter((s) => String(s.toPort ?? "") === portId);
}
function sourcesAtPort(nodes, connections, nodeId, producers, portId) {
  return sourcesOfPort(collectInboundSources(nodes, connections, nodeId, producers), portId);
}
function sourcesOfPorts(sources, portIds) {
  const wanted = new Set(portIds);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const s of sources) {
    if (!wanted.has(String(s.toPort ?? ""))) continue;
    const key = `${s.fromNodeId}|${s.sourceKind}|${s.identity}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}
function sourcesAtPorts(nodes, connections, nodeId, producers, portIds) {
  return sourcesOfPorts(collectInboundSources(nodes, connections, nodeId, producers), portIds);
}
var LAYOUT_ROW_PORTS = ["rows", "sheet"];
function nodeTypeOf(node) {
  return String(node.nodeType || "").split(".").pop() ?? "";
}

// src/app/editor/resize.ts
function Pl(w, srcW, srcH) {
  if (!srcW || !srcH) return 340;
  return Math.max(64, Math.min(2400, Math.round(w * srcH / srcW)));
}

// src/app/editor/connectionGeometry.js
function isColorRestore(card) {
  return card.nodeType === "builtin.color-restore";
}
function isGenerator(card) {
  return card.kind === "generator" || card.appId?.startsWith("canvas.generate.") === true;
}
function zi(card) {
  if (isColorRestore(card)) {
    return card.result || null;
  }
  return card.result || card.inputs?.[0] || null;
}
function isMidjourney(card) {
  return card.nodeType === "builtin.midjourney-generator" || card.appId === "canvas.generate.midjourney";
}
function protocolParamString(card, key, fallback) {
  const s = card.params?.protocolParams?.[key];
  if (s == null || s === "") {
    return fallback;
  }
  return String(s);
}
function findResultGroup(document2, cardId) {
  if (!document2 || !Array.isArray(document2.cards) || !Array.isArray(document2.connections)) return void 0;
  return document2.cards.find((card) => {
    const pp = card.params?.protocolParams || {};
    return card.kind === "group" && pp.generatedFrom === cardId && (!pp.generationEntity || pp.generationEntity === "result-group") && document2.connections.some((conn) => conn.from === cardId && conn.to === card.id);
  });
}
function rL(card, document2) {
  return document2 ? findResultGroup(document2, card.id) : void 0;
}
function Un(card, document2) {
  if (card.nodeType === "builtin.director-3d" || card.kind === "junction") return null;
  if (isGenerator(card) && card.params?.protocolParams?.generationDisplayResult === false) return null;
  if (isGenerator(card) && rL(card, document2)) return null;
  if (isGenerator(card)) return card.result || null;
  return zi(card);
}

// src/app/editor/nodes/visualHeight.ts
function ppOf(node) {
  return node.params?.protocolParams || {};
}
function visualHeightOf(node, measured) {
  const pp = ppOf(node);
  if (node.kind === "junction") return 42;
  if (node.nodeType === "builtin.color-restore") return Math.max(360, node.h);
  if (node.nodeType === "builtin.director-3d") return node.h;
  if (node.kind === "llm") {
    if (pp.llmManualSize === true) return node.h;
    return measured || node.h;
  }
  if (node.kind === "image-compare" || node.nodeType === "builtin.image-compare") return node.h;
  if (pp.mediaFrameLocked === true) return node.h;
  if (isMidjourney(node)) {
    if (pp.generationManualSize === true) return node.h;
    return protocolParamString({ params: node.params }, "mjTaskId", "") ? 670 : 470;
  }
  if (node.kind === "generator" || node.kind && node.kind !== "image") return node.h;
  const media = Un(node);
  if (pp.mediaManualSize === true) return node.h;
  if (media && media.w && media.h) return Pl(node.w, media.w, media.h);
  return node.h;
}

// src/app/editor/business/groupRules.ts
var GROUP_PAD = 18;
var GROUP_HEAD = 52;
var GROUP_MIN_W = 280;
var GROUP_MIN_H = 180;
var GROUP_EPS = 1;
function groupBoundsOf(children, visualH = (n) => visualHeightOf(n, null)) {
  if (!children.length) return null;
  const left = Math.min(...children.map((c) => c.x));
  const top = Math.min(...children.map((c) => c.y));
  const right = Math.max(...children.map((c) => c.x + c.w));
  const bottom = Math.max(...children.map((c) => c.y + visualH(c)));
  return {
    x: left - GROUP_PAD,
    y: top - GROUP_HEAD - GROUP_PAD,
    w: Math.max(GROUP_MIN_W, right - left + GROUP_PAD * 2),
    h: Math.max(GROUP_MIN_H, bottom - top + GROUP_HEAD + GROUP_PAD * 2)
  };
}
function groupBoundsChanged(current, next, eps = GROUP_EPS) {
  return Math.abs(current.x - next.x) > eps || Math.abs(current.y - next.y) > eps || Math.abs(current.w - next.w) > eps || Math.abs(current.h - next.h) > eps;
}
var GROUP_ROW_TOLERANCE = 24;
function groupOrderOf(members) {
  const rest = [...members].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const out = [];
  while (rest.length) {
    const rowTop = rest[0].y;
    let take = 1;
    while (take < rest.length && rest[take].y - rowTop <= GROUP_ROW_TOLERANCE) take += 1;
    out.push(...rest.splice(0, take).sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id)));
  }
  return out;
}
function groupReflowOnLoad(nodes, visualH) {
  const work = nodes.map((n) => ({ ...n }));
  const workById = new Map(work.map((n) => [n.id, n]));
  const kidsOf = (gid) => work.filter((n) => n.groupId === gid);
  const depthOf = (n) => {
    let d = 0;
    let cur = n.groupId;
    const seen = /* @__PURE__ */ new Set();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      d += 1;
      const owner = workById.get(cur);
      cur = owner?.kind === "group" ? owner.groupId : void 0;
    }
    return d;
  };
  const groups = work.filter((n) => n.kind === "group").sort((a, b) => depthOf(b) - depthOf(a));
  const moveNode = (node, x, y) => {
    const dx = x - node.x;
    const dy = y - node.y;
    node.x = x;
    node.y = y;
    node.updatedAt = Date.now();
    if (node.kind !== "group" || !dx && !dy) return;
    const stack = [node.id];
    const seen = /* @__PURE__ */ new Set();
    while (stack.length) {
      const gid = stack.pop();
      if (seen.has(gid)) continue;
      seen.add(gid);
      for (const child of kidsOf(gid)) {
        child.x += dx;
        child.y += dy;
        child.updatedAt = Date.now();
        if (child.kind === "group") stack.push(child.id);
      }
    }
  };
  let movedCards = 0;
  let resizedGroups = 0;
  const parentQueue = /* @__PURE__ */ new Set();
  for (const g of groups) {
    const kids = kidsOf(g.id);
    if (!kids.length) continue;
    const E = Math.min(...kids.map((c) => c.x));
    const L = Math.min(...kids.map((c) => c.y));
    const W = Math.max(...kids.map((c) => c.x + c.w));
    const de = Math.max(...kids.map((c) => c.y + visualH(c)));
    if (!(W <= g.x || E >= g.x + g.w || de <= g.y || L >= g.y + visualH(g))) continue;
    const ce = g.x + GROUP_PAD - E;
    const O = g.y + GROUP_HEAD + GROUP_PAD - L;
    for (const le of kids) {
      moveNode(le, le.x + ce, le.y + O);
      movedCards += 1;
    }
    g.w = Math.max(GROUP_MIN_W, W - E + GROUP_PAD * 2);
    g.h = Math.max(GROUP_MIN_H, de - L + GROUP_HEAD + GROUP_PAD * 2);
    g.updatedAt = Date.now();
    resizedGroups += 1;
    if (g.groupId) parentQueue.add(g.groupId);
  }
  if (!movedCards) return null;
  const queue = [...parentQueue];
  const seenG = /* @__PURE__ */ new Set();
  while (queue.length) {
    const gid = queue.shift();
    if (seenG.has(gid)) continue;
    seenG.add(gid);
    const g = workById.get(gid);
    if (!g || g.kind !== "group") continue;
    const b = groupBoundsOf(work.filter((c) => c.groupId === gid), visualH);
    if (b && groupBoundsChanged({ x: g.x, y: g.y, w: g.w, h: g.h }, b)) {
      Object.assign(g, b, { updatedAt: Date.now() });
      resizedGroups += 1;
    }
    if (g.groupId) queue.push(g.groupId);
  }
  return { nodes: work, movedCards, resizedGroups };
}

// src/app/editor/business/layout/wood1d.ts
var DEFAULT_STOCK_CM = 200;
var DEFAULT_KERF_MM = 3;
var num2 = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
var safeString = (v) => v === null || v === void 0 ? "" : String(v);
var SHEET_NAME = COL.name;
var SHEET_SIZE = COL.size;
var SHEET_QTY = COL.qty;
var SHEET_REMARK = COL.remark;
var SHEET_UTIL = COL.utilization;
function splitSize2(size) {
  return safeString(size).replace(/\s/g, "").split(/[*×/]/);
}
function remarkStockMm(remark) {
  const raw = safeString(remark);
  const m = raw.match(/[（(]([^）)]*)[）)]/);
  const content = m ? m[1] : raw;
  const nums = content.match(/\d+(?:\.\d+)?/g);
  const v1 = nums && nums.length ? parseFloat(nums[0]) : 0;
  return v1 > 0 ? v1 : DEFAULT_STOCK_CM * 10;
}
function buildWoodGroups(rows) {
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const seg = splitSize2(safeString(row[SHEET_SIZE]));
    const lenCm = num2(seg[0]);
    const qty = num2(row[SHEET_QTY]);
    if (!(lenCm > 0) || !(qty > 0)) continue;
    const widthMm = num2(seg[1]) * 10;
    const heightMm = num2(seg[2]) * 10;
    const stockMm = remarkStockMm(safeString(row[SHEET_REMARK]));
    const key = `${stockMm}*${widthMm}*${heightMm}`;
    const desc = key;
    if (!map.has(key)) {
      map.set(key, {
        key,
        desc,
        /* 显示名用原始「名称」（落叶松3.7×3.7），用户认这个 */
        name: safeString(row[SHEET_NAME]),
        lenRaw: stockMm,
        widthMm,
        heightMm,
        /* 截面缺失（尺寸只写了一段）→ 界面提示，不静默兜底 */
        sectionMissing: !(widthMm > 0) || !(heightMm > 0),
        partsMap: /* @__PURE__ */ new Map(),
        lines: [],
        maxLenCm: 0
      });
    }
    const g = map.get(key);
    g.partsMap.set(lenCm, (g.partsMap.get(lenCm) || 0) + qty);
    g.lines.push({ lenCm, qty, util: num2(row[SHEET_UTIL]) });
    if (lenCm > g.maxLenCm) g.maxLenCm = lenCm;
  }
  const out = [];
  for (const g of map.values()) {
    let stockCm = g.lenRaw / 10;
    if (!(stockCm >= g.maxLenCm) && g.lenRaw > 0 && g.lenRaw <= 1e3) stockCm = g.lenRaw;
    let stockFromDefault = false;
    if (!(stockCm >= g.maxLenCm)) {
      stockCm = DEFAULT_STOCK_CM;
      stockFromDefault = true;
    }
    const parts = [...g.partsMap.entries()].map(([lenCm, qty]) => ({ lenCm, qty })).sort((a, b) => b.lenCm - a.lenCm);
    out.push({
      key: g.key,
      desc: g.desc,
      name: g.name,
      stockCm,
      stockFromDefault,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      sectionMissing: g.sectionMissing,
      maxLenCm: g.maxLenCm,
      parts,
      lines: g.lines
    });
  }
  return out;
}
function piecesOf(qty, sets) {
  const n = num2(qty) * (sets > 0 ? sets : 1);
  return Math.max(0, Math.round(n));
}
function packGroup(parts, setsToCut, stockCm, kerfCm) {
  const list = [];
  for (const p of parts) {
    const n = piecesOf(p.qty, setsToCut);
    for (let i = 0; i < n; i += 1) list.push(p.lenCm);
  }
  list.sort((a, b) => b - a);
  const stocks = [];
  let oversizeCount = 0;
  for (const lenCm of list) {
    if (lenCm > stockCm) oversizeCount += 1;
    let bestIdx = -1;
    let minFree = Number.MAX_VALUE;
    for (let i = 0; i < stocks.length; i += 1) {
      if (stocks[i].free >= lenCm) {
        const freeAfter = stocks[i].free - lenCm - kerfCm;
        if (freeAfter < minFree) {
          minFree = freeAfter;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) {
      const s = stocks[bestIdx];
      s.cuts.push(lenCm);
      s.used += lenCm + kerfCm;
      s.free -= lenCm + kerfCm;
    } else {
      stocks.push({ cuts: [lenCm], used: lenCm + kerfCm, free: stockCm - lenCm - kerfCm });
    }
  }
  return { stocks, oversizeCount };
}
function solveUtilization(netQty, targetQty) {
  const net = num2(netQty);
  const target = num2(targetQty);
  if (!(net > 0)) return { ok: false, reason: "\u8BE5\u89C4\u683C\u51C0\u7528\u91CF\u4E3A 0\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  if (!(target > 0)) return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
  const util = net / target;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387" };
  return { ok: true, util };
}
function woodActualQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num2(l.lenCm) * num2(l.qty) / stockCm;
    return s + net / (num2(l.util) > 0 ? num2(l.util) : 1);
  }, 0);
}
function woodActualWeightedQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num2(l.lenCm) * num2(l.qty) / stockCm;
    const u = num2(l.util) > 0 ? num2(l.util) : 1;
    return s + net / u * u;
  }, 0);
}
function woodAvgUtil(lines) {
  let sum = 0;
  let n = 0;
  for (const l of lines) {
    const q = num2(l.qty);
    const u = num2(l.util);
    if (q > 0 && u > 0) {
      sum += u;
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function layoutWood(groups, sets, kerfMm = DEFAULT_KERF_MM) {
  const kerfCm = num2(kerfMm) / 10;
  const nSets = num2(sets) > 0 ? num2(sets) : 1;
  const out = [];
  for (const g of groups) {
    const { stocks, oversizeCount } = packGroup(g.parts, nSets, g.stockCm, kerfCm);
    const totalStockCm = stocks.length * g.stockCm;
    const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
    const layoutQtyPerSet = stocks.length / nSets;
    const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
    const weightedQtyPerSet = woodActualWeightedQtyPerSet(g.lines, g.stockCm);
    const avgUtil = woodAvgUtil(g.lines);
    const solved = solveUtilization(weightedQtyPerSet, layoutQtyPerSet);
    out.push({
      key: g.key,
      desc: g.desc,
      name: g.name,
      stockCm: g.stockCm,
      stockCount: stocks.length,
      utilization: solved.ok ? solved.util : 0,
      fillRate: totalStockCm > 0 ? usedLengthCm / totalStockCm : 0,
      actualQtyPerSet,
      avgUtil,
      layoutQtyPerSet,
      stocks,
      usedLengthCm,
      oversizeCount
    });
  }
  return out;
}

// src/app/editor/business/layout/usageLedger.ts
var LEDGER_IGNORED_V3 = /* @__PURE__ */ new Set([COL.utilization, COL.subPart, COL.unitPrice, COL.process]);
function ledgerRowHash(cells, v = 3) {
  const parts = [];
  for (let i = 0; i < cells.length; i += 1) {
    if (v === 3 ? LEDGER_IGNORED_V3.has(i) : i === COL.utilization) continue;
    parts.push(String(cells[i] ?? ""));
  }
  return hash32(parts.join(""));
}
function ledgerRequestOf(rows, selectedRids) {
  const want = new Set(selectedRids);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const r2 of rows) {
    if (!want.has(r2.rid) || seen.has(r2.rid)) continue;
    seen.add(r2.rid);
    out.push({ rid: r2.rid, c: r2.c.slice() });
  }
  return out;
}
function buildLedger(sent, resp) {
  const hashByRid = new Map(sent.map((r2) => [r2.rid, ledgerRowHash(r2.c)]));
  const rows = {};
  for (const e of resp.rows) {
    if (!e.rid || !hashByRid.has(e.rid) || rows[e.rid]) continue;
    rows[e.rid] = { ...e, rowHash: hashByRid.get(e.rid) };
  }
  return { v: 3, sheetSpec: resp.sheetSpec ?? null, rows };
}
function changedRowsOf(ledger, current) {
  if (!ledger?.rows) return [];
  const out = [];
  current.forEach((r2, i) => {
    const e = ledger.rows[r2.rid];
    if (e && e.rowHash !== ledgerRowHash(r2.c, ledger.v)) out.push(i + 1);
  });
  return out;
}
function solveFromLedger(ledger, current, usage) {
  if (!ledger || ledger.v !== 2 && ledger.v !== 3 || !ledger.rows) {
    return { ok: false, code: "noLedger", reason: "\u8FD9\u4EFD\u6392\u7248\u7ED3\u679C\u6CA1\u6709\u7528\u91CF\u8D26\u672C\uFF08\u6539\u9020\u524D\u6392\u7684\uFF09\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D" };
  }
  if (ledger.error) {
    return { ok: false, code: "ledgerError", reason: `\u6392\u7248\u65F6\u6CA1\u53D6\u5230\u7528\u91CF\uFF1A${ledger.error}\u3002\u8BF7\u68C0\u67E5\u767B\u5F55/\u540E\u7AEF\u540E\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D` };
  }
  if (!(usage > 0)) {
    return { ok: false, code: "usage", reason: "\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u62FF\u4E0D\u5230\u5F20\u6570/\u957F\u5EA6/\u9762\u79EF\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  }
  const notCovered = [];
  const changed = [];
  const noUtil = [];
  const failed2 = [];
  let baseSum = 0;
  let rowCount = 0;
  let specMissingRows = 0;
  const changedAt = new Set(changedRowsOf(ledger, current));
  current.forEach((r2, i) => {
    const n = i + 1;
    const e = ledger.rows[r2.rid];
    if (!e) {
      notCovered.push(n);
      return;
    }
    if (changedAt.has(n)) {
      changed.push(n);
      return;
    }
    if (e.skipped) return;
    if (!e.ok) {
      if (e.code === "noUtil") noUtil.push(n);
      else failed2.push({ n, reason: e.reason ?? "\u7B97\u4E0D\u51FA\u7528\u91CF" });
      return;
    }
    const u = Number(r2.c[COL.utilization]);
    if (!(Number.isFinite(u) && u > 0)) {
      noUtil.push(n);
      return;
    }
    baseSum += Number(e.base) || 0;
    rowCount += 1;
    if (e.specMissing) specMissingRows += 1;
  });
  const where = (ns) => ns.length <= 6 ? `\u7B2C ${ns.join("\u3001")} \u884C` : `\u7B2C ${ns.slice(0, 6).join("\u3001")} \u884C\u7B49 ${ns.length} \u884C`;
  if (notCovered.length) {
    return { ok: false, code: "notCovered", reason: `${where(notCovered)}\u4E0D\u5728\u8FD9\u6B21\u6392\u7248\u7684\u7528\u91CF\u8D26\u672C\u91CC\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D`, rows: notCovered };
  }
  if (changed.length) {
    return { ok: false, code: "changed", reason: `${where(changed)}\u5728\u6392\u7248\u540E\u6539\u8FC7\uFF08\u5C3A\u5BF8/\u6570\u91CF/\u5907\u6CE8\u7B49\uFF09\uFF0C\u7528\u91CF\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C\u6392\u7248\u300D`, rows: changed };
  }
  if (noUtil.length) {
    return { ok: false, code: "needsUtilInput", reason: `${where(noUtil)}\u6CA1\u586B\u300C\u5229\u7528\u7387\u300D\uFF1A\u53CD\u5199\u8981\u5148\u6709\u539F\u5229\u7528\u7387\u4F5C\u4F9D\u636E\uFF0C\u8BF7\u5148\u8865\u9F50`, rows: noUtil };
  }
  if (failed2.length) {
    const f2 = failed2[0];
    return { ok: false, code: "rowFailed", reason: `\u7B2C ${f2.n} \u884C\u7B97\u4E0D\u51FA\u7528\u91CF\uFF1A${f2.reason}`, rows: failed2.map((x) => x.n) };
  }
  if (!(rowCount > 0) || !(baseSum > 0)) {
    return { ok: false, code: "empty", reason: "\u8FD9\u6279\u884C\u6CA1\u6709\u53EF\u8BA1\u5165\u7684\u7528\u91CF\uFF08\u90FD\u4E3A\u7A7A\u884C\u6216\u6570\u91CF\u4E3A 0\uFF09" };
  }
  return { ok: true, util: baseSum / usage, baseSum, rowCount, specMissingRows };
}

// src/app/editor/business/layout/bucketing.ts
function rowEntriesOf(sources) {
  const out = [];
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const p = s.payload;
    const partKey = String(p.partKey ?? "").trim();
    out.push({ rid: String(p.rid ?? s.identity), c: (p.c ?? []).slice(), ...partKey ? { partKey } : {} });
  }
  return out;
}
function bucketRowsOf(entries, assigned) {
  const byKey = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Set();
  let generic = 0;
  for (const e of entries) {
    const cells = e.c;
    if (!String(cells[COL.category] ?? "").trim() && !String(cells[COL.name] ?? "").trim()) continue;
    const category = String(cells[COL.category] ?? "").trim() || "\u672A\u5206\u7C7B";
    const kind = resolveKindOf(category, assigned);
    if (kind === "generic") {
      generic += 1;
      continue;
    }
    const name = String(cells[COL.name] ?? "").trim();
    const remark = String(cells[COL.remark] ?? "");
    const baseKind = materialKindOf(category);
    const desc = materialDescOf(baseKind, cells, parseRemarkParams(remark, category, baseKind));
    const key = bucketKeyOf(category, name, desc);
    let b = byKey.get(key);
    if (!b) {
      b = {
        key,
        category,
        name,
        desc,
        kind,
        assigned: baseKind === "unknown" && kind !== "unknown",
        method: nestMethodOf(kind),
        spec: bucketSpecOf(kind, parseRemarkParams(remark, category, kind)),
        entries: [],
        rows: []
      };
      byKey.set(key, b);
    }
    b.entries.push(e);
    if (!seen.has(`${key}\0${e.rid}`)) {
      seen.add(`${key}\0${e.rid}`);
      b.rows.push({ rid: e.rid, c: cells.slice() });
    }
  }
  const all = [...byKey.values()].sort((a, b) => a.category.localeCompare(b.category, "zh-CN"));
  return {
    nest2d: all.filter((b) => b.method === "sheet" || b.method === "roll" || b.method === "hide"),
    wood: all.filter((b) => b.method === "1d"),
    unknown: all.filter((b) => b.kind === "unknown"),
    generic
  };
}
function woodBucketsOf(buckets) {
  return buckets.map(({ entries: _e, ...b }) => ({
    ...b,
    parts: b.rows.map((r2) => ({
      rid: r2.rid,
      name: String(r2.c[COL.subPart] ?? "").trim() || String(r2.c[COL.name] ?? "").trim(),
      size: String(r2.c[COL.size] ?? "").trim(),
      qty: Math.max(0, Number(r2.c[COL.qty]) || 0)
    }))
  }));
}
function woodPlanRowsOf(groups) {
  const out = [];
  for (const g of groups) {
    const picked = new Set(g.parts.map((p) => p.rid));
    for (const r2 of g.rows) if (picked.has(r2.rid)) out.push(r2.c.slice());
  }
  return out;
}

// src/app/editor/business/layout/buckets.ts
function filterBuckets(groups, excluded) {
  if (!excluded || excluded.length === 0) return groups;
  const set = new Set(excluded);
  return groups.filter((g) => !set.has(g.key));
}
function isExcluded(excluded, key) {
  return (excluded ?? []).includes(key);
}
function pickRows(groups, selection) {
  if (!selection || Object.keys(selection).length === 0) return groups;
  return groups.map((g) => {
    const list = selection[g.key];
    if (!Array.isArray(list)) return g;
    const set = new Set(list);
    const parts = g.parts.filter((p) => set.has(p.rid));
    if (parts.length === g.parts.length) return g;
    return { ...g, parts };
  });
}
function participatingOf(groups, biz) {
  const visible = filterBuckets(groups, biz?.excludedBuckets);
  return {
    visible,
    picked: pickRows(visible, biz?.rowSelection),
    excluded: groups.filter((g) => isExcluded(biz?.excludedBuckets, g.key))
  };
}

// src/app/editor/business/contour/algo/autoAlign.ts
var MIN_RECT_STEP_DEG = 0.25;
var FINE_STEP_DEG = 0.01;
function minAreaRect(poly, stepDeg = MIN_RECT_STEP_DEG) {
  if (!poly || poly.length < 3) return null;
  const step = Math.max(1, Math.floor(poly.length / 200));
  const sampled = poly.filter((_, i) => i % step === 0);
  let bestArea = Infinity;
  let best = null;
  for (let angle = 0; angle < 90; angle += stepDeg) {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    const area = w * h;
    if (area < bestArea) {
      bestArea = area;
      const cxRot = (minX + maxX) / 2;
      const cyRot = (minY + maxY) / 2;
      best = {
        cx: cxRot * cos + cyRot * sin,
        cy: -cxRot * sin + cyRot * cos,
        width: w,
        height: h,
        angle
      };
    }
  }
  return best;
}
function refineMinAreaAngle(poly, angleDeg, spanDeg = MIN_RECT_STEP_DEG, stepDeg = FINE_STEP_DEG) {
  if (!poly || poly.length < 3) return angleDeg;
  const norm = (a) => (a % 90 + 90) % 90;
  const step = Math.max(1, Math.floor(poly.length / 200));
  const sampled = step > 1 ? poly.filter((_, i) => i % step === 0) : poly;
  const areaAt = (deg) => {
    const rad = deg * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    return (maxX - minX) * (maxY - minY);
  };
  const base = norm(angleDeg);
  let best = base;
  let bestArea = areaAt(base);
  for (let d = -spanDeg; d <= spanDeg + 1e-9; d += stepDeg) {
    const a = norm(base + d);
    const area = areaAt(a);
    if (area < bestArea - 1e-9) {
      bestArea = area;
      best = a;
    }
  }
  return best;
}
function minAreaRectRefined(poly) {
  const coarse = minAreaRect(poly);
  if (!coarse) return null;
  const angle = refineMinAreaAngle(poly, coarse.angle);
  const rad = angle * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    const rx = p.x * cos - p.y * sin;
    const ry = p.x * sin + p.y * cos;
    if (rx < minX) minX = rx;
    if (rx > maxX) maxX = rx;
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
  }
  const cxRot = (minX + maxX) / 2;
  const cyRot = (minY + maxY) / 2;
  return {
    cx: cxRot * cos + cyRot * sin,
    cy: -cxRot * sin + cyRot * cos,
    width: maxX - minX,
    height: maxY - minY,
    angle
  };
}

// src/app/editor/business/contour/algo/bezier-utils.ts
var HANDLE_EPS = 1e-6;
function hasHandle(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}
function subdivideBezierCurve(p0, cp1, cp2, p1, segments = 20) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const t1 = 1 - t;
    const x = t1 ** 3 * p0.x + 3 * t1 ** 2 * t * cp1.x + 3 * t1 * t ** 2 * cp2.x + t ** 3 * p1.x;
    const y = t1 ** 3 * p0.y + 3 * t1 ** 2 * t * cp1.y + 3 * t1 * t ** 2 * cp2.y + t ** 3 * p1.y;
    points.push({ x, y });
  }
  return points;
}
function bezierContourToPolyline(contour, segmentsPerCurve = 20) {
  if (contour.length < 2) {
    return contour.map((p) => ({ x: p.x, y: p.y }));
  }
  const result = [];
  for (let i = 0; i < contour.length; i++) {
    const curr = contour[i];
    const next = contour[(i + 1) % contour.length];
    if (hasHandle(curr.cpOut) || hasHandle(next.cpIn)) {
      const cp1 = hasHandle(curr.cpOut) ? { x: curr.x + curr.cpOut.x, y: curr.y + curr.cpOut.y } : { x: curr.x, y: curr.y };
      const cp2 = hasHandle(next.cpIn) ? { x: next.x + next.cpIn.x, y: next.y + next.cpIn.y } : { x: next.x, y: next.y };
      const subdivided = subdivideBezierCurve(
        { x: curr.x, y: curr.y },
        cp1,
        cp2,
        { x: next.x, y: next.y },
        segmentsPerCurve
      );
      result.push(...subdivided.slice(0, -1));
    } else {
      result.push({ x: curr.x, y: curr.y });
    }
  }
  return result;
}

// src/app/editor/business/contour/algo/pathModel.ts
var COINCIDENCE_EPS = 1e-8;
var HANDLE_EPS2 = 1e-6;
function hasHandle2(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS2;
}
function isCoincident(a, b) {
  return Math.abs(a.x - b.x) < COINCIDENCE_EPS && Math.abs(a.y - b.y) < COINCIDENCE_EPS;
}
function anchorsToCommands(anchors, closed) {
  if (anchors.length === 0) return [];
  const cmds = [{ command: "move-to", params: { x: anchors[0].x, y: anchors[0].y } }];
  const push = (a, b) => {
    const aOut = hasHandle2(a.cpOut);
    const bIn = hasHandle2(b.cpIn);
    if (!aOut && !bIn) {
      cmds.push({ command: "line-to", params: { x: b.x, y: b.y } });
      return;
    }
    cmds.push({
      command: "curve-to",
      params: {
        x: b.x,
        y: b.y,
        c1x: aOut ? a.x + a.cpOut.x : a.x,
        c1y: aOut ? a.y + a.cpOut.y : a.y,
        c2x: bIn ? b.x + b.cpIn.x : b.x,
        c2y: bIn ? b.y + b.cpIn.y : b.y
      }
    });
  };
  for (let i = 1; i < anchors.length; i++) push(anchors[i - 1], anchors[i]);
  const last = anchors[anchors.length - 1];
  const first = anchors[0];
  if (closed && !isCoincident(last, first)) push(last, first);
  return cmds;
}
function sampleCommands(cmds, perSegment = 20) {
  const out = [];
  let cur = null;
  for (const c of cmds) {
    if (c.command === "move-to") {
      cur = { x: c.params.x, y: c.params.y };
      out.push(cur);
      continue;
    }
    if (c.command === "line-to") {
      cur = { x: c.params.x, y: c.params.y };
      out.push(cur);
      continue;
    }
    const p0 = cur ?? { x: c.params.c1x, y: c.params.c1y };
    const c1 = { x: c.params.c1x, y: c.params.c1y };
    const c2 = { x: c.params.c2x, y: c.params.c2y };
    const p3 = { x: c.params.x, y: c.params.y };
    const n = Math.max(1, Math.floor(perSegment));
    for (let i = 1; i <= n; i += 1) {
      const t = i / n;
      const mt = 1 - t;
      const a = mt * mt * mt;
      const b = 3 * mt * mt * t;
      const d = 3 * mt * t * t;
      const e = t * t * t;
      out.push({
        x: a * p0.x + b * c1.x + d * c2.x + e * p3.x,
        y: a * p0.y + b * c1.y + d * c2.y + e * p3.y
      });
    }
    cur = p3;
  }
  if (out.length > 2) {
    const a = out[0];
    const b = out[out.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6) out.pop();
  }
  return out;
}
var PATH_EPS = 1e-6;
var commandEnd = (c) => ({ x: c.params.x, y: c.params.y });
var pointsEqual = (a, b) => Math.abs(a.x - b.x) < PATH_EPS && Math.abs(a.y - b.y) < PATH_EPS;
function isCommandsClosed(cmds) {
  if (cmds.length === 0) return false;
  let start = null;
  for (const c of cmds) if (c.command === "move-to") start = commandEnd(c);
  if (!start) return false;
  const end = commandEnd(cmds[cmds.length - 1]);
  return pointsEqual(start, end);
}
function pathContentSubpaths(cmds) {
  const out = [];
  let start = -1;
  for (let i = 0; i < cmds.length; i += 1) {
    if (cmds[i].command !== "move-to") continue;
    if (start >= 0) {
      out.push({
        start,
        end: i - 1,
        closed: pointsEqual(commandEnd(cmds[i - 1]), commandEnd(cmds[start]))
      });
    }
    start = i;
  }
  if (start >= 0) {
    out.push({
      start,
      end: cmds.length - 1,
      closed: pointsEqual(commandEnd(cmds[cmds.length - 1]), commandEnd(cmds[start]))
    });
  }
  return out;
}

// src/app/editor/business/pen/geometry.ts
var SMOOTH_SUM_EPS = 0.5;
function isSmoothAnchor(a) {
  if (!hasHandle2(a.cpOut) || !hasHandle2(a.cpIn)) return false;
  if (a.smooth !== void 0) return a.smooth;
  return Math.abs(a.cpIn.x + a.cpOut.x) < SMOOTH_SUM_EPS && Math.abs(a.cpIn.y + a.cpOut.y) < SMOOTH_SUM_EPS;
}
var hasHandle3 = hasHandle2;
function toPenAnchors(anchors) {
  return anchors.map((a) => {
    const cpIn = a.cpIn ? { x: a.cpIn.x, y: a.cpIn.y } : { x: 0, y: 0 };
    const cpOut = a.cpOut ? { x: a.cpOut.x, y: a.cpOut.y } : { x: 0, y: 0 };
    return { x: a.x, y: a.y, cpIn, cpOut, smooth: isSmoothAnchor(a) };
  });
}
function anchorsToCommands2(anchors, closed = false) {
  if (anchors.length === 0) return [];
  return anchorsToCommands(toPenAnchors(anchors), closed);
}
function moveTo(p) {
  return { command: "move-to", params: { x: p.x, y: p.y } };
}
function lineTo(p) {
  return { command: "line-to", params: { x: p.x, y: p.y } };
}
function curveTo(p, c1, c2) {
  return { command: "curve-to", params: { x: p.x, y: p.y, c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y } };
}

// src/app/editor/business/pen/corners.ts
var DU = 1e-6;
function computeCorners(points, radius) {
  const n = points.length;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const enterIsStraight = !hasHandle3(prev.cpOut) && !hasHandle3(p.cpIn);
    const leaveIsStraight = !hasHandle3(p.cpOut) && !hasHandle3(next.cpIn);
    if (!enterIsStraight || !leaveIsStraight) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    const lenPrev = Math.hypot(prev.x - p.x, prev.y - p.y);
    const lenNext = Math.hypot(next.x - p.x, next.y - p.y);
    if (lenPrev <= DU || lenNext <= DU) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    const toPrev = { x: (prev.x - p.x) / lenPrev, y: (prev.y - p.y) / lenPrev };
    const toNext = { x: (next.x - p.x) / lenNext, y: (next.y - p.y) / lenNext };
    const dot = Math.max(-1, Math.min(1, toPrev.x * toNext.x + toPrev.y * toNext.y));
    const angle = Math.acos(dot);
    const tanHalf = Math.tan(angle / 2);
    if (angle <= DU || Math.abs(Math.PI - angle) <= DU || tanHalf <= DU) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    const tangent = Math.min(radius / tanHalf, lenPrev * 0.49, lenNext * 0.49);
    if (tangent <= DU) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    return {
      /* 源码 L26647-26654：朝两个邻点各退 tangent */
      incoming: { x: p.x + toPrev.x * tangent, y: p.y + toPrev.y * tangent },
      outgoing: { x: p.x + toNext.x * tangent, y: p.y + toNext.y * tangent },
      rounded: true
    };
  });
}
function roundedCornerCommands(points, closed, radius) {
  if (!closed || points.length < 3 || !Number.isFinite(radius) || radius <= 0) {
    return anchorsToCommands2(points, closed);
  }
  const n = points.length;
  const corners = computeCorners(points, radius);
  const out = [];
  out.push(moveTo(corners[0].outgoing));
  for (let i = 0; i < n; i += 1) {
    const nextIdx = (i + 1) % n;
    const cur = points[i];
    const nxt = points[nextIdx];
    const curCorner = corners[i];
    const nextCorner = corners[nextIdx];
    if (curCorner.rounded || nextCorner.rounded) {
      out.push(lineTo(nextCorner.incoming));
    } else {
      const c1 = hasHandle3(cur.cpOut) ? { x: cur.x + (cur.cpOut?.x ?? 0), y: cur.y + (cur.cpOut?.y ?? 0) } : null;
      const c2 = hasHandle3(nxt.cpIn) ? { x: nxt.x + (nxt.cpIn?.x ?? 0), y: nxt.y + (nxt.cpIn?.y ?? 0) } : null;
      if (c1 || c2) {
        out.push(curveTo(nxt, c1 || cur, c2 || nxt));
      } else {
        out.push(lineTo(nxt));
      }
    }
    if (nextCorner.rounded) {
      const c1 = {
        x: nextCorner.incoming.x + (nxt.x - nextCorner.incoming.x) * (2 / 3),
        y: nextCorner.incoming.y + (nxt.y - nextCorner.incoming.y) * (2 / 3)
      };
      const c2 = {
        x: nextCorner.outgoing.x + (nxt.x - nextCorner.outgoing.x) * (2 / 3),
        y: nextCorner.outgoing.y + (nxt.y - nextCorner.outgoing.y) * (2 / 3)
      };
      out.push(curveTo(nextCorner.outgoing, c1, c2));
    }
  }
  return out;
}

// src/app/editor/business/contour/algo/d3-contour-lite.ts
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);

// src/app/editor/business/contour/algo/aiRead.ts
var C_CAT = 0;
var C_NAME = 1;
var C_SUB = 2;
var C_SIZE = 3;
var C_QTY = 4;
function parseSizeNums(text) {
  const main = String(text || "").split("\u7A7A")[0].replace(/[（(][^)）]*[)）]/g, " ").replace(/(厘米|毫米|cm|mm)/gi, " ").replace(/[×✕✖╳＊Xx]/g, "*").replace(/[、，,／/]/g, "*");
  const m = main.match(/(\d+(?:\.\d+)?)\s*(?:\*|\s)\s*(\d+(?:\.\d+)?)/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}
function parseQty(v) {
  const n = parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
function regularSizeText(text) {
  return String(text || "").split("\u7A7A")[0].replace(/[\s、，,]+$/g, "").replace(/[*×✕✖╳＊／/]+$/g, "").trim();
}
function toMm(value, unit) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((unit === "mm" ? n : n * 10) * 100) / 100;
}
function buildApplyPatch(input) {
  const patch = {};
  const name = String(input?.name || "").trim();
  const sub = String(input?.subName || "").trim();
  const label = sub || name;
  if (label) patch.label = label;
  if (name) patch.partName = name;
  const category = String(input?.category || "").trim();
  if (category) patch.partCategory = category;
  const rowId = String(input?.rowId || "").trim();
  if (rowId) patch.partRowId = rowId;
  const size = regularSizeText(input?.sizeText || "");
  if (size) patch.sizeText = size;
  const hint = String(input?.hint || "").trim();
  if (hint) patch.sizeHint = hint;
  const sizeOnly = input?.sizeOnly === true;
  if (sizeOnly) {
    const numsOnly = parseSizeNums(input?.sizeText || "");
    if (numsOnly && numsOnly[0] > 0 && numsOnly[1] > 0) {
      const u = input?.unit === "mm" ? "mm" : "cm";
      patch.physicalWidth = toMm(numsOnly[0], u);
      patch.physicalHeight = toMm(numsOnly[1], u);
    }
    return patch;
  }
  const unit = input?.unit === "mm" ? "mm" : "cm";
  const nums = parseSizeNums(input?.sizeText || "");
  if (nums && nums[0] > 0 && nums[1] > 0) {
    patch.physicalWidth = toMm(nums[0], unit);
    patch.physicalHeight = toMm(nums[1], unit);
  }
  patch.copyCount = parseQty(input?.qty);
  return patch;
}

// src/app/editor/business/contour/algo/box.ts
var clamp01 = (value) => Math.min(1, Math.max(0, value));
function normalizeBox2(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const nums = raw.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  let [x0, y0, x1, y1] = nums;
  if (x1 < x0 || y1 < y0) {
    x1 = x0 + Math.abs(x1);
    y1 = y0 + Math.abs(y1);
  }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const box = [r4(clamp01(x0)), r4(clamp01(y0)), r4(clamp01(x1)), r4(clamp01(y1))];
  if (box[2] - box[0] <= 0 || box[3] - box[1] <= 0) return null;
  return box;
}

// src/app/editor/business/contour/algo/autoFillRun.ts
function rowToPart(row, bbox2, idx, unit = "cm", rowId = "") {
  const r2 = Array.isArray(row) ? row : [];
  const name = String(r2[C_NAME] || "").trim();
  return {
    idx,
    row: r2,
    // ★ 用料表**行身份**（rid）：从交接一路带到这里 —— 导出时用它把「轮廓 ↔ 用料表行」绑死。
    //   为什么不能用名称：用料表里的名称会被用户改（实测：9MM夹板 → 8MM），一改就断。
    rowId: String(rowId || ""),
    name,
    // 物料名称
    category: String(r2[C_CAT] || "").trim(),
    // 物料类别（导出文件名模板变量用）
    subName: String(r2[C_SUB] || "").trim() || name,
    // 子部件名称（空则退回物料名称）
    sizeText: regularSizeText(String(r2[C_SIZE] || "").trim()),
    // 常规尺寸（去掉"空…"挖空段）
    unit,
    qty: parseQty(r2[C_QTY]),
    bbox: normalizeBox2(bbox2),
    confidence: null
    // 不再调模型，没有置信度这个概念（配对用不上）
  };
}
function rowsToParts({ rows = [], boxes = [], rowIds = [], unit = "cm" } = {}) {
  return (Array.isArray(rows) ? rows : []).map((row, i) => rowToPart(row, boxes?.[i], i, unit, rowIds?.[i] || ""));
}

// src/app/editor/business/contour/writeback.ts
function contourIsClosed(contour) {
  const cmds = contour?._pathContent;
  if (Array.isArray(cmds) && cmds.length > 0) return isCommandsClosed(cmds);
  return true;
}

// src/app/editor/business/contour/export/geometry.ts
var EXPORT_SAMPLES_PER_CURVE = 20;
var finite = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
function outlinePixelsOf(c, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE) {
  const points = c.points ?? [];
  const closed = contourIsClosed(c);
  const r2 = finite(c.cornerRadius);
  if (r2 > 0 && closed && points.length >= 3) {
    const cmds2 = roundedCornerCommands(points, true, r2);
    return sampleCommands(cmds2, samplesPerCurve);
  }
  const cmds = c._pathContent;
  if (Array.isArray(cmds) && cmds.length > 0) {
    const subs = pathContentSubpaths(cmds);
    if (subs.length > 0) return sampleCommands(cmds.slice(subs[0].start, subs[0].end + 1), samplesPerCurve);
  }
  return bezierContourToPolyline(points, samplesPerCurve);
}
function holePixelsOf(c, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE) {
  const holes = c.holes ?? [];
  return holes.filter((h) => Array.isArray(h) && h.length >= 3).map((h) => bezierContourToPolyline(h, samplesPerCurve));
}
function signedArea2(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
function bbox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}
function centroidOf(pts) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const cross = p1.x * p2.y - p2.x * p1.y;
    a += cross;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }
  a /= 2;
  if (Math.abs(a) > 1e-12) return { x: cx / (6 * a), y: cy / (6 * a) };
  const b = bbox(pts);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}
function rectifyPixels(px) {
  if (px.length < 3) return null;
  const rect = minAreaRectRefined(px);
  if (!rect) return null;
  const rad = finite(rect.angle) * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rotate = (p) => {
    const dx = p.x - rect.cx;
    const dy = p.y - rect.cy;
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  };
  const box = bbox(px.map(rotate));
  if (!(box.w > 0) || !(box.h > 0)) return null;
  return { rotate, box };
}
var SIZE_TOL_RATIO = 0.02;
var SIZE_TOL_MM = 3;
function sizeTolMm(refMm) {
  return Math.max(Math.abs(refMm) * SIZE_TOL_RATIO, SIZE_TOL_MM);
}
function checkSize(wMm, hMm, ref) {
  const geomLong = Math.max(wMm, hMm);
  const geomShort = Math.min(wMm, hMm);
  const refLong = Math.max(ref.wMm, ref.hMm);
  const refShort = Math.min(ref.wMm, ref.hMm);
  const diffLong = geomLong - refLong;
  const diffShort = geomShort - refShort;
  const longOk = Math.abs(diffLong) <= sizeTolMm(refLong) + 1e-9;
  const shortOk = Math.abs(diffShort) <= sizeTolMm(refShort) + 1e-9;
  return { geomLong, geomShort, refLong, refShort, diffLong, diffShort, longOk, shortOk, ok: longOk && shortOk, from: ref.from };
}
function cardSizeRefOf(c) {
  const w = finite(c.physicalWidth);
  const h = finite(c.physicalHeight);
  return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "card" } : null;
}
function scaleMmPerPxOf(opts, pxLong) {
  const mmPerPx = finite(opts.mmPerPx);
  if (mmPerPx > 0) return { k: mmPerPx, from: "calibration" };
  const ref = opts.ref ?? null;
  if (!ref || !(typeof pxLong === "number" && pxLong > 0)) return null;
  const k = Math.max(ref.wMm, ref.hMm) / pxLong;
  return k > 0 ? { k, from: ref.from } : null;
}
function partShapeOf(c, opts = {}) {
  const samplesPerCurve = opts.samplesPerCurve ?? EXPORT_SAMPLES_PER_CURVE;
  const outerPx = outlinePixelsOf(c, samplesPerCurve);
  if (outerPx.length < 3) return { ok: false, reason: "noGeometry" };
  const ref = opts.ref === void 0 ? cardSizeRefOf(c) : opts.ref;
  if (!(finite(opts.mmPerPx) > 0) && !ref) return { ok: false, reason: "uncalibrated" };
  const rectified = rectifyPixels(outerPx);
  if (!rectified) return { ok: false, reason: "degenerate" };
  const { rotate, box: rb } = rectified;
  const scaled = scaleMmPerPxOf({ mmPerPx: opts.mmPerPx, ref }, Math.max(rb.w, rb.h));
  if (!scaled) return { ok: false, reason: "uncalibrated" };
  const { k, from: scaleFrom } = scaled;
  const longAlongX = !(ref && ref.hMm > ref.wMm);
  const rectWLonger = rb.w >= rb.h;
  const ccx = (rb.minX + rb.maxX) / 2;
  const ccy = (rb.minY + rb.maxY) / 2;
  const map = (p) => {
    const q = rotate(p);
    const rx = (q.x - ccx) * k;
    const ry = (q.y - ccy) * k;
    const [fx, fy] = rectWLonger === longAlongX ? [rx, ry] : [-ry, rx];
    return { x: fx, y: -fy };
  };
  const outerMm = outerPx.map(map);
  const ob = bbox(outerMm);
  const shift = (p) => ({ x: p.x - ob.minX, y: p.y - ob.minY });
  const outer = outerMm.map(shift);
  if (signedArea2(outer) < 0) outer.reverse();
  const holes = holePixelsOf(c, samplesPerCurve).map((h) => {
    const pts = h.map((p) => shift(map(p)));
    if (signedArea2(pts) > 0) pts.reverse();
    return pts;
  });
  return {
    ok: true,
    shape: {
      outer,
      holes,
      wMm: ob.w,
      hMm: ob.h,
      areaMm2: Math.abs(signedArea2(outer)),
      centroid: centroidOf(outer),
      scaleFrom,
      check: ref ? checkSize(ob.w, ob.h, ref) : null
    }
  };
}

// src/app/editor/business/rowParts.ts
var cell = (row, col) => String(row.c?.[col] ?? "").trim();
var sameIdentityCells = (a, b) => cell(a, COL.name) === cell(b, COL.name) && cell(a, COL.subPart) === cell(b, COL.subPart) && cell(a, COL.size) === cell(b, COL.size);
var boxKeyOf = (row) => {
  const box = normalizeBox2(row.box);
  return box ? box.join(",") : "";
};
var isUserMadeRow = (row) => row.rid.startsWith(USER_ROW_PREFIX) || (rowIdOf(row.src) ?? "").startsWith(USER_ROW_PREFIX);
function rowPartsOf(rows) {
  const byRid = new Map(rows.map((r2) => [r2.rid, r2]));
  const out = /* @__PURE__ */ new Map();
  const earlier = [];
  for (const row of rows) {
    const own = { partKey: row.rid, inferred: false, boxBorrowed: false };
    let info = own;
    const splitOf = String(row.splitOf ?? "").trim();
    if (splitOf && splitOf !== row.rid) {
      const root = byRid.get(splitOf);
      if (root) {
        info = sameIdentityCells(row, root) ? { partKey: out.get(root.rid)?.partKey ?? root.rid, inferred: false, boxBorrowed: false } : own;
      } else {
        const sibling = earlier.find((r2) => String(r2.splitOf ?? "") === splitOf);
        info = !sibling || sameIdentityCells(row, sibling) ? { partKey: splitOf, inferred: false, boxBorrowed: false } : own;
      }
    } else if (!splitOf && isUserMadeRow(row)) {
      const key = boxKeyOf(row);
      const twin = key ? earlier.find((r2) => boxKeyOf(r2) === key && sameIdentityCells(r2, row)) : void 0;
      if (twin) info = { partKey: out.get(twin.rid)?.partKey ?? twin.rid, inferred: true, boxBorrowed: false };
    }
    out.set(row.rid, info);
    earlier.push(row);
  }
  const byBox = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const key = boxKeyOf(row);
    if (!key) continue;
    const list = byBox.get(key);
    if (list) list.push(row);
    else byBox.set(key, [row]);
  }
  for (const group of byBox.values()) {
    if (group.length < 2) continue;
    const owner = group.find((r2) => !isUserMadeRow(r2)) ?? group[0];
    for (const row of group) {
      if (row === owner || !isUserMadeRow(row)) continue;
      const info = out.get(row.rid);
      if (!info || info.partKey !== row.rid) continue;
      out.set(row.rid, { ...info, boxBorrowed: true });
    }
  }
  return out;
}

// src/app/editor/business/contour/row-binding.ts
var ROW_UNIT = "cm";
function rowSizeRefOf(cells) {
  const part = rowsToParts({ rows: [Array.isArray(cells) ? [...cells] : []] })[0];
  const p = buildApplyPatch({ sizeText: part?.sizeText ?? "", unit: ROW_UNIT, sizeOnly: true });
  const w = Number(p.physicalWidth) || 0;
  const h = Number(p.physicalHeight) || 0;
  return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "row" } : null;
}

// src/app/editor/business/layout/model.ts
function foreignContoursOf(bound, rowKeys, hasRows) {
  if (!hasRows) return [];
  const byNode = /* @__PURE__ */ new Map();
  for (const b of bound) if (!rowKeys.has(b.rid)) byNode.set(b.nodeId, (byNode.get(b.nodeId) ?? 0) + 1);
  return [...byNode].map(([nodeId, count]) => ({ nodeId, count }));
}
function candidatesOf(index, rid, partKey, idOf) {
  const all = [...index.get(rid) ?? [], ...partKey && partKey !== rid ? index.get(partKey) ?? [] : []];
  return all.filter((g, i) => all.findIndex((x) => idOf(x) === idOf(g)) === i);
}
function layoutModelFromSources(rowSources, geoSources, selfBiz) {
  const dxfByRid = /* @__PURE__ */ new Map();
  const geoByRid = /* @__PURE__ */ new Map();
  const boundContours = [];
  let sawDxf = false;
  let sawContour = false;
  let unboundContours = 0;
  const hiddenRids = /* @__PURE__ */ new Set();
  const pendingDxf = [];
  for (const s of geoSources) {
    if (s.sourceKind === "dxf") {
      const payload = s.payload;
      let waiting2 = false;
      for (const part of payload.parts ?? []) {
        const rid = String(part?.rid ?? "").trim();
        const points = part?.points;
        const loading = points === null;
        if (!rid || !loading && (!Array.isArray(points) || points.length < 3)) continue;
        if (loading) waiting2 = true;
        const list = dxfByRid.get(rid) ?? [];
        list.push({
          id: `dxf:${s.fromNodeId}:${s.identity}:${rid}`,
          label: String(part?.label ?? "").trim() || rid,
          points: loading ? null : points,
          ...part?.digest ? { digest: String(part.digest) } : {}
        });
        dxfByRid.set(rid, list);
      }
      if (waiting2 && payload.path) pendingDxf.push({ path: String(payload.path), fileName: String(payload.fileName ?? "") });
      if ((payload.parts ?? []).length) sawDxf = true;
    } else if (s.sourceKind === "parts") {
      const payload = s.payload;
      const mmPerPx = Number(payload.mmPerPx) || 0;
      let unboundHere = 0;
      let seen = 0;
      for (const c of payload.contours ?? []) {
        if (!c) continue;
        const rid = String(c.partRowId ?? "").trim();
        if (c.visible === false) {
          if (rid) hiddenRids.add(rid);
          continue;
        }
        if (!Array.isArray(c.points) || c.points.length < 3) continue;
        seen += 1;
        if (rid) {
          const list = geoByRid.get(rid) ?? [];
          list.push({ contour: c, mmPerPx });
          geoByRid.set(rid, list);
          boundContours.push({ nodeId: s.fromNodeId, rid });
        }
        if (!rid) unboundHere += 1;
      }
      unboundContours += unboundHere;
      if (seen) sawContour = true;
    }
  }
  const geometryPick = selfBiz?.geometryPick ?? {};
  const partOverrides = selfBiz?.partOverrides ?? {};
  const rowKeys = /* @__PURE__ */ new Set();
  const entries = rowEntriesOf(rowSources);
  const hasRows = entries.length > 0;
  for (const e of entries) {
    rowKeys.add(e.rid);
    if (e.partKey) rowKeys.add(e.partKey);
  }
  const bucketing = bucketRowsOf(entries, selfBiz?.materialKinds);
  const groups = /* @__PURE__ */ new Map();
  for (const bucket of bucketing.nest2d)
    for (const entry of bucket.entries) {
      const cells = entry.c;
      const rid = entry.rid;
      const partKey = entry.partKey ?? "";
      const key = bucket.key;
      const partName = String(cells[COL.subPart] ?? "").trim();
      const size = String(cells[COL.size] ?? "").trim();
      const qty = Math.max(1, Math.round(Number(cells[COL.qty]) || 1));
      const contourCands = candidatesOf(geoByRid, rid, partKey, (g) => g.contour.id);
      const dxfCands = contourCands.length ? [] : candidatesOf(dxfByRid, rid, partKey, (g) => g.id);
      const options = contourCands.length ? contourCands.map((g) => ({ id: `contour:${g.contour.id}`, label: String(g.contour.label || g.contour.partName || g.contour.id) })) : dxfCands.map((g) => ({ id: g.id, label: g.label }));
      const pickKey = partKey || rid;
      const pickedId = options.length > 1 ? options.find((o) => o.id === geometryPick[pickKey])?.id : options[0]?.id;
      const conflict = options.length > 1 ? { key: pickKey, options, ...pickedId ? { picked: pickedId } : {} } : void 0;
      const byRid = contourCands.find((g) => `contour:${g.contour.id}` === pickedId);
      const byDxf = dxfCands.find((g) => g.id === pickedId);
      const shaped = byRid ? partShapeOf(byRid.contour, { mmPerPx: byRid.mmPerPx, ref: rowSizeRefOf(cells) }) : null;
      const found = shaped ? shaped.ok ? { points: shaped.shape.outer.map((p) => [p.x, p.y]) } : void 0 : byDxf?.points ? { points: byDxf.points } : void 0;
      const loading = !shaped && !!byDxf && !byDxf.points;
      const override = partOverrides[pickKey] ?? {};
      const hit = found && override.mirror ? { points: found.points.map(([x, y]) => [-x, y]) } : found;
      let group = groups.get(key);
      if (!group) {
        const { category, desc, kind, assigned, method, spec, rows } = bucket;
        group = { key, category, name: bucket.name, desc, kind, assigned, method, spec, parts: [], rows, totalQty: 0, missingGeo: 0 };
        groups.set(key, group);
      }
      group.parts.push({
        rid,
        name: partName || options.find((o) => o.id === pickedId)?.label || "",
        size,
        qty,
        points: hit ? hit.points : null,
        ...shaped?.ok ? { sizeCheck: shaped.shape.check } : {},
        ...conflict ? { conflict } : {},
        ...loading ? { geoLoading: true, ...byDxf?.digest ? { geoDigest: byDxf.digest } : {} } : {},
        orientation: {
          key: pickKey,
          ...override.rotations ? { rotations: override.rotations } : {},
          ...override.mirror ? { mirror: true } : {}
        },
        ...hit || loading ? {} : {
          missingReason: conflict && !conflict.picked ? "conflict" : shaped && !shaped.ok && shaped.reason === "uncalibrated" ? "uncalibrated" : hiddenRids.has(rid) || partKey && hiddenRids.has(partKey) ? "hidden" : sawContour ? "unbound" : "noMatch"
        }
      });
      group.totalQty += qty;
      if (!hit && !loading) group.missingGeo += 1;
    }
  const geometryFrom = sawDxf && sawContour ? "mixed" : sawDxf ? "dxf" : sawContour ? "contour" : "none";
  const twoD = participatingOf([...groups.values()], selfBiz);
  const oneD = participatingOf(woodBucketsOf(bucketing.wood), selfBiz);
  return {
    groups: twoD.picked,
    /**
     * ★ 2026-11-15：给"行勾选器"用的桶 —— 已按桶排除过滤，但**行没裁**。
     *   ⚠ 除了勾选器，任何计算都不许消费这个字段（否则行级选择形同虚设）。
     */
    pickerGroups: twoD.visible,
    excludedGroups: twoD.excluded,
    woodGroups: oneD.picked,
    woodPickerGroups: oneD.visible,
    woodExcludedGroups: oneD.excluded,
    unknownGroups: bucketing.unknown.map((b) => ({ key: b.key, category: b.category, name: b.name, desc: b.desc, rowCount: b.rows.length })),
    skippedRows: { wood: bucketing.wood.reduce((n, b) => n + b.rows.length, 0), unnested: bucketing.generic },
    unboundContours,
    foreignContours: foreignContoursOf(boundContours, rowKeys, hasRows),
    hasRows,
    hasGeometry: sawDxf || sawContour,
    geometryFrom,
    pendingDxf
  };
}

// src/app/editor/business/layout/freshness.ts
var FINGERPRINT_VERSION = 2;
var PARAM_LABELS = {
  engine: "\u5F15\u64CE",
  containerKind: "\u5BB9\u5668\u5F62\u6001",
  binWidth: "\u5BBD / \u95E8\u5E45",
  binLength: "\u957F",
  spacing: "\u95F4\u9699",
  margin: "\u8FB9\u8DDD",
  rotations: "\u65CB\u8F6C",
  timeLimitSec: "\u65F6\u9650",
  sets: "\u6570\u91CF"
};
var VALUE_TEXT = {
  sheet: "\u677F\u6750",
  strip: "\u5377\u6750",
  outline: "\u4E0D\u89C4\u5219",
  free: "\u81EA\u7531",
  quarter: "90\xB0",
  half: "\u534A\u5708",
  none: "\u56FA\u5B9A",
  sparrow: "sparrow",
  nestfab: "NestFab"
};
var valueText = (v) => VALUE_TEXT[String(v)] ?? String(v);
function paramsSnapshotOf(params, containers) {
  const containerKind = containers.length ? "outline" : params.containerKind;
  const outline = containerKind === "outline";
  return {
    engine: params.engine,
    containerKind,
    binWidth: outline ? 0 : Number(params.binWidth) || 0,
    binLength: outline || containerKind === "strip" ? 0 : Number(params.binLength) || 0,
    spacing: Number(params.spacing) || 0,
    margin: Number(params.margin) || 0,
    rotations: params.rotations,
    timeLimitSec: layoutTimeLimitSec(params),
    sets: Number(params.sets) || 1
  };
}
function containersDigestOf(containers) {
  return containers.length ? hash32(containers.map((c) => containerDigestOf(c.points)).join("|")) : "";
}
function nestFingerprintOf(input) {
  const all = input.signature ?? partsSignatureOf(input.group?.parts ?? []);
  const sent = input.sentRids ? new Set(input.sentRids) : null;
  const parts = {};
  for (const rid of Object.keys(all).sort()) {
    if (!sent || sent.has(rid) || isSkippedDigest(all[rid].g)) parts[rid] = all[rid];
  }
  return { v: 2, params: paramsSnapshotOf(input.params, input.containers), containers: containersDigestOf(input.containers), parts };
}
var waiting = (p) => !!p.geoLoading && !partSignatureOf(p);
function resultFreshnessOf(result, current) {
  const fp = result.inputFingerprint;
  if (!fp || fp.v !== 1 && fp.v !== 2) return { state: "stale", reasons: ["\u8FD9\u4EFD\u7ED3\u679C\u662F\u65E7\u7248\u672C\u6392\u7684\uFF08\u6CA1\u6709\u8F93\u5165\u8BB0\u5F55\uFF09\uFF0C\u8BF7\u91CD\u6392"] };
  if (!current.group) return { state: "stale", reasons: ["\u8FD9\u4E2A\u6876\u73B0\u5728\u6CA1\u6709\u96F6\u4EF6\u4E86\uFF08\u884C\u88AB\u5220\u3001\u6539\u4E86\u7C7B\u522B / \u540D\u79F0 / \u89C4\u683C\uFF0C\u6216\u88AB\u6392\u9664\uFF09"] };
  const reasons2 = [];
  const now = paramsSnapshotOf(current.params, current.containers);
  const diffs = Object.keys(PARAM_LABELS).filter((k) => String(fp.params[k]) !== String(now[k])).map((k) => `${PARAM_LABELS[k]} ${valueText(fp.params[k])} \u2192 ${valueText(now[k])}`);
  if (diffs.length) reasons2.push(`\u53C2\u6570\u6539\u4E86\uFF1A${diffs.join("\u3001")}`);
  const containersNow = fp.v === 2 ? containersDigestOf(current.containers) : legacyContainersHashOf(current.containers);
  if (fp.containers !== containersNow) reasons2.push("\u76AE\u5F20\uFF08\u5BB9\u5668\uFF09\u6362\u4E86");
  const pending2 = fp.v === 2 ? partReasonsV2(fp, current.group, reasons2) : legacyPartReasons(fp, result, current.group, reasons2);
  if (reasons2.length) return { state: "stale", reasons: reasons2 };
  if (pending2) return { state: "checking", reason: `${pending2} \u4E2A\u96F6\u4EF6\u7684\u51E0\u4F55\u8FD8\u5728\u52A0\u8F7D\uFF0C\u52A0\u8F7D\u5B8C\u81EA\u52A8\u6838\u5BF9` };
  return { state: "fresh" };
}
function partReasonsV2(fp, group, reasons2) {
  const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
  let shape = 0;
  let qty = 0;
  let size = 0;
  let orient = 0;
  let gone = 0;
  let noGeo = 0;
  let pending2 = 0;
  for (const [rid, was] of Object.entries(fp.parts)) {
    const p = partByRid.get(rid);
    if (!p) {
      gone += 1;
      continue;
    }
    const sig = partSignatureOf(p);
    if (!sig) {
      if (p.geoLoading) pending2 += 1;
      else noGeo += 1;
      continue;
    }
    if (sig.g !== was.g) shape += 1;
    if (sig.q !== was.q) qty += 1;
    if (sig.s !== was.s) size += 1;
    if ((sig.o ?? "") !== (was.o ?? "")) orient += 1;
  }
  let added = 0;
  for (const p of group.parts) {
    if (p.rid in fp.parts) continue;
    if (partSignatureOf(p)) added += 1;
    else if (p.geoLoading) pending2 += 1;
  }
  if (shape) reasons2.push(`\u96F6\u4EF6\u5F62\u72B6\u6539\u4E86 ${shape} \u4E2A`);
  if (qty) reasons2.push(`\u96F6\u4EF6\u6570\u91CF\u6539\u4E86 ${qty} \u4E2A`);
  if (size) reasons2.push(`\u96F6\u4EF6\u5C3A\u5BF8\u6539\u4E86 ${size} \u4E2A`);
  if (orient) reasons2.push(`\u96F6\u4EF6\u671D\u5411\uFF08\u65CB\u8F6C / \u955C\u50CF\uFF09\u6539\u4E86 ${orient} \u4E2A`);
  if (noGeo) reasons2.push(`${noGeo} \u4E2A\u96F6\u4EF6\u73B0\u5728\u7F3A\u51E0\u4F55`);
  if (gone) reasons2.push(`${gone} \u4E2A\u96F6\u4EF6\u5DF2\u4E0D\u5728\u672C\u6876`);
  if (added) reasons2.push(`\u65B0\u589E ${added} \u4E2A\u96F6\u4EF6\u6CA1\u6392`);
  return pending2;
}
function legacyPointsHash(points) {
  return hash32(normalizePolygonToOrigin(points).map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(";"));
}
function legacyContainersHashOf(containers) {
  return containers.length ? hash32(containers.map((c) => legacyPointsHash(c.points)).join("|")) : "";
}
function legacyPartHashOf(part) {
  const pts = part.points && part.orientation?.mirror ? part.points.map(([x, y]) => [-x, y]) : part.points;
  return hash32(`${pts ? legacyPointsHash(pts) : "-"}|${part.conflict?.picked ?? ""}`);
}
function legacyPartReasons(fp, result, group, reasons2) {
  const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
  let shapeChanged = 0;
  let gone = 0;
  let noGeo = 0;
  let orientChanged = 0;
  let pending2 = 0;
  for (const [rid, h] of Object.entries(fp.parts)) {
    const p = partByRid.get(rid);
    if (!p) gone += 1;
    else if (!p.points) {
      if (p.geoLoading) pending2 += 1;
      else noGeo += 1;
    } else {
      if (legacyPartHashOf(p) !== h) shapeChanged += 1;
      if (orientOf(p) !== (fp.orient?.[rid] ?? "")) orientChanged += 1;
    }
  }
  const added = group.parts.filter((p) => p.points && !(p.rid in fp.parts)).length;
  pending2 += group.parts.filter((p) => waiting(p) && !(p.rid in fp.parts)).length;
  if (shapeChanged) reasons2.push(`\u96F6\u4EF6\u5F62\u72B6\u6539\u4E86 ${shapeChanged} \u4E2A`);
  if (orientChanged) reasons2.push(`\u96F6\u4EF6\u671D\u5411\uFF08\u65CB\u8F6C / \u955C\u50CF\uFF09\u6539\u4E86 ${orientChanged} \u4E2A`);
  if (noGeo) reasons2.push(`${noGeo} \u4E2A\u96F6\u4EF6\u73B0\u5728\u7F3A\u51E0\u4F55`);
  if (gone) reasons2.push(`${gone} \u4E2A\u96F6\u4EF6\u5DF2\u4E0D\u5728\u672C\u6876`);
  if (added) reasons2.push(`\u65B0\u589E ${added} \u4E2A\u96F6\u4EF6\u6CA1\u6392`);
  const changed = changedRowsOf(result.usageLedger, group.rows);
  if (changed.length) reasons2.push(`\u6838\u5BF9\u8868\u6539\u4E86 ${changed.length} \u884C\uFF08\u5C3A\u5BF8 / \u6570\u91CF / \u5907\u6CE8\u7B49\uFF09`);
  return pending2;
}
function staleText(f2) {
  return f2.state === "stale" ? `\u7ED3\u679C\u5DF2\u8FC7\u671F\uFF1A${f2.reasons.join("\uFF1B")}` : f2.state === "checking" ? `\u6B63\u5728\u6838\u5BF9\uFF1A${f2.reason}` : "";
}

// src/app/editor/business/layout/usage.ts
var HIDE_BASE = 825;
var HIDE_VERSION_SCALE = 10;
var M2_TO_SF = 10.76;
var fail = (reason) => ({ ok: false, reason });
function sheetsSpan(input) {
  const L = Number(input.plateL) || 0;
  if (!(L > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u677F\u957F\uFF08costproPlateL\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392";
  const n = Number(input.sheets) || input.plates.length || 0;
  if (!(n > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u7528\u677F\u5F20\u6570\uFF0C\u8BF7\u91CD\u6392";
  const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return { n, L, lastUsed };
}
function hideUsage(input) {
  if (input.mode !== "sheets") return fail("\u5934\u5C42\u725B\u76AE\u8981\u6309\u76AE\u5F20\uFF08\u677F\u6750\u6A21\u5F0F\uFF09\u6392\u7248\u624D\u80FD\u7B97 SF \u7528\u91CF\uFF0C\u8FD9\u4EFD\u7ED3\u679C\u662F\u5377\u6750\u6A21\u5F0F");
  const version2 = Number(input.hideVersion) || 0;
  if (!(version2 > 0)) return fail("\u5907\u6CE8\u91CC\u62FF\u4E0D\u5230\u725B\u76AE\u7248\u672C\u6570\uFF08\u5982 (95)\uFF09");
  const used = input.plates.filter(plateHasParts);
  if (!used.length) return fail("\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u4E86\u4EF6\u7684\u76AE\uFF08\u7F3A\u9010\u5F20\u6570\u636E costproPlates\uFF09\uFF0C\u8BF7\u91CD\u6392");
  const last = lastSheetOf(input.plates);
  if (!last.ok) return fail(last.reason);
  const lastPlate = input.plates[last.pos];
  const noArea = used.filter((p) => p !== lastPlate && !(Number(p.sheetAreaMm2) > 0));
  if (noArea.length) {
    return fail(`\u7B2C ${noArea.map((p) => sheetNoOf(p)).join("\u3001")} \u5F20\u76AE\u7F3A\u771F\u5B9E\u9762\u79EF\uFF08sheetAreaMm2\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392`);
  }
  const lastFill = Number(lastPlate.fillDensity) || 0;
  const lastPartM2 = (Number(lastPlate.partAreaMm2) || 0) / 1e6;
  if (!(lastFill > 0) || !(lastPartM2 > 0)) {
    return fail(`\u6700\u540E\u4E00\u5F20\uFF08\u7B2C ${sheetNoOf(lastPlate)} \u5F20\uFF09\u7F3A\u96F6\u4EF6\u9762\u79EF\u6216\u586B\u5145\u5BC6\u5EA6\uFF0C\u8BF7\u91CD\u6392`);
  }
  const full = HIDE_BASE / (version2 * HIDE_VERSION_SCALE);
  let sum = 0;
  const parts = [...used].sort((a, b) => sheetNoOf(a) - sheetNoOf(b)).map((p) => {
    if (p === lastPlate) {
      sum += lastPartM2 * M2_TO_SF / full / (lastFill / 100);
      return `#${sheetNoOf(p)} \u96F6\u4EF6${lastPartM2.toFixed(3)}m\xB2\xF7\u5BC6\u5EA6${lastFill.toFixed(1)}%\uFF08\u6CA1\u6392\u6EE1\xB7\u6700\u540E\u4E00\u5F20\uFF09`;
    }
    const areaM22 = Number(p.sheetAreaMm2) / 1e6;
    sum += areaM22 * M2_TO_SF / full;
    return `#${sheetNoOf(p)} \u6574\u5F20${areaM22.toFixed(3)}m\xB2\uFF08\u6EE1\u76AE\uFF09`;
  });
  const skipped = input.plates.length - used.length;
  return {
    ok: true,
    value: sum,
    unit: "SF",
    formula: `\u725B\u76AE\u9010\u5F20\uFF08\u6EE1\u76AE=\u6574\u5F20\u9762\u79EF\uFF0C\u6CA1\u6392\u6EE1=\u96F6\u4EF6\u9762\u79EF\xF7\u586B\u5145\u5BC6\u5EA6\uFF09\uFF1A\u7248\u672C\u6570 ${version2}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C${parts.join(" ")}` + (skipped > 0 ? `\uFF5C\u53E6\u6709 ${skipped} \u5F20\u76AE\u6CA1\u6392\u4EF6\uFF0C\u4E0D\u8BA1` : "")
  };
}
function stripLengthUsage(input) {
  if (input.mode === "strip") {
    const usedMm2 = Number(input.stripUsedMm) || 0;
    if (!(usedMm2 > 0)) return fail("\u5377\u6750\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u7248\u957F\u5EA6\uFF08strip_width\uFF09\uFF0C\u8BF7\u91CD\u6392");
    return {
      ok: true,
      value: usedMm2 / 1e3,
      unit: "\u7C73",
      formula: `${input.category} \u5377\u6750\u6392\u7248\u957F\u5EA6 ${Math.round(usedMm2)} mm \u2192 ${(usedMm2 / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
    };
  }
  const span = sheetsSpan(input);
  if (typeof span === "string") return fail(span);
  const usedMm = (span.n - 1) * span.L + span.lastUsed;
  if (!(usedMm > 0)) return fail("\u677F\u6750\u6A21\u5F0F\u7ED3\u679C\u91CC\u6392\u7248\u957F\u5EA6\u4E3A 0\uFF0C\u8BF7\u91CD\u6392");
  return {
    ok: true,
    value: usedMm / 1e3,
    unit: "\u7C73",
    formula: `${input.category} \u56FA\u5B9A\u677F\u6750 ${span.n} \u5F20 \xD7 \u677F\u957F ${Math.round(span.L)} mm\uFF08\u672B\u5F20\u5B9E\u6392 ${Math.round(span.lastUsed)} mm\uFF09 = ${Math.round(usedMm)} mm \u2192 ${(usedMm / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
  };
}
function sheetCountUsage(input) {
  if (input.mode === "strip") {
    return fail(`\u6309\u5377\u6750\u6A21\u5F0F\u6392\u7684\u7ED3\u679C\u7528\u91CF\u5355\u4F4D\u662F\u7C73\uFF0C\u548C\u300C${input.category}\u300D\u7684\u91C7\u8D2D\u5355\u4F4D\u300C\u5F20\u300D\u5BF9\u4E0D\u4E0A\uFF0C\u4E0D\u80FD\u53CD\u63A8\uFF1B\u8BF7\u6309\u677F\u6750\u6A21\u5F0F\u91CD\u6392`);
  }
  const span = sheetsSpan(input);
  if (typeof span === "string") return fail(span);
  return {
    ok: true,
    value: span.n - 1 + span.lastUsed / span.L,
    unit: "\u5F20",
    formula: `${span.n} \u5F20 = \u524D ${Math.max(0, span.n - 1)} \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 ${Math.round(span.lastUsed)} mm \xF7 \u677F\u957F ${Math.round(span.L)} mm`
  };
}
function layoutUsageOf(input) {
  const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
  const kind = input.kind ?? materialKindOf(input.category);
  const u = kind === "leather" ? hideUsage(input) : kind === "fabric" ? stripLengthUsage(input) : kind === "board" || kind === "sponge" ? sheetCountUsage(input) : fail(`\u300C${input.category}\u300D\u4E0D\u662F\u4E8C\u7EF4\u6392\u7248\u7269\u6599\uFF0C\u6CA1\u6709\u6392\u7248\u7528\u91CF\u53E3\u5F84`);
  if (!u.ok) return u;
  if (!(u.value > 0)) return fail("\u6392\u7248\u7528\u91CF\u7B97\u51FA\u6765\u662F 0\uFF0C\u8BF7\u68C0\u67E5\u7ED3\u679C");
  return { ...u, value: u.value / n, formula: `${u.formula}\uFF5C\xF7 \u5957\u6570 ${n}` };
}

// src/app/editor/business/transform/transformSpec.ts
var trim = (s) => String(s == null ? "" : s).trim();
var joinLenBase = (len, base) => Number(base) > 0 ? `${len}#${base}` : String(len);
var SPEC_SPLIT_RE = /\s*[+、,，]\s*/;
function splitSpecs(splitField) {
  return String(splitField == null ? "" : splitField).split(SPEC_SPLIT_RE).map((s) => s.replace(/\s+/g, "")).filter(Boolean);
}
var specRank = (s) => /左/.test(s) ? 0 : /中/.test(s) ? 1 : /右/.test(s) ? 2 : -1;
var rankNoMid = (s) => /左/.test(s) ? 0 : /右/.test(s) ? 2 : 3;
function sortLeftRight(list) {
  const slots = [];
  const keyed = [];
  list.forEach((s, i) => {
    if (rankNoMid(s) <= 2) {
      slots.push(i);
      keyed.push(s);
    }
  });
  if (keyed.length < 2) return list.slice();
  const sorted = keyed.slice().sort((a, b) => rankNoMid(a) - rankNoMid(b));
  const out = list.slice();
  slots.forEach((pos, i) => {
    out[pos] = sorted[i];
  });
  return out;
}
function sortSpecs(list) {
  const src = Array.isArray(list) ? list : [];
  if (src.length < 2) return src.slice();
  const mids = src.filter((s) => specRank(s) === 1);
  if (mids.length) {
    const others = sortLeftRight(src.filter((s) => specRank(s) !== 1));
    const p = Math.floor(others.length / 2);
    return [...others.slice(0, p), ...mids, ...others.slice(p)];
  }
  return sortLeftRight(src);
}
function expandSpecList(list, spec, factor, overrideSpecs) {
  const src = Array.isArray(list) ? list.slice() : [];
  const idx = src.indexOf(spec);
  if (idx < 0) return { list: src, matched: false, changed: false };
  const before = src.join("");
  const f2 = Number.isFinite(Number(factor)) && Number(factor) > 1 ? Math.floor(Number(factor)) : 1;
  let insertion;
  if (Array.isArray(overrideSpecs) && overrideSpecs.length) {
    insertion = overrideSpecs.slice();
  } else if (f2 <= 1) {
    insertion = [spec];
  } else if (/左|右/.test(spec)) {
    const partner = /左/.test(spec) ? spec.replace("\u5DE6", "\u53F3") : spec.replace("\u53F3", "\u5DE6");
    insertion = f2 === 2 ? /左/.test(spec) ? [spec, partner] : [partner, spec] : Array(f2).fill(spec);
  } else {
    insertion = Array(f2).fill(spec);
  }
  const rest = src.filter((_, i) => i !== idx);
  const merged = [...rest.slice(0, idx), ...insertion, ...rest.slice(idx)];
  const next = sortSpecs(merged);
  return { list: next, matched: true, changed: next.join("") !== before };
}
var SPEC_COL = {
  /** 拆分字段（规格列表所在列）*/
  split: COL.split,
  /** 尺寸 */
  size: COL.size,
  /** 数量 */
  qty: COL.qty,
  /** 包板 */
  board: COL.board,
  /** 等份 */
  portions: COL.portions,
  /** 利用率 */
  utilization: COL.utilization,
  /** 单价 */
  unitPrice: COL.unitPrice,
  /** 类别 */
  category: COL.category,
  /** 名称 */
  name: COL.name,
  /** 子部件名称 */
  subPart: COL.subPart
};

// src/app/editor/business/transform/transformModel.ts
var PROP_SCALE_CATEGORIES = /* @__PURE__ */ new Set([
  "\u5145\u5305\u68C9",
  "\u8BB0\u53F7\u7B14",
  "\u8F66\u7F1D\u7EBF",
  "\u8017\u6750",
  "\u9489\u67B6\u67AA\u9489",
  "\u6253\u5E95\u67AA\u9489",
  "\u626A\u5DE5\u67AA\u9489",
  "\u80F6\u6C34",
  "\u87BA\u4E1D",
  "\u5F39\u7C27"
]);
var isPassthroughRow = (r2, i) => i === 0 || !r2 || r2.length < 10;
function mapDataRows(data, fn) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r2 = data[i];
    if (isPassthroughRow(r2, i)) {
      out.push(r2);
      continue;
    }
    const next = fn(r2);
    if (next) out.push(next);
  }
  return out;
}
var cloneRow = (r2) => r2.slice();
function expandSpecRows(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r2 = data[i];
    if (isPassthroughRow(r2, i)) {
      out.push(r2);
      continue;
    }
    const splits = splitSpecs(r2[COL.split]);
    if (splits.length <= 1) {
      out.push(r2);
      continue;
    }
    const Q = parseFloat(r2[COL.qty]) || 0;
    const per = Q / splits.length;
    for (const s of splits) {
      const row = cloneRow(r2);
      row[COL.qty] = String(per);
      row[COL.split] = s;
      out.push(row);
    }
  }
  return out;
}
function classifyPart(subPartName) {
  const sub = trim(subPartName);
  if (sub.includes("\u5C4F") || sub.includes("\u62FC") || sub.includes("\u5E76") || sub.includes("\u5934\u6795") || sub.includes("\u5E8A\u5934")) return "\u5C4F\u67B6";
  if (sub.includes("\u5EA7") || sub.includes("\u5750") || sub.includes("\u5E95\u67B6")) return "\u5EA7\u67B6";
  if (sub.includes("\u624B") || sub.includes("\u6276")) return "\u624B\u67B6";
  return "";
}
function deleteSpec(data, spec) {
  return mapDataRows(data, (r2) => {
    const splits = splitSpecs(r2[COL.split]);
    if (splits.length === 0 || !splits.includes(spec)) return r2;
    const rest = splits.filter((s) => s !== spec);
    if (rest.length === 0) return null;
    const row = cloneRow(r2);
    const Q = parseFloat(row[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row[COL.qty] = String(Q * (rest.length / splits.length));
    row[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row;
  });
}
function multiplySpec(data, spec, factor, overrideSpecs) {
  return mapDataRows(data, (r2) => {
    const splits = splitSpecs(r2[COL.split]);
    if (!splits.includes(spec)) return r2;
    const grown = expandSpecList(splits, spec, factor, overrideSpecs);
    if (!grown.matched || !grown.changed) return r2;
    const Q = parseFloat(r2[COL.qty]) || 0;
    const row = cloneRow(r2);
    row[COL.split] = grown.list.join("\uFF0C");
    row[COL.qty] = String(Q / splits.length * grown.list.length);
    return row;
  });
}
function filterPart(data, part) {
  if (!part) return data;
  return mapDataRows(data, (r2) => {
    const splits = splitSpecs(r2[COL.split]);
    if (splits.includes("\u5168\u5957")) return r2;
    if (classifyPart(r2[COL.subPart]) === part) return r2;
    return null;
  });
}
function adjustSize(data, delta, spec) {
  if (!delta) return data;
  const source = spec ? expandSpecRows(data) : data;
  return mapDataRows(source, (r2) => {
    if (spec && !splitSpecs(r2[COL.split]).includes(spec)) return r2;
    const bb = trim(r2[COL.board]);
    if (bb === "G" || !bb) return r2;
    const row = cloneRow(r2);
    const fen = parseFloat(row[COL.portions]) || 1;
    const unifyLen = parseFloat(bb) || 83;
    const E = -delta;
    const cat = trim(row[COL.category]);
    const size = String(row[COL.size] == null ? "" : row[COL.size]);
    if (PROP_SCALE_CATEGORIES.has(cat)) {
      row[COL.size] = size.replace(
        /^(\d+(?:\.\d+)?)(#\d+(?:\.\d+)?)?/,
        (_m, cur, marked) => {
          const curLen = parseFloat(cur);
          const srcLen = parseFloat(marked ? marked.slice(1) : cur);
          const newLen = curLen / unifyLen * (unifyLen - E / fen);
          return joinLenBase(newLen, srcLen);
        }
      );
    } else {
      row[COL.size] = size.replace(/^(\d+(?:\.\d+)?)/, (m) => String(parseFloat(m) + delta / fen));
    }
    return row;
  });
}
function setPrice(data, category, name, price) {
  const cat = trim(category);
  const nm = trim(name);
  const p = parseFloat(String(price));
  if (!cat || !Number.isFinite(p)) return data;
  return mapDataRows(data, (r2) => {
    if (trim(r2[COL.category]) !== cat) return r2;
    if (nm && trim(r2[COL.name]) !== nm) return r2;
    const row = cloneRow(r2);
    row[COL.unitPrice] = String(p);
    return row;
  });
}
function setUtilization(data, category, util, name, desc) {
  const cat = trim(category);
  const nm = trim(name ?? "");
  const ds = trim(desc ?? "");
  const u = parseFloat(String(util));
  if (!cat || !Number.isFinite(u)) return data;
  return mapDataRows(data, (r2) => {
    if (trim(r2[COL.category]) !== cat) return r2;
    if (nm && trim(r2[COL.name]) !== nm) return r2;
    if (ds) {
      const rp = parseRemarkParams(String(r2[COL.remark] ?? ""), cat);
      if (materialDescOf(materialKindOf(cat), r2, rp) !== ds) return r2;
    }
    const row = cloneRow(r2);
    row[COL.utilization] = String(u);
    return row;
  });
}
function applyTransforms(table1Data, transforms) {
  let data = table1Data;
  for (const t of transforms ?? []) {
    if (!t) continue;
    if (t.type === "deleteSpec" && t.spec) data = deleteSpec(data, t.spec);
    else if (t.type === "multiplySpec" && t.spec) data = multiplySpec(data, t.spec, t.factor, t.overrideSpecs);
    else if (t.type === "filterPart" && t.part) data = filterPart(data, t.part);
    else if (t.type === "adjustSize" && t.delta) data = adjustSize(data, t.delta, t.spec);
    else if (t.type === "adjustSizeBySpec" && t.delta) data = adjustSize(data, t.delta, t.spec);
    else if (t.type === "setPrice" && t.category) data = setPrice(data, t.category, t.name, t.price);
    else if (t.type === "setUtil" && t.category) data = setUtilization(data, t.category, t.util, t.name, t.desc);
  }
  return data;
}

// src/app/editor/business/transform/transformParams.ts
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}

// src/app/editor/business/flow/transformProducer.ts
function rowsOf(sources) {
  const table = [];
  const rids = [];
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const payload = s.payload;
    table.push((payload.c ?? []).slice());
    rids.push(String(payload.rid ?? s.identity ?? ""));
  }
  if (!table.length) return null;
  return { table, rids };
}
function reattachRids(transformed, original) {
  const fp = (r2) => `${r2[0] ?? ""}\0${r2[1] ?? ""}\0${r2[2] ?? ""}`;
  const pool = /* @__PURE__ */ new Map();
  for (let i = 0; i < original.table.length; i += 1) {
    const k = fp(original.table[i]);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(original.rids[i] ?? "");
  }
  const out = [];
  let fresh = 0;
  for (const row of transformed) {
    const q = pool.get(fp(row));
    if (q && q.length) out.push(q.shift());
    else {
      out.push(`t-new-${fresh}`);
      fresh += 1;
    }
  }
  return out;
}
var transformProducer = (node, ctx) => {
  const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
  const ops = transformOpsOf(node);
  const upstream = rowsOf(rowSources);
  if (!upstream) return [];
  const HEAD = new Array(12).fill("");
  const transformedAll = applyTransforms([HEAD, ...upstream.table], ops);
  const transformed = transformedAll.slice(1);
  const rids = reattachRids(transformed, upstream);
  return transformed.map((cells, i) => ({
    fromNodeId: node.id,
    /*
     * 真身 = 变换卡自己。
     * 变换会删行/加行/重新贴 rid（reattachRids），产出的行已经不是上游那一份了，
     * 所以归属到变换卡；下游按真身分组时它就是独立一组（没有底图，imagePath 为空）。
     */
    ownerNodeId: node.id,
    fromPort: "rows",
    sourceKind: "rows",
    identity: rids[i],
    payload: { rid: rids[i], c: cells.slice() }
  }));
};

// src/app/editor/business/dxf/part-link.ts
function partIdAtIndex(meta, parts, index) {
  if (!meta || index < 0) return null;
  const key = meta.pieceKeys?.[index];
  if (key) {
    const hit = parts.find((part) => {
      const id = String(part.pieceId || "");
      if (!id) return false;
      const occurrence = Number(part.pieceOccurrence) || 1;
      return (occurrence > 1 ? `${id}#${occurrence}` : id) === key;
    });
    if (hit) return hit.id;
  }
  const fallback = meta.partIds?.[index];
  return typeof fallback === "number" && parts.some((part) => part.id === fallback) ? fallback : null;
}
function dxfPieceLabelOf(pieceName, cardName, index) {
  const name = String(pieceName ?? "").trim();
  return name || `${cardName} #${index + 1}`;
}

// src/app/editor/business/flow/producers.ts
var imageProducer = (node) => {
  const biz = businessOf(node);
  const out = [];
  const path = String(biz?.attachment?.path ?? "").trim();
  if (path) {
    out.push({
      fromNodeId: node.id,
      fromPort: "image",
      sourceKind: "image",
      identity: path,
      payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") }
    });
  }
  const bizRows = (biz?.rows ?? []).filter((row) => String(row?.rid ?? "").trim());
  const parts = rowPartsOf(bizRows.map((row) => ({ rid: String(row.rid).trim(), c: row.c ?? [], box: row.box, splitOf: row.splitOf })));
  for (const row of bizRows) {
    const rid = String(row?.rid ?? "").trim();
    out.push({
      fromNodeId: node.id,
      /* 真身 = 图片自己（核对表/用料表拿到的是投影，见 rowsProducer）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: {
        rid,
        c: (row.c ?? []).map((x) => String(x ?? "")),
        ...Array.isArray(row.box) && row.box.length === 4 ? { box: row.box } : {},
        /* ★ 手改列标记随行流动（行的一部分）：丢了它，核对表重建后手改会被材料补全覆盖 */
        ...Array.isArray(row.touched) && row.touched.length ? { touched: row.touched } : {},
        ...row.splitOf ? { splitOf: row.splitOf } : {},
        ...partFieldsOf(rid, parts.get(rid))
      }
    });
  }
  return out;
};
var dxfProducer = (node) => {
  const biz = businessOf(node);
  const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return [];
  const out = [];
  (biz?.rows ?? []).forEach((r2, index) => {
    const rid = String(r2?.rid ?? "").trim() || dxfRowIdOf(sha, index);
    out.push({
      fromNodeId: node.id,
      /* 真身 = DXF 卡自己（行由它解析产出）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: {
        rid,
        c: Array.isArray(r2?.c) ? r2.c.map((x) => String(x ?? "")) : [],
        /* 与 imageProducer 一致：手改列标记、拆分来源随行流动（写回真身后不能在下游丢失）*/
        ...Array.isArray(r2?.touched) && r2.touched.length ? { touched: r2.touched } : {},
        ...r2?.splitOf ? { splitOf: r2.splitOf } : {}
      }
    });
  });
  const path = String(biz?.attachment?.path ?? "");
  out.push({
    fromNodeId: node.id,
    fromPort: "parts",
    sourceKind: "dxf",
    identity: sha,
    /* ★ 2026-11-26 几何随行身份走（见 dxfPartsByRowOf）；此刻 out 里只有 ① 的行源 */
    payload: {
      sha256: sha,
      path,
      /* ★ 2026-11-27 文件名随行：下游要几何时自己触发解析（use-dxf-parts.ensureDxfParts）*/
      fileName: String(biz?.attachment?.fileName ?? ""),
      parts: dxfPartsByRowOf(node, out, path ? cachedDxfParts(path) : [], !!path && dxfPartsFailed(path))
    }
  });
  return out;
};
function dxfPartsByRowOf(node, rowSources, parts, failed2) {
  const index = businessOf(node)?.dxf;
  const cardName = String(node.title ?? "").trim() || "DXF \u56FE\u7EB8";
  if (parts === null) {
    if (failed2) return [];
    const out = [];
    rowSources.forEach((row, i) => {
      if (typeof index?.partIds?.[i] !== "number") return;
      const digest = index.pieceDigests?.[i];
      out.push({ rid: row.identity, label: dxfPieceLabelOf("", cardName, i), points: null, ...digest ? { digest } : {} });
    });
    return out;
  }
  if (!parts.length) return [];
  const rids = rowSources.map((row) => row.identity);
  const key = JSON.stringify([cardName, rids, index?.partIds ?? [], index?.pieceKeys ?? []]);
  const hit = dxfLinkCache.get(parts);
  if (hit?.key === key) return hit.value;
  const byId = new Map(parts.map((p) => [p.id, p]));
  const value = [];
  rids.forEach((rid, i) => {
    const id = partIdAtIndex(index, parts, i);
    const part = id === null ? void 0 : byId.get(id);
    if (!part) return;
    value.push({ rid, pieceName: part.pieceName, label: dxfPieceLabelOf(part.pieceName, cardName, i), points: part.points });
  });
  dxfLinkCache.set(parts, { key, value });
  return value;
}
var dxfLinkCache = /* @__PURE__ */ new WeakMap();
var contourProducer = (node) => {
  const biz = businessOf(node);
  const frames = biz?.contour?.frames ?? [];
  const out = [];
  for (const frame of frames) {
    const path = String(frame?.source?.path ?? "").trim();
    const synthetic = Boolean(frame?.source?.synthetic);
    const contours2 = frame?.contours;
    if (!path && !synthetic || !Array.isArray(contours2) || contours2.length === 0) continue;
    out.push({
      fromNodeId: node.id,
      fromPort: "contours",
      sourceKind: "parts",
      identity: String(frame?.id ?? path),
      payload: {
        path,
        imageWidth: Number(frame?.imageWidth) || 0,
        imageHeight: Number(frame?.imageHeight) || 0,
        /* ★ GB-16 本图手动校准（mm/px；0 = 没校准 → 下游按行尺寸定比例）*/
        mmPerPx: Number(frame?.calibration?.mmPerPx) || 0,
        contours: contours2
      }
    });
  }
  return out;
};
var rowsProducer = (node, ctx) => {
  const cards = tableConfigOf(node).rowCards;
  const parts = rowPartsOf(cards);
  return cards.map((card) => ({
    fromNodeId: node.id,
    /*
     * ★ 2026-11-24 真身 = 沿行卡 src 一路追到的**非表格**节点（图片 / DXF / 变换），
     *   自有行（人工/导入/复制，src 指向自己或没有 src）真身就是本表。
     *   只看一跳不够：用料表的派生行 src 指向的是**核对表**（derivers/sheet.ts:109/122），
     *   图片 → 核对表 → 用料表 → 轮廓 时一跳得到的是核对表，配不上帧。
     *   以前不带真身，下游只能"取第一个来源"猜一行属于哪张图，多图多表必然丢行
     *   （2026-11-24 KS1315：两张核对表 12 行，轮廓卡只拿到 5 行）。
     */
    ownerNodeId: rowOwnerOf(node, card, ctx?.nodes),
    fromPort: "rows",
    sourceKind: "rows",
    identity: String(card.rid ?? ""),
    payload: {
      rid: String(card.rid ?? ""),
      c: card.c.slice(),
      ...card.box ? { box: card.box } : {},
      /* ★ 2026-11-24 拆分来源 + 零件身份（下游：用料表派生换号、轮廓合件配对、排版找几何）*/
      ...card.splitOf ? { splitOf: card.splitOf } : {},
      ...partFieldsOf(card.rid, parts.get(card.rid))
    }
  }));
};
function partFieldsOf(rid, info) {
  if (!info) return {};
  const borrowed = info.boxBorrowed ? { boxBorrowed: true } : {};
  if (!info.partKey || info.partKey === rid) return borrowed;
  return { partKey: info.partKey, ...info.inferred ? { partInferred: true } : {}, ...borrowed };
}
var ROW_OWNER_MAX_HOPS = 8;
function rowOwnerOf(node, card, nodes) {
  let curId = node.id;
  let cur = card;
  for (let hop = 0; hop < ROW_OWNER_MAX_HOPS && cur; hop++) {
    const src = cur.src;
    if (!src?.nodeId || src.nodeId === curId) return curId;
    const up = nodes?.find((n) => n.id === src.nodeId);
    const upType = up ? nodeTypeOf(up) : "";
    if (!up || upType !== "review" && upType !== "sheet") return src.nodeId;
    const rowId = rowIdOf(src);
    curId = up.id;
    cur = rowId ? tableConfigOf(up).rowCards.find((c) => String(c.rid ?? "") === rowId) : void 0;
  }
  return curId;
}
var nestingProducer = (node, ctx) => {
  if (!ctx) return [];
  const layout = businessOf(node)?.layout;
  const out = [];
  const pushIssue = (category, name, desc, code, reason) => {
    out.push({
      fromNodeId: node.id,
      fromPort: "usage",
      sourceKind: "layoutUtil",
      identity: utilIdentityKey(category, name, desc),
      payload: {
        category,
        ...name ? { name } : {},
        ...desc ? { desc } : {},
        issue: { code, reason }
      }
    });
  };
  const wood = layout?.wood;
  const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
  const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
  const model = layoutModelFromSources(
    sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS),
    sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, ["parts"]),
    layout
  );
  const woodPicked = model.woodGroups;
  for (const woodCategory of [...new Set(woodPicked.map((g) => g.category))]) {
    const woodRows = woodPlanRowsOf(woodPicked.filter((g) => g.category === woodCategory));
    if (!woodRows.length) continue;
    for (const r2 of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
      const name = String(r2.name ?? "").trim();
      if (!(r2.utilization > 0)) {
        pushIssue(woodCategory, name, String(r2.desc ?? "").trim(), "notComputable", "\u51C0\u7528\u91CF\u6216\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u957F\u3001\u6570\u91CF\u4E3A 0 \u6216\u6CA1\u6392\u51FA\u6599\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387");
        continue;
      }
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
        sourceKind: "layoutUtil",
        /* 身份 = 类别+名称+描述（用户 2026-11-12 定稿，与分桶键同一把尺子）。
           一维的 desc = 组键 = 备注解析出的物料描述（woodGroupKey 同源）。 */
        identity: utilIdentityKey(woodCategory, name, String(r2.desc ?? "")),
        payload: {
          category: woodCategory,
          ...name ? { name } : {},
          ...String(r2.desc ?? "").trim() ? { desc: String(r2.desc).trim() } : {},
          util: r2.utilization,
          /*
           * 排版用量（条）= 总根数 ÷ 套数 —— 利用率就是用它反推的（上面那行
           * solveUtilization 的第二个参数），用户 2026-11-12 要求把它一起带出来显示，
           * 这样下游能看到"这个百分比是从多少用量算的"，不只是一个孤立的数。
           */
          usage: r2.layoutQtyPerSet,
          usageUnit: "\u6761",
          usageFormula: `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r2.stocks.length} \u6839 \xF7 \u5957\u6570 ${sets} = ${r2.layoutQtyPerSet.toFixed(4)} \u6761`
        }
      });
    }
  }
  const results = layout?.results ?? {};
  const bucketKeys = Object.keys(results);
  if (bucketKeys.length) {
    for (const rawKey of bucketKeys) {
      const result = results[rawKey];
      if (!result) continue;
      const category = String(result.category ?? rawKey).trim();
      const bName = String(result.name ?? "").trim();
      const bDesc = String(result.desc ?? "").trim();
      const group = model.groups.find((g) => g.key === rawKey) ?? null;
      const bp = bucketParamsOf(layout, group);
      const freshness = resultFreshnessOf(result, { params: bp.params, containers: bp.containers, group });
      if (freshness.state === "checking") {
        pushIssue(category, bName, bDesc, "checking", `${freshness.reason}\uFF1B\u6838\u5BF9\u5B8C\u518D\u7ED9\u5229\u7528\u7387\u5EFA\u8BAE`);
        continue;
      }
      if (freshness.state === "stale" || !group) {
        pushIssue(category, bName, bDesc, "stale", `${staleText(freshness)}\u3002\u65E7\u6392\u7248\u56FE\u4FDD\u7559\uFF1B\u91CD\u6392\u540E\u624D\u4F1A\u53CD\u5199\u5229\u7528\u7387`);
        continue;
      }
      const sent = new Set((result.selectedRids ?? []).map(String));
      const rowsOfBucket = group.rows.filter((r2) => sent.has(r2.rid));
      const kind = group.kind;
      const spec = group.spec;
      const hideVersion = spec.method === "hide" ? spec.version : 0;
      const bucketPlates = Array.isArray(result.costproPlates) ? result.costproPlates : [];
      const usage = layoutUsageOf({
        category,
        kind,
        mode: result.mode === "strip" ? "strip" : "sheets",
        stripUsedMm: Number(result.stripWidth) || 0,
        /*
         * ★ 2026-11-15 架构定稿：板长**只读结果自带**的 costproPlateL（后端返回）。
         *   原来写 `materialLengthMm || result.costproPlateL` —— 把界面当前值放第一位，
         *   于是改了板材规格没重排，反写利用率跟着飘
         *   （实测：同一份结果，界面板长 2440→1220，利用率从 69.76% 变 34.88%）。
         *   缺这个字段就是缺，**不回退界面值**（下面用 ok=false 明确拒绝）。
         */
        plateL: Number(result.costproPlateL) || 0,
        sheets: Number(result.sheets) || Number(result.costproSheets) || bucketPlates.length,
        plates: bucketPlates,
        hideVersion,
        /**
         * 套数 —— **只读结果自带**（后端回显的 `sets`），不再读界面 `params.sets`。
         *
         * 为什么必须除套数（用户 2026-11-13 指出的口径）：
         *   · 发请求时件数已乘套数（params.ts `qty * sets`）→ 后端结果是 **N 套总量**
         *   · layoutUsageOf 的约定是"三条最后都 ÷ 生产套数"（usage.ts:21）
         *   · 传 1 就等于没除 → 反推利用率 = 单套净用量 ÷ N套用量 → **偏小 N 倍**
         *
         * 为什么不能读界面值（2026-11-15 定稿）：
         *   读 `params.sets` 就是"用当前状态解释历史结果" —— 改了套数没重排，
         *   反写跟着飘。与板长、容器面积是同一个病根，一起关掉后门。
         *
         * 为什么只能由后端回显、不能反推：
         *   件数已经乘过了，后端看到 `qty=6` 时无法区分「6 件×1 套」与「2 件×3 套」，
         *   信息在请求侧就不可逆 —— 所以请求显式带 sets，结果原样回显。
         *   ⚠ 老结果没这个字段时按 1 处理，但**绝不回读界面值**（宁缺勿假）。
         */
        sets: Math.max(1, Math.trunc(Number(result.sets) || 0) || 1)
      });
      if (!usage.ok) {
        pushIssue(category, bName, bDesc, "usage", usage.reason);
        continue;
      }
      const solved = solveFromLedger(result.usageLedger, rowsOfBucket, usage.value);
      if (!solved.ok) {
        pushIssue(category, bName, bDesc, solved.code === "needsUtilInput" ? "needsUtilInput" : "notComputable", solved.reason);
        continue;
      }
      const ledgerSpec = result.usageLedger?.sheetSpec ?? null;
      const nestSpec = result.nestSpec ?? (ledgerSpec ? { mode: "sheets", widthMm: ledgerSpec.widthMm, lengthMm: ledgerSpec.lengthMm } : void 0);
      const specMismatch = (() => {
        if (!nestSpec) return void 0;
        const rows = rowsOfBucket.map((_, i) => i + 1);
        if (spec.method === "sheet" && nestSpec.mode === "sheets") {
          const sheet = [Number(nestSpec.widthMm) || 0, Number(nestSpec.lengthMm) || 0].sort((x, y) => x - y);
          const remark = [spec.widthMm, spec.lengthMm].sort((x, y) => x - y);
          if (!(sheet[0] > 0 && remark[0] > 0)) return void 0;
          if (Math.abs(sheet[0] - remark[0]) <= 0.5 && Math.abs(sheet[1] - remark[1]) <= 0.5) return void 0;
          return {
            rows,
            remark: `${spec.lengthMm}\xD7${spec.widthMm}`,
            sheet: `${nestSpec.lengthMm}\xD7${nestSpec.widthMm}`,
            bomRatio: sheet[0] * sheet[1] / (remark[0] * remark[1])
          };
        }
        if (spec.method === "roll" && nestSpec.mode === "strip") {
          const w = Number(nestSpec.widthMm) || 0;
          if (!(w > 0 && spec.widthMm > 0) || Math.abs(w - spec.widthMm) <= 0.5) return void 0;
          return { rows, remark: `\u95E8\u5E45 ${spec.widthMm}`, sheet: `\u95E8\u5E45 ${w}`, bomRatio: w / spec.widthMm };
        }
        return void 0;
      })();
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
        sourceKind: "layoutUtil",
        /*
         * 身份 = 类别 + 名称 + 描述（用户 2026-11-12 定稿）：
         * 二维一个桶一料，同类别同名称、板规格不同（描述不同）也是不同的桶，
         * 必须分开登记 —— 与分桶键同一把尺子。
         * payload 与身份一致（之前 payload 丢了 name/desc → 下游去重把不同桶顶掉、
         * 胶囊也显示不出是哪种料）。
         */
        identity: utilIdentityKey(category, bName, bDesc),
        payload: {
          category,
          ...bName ? { name: bName } : {},
          ...bDesc ? { desc: bDesc } : {},
          util: solved.util,
          /*
           * 排版用量（采购单位：张 / 米 / SF，随类别口径变）+ 它的算式。
           * 利用率就是 solveFromLedger 用它反推的，一起带给下游（用户 2026-11-12）。
           */
          usage: usage.value,
          usageUnit: usage.unit,
          ...specMismatch ? { specMismatch } : {},
          usageFormula: `${usage.formula}\uFF5C\u5206\u5B50 \u03A3base ${solved.baseSum.toFixed(4)}\uFF08${solved.rowCount} \u884C\uFF09` + (solved.specMissingRows ? `\uFF5C\u26A0 ${solved.specMissingRows} \u884C\u5907\u6CE8\u6CA1\u5199\u89C4\u683C\uFF0C\u6309\u7C7B\u522B\u9ED8\u8BA4\u503C\u7B97` : "")
        }
      });
    }
  }
  return out;
};
var groupProducer = (node, ctx) => {
  if (!ctx) return [];
  const members = groupOrderOf(ctx.nodes.filter((n) => n.groupId === node.id && n.kind !== "group"));
  const out = [];
  for (const member of members) {
    const produce2 = ctx.producers.get(nodeTypeOf(member));
    if (!produce2) continue;
    for (const source of produce2(member, ctx)) {
      out.push({
        ...source,
        /*
         * fromPort 用成员自己的真实出口（成员 producer 已填）。
         * 这里**不改**它 —— 组线没有自己的端口语义，硬塞一个会覆盖真实口，
         * 造成"折叠时 rows、还原后 table"那种不一致（S3 踩过）。
         */
        viaGroupId: node.id
      });
    }
  }
  return out;
};
var SOURCE_PRODUCERS = /* @__PURE__ */ new Map([
  ["product-image", imageProducer],
  ["template-image", imageProducer],
  ["dxf", dxfProducer],
  ["review", rowsProducer],
  ["sheet", rowsProducer],
  ["contour", contourProducer],
  /* 排版：产出每类物料的利用率（用户 2026-11-10 定稿，接入变换）*/
  ["nesting", nestingProducer],
  /*
   * 变换：产出「变换后的用料表行」（用料表 → 变换 → BOM 的唯一通路）。
   * 用户 2026-11-11 定稿：变换只作用在用料表上，输出仍是用料表 → BOM 调引擎。
   */
  ["transform", transformProducer],
  /* ★ 2026-11-17：组 —— 产出成员源合集（唯一存在组的地方，见 groupProducer 注释）*/
  ["group", groupProducer]
]);

// src/app/editor/business/flow/queries.ts
function sourcesAtPortOf(nodes, connections, nodeId, portId) {
  return sourcesAtPort(nodes, connections, nodeId, SOURCE_PRODUCERS, portId);
}
function sourcesAtPortsOf(nodes, connections, nodeId, portIds) {
  return sourcesAtPorts(nodes, connections, nodeId, SOURCE_PRODUCERS, portIds);
}
function layoutModelOf(nodes, connections, nodeId) {
  const rowSources = sourcesAtPortsOf(nodes, connections, nodeId, LAYOUT_ROW_PORTS);
  const geoSources = sourcesAtPortOf(nodes, connections, nodeId, "parts");
  const self2 = nodes.find((n) => n.id === nodeId);
  return layoutModelFromSources(rowSources, geoSources, businessOf(self2 ?? {})?.layout);
}

// src/app/editor/business/layout/mergeOutcome.ts
function mergeOutcomeStats(final, best) {
  if (!best) return final;
  const out = { ...final };
  const finalUtil = Number(final.nestSummary?.utilization) || 0;
  if (finalUtil <= 0 && Number(best.nestSummary?.utilization) > 0) {
    out.nestSummary = best.nestSummary;
  }
  const finalPlates = Array.isArray(final.costproPlates) ? final.costproPlates : [];
  const finalHasUtil = finalPlates.some((p) => Number(p?.utilization) > 0);
  if (!finalHasUtil) {
    const bestPlates = Array.isArray(best.costproPlates) ? best.costproPlates : [];
    if (bestPlates.some((p) => Number(p?.utilization) > 0)) out.costproPlates = bestPlates;
  }
  if (out.costproStripWidth === void 0 && best.costproStripWidth !== void 0) {
    out.costproStripWidth = best.costproStripWidth;
  }
  return out;
}

// src/app/editor/business/layout/types.ts
function runKeyOf(nodeId, bucketKey) {
  return `${nodeId}${bucketKey}`;
}
function isPersistableOutcome(o) {
  return !!(o && (o.mode === "sheets" || o.mode === "strip") && Number(o.sheets) > 0 && Array.isArray(o.placements) && o.placements.length > 0 && Array.isArray(o.costproPlates) && o.costproPlates.length > 0);
}

// src/app/editor/business/layout/overlaps.ts
var import_polygon_clipping2 = __toESM(require_polygon_clipping_cjs(), 1);
function toWorldRing(points, xMm, yMm, angleDeg) {
  const rad = angleDeg * Math.PI / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return points.map(([x, y]) => [x * c - y * s + xMm, x * s + y * c + yMm]);
}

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
  const num3 = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : void 0;
  };
  return {
    index: num3(st.index) ?? i + 1,
    name: st.name ? String(st.name) : void 0,
    items: num3(st.partCount) ?? 0,
    utilization: num3(st.utilization),
    fillDensity: num3(st.fillDensity),
    nestLengthMm: num3(st.nestLengthMm),
    partAreaMm2: num3(st.partAreaMm2),
    sheetAreaMm2: num3(st.sheetAreaMm2),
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
    ...num3(st.nestOrder) != null ? { nestOrder: num3(st.nestOrder) } : {}
  };
}
function toPlateStats(list) {
  return list.map((st, i) => plateStatOf(st, i));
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
    const r2 = raw;
    if (r2.transformation && !r2.points) {
      const idx = Number(r2.item_id);
      const rid = ridByIndex[idx] ?? "";
      if (!rid) continue;
      const t = r2.transformation;
      out.push({
        rid,
        copyIndex: 0,
        xMm: Number(t.translation?.[0] ?? 0) || 0,
        yMm: Number(t.translation?.[1] ?? 0) || 0,
        angleDeg: Number(t.rotation ?? 0) || 0,
        ...t.reflected === true ? { reflected: true } : {},
        bin: binOfRaw(r2, bin)
      });
      continue;
    }
    const one = placementOf(r2, ridByIndex, 0, bin);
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
  const num3 = (v) => {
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
        const official = num3(bin.nestLengthMm);
        if (official != null && official > 0) return Math.round(official * 100) / 100;
        return Math.round(((rawByBin.get(i) ?? 0) + edge) * 100) / 100;
      })()
    };
  });
}
function normalizePreview(record, ctx, ridByIndex) {
  const solution = record.solution;
  if (!solution) return null;
  const layoutsRaw = solution.layouts;
  const isSheets = Array.isArray(layoutsRaw);
  const raw = [];
  const rawItemsWithBin = [];
  const pushRawItems = (items, binIdx) => {
    for (const it of items) {
      if (it && typeof it === "object") {
        rawItemsWithBin.push({ ...it, sheetIndex: binIdx });
      }
    }
  };
  if (isSheets) {
    layoutsRaw.forEach((layout, binIdx) => {
      const items = layout && Array.isArray(layout.placed_items) ? layout.placed_items : [];
      raw.push(...collectRaw(items, ridByIndex, binIdx));
      pushRawItems(items, binIdx);
    });
  } else {
    const items = Array.isArray(solution.layout?.placed_items) ? solution.layout.placed_items : [];
    raw.push(...collectRaw(items, ridByIndex, 0));
    pushRawItems(items, 0);
  }
  if (!raw.length) return null;
  const withCopy = assignCopyIndex(raw);
  const stripWidthRaw = Number(solution.strip_width ?? 0) || 0;
  const sheetCount = isSheets ? Math.max(1, layoutsRaw.length) : 1;
  const stats = Array.isArray(record.nestStats) && record.nestStats.length ? toPlateStats(record.nestStats) : null;
  const strip = buildVirtualStrip(
    withCopy,
    ctx.mode,
    ctx.plateL,
    ctx.plateW,
    ctx.edge,
    sheetCount,
    ctx.perContainerW,
    ctx.offsets,
    stats?.map((s) => s.nestOrder)
  );
  return {
    sequence: Number(record.sequence ?? 0),
    mode: ctx.mode,
    placements: strip.placements,
    /* plates = **画几个框**（条带 1 个、板材 N 个）*/
    plates: strip.plates.map((p) => ({ index: p.index, x: p.x, w: p.w, h: p.h })),
    /* sheets = **实际用了几张板**（条带按总长切分算）*/
    sheets: sheetCount,
    /* 条带总长（后端口径）；板材模式下它是单板宽 */
    stripWidth: stripWidthRaw || strip.width,
    stripHeight: strip.height,
    /*
     * 逐板统计：**只有 candidate 帧有**（后端 :759），live 帧没有（:703-709）。
     * 没有就不带这个字段 —— 呈现层据此不画 Nest 行（绝不显示 0.00%）。
     * ⚠ isLast 后端不产（nestStats.js:104-123）→ 这里**不猜**，留空。
     */
    ...stats ? { stats } : {},
    /*
     * ★ 2026-11-15：候选帧**也**产出逐板元数据，与最终帧同一实现（buildPlateMetas）。
     *
     * 为什么非加不可：`stopNesting` 会把候选帧当完整结果落库（服务的 best 存的就是它）。
     *   原来这里没有 costproPlates → 落库后该字段被覆盖成空 → 反写利用率消失/算错。
     *   数据本来就是齐的（候选帧有 nestStats + placements + edge），只是以前没组装。
     */
    costproPlates: buildPlateMetas(
      Array.isArray(record.nestStats) ? record.nestStats : [],
      rawItemsWithBin,
      ctx.edge,
      strip.plates.length,
      strip.placements,
      { ridByIndex, partPoints: ctx.partPoints }
    ),
    /*
     * ★ live 帧带**重叠计算的输入**（每个实例的世界多边形），照 geometry/live.ts + Workspace.tsx:536：
     *   live = 过程快照、非可行解，零件可能互相压着（sparrowNativeService.js:13-14）；
     *   candidate / 最终结果是可行解，不重叠 → 不带这个字段。
     *   ★ GB-16 P6：两两求交 O(n²) 不在这里（流解析在主线程、且被节流丢掉的帧也会解析）——
     *     由呈现层 useLiveOverlaps 放进 Worker、只算真正显示的最新一帧。
     */
    ...record.type === "live" && ctx.partPoints ? {
      overlapInput: strip.placements.flatMap((pl) => {
        const idx = ridByIndex.indexOf(pl.rid);
        const pts = idx >= 0 ? ctx.partPoints[idx] : void 0;
        if (!pts || pts.length < 3) return [];
        return [
          {
            key: `${pl.rid}:${pl.copyIndex}`,
            outer: toWorldRing(pts, pl.xMm, pl.yMm, pl.angleDeg)
          }
        ];
      })
    } : {}
  };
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

// src/app/editor/business/layout/client.ts
function createRecordHandler(request, ridByIndex, callbacks) {
  const ctx = stripContextOf(request);
  const rids = [...ridByIndex];
  let reportedRunId = "";
  return (record) => {
    const kind = String(record.kind ?? "");
    if (!reportedRunId) {
      const rid = String(record.runId ?? record.result?.runId ?? "");
      if (rid) {
        reportedRunId = rid;
        callbacks.onRunId?.(rid);
      }
    }
    if (kind === "error") {
      callbacks.onError(String(record.message ?? "\u6392\u6837\u5931\u8D25"));
      return;
    }
    if (kind === "result") {
      const outcome = normalizeOutcome(record.result ?? {}, ctx, rids);
      if (outcome) callbacks.onResult(outcome);
      else callbacks.onError("\u6392\u6837\u8FD4\u56DE\u4E86\u7A7A\u7ED3\u679C\uFF08\u96F6\u4EF6\u53EF\u80FD\u5168\u90E8\u6CA1\u6392\u8FDB\u53BB\uFF09");
      return;
    }
    if (kind !== "event") return;
    if (record.type === "phase") {
      if (record.phase) callbacks.onPhase?.(String(record.phase));
      return;
    }
    if (record.type === "live" || record.type === "candidate") {
      const preview = normalizePreview(record, ctx, rids);
      if (preview) callbacks.onPreview?.(preview);
      if (record.type === "candidate") {
        const outcome = normalizeOutcome(resultLikeOfEvent(record), ctx, rids);
        if (outcome) callbacks.onCandidate?.(outcome, preview);
      }
    }
  };
}

// src/app/editor/business/layout/service.ts
function prepareRun(nodes, connections, nodeId, bucketKey) {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, error: "\u6392\u7248\u5361\u5DF2\u7ECF\u4E0D\u5728\u4E86" };
  const group = layoutModelOf(nodes, connections, nodeId).groups.find((g) => g.key === bucketKey) ?? null;
  if (!group) return { ok: false, error: "\u8FD9\u4E2A\u6876\u73B0\u5728\u6CA1\u6709\u96F6\u4EF6\u4E86\uFF08\u884C\u88AB\u5220\u3001\u6539\u4E86\u7C7B\u522B / \u540D\u79F0 / \u89C4\u683C\uFF0C\u6216\u88AB\u6392\u9664\uFF09" };
  const bp = bucketParamsOf(businessOf(node)?.layout, group);
  const built = buildNestingRequest({ params: bp.params, group, containers: bp.containers });
  if (!built.ok) return { ok: false, error: built.error };
  const req = built.request;
  const selectedRids = [...new Set(built.ridByIndex)];
  return {
    ok: true,
    run: {
      request: req,
      ridByIndex: built.ridByIndex,
      skipped: built.skipped,
      sent: ledgerRequestOf(group.rows, selectedRids),
      ...req.mode === "sheets" && !req.containers?.length && req.binLength > 0 && req.binWidth > 0 ? { sheetSpec: { lengthMm: req.binLength, widthMm: req.binWidth } } : {},
      meta: {
        category: group.category,
        name: group.name,
        desc: group.desc,
        inputFingerprint: nestFingerprintOf({ params: bp.params, containers: bp.containers, signature: built.signature, sentRids: selectedRids }),
        engine: bp.params.engine,
        ...req.containers?.length ? {} : { nestSpec: { mode: req.mode, widthMm: req.binWidth, lengthMm: req.binLength } },
        selectedRids
      }
    }
  };
}
function layoutResultOf(meta, outcome, at) {
  return {
    category: meta.category,
    ...meta.name ? { name: meta.name } : {},
    ...meta.desc ? { desc: meta.desc } : {},
    sheets: outcome.sheets,
    sets: outcome.sets,
    stripWidth: outcome.stripWidth,
    mode: outcome.mode,
    ...outcome.costproSheets !== void 0 ? { costproSheets: outcome.costproSheets } : {},
    ...outcome.costproPlateL !== void 0 ? { costproPlateL: outcome.costproPlateL } : {},
    ...outcome.costproPlateW !== void 0 ? { costproPlateW: outcome.costproPlateW } : {},
    ...outcome.costproGap !== void 0 ? { costproGap: outcome.costproGap } : {},
    ...outcome.costproStripLength !== void 0 ? { costproStripLength: outcome.costproStripLength } : {},
    ...outcome.costproPlates ? { costproPlates: outcome.costproPlates } : {},
    unplaced: outcome.unplaced,
    ...outcome.nestSummary ? { nestSummary: outcome.nestSummary } : {},
    ...outcome.costproStripWidth !== void 0 ? { costproStripWidth: outcome.costproStripWidth } : {},
    /* 不规则容器：逐容器外接框 + 越界件数（要显示"裁不出来"的警告）*/
    ...outcome.costproContainers ? { costproContainers: outcome.costproContainers } : {},
    ...outcome.costproSheetOffsets ? { costproSheetOffsets: outcome.costproSheetOffsets } : {},
    ...outcome.containerOverflow !== void 0 ? { containerOverflow: outcome.containerOverflow } : {},
    /* 数据层虚拟条带 mm 坐标（y 向上）；画布的世界坐标在 LayoutStage 里转 */
    placements: outcome.placements,
    elapsedMs: outcome.elapsedMs,
    at,
    inputFingerprint: meta.inputFingerprint,
    selectedRids: meta.selectedRids,
    ...meta.nestSpec ? { nestSpec: meta.nestSpec } : {},
    usageLedger: meta.usageLedger
  };
}
function withLayoutResult(node, bucketKey, result) {
  const layout = businessOf(node)?.layout ?? {};
  return withBusiness(node, { layout: { ...layout, results: { ...layout.results ?? {}, [bucketKey]: result } } });
}
var STATUS_RETRIES = 5;
function createLayoutService(deps) {
  const now = deps.now ?? Date.now;
  const pollMs = deps.pollMs ?? 3e3;
  let ui = {};
  const listeners2 = /* @__PURE__ */ new Set();
  const setUi = (key, next) => {
    const copy = { ...ui };
    if (next) copy[key] = next;
    else delete copy[key];
    ui = copy;
    for (const l of listeners2) l();
  };
  const patchRunning = (key, patch) => {
    const cur = ui[key];
    if (cur?.status === "running") setUi(key, { ...cur, ...patch });
  };
  const fail3 = (message) => ({ status: "error", message, at: now() });
  const notice = (message) => ({ status: "notice", message, at: now() });
  let pendingList = [];
  const savePending = () => deps.pending.save(pendingList);
  const addPending = (p) => {
    pendingList = [...pendingList.filter((x) => runKeyOf(x.nodeId, x.bucketKey) !== runKeyOf(p.nodeId, p.bucketKey)), p];
    savePending();
  };
  const dropPending = (key) => {
    const next = pendingList.filter((x) => runKeyOf(x.nodeId, x.bucketKey) !== key);
    if (next.length !== pendingList.length) {
      pendingList = next;
      savePending();
    }
  };
  const commit = (nodeId, bucketKey, meta, outcome, skipped = []) => {
    if (!isPersistableOutcome(outcome)) {
      return fail3("\u8FD9\u6B21\u6392\u7248\u53EA\u6709\u8FC7\u7A0B\u89E3\uFF08\u7F3A\u9010\u677F\u7EDF\u8BA1\uFF09\uFF0C\u5DF2\u8DF3\u8FC7\u4FDD\u5B58\uFF1B\u753B\u9762\u4E0A\u4ECD\u662F\u4E0A\u4E00\u6B21\u4FDD\u5B58\u7684\u5B8C\u6574\u7ED3\u679C\u3002\u8BF7\u8BA9\u5B83\u8DD1\u5B8C\u6216\u70B9\u300C\u6700\u4F73\u6548\u679C\u300D\u540E\u518D\u505C\u6B62\u3002");
    }
    const result = layoutResultOf(meta, outcome, now());
    deps.patchNodes((prev) => prev.map((n) => n.id === nodeId ? withLayoutResult(n, bucketKey, result) : n));
    if (!skipped.length) return null;
    return notice(`\u5DF2\u6392\u5B8C\uFF1B${skipped.length} \u4E2A\u96F6\u4EF6\u8F6E\u5ED3\u65E0\u6CD5\u9001\u6392\uFF0C\u6CA1\u53C2\u4E0E\u672C\u6B21\u6392\u7248\uFF1A${skippedPartsText(skipped)}`);
  };
  let queue = [];
  let active = null;
  let tokenSeq = 0;
  const recovering = /* @__PURE__ */ new Map();
  const busy = (key) => active?.key === key || recovering.has(key) || queue.some((q) => q.key === key);
  const pump = () => {
    if (active || recovering.size) return;
    const item = queue.shift();
    if (item) void runItem(item);
  };
  const finishActive = (key, state) => {
    dropPending(key);
    active = null;
    setUi(key, state);
    pump();
  };
  async function runItem(item) {
    const prepared = prepareRun(deps.getNodes(), deps.getConnections(), item.nodeId, item.bucketKey);
    if (!prepared.ok) {
      setUi(item.key, fail3(prepared.error));
      pump();
      return;
    }
    const { request, ridByIndex, sent, sheetSpec, skipped, meta: base } = prepared.run;
    const token = ++tokenSeq;
    const me = { ...item, token, engine: base.engine, run: null, runId: "", best: null, meta: null, skipped };
    active = me;
    const isMine = () => active?.token === token;
    const startedAt = now();
    setUi(item.key, { status: "running", phase: "\u51C6\u5907\u4E2D", preview: null, startedAt, engine: base.engine });
    let usageLedger;
    try {
      usageLedger = buildLedger(sent, await deps.transport.ledger(sent, sheetSpec ? { sheetSpec } : {}));
    } catch (e) {
      usageLedger = { v: 3, sheetSpec: null, rows: {}, error: e instanceof Error ? e.message : String(e) };
    }
    if (!isMine()) return;
    const meta = { ...base, usageLedger };
    me.meta = meta;
    me.run = deps.transport.stream(request, ridByIndex, {
      onRunId: (runId) => {
        if (!isMine()) return;
        me.runId = runId;
        addPending({ nodeId: item.nodeId, bucketKey: item.bucketKey, runId, startedAt, meta, request, ridByIndex });
      },
      onPhase: (phase) => isMine() && patchRunning(item.key, { phase }),
      onPreview: (preview) => isMine() && patchRunning(item.key, { preview }),
      onCandidate: (outcome, preview) => {
        if (!isMine()) return;
        me.best = outcome;
        if (preview) patchRunning(item.key, { best: preview });
      },
      onResult: (outcome) => {
        if (!isMine()) return;
        finishActive(item.key, commit(item.nodeId, item.bucketKey, meta, mergeOutcomeStats(outcome, me.best), skipped));
      },
      onError: (message) => {
        if (isMine()) finishActive(item.key, fail3(message));
      }
    });
  }
  const endRecover = (key, state) => {
    const r2 = recovering.get(key);
    if (r2?.timer) clearTimeout(r2.timer);
    recovering.delete(key);
    dropPending(key);
    setUi(key, state);
    pump();
  };
  async function poll(key) {
    const r2 = recovering.get(key);
    if (!r2) return;
    r2.timer = null;
    const p = r2.pending;
    let st;
    try {
      st = await deps.transport.status(p.runId);
    } catch (e) {
      if (recovering.get(key) !== r2) return;
      r2.misses += 1;
      if (r2.misses >= STATUS_RETRIES) {
        endRecover(key, fail3(`\u67E5\u4E0D\u5230\u5237\u65B0\u524D\u90A3\u6B21\u6392\u6837\u7684\u72B6\u6001\uFF08${e instanceof Error ? e.message : String(e)}\uFF09\uFF0C\u8BF7\u91CD\u6392`));
      } else r2.timer = setTimeout(() => void poll(key), pollMs);
      return;
    }
    if (recovering.get(key) !== r2) return;
    r2.misses = 0;
    if (st.state === "running") {
      r2.timer = setTimeout(() => void poll(key), pollMs);
      return;
    }
    if (st.state === "unknown") {
      endRecover(key, fail3("\u4E0A\u6B21\u6392\u6837\u88AB\u4E2D\u65AD\uFF08\u540E\u7AEF\u5DF2\u7ECF\u6CA1\u6709\u8FD9\u6B21\u8FD0\u884C\uFF0C\u53EF\u80FD\u91CD\u542F\u8FC7\u6216\u8D85\u8FC7 30 \u5206\u949F\uFF09\uFF0C\u65E7\u7ED3\u679C\u8FD8\u5728\uFF0C\u8BF7\u91CD\u6392"));
      return;
    }
    if (st.state === "error" || r2.discarded) {
      endRecover(key, r2.discarded ? notice("\u5DF2\u653E\u5F03\u5237\u65B0\u524D\u5F00\u59CB\u7684\u90A3\u6B21\u6392\u6837\uFF0C\u4FDD\u7559\u4E0A\u4E00\u6B21\u7684\u7ED3\u679C") : fail3(`\u5237\u65B0\u524D\u90A3\u6B21\u6392\u6837\u5931\u8D25\uFF1A${st.state === "error" ? st.message : ""}`));
      return;
    }
    let best = null;
    let outcome = null;
    let error = "";
    const handle = createRecordHandler(p.request, p.ridByIndex, {
      onCandidate: (o) => best = o,
      onResult: (o) => outcome = o,
      onError: (m) => error = m
    });
    for (const rec of st.records) handle(rec);
    if (outcome) endRecover(key, commit(p.nodeId, p.bucketKey, p.meta, mergeOutcomeStats(outcome, best)));
    else endRecover(key, fail3(`\u5237\u65B0\u524D\u90A3\u6B21\u6392\u6837\u6CA1\u6709\u62FF\u56DE\u7ED3\u679C\uFF1A${error || "\u540E\u7AEF\u6CA1\u6709\u767B\u8BB0\u6700\u7EC8\u7ED3\u679C"}`));
  }
  return {
    /** 订阅运行态（EditorStage 用 useSyncExternalStore）*/
    subscribe(listener) {
      listeners2.add(listener);
      return () => listeners2.delete(listener);
    },
    snapshot() {
      return ui;
    },
    /** 排队（单桶「开始排版」= 一个桶的队列；「全部排」= 多个）。已在排 / 排队的桶跳过 */
    enqueue(nodeId, bucketKeys) {
      let added = 0;
      for (const bucketKey of bucketKeys) {
        const key = runKeyOf(nodeId, bucketKey);
        if (busy(key)) continue;
        queue.push({ nodeId, bucketKey, key });
        setUi(key, { status: "queued", queuedAt: now() });
        added += 1;
      }
      pump();
      return { added, skipped: bucketKeys.length - added };
    },
    /**
     * 停止 / 放弃。
     *   · 排队中 → 出队
     *   · sparrow keepBest → 采纳截至当前的最优可行解（仍过落库守卫）、通知后端停
     *   · NestFab 只能 discard（官方一次性求解，停 = 没有结果）→ 杀进程、结果作废、旧结果保留
     *   · 刷新后接管的：discard 直接作废；sparrow keepBest → 让后端停、接着等它返回最优解
     */
    cancel(nodeId, bucketKey, mode) {
      const key = runKeyOf(nodeId, bucketKey);
      const qi = queue.findIndex((q) => q.key === key);
      if (qi >= 0) {
        queue = queue.filter((_, i) => i !== qi);
        setUi(key, null);
        return { ok: true };
      }
      const rec = recovering.get(key);
      if (rec) {
        const engine = rec.pending.meta.engine;
        if (mode === "keepBest" && engine === "nestfab") return { ok: false, reason: "NestFab \u4E2D\u9014\u505C\u6B62\u5C31\u6CA1\u6709\u7ED3\u679C\uFF0C\u53EA\u80FD\u300C\u653E\u5F03\u672C\u6B21\u300D" };
        deps.transport.stop(rec.pending.runId);
        if (mode === "discard") {
          rec.discarded = true;
          endRecover(key, notice("\u5DF2\u653E\u5F03\u5237\u65B0\u524D\u5F00\u59CB\u7684\u90A3\u6B21\u6392\u6837\uFF0C\u4FDD\u7559\u4E0A\u4E00\u6B21\u7684\u7ED3\u679C"));
        } else patchRunning(key, { phase: "\u505C\u6B62\u4E2D\uFF0C\u7B49\u540E\u7AEF\u4EA4\u56DE\u6700\u4F18\u89E3" });
        return { ok: true };
      }
      const a = active;
      if (!a || a.key !== key) return { ok: false, reason: "\u8FD9\u4E2A\u6876\u6CA1\u6709\u5728\u6392" };
      if (mode === "keepBest" && a.engine === "nestfab") {
        return { ok: false, reason: "NestFab \u662F\u4E00\u6B21\u6027\u6C42\u89E3\uFF0C\u4E2D\u9014\u505C\u6B62\u4F1A\u4E22\u6389\u672C\u6B21\u7ED3\u679C\uFF1B\u8981\u4E48\u7B49\u5B83\u6392\u5B8C\uFF0C\u8981\u4E48\u300C\u653E\u5F03\u672C\u6B21\u300D" };
      }
      if (a.runId) deps.transport.stop(a.runId);
      a.run?.abort();
      const state = mode === "discard" ? notice("\u5DF2\u653E\u5F03\u672C\u6B21\u6392\u6837\uFF0C\u4FDD\u7559\u4E0A\u4E00\u6B21\u7684\u7ED3\u679C") : a.best && a.meta ? commit(a.nodeId, a.bucketKey, a.meta, a.best, a.skipped) : null;
      finishActive(key, state);
      return { ok: true };
    },
    /** 「最佳效果」⇄「实时」只切显示（不落库、不停求解）*/
    toggleFrozen(nodeId, bucketKey) {
      const key = runKeyOf(nodeId, bucketKey);
      const cur = ui[key];
      if (cur?.status === "running") setUi(key, { ...cur, frozen: !cur.frozen });
    },
    /** 用户关掉一条提示 / 失败原因 */
    clearNotice(nodeId, bucketKey) {
      const key = runKeyOf(nodeId, bucketKey);
      const cur = ui[key];
      if (cur?.status === "error" || cur?.status === "notice") setUi(key, null);
    },
    /** 刷新 / 重新进入画布后：把本画布还没收尾的运行接回来 */
    recover() {
      pendingList = deps.pending.load();
      for (const p of pendingList) {
        const key = runKeyOf(p.nodeId, p.bucketKey);
        if (recovering.has(key) || active?.key === key) continue;
        recovering.set(key, { pending: p, timer: null, misses: 0, discarded: false });
        setUi(key, { status: "running", phase: "\u63A5\u7BA1\u5237\u65B0\u524D\u7684\u6392\u6837\u2026", preview: null, startedAt: p.startedAt, engine: p.meta.engine, recovered: true });
        void poll(key);
      }
    },
    /** 卡被删：它的排队、在跑、接管全部作废（后端也停），不留待接管记录 */
    cancelNode(nodeId) {
      queue = queue.filter((q) => {
        if (q.nodeId !== nodeId) return true;
        setUi(q.key, null);
        return false;
      });
      for (const [key, r2] of [...recovering]) {
        if (r2.pending.nodeId !== nodeId) continue;
        deps.transport.stop(r2.pending.runId);
        endRecover(key, null);
      }
      const a = active;
      if (a && a.nodeId === nodeId) {
        if (a.runId) deps.transport.stop(a.runId);
        a.run?.abort();
        finishActive(a.key, null);
      }
    },
    /**
     * 离开画布 / 卸载：断开前端流、清空队列，但**不停后端、不删待接管记录** ——
     *   回到这张画布时 recover() 会把结果取回来（后端登记保留 30 分钟）。
     */
    dispose() {
      queue = [];
      active?.run?.abort();
      active = null;
      for (const r2 of recovering.values()) if (r2.timer) clearTimeout(r2.timer);
      recovering.clear();
      ui = {};
      for (const l of listeners2) l();
    }
  };
}

// src/app/editor/nodes/table/tableOps.ts
function writeCards(node, columns, cards, patch = {}) {
  const pp = node.params?.protocolParams ?? {};
  const table = pp.table ?? {};
  const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table;
  void _legacyRows;
  void _legacyRids;
  const data = { ...node.data ?? {} };
  delete data.rows;
  delete data.columns;
  return {
    ...node,
    params: {
      ...node.params ?? {},
      protocolParams: {
        ...pp,
        table: { ...tableRest, kind: "table", version: 1, columns, rowCards: cards, ...patch }
      }
    },
    data
  };
}
function setRowCards(node, cards) {
  const cfg = tableConfigOf(node);
  return writeCards(
    node,
    cfg.columns,
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/migrate.ts
function hasLegacy(params) {
  return LEGACY_BUSINESS_KEYS.some((k) => k in params);
}
function rawBusiness(params) {
  const biz = params.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  return biz;
}
function hasRole(biz) {
  return !!biz && typeof biz.role === "string" && biz.role.length > 0;
}
function migrateLegacyBusiness(nodes) {
  let changed = false;
  const next = nodes.map((node) => {
    const params = node.params ?? {};
    const legacy = hasLegacy(params);
    const existing = rawBusiness(params);
    const roleOfType = businessRoleOfType(node.nodeType);
    const needRole = !!roleOfType && !hasRole(existing);
    if (!legacy && !needRole) return node;
    const migrated = { ...existing ?? {} };
    if (!hasRole(existing)) {
      migrated.role = params.businessRole || roleOfType;
    }
    if (!migrated.attachment && params.businessAttachment) {
      migrated.attachment = params.businessAttachment;
    }
    if (!migrated.dxf && params.businessDxf) {
      migrated.dxf = params.businessDxf;
    }
    const cleanParams = { ...params, business: migrated };
    for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];
    changed = true;
    return { ...node, params: cleanParams };
  });
  return changed ? next : null;
}
function migrateContourFrames(nodes) {
  let changed = false;
  const next = nodes.map((node) => {
    const params = node.params ?? {};
    const biz = params.business;
    const contour = biz?.contour;
    if (!contour || Array.isArray(contour.frames)) return node;
    const legacySource = contour.source;
    const legacyPath = String(legacySource?.path ?? contour.sourceKey ?? "").trim();
    const legacyContours = Array.isArray(contour.contours) ? contour.contours : [];
    if (!legacyPath && !legacyContours.length) {
      changed = true;
      const cleaned = { ...contour, frames: [], framesKey: "" };
      delete cleaned.source;
      delete cleaned.sourceKey;
      delete cleaned.contours;
      delete cleaned.imageWidth;
      delete cleaned.imageHeight;
      delete cleaned.status;
      delete cleaned.error;
      delete cleaned.bindSummary;
      delete cleaned.alignSummary;
      return { ...node, params: { ...params, business: { ...biz, contour: cleaned } } };
    }
    const frameId = frameIdOf({
      nodeId: String(legacySource?.nodeId ?? "") || "legacy",
      path: legacyPath,
      mimeType: String(legacySource?.mimeType || "image/png")
    });
    const frame = {
      id: frameId,
      source: {
        nodeId: String(legacySource?.nodeId ?? ""),
        path: legacyPath,
        mimeType: String(legacySource?.mimeType || "image/png")
      },
      imageWidth: Number(contour.imageWidth ?? 0),
      imageHeight: Number(contour.imageHeight ?? 0),
      contours: legacyContours,
      status: String(contour.status ?? "idle"),
      ...contour.error ? { error: String(contour.error) } : {},
      bindSummary: contour.bindSummary ?? null,
      alignSummary: contour.alignSummary ?? null
    };
    const migrated = {
      ...contour,
      frames: [frame],
      framesKey: legacyPath,
      activeFrameId: frameId
    };
    delete migrated.source;
    delete migrated.sourceKey;
    delete migrated.contours;
    delete migrated.imageWidth;
    delete migrated.imageHeight;
    delete migrated.status;
    delete migrated.error;
    delete migrated.bindSummary;
    delete migrated.alignSummary;
    changed = true;
    return { ...node, params: { ...params, business: { ...biz, contour: migrated } } };
  });
  return changed ? next : null;
}
var LEGACY_LAYOUT_SIZES = [
  [300, 380],
  [360, 560],
  [360, 375]
];
var LAYOUT_SIZE = { w: 360, h: 520 };
function migrateLayoutSize(nodes) {
  let changed = false;
  const next = nodes.map((node) => {
    if (node.nodeType !== BUSINESS_NODE_TYPES.nesting) return node;
    const isLegacy = LEGACY_LAYOUT_SIZES.some(([w, h]) => node.w === w && node.h === h);
    if (!isLegacy) return node;
    changed = true;
    return { ...node, w: LAYOUT_SIZE.w, h: LAYOUT_SIZE.h };
  });
  return changed ? next : null;
}
function migrateAllBusiness(nodes) {
  let current = nodes;
  let changed = false;
  const first = migrateLegacyBusiness(current);
  if (first) {
    current = first;
    changed = true;
  }
  const second = migrateContourFrames(current);
  if (second) {
    current = second;
    changed = true;
  }
  const third = migrateLayoutSize(current);
  if (third) {
    current = third;
    changed = true;
  }
  const fourth = migrateGroupReflow(current);
  if (fourth) {
    current = fourth;
    changed = true;
  }
  const fifth = migrateTouchedColumns(current);
  if (fifth) {
    current = fifth;
    changed = true;
  }
  const sixth = migrateDxfRowIds(current);
  if (sixth) {
    current = sixth;
    changed = true;
  }
  return changed ? current : null;
}
function migrateDxfRowIds(nodes) {
  let changed = false;
  const next = nodes.map((node) => {
    const biz = businessOf(node);
    if (biz?.role !== "dxf") return node;
    const sha = String(biz.dxf?.sourceSha256 ?? "").trim();
    const rows = biz.rows ?? [];
    if (!sha || !rows.length) return node;
    let renamed = false;
    const mapped = rows.map((row, i) => {
      const rid = String(row?.rid ?? "");
      if (rid && rid === legacyDxfRowIdOf(sha, i)) {
        renamed = true;
        return { ...row, rid: dxfRowIdOf(sha, i) };
      }
      return row;
    });
    const firstAt = /* @__PURE__ */ new Map();
    const merged = [];
    let deduped = false;
    for (const row of mapped) {
      const rid = String(row?.rid ?? "");
      const at = rid ? firstAt.get(rid) : void 0;
      if (at === void 0) {
        if (rid) firstAt.set(rid, merged.length);
        merged.push(row);
        continue;
      }
      deduped = true;
      const keep = merged[at];
      const touched = [.../* @__PURE__ */ new Set([...keep.touched ?? [], ...row.touched ?? []])].sort((a, b) => a - b);
      merged[at] = {
        ...keep,
        ...Array.isArray(row.c) ? { c: row.c.slice() } : {},
        ...row.box !== void 0 ? { box: row.box } : {},
        ...row.splitOf ? { splitOf: row.splitOf } : {},
        ...touched.length ? { touched } : {}
      };
    }
    if (!renamed && !deduped) return node;
    changed = true;
    return withBusiness(node, { rows: merged });
  });
  return changed ? next : null;
}
function migrateTouchedColumns(nodes) {
  const byRid = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    const tc = businessOf(node)?.touchedColumns;
    if (!tc) continue;
    for (const [rid, cols] of Object.entries(tc)) {
      const list = Array.isArray(cols) ? cols.map(Number).filter((n) => Number.isFinite(n)) : [];
      if (rid && list.length) byRid.set(rid, list);
    }
  }
  if (!byRid.size) return null;
  let changed = false;
  const next = nodes.map((node) => {
    const biz = businessOf(node);
    const legacyCols = biz?.touchedColumns;
    if (!legacyCols) return node;
    let out = node;
    const cfg = tableConfigOf(node);
    if (cfg.rowCards.length) {
      let hit = false;
      const cards = cfg.rowCards.map((card) => {
        const t = byRid.get(card.rid);
        if (!t) return card;
        hit = true;
        return { ...card, touched: t };
      });
      if (hit) out = setRowCards(out, cards);
    }
    const ownRows = biz?.rows;
    if (Array.isArray(ownRows) && ownRows.length) {
      let hit = false;
      const rows = ownRows.map((row) => {
        const t = byRid.get(String(row?.rid ?? ""));
        if (!t) return row;
        hit = true;
        return { ...row, touched: t };
      });
      if (hit) out = withBusiness(out, { rows });
    }
    const rest = { ...businessOf(out) ?? {} };
    delete rest.touchedColumns;
    out = {
      ...out,
      params: { ...out.params ?? {}, business: rest }
    };
    changed = true;
    return out;
  });
  return changed ? next : null;
}
function migrateGroupReflow(nodes) {
  const result = groupReflowOnLoad(nodes, (n) => Number(n.h) || 0);
  return result ? result.nodes : null;
}

// scripts/assert-layout-refresh.ts
var pass = 0;
var fail2 = 0;
var ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else {
    fail2 += 1;
    console.log(`  \u2717 ${name}${detail === "" ? "" : " \u2014\u2014 " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)}`);
  }
};
var tick = () => new Promise((r2) => setTimeout(r2, 0));
var reasons = (f2) => f2.state === "stale" ? f2.reasons.join("\uFF1B") : f2.state === "checking" ? `\uFF08\u6838\u5BF9\u4E2D\uFF09${f2.reason}` : "";
var REAL = [
  "D:/\u5E94\u7528\u76D8/CostPro-Backend-V2/uploads/attachments/5b56eea3-1bd1-4974-82f8-31f7a510cd95/\u4EBA\u9020\u9769-d564a1b479e6e2e9.dxf",
  "D:/\u5E94\u7528\u76D8/CostPro-Backend/uploads/attachments/KS1313\u4EFF\u76AE-e39cc6bcbaeb402e.dxf"
];
var present = REAL.filter((f2) => existsSync(f2));
if (!present.length) {
  console.log("  \uFF08\u8DF3\u8FC7\uFF1A\u672C\u673A\u6CA1\u6709\u771F\u5B9E DXF\uFF09");
  process.exit(0);
}
async function canvasOf(file) {
  const name = file.split("/").pop();
  const bytes = new Uint8Array(readFileSync(file));
  const path = `uploads/${name}`;
  const parsed = await buildDxfBusiness({ bytes, fileName: name, path });
  const rows = parsed.rows.map((r2) => {
    const c = r2.c.slice();
    c[COL.utilization] = "0.8";
    return { ...r2, c };
  });
  const card = { id: "d", nodeType: "infinite-canvas.dxf", title: name, params: { business: { role: "dxf", ...parsed, rows } } };
  const LAY = {
    id: "lay",
    nodeType: "infinite-canvas.nesting",
    title: "\u6392\u7248",
    params: { business: { role: "nesting", layout: { params: { engine: "sparrow", containerKind: "strip", binWidth: 1400, spacing: 10, margin: 10, rotations: "half" } } } }
  };
  const graph = {
    nodes: [card, LAY],
    connections: [
      { id: "a", from: "d", to: "lay", kind: "flow", fromPort: "rows", toPort: "rows" },
      { id: "b", from: "d", to: "lay", kind: "flow", fromPort: "parts", toPort: "parts" }
    ]
  };
  return { name, bytes, path, graph };
}
async function nest(graph) {
  const transport = {
    stream(_req, ridByIndex, cb) {
      setTimeout(() => cb.onResult({
        mode: "strip",
        sheets: 1,
        sets: 1,
        stripWidth: 1400,
        unplaced: 0,
        elapsedMs: 10,
        density: 0.5,
        costproStripLength: 2e3,
        costproStripWidth: 1400,
        placements: ridByIndex.map((rid, i) => ({ rid, copyIndex: 0, bin: 0, xMm: i, yMm: 0, angle: 0, points: [] })),
        costproPlates: [{ bin: 0, utilization: 0.5 }]
      }), 0);
      return { abort: () => {
      }, isDone: () => false };
    },
    stop: () => {
    },
    status: async () => ({ state: "unknown" }),
    ledger: async (rows) => ({
      rows: rows.map((r2) => ({ rid: r2.rid, ok: true, skipped: false, code: "ok", base: 1, netUsage: 1, actualUsage: 1.25, unit: "\u7C73", hollow: false, specMissing: false })),
      sheetSpec: null
    })
  };
  let saved = [];
  const svc = createLayoutService({
    getNodes: () => graph.nodes,
    getConnections: () => graph.connections,
    patchNodes: (fn) => graph.nodes = fn(graph.nodes),
    transport,
    pending: { load: () => saved, save: (l) => saved = l }
  });
  const keys = layoutModelOf(graph.nodes, graph.connections, "lay").groups.map((g) => g.key);
  for (const k of keys) {
    svc.enqueue("lay", [k]);
    for (let i = 0; i < 30; i += 1) await tick();
  }
  return { keys, svc };
}
var freshOf = (nodes, conns, key) => {
  const g = layoutModelOf(nodes, conns, "lay").groups.find((x) => x.key === key) ?? null;
  const lay = nodes.find((n) => n.id === "lay");
  const bp = bucketParamsOf(lay.params.business.layout, g);
  return resultFreshnessOf(lay.params.business.layout.results[key], { params: bp.params, containers: bp.containers, group: g });
};
var produce = (nodes, conns) => SOURCE_PRODUCERS.get("nesting")(nodes.find((n) => n.id === "lay"), { nodes, connections: conns, producers: SOURCE_PRODUCERS }).map(
  (s) => s.payload
);
var reload = (nodes) => {
  const loaded = JSON.parse(JSON.stringify(nodes));
  const out = migrateAllBusiness(loaded) ?? loaded;
  clearDxfPartsCache();
  return out;
};
var mapDxf = (nodes, fn) => nodes.map((n) => n.id !== "d" ? n : { ...n, params: { ...n.params, business: fn(n.params.business, n) } });
for (const file of present) {
  const { name, bytes, path, graph } = await canvasOf(file);
  console.log(`
\u2550\u2550\u2550\u2550\u2550\u2550 ${name}`);
  const parts0 = cachedDxfParts(path);
  const again = parseDxfToParts(bytes, { fileName: name }).parts;
  ok(`1a ${name}\uFF1A\u518D\u89E3\u6790\u4E00\u6B21\uFF0C\u6BCF\u7247\u5F62\u72B6\u6307\u7EB9\u90FD\u76F8\u540C`, again.length === parts0.length && again.every((p, i) => shapeDigestOf(p.points) === shapeDigestOf(parts0[i].points)));
  const reparsed = await buildDxfBusiness({ bytes, fileName: name, path });
  const digests = graph.nodes[0].params.business.dxf.pieceDigests;
  ok(`1b ${name}\uFF1A\u5B58\u6863\u51E0\u4F55\u6307\u7EB9\u4E24\u6B21\u4E0A\u4F20\u9010\u4E2A\u76F8\u540C\u3001\u5E26\u7248\u672C\u524D\u7F00 g${SHAPE_DIGEST_VERSION}:`, JSON.stringify(reparsed.dxf.pieceDigests) === JSON.stringify(digests) && digests.length === parts0.length && digests.every((d) => d.startsWith(`g${SHAPE_DIGEST_VERSION}:`)), digests.slice(0, 3));
  let doubledReal = 0;
  let bad2 = 0;
  let bad3 = 0;
  let bad4 = 0;
  for (const p of parts0) {
    const raw = p.points;
    const prep = prepareEngineRing(raw);
    if (!prep.ok) continue;
    const one = prep.points.map(([x, y]) => [x, y]);
    const d = shapeDigestOf(raw);
    if (prep.repaired) {
      doubledReal += 1;
      if (shapeDigestOf(one) !== d) bad2 += 1;
    }
    if (shapeDigestOf([...one, ...one]) !== shapeDigestOf(one)) bad2 += 1;
    const rev = one.slice().reverse();
    const rot = one.slice(7 % one.length).concat(one.slice(0, 7 % one.length));
    const moved = one.map(([x, y]) => [x + 1234.56, y - 789.01]);
    if (![rev, rot, moved].every((r2) => shapeDigestOf(r2) === shapeDigestOf(one))) bad3 += 1;
    const k = Math.floor(one.length / 2);
    const dent = one.map(([x, y], i) => i === k ? [x + 0.5, y + 0.5] : [x, y]);
    const bigger = one.map(([x, y]) => [x * 1.01, y * 1.01]);
    if (shapeDigestOf(dent) === shapeDigestOf(one) || shapeDigestOf(bigger) === shapeDigestOf(one)) bad4 += 1;
  }
  ok(`2a ${name}\uFF1A\u771F\u5B9E\u6587\u4EF6\u91CC\u786E\u6709\u7ED5\u4E24\u5708\u7684\u96F6\u4EF6\uFF08\u89E3\u6790\u5668\u63CF\u4E24\u904D\uFF09`, name.startsWith("\u4EBA\u9020\u9769") || doubledReal > 0, doubledReal);
  ok(`2b ${name}\uFF1A\u7ED5\u4E24\u5708\u4E0E\u7ED5\u4E00\u5708\u6307\u7EB9\u76F8\u540C\uFF08${doubledReal} \u7247\u89E3\u6790\u5668\u53CC\u5708 + \u6BCF\u7247\u539F\u6837\u8D70\u4E24\u904D\uFF09`, bad2 === 0, bad2);
  ok(`3 ${name}\uFF1A\u65B9\u5411\u53CD\u8F6C / \u8D77\u70B9\u4E0D\u540C / \u6574\u4F53\u5E73\u79FB\uFF0C\u6307\u7EB9\u90FD\u76F8\u540C`, bad3 === 0, bad3);
  ok(`4 ${name}\uFF1A\u632A\u4E00\u4E2A\u9876\u70B9 0.5mm\u3001\u653E\u5927 1%\uFF0C\u6307\u7EB9\u90FD\u53D8`, bad4 === 0, bad4);
  const { keys } = await nest(graph);
  const key = keys[0];
  const lay0 = graph.nodes.find((n) => n.id === "lay");
  const fp = lay0.params.business.layout.results[key].inputFingerprint;
  ok(`R0 ${name}\uFF1A\u7ED3\u679C\u5E26\u7B7E\u540D\u7248\u672C\u53F7 v${FINGERPRINT_VERSION}\uFF0C\u96F6\u4EF6\u7B7E\u540D\u662F\u5F62\u72B6\u6307\u7EB9 + \u4EF6\u6570 + \u5C3A\u5BF8`, fp?.v === FINGERPRINT_VERSION && Object.values(fp.parts).every((s) => /^g\d+:/.test(s.g) && s.q >= 1 && typeof s.s === "string"), fp && Object.values(fp.parts).slice(0, 2));
  ok(`R0' ${name}\uFF1A\u521A\u6392\u5B8C\u65B0\u9C9C`, freshOf(graph.nodes, graph.connections, key).state === "fresh", reasons(freshOf(graph.nodes, graph.connections, key)));
  const loaded = reload(graph.nodes);
  const gL = layoutModelOf(loaded, graph.connections, "lay").groups.find((x) => x.key === key);
  ok(`5a ${name}\uFF1A\u5237\u65B0\u540E\u51E0\u4F55\u8FD8\u5728\u52A0\u8F7D\uFF08\u96F6\u4EF6 points \u4E3A\u7A7A\u3001\u6807\u52A0\u8F7D\u4E2D\u3001\u4E0D\u7B97\u7F3A\u51E0\u4F55\uFF09`, cachedDxfParts(path) === null && gL.parts.every((p) => !p.points && p.geoLoading) && gL.missingGeo === 0, { missing: gL.missingGeo });
  const f5 = freshOf(loaded, graph.connections, key);
  ok(`5b ${name}\uFF1A\u5237\u65B0\u540E\u3001\u89E3\u6790\u524D \u2192 \u65B0\u9C9C\uFF08\u5B58\u6863\u51E0\u4F55\u6307\u7EB9\uFF09`, f5.state === "fresh", reasons(f5));
  const p5 = produce(loaded, graph.connections);
  ok(`5c ${name}\uFF1A\u5237\u65B0\u540E\u3001\u89E3\u6790\u524D producer \u4E0D\u62A5\u8FC7\u671F / \u6838\u5BF9\u4E2D\uFF08\u7167\u5E38\u53CD\u5199\uFF09`, p5.length > 0 && p5.every((x) => x.issue?.code !== "stale" && x.issue?.code !== "checking"), p5.map((x) => x.issue ?? x.util));
  const b5 = buildNestingRequest({ params: bucketParamsOf(loaded[1].params.business.layout, gL).params, group: gL });
  ok(`5d ${name}\uFF1A\u51E0\u4F55\u52A0\u8F7D\u4E2D\u4E0D\u8BA9\u5F00\u6392\uFF08\u4E0D\u62FF\u534A\u4EFD\u96F6\u4EF6\u53BB\u6392\uFF09`, !b5.ok && /在加载/.test(b5.error), b5);
  const model5 = layoutModelOf(loaded, graph.connections, "lay");
  ok(`5e ${name}\uFF1A\u6A21\u578B\u62A5\u51FA\u5F85\u89E3\u6790\u7684 DXF\uFF08useLayoutModel \u636E\u6B64\u89E6\u53D1\u89E3\u6790\uFF0C\u4E0D\u9760 DXF \u5361\u6302\u8F7D\uFF09`, model5.pendingDxf.length === 1 && model5.pendingDxf[0].path === path && model5.pendingDxf[0].fileName === name, model5.pendingDxf);
  let heard = 0;
  const off = subscribeDxfParts(() => heard += 1);
  const v0 = dxfPartsVersion();
  primeDxfPartsCache(path, parseDxfToParts(bytes, { fileName: name }).parts);
  off();
  ok(`5f ${name}\uFF1A\u51E0\u4F55\u5230\u4E86\u901A\u77E5\u8BA2\u9605\u65B9\uFF08\u7248\u672C\u53F7\u53D8\uFF09\u2014\u2014 \u6392\u7248\u5361 / \u53D8\u6362\u5361\u636E\u6B64\u91CD\u7B97`, heard === 1 && dxfPartsVersion() === v0 + 1, { heard });
  const f5g = freshOf(loaded, graph.connections, key);
  ok(`5g ${name}\uFF1A\u89E3\u6790\u5B8C\u6309\u771F\u51E0\u4F55\u518D\u6838\u5BF9\u4E00\u6B21 \u2192 \u4ECD\u65B0\u9C9C`, f5g.state === "fresh", reasons(f5g));
  const renamed = mapDxf(loaded, (b) => ({ ...b, rows: b.rows.map((r2, ri) => ri !== 0 ? r2 : { ...r2, c: r2.c.map((x, i) => i === COL.subPart ? `${x}\u6539\u540D` : x) }) }));
  ok(`N1 ${name}\uFF1A\u53EA\u6539\u5B50\u90E8\u4EF6\u540D\u79F0 \u2192 \u65B0\u9C9C`, freshOf(renamed, graph.connections, key).state === "fresh", reasons(freshOf(renamed, graph.connections, key)));
  const retitled = loaded.map((n) => n.id === "d" ? { ...n, title: "\u6539\u4E86\u5361\u540D" } : n);
  ok(`N2 ${name}\uFF1A\u53EA\u6539 DXF \u5361\u6807\u9898 \u2192 \u65B0\u9C9C`, freshOf(retitled, graph.connections, key).state === "fresh", reasons(freshOf(retitled, graph.connections, key)));
  const qty = mapDxf(loaded, (b) => ({ ...b, rows: b.rows.map((r2, ri) => ri !== 0 ? r2 : { ...r2, c: r2.c.map((x, i) => i === COL.qty ? String((Number(x) || 1) + 1) : x) }) }));
  ok(`N3 ${name}\uFF1A\u6539\u6570\u91CF \u2192 \u8FC7\u671F\u300C\u96F6\u4EF6\u6570\u91CF\u6539\u4E86 1 \u4E2A\u300D`, /零件数量改了 1 个/.test(reasons(freshOf(qty, graph.connections, key))), reasons(freshOf(qty, graph.connections, key)));
  const size = mapDxf(loaded, (b) => ({ ...b, rows: b.rows.map((r2, ri) => ri !== 0 ? r2 : { ...r2, c: r2.c.map((x, i) => i === COL.size ? `${x}*2` : x) }) }));
  ok(`N4 ${name}\uFF1A\u6539\u5C3A\u5BF8 \u2192 \u8FC7\u671F\u300C\u96F6\u4EF6\u5C3A\u5BF8\u6539\u4E86 1 \u4E2A\u300D`, /零件尺寸改了 1 个/.test(reasons(freshOf(size, graph.connections, key))), reasons(freshOf(size, graph.connections, key)));
  const spaced = loaded.map((n) => n.id !== "lay" ? n : { ...n, params: { ...n.params, business: { ...n.params.business, layout: { ...n.params.business.layout, params: { ...n.params.business.layout.params, spacing: 3 } } } } });
  ok(`N5 ${name}\uFF1A\u6539\u95F4\u9699 \u2192 \u8FC7\u671F\u300C\u53C2\u6570\u6539\u4E86\uFF1A\u95F4\u9699 10 \u2192 3\u300D`, /间隙 10 → 3/.test(reasons(freshOf(spaced, graph.connections, key))), reasons(freshOf(spaced, graph.connections, key)));
  const real = cachedDxfParts(path);
  primeDxfPartsCache(path, real.map((p, i) => i !== 0 ? p : { ...p, points: p.points.map(([x, y]) => [x * 1.01, y * 1.01]) }));
  const fShape = freshOf(loaded, graph.connections, key);
  ok(`N6 ${name}\uFF1ADXF \u51E0\u4F55\u771F\u53D8\u4E86\uFF08\u89E3\u6790\u5B8C\u6838\u5BF9\u51FA\u6765\uFF09\u2192 \u8FC7\u671F\u300C\u96F6\u4EF6\u5F62\u72B6\u6539\u4E86 1 \u4E2A\u300D`, /零件形状改了 1 个/.test(reasons(fShape)), reasons(fShape));
  primeDxfPartsCache(path, real);
  const old = reload(mapDxf(graph.nodes, (b) => ({ ...b, dxf: Object.fromEntries(Object.entries(b.dxf).filter(([k]) => k !== "pieceDigests")) })));
  const f6 = freshOf(old, graph.connections, key);
  ok(`6a ${name}\uFF1A\u8001\u5B58\u6863\uFF08\u6CA1\u6709 pieceDigests\uFF09\u5237\u65B0\u540E \u2192 \u6838\u5BF9\u4E2D\uFF0C\u4E0D\u662F\u8FC7\u671F`, f6.state === "checking", reasons(f6));
  const p6 = produce(old, graph.connections);
  ok(`6b ${name}\uFF1A\u6838\u5BF9\u4E2D producer \u4E0D\u62A5\u8FC7\u671F\uFF08code = checking\uFF09`, p6.length > 0 && p6.every((x) => x.issue?.code === "checking"), p6.map((x) => x.issue));
  primeDxfPartsCache(path, parseDxfToParts(bytes, { fileName: name }).parts);
  ok(`6c ${name}\uFF1A\u8001\u5B58\u6863\u51E0\u4F55\u5230\u4E86 \u2192 \u65B0\u9C9C`, freshOf(old, graph.connections, key).state === "fresh", reasons(freshOf(old, graph.connections, key)));
}
console.log("\n[\u8DF3\u8FC7\u4EF6]");
{
  const { name, path, graph } = await canvasOf(present[present.length - 1]);
  const bow = [[0, 0], [300, 300], [300, 0], [0, 300]];
  const parts = cachedDxfParts(path).map((p2, i) => i === 0 ? { ...p2, points: bow } : p2);
  primeDxfPartsCache(path, parts);
  graph.nodes = mapDxf(graph.nodes, (b) => ({ ...b, dxf: { ...b.dxf, pieceDigests: b.dxf.pieceDigests.map((d, i) => i === 0 ? shapeDigestOf(bow) : d) } }));
  const { keys, svc } = await nest(graph);
  const key = keys[0];
  const st = Object.values(svc.snapshot())[0];
  ok(`S1 ${name}\uFF1A\u6392\u5B8C\u63D0\u793A\u8DF3\u8FC7\u7684\u96F6\u4EF6\u548C\u539F\u56E0`, st?.status === "notice" && /无法送排/.test(st.message) && /自相交/.test(st.message), st);
  const f2 = freshOf(graph.nodes, graph.connections, key);
  ok(`S2 ${name}\uFF1A\u6709\u8DF3\u8FC7\u4EF6 \u2192 \u7ED3\u679C\u65B0\u9C9C`, f2.state === "fresh", reasons(f2));
  const p = produce(graph.nodes, graph.connections);
  ok(`S3 ${name}\uFF1A\u6709\u8DF3\u8FC7\u4EF6 \u2192 producer \u4E0D\u62E6\uFF08\u4E0D\u62A5\u8FC7\u671F / \u6838\u5BF9\u4E2D\uFF0C\u7167\u5E38\u53CD\u5199\uFF09`, p.length > 0 && p.every((x) => x.issue?.code !== "stale" && x.issue?.code !== "checking"), p.map((x) => x.issue ?? x.util));
  const loaded = reload(graph.nodes);
  ok(`S4 ${name}\uFF1A\u6709\u8DF3\u8FC7\u4EF6\u7684\u7ED3\u679C\u5237\u65B0\u540E\uFF08\u89E3\u6790\u524D\uFF09\u4ECD\u65B0\u9C9C`, freshOf(loaded, graph.connections, key).state === "fresh", reasons(freshOf(loaded, graph.connections, key)));
}
console.log(`
[\u5237\u65B0\u540E\u7ED3\u679C\u65B0\u9C9C] \u901A\u8FC7 ${pass} \u6761\uFF0C\u5931\u8D25 ${fail2} \u6761`);
if (fail2) process.exit(1);
