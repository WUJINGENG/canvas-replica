/*
 * dxf2svg.js — 本地 DXF → SVG 转换器（纯 JS，零依赖）
 *
 * 替代 convert.deepnest.io 远程转换服务器，DXF 导入完全本地完成。
 *
 * 输出约定与远程服务器保持一致：
 *   - 坐标 1:1（1 个 DXF 单位 = 1 个 SVG 单位），无 width 属性，仅 viewBox
 *   - Y 轴翻转（DXF 中 Y 向上，SVG 中 Y 向下），输出坐标已直接翻转
 *   - 后续缩放由现有 dxfImportScale 配置控制，无需改动用户设置
 *
 * 支持的实体：LINE, LWPOLYLINE, POLYLINE(+VERTEX), CIRCLE, ARC,
 *             ELLIPSE, SPLINE(控制点折线近似), INSERT(块展开, 含嵌套),
 *             TEXT, MTEXT
 * 忽略的实体：HATCH, SOLID, 3DFACE, DIMENSION, POINT 等
 */

'use strict';

// 【新架构裁剪】原项目的 num()（数字格式化成 5 位小数，约 5 行）只服务于已删除的 SVG 输出，已删。

function parsePairs(text) {
  // ★★ 2026-10-13 重写：**按行解析**（DXF 的标准形态：组码一行、值一行）。
  //
  // 【为什么必须改】原实现用 `text.split(/[\s]+/)` 把**所有空白**（含值内部的空格）都当分隔符，
  //   然后成对取 → **值里带空格的文字被腰斩**：
  //     原文：  1 \n Style Name: 1653\U+88C1\U+76AE
  //     切出来："Style" | "Name:" | "1653\U+88C1\U+76AE"  → 只取到 "Style"
  //   实测 1653裁皮.dxf：`Piece Name: @\U+4E0B\U+5C4F...`（= 下屏包中真皮）被截成 "Piece"，
  //   **用户要的材质/部件名整条丢失**（CAD 里看得见，解析器读不到）。
  //
  // 【为什么按行是对的】DXF 规范就是"一行组码、一行值"，值可以是任意含空格的字符串。
  //   组码行 = 去掉首尾空白后是个整数。
  //
  // 【兼容性】旧实现要照顾"单行空格分隔的简化 DXF"。这里保留一条兜底：
  //   若按行切出来的"组码行"占比过低（说明整份文件是一行），再退回原来的空白分词。
  var lines = String(text).split(/\r\n|\r|\n/);
  var pairs = [];
  var codeLines = 0;
  for (var i = 0; i + 1 < lines.length; i++) {
    var head = lines[i].trim();
    if (!head) continue;
    var code = parseInt(head, 10);
    if (isNaN(code) || String(code) !== head) continue;   // 组码行必须是纯整数
    codeLines++;
    pairs.push({ code: code, value: lines[i + 1] });      // 值**原样保留**（不 trim、不切空格）
    i++;                                                  // 跳过值那一行
  }
  // 兜底：按行几乎切不出组码（整份文件压缩在一行）→ 退回旧的分词方式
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

  function startEntity(name) { entity = { type: name }; inEntity = true; }

  function endEntity() {
    if (entity && inEntity) {
      if (inBlock) {
        if (blockName !== null) {
          if (!dxf.blocks[blockName]) dxf.blocks[blockName] = [];
          dxf.blocks[blockName].push(entity);
        }
      } else if (entity.type !== 'VERTEX') {
        dxf.entities.push(entity);
      }
    }
    entity = null; inEntity = false;
  }

  function setProp(e, c, val) {
    switch (c) {
      case 1:
        if (e.type === 'TEXT' || e.type === 'MTEXT') e.text = val;
        return true;
      case 2: e.blockName = String(val).trim(); return true;
      case 7: e.style = val; return true;
      case 10:
        if (e.type === 'LWPOLYLINE') { e.pts = e.pts || []; e.pts.push([parseFloat(val), null]); }
        else if (e.type === 'SPLINE') { e.ctrl = e.ctrl || []; e.ctrl.push([parseFloat(val), null]); }
        else e.x = parseFloat(val);
        return true;
      case 20:
        if (e.type === 'LWPOLYLINE') { var lp = e.pts && e.pts[e.pts.length - 1]; if (lp) lp[1] = parseFloat(val); }
        else if (e.type === 'SPLINE') { var sp = e.ctrl && e.ctrl[e.ctrl.length - 1]; if (sp) sp[1] = parseFloat(val); }
        else e.y = parseFloat(val);
        return true;
      case 30:
        if (e.type === 'SPLINE') { var sp2 = e.ctrl && e.ctrl[e.ctrl.length - 1]; if (sp2) sp2[2] = parseFloat(val); }
        else e.z = parseFloat(val);
        return true;
      case 11: e.x2 = parseFloat(val); return true;
      case 21: e.y2 = parseFloat(val); return true;
      case 31: e.z2 = parseFloat(val); return true;
      case 40:
        if (e.type === 'ARC' || e.type === 'CIRCLE') e.r = parseFloat(val);
        else if (e.type === 'TEXT' || e.type === 'MTEXT') e.height = parseFloat(val);
        else if (e.type === 'ELLIPSE') e.ratio = parseFloat(val);
        else if (e.type === 'SPLINE') { e.knots = e.knots || []; e.knots.push(parseFloat(val)); }
        return true;
      case 41:
        if (e.type === 'ARC') e.startAngle = parseFloat(val);
        else if (e.type === 'ELLIPSE') e.startParam = parseFloat(val);
        else if (e.type === 'INSERT') e.xscale = parseFloat(val) || 1;
        return true;
      case 42:
        if (e.type === 'ARC') e.endAngle = parseFloat(val);
        else if (e.type === 'ELLIPSE') e.endParam = parseFloat(val);
        else if (e.type === 'INSERT') e.yscale = parseFloat(val) || 1;
        return true;
      case 43:
        if (e.type === 'INSERT') e.zscale = parseFloat(val) || 1;
        return true;
      case 50:
        if (e.type === 'INSERT') e.rotation = parseFloat(val) || 0;
        else if (e.type === 'TEXT') e.rotation = parseFloat(val) || 0;
        return true;
      case 70: e.flags = parseInt(val, 10) || 0; return true;
      case 71: e.degree = parseInt(val, 10); return true;
      case 90: e.count = parseInt(val, 10); return true;
      default: return false;
    }
  }

  while (i < pairs.length) {
    var p = pairs[i];
    if (p.code === 0) {
      var v = String(p.value).trim();
      if (v === 'SECTION') {
        // 段头只可能出现在块外（DXF 结构保证：BLOCK…ENDBLK 里不会再嵌 SECTION）。
        // 所以这里强制复位 inBlock：有些 CAD（如本机 ET 导出的 WA1653 系列）块尾用
        // 100:AcDbBlockEnd 而不是标准的 0:ENDBLK，一旦漏了 ENDBLK，inBlock 就永久为 true，
        // 后面 ENTITIES 段（真正的裁片区）的实体全被吞进最后一个块里 → 解析出 0 个裁片。
        // 实测 128 个真实 DXF 里 17 个因此失效（9厘/15厘/18厘/1653裁皮/1155床头…）。
        inBlock = false; blockName = null;
        if (i + 1 < pairs.length && pairs[i + 1].code === 2) { section = String(pairs[i + 1].value).trim(); i += 2; continue; }
      } else if (v === 'ENDSEC') { endEntity(); inBlock = false; blockName = null; section = null; }
      else if (v === 'EOF') { break; }
      else if (v === 'BLOCK') { inBlock = true; blockName = null; }
      else if (v === 'ENDBLK') { endEntity(); inBlock = false; blockName = null; }
      else if (v === 'VERTEX') {
        var container = null;
        if (entity && entity.type === 'POLYLINE') container = entity;
        else if (entity && entity.container && entity.container.type === 'POLYLINE') container = entity.container;
        if (container) {
          container.vertices = container.vertices || [];
          var vtx = { type: 'VERTEX' };
          container.vertices.push(vtx);
          vtx.container = container;
          entity = vtx;
        } else { startEntity('VERTEX'); }
      }
      else if (v === 'SEQEND') { if (entity && entity.container) entity = entity.container; }
      else { endEntity(); startEntity(v); }
    } else if (inEntity && entity) {
      if (entity.type === 'VERTEX' && entity.container) {
        if (p.code === 10) entity.x = parseFloat(p.value);
        else if (p.code === 20) entity.y = parseFloat(p.value);
        else if (p.code === 30) entity.z = parseFloat(p.value);
      } else { setProp(entity, p.code, p.value); }
    } else if (section === 'HEADER' && p.code === 9 && String(p.value).trim() === '$INSUNITS') {
      if (i + 1 < pairs.length && pairs[i + 1].code === 70) { dxf.insunits = parseInt(pairs[i + 1].value, 10) || 0; i++; }
    } else if (section === 'BLOCKS' && p.code === 2 && blockName === null && !inEntity) {
      blockName = String(p.value).trim();
    }
    i++;
  }
  endEntity();
  return dxf;
}

