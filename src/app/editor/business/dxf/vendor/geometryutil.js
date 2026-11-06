/*!
 * General purpose geometry functions for polygon/Bezier calculations
 * Copyright 2015 Jack Qiao
 * Licensed under the MIT license
 */

// CostPro-AI 迁移补丁：ESM 化
// 原文件结尾是 `}(this))`，在 ESM 严格模式下 this === undefined 会崩；改成挂到局部对象再导出。
//
// ★ 2026-09-21 裁剪（过度设计审计 · 第 3 轮，原 2005 行 → 本版）：
//   全仓只用到这里 6 个成员 ——
//     · wasteRect.js        → largestRectangleArea
//     · vendor/svgparser.js → almostEqual / almostEqualPoints /
//                             QuadraticBezier.linearize / CubicBezier.linearize / Arc.linearize
//   其余 18 个成员（noFitPolygon / polygonHull / polygonSlideDistance / calculateGlobalWaste /
//   searchStartPoint / rotatePolygon / getMaxRect …）是 Deepnest 的自动排版算法，本项目一次都没调用，
//   却会被打进用户下载包，故整段移除。
//   **未改动任何保留成员的一行代码**；裁剪前后已对 6 个成员随机输入做逐位比对，结果全等。
const GeometryUtilRoot = {};

