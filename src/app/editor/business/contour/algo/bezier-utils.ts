/**
 * Bezier curve utilities for anchor point editing with control handles
 */

import { Point } from './vision';

// 重新导出 Point：contourOps / contourPathActions 等都从这里取（旧项目靠 noUnusedLocals 宽松才没报）
export type { Point } from './vision';

/**
 * 锚点类型 —— 与目标站源码对齐
 * 目标站 _penPoints[{x,y,cpIn,cpOut}] + _penSmoothPoints[bool]（平行数组）
 * 为兼容历史调用，同时保留 type 字段（corner/symmetric/smooth）
 */
/**
 * 锚点类型 —— 严格对齐目标站 _penSmoothPoints（只有两态）
 *   'smooth'  = 平滑（两侧控制柄等角联动）  → _penSmoothPoints[i] = true
 *   'corner'  = 尖角（两侧独立）           → _penSmoothPoints[i] = false
 * 历史值 'symmetric' 已按目标站口径并入 'smooth'（长度不再强制等长）
 */
/**
 * 锚点类型。
 *
 * 'symmetric' 是**历史值**（旧代码里仍在写入/比较），语义等同 'smooth'（两侧控制柄等角联动）。
 * 目标站只有两态，所以这里保留三态类型、但运行时一律按 smooth / corner 处理
 * —— 与旧项目 `_penSmoothPoints` 的布尔数组口径一致。
 */
type AnchorType = 'smooth' | 'corner' | 'symmetric';

/** 控制柄有效性阈值（目标站 du = 1e-6） */
export const HANDLE_EPS = 1e-6;

/** 控制柄是否有效（目标站 m1()） */
export function hasHandle(v: Point | null | undefined): boolean {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}

export interface BezierPoint {
  x: number;              // 锚点位置
  y: number;
  /** 入控制柄（相对锚点的偏移）—— 目标站 _penPoints[].cpIn */
  cpIn?: Point;
  /** 出控制柄（相对锚点的偏移）—— 目标站 _penPoints[].cpOut */
  cpOut?: Point;
  type: AnchorType;
}

/** 目标站平行数组里的「平滑标记」→ 单点 type */
export function smoothToType(smooth: boolean): AnchorType {
  return smooth ? 'smooth' : 'corner';
}

/** 单点 type → 平滑标记 */
export function typeToSmooth(t: AnchorType | string | undefined): boolean {
  // 'symmetric' 是历史值，按目标站口径等同 'smooth'
  return t === 'smooth' || t === 'smooth';
}

/**
 * 锚点数组 → 目标站平行数组 _penSmoothPoints
 * 有控制柄的点默认视为平滑
 */
export function toSmoothFlags(points: BezierPoint[]): boolean[] {
  return points.map((p) => {
    if (p.type === 'corner') return false;
    if (typeToSmooth(p.type)) return true;
    return hasHandle(p.cpIn) || hasHandle(p.cpOut);
  });
}

/**
 * 目标站平行数组 → 回填每个点的 type
 */
export function applySmoothFlags(
  points: BezierPoint[],
  flags: boolean[],
): BezierPoint[] {
  return points.map((p, i) => ({
    ...p,
    type: smoothToType(flags[i] !== false),
  }));
}


/**
 * Calculate angle between two points in radians
 */
function angleBetween(p1: Point, p2: Point): number {
  return Math.atan2(p2.y - p1.y, p2.x - p1.x);
}

/**
 * Calculate distance between two points
 *
 * 【照抄说明】源项目原样保留。它在源项目里只被钢笔交互函数（命中/拖拽）调用，
 * 而那些函数按用户裁定归"手绘钢笔节点"、本次未搬入 → 这里暂时无人调用。
 * 加 export 而非删除：逻辑一字未改，将来钢笔节点搬回来时直接可用。
 */
export function distance(p1: Point, p2: Point): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Normalize angle difference to [-PI, PI]
 */
function normalizeAngle(angle: number): number {
  while (angle > Math.PI) angle -= 2 * Math.PI;
  while (angle < -Math.PI) angle += 2 * Math.PI;
  return angle;
}

/**
 * Generate smart control handles based on neighboring points
 * This creates smooth curves by analyzing the tangent direction
 */