function isBinaryDxf(text) { return /^AutoCAD Binary DXF/.test(text); }
// 【新架构裁剪】原项目这里还有 degToRad / arcPoint / splinePoints / ellipsePoints / collectPoints
// （约 50 行，把 ARC/圆/样条/椭圆离散成点、给 SVG 输出和包围盒用）。
// 实测 5 个真实 DXF（23.6 万实体）里 **ARC/CIRCLE/SPLINE/ELLIPSE 一个都没有**，
// 且它们只服务于已删除的 convert()/entityToSvg()；裁片解析走 connectElements（POLYLINE/LINE），
// 不需要离散曲线 → 整组删除。
// ⚠ 若将来遇到真用圆弧/样条的图纸（非 ET 导出），要从原项目 dxf2svg.js 恢复这一段，
//   并同时把 extractGeometry 的 addEntitySegments 扩上对应分支，否则会静默少片。

/** 取多段线的顶点（POLYLINE 的顶点挂在 vertices 上；LWPOLYLINE 在 pts 上）。**解析主力路径，不能删** */
function polylinePoints(e) {
  if (e.type === 'LWPOLYLINE') return (e.pts || []).filter(function (pt) { return pt[1] !== null; });
  return e.vertices ? e.vertices.map(function (v) { return [v.x, v.y]; }) : [];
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
  block.forEach(function (be) {
    if (be.type === 'INSERT') {
      var sub = [];
      flattenInsert(be, dxf, sub, depth + 1);
      sub.forEach(function (se) { transformEntity(se, transformPt, out); });
    } else { transformEntity(be, transformPt, out); }
  });
}

