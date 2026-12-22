/* ==========================================================================
   FutureSkill Lab: forest risk twin, the 3D view (page: /digital-twin/)
   Raw WebGL2, no library. Terrain and canopy heights come from airborne LiDAR
   (tools/twin_lidar.py); the state of each cell comes from risk-model.js.
   Draws one or two landscapes with the same camera. Nothing is drawn while
   nothing changes. Heights are drawn 1.5 times actual size.
   ========================================================================== */
(function () {
  "use strict";
  var SIZE = 4608, HALF = SIZE / 2, VE = 1.5, T = 256, C = 512, N = 128, NEVER = 20000;
  var SUN = norm([-0.62, 0.50, 0.60]);                       // towards the sun: afternoon, south-west
  var BG = [0.066, 0.094, 0.082];                            // stage colour, same as --rt-bg in style.css

  function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ------------------------------------------------------------- shaders */
  var HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";
  var COMMON = "uniform mat4 uVP;uniform sampler2D uState,uCells,uFire,uCanopy;uniform float uTime,uSweep;uniform vec3 uSun;\n" +
    "const float S=4608.;vec2 toUV(vec2 p){return (p+S*.5)/S;}\n" +
    "float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n" +
    "float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}\n" +
    "float swept(vec2 uv,float j){return smoothstep(0.,.10,uSweep*1.34-(uv.x*.8+(1.-uv.y)*.2)-.08*j);}\n";

  var TV = HEAD + COMMON + "layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in float aS;out vec3 vP,vN;out float vS;void main(){vP=aP;vN=aN;vS=aS;gl_Position=uVP*vec4(aP,1.);}";
  var TF = HEAD + COMMON + "in vec3 vP,vN;in float vS;out vec4 o;uniform float uWall,uBase;uniform vec3 uBg;\n" +
    "float can(vec2 uv){return texture(uCanopy,uv).r*51.;}\n" +
    "void main(){vec2 uv=toUV(vP.xz);\n" +
    " if(uWall>.5){float d=clamp((vP.y-uBase)/520.,0.,1.);float w=vP.y*.021+vnoise(vec2(vP.x+vP.z,vP.y*.6)*.0021)*4.;float b=vnoise(vec2(w*1.7,2.5))*.7+vnoise(vec2(w*6.,8.5))*.3;vec3 c=mix(vec3(.125,.130,.115),vec3(.245,.225,.180),b);c*=.55+.75*max(0.,dot(vN,uSun));c=mix(uBg,c,smoothstep(0.,.34,d+.03));o=vec4(c,1.);return;}\n" +
    " vec4 st=texture(uState,uv),ce=texture(uCells,uv);float h=can(uv),n=vnoise(vP.xz*.021),n2=vnoise(vP.xz*.11);\n" +
    " float tall=smoothstep(2.,9.,h),mid=smoothstep(.5,2.5,h)*(1.-tall);\n" +
    " vec3 open=mix(vec3(.50,.47,.30),vec3(.41,.44,.25),n);vec3 low=mix(vec3(.31,.39,.20),vec3(.27,.36,.19),n2);vec3 floor_=mix(vec3(.115,.165,.105),vec3(.15,.19,.115),n);\n" +
    " vec3 c=mix(mix(open,low,mid),floor_,tall*(1.-.55*st.a));c=mix(c,vec3(.44,.42,.29),st.a*.42);\n" +
    " float dead=clamp(st.r+st.g,0.,1.);c=mix(c,vec3(.24,.17,.115),tall*dead*.6*ce.g);\n" +
    " float sh=0.;float sl=uSun.y/length(uSun.xz);vec2 sd=normalize(uSun.xz);for(int i=1;i<6;i++){float d=float(i)*13.;float oh=can(toUV(vP.xz+sd*d))*1.5;sh=max(sh,smoothstep(0.,9.,oh-d*sl)*.8);}\n" +
    " float sw=swept(uv,n2);float lit=max(0.,dot(normalize(vN),uSun))*vS*(1.-sh*sw);\n" +
    " vec3 amb=vec3(.44,.52,.58)*(.62+.38*vN.y);vec3 col=c*(amb+vec3(1.75,1.50,1.14)*lit);\n" +
    " vec3 raw=vec3(.10,.165,.165)*(.35+.9*max(0.,dot(normalize(vN),uSun)));col=mix(raw,col,sw);\n" +
    " vec2 f=texture(uFire,uv).rg;float a=uTime-f.r+(n2-.5)*7.+(n-.5)*9.;\n" +
    " if(a>0.){vec3 ash=mix(vec3(.055,.050,.048),vec3(.15,.14,.13),n2*.7)*(.6+.8*lit);col=mix(col,ash,smoothstep(0.,9.,a)*mix(.55,.95,f.g));float e=exp(-a/7.);float g=exp(-a/30.)*step(.72,n2)*.5;col+=vec3(1.5,.50,.08)*e*(.6+.8*n2)+vec3(.8,.18,.03)*g;}\n" +
    " o=vec4(pow(col/(1.+.22*col),vec3(.94)),1.);}";

  // Trees: two stacked cones per tree, one instance per LiDAR canopy cell
  var RV = HEAD + COMMON + "layout(location=0) in vec4 aV;layout(location=1) in vec4 aI;layout(location=2) in vec3 aR;uniform float uWide;out vec3 vC;out float vE;\n" +
    "void main(){vec2 uv=toUV(aI.xz);vec4 st=textureLod(uState,uv,0.);float h=aI.w,pine=aR.z,keep=1.,narrow=1.;\n" +
    " float grey=pine*step(aR.x,st.g),red=pine*step(aR.x,st.g+st.r)*(1.-grey);\n" +
    " if(pine>.5&&aR.x>1.-st.b)keep=0.;if(h>4.&&aR.y>1.-.66*st.a)keep=0.;\n" +
    " float v=fract(aR.x*7.13);vec3 c=mix(mix(vec3(.115,.225,.145),vec3(.165,.275,.150),v),mix(vec3(.205,.300,.135),vec3(.265,.350,.165),v),pine);if(h<6.)c=mix(c,vec3(.30,.41,.19),.6);\n" +
    " c=mix(c,mix(vec3(.60,.205,.085),vec3(.70,.32,.12),v),red);c=mix(c,mix(vec3(.46,.44,.42),vec3(.60,.58,.55),v),grey);narrow=mix(narrow,.62,grey);\n" +
    " vec2 f=textureLod(uFire,uv+(aR.xy-.5)*vec2(24.,24.)/S,0.).rg;float a=uTime-f.r+(aR.y-.5)*8.,e=0.;\n" +
    " if(a>0.){float k=step(fract(aR.y*3.7+aR.x),f.g);float b=smoothstep(2.,16.,a);c=mix(c,mix(vec3(.26,.22,.12),vec3(.050,.046,.045),k),b);narrow*=mix(1.,.34,k*b);e=exp(-a/9.)*(1.-smoothstep(0.,1.,-a));}\n" +
    " float s=swept(uv,aR.y)*keep;float w=(1.5+.155*h)*uWide*narrow;vec3 n=normalize(vec3(aV.x,.42,aV.z));\n" +
    " vec3 p=aI.xyz+vec3(aV.x*w,aV.y*h*1.5*mix(.6,1.,s),aV.z*w)*s;\n" +
    " float l=max(0.,dot(n,uSun)*.72+.28)*mix(.40,1.,aV.y)*aV.w;float shd=mix(.30,1.,textureLod(uCells,uv,0.).b);vC=c*(vec3(.42,.52,.58)*(.40+.75*aV.y)+vec3(2.25,1.90,1.36)*l*shd);vE=e*(.55+.9*(1.-aV.y));\n" +
    " gl_Position=s<.004?vec4(2.,2.,2.,1.):uVP*vec4(p,1.);}";
  var RF = HEAD + "in vec3 vC;in float vE;out vec4 o;void main(){vec3 c=vC+vec3(1.7,.55,.09)*vE;o=vec4(pow(c/(1.+.22*c),vec3(.94)),1.);}";

  // LiDAR view: canopy heights as points, one hue from low to tall
  var PV = HEAD + COMMON + "layout(location=0) in vec4 aI;uniform float uPx;out vec3 vC;\n" +
    "void main(){vec2 uv=toUV(aI.xz);float s=1.-swept(uv,fract(aI.w*3.1));float t=clamp(aI.w/30.,0.,1.);vC=mix(vec3(.10,.30,.33),mix(vec3(.24,.62,.55),vec3(.92,.98,.80),smoothstep(.45,1.,t)),smoothstep(0.,.5,t))*mix(.62,1.,t);\n" +
    " vec4 q=uVP*vec4(aI.xyz,1.);gl_Position=s<.5?vec4(2.,2.,2.,1.):q;gl_PointSize=clamp(uPx*(5.+t*4.)/q.w,1.,5.);}";
  var PF = HEAD + "in vec3 vC;out vec4 o;void main(){o=vec4(vC,1.);}";

  // Smoke: soft sprites that leave burning cells, rise and drift with the wind
  var SV = HEAD + COMMON + "layout(location=0) in vec4 aI;layout(location=1) in float aR;uniform vec2 uWind;uniform vec3 uRight,uUp;uniform float uK;out vec2 vQ;out float vA;\n" +
    "void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float a=(uTime-aI.w-aR*40.)/95.;vQ=q;vA=a>0.&&a<1.?smoothstep(0.,.12,a)*(1.-a)*(1.-a)*.17*uK:0.;\n" +
    " vec3 p=aI.xyz+vec3(uWind.x,0.,uWind.y)*a*1150.+vec3(0.,40.+420.*pow(max(a,0.),.75)*(.6+.8*aR),0.);float r=mix(60.,390.,sqrt(max(a,0.)))*(.7+.6*aR);\n" +
    " gl_Position=vA<=0.?vec4(2.,2.,2.,1.):uVP*vec4(p+(uRight*q.x+uUp*q.y)*r,1.);}";
  var SF = HEAD + "in vec2 vQ;in float vA;out vec4 o;void main(){float d=dot(vQ,vQ);if(d>1.)discard;float a=vA*(1.-d)*(1.-d);o=vec4(vec3(.66,.61,.56)*a,a);}";

  /* ------------------------------------------------------------- the view */
  // d: {elev: Float32Array 256x256 m, canopy: Uint8 512x512 (m x 5), cover, pine: 128x128}
  function View(canvas, d) {
    var gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    if (!gl) return null;
    var self = this, i, x, y;
    var lost = false; canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; if (self.onlost) self.onlost(); });

    function prog(vs, fs) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (q) { var s = gl.createShader(q[0]); gl.shaderSource(s, q[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); gl.attachShader(p, s); });
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
      var u = {}, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (var j = 0; j < k; j++) { var n = gl.getActiveUniform(p, j).name; u[n] = gl.getUniformLocation(p, n); }
      gl.useProgram(p);["uState", "uCells", "uFire", "uCanopy"].forEach(function (n, j) { if (u[n]) gl.uniform1i(u[n], j); }); if (u.uSun) gl.uniform3fv(u.uSun, SUN);
      return { p: p, u: u };
    }
    var pT = prog(TV, TF), pR = prog(RV, RF), pP = prog(PV, PF), pS = prog(SV, SF);

    /* terrain mesh, with shadows cast by the hills worked out once */
    var CS = SIZE / T, lo = Infinity, E = d.elev; for (i = 0; i < E.length; i++) if (E[i] < lo) lo = E[i];
    function gy(ix, iy) { return (E[clamp(iy, 0, T - 1) * T + clamp(ix, 0, T - 1)] - lo) * VE; }
    function ground(wx, wz) {       // scene height at a scene position
      var u = clamp((wx + HALF) / CS - 0.5, 0, T - 1.001), v = clamp((wz + HALF) / CS - 0.5, 0, T - 1.001), a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b;
      return (gy(a, b) * (1 - f) + gy(a + 1, b) * f) * (1 - g) + (gy(a, b + 1) * (1 - f) + gy(a + 1, b + 1) * f) * g;
    }
    var hs = Math.sqrt(SUN[0] * SUN[0] + SUN[2] * SUN[2]), sx = SUN[0] / hs, sz = SUN[2] / hs, sl = SUN[1] / hs;
    var vb = new Float32Array(T * T * 7), px, pz, k = 0;
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) {
      px = x === 0 ? -HALF : x === T - 1 ? HALF : (x + 0.5) * CS - HALF; pz = y === 0 ? -HALF : y === T - 1 ? HALF : (y + 0.5) * CS - HALF;
      var n = norm([gy(x - 1, y) - gy(x + 1, y), 2 * CS, gy(x, y - 1) - gy(x, y + 1)]), h0 = gy(x, y), s = 0;
      for (var r = 30; r < 1500; r *= 1.22) { var qx = px + sx * r, qz = pz + sz * r; if (Math.abs(qx) > HALF || Math.abs(qz) > HALF) break; s = Math.max(s, (ground(qx, qz) - h0 - r * sl) / (6 + r * 0.05)); }
      vb[k++] = px; vb[k++] = h0; vb[k++] = pz; vb[k++] = n[0]; vb[k++] = n[1]; vb[k++] = n[2]; vb[k++] = 1 - 0.78 * clamp(s, 0, 1);
    }
    var ib = new Uint32Array((T - 1) * (T - 1) * 6); k = 0;
    for (y = 0; y < T - 1; y++) for (x = 0; x < T - 1; x++) { i = y * T + x; ib[k++] = i; ib[k++] = i + T; ib[k++] = i + 1; ib[k++] = i + 1; ib[k++] = i + T; ib[k++] = i + T + 1; }
    function buf(target, data) { var b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; }
    function attr(loc, size, stride, off, div) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); if (div) gl.vertexAttribDivisor(loc, 1); }
    function vao(fn) { var v = gl.createVertexArray(); gl.bindVertexArray(v); fn(); gl.bindVertexArray(null); return v; }
    var vT = vao(function () { buf(gl.ARRAY_BUFFER, vb); attr(0, 3, 28, 0); attr(1, 3, 28, 12); attr(2, 1, 28, 24); buf(gl.ELEMENT_ARRAY_BUFFER, ib); });
    var BASE = -190, wv = [];
    [[0, 1, 0, 0, 0, 0, -1], [0, 1, 0, T - 1, 0, 0, 1], [1, 0, 0, 0, -1, 0, 0], [1, 0, T - 1, 0, 1, 0, 0]].forEach(function (w, q) {
      for (var j = 0; j < T - 1; j++) {
        var a = q < 2 ? w[3] * T + j : j * T + w[2], b = q < 2 ? a + 1 : a + T, nn = [w[4], w[5], w[6]];
        var A = [vb[a * 7], vb[a * 7 + 1], vb[a * 7 + 2]], B = [vb[b * 7], vb[b * 7 + 1], vb[b * 7 + 2]], A2 = [A[0], BASE, A[2]], B2 = [B[0], BASE, B[2]];
        [A, A2, B, B, A2, B2].forEach(function (v) { wv.push(v[0], v[1], v[2], nn[0], nn[1], nn[2], 1); });
      }
    });
    var vW = vao(function () { buf(gl.ARRAY_BUFFER, new Float32Array(wv)); attr(0, 3, 28, 0); attr(1, 3, 28, 12); attr(2, 1, 28, 24); }), nW = wv.length / 7; wv = null;

    /* trees and points from the canopy height layer, shuffled so that drawing fewer thins them evenly */
    var R = rng(4711), order = [], cs = SIZE / C, H = d.canopy;
    for (i = 0; i < C * C; i++) if (H[i] >= 8) order.push(i);
    for (i = order.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    var nTree = order.length, tb = new Float32Array(nTree * 7); k = 0;
    order.forEach(function (q) {
      var cx = q % C, cy = (q - cx) / C, wx = (cx + 0.15 + 0.7 * R()) * cs - HALF, wz = (cy + 0.15 + 0.7 * R()) * cs - HALF, pine = d.pine[(cy >> 2) * N + (cx >> 2)];
      tb[k++] = wx; tb[k++] = ground(wx, wz) - 1; tb[k++] = wz; tb[k++] = H[q] / 5 * (0.9 + 0.2 * R()); tb[k++] = R(); tb[k++] = R(); tb[k++] = R() < pine ? 1 : 0;
    });
    var tree = [], ti = [], SIDES = 5;
    [[0.10, 0.70, 1], [0.44, 1, 0.66]].forEach(function (c, q) {      // base height, top height, width
      var b0 = tree.length / 4;
      for (var j = 0; j < SIDES; j++) { var a = 2 * Math.PI * (j + q * 0.5) / SIDES; tree.push(Math.cos(a) * c[2], c[0], Math.sin(a) * c[2], q ? 0.92 : 0.8); }
      for (j = 0; j < SIDES; j++) { a = 2 * Math.PI * (j + 0.5 + q * 0.5) / SIDES; tree.push(Math.cos(a) * 0.02, c[1], Math.sin(a) * 0.02, 1); ti.push(b0 + j, b0 + SIDES + j, b0 + (j + 1) % SIDES); }
    });
    var vR = vao(function () { buf(gl.ARRAY_BUFFER, new Float32Array(tree)); attr(0, 4, 16, 0); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ti)); buf(gl.ARRAY_BUFFER, tb); attr(1, 4, 28, 0, 1); attr(2, 3, 28, 16, 1); }), nTI = ti.length; tb = null;
    var nPt = 0, pb = new Float32Array(C * C * 2 * 4), ord2 = new Uint32Array(C * C); k = 0;
    for (i = 0; i < C * C; i++) ord2[i] = i; for (i = C * C - 1; i > 0; i--) { j = Math.floor(R() * (i + 1)); t = ord2[i]; ord2[i] = ord2[j]; ord2[j] = t; }
    for (var m = 0; m < C * C; m++) {
      i = ord2[m]; var pcx = i % C, pcy = (i - pcx) / C, ph = H[i] / 5, pwx = (pcx + R()) * cs - HALF, pwz = (pcy + R()) * cs - HALF, pg = ground(pwx, pwz);
      pb[k++] = pwx; pb[k++] = pg + ph * VE + 1; pb[k++] = pwz; pb[k++] = ph; nPt++;
      if (ph > 5) { var z = ph * (0.3 + 0.6 * R()); pb[k++] = pwx + 4 * R(); pb[k++] = pg + z * VE; pb[k++] = pwz + 4 * R(); pb[k++] = z; nPt++; }
    }
    var vP = vao(function () { buf(gl.ARRAY_BUFFER, pb.subarray(0, k)); attr(0, 4, 16, 0); }); pb = null;

    /* textures */
    function tex(unit, w, h, ifmt, fmt, type, data, filter) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q, filter); });
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); }); return t;
    }
    var cellsPx = new Uint8Array(N * N * 4); for (i = 0; i < N * N; i++) { cellsPx[i * 4] = d.cover[i] * 255; cellsPx[i * 4 + 1] = d.pine[i] * 255; x = i % N; y = (i - x) / N; cellsPx[i * 4 + 2] = vb[((y * 2 + 1) * T + x * 2 + 1) * 7 + 6] * 255; }
    var tCells = tex(1, N, N, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cellsPx, gl.LINEAR), tCan = tex(3, C, C, gl.R8, gl.RED, gl.UNSIGNED_BYTE, H, gl.LINEAR);
    var blankF = new Float32Array(N * N * 2); for (i = 0; i < N * N; i++) blankF[i * 2] = NEVER;
    var side = [0, 1].map(function () { return { state: tex(0, N, N, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR), fire: tex(2, N, N, gl.RG16F, gl.RG, gl.FLOAT, blankF, gl.LINEAR), smoke: null, nSmoke: 0, burning: false }; });

    /* ----------------------------------------------------------- state from the model */
    this.setState = function (s, px) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, side[s].state); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px); self.draw(); };
    this.setFire = function (s, F, kill) {     // F: result of FSLRisk.burn, or null to clear
      var a = new Float32Array(blankF), q = side[s], sm = [], rr = rng(99);
      if (F) {
        for (i = 0; i < N * N; i++) if (F.arr[i] < Infinity) { a[i * 2] = F.arr[i]; a[i * 2 + 1] = kill(F.hfi[i]); }
        for (i = 0; i < N * N; i++) if (!(F.arr[i] < Infinity)) {      // carry the edge half a cell out, so the drawn area matches the burned cells
          var b = NEVER, kk = 0; x = i % N; y = (i - x) / N;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; var w = F.arr[Y * N + X]; if (w < b) { b = w; kk = a[(Y * N + X) * 2 + 1]; } }
          if (b < NEVER) { a[i * 2] = 960; a[i * 2 + 1] = kk; }
        }
        var cells = []; for (i = 0; i < N * N; i++) if (F.arr[i] < Infinity && F.hfi[i] > 300) cells.push(i);
        for (i = 0; i < Math.min(1500, cells.length * 4); i++) { var c = cells[Math.floor(rr() * cells.length)], wx = (c % N + rr()) * 36 - HALF, wz = (Math.floor(c / N) + rr()) * 36 - HALF; sm.push(wx, ground(wx, wz), wz, F.arr[c], rr()); }
      }
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, q.fire); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RG, gl.FLOAT, a);
      if (q.smoke) { gl.deleteVertexArray(q.smoke); q.smoke = null; }
      q.nSmoke = sm.length / 5; if (q.nSmoke) q.smoke = vao(function () { buf(gl.ARRAY_BUFFER, new Float32Array(sm)); attr(0, 4, 20, 0, 1); attr(1, 1, 20, 16, 1); });
      self.draw();
    };

    /* ----------------------------------------------------------- camera and drawing */
    var cam = this.cam = { az: 0.62, el: 0.60, zoom: 1, tx: 0, tz: 0 };
    this.time = 0; this.sweep = 0; this.split = 2; this.show = 0; this.wind = [0.7, -0.7]; this.fires = false;
    var FOV = 26 * Math.PI / 180, tiers = [22000, 45000, 80000, 130000, 262144], tier = 2, top = 4, W = 0, Hh = 0, dpr = 1, views = [];
    this.setTier = function (q) { tier = q; top = q; self.draw(); };
    this.resize = function () { var r = canvas.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, tier > 2 ? 2 : 1.5); W = Math.max(2, Math.round(r.width * dpr)); Hh = Math.max(2, Math.round(r.height * dpr)); if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; } self.draw(); };

    function camera(aspect) {
      var tn = Math.tan(FOV / 2), wide = 5650 / (2 * tn * aspect), tall = 3300 / (2 * tn), dist = Math.max(wide, tall) * 1.02 / cam.zoom;
      var ce = Math.cos(cam.el), tgt = [cam.tx, ground(cam.tx, cam.tz) * 0.35 + 290, cam.tz], eye = [tgt[0] + dist * ce * Math.sin(cam.az), tgt[1] + dist * Math.sin(cam.el), tgt[2] + dist * ce * Math.cos(cam.az)];
      var gnd = ground(clamp(eye[0], -HALF, HALF), clamp(eye[2], -HALF, HALF)) + 90; if (Math.abs(eye[0]) < HALF && Math.abs(eye[2]) < HALF && eye[1] < gnd) eye[1] = gnd;
      var f = norm([tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), nr = Math.max(20, dist * 0.04), fr = dist + 9000;
      var a = 1 / (tn * aspect), b = 1 / tn, c = (fr + nr) / (nr - fr), e = 2 * fr * nr / (nr - fr);
      var tx = -dot(r, eye), ty = -dot(u, eye), tz = dot(f, eye);
      return { eye: eye, f: f, r: r, u: u, tn: tn, aspect: aspect, vp: new Float32Array([a * r[0], b * u[0], -c * f[0], f[0], a * r[1], b * u[1], -c * f[1], f[1], a * r[2], b * u[2], -c * f[2], f[2], a * tx, b * ty, c * tz + e, -tz]) };
    }
    function bind(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
    function use(p, v) { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, v.vp); if (p.u.uTime) gl.uniform1f(p.u.uTime, self.fires ? self.time : -1000); if (p.u.uSweep) gl.uniform1f(p.u.uSweep, self.sweep); }

    var queued = false, moving = 0, last = 0, slow = 0, fast = 0;
    this.draw = function () { if (!queued && !lost) { queued = true; requestAnimationFrame(render); } };
    function render(now) {
      queued = false; if (lost || !W) return;
      // fewer or more trees, depending on how long frames take while something moves
      var dt = now - last; last = now;
      if (dt < 400 && moving++ > 4) {
        if (dt > 42) { if (++slow > 5 && tier > 0) { tier--; top = tier; slow = 0; } } else if (dt < 19) { if (++fast > 40 && tier < top) { tier++; fast = 0; slow = 0; } } else slow = Math.max(0, slow - 1);
      }
      gl.viewport(0, 0, W, Hh); gl.disable(gl.SCISSOR_TEST); gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST); bind(1, tCells); bind(3, tCan); views = [];
      for (var q = 0; q < self.split; q++) {
        var w = self.split === 2 ? Math.floor(W / 2) : W, x0 = q * (W - w), s = side[self.split === 2 ? q : self.show], v = camera(w / Hh); views.push({ x: x0, w: w, cam: v });
        gl.viewport(x0, 0, w, Hh); gl.scissor(x0, 0, w, Hh); bind(0, s.state); bind(2, s.fire);
        use(pT, v); gl.uniform1f(pT.u.uBase, BASE); gl.uniform3fv(pT.u.uBg, BG); gl.uniform1f(pT.u.uWall, 0); gl.enable(gl.CULL_FACE); gl.bindVertexArray(vT); gl.drawElements(gl.TRIANGLES, ib.length, gl.UNSIGNED_INT, 0);
        gl.disable(gl.CULL_FACE); gl.uniform1f(pT.u.uWall, 1); gl.bindVertexArray(vW); gl.drawArrays(gl.TRIANGLES, 0, nW);
        if (self.sweep > 0) { var nt = Math.min(nTree, tiers[tier]); use(pR, v); gl.uniform1f(pR.u.uWide, clamp(Math.sqrt(nTree / nt) * 0.92, 0.92, 2.1)); gl.bindVertexArray(vR); gl.drawElementsInstanced(gl.TRIANGLES, nTI, gl.UNSIGNED_SHORT, 0, nt); }
        if (self.sweep < 1) { use(pP, v); gl.uniform1f(pP.u.uPx, Hh / v.tn / 2); gl.bindVertexArray(vP); gl.drawArrays(gl.POINTS, 0, Math.min(nPt, tiers[tier] * 3)); }
        if (self.fires && s.nSmoke) {
          use(pS, v); gl.uniform2fv(pS.u.uWind, self.wind); gl.uniform3fv(pS.u.uRight, v.r); gl.uniform3fv(pS.u.uUp, v.u); gl.uniform1f(pS.u.uK, 1);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(s.smoke); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.nSmoke); gl.depthMask(true); gl.disable(gl.BLEND);
        }
      }
      gl.bindVertexArray(null); if (self.ondraw) self.ondraw();
    }
    this.rest = function () { moving = 0; };
    this.info = function () { return { trees: Math.min(nTree, tiers[tier]), all: nTree, points: nPt, tier: tier, W: W, H: Hh }; };

    /* cell under a pointer position (CSS pixels in the canvas), or -1 */
    this.pick = function (cx, cy) {
      var X = cx * W / canvas.clientWidth, v = null; views.forEach(function (q) { if (X >= q.x && X < q.x + q.w) v = q; }); if (!v) return -1;
      var nx = (X - v.x) / v.w * 2 - 1, ny = 1 - cy / canvas.clientHeight * 2, c = v.cam, dir = norm([0, 1, 2].map(function (a) { return c.f[a] + c.r[a] * nx * c.tn * c.aspect + c.u[a] * ny * c.tn; }));
      for (var t = 0; t < 40000; t += 14) { var x = c.eye[0] + dir[0] * t, z = c.eye[2] + dir[2] * t, y = c.eye[1] + dir[1] * t; if (Math.abs(x) < HALF && Math.abs(z) < HALF && y <= ground(x, z)) return Math.floor((z + HALF) / 36) * N + Math.floor((x + HALF) / 36); if (y < BASE) break; }
      return -1;
    };
    /* where a cell sits on screen in each view, CSS pixels */
    this.where = function (cell) {
      var x = (cell % N + 0.5) * 36 - HALF, z = (Math.floor(cell / N) + 0.5) * 36 - HALF, y = ground(x, z) + 45, f = canvas.clientWidth / W;
      return views.map(function (q) { var m = q.cam.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15], a = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, b = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w; return { x: (q.x + (a + 1) / 2 * q.w) * f, y: (1 - b) / 2 * canvas.clientHeight, on: a > -1 && a < 1 && b > -1 && b < 1 }; });
    };
    this.image = function (type, q) { queued = true; render(performance.now()); queued = false; return canvas.toDataURL(type, q); };
    this.ok = true;
  }

  window.FSLRiskView = function (canvas, data) { try { var v = new View(canvas, data); return v.ok ? v : null; } catch (e) { if (window.console) console.warn("3D view unavailable:", e.message); return null; } };
})();