(function(root){
	'use strict';
	
	// floating point comparison tolerance
	var TOL = Math.pow(10, -9); // Floating point error is likely to be above 1 epsilon
	
	function _almostEqual(a, b, tolerance){
		if(!tolerance){
			tolerance = TOL
		}
		return Math.abs(a - b) < tolerance;
	}
	
	function _withinDistance(p1, p2, distance){
		var dx = p1.x-p2.x;
		var dy = p1.y-p2.y;
		return ((dx*dx + dy*dy) < distance*distance);
	}
	
	function _degreesToRadians(angle){
		return angle*(Math.PI/180);
	}
	
	function _radiansToDegrees(angle){
		return angle*(180/Math.PI);
	}
	
	// public methods
	root.GeometryUtil = {

		almostEqual: _almostEqual,
		
		almostEqualPoints: function(a, b, tolerance){
			if(!tolerance){
				tolerance = TOL
			}
			var aa = a.x-b.x;
			var bb = a.y-b.y;

			if(((aa*aa) + (bb*bb)) < (tolerance * tolerance)){
				return true;
			}
			return false;
		},
		
		QuadraticBezier: {
			
			// Roger Willcocks bezier flatness criterion
			isFlat: function(p1, p2, c1, tol){
				tol = 4*tol*tol;
				
				var ux = 2*c1.x - p1.x - p2.x;
				ux *= ux;
				
				var uy = 2*c1.y - p1.y - p2.y;
				uy *= uy;
				
				return (ux+uy <= tol);
			},
			
			// turn Bezier into line segments via de Casteljau, returns an array of points
			linearize: function(p1, p2, c1, tol){
				var finished = [p1]; // list of points to return
				var todo = [{p1: p1, p2: p2, c1: c1}]; // list of Beziers to divide
				
				// recursion could stack overflow, loop instead
				while(todo.length > 0){
					var segment = todo[0];
					
					if(this.isFlat(segment.p1, segment.p2, segment.c1, tol)){ // reached subdivision limit
						finished.push({x: segment.p2.x, y: segment.p2.y});
						todo.shift();
					}
					else{
						var divided = this.subdivide(segment.p1, segment.p2, segment.c1, 0.5);
						todo.splice(0,1,divided[0],divided[1]);
					}
				}				
				return finished;
			},
			
			// subdivide a single Bezier
			// t is the percent along the Bezier to divide at. eg. 0.5
			subdivide: function(p1, p2, c1, t){
				var mid1 = {	
					x: p1.x+(c1.x-p1.x)*t,
					y: p1.y+(c1.y-p1.y)*t
				};
				
				var mid2 = {
					x: c1.x+(p2.x-c1.x)*t,
					y: c1.y+(p2.y-c1.y)*t
				};
				
				var mid3 = {
					x: mid1.x+(mid2.x-mid1.x)*t,
					y: mid1.y+(mid2.y-mid1.y)*t
				};
				
				var seg1 = {p1: p1, p2: mid3, c1: mid1};
				var seg2 = {p1: mid3, p2: p2, c1: mid2};
								
				return [seg1, seg2];
			}
		},
		
		CubicBezier: {
			isFlat: function(p1, p2, c1, c2, tol){
				tol = 16*tol*tol;
			
				var ux = 3*c1.x - 2*p1.x - p2.x;
				ux *= ux;
				
				var uy = 3*c1.y - 2*p1.y - p2.y;
				uy *= uy;
				
				var vx = 3*c2.x - 2*p2.x - p1.x;
				vx *= vx;
				
				var vy = 3*c2.y - 2*p2.y - p1.y;
				vy *= vy;
				
				if (ux < vx){
					ux = vx;
				}
				if (uy < vy){
					uy = vy;
				}
				
				return (ux+uy <= tol);
			},
			
			linearize: function(p1, p2, c1, c2, tol){
				var finished = [p1]; // list of points to return
				var todo = [{p1: p1, p2: p2, c1: c1, c2: c2}]; // list of Beziers to divide
				
				// recursion could stack overflow, loop instead

				while(todo.length > 0){
					var segment = todo[0];
					
					if(this.isFlat(segment.p1, segment.p2, segment.c1, segment.c2, tol)){ // reached subdivision limit
						finished.push({x: segment.p2.x, y: segment.p2.y});
						todo.shift();
					}
					else{
						var divided = this.subdivide(segment.p1, segment.p2, segment.c1, segment.c2, 0.5);
						todo.splice(0,1,divided[0],divided[1]);
					}
				}
				return finished;
			},
			
			subdivide: function(p1, p2, c1, c2, t){
				var mid1 = { 
					x: p1.x+(c1.x-p1.x)*t,
					y: p1.y+(c1.y-p1.y)*t
				};
				
				var mid2 = {
					x:c2.x+(p2.x-c2.x)*t,
					y:c2.y+(p2.y-c2.y)*t
				};
				
				var mid3 = {
					x: c1.x+(c2.x-c1.x)*t,
					y: c1.y+(c2.y-c1.y)*t
				};
				
				var mida = {
					x: mid1.x+(mid3.x-mid1.x)*t,
					y: mid1.y+(mid3.y-mid1.y)*t
				};
				
				var midb = {
					x: mid3.x+(mid2.x-mid3.x)*t,
					y: mid3.y+(mid2.y-mid3.y)*t
				};
				
				var midx = {
					x: mida.x+(midb.x-mida.x)*t,
					y: mida.y+(midb.y-mida.y)*t
				};
				
				var seg1 = {p1: p1, p2: midx, c1: mid1, c2: mida};
				var seg2 = {p1: midx, p2: p2, c1: midb, c2: mid2};
				
				return [seg1, seg2];
			}
		},
		
		Arc: {
		
			linearize: function(p1, p2, rx, ry, angle, largearc, sweep, tol){
				
				var finished = [p2]; // list of points to return
				
				var arc = this.svgToCenter(p1, p2, rx, ry, angle, largearc, sweep);
				var todo = [arc]; // list of arcs to divide
				
				// recursion could stack overflow, loop instead
				while(todo.length > 0){
					arc = todo[0];
										
					var fullarc = this.centerToSvg(arc.center, arc.rx, arc.ry, arc.theta, arc.extent, arc.angle);
					var subarc = this.centerToSvg(arc.center, arc.rx, arc.ry, arc.theta, 0.5*arc.extent, arc.angle);
					var arcmid = subarc.p2;
					
					var mid = {
						x: 0.5*(fullarc.p1.x + fullarc.p2.x),
						y: 0.5*(fullarc.p1.y + fullarc.p2.y)
					}
					
					// compare midpoint of line with midpoint of arc
					// this is not 100% accurate, but should be a good heuristic for flatness in most cases
					if(_withinDistance(mid, arcmid, tol)){
						finished.unshift(fullarc.p2);
						todo.shift();
					}
					else{
						var arc1 = {
							center: arc.center,
							rx: arc.rx,
							ry: arc.ry,
							theta: arc.theta,
							extent: 0.5*arc.extent,
							angle: arc.angle
						};
						var arc2 = {
							center: arc.center,
							rx: arc.rx,
							ry: arc.ry,
							theta: arc.theta+0.5*arc.extent,
							extent: 0.5*arc.extent,
							angle: arc.angle
						};
						todo.splice(0,1,arc1,arc2);
					}
				}
				return finished;				
			},
			
			// convert from center point/angle sweep definition to SVG point and flag definition of arcs
			// ported from http://commons.oreilly.com/wiki/index.php/SVG_Essentials/Paths
			centerToSvg: function(center, rx, ry, theta1, extent, angleDegrees){

				var theta2 = theta1 + extent;
				
				theta1 = _degreesToRadians(theta1);
				theta2 = _degreesToRadians(theta2);
				var angle = _degreesToRadians(angleDegrees);
				
				var cos = Math.cos(angle);
				var sin = Math.sin(angle);
				
				var t1cos = Math.cos(theta1);
				var t1sin = Math.sin(theta1);
				
				var t2cos = Math.cos(theta2);
				var t2sin = Math.sin(theta2);
				
				var x0 = center.x + cos * rx * t1cos +	(-sin) * ry * t1sin;
				var y0 = center.y + sin * rx * t1cos +	cos * ry * t1sin;

				var x1 = center.x + cos * rx * t2cos +	(-sin) * ry * t2sin;
				var y1 = center.y + sin * rx * t2cos +	cos * ry * t2sin;

				var largearc = (extent > 180) ? 1 : 0;
				var sweep = (extent > 0) ? 1 : 0;
				
				return {
					p1: {x: x0, y: y0},
					p2: {x: x1, y: y1},
					rx: rx,
					ry: ry,
					angle: angle,
					largearc: largearc,
					sweep: sweep
				};
			},
			
			// convert from SVG format arc to center point arc
			svgToCenter: function(p1, p2, rx, ry, angleDegrees, largearc, sweep){
				
				var mid = {
					x: 0.5*(p1.x+p2.x),
					y: 0.5*(p1.y+p2.y)
				}
				
				var diff = {
					x: 0.5*(p2.x-p1.x),
					y: 0.5*(p2.y-p1.y)
				}
				
				var angle = _degreesToRadians(angleDegrees%360);
				
				var cos = Math.cos(angle);
				var sin = Math.sin(angle);
				
				var x1 = cos * diff.x + sin * diff.y;
				var y1 = -sin * diff.x + cos * diff.y;
				
				rx = Math.abs(rx);
				ry = Math.abs(ry);
				var Prx = rx * rx;
				var Pry = ry * ry;
				var Px1 = x1 * x1;
				var Py1 = y1 * y1;
				
				var radiiCheck = Px1/Prx + Py1/Pry;
				var radiiSqrt = Math.sqrt(radiiCheck);
				if (radiiCheck > 1) {
					rx = radiiSqrt * rx;
					ry = radiiSqrt * ry;
					Prx = rx * rx;
					Pry = ry * ry;
				}
				
				var sign = (largearc != sweep) ? -1 : 1;
				var sq = ((Prx * Pry) - (Prx * Py1) - (Pry * Px1)) / ((Prx * Py1) + (Pry * Px1));
				
				sq = (sq < 0) ? 0 : sq;
				
				var coef = sign * Math.sqrt(sq);
				var cx1 = coef * ((rx * y1) / ry);
				var cy1 = coef * -((ry * x1) / rx);

				var cx = mid.x + (cos * cx1 - sin * cy1);
				var cy = mid.y + (sin * cx1 + cos * cy1);
				
				var ux = (x1 - cx1) / rx;
				var uy = (y1 - cy1) / ry;
				var vx = (-x1 - cx1) / rx;
				var vy = (-y1 - cy1) / ry;
				var n = Math.sqrt( (ux * ux) + (uy * uy) );
				var p = ux;
				sign = (uy < 0) ? -1 : 1;

				var theta = sign * Math.acos( p / n );
				theta = _radiansToDegrees(theta);

				n = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
				p = ux * vx + uy * vy;
				sign = ((ux * vy - uy * vx) < 0) ? -1 : 1;
				var delta = sign * Math.acos( p / n );
				delta = _radiansToDegrees(delta);

				if (sweep == 1 && delta > 0)
				{
					delta -= 360;
				}
				else if (sweep == 0 && delta < 0)
				{
					delta += 360;
				}

				delta %= 360;
				theta %= 360;
				
				return {
					center: {x: cx, y: cy},
					rx: rx,
					ry: ry,
					theta: theta,
					extent: delta,
					angle: angleDegrees
				};
			}
			
		},
		
		largestRectangleArea: function(heights) {
			var stack = [-1], maxArea = 0, bestW=0, bestH=0, bestX=0;
			for (var i = 0; i < heights.length; ++i) {
				while (stack.length > 1 && heights[stack[stack.length - 1]] >= heights[i]) {
					var h = heights[stack.pop()];
					var w = i - stack[stack.length - 1] - 1;
					if(h*w > maxArea) { maxArea = h*w; bestW = w; bestH = h; bestX = stack[stack.length - 1] + 1; }
				}
				stack.push(i);
			}
			while (stack.length > 1) {
				var h = heights[stack.pop()];
				var w = heights.length - stack[stack.length - 1] - 1;
				if(h*w > maxArea) { maxArea = h*w; bestW = w; bestH = h; bestX = stack[stack.length - 1] + 1; }
			}
			return { w: bestW, h: bestH, x: bestX };
		},
	};
}(GeometryUtilRoot));

// CostPro-AI 迁移补丁：导出单例（原版挂在全局 root.GeometryUtil）
export const GeometryUtil = GeometryUtilRoot.GeometryUtil;