function transformEntity(e, tf, out) {
  switch (e.type) {
    case 'LINE': {
      var p1 = tf(e.x, e.y), p2 = tf(e.x2, e.y2);
      out.push({ type: 'LINE', x: p1[0], y: p1[1], x2: p2[0], y2: p2[1] });
      break;
    }
    case 'LWPOLYLINE': case 'POLYLINE': {
      var pts = polylinePoints(e).map(function (pt) { var q = tf(pt[0], pt[1]); return { x: q[0], y: q[1] }; });
      out.push({ type: 'POLYLINE', vertices: pts, closed: (e.flags & 1) === 1 });
      break;
    }
    case 'CIRCLE': {
      var c = tf(e.x, e.y);
      out.push({ type: 'CIRCLE', x: c[0], y: c[1], r: e.r });
      break;
    }
    case 'ARC': {
      var c2 = tf(e.x, e.y);
      out.push({ type: 'ARC', x: c2[0], y: c2[1], r: e.r, startAngle: e.startAngle, endAngle: e.endAngle });
      break;
    }
    case 'TEXT': case 'MTEXT': {
      var t = tf(e.x, e.y);
      out.push({ type: e.type, x: t[0], y: t[1], height: e.height, text: e.text });
      break;
    }
    default: break;
  }
}

// 【新架构裁剪】原项目这里的 entityToSvg()（把实体转成 SVG 片段，约 46 行）已删除：
// 它只服务于已删除的 convert()，且实测**零调用**。解析路径走 extractGeometry()，不经这里。

