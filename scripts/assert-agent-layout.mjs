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
          let s = this._root, f2;
          for (; l.length !== 0 || s; ) if (s) l.push(s), s = s.left;
          else {
            if (s = l.pop(), f2 = o(s.key, e), f2 > 0) break;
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
          const l = e + Math.floor(i / 2), o = n[l], s = t[l], f2 = new h(o, s);
          return f2.left = p(n, t, e, l), f2.right = p(n, t, l + 1, r), f2;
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
          let f2 = n[o];
          n[o] = n[s], n[s] = f2, f2 = t[o], t[o] = t[s], t[s] = f2;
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
        const cache3 = /* @__PURE__ */ new Map();
        const fillCache = (linkedEvent) => {
          const nextEvent = linkedEvent.otherSE;
          cache3.set(linkedEvent, {
            sine: sineOfAngle(this.point, baseEvent.point, nextEvent.point),
            cosine: cosineOfAngle(this.point, baseEvent.point, nextEvent.point)
          });
        };
        return (a, b) => {
          if (!cache3.has(a)) fillCache(a);
          if (!cache3.has(b)) fillCache(b);
          const {
            sine: asine,
            cosine: acosine
          } = cache3.get(a);
          const {
            sine: bsine,
            cosine: bcosine
          } = cache3.get(b);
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

// scripts/assert-agent-layout.ts
import { readFileSync } from "node:fs";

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

// src/app/editor/business/layout/layoutWrites.ts
var layoutOf = (n) => businessOf(n)?.layout ?? {};
function withBucketExcluded(n, key, nextExcluded) {
  const prev = layoutOf(n);
  const nowExcluded = nextExcluded.includes(key);
  const nextResults = { ...prev.results ?? {} };
  if (nowExcluded) delete nextResults[key];
  return withBusiness(n, { layout: { ...prev, excludedBuckets: nextExcluded, results: nextResults } });
}
function withRowSelection(n, key, next) {
  const prev = layoutOf(n);
  const nextResults = { ...prev.results ?? {} };
  if (nextResults[key]) delete nextResults[key];
  return withBusiness(n, { layout: { ...prev, rowSelection: next, results: nextResults } });
}
function withGeometryPick(n, bucketKey, key, candidateId) {
  const prev = layoutOf(n);
  const nextResults = { ...prev.results ?? {} };
  if (nextResults[bucketKey]) delete nextResults[bucketKey];
  return withBusiness(n, {
    layout: { ...prev, geometryPick: { ...prev.geometryPick ?? {}, [key]: candidateId }, results: nextResults }
  });
}
function withPartOverride(n, key, p) {
  const prev = layoutOf(n);
  const all = { ...prev.partOverrides ?? {} };
  const merged = { ...all[key] ?? {}, ...p };
  const next = {
    ...merged.rotations ? { rotations: merged.rotations } : {},
    ...merged.mirror ? { mirror: true } : {}
  };
  if (next.rotations || next.mirror) all[key] = next;
  else delete all[key];
  return withBusiness(n, { layout: { ...prev, partOverrides: all } });
}
function withBucketParams(n, key, p) {
  const prev = layoutOf(n);
  const byBucket = { ...prev.paramsByBucket ?? {} };
  byBucket[key] = { ...byBucket[key] ?? {}, ...p };
  return withBusiness(n, { layout: { ...prev, paramsByBucket: byBucket } });
}
function withBucketParamsReset(n, key) {
  const prev = layoutOf(n);
  const byBucket = { ...prev.paramsByBucket ?? {} };
  delete byBucket[key];
  return withBusiness(n, { layout: { ...prev, paramsByBucket: byBucket } });
}
function withMaterialKind(n, category, kind) {
  const prev = layoutOf(n);
  const next = { ...prev.materialKinds ?? {} };
  if (kind) next[category] = kind;
  else delete next[category];
  return withBusiness(n, { layout: { ...prev, materialKinds: next } });
}
function withContainers(n, next) {
  return withBusiness(n, { layout: { ...layoutOf(n), containers: next } });
}

// src/app/editor/agent/types.ts
var CanvasNodeAmbiguityError = class extends Error {
  constructor(candidates, selectionArgument = "nodeId") {
    super(`\u8282\u70B9\u5B9A\u4F4D\u4E0D\u552F\u4E00\uFF0C\u5171\u627E\u5230 ${candidates.length} \u4E2A\u5019\u9009\u3002`);
    this.candidates = candidates;
    this.selectionArgument = selectionArgument;
    this.code = "CANVAS_NODE_AMBIGUOUS";
    this.name = "CanvasNodeAmbiguityError";
  }
};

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
  /**
   * 产品主图的下游（2026-12-09 定稿）。
   *
   * 两个出口、两个接收方，语义分工：
   *   · 「产品主图」= 图片 → **BOM 卡**（导出嵌图）
   *   · 「产品规格」= 规格/尺寸/米数/类别 → **变换卡**（提供原始规格做加减）
   *   · 「产品主图 → 模板图片 / DXF」这条链**不用**了（用户口径）：模板图都是单独上传的，
   *     DXF 也没有输入口。
   *
   * 规格之后不再单独连线：变换卡把**加减过尺寸的规格**作为行的上下文
   * （每行 payload 带 spec）随「数据」口一起传给 BOM —— 所以 BOM 只需要
   * 一根数据线 + 一根图片线，不会出现"同两张卡两根规格线"。
   */
  [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.transform, FUTURE_NODE_TYPES.bom],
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
function ridOfUserRow(existing) {
  const seen = new Set(existing || []);
  let id = "";
  do {
    id = `${USER_ROW_PREFIX}${Math.random().toString(36).slice(2, 7)}`;
  } while (seen.has(id));
  return id;
}
function newUserRow(columns, existing = [], cells = []) {
  return {
    rid: ridOfUserRow(existing),
    c: columns.map((_c, i) => String(cells[i] ?? ""))
  };
}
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

// src/app/editor/agent/snapshot.ts
var ROLE_LABEL = {
  product: "\u4EA7\u54C1\u4E3B\u56FE",
  template: "\u6A21\u677F\u56FE\u7247",
  dxf: "DXF \u56FE\u7EB8",
  review: "\u6838\u5BF9\u8868",
  sheet: "\u7528\u6599\u8868",
  contour: "\u8F6E\u5ED3",
  nesting: "\u6392\u7248",
  transform: "\u53D8\u6362",
  bom: "BOM"
};
function roleOfCard(n) {
  return businessRoleOfType(n.nodeType ?? null) ?? (n.kind === "group" ? "group" : String(n.kind || "card"));
}
function titleOfCard(n) {
  const role = roleOfCard(n);
  return String(n.title || ROLE_LABEL[role] || (role === "group" ? "\u5206\u7EC4" : "\u672A\u547D\u540D\u8282\u70B9"));
}
var lenOf = (v) => Array.isArray(v) ? v.length : 0;
function summarizeCard(n) {
  const role = roleOfCard(n);
  const biz = businessOf(n);
  try {
    switch (role) {
      case "review":
      case "sheet": {
        const rows = tableConfigOf(n).rowCards.length;
        return `${rows} \u884C`;
      }
      case "template":
      case "product": {
        const rows = lenOf(biz?.rows);
        const file = biz?.attachment?.fileName;
        const spec = biz?.spec ?? null;
        return [file ? `\u6587\u4EF6 ${file}` : "", rows ? `\u8BC6\u522B ${rows} \u884C` : "", spec?.productSpec ? `\u89C4\u683C ${spec.productSpec}` : "", spec?.productSize ? `\u5C3A\u5BF8 ${spec.productSize}` : ""].filter(Boolean).join(" \xB7 ");
      }
      case "dxf": {
        const parts = Number(biz?.dxf?.stats?.partCount ?? 0);
        return parts ? `${parts} \u4E2A\u88C1\u7247` : "";
      }
      case "transform": {
        const ops = lenOf(biz?.transform?.ops);
        return `${ops} \u6761\u53D8\u6362\u64CD\u4F5C`;
      }
      case "bom": {
        const bom = biz?.bom;
        return bom?.at ? `\u5DF2\u6838\u7B97 ${lenOf(bom.items)} \u6761\u660E\u7EC6` : "\u672A\u6838\u7B97";
      }
      case "nesting": {
        const results = biz?.layout?.results ?? {};
        const n2 = Object.keys(results).length;
        return n2 ? `${n2} \u4E2A\u6876\u6709\u6392\u7248\u7ED3\u679C` : "\u672A\u6392\u7248";
      }
      case "contour": {
        const frames = biz?.contour?.frames ?? [];
        const total = frames.reduce((s, f2) => s + lenOf(f2.contours), 0);
        return `${frames.length} \u5E27 \xB7 ${total} \u6761\u8F6E\u5ED3`;
      }
      case "group":
        return "";
      default:
        return "";
    }
  } catch {
    return "";
  }
}
var AGENT_CREATABLE_TYPES = Object.values(BUSINESS_NODE_TYPES);

// src/app/editor/agent/locate.ts
var CANDIDATE_LIMIT = 12;
function candidateOf(n) {
  const summary = summarizeCard(n);
  return { nodeId: n.id, title: titleOfCard(n), kind: roleOfCard(n), ...summary ? { summary } : {} };
}
function hasSelector(s) {
  return !!(String(s.nodeId ?? "").trim() || String(s.currentTitle ?? "").trim() || String(s.role ?? "").trim() || s.selected === true);
}
function resolveNode(nodes, selection, s) {
  const id = String(s.nodeId ?? "").trim();
  if (id) {
    const hit = nodes.find((n) => n.id === id);
    if (!hit) throw new Error(`\u753B\u5E03\u4E0A\u6CA1\u6709 nodeId=${id} \u7684\u8282\u70B9\uFF08\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\uFF09\u3002\u8BF7\u5148\u7528 canvas_find_nodes \u91CD\u65B0\u67E5\u627E\u3002`);
    return hit;
  }
  if (!hasSelector(s)) throw new Error("\u6CA1\u6709\u7ED9\u51FA\u8981\u64CD\u4F5C\u7684\u8282\u70B9\uFF1A\u8BF7\u63D0\u4F9B nodeId\uFF0C\u6216 currentTitle / role / selected\u3002");
  const title = String(s.currentTitle ?? "").trim();
  const role = String(s.role ?? "").trim();
  const sel = new Set(selection);
  let pool = nodes.slice();
  if (s.selected === true) pool = pool.filter((n) => sel.has(n.id));
  if (role) pool = pool.filter((n) => roleOfCard(n) === role);
  if (title) {
    const exact = pool.filter((n) => titleOfCard(n) === title);
    pool = exact.length ? exact : pool.filter((n) => titleOfCard(n).includes(title));
  }
  if (pool.length === 1) return pool[0];
  if (!pool.length) {
    const what = [title && `\u6807\u9898\u542B\u300C${title}\u300D`, role && `\u7C7B\u578B\u4E3A ${role}`, s.selected === true && "\u5F53\u524D\u9009\u4E2D"].filter(Boolean).join("\u3001");
    throw new Error(`\u6CA1\u6709\u627E\u5230${what}\u7684\u8282\u70B9\u3002`);
  }
  throw new CanvasNodeAmbiguityError(pool.slice(0, CANDIDATE_LIMIT).map(candidateOf));
}

// src/app/editor/agent/runtime/confirmation.ts
var RISK_CONFIRM_ARG = "__userConfirmed";
var RISK_CONFIRM_TOKEN = "__confirm__";
var CanvasRiskConfirmError = class extends Error {
  constructor(summary) {
    super(summary || "\u6B64\u64CD\u4F5C\u9700\u8981\u4F60\u786E\u8BA4\u540E\u624D\u80FD\u6267\u884C\u3002");
    this.summary = summary;
    this.code = "CANVAS_RISK_CONFIRM";
    this.name = "CanvasRiskConfirmError";
  }
};
function requireRiskConfirm(args, summary) {
  if (args[RISK_CONFIRM_ARG] === RISK_CONFIRM_TOKEN) return;
  throw new CanvasRiskConfirmError(summary);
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
function setTableShape(node, columns, cards) {
  return writeCards(
    node,
    columns,
    // 整条复制（含 box 等特征）：只换定位、不丢行身上的任何东西
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}
function setRowCards(node, cards) {
  const cfg = tableConfigOf(node);
  return writeCards(
    node,
    cfg.columns,
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/table/review-rows-store.ts
function reviewRowsOf(node) {
  return tableConfigOf(node).rowCards.map((card) => ({ ...card, c: card.c.slice() }));
}
function commitReviewRows(node, rows) {
  return setRowCards(
    node,
    // 整条搬：内容之外的 box 等特征原样写回，不许在提交时被裁掉
    rows.map((row) => ({ ...row, c: row.c.slice() }))
  );
}

// src/app/editor/business/table/reviewRowSource.ts
var REVIEW_SUFFIX = ".review";
var reviewRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node) => reviewRowsOf(node),
  commitRows: (node, rows) => commitReviewRows(node, rows),
  role: "review",
  /** 核对表是候选词的主要来源 */
  isVocabSource: (node) => String(node.nodeType || "").endsWith(REVIEW_SUFFIX)
};

// src/app/editor/business/table/sheetRowSource.ts
var SHEET_SUFFIX = ".sheet";
var REVIEW_SUFFIX2 = ".review";
function toCards(rows) {
  return rows.map((row) => ({ ...row, c: row.c.slice() }));
}
function toRows(node) {
  return tableConfigOf(node).rowCards.map((card) => ({
    ...card,
    c: card.c.slice()
  }));
}
var sheetRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node) => toRows(node),
  /**
   * 写回：卡片里多了 origin；并且**保证节点上有列定义**。
   *
   * ★ 2026-11-08 根因修复：
   *   以前只调 setRowCards，它沿用节点现有的 columns；而用料表节点从来没被写入过列定义
   *   （columns=[]），于是 tableConfigOf 按列数规范化单元格时把每行内容裁成 []：
   *     · 卡片里看不到内容
   *     · origin 也被丢 → 派生行被判成人工行 → 连体同步永久失效
   *     · 同步每轮都认为"有变化" → 写回 → 又裁空 → 死循环（实测每秒 1 次保存）
   *   列定义的 owner 就是本数据源的标题表（REVIEW_HEADERS，与核对表同一套 12 列），
   *   写回时补齐它，上面四个症状一起消失。
   */
  commitRows: (node, rows) => {
    const columns = tableConfigOf(node).columns;
    const shape = columns.length ? columns : REVIEW_HEADERS.slice();
    return setTableShape(node, shape, toCards(rows));
  },
  role: "sheet",
  /** 核对表 + 用料表都参与学词（用料表是汇总，词更全） */
  isVocabSource: (node) => {
    const t = String(node.nodeType || "");
    return t.endsWith(SHEET_SUFFIX) || t.endsWith(REVIEW_SUFFIX2);
  }
};

// src/app/editor/business/table/tableRowSource.ts
function tableKindOf(node) {
  const nodeType = String(node?.nodeType || "");
  if (nodeType.endsWith(".review")) return "review";
  if (nodeType.endsWith(".sheet")) return "sheet";
  return "plain";
}
function tableRowSourceOf(node) {
  const kind = tableKindOf(node);
  if (kind === "review") return reviewRowSource;
  if (kind === "sheet") return sheetRowSource;
  return null;
}

// src/app/editor/business/table/material-rules.ts
var FILL_COLS = {
  subPart: COL.subPart,
  remarks: COL.remark,
  utilization: COL.utilization,
  unitPrice: COL.unitPrice
};
var KEY_COLS = { category: COL.category, name: COL.name };
var normalize = (value) => String(value ?? "").toLowerCase().replace(/[\s\u3000]/g, "");
function matchExact(category, name, rules) {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  const c = normalize(category);
  const n = normalize(name);
  if (!c || !n) return null;
  return rules.find((rule) => normalize(rule.category) === c && normalize(rule.name) === n) || null;
}
function fillRow(row, rule, options = {}) {
  if (!rule) return row;
  const cells = Array.isArray(row?.c) ? [...row.c] : null;
  if (!cells) return row;
  const protect = new Set((options.protectedCols ?? []).map(Number));
  const overwrite = Boolean(options.overwrite);
  const put = (index, value) => {
    if (index < 0 || index >= cells.length) return;
    if (protect.has(index)) return;
    const text = String(value ?? "").trim();
    if (!text) return;
    if (!overwrite && String(cells[index] ?? "").trim() !== "") return;
    cells[index] = text;
  };
  put(FILL_COLS.subPart, rule.subPart);
  put(FILL_COLS.remarks, rule.remarks);
  put(FILL_COLS.utilization, rule.utilization);
  put(FILL_COLS.unitPrice, rule.unitPrice);
  return { ...row, c: cells };
}
function fillAfterCellEdit(row, col, rules, touched = []) {
  if (col !== KEY_COLS.category && col !== KEY_COLS.name) return row;
  const rule = matchExact(String(row?.c?.[KEY_COLS.category] ?? ""), String(row?.c?.[KEY_COLS.name] ?? ""), rules);
  if (!rule) return row;
  return fillRow(row, rule, { protectedCols: [...touched, col] });
}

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

// src/app/editor/business/table/material-store.ts
var cache = null;
function materialRulesSync() {
  return cache;
}

// src/app/editor/business/flow/commit.ts
function splitIdentity(identity) {
  return rowKeyParse(identity);
}
function rowSourceOfNode(node) {
  return tableRowSourceOf(node);
}
function resolveTrueOwner(nodes, start) {
  let cur = start;
  for (let depth = 0; depth < 5; depth += 1) {
    const node = nodes.find((n) => n.id === cur.nodeId);
    if (!node) return cur;
    const source = rowSourceOfNode(node);
    if (!source) return cur;
    const card = tableConfigOf(node).rowCards.find((r) => r.rid === cur.rowId);
    if (!card) return cur;
    if (!card.src || card.src.nodeId === node.id) return { nodeId: node.id, rowId: card.rid };
    const up = splitIdentity(card.src.identity);
    if (!up) return { nodeId: node.id, rowId: card.rid };
    cur = up;
  }
  return cur;
}
function withCellsInOwner(node, rowId, cells) {
  const source = rowSourceOfNode(node);
  if (source) {
    const rows2 = source.rowsOf(node);
    const at = rows2.findIndex((r) => r.rid === rowId);
    if (at < 0) return node;
    const next = rows2.slice();
    next[at] = { ...next[at], c: cells.map((x) => String(x ?? "")) };
    return source.commitRows(node, next);
  }
  const rows = businessOf(node)?.rows;
  if (!Array.isArray(rows)) return node;
  let changed = false;
  const nextRows = rows.map((row) => {
    if (String(row?.rid ?? "") !== rowId) return row;
    changed = true;
    return { ...row, c: cells.map((x) => String(x ?? "")) };
  });
  return changed ? withBusiness(node, { rows: nextRows }) : node;
}
function commitTableRows(nodes, nodeId, rows, patch = {}) {
  const target = nodes.find((n) => n.id === nodeId);
  const source = target ? rowSourceOfNode(target) : null;
  if (!target || !source) return nodes;
  let selfNode = source.commitRows(target, rows);
  const role = businessOf(selfNode)?.role;
  if (Object.keys(patch).length || !role) {
    selfNode = withBusiness(selfNode, { ...patch, role: role ?? source.role });
  }
  const updates = /* @__PURE__ */ new Map([[nodeId, selfNode]]);
  const snapshot = nodes.map((n) => updates.get(n.id) ?? n);
  for (const row of rows) {
    const src = row.src;
    if (!src) continue;
    if (src.nodeId === nodeId) continue;
    const split = splitIdentity(src.identity);
    if (!split) continue;
    const owner = resolveTrueOwner(snapshot, split);
    if (owner.nodeId === nodeId) continue;
    const ownerNode = updates.get(owner.nodeId) ?? snapshot.find((n) => n.id === owner.nodeId);
    if (!ownerNode) continue;
    const nextOwner = withCellsInOwner(ownerNode, owner.rowId, row.c);
    if (nextOwner !== ownerNode) updates.set(owner.nodeId, nextOwner);
  }
  const rootOwner = findRootOwnerNode(snapshot, nodeId);
  if (rootOwner) {
    const rootRows = rows.map((row) => row.splitOf ? { ...row, splitOf: rootRowIdOf(snapshot, nodeId, row.splitOf) } : row);
    const nextRoot = appendRowsIntoRoot(rootOwner, rootRows);
    if (nextRoot !== rootOwner) updates.set(rootOwner.id, nextRoot);
  }
  return nodes.map((n) => updates.get(n.id) ?? n);
}
function rootRowIdOf(nodes, tableId, rid) {
  const table = nodes.find((n) => n.id === tableId);
  const card = table ? tableConfigOf(table).rowCards.find((c) => c.rid === rid) : void 0;
  if (!card?.src || card.src.nodeId === tableId) return rid;
  const up = splitIdentity(card.src.identity);
  return up ? resolveTrueOwner(nodes, up).rowId : rid;
}
function findRootOwnerNode(nodes, tableId) {
  const table = nodes.find((n) => n.id === tableId);
  if (!table) return null;
  const cards = tableConfigOf(table).rowCards;
  for (const card of cards) {
    if (!card.src?.nodeId) continue;
    const owner = resolveTrueOwner(nodes, { nodeId: card.src.nodeId, rowId: card.src.rowId ?? card.rid });
    const node = nodes.find((n) => n.id === owner.nodeId);
    if (node && !rowSourceOfNode(node)) return node;
  }
  return null;
}
function appendRowsIntoRoot(root, rows) {
  const biz = businessOf(root);
  const current = Array.isArray(biz?.rows) ? biz.rows : [];
  const byRid = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const rid = String(row.rid ?? "");
    if (!rid) continue;
    byRid.set(rid, {
      rid,
      c: (row.c ?? []).map((x) => String(x ?? "")),
      ...row.box ? { box: row.box } : {},
      ...row.touched && row.touched.length ? { touched: row.touched } : {},
      ...row.splitOf ? { splitOf: row.splitOf } : {}
    });
  }
  const merged = [];
  const handled = /* @__PURE__ */ new Set();
  for (const row of current) {
    const rid = String(row?.rid ?? "");
    if (!rid) continue;
    const next = byRid.get(rid);
    if (!next) {
      merged.push(row);
      continue;
    }
    handled.add(rid);
    merged.push({
      ...row,
      c: next.c,
      ...next.box ? { box: next.box } : {},
      ...next.touched ? { touched: next.touched } : {},
      ...next.splitOf ? { splitOf: next.splitOf } : {}
    });
  }
  for (const [rid, row] of byRid) {
    if (handled.has(rid)) continue;
    merged.push(row);
  }
  if (merged.length === current.length && merged.every((row, i) => JSON.stringify(row) === JSON.stringify(current[i]))) {
    return root;
  }
  return withBusiness(root, { rows: merged });
}

// src/app/editor/business/table/rowEdits.ts
function isRowTable(node) {
  return !!node && !!tableRowSourceOf(node);
}
var headersOf = (node) => (tableRowSourceOf(node)?.headers ?? []).slice();
function columnIndexOf(columns, column) {
  if (typeof column === "number" && Number.isInteger(column)) return column >= 1 && column <= columns.length ? column - 1 : -1;
  const s = String(column ?? "").trim();
  if (!s) return -1;
  const exact = columns.indexOf(s);
  if (exact >= 0) return exact;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n >= 1 && n <= columns.length ? n - 1 : -1;
  }
  return -1;
}
var rowsOf = (node) => (tableRowSourceOf(node)?.rowsOf(node) ?? []).map((r) => ({ ...r, c: r.c.slice() }));
var commit = (nodes, tableId, rows) => commitTableRows(nodes, tableId, rows);
function rowView(columns, row) {
  const cells = {};
  columns.forEach((col, i) => {
    cells[col] = String(row.c[i] ?? "");
  });
  return { rid: row.rid, cells };
}
function setCellByRid(nodes, tableId, rid, column, value) {
  const table = nodes.find((n) => n.id === tableId);
  if (!table || !isRowTable(table)) return { ok: false, code: "NOT_TABLE", message: "\u8FD9\u5F20\u5361\u4E0D\u662F\u6838\u5BF9\u8868 / \u7528\u6599\u8868" };
  const columns = headersOf(table);
  const col = columnIndexOf(columns, column);
  if (col < 0) return { ok: false, code: "BAD_COLUMN", message: `\u6CA1\u6709\u8FD9\u4E00\u5217\uFF1A${String(column)}\u3002\u53EF\u7528\u5217\uFF1A${columns.join("\u3001")}` };
  const rows = rowsOf(table);
  const at = rows.findIndex((r) => r.rid === rid);
  if (at < 0) return { ok: false, code: "ROW_GONE", message: `\u8FD9\u5F20\u8868\u91CC\u6CA1\u6709 rid=${rid} \u7684\u884C\uFF08\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u6216\u91CD\u5EFA\uFF09\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u884C` };
  const next = String(value ?? "");
  if ((rows[at].c[col] ?? "") === next) return { ok: false, code: "NO_CHANGE", message: `\u7B2C ${at + 1} \u884C\u300C${columns[col]}\u300D\u672C\u6765\u5C31\u662F\u300C${next}\u300D` };
  const before = String(rows[at].c[col] ?? "");
  const cells = rows[at].c.slice();
  while (cells.length < columns.length) cells.push("");
  cells[col] = next;
  const touched = Array.from(/* @__PURE__ */ new Set([...rows[at].touched ?? [], col]));
  rows[at] = fillAfterCellEdit({ ...rows[at], c: cells, touched }, col, materialRulesSync() ?? [], touched);
  return {
    ok: true,
    nodes: commit(nodes, tableId, rows),
    message: `\u5DF2\u628A\u7B2C ${at + 1} \u884C\u300C${columns[col]}\u300D\u4ECE\u300C${before}\u300D\u6539\u6210\u300C${next}\u300D`,
    rids: [rid]
  };
}
function appendRow(nodes, tableId, values) {
  const table = nodes.find((n) => n.id === tableId);
  if (!table || !isRowTable(table)) return { ok: false, code: "NOT_TABLE", message: "\u8FD9\u5F20\u5361\u4E0D\u662F\u6838\u5BF9\u8868 / \u7528\u6599\u8868" };
  const columns = headersOf(table);
  let cells = columns.map(() => "");
  if (Array.isArray(values)) {
    cells = columns.map((_c, i) => String(values[i] ?? ""));
  } else if (values && typeof values === "object") {
    const bad = [];
    for (const [k, v] of Object.entries(values)) {
      const i = columnIndexOf(columns, k);
      if (i < 0) bad.push(k);
      else cells[i] = String(v ?? "");
    }
    if (bad.length) return { ok: false, code: "BAD_COLUMN", message: `\u6CA1\u6709\u8FD9\u4E9B\u5217\uFF1A${bad.join("\u3001")}\u3002\u53EF\u7528\u5217\uFF1A${columns.join("\u3001")}` };
  }
  if (cells.every((c) => !c.trim())) return { ok: false, code: "EMPTY", message: "\u65B0\u884C\u7684\u5185\u5BB9\u662F\u7A7A\u7684" };
  const rows = rowsOf(table);
  const card = newUserRow(columns, rows.map((r) => r.rid), cells);
  rows.push({ rid: card.rid, c: card.c.slice() });
  return { ok: true, nodes: commit(nodes, tableId, rows), message: `\u5DF2\u5728\u672B\u5C3E\u8FFD\u52A0\u7B2C ${rows.length} \u884C`, rids: [card.rid] };
}
function deleteRowsByRid(nodes, tableId, rids) {
  const table = nodes.find((n) => n.id === tableId);
  if (!table || !isRowTable(table)) return { ok: false, code: "NOT_TABLE", message: "\u8FD9\u5F20\u5361\u4E0D\u662F\u6838\u5BF9\u8868 / \u7528\u6599\u8868" };
  const doomed = new Set(rids.map((r) => String(r ?? "")).filter(Boolean));
  const rows = rowsOf(table);
  const hit = rows.filter((r) => doomed.has(r.rid));
  if (!hit.length) return { ok: false, code: "ROW_GONE", message: "\u8981\u5220\u7684\u884C\u90FD\u4E0D\u5728\u8FD9\u5F20\u8868\u91CC\uFF08\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u6216\u91CD\u5EFA\uFF09\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u884C" };
  let out = commit(nodes, tableId, rows.filter((r) => !doomed.has(r.rid)));
  const roots = /* @__PURE__ */ new Set();
  for (const r of hit) {
    const src = r.src;
    if (src?.nodeId && src.nodeId !== tableId) roots.add(src.nodeId);
  }
  if (roots.size) {
    out = out.map((n) => {
      if (!roots.has(n.id)) return n;
      const biz = businessOf(n);
      if (!Array.isArray(biz?.rows)) return n;
      const kept = biz.rows.filter((r) => !doomed.has(String(r?.rid ?? "")));
      return kept.length === biz.rows.length ? n : withBusiness(n, { rows: kept });
    });
  }
  return { ok: true, nodes: out, message: `\u5DF2\u5220\u9664 ${hit.length} \u884C\uFF08\u6E90\u5934\u56FE\u7EB8\u91CC\u7684\u540C\u4E00\u884C\u4E00\u5E76\u5220\u9664\uFF09`, rids: hit.map((r) => r.rid) };
}
function readRows(node, opts = {}) {
  const columns = headersOf(node);
  const source = rowsOf(node);
  const want = Array.isArray(opts.columns) ? opts.columns.map((c) => columnIndexOf(columns, c)).filter((i) => i >= 0) : [];
  const offset = Math.max(0, Math.floor(Number(opts.offset) || 0));
  const limit = Math.max(1, Math.min(200, Math.floor(Number(opts.limit) || 50)));
  const q = String(opts.match ?? "").trim();
  const all = source.map((r, i) => ({ r, i })).filter(({ r }) => !q || r.c.some((v) => String(v ?? "").includes(q)));
  return {
    columns: want.length ? want.map((i) => columns[i]) : columns,
    total: all.length,
    offset,
    rows: all.slice(offset, offset + limit).map(({ r, i }) => {
      const v = rowView(columns, r);
      if (want.length) v.cells = Object.fromEntries(want.map((k) => [columns[k], v.cells[columns[k]]]));
      return { index: i + 1, ...v };
    })
  };
}