function generateSmartHandles(
  point: Point,
  prev: Point,
  next: Point,
  handleLength: number = 0.3
): { cpIn: Point; cpOut: Point } {
  // Calculate vectors to neighbors
  const toPrev = { x: prev.x - point.x, y: prev.y - point.y };
  const toNext = { x: next.x - point.x, y: next.y - point.y };
  
  // Calculate distances
  const distPrev = Math.hypot(toPrev.x, toPrev.y);
  const distNext = Math.hypot(toNext.x, toNext.y);
  
  // If coincident points, return zero handles
  if (distPrev < 0.001 || distNext < 0.001) {
    return {
      cpIn: { x: 0, y: 0 },
      cpOut: { x: 0, y: 0 }
    };
  }
  
  // Calculate tangent direction (average of normalized vectors)
  const tangentX = (toNext.x / distNext - toPrev.x / distPrev) / 2;
  const tangentY = (toNext.y / distNext - toPrev.y / distPrev) / 2;
  const tangentLen = Math.hypot(tangentX, tangentY);
  
  if (tangentLen < 0.001) {
    // Collinear points - use direct direction
    const angle = Math.atan2(toNext.y, toNext.x);
    const lenIn = distPrev * handleLength;
    const lenOut = distNext * handleLength;
    
    return {
      cpIn: { x: -Math.cos(angle) * lenIn, y: -Math.sin(angle) * lenIn },
      cpOut: { x: Math.cos(angle) * lenOut, y: Math.sin(angle) * lenOut }
    };
  }
  
  // Normalize tangent
  const normTangentX = tangentX / tangentLen;
  const normTangentY = tangentY / tangentLen;
  
  // 按到相邻点的距离缩放控制柄长度
  const cpInLen = distPrev * handleLength;
  const cpOutLen = distNext * handleLength;
  
  return {
    cpIn: { 
      x: -normTangentX * cpInLen, 
      y: -normTangentY * cpInLen 
    },
    cpOut: { 
      x: normTangentX * cpOutLen, 
      y: normTangentY * cpOutLen 
    }
  };
}

/**
 * Determine anchor type based on angle between adjacent segments
 * Sharp corners become 'corner', smooth curves become 'smooth'
 */
function determineAnchorType(
  prev: Point,
  current: Point,
  next: Point
): AnchorType {
  const angle1 = angleBetween(prev, current);
  const angle2 = angleBetween(current, next);
  const angleDiff = Math.abs(normalizeAngle(angle2 - angle1));
  const angleDegrees = angleDiff * 180 / Math.PI;
  
  // Sharp corner threshold: > 150 degrees difference
  if (angleDegrees > 150) {
    return 'corner';
  }
  
  // Very gentle curve: < 15 degrees difference - use symmetric
  if (angleDegrees < 15) {
    return 'symmetric';
  }
  
  // Default to smooth for moderate curves
  return 'smooth';
}

/**
 * Convert legacy Point[] array to BezierPoint[] with smart handle generation
 * This maintains backward compatibility while adding curve support
 */
export function convertToBezierPoints(
  points: Point[],
  autoGenerateHandles: boolean = true
): BezierPoint[] {
  if (points.length < 2) {
    return points.map(p => ({
      x: p.x,
      y: p.y,
      type: 'corner' as AnchorType
    }));
  }
  
  return points.map((point, i) => {
    const prev = points[(i - 1 + points.length) % points.length];
    const next = points[(i + 1) % points.length];
    
    const bezierPoint: BezierPoint = {
      x: point.x,
      y: point.y,
      type: 'corner'
    };
    
    if (autoGenerateHandles) {
      const type = determineAnchorType(prev, point, next);
      bezierPoint.type = type;
      if (type !== 'corner') {
        const handles = generateSmartHandles(point, prev, next);
        bezierPoint.cpIn = handles.cpIn;
        bezierPoint.cpOut = handles.cpOut;
      }
    }
    
    return bezierPoint;
  });
}

/**
 * Convert BezierPoint[] back to simple Point[] (for export compatibility)
 */
export function convertToSimplePoints(bezierPoints: BezierPoint[]): Point[] {
  return bezierPoints.map(bp => ({ x: bp.x, y: bp.y }));
}

/**
 * Apply constraints to handles based on anchor type
 * - smooth: handles are collinear (180 degrees)
 * - symmetric: handles are collinear and equal length
 * - corner: handles are independent (no constraint)
 */
export function constrainHandles(
  point: BezierPoint,
  modifiedHandle: 'in' | 'out'
): BezierPoint {
  if (point.type === 'corner') {
    return point; // No constraints for corner points
  }
  
  if (!point.cpIn || !point.cpOut) {
    return point; // Need both handles to apply constraints
  }
  
  const modified = modifiedHandle === 'in' ? point.cpIn : point.cpOut;
  const other = modifiedHandle === 'in' ? point.cpOut : point.cpIn;
  
  // Calculate angle of modified handle
  const angle = Math.atan2(modified.y, modified.x);
  const oppositeAngle = angle + Math.PI;
  
  // 目标站只有「平滑」一种约束：对侧等角、长度各自保留
  if (point.type === 'smooth') {
    // Smooth: opposite handle keeps its length but aligns angle
    const otherLength = Math.hypot(other.x, other.y);
    const newOther = {
      x: Math.cos(oppositeAngle) * otherLength,
      y: Math.sin(oppositeAngle) * otherLength
    };
    
    if (modifiedHandle === 'in') {
      point.cpOut = newOther;
    } else {
      point.cpIn = newOther;
    }
  }
  
  return point;
}