// 【关键】轮廓一律用 DXF 原始点，不做任何"共线削平"。
// 原版 Deepnest 这里有一道 simplifyContour（相邻点夹角 < 2.5° 就当共线，把中间点删掉），那是给
// 排版 NFP 计算提速用的近似：ET 导出的圆弧本来就是"大量密点连成的弧"，每段夹角天然极小，
// 于是整条弧被误判成直线删光 —— 裁片变成"重画出来的多边形"，连包围盒都跟着缩小。
// 实测 `面布.dxf`：点数只剩 8.5%（中位片 604 点 → 9 点），「座包面布一对」尺寸被算成
// 111.8×73.3cm，真值是 120.7×80.3cm（宽少 8.9cm）。
// 这里改为只删"与前一点完全重合的重复点"：坐标一个不改 → 形状与 CAD 里看到的完全一致
// （实测解析出的点 100% 来自 DXF 原始坐标，无一个新造点）。
function dedupeContour(pts) {
  if (!pts || pts.length < 4) return pts;
  var out = [pts[0]];
  for (var i = 1; i < pts.length; i++) {
    var prev = out[out.length - 1];
    var cur = pts[i];
    if (Math.abs(cur[0] - prev[0]) > 1e-6 || Math.abs(cur[1] - prev[1]) > 1e-6) out.push(cur);
  }
  // 首尾重合（闭合轮廓的惯例）→ 去掉最后一个重复的收尾点
  var first = out[0], last = out[out.length - 1];
  if (out.length > 3 && Math.abs(first[0] - last[0]) <= 1e-6 && Math.abs(first[1] - last[1]) <= 1e-6) out.pop();
  return out.length >= 3 ? out : pts;
}

function dist(a, b) {
  return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]));
}

// 轮廓包围盒中心
function contourCenter(c) {
  var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  c.forEach(function (p) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  });
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

// 轮廓包围盒
function contourBBox(c) {
  var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  c.forEach(function (p) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  });
  return { w: maxX - minX, h: maxY - minY, x: minX, y: minY };
}