// src/app/editor/business/transform/transformParams.ts
var TRANSFORM_ROLE = "transform";
function withTransform(node, patch) {
  return withBusiness(node, { role: TRANSFORM_ROLE, ...patch });
}
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}
function setTransformOps(node, ops) {
  return withTransform(node, {
    transform: { ops: ops.slice(), at: Date.now() }
  });
}

// src/app/editor/business/transform/transformSpec.ts
var trim = (s) => String(s == null ? "" : s).trim();
var round2 = (n) => Math.round(n * 100) / 100;
var joinLenBase = (len, base2) => Number(base2) > 0 ? `${len}#${base2}` : String(len);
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
function removeSpecFrom(list, spec) {
  const src = Array.isArray(list) ? list : [];
  const next = src.filter((s) => s !== spec);
  return { list: sortSpecs(next), matched: next.length !== src.length };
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

// src/app/editor/business/transform/transformOps.ts
function opKey(op) {
  switch (op.type) {
    case "deleteSpec":
      return `deleteSpec|${op.spec}`;
    case "multiplySpec":
      return `multiplySpec|${op.spec}`;
    case "filterPart":
      return `filterPart|${op.part}`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `adjustSize|${op.spec ?? ""}|${op.delta}`;
    case "setPrice":
      return `setPrice|${op.category}|${op.name ?? ""}`;
    /* 自动（排版给的）与手工的 setUtil 是两类，键必须区分 ——
       否则手工那条会被自动的当成"同键已存在"而互相覆盖 */
    case "setUtil":
      return `setUtil|${op.category}|${op.name ?? ""}|${op.desc ?? ""}`;
    default:
      return String(op.type ?? "");
  }
}
function isAccumulative(op) {
  return op.type === "adjustSize" || op.type === "adjustSizeBySpec";
}
function isOverwriting(op) {
  return op.type === "deleteSpec" || op.type === "multiplySpec" || op.type === "setPrice" || op.type === "setUtil";
}
function isBlockedWhenPresent(op) {
  return op.type === "filterPart";
}
function isEmptyOp(op) {
  switch (op.type) {
    case "deleteSpec":
      return !op.spec;
    case "multiplySpec":
      return !op.spec || !(Number(op.factor) > 1);
    case "filterPart":
      return !op.part;
    case "adjustSize":
    case "adjustSizeBySpec":
      return !Number(op.delta);
    case "setPrice":
      return !op.category || !Number.isFinite(Number(op.price));
    case "setUtil":
      return !op.category || !(Number(op.util) > 0);
    default:
      return true;
  }
}
function mergeTransformOp(list, op) {
  const src = list.slice();
  if (isEmptyOp(op)) return src;
  if (isAccumulative(op)) return [...src, op];
  const key = opKey(op);
  const idx = src.findIndex((t) => opKey(t) === key);
  if (idx < 0) return [...src, op];
  if (isBlockedWhenPresent(op)) return src;
  if (isOverwriting(op)) {
    const next = src.slice();
    next[idx] = op;
    return next;
  }
  return [...src, op];
}
function mergeTransformOpWithOutcome(list, op) {
  const next = mergeTransformOp(list, op);
  if (isEmptyOp(op)) return { list: next, kind: "empty", index: -1 };
  if (next.length > list.length) return { list: next, kind: "added", index: next.length - 1 };
  const key = opKey(op);
  const index = list.findIndex((t) => opKey(t) === key);
  const same = index >= 0 && JSON.stringify(list[index]) === JSON.stringify(op);
  return { list: next, kind: isBlockedWhenPresent(op) || same ? "skipped" : "replaced", index };
}
function mergeNotice(kind, index, op) {
  if (kind === "replaced") return `\u5DF2\u6539\u5199\u7B2C ${index + 1} \u6761\u300C${transformLabel(op)}\u300D\uFF08\u540C\u6761\u4EF6\u53EA\u4FDD\u7559\u4E00\u6761\uFF0C\u6267\u884C\u4F4D\u7F6E\u4E0D\u53D8\uFF09`;
  if (kind === "skipped") return `\u7B2C ${index + 1} \u6761\u5DF2\u7ECF\u662F\u300C${transformLabel(op)}\u300D\uFF0C\u6CA1\u6709\u91CD\u590D\u6DFB\u52A0`;
  if (kind === "empty") return "\u53C2\u6570\u4E0D\u5B8C\u6574\uFF0C\u6CA1\u6709\u6DFB\u52A0";
  return "";
}
function transformLabel(t) {
  switch (t.type) {
    case "deleteSpec":
      return `\u5220\u300C${t.spec}\u300D`;
    case "multiplySpec":
      return `\u300C${t.spec}\u300D\xD7${t.factor}`;
    case "filterPart":
      return `\u53EA\u7B97\u300C${t.part}\u300D`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `\u5C3A\u5BF8 ${t.delta > 0 ? "+" : ""}${t.delta}${t.spec ? `\uFF08${t.spec}\uFF09` : ""}`;
    case "setPrice":
      return `\u4EF7 ${t.category}${t.name ? "/" + t.name : ""} = ${t.price}`;
    case "setUtil":
      return `\u5229\u7528\u7387 ${t.category}${t.name ? " / " + t.name : ""}${t.desc ? " / " + t.desc : ""} = ${Math.round((Number(t.util) || 0) * 100)}%`;
    default:
      return String(t.type ?? "");
  }
}
function normalizeOp(op) {
  if (isEmptyOp(op)) return null;
  switch (op.type) {
    case "deleteSpec":
    case "filterPart":
      return op;
    case "multiplySpec": {
      const f2 = Math.min(Math.max(Math.floor(Number(op.factor) || 2), 2), 9);
      return { ...op, factor: f2 };
    }
    case "adjustSize":
    case "adjustSizeBySpec":
      return { ...op, delta: round2(Number(op.delta)) };
    case "setPrice":
      return { ...op, price: round2(Number(op.price)) };
    case "setUtil":
      return { ...op, util: Number(op.util) };
    // 小数（0.85）
    default:
      return null;
  }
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
  const base2 = materialKindOf(category);
  if (base2 !== "unknown") return base2;
  const pick = assigned?.[String(category ?? "").trim() || "\u672A\u5206\u7C7B"];
  return pick && pick !== "unknown" ? pick : "unknown";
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
var isPassthroughRow = (r, i) => i === 0 || !r || r.length < 10;
function mapDataRows(data, fn) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r = data[i];
    if (isPassthroughRow(r, i)) {
      out.push(r);
      continue;
    }
    const next = fn(r);
    if (next) out.push(next);
  }
  return out;
}
var cloneRow = (r) => r.slice();
var ID_SLOT = REVIEW_HEADERS.length;
function deriveRowId(row, suffix) {
  if (row.length > ID_SLOT && row[ID_SLOT]) row[ID_SLOT] = `${row[ID_SLOT]}#${suffix}`;
}
function expandSpecRows(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r = data[i];
    if (isPassthroughRow(r, i)) {
      out.push(r);
      continue;
    }
    const splits = splitSpecs(r[COL.split]);
    if (splits.length <= 1) {
      out.push(r);
      continue;
    }
    const Q = parseFloat(r[COL.qty]) || 0;
    const per = Q / splits.length;
    const seen = /* @__PURE__ */ new Map();
    for (const s of splits) {
      const row = cloneRow(r);
      row[COL.qty] = String(per);
      row[COL.split] = s;
      const k = (seen.get(s) ?? 0) + 1;
      seen.set(s, k);
      deriveRowId(row, k === 1 ? s : `${s}~${k}`);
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
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.length === 0 || !splits.includes(spec)) return r;
    const rest = splits.filter((s) => s !== spec);
    if (rest.length === 0) return null;
    const row = cloneRow(r);
    const Q = parseFloat(row[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row[COL.qty] = String(Q * (rest.length / splits.length));
    row[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row;
  });
}
function multiplySpec(data, spec, factor, overrideSpecs) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (!splits.includes(spec)) return r;
    const grown = expandSpecList(splits, spec, factor, overrideSpecs);
    if (!grown.matched || !grown.changed) return r;
    const Q = parseFloat(r[COL.qty]) || 0;
    const row = cloneRow(r);
    row[COL.split] = grown.list.join("\uFF0C");
    row[COL.qty] = String(Q / splits.length * grown.list.length);
    return row;
  });
}
function filterPart(data, part) {
  if (!part) return data;
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.includes("\u5168\u5957")) return r;
    if (classifyPart(r[COL.subPart]) === part) return r;
    return null;
  });
}
function adjustSize(data, delta, spec) {
  if (!delta) return data;
  const source = spec ? expandSpecRows(data) : data;
  return mapDataRows(source, (r) => {
    if (spec && !splitSpecs(r[COL.split]).includes(spec)) return r;
    const bb = trim(r[COL.board]);
    if (bb === "G" || !bb) return r;
    const row = cloneRow(r);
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
  return mapDataRows(data, (r) => {
    if (trim(r[COL.category]) !== cat) return r;
    if (nm && trim(r[COL.name]) !== nm) return r;
    const row = cloneRow(r);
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
  return mapDataRows(data, (r) => {
    if (trim(r[COL.category]) !== cat) return r;
    if (nm && trim(r[COL.name]) !== nm) return r;
    if (ds) {
      const rp = parseRemarkParams(String(r[COL.remark] ?? ""), cat);
      if (materialDescOf(materialKindOf(cat), r, rp) !== ds) return r;
    }
    const row = cloneRow(r);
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
function applyReviewTransforms(reviewData, transforms) {
  if (!reviewData) return reviewData;
  const out = { ...reviewData };
  let specList = splitSpecs(reviewData.productSpec);
  let deltaTotal = 0;
  for (const t of transforms ?? []) {
    if (!t) continue;
    if (t.type === "deleteSpec" && t.spec) {
      const r = removeSpecFrom(specList, t.spec);
      if (!r.matched) continue;
      specList = r.list;
      const seg = Number(t.segmentLength);
      if (Number.isFinite(seg) && seg) deltaTotal -= seg;
    } else if (t.type === "multiplySpec" && t.spec) {
      const r = expandSpecList(specList, t.spec, t.factor, t.overrideSpecs);
      if (!r.matched || !r.changed) continue;
      specList = r.list;
      const seg = Number(t.segmentLength);
      if (Number.isFinite(seg) && seg) deltaTotal += seg;
    } else if ((t.type === "adjustSize" || t.type === "adjustSizeBySpec") && t.delta) {
      const n = t.spec ? 1 : specList.length || 1;
      deltaTotal += t.delta * n;
    }
  }
  out.productSpec = specList.join("+");
  const sizeText = String(reviewData.productSize || "").trim();
  const sizeMatch = sizeText.match(/(\d+(?:\.\d+)?)/);
  if (sizeMatch && deltaTotal !== 0) {
    const newLen = parseFloat(sizeMatch[1]) + deltaTotal;
    out.productSize = sizeText.replace(sizeMatch[1], String(round2(Math.max(0, newLen))));
  }
  return out;
}
function applyTransformsToRows(rows, transforms) {
  const head = new Array(ID_SLOT).fill("");
  const body = rows.map((r) => {
    const c = new Array(ID_SLOT);
    for (let i = 0; i < ID_SLOT; i += 1) {
      const v = r.c?.[i];
      c[i] = v == null ? "" : String(v);
    }
    c.push(String(r.rid ?? ""));
    return c;
  });
  const out = applyTransforms([head, ...body], transforms).slice(1);
  return out.map((row) => ({ rid: String(row[ID_SLOT] ?? ""), c: row.slice(0, ID_SLOT) }));
}
function dataRowsOf(data) {
  return data.filter((r, i) => !isPassthroughRow(r, i));
}
var tableSig = (d) => d.map((r) => r.join("")).join("");
function noEffectReason(data, t) {
  const rows = dataRowsOf(data);
  const hasSpec = (spec) => rows.some((r) => splitSpecs(r[COL.split]).includes(spec));
  switch (t.type) {
    case "deleteSpec":
      return hasSpec(t.spec) ? `\u5220\u300C${t.spec}\u300D\u540E\u6570\u636E\u6CA1\u6709\u53D8\u5316` : `\u6B64\u65F6\u6CA1\u6709\u4EFB\u4F55\u884C\u7684\u300C\u62C6\u5206\u300D\u91CC\u542B\u300C${t.spec}\u300D\uFF08\u4E0A\u6E38\u6539\u540D\u6216\u5DF2\u88AB\u524D\u9762\u7684\u64CD\u4F5C\u5220\u6389\uFF09`;
    case "multiplySpec":
      return hasSpec(t.spec) ? `\u300C${t.spec}\u300D\xD7${t.factor} \u540E\u89C4\u683C\u6CA1\u6709\u53D8\u5316` : `\u6B64\u65F6\u6CA1\u6709\u4EFB\u4F55\u884C\u7684\u300C\u62C6\u5206\u300D\u91CC\u542B\u300C${t.spec}\u300D\uFF08\u4E0A\u6E38\u6539\u540D\u6216\u5DF2\u88AB\u524D\u9762\u7684\u64CD\u4F5C\u5220\u6389\uFF09`;
    case "filterPart":
      return `\u6240\u6709\u884C\u672C\u6765\u5C31\u662F\u300C${t.part}\u300D\u7C7B\u6216\u300C\u5168\u5957\u300D\uFF0C\u6CA1\u6709\u53EF\u53BB\u6389\u7684\u884C`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `\u6CA1\u6709\u53EF\u6539\u957F\u5EA6\u7684\u884C\uFF1A\u53EA\u6539\u300C\u5305\u677F\u300D\u5217\u6709\u6570\u4E14\u4E0D\u662F G \u7684\u884C${t.spec ? `\uFF0C\u5E76\u4E14\u300C\u62C6\u5206\u300D\u8981\u542B\u300C${t.spec}\u300D` : ""}`;
    case "setPrice": {
      const hit = rows.some((r) => trim(r[COL.category]) === trim(t.category) && (!t.name || trim(r[COL.name]) === trim(t.name)));
      const who = `${t.category}${t.name ? " / " + t.name : ""}`;
      return hit ? `\u300C${who}\u300D\u7684\u5355\u4EF7\u672C\u6765\u5C31\u662F ${t.price}` : `\u6B64\u65F6\u6CA1\u6709\u300C${who}\u300D\u7684\u884C\uFF08\u4E0A\u6E38\u6539\u540D\u6216\u5DF2\u88AB\u524D\u9762\u7684\u64CD\u4F5C\u5220\u6389\uFF09`;
    }
    case "setUtil": {
      const who = `${t.category}${t.name ? " / " + t.name : ""}${t.desc ? " / " + t.desc : ""}`;
      const hitCat = rows.some((r) => trim(r[COL.category]) === trim(t.category) && (!t.name || trim(r[COL.name]) === trim(t.name)));
      return hitCat ? `\u300C${who}\u300D\u6CA1\u6709\u53EF\u6539\u7684\u884C\uFF08\u7269\u6599\u63CF\u8FF0\u5BF9\u4E0D\u4E0A\uFF0C\u6216\u5229\u7528\u7387\u672C\u6765\u5C31\u662F ${Number((Number(t.util) * 100).toFixed(2))}%\uFF09` : `\u6B64\u65F6\u6CA1\u6709\u300C${who}\u300D\u7684\u884C\uFF08\u4E0A\u6E38\u6539\u540D\u6216\u5DF2\u88AB\u524D\u9762\u7684\u64CD\u4F5C\u5220\u6389\uFF09`;
    }
    default:
      return "\u65E0\u6CD5\u8BC6\u522B\u7684\u64CD\u4F5C";
  }
}
function diagnoseTransforms(table1Data, transforms) {
  let data = table1Data;
  const reports = [];
  for (const t of transforms ?? []) {
    if (!t) {
      reports.push({ effective: false, warning: "\u8FD9\u6761\u64CD\u4F5C\u6570\u636E\u635F\u574F\uFF0C\u5DF2\u8DF3\u8FC7" });
      continue;
    }
    const next = applyTransforms(data, [t]);
    const baseline = (t.type === "adjustSize" || t.type === "adjustSizeBySpec") && t.spec ? expandSpecRows(data) : data;
    const effective = next.length !== baseline.length || tableSig(next) !== tableSig(baseline);
    if (!effective) {
      reports.push({ effective: false, warning: noEffectReason(data, t) });
    } else if (t.type === "filterPart" && !dataRowsOf(data).some((r) => classifyPart(r[COL.subPart]) === t.part)) {
      reports.push({ effective: true, warning: `\u4E0A\u6E38\u6CA1\u6709\u300C${t.part}\u300D\u7C7B\u90E8\u4EF6\uFF0C\u7ED3\u679C\u53EA\u5269\u300C\u5168\u5957\u300D\u884C` });
    } else {
      reports.push({ effective: true });
    }
    data = next;
  }
  return { data, reports };
}

// src/app/editor/business/bom/table1.ts
function table1Of(rows) {
  const width = REVIEW_HEADERS.length;
  const body = rows.map((row) => {
    const cells = row.c ?? [];
    const out = new Array(width);
    for (let i = 0; i < width; i += 1) {
      const v = cells[i];
      out[i] = v == null ? "" : String(v);
    }
    return out;
  });
  return [REVIEW_HEADERS.slice(), ...body];
}

// src/app/editor/business/contour/frames.ts
function framesOf(data) {
  const frames = data?.frames;
  return Array.isArray(frames) ? frames : [];
}
function allContours(frames) {
  return frames.flatMap((f2) => f2.contours ?? []);
}
function frameOfContour(frames, contourId) {
  if (!contourId) return null;
  for (const frame of frames) {
    if ((frame.contours ?? []).some((c) => c.id === contourId)) return frame;
  }
  return null;
}
function withFramePatch(node, frameId, patch) {
  const data = businessOf(node)?.contour;
  const frames = framesOf(data).map((f2) => f2.id === frameId ? { ...f2, ...patch } : f2);
  return withBusiness(node, { contour: { ...data ?? {}, frames } });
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
    const produce = producers.get(nodeTypeOf(upstream));
    if (!produce) continue;
    for (const source of produce(upstream, ctx)) {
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

// src/app/editor/business/groupRules.ts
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

// src/app/editor/business/layout/virtualStrip.ts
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

// src/app/editor/business/layout/engineGeometry.ts
var import_polygon_clipping = __toESM(require_polygon_clipping_cjs(), 1);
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
  const after2 = engineRingIssue(outer);
  if (after2) return { ok: false, reason: `${issue}\uFF0C\u5408\u5E76\u540E\u4ECD\u4E0D\u5408\u683C\uFF1A${after2}` };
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
function isCurrentDigest(digest) {
  return !!digest && (digest.startsWith(SENDABLE_PREFIX) || digest.startsWith(SKIPPED_PREFIX));
}

// src/app/editor/business/layout/params.ts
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
function changedRowsOf(ledger, current) {
  if (!ledger?.rows) return [];
  const out = [];
  current.forEach((r, i) => {
    const e = ledger.rows[r.rid];
    if (e && e.rowHash !== ledgerRowHash(r.c, ledger.v)) out.push(i + 1);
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
  current.forEach((r, i) => {
    const n = i + 1;
    const e = ledger.rows[r.rid];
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
    const u = Number(r.c[COL.utilization]);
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
    parts: b.rows.map((r) => ({
      rid: r.rid,
      name: String(r.c[COL.subPart] ?? "").trim() || String(r.c[COL.name] ?? "").trim(),
      size: String(r.c[COL.size] ?? "").trim(),
      qty: Math.max(0, Number(r.c[COL.qty]) || 0)
    }))
  }));
}
function woodPlanRowsOf(groups) {
  const out = [];
  for (const g of groups) {
    const picked = new Set(g.parts.map((p) => p.rid));
    for (const r of g.rows) if (picked.has(r.rid)) out.push(r.c.slice());
  }
  return out;
}

// src/app/editor/business/layout/buckets.ts
function filterBuckets(groups, excluded) {
  if (!excluded || excluded.length === 0) return groups;
  const set = new Set(excluded);
  return groups.filter((g) => !set.has(g.key));
}
function toggleExcluded(excluded, key) {
  const list = excluded ?? [];
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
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
function setBucketRows(selection, bucketKey, rids) {
  return { ...selection ?? {}, [bucketKey]: [...rids] };
}
function invertBucketRows(selection, bucketKey, allRids) {
  const cur = selection?.[bucketKey];
  const picked = new Set(Array.isArray(cur) ? cur : allRids);
  return setBucketRows(selection, bucketKey, allRids.filter((r) => !picked.has(r)));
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
  const base2 = norm(angleDeg);
  let best = base2;
  let bestArea = areaAt(base2);
  for (let d = -spanDeg; d <= spanDeg + 1e-9; d += stepDeg) {
    const a = norm(base2 + d);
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
  const r = Array.isArray(row) ? row : [];
  const name = String(r[C_NAME] || "").trim();
  return {
    idx,
    row: r,
    // ★ 用料表**行身份**（rid）：从交接一路带到这里 —— 导出时用它把「轮廓 ↔ 用料表行」绑死。
    //   为什么不能用名称：用料表里的名称会被用户改（实测：9MM夹板 → 8MM），一改就断。
    rowId: String(rowId || ""),
    name,
    // 物料名称
    category: String(r[C_CAT] || "").trim(),
    // 物料类别（导出文件名模板变量用）
    subName: String(r[C_SUB] || "").trim() || name,
    // 子部件名称（空则退回物料名称）
    sizeText: regularSizeText(String(r[C_SIZE] || "").trim()),
    // 常规尺寸（去掉"空…"挖空段）
    unit,
    qty: parseQty(r[C_QTY]),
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
  const r = finite(c.cornerRadius);
  if (r > 0 && closed && points.length >= 3) {
    const cmds2 = roundedCornerCommands(points, true, r);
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
function calibrationOf(c, longMm) {
  if (!(finite(longMm) > 0)) return null;
  const r = rectifyPixels(outlinePixelsOf(c));
  if (!r) return null;
  const pxLong = Math.max(r.box.w, r.box.h);
  return pxLong > 0 ? longMm / pxLong : null;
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
  const byRid = new Map(rows.map((r) => [r.rid, r]));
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
        const sibling = earlier.find((r) => String(r.splitOf ?? "") === splitOf);
        info = !sibling || sameIdentityCells(row, sibling) ? { partKey: splitOf, inferred: false, boxBorrowed: false } : own;
      }
    } else if (!splitOf && isUserMadeRow(row)) {
      const key = boxKeyOf(row);
      const twin = key ? earlier.find((r) => boxKeyOf(r) === key && sameIdentityCells(r, row)) : void 0;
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
    const owner = group.find((r) => !isUserMadeRow(r)) ?? group[0];
    for (const row of group) {
      if (row === owner || !isUserMadeRow(row)) continue;
      const info = out.get(row.rid);
      if (!info || info.partKey !== row.rid) continue;
      out.set(row.rid, { ...info, boxBorrowed: true });
    }
  }
  return out;
}
function mergePartRows(rows) {
  const order = [];
  const groups = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const key = String(r.partKey || r.rid);
    const list = groups.get(key);
    if (list) list.push(r);
    else {
      groups.set(key, [r]);
      order.push(key);
    }
  }
  return order.map((partKey) => {
    const members = groups.get(partKey);
    const rep = members.find((r) => r.rid === partKey) ?? members[0];
    const qtys = members.map((r) => parseQty(r.c?.[COL.qty]));
    const total = qtys.reduce((a, b) => a + b, 0);
    const box = (normalizeBox2(rep.box) ? rep : members.find((r) => normalizeBox2(r.box)))?.box;
    const c = (rep.c ?? []).slice();
    if (members.length > 1) c[COL.qty] = String(total);
    return {
      partKey,
      /* 代表行的 boxBorrowed 随行带出：合件组的代表行是原行（不借），独立的复制行自己就是代表行 */
      row: { rid: partKey, c, ...box ? { box } : {}, partKey, ...rep.boxBorrowed ? { boxBorrowed: true } : {} },
      rows: members,
      qtys,
      total,
      inferred: members.some((r) => r.partInferred)
    };
  });
}
function findPart(parts, rid) {
  const id = String(rid ?? "").trim();
  if (!id) return null;
  return parts.find((p) => p.partKey === id) ?? parts.find((p) => p.rows.some((r) => r.rid === id)) ?? null;
}

// src/app/editor/business/contour/row-binding.ts
var ROW_UNIT = "cm";
function boundRidOf(contour) {
  const rid = String(contour?.partRowId ?? "").trim();
  return rid || null;
}
function bindingStateOf(contour, rows) {
  const rid = boundRidOf(contour);
  if (!rid) return { state: "unbound", row: null, part: null, borrowed: false, suggestion: null };
  const parts = mergePartRows(Array.isArray(rows) ? rows : []);
  const part = findPart(parts, rid);
  return part ? { state: "ok", row: part.row, part, borrowed: !!part.row.boxBorrowed, suggestion: null } : { state: "stale", row: null, part: null, borrowed: false, suggestion: rebindCandidateOf(parts, contour ?? {}) };
}
function rebindCandidateOf(parts, snap) {
  const name = String(snap.partName ?? "").trim();
  const label = String(snap.label ?? "").trim();
  const w = Number(snap.physicalWidth) || 0;
  const h = Number(snap.physicalHeight) || 0;
  if (!name || !(w > 0 && h > 0)) return null;
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const hits = parts.filter((p) => {
    const c = p.row.c;
    if (String(c[COL.name] ?? "").trim() !== name) return false;
    if (label && label !== name && String(c[COL.subPart] ?? "").trim() !== label) return false;
    const ref = rowSizeRefOf(c);
    return !!ref && (near(ref.wMm, w) && near(ref.hMm, h) || near(ref.wMm, h) && near(ref.hMm, w));
  });
  return hits.length === 1 ? hits[0] : null;
}
function rowSizeRefOf(cells) {
  const part = rowsToParts({ rows: [Array.isArray(cells) ? [...cells] : []] })[0];
  const p = buildApplyPatch({ sizeText: part?.sizeText ?? "", unit: ROW_UNIT, sizeOnly: true });
  const w = Number(p.physicalWidth) || 0;
  const h = Number(p.physicalHeight) || 0;
  return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "row" } : null;
}
function contourPartInputOf(contour, rows, mmPerPx) {
  const st = bindingStateOf(contour, rows);
  const stored = Math.max(1, Math.round(Number(contour.copyCount) || 1));
  if (st.state === "ok" && st.part) {
    return {
      opts: { mmPerPx, ref: rowSizeRefOf(st.part.row.c) },
      qty: st.part.total || stored,
      bound: true,
      ...rowNamesOf(st.part.row.c)
    };
  }
  return { opts: { mmPerPx, ref: cardSizeRefOf(contour) }, qty: stored, bound: false, ...storedNamesOf(contour) };
}
function rowNamesOf(cells) {
  const part = rowsToParts({ rows: [Array.isArray(cells) ? [...cells] : []] })[0];
  const p = buildApplyPatch({ name: part?.name, subName: part?.subName, sizeOnly: true });
  return { label: String(p.label ?? ""), partName: String(p.partName ?? "") };
}
function storedNamesOf(contour) {
  return { label: String(contour.label ?? "").trim(), partName: String(contour.partName ?? "").trim() };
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
var waiting = (p) => !!p.geoLoading && !partSignatureOf(p);
function resultFreshnessOf(result, current) {
  const fp = result.inputFingerprint;
  if (!fp || fp.v !== 1 && fp.v !== 2) return { state: "stale", reasons: ["\u8FD9\u4EFD\u7ED3\u679C\u662F\u65E7\u7248\u672C\u6392\u7684\uFF08\u6CA1\u6709\u8F93\u5165\u8BB0\u5F55\uFF09\uFF0C\u8BF7\u91CD\u6392"] };
  if (!current.group) return { state: "stale", reasons: ["\u8FD9\u4E2A\u6876\u73B0\u5728\u6CA1\u6709\u96F6\u4EF6\u4E86\uFF08\u884C\u88AB\u5220\u3001\u6539\u4E86\u7C7B\u522B / \u540D\u79F0 / \u89C4\u683C\uFF0C\u6216\u88AB\u6392\u9664\uFF09"] };
  const reasons = [];
  const now = paramsSnapshotOf(current.params, current.containers);
  const diffs = Object.keys(PARAM_LABELS).filter((k) => String(fp.params[k]) !== String(now[k])).map((k) => `${PARAM_LABELS[k]} ${valueText(fp.params[k])} \u2192 ${valueText(now[k])}`);
  if (diffs.length) reasons.push(`\u53C2\u6570\u6539\u4E86\uFF1A${diffs.join("\u3001")}`);
  const containersNow = fp.v === 2 ? containersDigestOf(current.containers) : legacyContainersHashOf(current.containers);
  if (fp.containers !== containersNow) reasons.push("\u76AE\u5F20\uFF08\u5BB9\u5668\uFF09\u6362\u4E86");
  const pending = fp.v === 2 ? partReasonsV2(fp, current.group, reasons) : legacyPartReasons(fp, result, current.group, reasons);
  if (reasons.length) return { state: "stale", reasons };
  if (pending) return { state: "checking", reason: `${pending} \u4E2A\u96F6\u4EF6\u7684\u51E0\u4F55\u8FD8\u5728\u52A0\u8F7D\uFF0C\u52A0\u8F7D\u5B8C\u81EA\u52A8\u6838\u5BF9` };
  return { state: "fresh" };
}
function partReasonsV2(fp, group, reasons) {
  const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
  let shape = 0;
  let qty = 0;
  let size = 0;
  let orient = 0;
  let gone = 0;
  let noGeo = 0;
  let pending = 0;
  for (const [rid, was] of Object.entries(fp.parts)) {
    const p = partByRid.get(rid);
    if (!p) {
      gone += 1;
      continue;
    }
    const sig = partSignatureOf(p);
    if (!sig) {
      if (p.geoLoading) pending += 1;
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
    else if (p.geoLoading) pending += 1;
  }
  if (shape) reasons.push(`\u96F6\u4EF6\u5F62\u72B6\u6539\u4E86 ${shape} \u4E2A`);
  if (qty) reasons.push(`\u96F6\u4EF6\u6570\u91CF\u6539\u4E86 ${qty} \u4E2A`);
  if (size) reasons.push(`\u96F6\u4EF6\u5C3A\u5BF8\u6539\u4E86 ${size} \u4E2A`);
  if (orient) reasons.push(`\u96F6\u4EF6\u671D\u5411\uFF08\u65CB\u8F6C / \u955C\u50CF\uFF09\u6539\u4E86 ${orient} \u4E2A`);
  if (noGeo) reasons.push(`${noGeo} \u4E2A\u96F6\u4EF6\u73B0\u5728\u7F3A\u51E0\u4F55`);
  if (gone) reasons.push(`${gone} \u4E2A\u96F6\u4EF6\u5DF2\u4E0D\u5728\u672C\u6876`);
  if (added) reasons.push(`\u65B0\u589E ${added} \u4E2A\u96F6\u4EF6\u6CA1\u6392`);
  return pending;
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
function legacyPartReasons(fp, result, group, reasons) {
  const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
  let shapeChanged = 0;
  let gone = 0;
  let noGeo = 0;
  let orientChanged = 0;
  let pending = 0;
  for (const [rid, h] of Object.entries(fp.parts)) {
    const p = partByRid.get(rid);
    if (!p) gone += 1;
    else if (!p.points) {
      if (p.geoLoading) pending += 1;
      else noGeo += 1;
    } else {
      if (legacyPartHashOf(p) !== h) shapeChanged += 1;
      if (orientOf(p) !== (fp.orient?.[rid] ?? "")) orientChanged += 1;
    }
  }
  const added = group.parts.filter((p) => p.points && !(p.rid in fp.parts)).length;
  pending += group.parts.filter((p) => waiting(p) && !(p.rid in fp.parts)).length;
  if (shapeChanged) reasons.push(`\u96F6\u4EF6\u5F62\u72B6\u6539\u4E86 ${shapeChanged} \u4E2A`);
  if (orientChanged) reasons.push(`\u96F6\u4EF6\u671D\u5411\uFF08\u65CB\u8F6C / \u955C\u50CF\uFF09\u6539\u4E86 ${orientChanged} \u4E2A`);
  if (noGeo) reasons.push(`${noGeo} \u4E2A\u96F6\u4EF6\u73B0\u5728\u7F3A\u51E0\u4F55`);
  if (gone) reasons.push(`${gone} \u4E2A\u96F6\u4EF6\u5DF2\u4E0D\u5728\u672C\u6876`);
  if (added) reasons.push(`\u65B0\u589E ${added} \u4E2A\u96F6\u4EF6\u6CA1\u6392`);
  const changed = changedRowsOf(result.usageLedger, group.rows);
  if (changed.length) reasons.push(`\u6838\u5BF9\u8868\u6539\u4E86 ${changed.length} \u884C\uFF08\u5C3A\u5BF8 / \u6570\u91CF / \u5907\u6CE8\u7B49\uFF09`);
  return pending;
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
  const L2 = Number(input.plateL) || 0;
  if (!(L2 > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u677F\u957F\uFF08costproPlateL\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392";
  const n = Number(input.sheets) || input.plates.length || 0;
  if (!(n > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u7528\u677F\u5F20\u6570\uFF0C\u8BF7\u91CD\u6392";
  const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return { n, L: L2, lastUsed };
}
function hideUsage(input) {
  if (input.mode !== "sheets") return fail("\u5934\u5C42\u725B\u76AE\u8981\u6309\u76AE\u5F20\uFF08\u677F\u6750\u6A21\u5F0F\uFF09\u6392\u7248\u624D\u80FD\u7B97 SF \u7528\u91CF\uFF0C\u8FD9\u4EFD\u7ED3\u679C\u662F\u5377\u6750\u6A21\u5F0F");
  const version = Number(input.hideVersion) || 0;
  if (!(version > 0)) return fail("\u5907\u6CE8\u91CC\u62FF\u4E0D\u5230\u725B\u76AE\u7248\u672C\u6570\uFF08\u5982 (95)\uFF09");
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
  const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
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
    formula: `\u725B\u76AE\u9010\u5F20\uFF08\u6EE1\u76AE=\u6574\u5F20\u9762\u79EF\uFF0C\u6CA1\u6392\u6EE1=\u96F6\u4EF6\u9762\u79EF\xF7\u586B\u5145\u5BC6\u5EA6\uFF09\uFF1A\u7248\u672C\u6570 ${version}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C${parts.join(" ")}` + (skipped > 0 ? `\uFF5C\u53E6\u6709 ${skipped} \u5F20\u76AE\u6CA1\u6392\u4EF6\uFF0C\u4E0D\u8BA1` : "")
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

// src/app/editor/business/productSpecOf.ts
function productSpecOf(sources) {
  const specs = sources.filter((s) => s.sourceKind === "spec");
  if (!specs.length) return null;
  const first = specs[0];
  const payload = first.payload;
  const spec = payload?.spec;
  if (!spec || typeof spec !== "object") return null;
  return { spec, sourceCount: specs.length, conflict: specs.length > 1 };
}

// src/app/editor/business/flow/transformProducer.ts
function rowsOf2(sources) {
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
var transformProducer = (node, ctx) => {
  const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
  const productSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "product") : [];
  const ops = transformOpsOf(node);
  const upstreamSpec = productSpecOf(productSources)?.spec ?? null;
  let contextSpec = null;
  if (upstreamSpec) {
    const t = applyReviewTransforms(
      {
        productSpec: String(upstreamSpec.productSpec ?? ""),
        productSize: String(upstreamSpec.productSize ?? "")
      },
      ops
    );
    contextSpec = {
      ...upstreamSpec,
      /* 用变换后的值覆盖；算不出来（返回空）则沿用上游原值，不把规格清空 */
      productSpec: t ? String(t.productSpec ?? "") : String(upstreamSpec.productSpec ?? ""),
      productSize: t ? String(t.productSize ?? "") : String(upstreamSpec.productSize ?? "")
    };
  }
  const specField = contextSpec ? { spec: contextSpec } : {};
  const upstream = rowsOf2(rowSources);
  if (!upstream) return [];
  const transformed = applyTransformsToRows(
    upstream.table.map((c, i) => ({ rid: upstream.rids[i], c })),
    ops
  );
  return transformed.map((row) => ({
    fromNodeId: node.id,
    /*
     * 真身 = 变换卡自己。
     * 变换会删行/拆行（拆出的子行 rid = 原rid#规格），产出的行已经不是上游那一份了，
     * 所以归属到变换卡；下游按真身分组时它就是独立一组（没有底图，imagePath 为空）。
     */
    ownerNodeId: node.id,
    fromPort: "rows",
    sourceKind: "rows",
    identity: row.rid,
    payload: { rid: row.rid, c: row.c, ...specField }
  }));
};

// src/app/editor/business/dxf/use-dxf-parts.ts
import { useEffect, useState, useSyncExternalStore } from "react";
var cache2 = /* @__PURE__ */ new Map();
var failed = /* @__PURE__ */ new Set();
function dxfPartsFailed(path) {
  return failed.has(path);
}
function cachedDxfParts(path) {
  if (!path) return null;
  return cache2.get(path) ?? null;
}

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

// src/app/editor/business/dxf/rowId.ts
function dxfRowIdOf(sha256, index) {
  return ridOfTaskRow(String(sha256 ?? ""), index);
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
var productImageProducer = (node) => {
  const biz = businessOf(node);
  const spec = biz?.spec;
  const hasSpec = !!spec && typeof spec === "object" && Object.keys(spec).length > 0;
  const out = [];
  const path = String(biz?.attachment?.path ?? "").trim();
  if (path) {
    out.push({
      fromNodeId: node.id,
      fromPort: "image",
      sourceKind: "image",
      identity: path,
      payload: {
        path,
        mimeType: String(biz?.attachment?.mimeType ?? "image/png"),
        ...hasSpec ? { spec } : {}
      }
    });
  }
  if (hasSpec) {
    out.push({
      fromNodeId: node.id,
      fromPort: "spec",
      sourceKind: "spec",
      identity: `spec:${node.id}`,
      payload: { spec }
    });
  }
  return out;
};
var dxfProducer = (node) => {
  const biz = businessOf(node);
  const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return [];
  const out = [];
  (biz?.rows ?? []).forEach((r, index) => {
    const rid = String(r?.rid ?? "").trim() || dxfRowIdOf(sha, index);
    out.push({
      fromNodeId: node.id,
      /* 真身 = DXF 卡自己（行由它解析产出）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: {
        rid,
        c: Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : [],
        /* 与 imageProducer 一致：手改列标记、拆分来源随行流动（写回真身后不能在下游丢失）*/
        ...Array.isArray(r?.touched) && r.touched.length ? { touched: r.touched } : {},
        ...r?.splitOf ? { splitOf: r.splitOf } : {}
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
    for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
      const name = String(r.name ?? "").trim();
      if (!(r.utilization > 0)) {
        pushIssue(woodCategory, name, String(r.desc ?? "").trim(), "notComputable", "\u51C0\u7528\u91CF\u6216\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u957F\u3001\u6570\u91CF\u4E3A 0 \u6216\u6CA1\u6392\u51FA\u6599\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387");
        continue;
      }
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
        sourceKind: "layoutUtil",
        /* 身份 = 类别+名称+描述（用户 2026-11-12 定稿，与分桶键同一把尺子）。
           一维的 desc = 组键 = 备注解析出的物料描述（woodGroupKey 同源）。 */
        identity: utilIdentityKey(woodCategory, name, String(r.desc ?? "")),
        payload: {
          category: woodCategory,
          ...name ? { name } : {},
          ...String(r.desc ?? "").trim() ? { desc: String(r.desc).trim() } : {},
          util: r.utilization,
          /*
           * 排版用量（条）= 总根数 ÷ 套数 —— 利用率就是用它反推的（上面那行
           * solveUtilization 的第二个参数），用户 2026-11-12 要求把它一起带出来显示，
           * 这样下游能看到"这个百分比是从多少用量算的"，不只是一个孤立的数。
           */
          usage: r.layoutQtyPerSet,
          usageUnit: "\u6761",
          usageFormula: `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r.stocks.length} \u6839 \xF7 \u5957\u6570 ${sets} = ${r.layoutQtyPerSet.toFixed(4)} \u6761`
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
      const rowsOfBucket = group.rows.filter((r) => sent.has(r.rid));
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
    const produce = ctx.producers.get(nodeTypeOf(member));
    if (!produce) continue;
    for (const source of produce(member, ctx)) {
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
  /* ★ 2026-12-09 产品主图只产规格数据（它只有一个出口）；模板图片产图片 + 行 */
  ["product-image", productImageProducer],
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
function sourcesOfNode(nodes, connections, nodeId) {
  return collectInboundSources(nodes, connections, nodeId, SOURCE_PRODUCERS);
}
function sourcesAtPortOf(nodes, connections, nodeId, portId) {
  return sourcesAtPort(nodes, connections, nodeId, SOURCE_PRODUCERS, portId);
}
function sourcesAtPortsOf(nodes, connections, nodeId, portIds) {
  return sourcesAtPorts(nodes, connections, nodeId, SOURCE_PRODUCERS, portIds);
}
function rowsGroupsOf(nodes, sources) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byOwner = /* @__PURE__ */ new Map();
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const owner = String(s.ownerNodeId || s.fromNodeId);
    const list = byOwner.get(owner);
    if (list) list.push(s);
    else byOwner.set(owner, [s]);
  }
  const groups = [];
  for (const [owner, list] of byOwner) {
    const producer = list.find((s) => s.fromNodeId !== owner)?.fromNodeId ?? owner;
    const seen = /* @__PURE__ */ new Set();
    const rows = [];
    for (const s of list) {
      if (s.fromNodeId !== producer) continue;
      const payload = s.payload;
      const rid = String(payload.rid ?? s.identity);
      if (!rid || seen.has(rid)) continue;
      seen.add(rid);
      rows.push({
        rid,
        c: (payload.c ?? []).slice(),
        ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box } : {},
        ...payload.partKey ? { partKey: String(payload.partKey) } : {},
        ...payload.partInferred ? { partInferred: true } : {},
        ...payload.boxBorrowed ? { boxBorrowed: true } : {}
      });
    }
    if (!rows.length) continue;
    const imagePath = String(sources.find((s) => s.sourceKind === "image" && s.fromNodeId === owner)?.identity ?? "");
    const title = String(byId.get(owner)?.title ?? "").trim() || imagePath.split(/[\\/]/).pop() || "\u884C\u6570\u636E";
    groups.push({ ownerNodeId: owner, title, imagePath, rows });
  }
  return groups;
}
function layoutModelOf(nodes, connections, nodeId) {
  const rowSources = sourcesAtPortsOf(nodes, connections, nodeId, LAYOUT_ROW_PORTS);
  const geoSources = sourcesAtPortOf(nodes, connections, nodeId, "parts");
  const self2 = nodes.find((n) => n.id === nodeId);
  return layoutModelFromSources(rowSources, geoSources, businessOf(self2 ?? {})?.layout);
}

// src/app/editor/business/bom/bomBusiness.ts
var BOM_ROLE = "bom";
function withBom(node, patch) {
  return withBusiness(node, { role: BOM_ROLE, ...patch });
}
function emptyBom(scheme) {
  return { scheme, at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] };
}
function withBomScheme(node, scheme, current) {
  return withBom(node, { bom: { ...current ?? emptyBom(scheme), scheme } });
}

// src/app/editor/agent/tools/nodeOps.ts
var NODE_OPERATIONS = {
  review: [
    { id: "read_rows", title: "\u8BFB\u53D6\u884C", kind: "query", risk: "none", input: "{offset?, limit?(\u2264200), columns?: \u5217\u540D[], match?: \u5173\u952E\u8BCD}" },
    { id: "set_cell", title: "\u4FEE\u6539\u5355\u5143\u683C", kind: "mutation", risk: "low", input: "{rid, column: \u5217\u540D, value}" },
    { id: "append_row", title: "\u8FFD\u52A0\u4E00\u884C", kind: "mutation", risk: "low", input: "{values: {\u5217\u540D: \u503C}}" },
    { id: "delete_row", title: "\u5220\u9664\u884C", kind: "mutation", risk: "high", input: "{rids: string[]}" }
  ],
  transform: [
    { id: "list_ops", title: "\u5217\u51FA\u53D8\u6362\u64CD\u4F5C", kind: "query", risk: "none", input: "{}" },
    { id: "add_op", title: "\u6DFB\u52A0\u53D8\u6362\u64CD\u4F5C", kind: "mutation", risk: "low", input: "{op: \u89C1\u5DE5\u5177\u8BF4\u660E}" },
    { id: "remove_op", title: "\u5220\u9664\u7B2C N \u6761\u64CD\u4F5C", kind: "mutation", risk: "low", input: "{index: 1 \u57FA}" }
  ]
};
NODE_OPERATIONS.sheet = NODE_OPERATIONS.review;
NODE_OPERATIONS.nesting = [
  { id: "list_buckets", title: "\u5217\u51FA\u6392\u7248\u6876\uFF08\u53C2\u6570 / \u7ED3\u679C / \u662F\u5426\u8FC7\u671F\uFF09", kind: "query", risk: "none", input: "{}" },
  { id: "set_params", title: "\u6539\u67D0\u4E2A\u6876\u7684\u6392\u7248\u53C2\u6570", kind: "mutation", risk: "low", input: "{bucket: \u6876\u952E\u6216\u7C7B\u522B\u540D, params: {...}}" },
  { id: "reset_params", title: "\u6062\u590D\u67D0\u4E2A\u6876\u7684\u9ED8\u8BA4\u53C2\u6570", kind: "mutation", risk: "low", input: "{bucket}" },
  { id: "set_bucket_enabled", title: "\u6392\u9664 / \u6062\u590D\u4E00\u4E2A\u6876", kind: "mutation", risk: "low", input: "{bucket, enabled: boolean}" },
  { id: "set_rows", title: "\u8BBE\u7F6E\u6876\u91CC\u53C2\u4E0E\u6392\u7248\u7684\u884C", kind: "mutation", risk: "low", input: "{bucket, mode: all|none|invert|only, rids?}" },
  { id: "list_parts", title: "\u5217\u51FA\u6876\u91CC\u7684\u96F6\u4EF6\uFF08\u671D\u5411 / \u51E0\u4F55\u51B2\u7A81\uFF09", kind: "query", risk: "none", input: "{bucket}" },
  { id: "set_part_orientation", title: "\u8BBE\u7F6E\u5355\u4EF6\u65CB\u8F6C / \u955C\u50CF", kind: "mutation", risk: "low", input: "{bucket, part: \u96F6\u4EF6 key, rotations?: free|quarter|half|none|follow, mirror?: boolean}" },
  { id: "pick_geometry", title: "\u51E0\u4F55\u51B2\u7A81\u65F6\u9009\u7528\u54EA\u4E00\u4EFD", kind: "mutation", risk: "low", input: "{bucket, part: \u96F6\u4EF6 key, option: \u5019\u9009 id}" }
];
NODE_OPERATIONS.bom = [
  { id: "set_scheme", title: "\u5207\u6362\u6838\u7B97\u65B9\u6848", kind: "mutation", risk: "low", input: "{scheme: A(\u7CBE\u7EC6\u5DE5\u65F6)|B(\u5FEB\u901F\u4F30\u7B97)}" }
];
NODE_OPERATIONS.contour = [
  { id: "list_contours", title: "\u5217\u51FA\u8F6E\u5ED3\uFF08\u7ED1\u5B9A\u884C / \u6240\u5728\u56FE / \u6821\u51C6\uFF09", kind: "query", risk: "none", input: "{}" },
  { id: "calibrate", title: "\u6309\u67D0\u6761\u8F6E\u5ED3\u957F\u8FB9\u6821\u51C6\u672C\u56FE\u6BD4\u4F8B", kind: "mutation", risk: "low", input: "{contourId, longMm}" },
  { id: "clear_calibration", title: "\u6E05\u9664\u672C\u56FE\u6821\u51C6", kind: "mutation", risk: "low", input: "{contourId \u6216 frameId}" }
];
var after = (ctx, id) => {
  const n = ctx.getNodes().find((x) => x.id === id);
  return n ? { nodeId: n.id, title: titleOfCard(n), role: roleOfCard(n), summary: summarizeCard(n) } : null;
};
var needWriter = (ctx) => {
  const w = ctx.patchNodes;
  if (!w) throw new Error("\u753B\u5E03\u8FD8\u6CA1\u6709\u51C6\u5907\u597D\uFF08\u7F16\u8F91\u5668\u672A\u5C31\u7EEA\uFF09\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002");
  return w;
};
function runTableOp(n, op, input, ctx, rawArgs) {
  if (op === "read_rows") {
    const r = readRows(n, input);
    return { ok: true, message: `\u300C${titleOfCard(n)}\u300D\u5171 ${r.total} \u884C\uFF0C\u8FD4\u56DE\u7B2C ${r.offset + 1}\u2013${r.offset + r.rows.length} \u884C\u3002`, nodeIds: [n.id], details: r };
  }
  if (!ctx.canEdit) return { ok: false, message: "\u5F53\u524D\u753B\u5E03\u4E3A\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u4FEE\u6539\u3002" };
  const write = needWriter(ctx);
  const apply = (fn) => {
    const probe = fn(ctx.getNodes());
    if (!probe.ok) return { ok: false, message: probe.message, details: { code: probe.code } };
    write((prev) => {
      const r = fn(prev);
      return r.ok ? r.nodes : prev;
    });
    return { ok: true, message: probe.message, nodeIds: [n.id], details: { rids: probe.rids, after: after(ctx, n.id) } };
  };
  if (op === "set_cell") return apply((nodes) => setCellByRid(nodes, n.id, String(input.rid ?? ""), input.column, input.value));
  if (op === "append_row") return apply((nodes) => appendRow(nodes, n.id, input.values));
  if (op === "delete_row") {
    const rids = Array.isArray(input.rids) ? input.rids.map(String) : input.rid ? [String(input.rid)] : [];
    if (!rids.length) return { ok: false, message: "rids \u4E0D\u80FD\u4E3A\u7A7A\u3002" };
    const present = readRows(n, { limit: 200 }).rows.filter((r) => rids.includes(r.rid));
    const label = present.map((r) => `\u7B2C${r.index}\u884C`).join("\u3001") || rids.join("\u3001");
    requireRiskConfirm(
      rawArgs,
      "\u786E\u8BA4\u5220\u9664\u300C" + titleOfCard(n) + "\u300D\u7684 " + String(rids.length) + " \u884C \u2014 " + label + "\uFF08\u6E90\u5934\u56FE\u7EB8\u91CC\u7684\u540C\u4E00\u884C\u4E5F\u4F1A\u5220\u9664\uFF09"
    );
    return apply((nodes) => deleteRowsByRid(nodes, n.id, rids));
  }
  return { ok: false, message: `\u6838\u5BF9\u8868 / \u7528\u6599\u8868\u6CA1\u6709\u64CD\u4F5C ${op}\u3002\u53EF\u7528\uFF1Aread_rows / set_cell / append_row / delete_row` };
}
var OP_TYPES = ["deleteSpec", "multiplySpec", "filterPart", "adjustSize", "setPrice", "setUtil"];
function upstreamRowsOf(ctx, id) {
  const conns = ctx.getConnections().map((c, i) => ({
    id: c.id || `c-${i}`,
    from: c.from,
    to: c.to,
    fromPort: "",
    toPort: c.toPort ?? "",
    kind: c.kind === "ref" ? "ref" : "flow"
  }));
  return sourcesAtPortOf(ctx.getNodes(), conns, id, "rows").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
}
function listOps(n, ctx) {
  const ops = transformOpsOf(n);
  const rows = upstreamRowsOf(ctx, n.id);
  const diag = rows.length ? diagnoseTransforms(table1Of(rows.map((c, i) => ({ rid: String(i), c }))), ops).reports : null;
  return ops.map((op, i) => ({
    index: i + 1,
    label: transformLabel(op),
    op,
    ...diag ? { effective: diag[i]?.effective ?? true, ...diag[i]?.warning ? { warning: diag[i].warning } : {} } : {}
  }));
}
function runTransformOp(n, op, input, ctx) {
  if (op === "list_ops") {
    const list = listOps(n, ctx);
    return { ok: true, message: `\u300C${titleOfCard(n)}\u300D\u6709 ${list.length} \u6761\u64CD\u4F5C\uFF08\u6309\u6267\u884C\u987A\u5E8F\uFF09\u3002`, nodeIds: [n.id], details: { ops: list } };
  }
  if (!ctx.canEdit) return { ok: false, message: "\u5F53\u524D\u753B\u5E03\u4E3A\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u4FEE\u6539\u3002" };
  const write = needWriter(ctx);
  if (op === "add_op") {
    const raw = input.op ?? input;
    if (!OP_TYPES.includes(String(raw.type))) {
      return { ok: false, message: `op.type \u5FC5\u987B\u662F\uFF1A${OP_TYPES.join(" / ")}` };
    }
    const norm = normalizeOp(raw);
    if (!norm) return { ok: false, message: "\u64CD\u4F5C\u53C2\u6570\u4E0D\u5B8C\u6574\uFF08\u4F8B\u5982\u6CA1\u9009\u89C4\u683C\u3001\u4EF7\u683C\u4E0D\u662F\u6570\u5B57\u3001\u5229\u7528\u7387 \u2264 0\uFF09\u3002" };
    const probe = mergeTransformOpWithOutcome(transformOpsOf(n), norm);
    if (probe.kind === "added" || probe.kind === "replaced") {
      write((prev) => prev.map((x) => x.id === n.id ? setTransformOps(x, mergeTransformOpWithOutcome(transformOpsOf(x), norm).list) : x));
    }
    const fresh = ctx.getNodes().find((x) => x.id === n.id) ?? n;
    const note = mergeNotice(probe.kind, probe.index, norm);
    const ok2 = probe.kind === "added" || probe.kind === "replaced";
    return {
      ok: ok2,
      message: ok2 ? note || `\u5DF2\u6DFB\u52A0\u300C${transformLabel(norm)}\u300D` : note || "\u6CA1\u6709\u53D8\u5316",
      nodeIds: [n.id],
      details: { kind: probe.kind, after: after(ctx, n.id), ops: listOps(fresh, ctx) }
    };
  }
  if (op === "remove_op") {
    const list = transformOpsOf(n);
    const idx = Math.floor(Number(input.index)) - 1;
    if (!(idx >= 0 && idx < list.length)) return { ok: false, message: `index \u8D85\u51FA\u8303\u56F4\uFF081\u2013${list.length}\uFF09\u3002` };
    const label = transformLabel(list[idx]);
    write(
      (prev) => prev.map((x) => {
        if (x.id !== n.id) return x;
        const cur = transformOpsOf(x);
        const at = cur.findIndex((o, i) => i === idx && JSON.stringify(o) === JSON.stringify(list[idx]));
        if (at < 0) return x;
        return setTransformOps(x, cur.filter((_o, i) => i !== at));
      })
    );
    return { ok: true, message: `\u5DF2\u5220\u9664\u7B2C ${idx + 1} \u6761\u300C${label}\u300D\uFF08\u540E\u9762\u7684\u5E8F\u53F7\u524D\u79FB\uFF09`, nodeIds: [n.id], details: { after: after(ctx, n.id) } };
  }
  return { ok: false, message: `\u53D8\u6362\u5361\u6CA1\u6709\u64CD\u4F5C ${op}\u3002\u53EF\u7528\uFF1Alist_ops / add_op / remove_op` };
}
var PARAM_RULES = {
  engine: (v) => v === "sparrow" || v === "nestfab" ? v : void 0,
  containerKind: (v) => v === "sheet" || v === "strip" || v === "outline" ? v : void 0,
  rotations: (v) => v === "free" || v === "quarter" || v === "half" || v === "none" ? v : void 0,
  binWidth: (v) => Number.isFinite(Number(v)) && Number(v) > 0 ? Math.max(1, Number(v)) : void 0,
  binLength: (v) => Number.isFinite(Number(v)) && Number(v) > 0 ? Math.max(1, Number(v)) : void 0,
  spacing: (v) => Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : void 0,
  margin: (v) => Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : void 0,
  sets: (v) => Number.isFinite(Number(v)) && Number(v) >= 1 ? Math.floor(Number(v)) : void 0
};
var TIME_KEYS = ["fast", "standard", "deep"];
function layoutConns(ctx) {
  return ctx.getConnections().map((c, i) => ({
    id: c.id || `c-${i}`,
    from: c.from,
    to: c.to,
    fromPort: "",
    toPort: c.toPort ?? "",
    kind: c.kind === "ref" ? "ref" : "flow"
  }));
}
function bucketsOf(n, ctx) {
  const model = layoutModelOf(ctx.getNodes(), layoutConns(ctx), n.id);
  const data = businessOf(n)?.layout;
  const active = model.groups.map((g) => {
    const bp = bucketParamsOf(data, g);
    const r = data?.results?.[g.key];
    const f2 = r ? resultFreshnessOf(r, { params: bp.params, containers: bp.containers, group: g }) : null;
    return {
      key: g.key,
      category: g.category,
      name: g.name,
      desc: g.desc,
      enabled: true,
      parts: g.parts.length,
      totalQty: g.totalQty,
      missingGeometry: g.missingGeo,
      params: {
        engine: bp.params.engine,
        containerKind: bp.params.containerKind,
        binWidth: bp.params.binWidth,
        binLength: bp.params.binLength,
        rotations: bp.params.rotations,
        spacing: bp.params.spacing,
        margin: bp.params.margin,
        sets: bp.params.sets,
        timePreset: timePresetForKey(bp.params),
        timeLimitSec: layoutTimeLimitSec(bp.params)
      },
      paramSources: bp.sources,
      ...bp.specMismatch ? { specMismatch: bp.specMismatch } : {},
      result: r ? { sheets: r.sheets, at: new Date(r.at).toISOString(), unplaced: r.unplaced ?? 0, freshness: f2?.state ?? "fresh", ...f2 && f2.state === "stale" ? { staleReasons: f2.reasons } : {} } : null
    };
  });
  const excluded = model.excludedGroups.map((g) => ({ key: g.key, category: g.category, name: g.name, desc: g.desc, enabled: false, parts: g.parts.length }));
  return { model, list: [...active, ...excluded] };
}
function pickBucket(n, ctx, want) {
  const { model, list } = bucketsOf(n, ctx);
  const w = String(want ?? "").trim();
  if (!w) throw new Error(`\u8BF7\u6307\u5B9A bucket\uFF08\u6876\u952E\u6216\u7C7B\u522B\u540D\uFF09\u3002\u53EF\u9009\uFF1A${list.map((b) => b.key).join("\u3001") || "\uFF08\u6CA1\u6709\u6876\uFF09"}`);
  const exact = list.filter((b) => b.key === w);
  const pool = exact.length ? exact : list.filter((b) => b.category === w || `${b.category}/${b.name}` === w || b.name === w);
  if (pool.length === 1) {
    const g = [...model.groups, ...model.excludedGroups].find((x) => x.key === pool[0].key);
    const picker = model.pickerGroups.find((x) => x.key === g.key) ?? g;
    return { bucket: pool[0], group: g, allRids: picker.parts.map((p) => p.rid) };
  }
  if (!pool.length) throw new Error(`\u6CA1\u6709\u8FD9\u4E2A\u6876\uFF1A${w}\u3002\u53EF\u9009\uFF1A${list.map((b) => b.key).join("\u3001")}`);
  throw new CanvasNodeAmbiguityError(
    pool.map((b) => ({ nodeId: b.key, title: `${b.category}${b.name ? " / " + b.name : ""}${b.desc ? " / " + b.desc : ""}`, kind: "nesting", summary: `${b.parts} \u4EF6` })),
    "__bucket"
  );
}
function runLayoutOp(n, op, input, ctx, rawArgs) {
  if (op === "list_buckets") {
    const { list } = bucketsOf(n, ctx);
    return { ok: true, message: `\u300C${titleOfCard(n)}\u300D\u6709 ${list.length} \u4E2A\u6876\u3002`, nodeIds: [n.id], details: { buckets: list } };
  }
  if (!ctx.canEdit) return { ok: false, message: "\u5F53\u524D\u753B\u5E03\u4E3A\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u4FEE\u6539\u3002" };
  const write = needWriter(ctx);
  const { bucket, group, allRids } = pickBucket(n, ctx, rawArgs.__bucket ?? input.bucket);
  const key = bucket.key;
  const done = (message) => ({
    ok: true,
    message,
    nodeIds: [n.id],
    details: { bucket: bucketsOf(ctx.getNodes().find((x) => x.id === n.id) ?? n, ctx).list.find((b) => b.key === key) ?? null }
  });
  if (op === "set_params") {
    if (!bucket.enabled) return { ok: false, message: `\u6876\u300C${key}\u300D\u5DF2\u88AB\u6392\u9664\uFF0C\u5148\u6062\u590D\u5B83\u518D\u6539\u53C2\u6570\u3002` };
    const raw = input.params ?? {};
    const patch = {};
    const bad = [];
    for (const [k, v] of Object.entries(raw)) {
      if (k === "timePreset") continue;
      const rule = PARAM_RULES[k];
      if (!rule) {
        bad.push(k);
        continue;
      }
      const val = rule(v);
      if (val === void 0) bad.push(`${k}=${JSON.stringify(v)}`);
      else patch[k] = val;
    }
    if (raw.timePreset !== void 0) {
      if (!TIME_KEYS.includes(raw.timePreset)) bad.push(`timePreset=${JSON.stringify(raw.timePreset)}`);
      else {
        const cur = bucketParamsOf(businessOf(n)?.layout, group).params;
        const engine = (patch.engine ?? cur.engine) === "nestfab" ? "nestfab" : "sparrow";
        patch.timePresetByEngine = { ...cur.timePresetByEngine, [engine]: raw.timePreset };
      }
    }
    if (bad.length) {
      return { ok: false, message: `\u8FD9\u4E9B\u53C2\u6570\u4E0D\u8BA4\u8BC6\u6216\u53D6\u503C\u4E0D\u5408\u6CD5\uFF1A${bad.join("\u3001")}\u3002\u53EF\u6539\uFF1Aengine(sparrow|nestfab)\u3001containerKind(sheet|strip|outline)\u3001binWidth\u3001binLength\u3001rotations(free|quarter|half|none)\u3001spacing\u3001margin\u3001sets\u3001timePreset(fast|standard|deep)` };
    }
    if (!Object.keys(patch).length) return { ok: false, message: "params \u662F\u7A7A\u7684\u3002" };
    write((prev) => prev.map((x) => x.id === n.id ? withBucketParams(x, key, patch) : x));
    const hadResult = bucketHadResult(n, key);
    return done(`\u5DF2\u4FEE\u6539\u6876\u300C${key}\u300D\u7684\u53C2\u6570\uFF1A${Object.keys(patch).join("\u3001")}${hadResult ? "\u3002\u539F\u6709\u6392\u7248\u7ED3\u679C\u5DF2\u8FC7\u671F\uFF0C\u9700\u8981\u91CD\u65B0\u6392\u7248\uFF08\u4E0D\u4F1A\u518D\u53CD\u5199\u5229\u7528\u7387\uFF09" : ""}`);
  }
  if (op === "reset_params") {
    write((prev) => prev.map((x) => x.id === n.id ? withBucketParamsReset(x, key) : x));
    return done(`\u5DF2\u6062\u590D\u6876\u300C${key}\u300D\u7684\u9ED8\u8BA4\u53C2\u6570`);
  }
  if (op === "set_bucket_enabled") {
    const enabled = input.enabled !== false;
    if (enabled === bucket.enabled) return { ok: false, message: `\u6876\u300C${key}\u300D\u672C\u6765\u5C31${enabled ? "\u53C2\u4E0E" : "\u5DF2\u6392\u9664"}` };
    write(
      (prev) => prev.map((x) => x.id === n.id ? withBucketExcluded(x, key, toggleExcluded(businessOf(x)?.layout?.excludedBuckets, key)) : x)
    );
    return done(enabled ? `\u5DF2\u6062\u590D\u6876\u300C${key}\u300D\uFF08\u9700\u8981\u91CD\u65B0\u6392\u7248\uFF09` : `\u5DF2\u6392\u9664\u6876\u300C${key}\u300D\uFF0C\u5B83\u7684\u6392\u7248\u7ED3\u679C\u4E00\u5E76\u5220\u9664\uFF0C\u4E0D\u518D\u53CD\u5199\u5229\u7528\u7387`);
  }
  if (op === "set_rows") {
    if (!bucket.enabled) return { ok: false, message: `\u6876\u300C${key}\u300D\u5DF2\u88AB\u6392\u9664\uFF0C\u5148\u6062\u590D\u5B83\u3002` };
    const mode = String(input.mode ?? "");
    const rids = Array.isArray(input.rids) ? input.rids.map(String) : [];
    const unknown = rids.filter((r) => !allRids.includes(r));
    if (unknown.length) return { ok: false, message: `\u8FD9\u4E9B rid \u4E0D\u5728\u6876\u300C${key}\u300D\u91CC\uFF1A${unknown.join("\u3001")}` };
    const sel = (x) => businessOf(x)?.layout?.rowSelection;
    const next = (x) => mode === "all" ? setBucketRows(sel(x), key, allRids) : mode === "none" ? setBucketRows(sel(x), key, []) : mode === "invert" ? invertBucketRows(sel(x), key, allRids) : mode === "only" ? setBucketRows(sel(x), key, rids) : null;
    if (!next(n)) return { ok: false, message: "mode \u5FC5\u987B\u662F all / none / invert / only\uFF08only \u8981\u7ED9 rids\uFF09" };
    if (mode === "only" && !rids.length) return { ok: false, message: "mode=only \u65F6 rids \u4E0D\u80FD\u4E3A\u7A7A" };
    write((prev) => prev.map((x) => x.id === n.id ? withRowSelection(x, key, next(x)) : x));
    return done(`\u5DF2\u66F4\u65B0\u6876\u300C${key}\u300D\u53C2\u4E0E\u6392\u7248\u7684\u884C\uFF08${mode}\uFF09\uFF1B\u8BE5\u6876\u539F\u6709\u6392\u7248\u7ED3\u679C\u5DF2\u5220\u9664\uFF0C\u9700\u8981\u91CD\u65B0\u6392\u7248`);
  }
  return { ok: false, message: `\u6392\u7248\u5361\u6CA1\u6709\u64CD\u4F5C ${op}\u3002\u53EF\u7528\uFF1Alist_buckets / set_params / reset_params / set_bucket_enabled / set_rows` };
}
var ROTATION_VALUES = ["free", "quarter", "half", "none"];
function partsOfBucket(n, ctx, want, rawArgs) {
  const { group } = pickBucket(n, ctx, rawArgs.__bucket ?? want);
  const model = layoutModelOf(ctx.getNodes(), layoutConns(ctx), n.id);
  const picker = model.pickerGroups.find((g) => g.key === group.key) ?? group;
  return { group, parts: picker.parts };
}
function runLayoutPartOp(n, op, input, ctx, rawArgs) {
  if (op !== "list_parts" && op !== "set_part_orientation" && op !== "pick_geometry") return null;
  const { group, parts } = partsOfBucket(n, ctx, input.bucket, rawArgs);
  if (op === "list_parts") {
    const list = parts.map((p) => ({
      part: p.orientation.key,
      rid: p.rid,
      name: p.name,
      size: p.size,
      qty: p.qty,
      hasGeometry: !!p.points,
      ...p.missingReason ? { missingReason: p.missingReason } : {},
      orientation: { rotations: p.orientation.rotations ?? "follow", mirror: !!p.orientation.mirror },
      ...p.conflict ? { conflict: { options: p.conflict.options, picked: p.conflict.picked ?? null } } : {}
    }));
    const seen = /* @__PURE__ */ new Set();
    const uniq = list.filter((x) => seen.has(x.part) ? false : (seen.add(x.part), true));
    return { ok: true, message: `\u6876\u300C${group.key}\u300D\u6709 ${uniq.length} \u4E2A\u96F6\u4EF6\u3002`, nodeIds: [n.id], details: { bucket: group.key, parts: uniq } };
  }
  if (!ctx.canEdit) return { ok: false, message: "\u5F53\u524D\u753B\u5E03\u4E3A\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u4FEE\u6539\u3002" };
  const write = needWriter(ctx);
  const key = String(input.part ?? "");
  const hit = parts.find((p) => p.orientation.key === key || p.rid === key);
  if (!hit) return { ok: false, message: `\u6876\u300C${group.key}\u300D\u91CC\u6CA1\u6709\u96F6\u4EF6 ${key || "\uFF08\u672A\u7ED9 part\uFF09"}\u3002\u5148\u7528 list_parts \u67E5 part\u3002` };
  const partKey = hit.orientation.key;
  if (op === "set_part_orientation") {
    const patch = {};
    if (input.rotations !== void 0) {
      const r = String(input.rotations);
      if (r === "follow" || r === "") patch.rotations = void 0;
      else if (ROTATION_VALUES.includes(r)) patch.rotations = r;
      else return { ok: false, message: `rotations \u53EA\u80FD\u662F free / quarter / half / none / follow\uFF08\u8DDF\u5361\u7247\uFF09\uFF0C\u6536\u5230 ${JSON.stringify(input.rotations)}` };
    }
    if (input.mirror !== void 0) patch.mirror = input.mirror === true;
    if (!("rotations" in patch) && !("mirror" in patch)) return { ok: false, message: "\u8981\u7ED9 rotations \u6216 mirror\u3002" };
    write((prev) => prev.map((x) => x.id === n.id ? withPartOverride(x, partKey, patch) : x));
    return { ok: true, message: `\u5DF2\u8BBE\u7F6E\u300C${hit.name}\u300D\u7684\u671D\u5411${bucketHadResult(n, group.key) ? "\uFF0C\u8BE5\u6876\u539F\u7ED3\u679C\u5DF2\u8FC7\u671F\uFF0C\u9700\u8981\u91CD\u65B0\u6392\u7248" : ""}`, nodeIds: [n.id] };
  }
  if (!hit.conflict) return { ok: false, message: `\u300C${hit.name}\u300D\u6CA1\u6709\u51E0\u4F55\u51B2\u7A81\uFF0C\u4E0D\u9700\u8981\u9009\u3002` };
  const option = String(input.option ?? "");
  if (!hit.conflict.options.some((o) => o.id === option)) {
    return { ok: false, message: `option \u53EA\u80FD\u662F\uFF1A${hit.conflict.options.map((o) => `${o.id}\uFF08${o.label}\uFF09`).join("\u3001")}` };
  }
  write((prev) => prev.map((x) => x.id === n.id ? withGeometryPick(x, group.key, hit.conflict.key, option) : x));
  return { ok: true, message: `\u5DF2\u4E3A\u300C${hit.name}\u300D\u9009\u7528 ${hit.conflict.options.find((o) => o.id === option).label}\uFF1B\u8BE5\u6876\u539F\u6392\u7248\u7ED3\u679C\u5DF2\u5220\u9664\uFF0C\u9700\u8981\u91CD\u65B0\u6392\u7248`, nodeIds: [n.id] };
}
var bucketHadResult = (n, key) => !!businessOf(n)?.layout?.results?.[key];
function runBomOp(n, op, input, ctx) {
  if (op !== "set_scheme") return { ok: false, message: `BOM \u5361\u6CA1\u6709\u64CD\u4F5C ${op}\u3002\u53EF\u7528\uFF1Aset_scheme\uFF08\u5F00\u59CB\u6838\u7B97\u7528 canvas_run_costing\uFF09` };
  if (!ctx.canEdit) return { ok: false, message: "\u5F53\u524D\u753B\u5E03\u4E3A\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u4FEE\u6539\u3002" };
  const scheme = input.scheme === "A" || input.scheme === "B" ? input.scheme : null;
  if (!scheme) return { ok: false, message: "scheme \u53EA\u80FD\u662F A\uFF08\u7CBE\u7EC6\u5DE5\u65F6\uFF09\u6216 B\uFF08\u5FEB\u901F\u4F30\u7B97\uFF09" };
  const bom = businessOf(n)?.bom;
  if ((bom?.scheme === "A" ? "A" : "B") === scheme) return { ok: false, message: `\u5DF2\u7ECF\u662F\u65B9\u6848 ${scheme}` };
  needWriter(ctx)((prev) => prev.map((x) => x.id === n.id ? withBomScheme(x, scheme, businessOf(x)?.bom) : x));
  return { ok: true, message: `\u5DF2\u5207\u5230\u65B9\u6848 ${scheme === "A" ? "A \u7CBE\u7EC6\u5DE5\u65F6" : "B \u5FEB\u901F\u4F30\u7B97"}${bom?.at ? "\u3002\u73B0\u6709\u7ED3\u679C\u662F\u65E7\u65B9\u6848\u7B97\u7684\uFF0C\u9700\u8981\u91CD\u65B0\u6838\u7B97" : ""}`, nodeIds: [n.id] };
}
function runContourOp(n, op, input, ctx) {
  const frames = framesOf(businessOf(n)?.contour);
  if (op === "list_contours") {
    const conns = layoutConns(ctx);
    const rows = rowsGroupsOf(ctx.getNodes(), sourcesOfNode(ctx.getNodes(), conns, n.id)).flatMap((g) => g.rows);
    const list = frames.flatMap(
      (f2, fi) => (f2.contours ?? []).map((c, i) => {
        const name = contourPartInputOf(c, rows, null).label || `\u8F6E\u5ED3 ${i + 1}`;
        return {
          contourId: c.id,
          frameId: f2.id,
          frame: fi + 1,
          name,
          boundRow: c.partRowId ?? null,
          visible: c.visible !== false,
          locked: !!c.locked
        };
      })
    );
    const cal = frames.map((f2, i) => ({ frame: i + 1, frameId: f2.id, calibration: f2.calibration ? { longMm: f2.calibration.longMm, contourId: f2.calibration.contourId } : null }));
    return { ok: true, message: `\u300C${titleOfCard(n)}\u300D\u6709 ${frames.length} \u5F20\u56FE\u3001${list.length} \u6761\u8F6E\u5ED3\u3002`, nodeIds: [n.id], details: { frames: cal, contours: list.slice(0, 200) } };
  }
  if (op !== "calibrate" && op !== "clear_calibration") {
    return { ok: false, message: `\u8F6E\u5ED3\u5361\u6CA1\u6709\u64CD\u4F5C ${op}\u3002\u53EF\u7528\uFF1Alist_contours / calibrate / clear_calibration\uFF08\u91CD\u65B0\u63D0\u53D6\u7528 canvas_extract_contours\uFF09` };
  }
  if (!ctx.canEdit) return { ok: false, message: "\u5F53\u524D\u753B\u5E03\u4E3A\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u4FEE\u6539\u3002" };
  const write = needWriter(ctx);
  if (op === "clear_calibration") {
    const frame2 = frames.find((f2) => f2.id === input.frameId) ?? frameOfContour(frames, String(input.contourId ?? ""));
    if (!frame2) return { ok: false, message: "\u627E\u4E0D\u5230\u8FD9\u5F20\u56FE\uFF1A\u7ED9 frameId \u6216\u8FD9\u5F20\u56FE\u4E0A\u4EFB\u4E00\u6761\u8F6E\u5ED3\u7684 contourId\u3002" };
    if (!frame2.calibration) return { ok: false, message: "\u8FD9\u5F20\u56FE\u672C\u6765\u5C31\u6CA1\u6709\u6821\u51C6\u3002" };
    write((prev) => prev.map((x) => x.id === n.id ? withFramePatch(x, frame2.id, { calibration: null }) : x));
    return { ok: true, message: "\u5DF2\u6E05\u9664\u672C\u56FE\u6821\u51C6\uFF0C\u6539\u56DE\u6309\u884C\u5C3A\u5BF8\u957F\u8FB9\u5B9A\u6BD4\u4F8B", nodeIds: [n.id] };
  }
  const contour = allContours(frames).find((c) => c.id === input.contourId);
  if (!contour) return { ok: false, message: "\u627E\u4E0D\u5230\u8FD9\u6761\u8F6E\u5ED3\uFF1A\u5148\u7528 list_contours \u67E5 contourId\u3002" };
  const longMm = Number(input.longMm);
  const mmPerPx = calibrationOf(contour, longMm);
  if (!mmPerPx) return { ok: false, message: "\u6821\u51C6\u5931\u8D25\uFF1AlongMm \u8981\u662F\u8FD9\u6761\u8F6E\u5ED3\u957F\u8FB9\u7684\u5B9E\u9645 mm\uFF08> 0\uFF09\u3002" };
  const frame = frameOfContour(frames, contour.id);
  write((prev) => prev.map((x) => x.id === n.id ? withFramePatch(x, frame.id, { calibration: { mmPerPx, contourId: contour.id, longMm } }) : x));
  return { ok: true, message: `\u5DF2\u6309\u8FD9\u6761\u8F6E\u5ED3\u957F\u8FB9 ${longMm} mm \u6821\u51C6\u672C\u56FE\uFF08\u672C\u56FE\u8F6E\u5ED3\u5C3A\u5BF8\u90FD\u6309\u8FD9\u4E2A\u6BD4\u4F8B\u7B97\uFF0C\u884C\u5C3A\u5BF8\u53EA\u505A\u6838\u5BF9\uFF09`, nodeIds: [n.id] };
}
var NODE_OP_TOOLS = [
  {
    name: "canvas_operate_node",
    title: "\u64CD\u4F5C\u5361\u7247\u5185\u5BB9",
    readOnly: false,
    risk: "low",
    spec: {
      name: "canvas_operate_node",
      description: [
        "\u6309\u5361\u7247\u80FD\u529B\u8BFB\u53D6\u6216\u4FEE\u6539\u5361\u7247\u5185\u5BB9\u3002\u5148\u5B9A\u4F4D\u5361\u7247\uFF08nodeId \u4F18\u5148\uFF09\uFF0C\u518D\u9009 operationId\u3002",
        "\u6838\u5BF9\u8868 / \u7528\u6599\u8868\uFF1Aread_rows {offset,limit,columns,match} \u2192 \u8FD4\u56DE\u6BCF\u884C rid\uFF1Bset_cell {rid, column(\u4E2D\u6587\u5217\u540D), value}\uFF1Bappend_row {values:{\u5217\u540D:\u503C}}\uFF1Bdelete_row {rids}\uFF08\u4F1A\u540C\u65F6\u5220\u9664\u6E90\u5934\u56FE\u7EB8\u91CC\u7684\u8FD9\u4E00\u884C\uFF0C\u6267\u884C\u524D\u8BF7\u7528\u6237\u786E\u8BA4\uFF09\u3002\u4FEE\u6539\u884C\u5FC5\u987B\u7528 rid\uFF0C\u4E0D\u8981\u7528\u884C\u53F7\u3002",
        "\u5217\u540D\uFF1A\u7C7B\u522B\u3001\u540D\u79F0\u3001\u5B50\u90E8\u4EF6\u540D\u79F0\u3001\u5C3A\u5BF8\u3001\u6570\u91CF\u3001\u5305\u677F\u3001\u7B49\u4EFD\u3001\u5907\u6CE8\u3001\u5229\u7528\u7387\u3001\u5355\u4EF7\u3001\u62C6\u5206\u3001\u5DE5\u827A\u3002",
        "\u53D8\u6362\u5361\uFF1Alist_ops\uFF08\u542B\u662F\u5426\u751F\u6548\uFF09\uFF1Badd_op {op}\uFF1Bremove_op {index(1 \u57FA)}\u3002op \u5F62\u5982\uFF1A",
        '{"type":"deleteSpec","spec":"\u4E2D\u5355"} / {"type":"multiplySpec","spec":"\u53F3\u5355","factor":2} / {"type":"filterPart","part":"\u624B\u67B6"} / {"type":"adjustSize","delta":-5,"spec":"\u5DE6\u5355"(\u53EF\u7701)} / {"type":"setPrice","category":"\u5939\u677F","name":"9MM"(\u53EF\u7701),"price":2.5} / {"type":"setUtil","category":"\u6D77\u7EF5","util":0.85(\u5C0F\u6570)}\u3002',
        "\u540C\u6761\u4EF6\u7684\u6539\u4EF7/\u6539\u5229\u7528\u7387/\u5220\u89C4\u683C/\xD7N \u4F1A\u539F\u4F4D\u8986\u76D6\uFF0C\u52A0\u51CF\u5C3A\u5BF8\u4F1A\u7D2F\u52A0\u3002",
        "\u6392\u7248\u5361\uFF08\u6309\u6876\uFF09\uFF1Alist_buckets\uFF08\u6BCF\u4E2A\u6876\u7684\u53C2\u6570\u3001\u6765\u6E90\u3001\u7ED3\u679C\u3001\u662F\u5426\u8FC7\u671F\uFF09\uFF1Bset_params {bucket, params:{engine,containerKind,binWidth,binLength,rotations,spacing,margin,sets,timePreset}}\uFF1Breset_params {bucket}\uFF1Bset_bucket_enabled {bucket, enabled}\uFF1Bset_rows {bucket, mode: all|none|invert|only, rids}\u3002bucket \u7528 list_buckets \u8FD4\u56DE\u7684 key\u3002\u6539\u53C2\u6570\u540E\u539F\u7ED3\u679C\u4F1A\u6807\u8FC7\u671F\u3001\u9700\u91CD\u65B0\u6392\u7248\uFF1B\u6392\u9664\u6876 / \u6539\u53C2\u4E0E\u884C\u4F1A\u5220\u6389\u8BE5\u6876\u7ED3\u679C\u3002\u5F00\u59CB\u6392\u7248\u6682\u4E0D\u652F\u6301\u3002",
        "\u6392\u7248\u5361\u96F6\u4EF6\uFF1Alist_parts {bucket}\uFF08part key\u3001\u671D\u5411\u3001\u51E0\u4F55\u51B2\u7A81\u5019\u9009\uFF09\uFF1Bset_part_orientation {bucket, part, rotations: free|quarter|half|none|follow(\u8DDF\u5361\u7247), mirror}\uFF1Bpick_geometry {bucket, part, option}\uFF08\u53EA\u6709\u51B2\u7A81\u7684\u96F6\u4EF6\u8981\u9009\uFF09\u3002",
        "BOM \u5361\uFF1Aset_scheme {scheme: A|B}\uFF08\u5207\u65B9\u6848\u540E\u8981\u91CD\u65B0\u6838\u7B97\uFF09\u3002",
        "\u8F6E\u5ED3\u5361\uFF1Alist_contours\uFF1Bcalibrate {contourId, longMm}\uFF08\u8FD9\u6761\u8F6E\u5ED3\u6446\u6B63\u540E\u957F\u8FB9\u7684\u5B9E\u9645 mm\uFF0C\u6574\u5F20\u56FE\u4E00\u4E2A\u6BD4\u4F8B\uFF09\uFF1Bclear_calibration {contourId \u6216 frameId}\u3002",
        "\u53D8\u6362\u540E\u7684\u884C\u3001BOM\u3001\u6392\u7248\u7ED3\u679C\u662F\u8BA1\u7B97\u7ED3\u679C\uFF0C\u4E0D\u80FD\u76F4\u63A5\u6539\u3002"
      ].join("\n"),
      parameters: {
        type: "object",
        properties: {
          nodeId: { type: "string" },
          currentTitle: { type: "string" },
          role: { type: "string", enum: ["review", "sheet", "transform", "nesting", "bom", "contour"] },
          selected: { type: "boolean" },
          operationId: {
            type: "string",
            enum: ["read_rows", "set_cell", "append_row", "delete_row", "list_ops", "add_op", "remove_op", "list_buckets", "set_params", "reset_params", "set_bucket_enabled", "set_rows", "list_parts", "set_part_orientation", "pick_geometry", "set_scheme", "list_contours", "calibrate", "clear_calibration"]
          },
          input: { type: "object", additionalProperties: true }
        },
        required: ["operationId"]
      }
    },
    run: (args, ctx) => {
      const n = resolveNode(ctx.getNodes(), ctx.getSelection(), args);
      const op = String(args.operationId ?? "");
      const input = args.input && typeof args.input === "object" && !Array.isArray(args.input) ? args.input : {};
      const role = roleOfCard(n);
      if ((role === "review" || role === "sheet") && isRowTable(n)) return runTableOp(n, op, input, ctx, args);
      if (role === "transform") return runTransformOp(n, op, input, ctx);
      if (role === "nesting") return runLayoutPartOp(n, op, input, ctx, args) ?? runLayoutOp(n, op, input, ctx, args);
      if (role === "bom") return runBomOp(n, op, input, ctx);
      if (role === "contour") return runContourOp(n, op, input, ctx);
      return { ok: false, message: `\u300C${titleOfCard(n)}\u300D\uFF08${role}\uFF09\u6682\u4E0D\u652F\u6301\u7528 Agent \u4FEE\u6539\u5185\u5BB9\u3002\u53EF\u4FEE\u6539\uFF1A\u6838\u5BF9\u8868\u3001\u7528\u6599\u8868\u3001\u53D8\u6362\u5361\u3001\u6392\u7248\u5361\u3001BOM \u5361\u3001\u8F6E\u5ED3\u5361\u3002` };
    }
  }
];

// scripts/assert-agent-layout.ts
var pass = 0;
var fail2 = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail2 += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
var run = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    fail2 += 1;
    console.log(`  \u2717 ${name} \u629B\u9519\uFF1A${e.message}`);
  }
};
var NEST = (layout) => ({ id: "n1", kind: "plugin", nodeType: BUSINESS_NODE_TYPES.nesting, title: "\u6392\u7248", x: 0, y: 0, w: 1, h: 1, visualH: 1, params: { business: { role: "nesting", layout } } });
var R = { sheets: 1, at: 1, placements: [], elapsedMs: 0, stripWidth: 0, mode: "sheets", category: "x" };
var base = () => NEST({ results: { A: R, B: R }, paramsByBucket: { A: { spacing: 3 } } });
var L = (n) => businessOf(n).layout;
await (async () => {
  await run("A", () => {
    const a1 = withBucketExcluded(base(), "A", ["A"]);
    eq("A1 \u6392\u9664\u6876 \u2192 \u5220\u8BE5\u6876\u7ED3\u679C\u3001\u7559\u522B\u7684\u6876", Object.keys(L(a1).results ?? {}), ["B"]);
    eq("A2 \u6392\u9664\u540D\u5355\u5199\u5165", L(a1).excludedBuckets, ["A"]);
    const a2 = withBucketExcluded(base(), "A", []);
    eq("A3 \u6062\u590D\u6876\u4E0D\u5220\u7ED3\u679C", Object.keys(L(a2).results ?? {}), ["A", "B"]);
    eq("A4 \u6539\u884C\u52FE\u9009 \u2192 \u5220\u8BE5\u6876\u7ED3\u679C", Object.keys(L(withRowSelection(base(), "A", { A: ["r1"] })).results ?? {}), ["B"]);
    eq("A5 \u51E0\u4F55\u9009\u62E9 \u2192 \u5220\u8BE5\u6876\u7ED3\u679C", Object.keys(L(withGeometryPick(base(), "B", "p1", "contour:c1")).results ?? {}), ["A"]);
    eq("A6 \u51E0\u4F55\u9009\u62E9\u5199\u5165", L(withGeometryPick(base(), "B", "p1", "contour:c1")).geometryPick, { p1: "contour:c1" });
    const a7 = withBucketParams(base(), "A", { margin: 10 });
    eq("A7 \u6539\u53C2\u6570 \u2192 \u4E0D\u5220\u7ED3\u679C", Object.keys(L(a7).results ?? {}), ["A", "B"]);
    eq("A8 \u6539\u53C2\u6570\u53EA\u5408\u5E76\u624B\u6539\u5B57\u6BB5", L(a7).paramsByBucket, { A: { spacing: 3, margin: 10 } });
    eq("A9 \u6062\u590D\u9ED8\u8BA4\u5220\u6389\u8BE5\u6876\u624B\u6539", L(withBucketParamsReset(a7, "A")).paramsByBucket, {});
    const a10 = withPartOverride(base(), "p1", { rotations: "none" });
    eq("A10 \u5355\u4EF6\u671D\u5411\u5199\u5165\u3001\u4E0D\u5220\u7ED3\u679C", [L(a10).partOverrides, Object.keys(L(a10).results ?? {}).length], [{ p1: { rotations: "none" } }, 2]);
    eq("A11 \u56DE\u5230\u8DDF\u5361\u7247 \u2192 \u5220\u952E", L(withPartOverride(a10, "p1", { rotations: void 0 })).partOverrides, {});
    eq("A12 \u6599\u79CD\u6307\u5B9A / \u53D6\u6D88", [L(withMaterialKind(base(), "\u4EBA\u9020\u9769", "hide")).materialKinds, L(withMaterialKind(withMaterialKind(base(), "\u4EBA\u9020\u9769", "hide"), "\u4EBA\u9020\u9769", "")).materialKinds], [{ \u4EBA\u9020\u9769: "hide" }, {}]);
    eq("A13 \u5BB9\u5668\u5199\u5165", L(withContainers(base(), [{ id: "k" }])).containers, [{ id: "k" }]);
    ok("A14 \u7EAF\u51FD\u6570\uFF1A\u4E0D\u6539\u5165\u53C2", JSON.stringify(L(base())) === JSON.stringify(L((() => {
      const b = base();
      withBucketExcluded(b, "A", ["A"]);
      return b;
    })())));
    ok("A15 role \u4FDD\u7559\uFF08\u65E0 role \u8BFB\u4E0D\u5230\u4E1A\u52A1\u6570\u636E\uFF09", businessOf(withBucketParams(base(), "A", { sets: 2 }))?.role === "nesting");
  });
  await run("B", () => {
    const src = readFileSync("src/app/editor/business/nodes/layoutNode.tsx", "utf8");
    for (const fn of ["withBucketExcluded", "withRowSelection", "withGeometryPick", "withPartOverride", "withBucketParams", "withBucketParamsReset", "withMaterialKind", "withContainers"]) {
      ok(`B ${fn} \u88AB\u5361\u7247\u8C03\u7528`, new RegExp(`doc\\.updateNode\\(node\\.id, \\(n\\) => ${fn}\\(`).test(src));
    }
    ok("B \u5361\u7247\u4E0D\u518D\u81EA\u5DF1\u62FC paramsByBucket / excludedBuckets \u5199\u6CD5", !/paramsByBucket: byBucket|excludedBuckets: nextExcluded, results/.test(src));
  });
  await run("C", async () => {
    ok("C1 \u6392\u7248\u5361\u6709\u80FD\u529B\u6E05\u5355", (NODE_OPERATIONS.nesting ?? []).map((o) => o.id).join(",").startsWith("list_buckets,set_params,reset_params,set_bucket_enabled,set_rows"));
    const op = NODE_OP_TOOLS[0];
    let nodes = [base()];
    const ctx = (canEdit = true) => ({
      getNodes: () => nodes,
      getConnections: () => [],
      getSelection: () => [],
      canEdit,
      patchNodes: (fn) => {
        nodes = fn(nodes);
      }
    });
    const r = await op.run({ nodeId: "n1", operationId: "list_buckets" }, ctx());
    ok("C2 \u6CA1\u63A5\u4E0A\u6E38 \u2192 0 \u4E2A\u6876\uFF08\u4E0D\u62A5\u9519\uFF09", r.ok && Array.isArray(r.details.buckets));
    let msg = "";
    try {
      await op.run({ nodeId: "n1", operationId: "set_params", input: { bucket: "\u6D77\u7EF5", params: { margin: 10 } } }, ctx());
    } catch (e) {
      msg = e.message;
    }
    ok("C3 \u4E0D\u5B58\u5728\u7684\u6876 \u2192 \u62A5\u9519\u5E76\u5217\u51FA\u53EF\u9009", /没有这个桶|请指定 bucket/.test(msg), msg);
    const ro = await op.run({ nodeId: "n1", operationId: "set_params", input: { bucket: "A", params: { margin: 10 } } }, ctx(false));
    ok("C4 \u53EA\u8BFB\u753B\u5E03\u62D2\u7EDD", !ro.ok && /只读/.test(ro.message));
    ok("C5 \u53EA\u8BFB\u753B\u5E03\u53EF\u8BFB", (await op.run({ nodeId: "n1", operationId: "list_buckets" }, ctx(false))).ok);
  });
  await run("D", () => {
    const no = readFileSync("src/app/editor/agent/tools/nodeOps.ts", "utf8");
    ok("D1 \u8BFB\u6876\u4E0E\u5361\u7247\u540C\u53E3\uFF08layoutModelOf + bucketParamsOf + resultFreshnessOf\uFF09", /layoutModelOf\(ctx\.getNodes\(\)/.test(no) && /bucketParamsOf\(data, g\)/.test(no) && /resultFreshnessOf\(r,/.test(no));
    ok("D2 \u5199\u53EA\u8D70 layoutWrites", /withBucketParams\(x, key, patch\)/.test(no) && /withBucketExcluded\(x, key,/.test(no) && /withRowSelection\(x, key,/.test(no) && /withBucketParamsReset\(x, key\)/.test(no));
    ok("D3 \u53C2\u6570\u767D\u540D\u5355\uFF08\u53EA\u6536\u5DF2\u77E5\u5B57\u6BB5\u4E0E\u5408\u6CD5\u679A\u4E3E\uFF09", /const PARAM_RULES/.test(no) && /v === "sparrow" \|\| v === "nestfab"/.test(no));
    ok("D4 \u65F6\u6863\u6309\u5F15\u64CE\u8BB0\uFF08\u4E24\u79CD\u5F15\u64CE\u5404\u4E00\u5957\uFF09", /timePresetByEngine = \{ \.\.\.cur\.timePresetByEngine, \[engine\]/.test(no));
    ok("D5 nodeOps \u91CC\u4E0D\u5F00\u59CB\u6392\u7248\u3001\u4E0D\u5BFC\u5165\u5BB9\u5668", !/startNesting|withContainers/.test(no));
    ok("D6 \u4E0D\u76F4\u63A5\u5199 results", !/results:\s*\{/.test(no));
  });
})();
console.log(`
[\u753B\u5E03 Agent \u6392\u7248] \u901A\u8FC7 ${pass} \u6761${fail2 ? `\uFF0C\u5931\u8D25 ${fail2} \u6761` : ""}`);
if (fail2) process.exit(1);