/**
 * Create a new bezier point with smart type detection
 * Used when inserting new points by clicking on segments
 */
export function createSmartBezierPoint(
  position: Point,
  prevAnchor: BezierPoint,
  nextAnchor: BezierPoint
): BezierPoint {
  // Check if neighbors have curves
  const prevHasCurve = !!(prevAnchor.cpOut);
  const nextHasCurve = !!(nextAnchor.cpIn);
  
  // If both neighbors are curved, make this point curved too
  if (prevHasCurve && nextHasCurve) {
    const handles = generateSmartHandles(
      position,
      { x: prevAnchor.x, y: prevAnchor.y },
      { x: nextAnchor.x, y: nextAnchor.y },
      0.3
    );
    
    return {
      x: position.x,
      y: position.y,
      type: 'smooth',
      cpIn: handles.cpIn,
      cpOut: handles.cpOut
    };
  }
  
  // Otherwise create a corner point
  return {
    x: position.x,
    y: position.y,
    type: 'corner'
  };
}

/**
 * Subdivide a cubic bezier curve into line segments
 * Used for DXF export and precise rendering
 */
function subdivideBezierCurve(
  p0: Point,
  cp1: Point,
  cp2: Point,
  p1: Point,
  segments: number = 20
): Point[] {
  const points: Point[] = [];
  
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const t1 = 1 - t;
    
    // Cubic bezier formula: B(t) = (1-t)³P0 + 3(1-t)²tP1 + 3(1-t)t²P2 + t³P3
    const x = t1**3 * p0.x + 3 * t1**2 * t * cp1.x + 3 * t1 * t**2 * cp2.x + t**3 * p1.x;
    const y = t1**3 * p0.y + 3 * t1**2 * t * cp1.y + 3 * t1 * t**2 * cp2.y + t**3 * p1.y;
    
    points.push({ x, y });
  }
  
  return points;
}

/**
 * Convert entire bezier contour to polyline (for DXF export)
 */
export function bezierContourToPolyline(
  contour: BezierPoint[],
  segmentsPerCurve: number = 20
): Point[] {
  if (contour.length < 2) {
    return contour.map(p => ({ x: p.x, y: p.y }));
  }
  
  const result: Point[] = [];
  
  for (let i = 0; i < contour.length; i++) {
    const curr = contour[i];
    const next = contour[(i + 1) % contour.length];
    
    // 源码 ko L21140-21188：**只要一侧有控制柄就是曲线**，缺的那一侧用锚点本身
    // （旧的「两侧都有才是曲线」是错的：单侧柄会被画成直线）
    if (hasHandle(curr.cpOut) || hasHandle(next.cpIn)) {
      const cp1 = hasHandle(curr.cpOut)
        ? { x: curr.x + curr.cpOut!.x, y: curr.y + curr.cpOut!.y }
        : { x: curr.x, y: curr.y };
      const cp2 = hasHandle(next.cpIn)
        ? { x: next.x + next.cpIn!.x, y: next.y + next.cpIn!.y }
        : { x: next.x, y: next.y };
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

/**
 * Toggle anchor type in sequence: corner -> smooth -> symmetric -> corner
 */
export function toggleAnchorType(currentType: AnchorType): AnchorType {
  switch (currentType) {
    case 'corner':
      return 'smooth';
    case 'smooth':
      return 'symmetric';
    case 'symmetric':
      return 'corner';
  }
}

/**
 * Update anchor to new type and regenerate handles if needed
 */
export function changeAnchorType(
  point: BezierPoint,
  newType: AnchorType,
  prevPoint: Point,
  nextPoint: Point
): BezierPoint {
  const updated = { ...point, type: newType };
  
  if (newType === 'corner') {
    // Keep handles for corner type (preserves Alt-break result)
    // No-op: handles stay as-is
  } else if (!updated.cpIn || !updated.cpOut) {
    // Generate handles if switching from corner to smooth/symmetric
    const handles = generateSmartHandles(
      { x: point.x, y: point.y },
      prevPoint,
      nextPoint
    );
    updated.cpIn = handles.cpIn;
    updated.cpOut = handles.cpOut;
  }
  
  return updated;
}