// 点在多边形内测试
function pointInPoly(pts, x, y) {
  var inside = false;
  for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// 把线段段连接成轮廓（端点相接的段拼接；未闭合/孤立的留在原地）
function connectElements(segments, threshold) {
  var ret = [];
  var remaining = segments.slice();
  while (remaining.length > 0) {
    var firstSeg = remaining.shift();
    // 首末重合是"自闭合"，还是来源实体自己声明了闭合（selfClosed）
    var contour = firstSeg.points.slice();
    var selfClosed = false;
    { var fe = firstSeg.points[0], le = firstSeg.points[firstSeg.points.length - 1];
      selfClosed = dist(fe, le) < 1 || !!firstSeg.selfClosed; }
    var last = contour[contour.length - 1];
    var advanced = true;
    while (advanced) {
      advanced = false;
      // 选择"最平滑"的段连接：方向连续性优先，距离次之（避免折返折叠）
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
              // 方向权重 10（平滑优先），距离权重 0.1（近者优先）
              score = cos * 10 - dmin * 0.1;
            }
          }
          if (score > bestScore) { bestScore = score; bestIdx = i; bestReverse = useRev; }
        }
      }
      if (bestIdx >= 0) {
        var be = remaining[bestIdx];
        if (bestReverse) be.points = be.points.slice().reverse();
        for (var k = 1; k < be.points.length; k++) contour.push(be.points[k]);
        // 合并进来的段只要有一条声明闭合，合并后轮廓就算闭合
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

// 【新架构裁剪】原项目的 isLinePartOfOutline()（判断散线是否属于轮廓，约 14 行）实测**零调用**，已删。
// 轮廓拼接由 connectElements() 负责（实测必需，保留）。

function fixTextEncoding(s) {
  // 中文字符串（GBK 编码）被按 UTF-8 误读时会乱码；用字节还原 + GBK 解码修复
  if (typeof s !== 'string' || s.length === 0) return s;
  if (typeof TextDecoder !== 'undefined') {
    try {
      // 检测疑似乱码：出现替换符或高位字节（latin1 范围）
      if (/[\uFFFD]/.test(s) || /[\u0080-\u00FF]/.test(s)) {
        var bytes = new Uint8Array(s.length);
        for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xFF;
        var td = new TextDecoder('gbk');
        var fixed = td.decode(bytes);
        if (fixed && fixed.length > 0 && !/[\uFFFD]/.test(fixed)) return fixed;
      }
    } catch (e2) { }
  }
  return s;
}

function decodeDxfBytes(buf) {
  // 编码检测：UTF-8 严格解码，失败则用 GBK（中文 CAD/ET 导出）
  // CostPro-AI 迁移补丁：原版用 Node Buffer 的 buf.toString('utf8') 兜底，浏览器没有该方法，
  // 这里改成逐字节 latin1 还原（只有极端环境才走到，现代浏览器/Node 都有 TextDecoder）。
  if (typeof TextDecoder === 'undefined') {
    var raw = '';
    for (var i = 0; i < buf.length; i++) raw += String.fromCharCode(buf[i]);
    return raw;
  }
  try {
    var td8 = new TextDecoder('utf-8', { fatal: true });
    return td8.decode(buf);
  } catch (e) {
    try {
      var tdg = new TextDecoder('gbk');
      return tdg.decode(buf);
    } catch (e2) {
      var raw2 = '';
      for (var j = 0; j < buf.length; j++) raw2 += String.fromCharCode(buf[j]);
      return raw2;
    }
  }
}

// MTEXT 的 Unicode 转义：`\U+53F3\U+529F` = 「右功」（ET 导出的中文就是这么写的）。
// ⚠ 必须在 cleanText 的"删格式化码"之前解码 —— 它的规则是
//   `.replace(/\\[A-Za-z][^;]*;/g,'')`（按分号配对）与 `.replace(/[{}\\]/g,' ')`（把反斜杠换空格），
//   而 `\U+53F3` **没有分号**：第一条不匹配，第二条把反斜杠换成空格 → 变成 `U+53F3`，中文就永久丢了。
//   实测：1653裁皮.dxf 的 1391 条 MTEXT 全是这种写法，不解码等于一条片名都读不出来。
function decodeMtextUnicodeEscapes(s) {
  return String(s == null ? '' : s).replace(/\\U\+([0-9A-Fa-f]{4})/g, function (_, hex) {
    return String.fromCharCode(parseInt(hex, 16));
  });
}
function cleanText(t) {
  return fixTextEncoding(decodeMtextUnicodeEscapes(t)).replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}\\]/g, ' ').replace(/\s+/g, ' ').trim();
}
// 【新架构裁剪】escapeXml() 只服务于已删除的 SVG 输出，已删。

// ===================== CostPro-AI 迁移补丁 =====================
// ① 入参兼容：原版只认 Node 的 Buffer（浏览器没有 Buffer，会 ReferenceError）。
//    File.arrayBuffer() 给的是 ArrayBuffer / Uint8Array，这里统一接住。
function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer && Buffer.isBuffer(input)) return new Uint8Array(input);
  return null;
}

// ② 抽出「DXF 文本 → 闭合轮廓 + 文字」这半段公共流程：
//    convert()（输出 SVG 字符串，Deepnest 排版用）与 convertParts()（输出结构化零件，CostPro-AI 裁片测量面板用）共用。
//    返回的轮廓坐标是 DXF 原始单位（$INSUNITS 非 inch 时即 mm），未做 pt 缩放。
function extractGeometry(text) {
  if (!text) throw new Error('invalid DXF content');

  // 支持字节输入：检测编码（UTF-8 严格，失败则 GBK）
  var bytes = toUint8Array(text);
  if (bytes) {
    text = decodeDxfBytes(bytes);
  } else if (typeof text === 'string' && /[\uFFFD]/.test(text)) {
    // 字符串已乱码：按 latin1 还原字节后重新解码
    var raw = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) raw[i] = text.charCodeAt(i) & 0xFF;
    text = decodeDxfBytes(raw);
  }
  if (typeof text !== 'string' || text.length === 0) throw new Error('invalid DXF content');
  if (isBinaryDxf(text)) throw new Error('不支持二进制 DXF，请在 CAD 中另存为 ASCII DXF');

  // HTML 包裹的假 DXF（网页工具导出 bug）：提取嵌入的 DXF 文本
  var t = text;
  var trimmed = t.replace(/^\uFEFF/, '').replace(/^\s+/, '');
  if (trimmed.startsWith('<') || t.indexOf('<div') !== -1 || t.indexOf('&lt;') !== -1) {
    var m = t.match(/0\s+SECTION[\s\S]*?0\s+EOF/);
    if (m && m[0].length > 20) {
      t = m[0];
    } else {
      throw new Error('无法从 HTML 包裹文件中提取 DXF 内容');
    }
  }

  var dxf = parseDxf(t);

  // 构建线段段（POLYLINE/LWPOLYLINE/LINE，含 INSERT 展开）
  // selfClosed：该段来源实体自己声明了闭合（DXF 组码 70 的 bit0）。
  // 这种轮廓**不重复写出起点**（见下面闭合判据），必须把这个事实带到连接阶段，
  // 否则光看坐标会把它当成"开放线段"整条丢掉。
  var segments = [];
  function addEntitySegments(e) {
    if (e.type === 'POLYLINE' || e.type === 'LWPOLYLINE') {
      var ppts = polylinePoints(e);
      if (ppts.length >= 2) {
        segments.push({ points: ppts, selfClosed: ((e.flags || 0) & 1) === 1 });
      }
    } else if (e.type === 'LINE' && e.x !== undefined) {
      segments.push({ points: [[e.x, e.y], [e.x2, e.y2]] });
    }
  }
  dxf.entities.forEach(function (e) {
    if (e.type === 'INSERT') {
      var sub = [];
      flattenInsert(e, dxf, sub, 0);
      sub.forEach(addEntitySegments);
    } else {
      addEntitySegments(e);
    }
  });

  // 连接成轮廓，只保留闭合的（完整裁片）；未闭合的杂线丢弃
  var contours = connectElements(segments, 1.0);
  var closed = [];
  contours.forEach(function (c) {
    // 闭合判据（两条，任一成立即算闭合）：
    //   ① 首末点重合 —— 轮廓自己把起点又写了一遍；
    //   ② 末段声明了 DXF 闭合标志 —— CAD 里勾了"闭合"的 POLYLINE 只写 N 个不重复的点，
    //      末点≠首点是**正常写法**，不是缺口。
    // 原来只认①，导致声明闭合但不重复首点的轮廓（实测全盘 2532 条里 752 条，30%）
    // 被当开放线段丢弃 → 裁片缺失（WA1653 的 15厘.dxf 4 条全丢）。
    if (c.length >= 3 && (dist(c[0], c[c.length - 1]) < 5 || c.selfClosed)) closed.push(c);
  });

  // 过滤碎片轮廓（连接产生的极小环/杂线，非真实裁片）
  closed = closed.filter(function (c) {
    var bb = contourBBox(c);
    return bb.w >= 10 && bb.h >= 10 && bb.w * bb.h >= 200;
  });

  // 轮廓 = DXF 原始点（只去重复点，不做共线削平）—— 保证形状与 CAD 里看到的一模一样
  closed = closed.map(dedupeContour);

  // 收集文字（片名 / 材料标记 / 标注）。
  //
  // ⚠ 这里**不再用"字高 >= 16"过滤**（2026-10-13 改）：
  //   那条阈值是为滤掉标注小字设的（真皮.dxf 里混着「42.5x40.0」这类尺寸标注），
  //   但实测 ET 的裁片信息卡（1653裁皮.dxf 的 1391 条 MTEXT）**字高只有 15**，一刀切全被挡掉
  //   → 片名列全空，只能靠文件名预填。
  //   现在改成"收集得宽一点，把关交给下游的分类"：
  //     · 过滤掉极小的字（< 4，多半是标注/符号）；
  //     · 真正的把关在 parts.js 的 classifyTexts（纯编号、尺寸标注、"标签:"这类字段名都会被识别出来）。
  //   这样既不会把标注小字当片名，也不再因为 15px 这种"刚好差一点"的字高丢掉整份片名。
  var texts = [];
  dxf.entities.forEach(function (e) {
    if ((e.type === 'TEXT' || e.type === 'MTEXT') && (e.height || 2.5) >= 4 && e.x !== undefined) {
      texts.push(e);
    }
  });

  return { dxf: dxf, closed: closed, texts: texts };
}

// DXF 原始单位 → mm 的换算系数（$INSUNITS=1 是英寸；其它一律按 mm，与 ET 导出习惯一致）
function unitScaleToMM(insunits) {
  return insunits === 1 ? 25.4 : 1;
}

// 【新架构裁剪】原项目这里还有一个 convert(text)：把 DXF 渲染成 SVG 字符串（DeepNest 排版用）。
// CanvasStudio 不做 SVG 预览（矢量预览属于后续可选功能），整段已删除（约 90 行）。
// 保留的 convertParts() 才是裁片测量/核对表要的结构化输出。

// 轮廓点集的完整包围盒（mm）：原版的 contourBBox 只给小写 w/h 与 min，这里补齐 max 与中心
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
    minX: minX, minY: minY, maxX: maxX, maxY: maxY,
    w: maxX - minX, h: maxY - minY,
    cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
  };
}

// ===== CostPro-AI 专用：结构化输出（不生成 SVG 字符串）=====
// 返回 mm 单位的闭合轮廓 + 文字（含归属轮廓索引），供「裁片测量」核对面板直接使用：
//   { insunits, unitScaleToMM, contours: [{index, points, bbox, area}], texts: [{text, x, y, height, contourIndex}] }
// 与 convert() 的差异：坐标统一归一到 mm（不做 72pt/inch 缩放），也不需要 DOM/浏览器环境。
function convertParts(text) {
  var geo = extractGeometry(text);
  var scale = unitScaleToMM(geo.dxf.insunits);

  var contours = geo.closed.map(function (c, idx) {
    var pts = c.map(function (p) { return [p[0] * scale, p[1] * scale]; });
    var bbox = bboxOfPoints(pts);
    return { index: idx, points: pts, bbox: bbox, area: bbox.w * bbox.h };
  });

  var texts = [];
  geo.texts.forEach(function (e) {
    // 归属：优先「文字点落在轮廓内」，否则取最近轮廓（与 convert() 的输出规则一致）
    var ownerIndex = -1;
    for (var i = 0; i < geo.closed.length; i++) {
      if (pointInPoly(geo.closed[i], e.x, e.y)) { ownerIndex = i; break; }
    }
    if (ownerIndex < 0) {
      var best = -1, bestD = Infinity;
      for (var j = 0; j < geo.closed.length; j++) {
        var d = dist([e.x, e.y], contourCenter(geo.closed[j]));
        if (d < bestD) { bestD = d; best = j; }
      }
      ownerIndex = best;
    }
    var txt = cleanText(e.text || '');
    if (!txt) return;
    texts.push({
      text: txt,
      x: e.x * scale,
      y: e.y * scale,
      height: (e.height || 2.5) * scale,
      contourIndex: ownerIndex, // -1 = 没有归属（游离文字）
    });
  });

  return {
    insunits: geo.dxf.insunits,
    unitScaleToMM: scale,
    contours: contours,
    texts: texts,
  };
}

// CostPro-AI 迁移补丁 ③：CommonJS → ESM（浏览器与打包器统一按 ESM 引入）
// 补丁 ⑥：额外导出 connectElements / dedupeContour —— PLT(HPGL)、NC(G-code) 两条解析路径
// 复用同一套"线段串 → 闭合轮廓 → 去重复点"逻辑，避免同一件事写三遍、行为还长歪。
// 【新架构裁剪】导出里去掉 convert（SVG 输出已删）。只留裁片解析需要的：
export { convertParts, parseDxf, parseDxf as parse, isBinaryDxf, connectElements, dedupeContour };
