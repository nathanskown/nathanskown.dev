/* Dingers 3D: a small WebGL2 renderer written for this game (no libraries).
   - Lit pass with Blinn-Phong + hemisphere ambient, two lights, soft shadow map (PCF), distance fog
   - Procedural materials in the shader: mowed grass and infield clay with chalk, the crowd, the night sky,
     stadium light banks, wall padding, baseball seams, pinstripes, skyline windows
   - 4x MSAA scene buffer (half-float when the device allows), two-level bloom, ACES tone mapping,
     vignette, film grain, flash and letterbox for camera transitions
   - Additive point sprites for trails, sparks, dust and fireworks */
(function (root) {
  "use strict";

  /* ---------- math ---------- */
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
    rotY: (a, t) => { const c = Math.cos(t), s = Math.sin(t); return [a[0] * c + a[2] * s, a[1], -a[0] * s + a[2] * c]; },
    rotX: (a, t) => { const c = Math.cos(t), s = Math.sin(t); return [a[0], a[1] * c - a[2] * s, a[1] * s + a[2] * c]; },
    rotZ: (a, t) => { const c = Math.cos(t), s = Math.sin(t); return [a[0] * c - a[1] * s, a[0] * s + a[1] * c, a[2]]; },
  };
  const M = {
    ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul(a, b, o) {
      o = o || new Float32Array(16); const t = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
        t[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      o.set(t); return o;
    },
    persp(fovy, asp, n, f) {
      const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
      m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = (2 * f * n) / (n - f); return m;
    },
    ortho(l, r, b, t, n, f) {
      const m = new Float32Array(16);
      m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
      m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); m[15] = 1; return m;
    },
    lookAt(e, c, up) {
      const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(up, z)), y = V.cross(z, x), m = new Float32Array(16);
      m[0] = x[0]; m[4] = x[1]; m[8] = x[2];
      m[1] = y[0]; m[5] = y[1]; m[9] = y[2];
      m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
      m[12] = -V.dot(x, e); m[13] = -V.dot(y, e); m[14] = -V.dot(z, e); m[15] = 1; return m;
    },
    // model matrix from an origin and three (scaled) axes
    basis(o, X, Y, Z, m) {
      m = m || new Float32Array(16);
      m[0] = X[0]; m[1] = X[1]; m[2] = X[2]; m[3] = 0;
      m[4] = Y[0]; m[5] = Y[1]; m[6] = Y[2]; m[7] = 0;
      m[8] = Z[0]; m[9] = Z[1]; m[10] = Z[2]; m[11] = 0;
      m[12] = o[0]; m[13] = o[1]; m[14] = o[2]; m[15] = 1; return m;
    },
    trs(p, ry, s, m) { // translate, yaw, uniform or [x,y,z] scale
      const c = Math.cos(ry), n = Math.sin(ry), S = Array.isArray(s) ? s : [s, s, s];
      return M.basis(p, [c * S[0], 0, -n * S[0]], [0, S[1], 0], [n * S[2], 0, c * S[2]], m);
    },
    normal(m, o) { // inverse transpose of the upper 3x3
      const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
      const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
      const det = a * A + b * B + c * C || 1e-9, k = 1 / det;
      o = o || new Float32Array(9);
      o[0] = A * k; o[1] = B * k; o[2] = C * k;
      o[3] = -(b * i - c * h) * k; o[4] = (a * i - c * g) * k; o[5] = -(a * h - b * g) * k;
      o[6] = (b * f - c * e) * k; o[7] = -(a * f - c * d) * k; o[8] = (a * e - b * d) * k;
      return o;
    },
    xform(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
  };
  // a segment from a to b with radius r: unit meshes run along +y from 0 to 1
  function segment(a, b, r, m, rz) {
    const Y = V.sub(b, a), L = V.len(Y) || 1e-4, d = V.mul(Y, 1 / L);
    const ref = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const X = V.norm(V.cross(ref, d)), Z = V.cross(X, d);
    return M.basis(a, V.mul(X, r), Y, V.mul(Z, rz == null ? r : rz), m);
  }

  /* ---------- geometry ---------- */
  function G() { return { p: [], n: [], u: [], c: [], i: [] }; }
  function vert(g, p, n, u, c) { g.p.push(p[0], p[1], p[2]); g.n.push(n[0], n[1], n[2]); g.u.push(u[0], u[1]); const k = c || [1, 1, 1]; g.c.push(k[0], k[1], k[2]); return g.p.length / 3 - 1; }
  function box(w, h, d, c) {
    const g = G(), x = w / 2, y = h / 2, z = d / 2;
    const F = [[[1, 0, 0], [[x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]]], [[-1, 0, 0], [[-x, -y, z], [-x, y, z], [-x, y, -z], [-x, -y, -z]]],
      [[0, 1, 0], [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]]], [[0, -1, 0], [[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z]]],
      [[0, 0, 1], [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]], [[0, 0, -1], [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]]]];
    for (const [n, q] of F) { const b = g.p.length / 3; q.forEach((p, k) => vert(g, p, n, [k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0], c)); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    return g;
  }
  // lathe a profile [[radius, y], ...] around y. sz squashes depth (z); a0/a1 limit the sweep (radians)
  function lathe(prof, seg, o) {
    o = o || {}; const g = G(), sz = o.sz || 1, a0 = o.a0 || 0, a1 = o.a1 == null ? Math.PI * 2 : o.a1, n = prof.length;
    for (let j = 0; j <= seg; j++) {
      const a = a0 + ((a1 - a0) * j) / seg, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i < n; i++) {
        const P = prof[Math.max(0, i - 1)], N = prof[Math.min(n - 1, i + 1)];
        let dr = N[0] - P[0], dy = N[1] - P[1]; const l = Math.hypot(dr, dy) || 1; dr /= l; dy /= l;
        const nr = dy, ny = -dr; // outward normal in the profile plane
        vert(g, [prof[i][0] * ca, prof[i][1], prof[i][0] * sa * sz], V.norm([nr * ca, ny, (nr * sa) / sz]), [j / seg, i / (n - 1)], o.c);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = (j + 1) * n + i;
      g.i.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return g;
  }
  function sphere(r, seg, rings, o) {
    const prof = []; rings = rings || Math.max(6, seg >> 1);
    for (let i = 0; i <= rings; i++) { const t = -Math.PI / 2 + (Math.PI * i) / rings; prof.push([Math.cos(t) * r + (i === 0 || i === rings ? 1e-4 : 0), Math.sin(t) * r]); }
    return lathe(prof, seg, o);
  }
  function cyl(r0, r1, h, seg, caps) {
    const prof = caps ? [[1e-4, 0], [r0, 0], [r0, 0.0001], [r1, h - 0.0001], [r1, h], [1e-4, h]] : [[r0, 0], [r1, h]];
    return lathe(prof, seg);
  }
  function quad(w, h, c) { // facing +z, centred
    const g = G(), x = w / 2, y = h / 2;
    vert(g, [-x, -y, 0], [0, 0, 1], [0, 0], c); vert(g, [x, -y, 0], [0, 0, 1], [1, 0], c); vert(g, [x, y, 0], [0, 0, 1], [1, 1], c); vert(g, [-x, y, 0], [0, 0, 1], [0, 1], c);
    g.i.push(0, 1, 2, 0, 2, 3); return g;
  }
  function plane(w, d, nx, nz) {
    const g = G();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) vert(g, [-w / 2 + (w * i) / nx, 0, -d / 2 + (d * j) / nz], [0, 1, 0], [i / nx, j / nz]);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; g.i.push(a, b, a + 1, a + 1, b, b + 1); }
    return g;
  }
  function xform(g, m) {
    const nm = M.normal(m), o = G();
    for (let k = 0; k < g.p.length; k += 3) {
      const p = M.xform(m, [g.p[k], g.p[k + 1], g.p[k + 2]]);
      const n = [g.n[k], g.n[k + 1], g.n[k + 2]];
      const q = V.norm([nm[0] * n[0] + nm[3] * n[1] + nm[6] * n[2], nm[1] * n[0] + nm[4] * n[1] + nm[7] * n[2], nm[2] * n[0] + nm[5] * n[1] + nm[8] * n[2]]);
      o.p.push(...p); o.n.push(...q);
    }
    o.u = g.u.slice(); o.c = g.c.slice(); o.i = g.i.slice(); return o;
  }
  function merge(list) {
    const o = G();
    for (const g of list) { const b = o.p.length / 3; o.p.push(...g.p); o.n.push(...g.n); o.u.push(...g.u); o.c.push(...g.c); for (const i of g.i) o.i.push(i + b); }
    return o;
  }
  function tint(g, c) { for (let k = 0; k < g.c.length; k += 3) { g.c[k] = c[0]; g.c[k + 1] = c[1]; g.c[k + 2] = c[2]; } return g; }

  /* ---------- shaders ---------- */
  const NOISE = `

  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  // who is in a seat, shared by the painted crowd and the 3D one (crowd.js) so nobody changes clothes as a camera moves in
  float fanClub(float pocket){ return .2+.4*pocket; } // the share wearing the home colour, bunched in sections
  vec3 fanShirt(vec2 c, float pocket, vec3 A, vec3 B){
    float a=h21(c+7.3), b=h21(c+19.1), t=h21(c+3.1), p=fanClub(pocket); vec3 s;
    if(a<p) s=A*1.5+vec3(.03); else if(a<p+.07) s=B*.9+.02;
    else if(t<.2) s=vec3(.7,.68,.63); else if(t<.36) s=vec3(.33,.34,.37); else if(t<.52) s=vec3(.05,.055,.075); else if(t<.64) s=vec3(.1,.16,.3);
    else if(t<.72) s=vec3(.42,.075,.07); else if(t<.8) s=vec3(.27,.4,.55); else if(t<.84) s=vec3(.55,.4,.14); else if(t<.89) s=vec3(.1,.22,.14); else if(t<.93) s=vec3(.48,.27,.3); else s=vec3(.33,.25,.18);
    // Small groups in matching tops break up long bands of seats.
    float groupTone=h21(floor(c/vec2(3.,2.))+4.8);
    return mix(s,A*.95+.02,.24*step(.76,groupTone))*(.53+.49*b+.26*groupTone); }
  // whose colours a fan came in: most of the park is the home club's, with a block or two of visitors and a few scattered about
  vec3 fanSide(vec2 c, vec3 A, vec3 opp){ float sec=floor(c.x/18.), v=step(h21(vec2(sec*1.7,floor(c.y/14.)*3.1)+5.3),.085)*step(c.y,41.); v=max(v,1.2*step(252.,c.x)*step(c.x,279.)*step(c.y,10.)); /* the travelling party sits over its own dugout */ return mix(A,opp*1.1+.02,step(h21(c+37.9),.045+.74*v)); }
  vec3 fanSkin(vec2 c){ return mix(vec3(.24,.115,.06),vec3(.82,.54,.4),h21(c+11.)); }
  float h31(vec3 p){p=fract(p*0.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float vs(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.); // a smoother blend, for shapes that catch the light
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
  `;
  const VS_LIT = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec3 aC;
  uniform mat4 uModel, uVP, uLVP; uniform mat3 uNM;
  out vec3 vW, vN, vC, vL; out vec2 vU; out vec4 vS;
  void main(){ vec4 w=uModel*vec4(aP,1.); vW=w.xyz; vN=uNM*aN; vU=aU; vC=aC; vL=aP; vS=uLVP*(w+vec4(normalize(vN)*.06,0.)); gl_Position=uVP*w; } // normal offset: no shadow acne on curved bodies`;
  const FS_LIT = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 vW, vN, vC, vL; in vec2 vU; in vec4 vS;
  uniform vec3 uTC; uniform vec3 uHorizon;
  uniform vec4 uEve; // the evening (evening.js): low sun, deep blue, how many stars, more or less cloud
  uniform vec3 uColor, uEmis, uCam, uL1D, uL1C, uL2D, uL2C, uSky, uGnd, uFog, uTA, uTB;
  uniform float uWeather, uEco, uMow, uWear, uDay; uniform vec2 uFan; // uFan: how big a fan is on screen (over distance), and the size from which real ones sit here (crowd.js)
  uniform vec4 uP, uP2; uniform float uSpec, uShin, uFogD, uTime, uOut, uExcite, uAttendance, uAlphaTest, uWall[5]; uniform vec3 uFoul;
  uniform int uMode, uUseTex, uUnlit, uSurf; uniform sampler2D uTex; uniform SHADOW_T uShadow, uShadowN; uniform mat4 uLVP, uLVN; uniform float uNear; uniform int uTaps;
  out vec4 o;
  ${NOISE}
  #ifdef SHADOW_BY_HAND
  float scn(vec3 p){ ivec2 z=textureSize(uShadowN,0); return step(p.z,texelFetch(uShadowN,clamp(ivec2(p.xy*vec2(z)),ivec2(0),z-1),0).r); }
  float sc(vec3 p){ // the same soft comparison, worked out here for phones whose built-in one gives wrong answers
    vec2 z=vec2(textureSize(uShadow,0)), q=p.xy*z-.5, f=fract(q); ivec2 i=ivec2(floor(q)), m=ivec2(z)-1;
    #define TX(X,Y) step(p.z,texelFetch(uShadow,clamp(i+ivec2(X,Y),ivec2(0),m),0).r)
    return mix(mix(TX(0,0),TX(1,0),f.x),mix(TX(0,1),TX(1,1),f.x),f.y); }
  #else
  float sc(vec3 p){ return texture(uShadow,p); }
  float scn(vec3 p){ return texture(uShadowN,p); }
  #endif
  float farShadow(vec4 s){ vec3 p=s.xyz/s.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;
    vec2 t=1./vec2(textureSize(uShadow,0)); float r=0.;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++) r+=sc(vec3(p.xy+vec2(x,y)*t*1.85,p.z-.0012));
    return r/9.; }
  // Around the action a second, much finer shadow picture takes over. A shadow is crisp where the foot meets the ground and
  // softens the farther it falls from whatever casts it, so first ask how high the caster is, then blur by that much.
  // uNear is the half-width of that picture in feet (0 = not in use)
  float shadowAt(vec4 s){
    if(uNear<=0.) return farShadow(s);
    vec3 p=(uLVN*vec4(vW+normalize(vN)*(.05+.13*(1.-max(dot(normalize(vN),-uL1D),0.))),1.)).xyz*.5+.5; vec2 e=abs(p.xy-.5); float in_=1.-smoothstep(.43,.49,max(e.x,e.y));
    if(in_<=0.) return farShadow(s);
    float ft=.5/uNear, z=1./890., high=0.; // one foot, across the picture and in depth
    for(int i=0;i<4;i++){ float a=float(i)*1.5708+.6; high+=1.-scn(vec3(p.xy+vec2(cos(a),sin(a))*ft*.28,p.z-2.2*z)); }
    if(uTaps>12) high=1.1; // indoors one even softness: on a plain floor every change of blur would show
    float rad=mix(.055,.34,smoothstep(0.,3.,high))*ft, r=0.;
    for(int i=0;i<uTaps;i++){ float a=float(i)*2.39996, k=sqrt((float(i)+.5)/float(uTaps)); r+=scn(vec3(p.xy+vec2(cos(a),sin(a))*k*rad,p.z-.2*z)); }
    r/=float(uTaps); return in_>=1.?r:mix(farShadow(s),r,in_); }
  // under the lights each player throws several faint shadows, one per light tower. The other towers' shadows come
  // from the one shadow map: step from the ground toward that tower and ask whether a body is in the way
  float dc(){ float d=length(vW-uCam); return d/(d+60.); } // distance, squeezed into 0..1 (fine steps near the camera)
  float towerShadow(vec3 L){
    // fixed heights blended together (no per-pixel jitter, so no grain): darkest near the feet, fading outward
    float occ=0., wsum=0.; vec2 t=1./vec2(textureSize(uShadow,0));
    for(int i=0;i<6;i++){ float h=(float(i)+.5)*.95; vec4 s=uLVP*vec4(vW+L*(h/L.y),1.); vec3 p=s.xyz/s.w*.5+.5; float w=1.-float(i)*.12;
      if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.&&p.z<1.){
        float a=sc(vec3(p.xy+vec2(-.5,-.5)*t*1.5,p.z-.0004))+sc(vec3(p.xy+vec2(.5,.5)*t*1.5,p.z-.0004));
        occ+=w*(1.-a*.5); }
      wsum+=w; }
    return clamp(occ/wsum*2.2,0.,1.); }
  // creases in a uniform: long soft folds that bunch at the ends of a sleeve or pant leg. The angle is walked round a circle,
  // so there's no seam where the cloth joins up
  float foldH(vec2 uv){ // broad, calm folds
    float a=uv.x*6.28318; vec2 c=vec2(cos(a),sin(a));
    float w=vs(c*1.5+vec2(uv.y*3.1,uv.y*6.3))*.68+vs(c*2.1+vec2(9.-uv.y*6.,uv.y*9.))*.32;
    float bunch=.6+.8*exp(-(uv.y-.5)*(uv.y-.5)*22.)+.5*smoothstep(.72,.98,uv.y);
    float tuck=sin(uv.y*47.+c.x*3.+c.y*1.6)*smoothstep(.62,.94,uv.y);
    float v=2.*w-1.;
    // drag folds: a few long pulls running on the slant, each one fading out along its length so they never read as stripes
    float d=sin(uv.y*21.+c.x*2.6-c.y*2.2+w*5.), pull=smoothstep(.15,1.,d)*smoothstep(.42,.72,vs(c*1.2+vec2(uv.y*2.3+4.,7.-uv.y*2.)));
    return (1.-sqrt(v*v+.016))*1.1*bunch+.42*pull+.075*tuck; }
  float line(float d,float w){ return 1.-smoothstep(w*.6,w,abs(d)); }
  float soft(float x,float w){ return smoothstep(-w,w,x); } // 1 inside (x>0), with an edge about a pixel wide: no stair-steps
  uniform vec4 uFx; // the colour of whatever is bursting in the sky, thrown across the park
  float gDirt, gFlip, gBlade, gChalk; // left behind by field(): how much dirt is here, and which way the grass lies
  // the playing surface, from world position: grass, clay, chalk
  vec3 field(vec2 q, out float spec){
    float r=length(q); float ang=degrees(atan(q.x,q.y));
    float wallR=400.-70.*min(1.,abs(ang)/45.);
    if(uWall[0]>0.){ // the day's ballpark: its five distances, eased between, the same curve as parks.js
      float s=clamp((ang+45.)/22.5,0.,3.9999); int i=int(s); float e=(1.-cos(3.14159265*(s-float(i))))*.5;
      wallR=mix(uWall[i],uWall[i+1],e); }
    bool fair=abs(ang)<=45. && q.y>-2.;
    // mowing pattern with soft edges (a mower leaves a blurred seam, not a ruled line), softer still far away
    float fq0=length(fwidth(q)), ke=clamp(3.5/max(fq0,1e-3),1.,9.);
    float st=.5-.5*clamp(sin(3.14159*q.y/14.)*ke*.45,-1.,1.);
    float wvv; // each park's grounds crew has its own pattern for the outfield. The infield stays in plain stripes, so what is behind a pitch never changes
    if(uMow<.5) wvv=sin(3.14159*(q.x+q.y)/20.)*sin(3.14159*(q.y-q.x)/20.)*1.8;                                        // diamonds
    else if(uMow<1.5) wvv=sin(3.14159*q.x/15.);                                                                        // long lanes toward centre
    else if(uMow<2.5) wvv=sin(3.14159*(r-132.)/15.);                                                                   // arcs round the infield
    else if(uMow<3.5) wvv=sin(3.14159*(q.y+abs(q.x))/17.);                                                             // a chevron
    else if(uMow<4.5) wvv=sin(3.14159*q.x/19.)*sin(3.14159*(q.y-6.)/19.)*1.8;                                          // a square check
    else if(uMow<5.5) wvv=sin(3.14159*(q.x*.8+q.y*.6)/16.);                                                            // one slant
    else if(uMow<6.5) wvv=sin(3.14159*ang/7.5);                                                                        // a sunburst from the plate
    else wvv=sin(3.14159*(q.x*.94+q.y*.34)/22.)*sin(3.14159*(q.y*.94-q.x*.34)/11.)*1.8;                                // long bricks
    float ck=.5-.5*clamp(wvv*ke*.45,-1.,1.);
    float m = fair ? (r>132. ? ck : st) : st*.6; // foul ground mowed in straight stripes, like the infield
    vec3 g1=vec3(.0175,.0445,.0190), g2=vec3(.0365,.0745,.0305); g1=mix(g1,g1*.6+g2*.4,uWear*.8); // real turf under lights is a deep, slightly yellow green, never neon
    // mowed stripes flip light and dark with the viewing direction, like real turf
    vec2 vd=normalize(vec2(vW.x-uCam.x,-(vW.z-uCam.z))+1e-4); float flip=smoothstep(-.4,.4,dot(vd,vec2(0.,1.))); gFlip=mix(1.-m,m,flip);
    vec3 grass=mix(mix(g2,g1,m),mix(g1,g2,m),.35+.65*flip);
    float fq=length(fwidth(q)); float n=fbm(q*.35), n2=mix(vn(q*4.3),.5,smoothstep(.1,.25,fq)), n3=mix(vn(q*19.),.5,smoothstep(.02,.06,fq));
    float n4=mix(vn(q*vec2(1.6,2.4)+7.),.5,smoothstep(.3,.8,fq)); // clumps a foot or so across: the grain you see from a few strides away
    float n5=mix(vn(q*vec2(.55,.8)+31.),.5,smoothstep(1.,2.6,fq)); // yard-wide mottling that still shows from the plate
    grass*= .8+.32*n+.2*n2+.15*n3+.34*(n4-.5)+.3*(n5-.5);
    grass=mix(grass,grass*vec3(1.2,1.03,.72),smoothstep(.52-.12*uWear,.85-.12*uWear,n5*.6+n4*.4)*(.4+.35*uWear)); // drier, yellower tufts among the green
    gBlade=0.;
    if(uEco<.5){ // blades up close, with real depth: walk down the line of sight through the top inch and a half of the turf, layer by
      // layer, and stop at the first blade in the way. Roots sit in shade, tips catch the light, all leaning the way they were mown
      const float F=13.; float px=max(length(fwidth(q*F)),1e-4), wb=1.-smoothstep(.3,1.05,px);
      if(wb>0.){ vec3 v=normalize(vW-uCam); vec2 dir=vec2(v.x,-v.z)/max(-v.y,.16), lean=vec2(.1,.5)*(flip-.5)+.05*vec2(sin(q.y*.5+uTime*1.3),cos(q.x*.4+uTime));
        float hit=0., tone=.5;
        for(int i=0;i<7;i++){ float h=1.-float(i)/7.; vec2 p=(q+dir*(1.-h)*.13-lean*h*h*.1)*F; float tw_=float(i)*1.13+.4; p=mat2(cos(tw_),sin(tw_),-sin(tw_),cos(tw_))*p+vec2(n2*1.3,n4*1.7)+float(i)*3.7; /* every layer turned its own way, so no rows show */ vec2 c=floor(p), f=fract(p)-.5;
          float a=h21(c), b=h21(c+17.3); vec2 k=f-(vec2(a,b)-.5)*.62; float tall=.45+.55*h21(c+5.1);
          if(length(k*vec2(1.25,.85))<.46*sqrt(max(1.-h/tall,0.))+.02){ hit=h; tone=b; break; } }
        gBlade=wb; float lit=mix(.34,1.5,hit*hit*.55+hit*.45)*(.82+.36*tone);
        grass=mix(grass,grass*lit*mix(vec3(.9,1.,.85),vec3(1.12,1.05,.95),hit*tone),wb*.85); } }
    grass=mix(grass, grass*vec3(1.08,.95,.7), smoothstep(.55-.16*uWear,.9-.2*uWear,fbm(q*.08+5.))*(.35+.45*uWear)); // worn patches: a few in the majors, plenty in a small park
    grass*=mix(vec3(1.),vec3(1.12,1.,.86),uWear*.6);
    // where fielders stand all game the grass is trampled thin
    for(int k=0;k<3;k++){ vec2 fp=k==0?vec2(-70.,150.):k==1?vec2(70.,150.):vec2(0.,215.); grass=mix(grass,grass*vec3(1.1,.98,.75),smoothstep(14.,2.,length(q-fp))*.35); }
    vec2 mc=vec2(0.,60.5);
    float dm=length(q-mc);
    float aw=fq*.6+.03, awd=aw/max(r,1.)*57.3; // edge softness in feet, and in degrees for the angled edges
    float jag=((n2-.5)*.24+(vn(q*9.)-.5)*.2)*(1.-smoothstep(.05,.3,fq)); // grass creeps over the edge in little tufts
    float skin = soft(95.-dm+jag,aw)*soft(48.-abs(ang),awd)*soft(q.y+3.,aw);
    float inner = soft(57.-(abs(q.x)+abs(q.y-62.))+jag,aw*1.4);
    float dirt = max(skin*(1.-inner), soft(13.-r+jag,aw));
    dirt=max(dirt, soft(9.-dm+jag,aw));
    float od=min(length(q-vec2(-34.,-4.)),length(q-vec2(34.,-4.))); // on-deck circles
    dirt=max(dirt, soft(2.6-od,aw));
    dirt=max(dirt, soft(12.-length(q-vec2(63.6,63.6)),aw)*soft(50.-abs(ang),awd));
    dirt=max(dirt, soft(12.-length(q-vec2(-63.6,63.6)),aw)*soft(50.-abs(ang),awd));
    // running lane down the first-base line
    float onL = dot(q, normalize(vec2(1.,1.))); float offL = dot(q, normalize(vec2(1.,-1.)));
    dirt=max(dirt, soft(1.6-abs(offL-1.5),aw)*soft(onL-45.,aw)*soft(90.-onL,aw));
    // foul ground: how far it is to the stands or the side fence (behind the plate a circle, then a straight run to the pole)
    float gap=wallR-r;
    if(!fair && uFoul.x>0.){
      float Rw=uWall[0]>0.?(q.x<0.?uWall[0]:uWall[4]):330.; vec2 p=vec2(abs(q.x),q.y), b=uFoul.z>.5?vec2(.766,.643)*(Rw+14.):vec2(.731,.682)*Rw, t=normalize(b-uFoul.xy);
      float line_=dot(p-uFoul.xy,vec2(-t.y,t.x)); gap=mix(117.7-length(q-vec2(0.,55.)),line_,smoothstep(uFoul.y-12.,uFoul.y+12.,q.y));
      if(abs(ang)<50.) gap=min(gap,wallR-r+(abs(ang)>47.?14.:0.)); }
    float track = fair ? soft(r-(wallR-15.),aw)*soft(wallR+2.-r,aw) : uFoul.x>0. ? soft(15.-gap,aw) : 0.;
    vec3 clay=mix(vec3(.140,.0635,.0385),vec3(.158,.086,.054),uWear*.8)*(.8+.32*fbm(q*.5+3.)+.12*vn(q*7.)+.08*n3); // ballpark clay: reddish brown, not beach sand
    clay*=1.-.06*(.5+.5*sin(dot(q,vec2(.6,.8))*7.+fbm(q*.4)*5.))*(1.-smoothstep(.04,.12,fq)); // rake marks
    clay=mix(clay, clay*.72, smoothstep(9.,4.,length(q))*.6); // watered around the plate
    clay=mix(clay, clay*.8, smoothstep(9.,6.,dm)*.4);
    // the mound: a packed, lighter table on top, darker raked slopes, and the dug-out landing spot in front of the rubber
    if(dm<9.7){ float hgt=vW.y; clay=mix(clay*.86, clay*vec3(1.2,1.12,1.04), smoothstep(.55,.78,hgt));
      clay=mix(clay, clay*.6, smoothstep(1.6,.4,length((q-vec2(.6,55.8))*vec2(1.,.7)))*.8); }
    // scuffed, darker dirt where players dig in: around the bases and the cutout behind the plate
    float wear=0.; vec2 bs[3]; bs[0]=vec2(63.6,63.6); bs[1]=vec2(0.,127.3); bs[2]=vec2(-63.6,63.6);
    for(int k=0;k<3;k++) wear=max(wear,smoothstep(7.,1.5,length(q-bs[k])));
    clay=mix(clay, clay*vec3(.78,.74,.72), wear*.55*(.7+.3*vn(q*3.)));
    vec3 trk=vec3(.21,.14,.095)*(.85+.25*fbm(q*.4));
    if(track>.01 && uEco<.5) trk*=1.+.16*(vn(q*4.)-.5)+.07*sin(gap*4.); // the warning track: dark crushed brick
    // Cleats push damp clay aside, exposing a darker pivot with a dry raised lip.
    if(r<8.){
      vec2 foot=vec2(abs(q.x)-3.12,abs(q.y-.22)-1.31);
      float groove=length(foot*vec2(.85,1.45))+.16*(n2-.5)+.09*(n3-.5);
      float pivot=1.-smoothstep(.22,.86,groove);
      float lip=1.-smoothstep(.03,.25,abs(groove-.62));
      float grain=vn(q*vec2(11.,31.)+4.*n2);
      clay*=1.-pivot*(.54-.33*grain)+lip*.28;
    }
    // loose granules and small clods lying on the packed clay, each lit on one side and shaded on the other
    if(uEco<.5){ float px=length(fwidth(q));
      for(int k=0;k<2;k++){ float F=k==0?9.:23., w=1.-smoothstep(.25,.8,px*F); if(w<=0.) continue;
        vec2 p=q*F+float(k)*13.7, c=floor(p), f=fract(p)-.5; float a=h21(c), b=h21(c+3.3); vec2 d=f-(vec2(a,b)-.5)*.6;
        float an=6.283*h21(c+5.1), R=(.07+.15*h21(c+7.7))*(k==0?.75:1.), on=step(k==0?.86:.6,h21(c+11.1)), th=atan(d.y,d.x);
        d=mat2(cos(an),-sin(an),sin(an),cos(an))*d; float l=max(max(abs(d.x)*(.8+.5*a),abs(d.y)*(.95+.5*b)),dot(abs(d),vec2(.72)))*(1.+.12*sin(th*3.+an)); d=f-(vec2(a,b)-.5)*.6; // broken clay has flats and corners: a round one reads as a bubble
        float peb=on*smoothstep(R,R*.8,l), sh=on*smoothstep(R*1.7,R*.6,length(d-vec2(.05,-.07)))*(1.-peb);
        clay*=1.+w*(peb*(.04+.34*clamp(dot(d/R,vec2(-.7,.7))+.2,-.6,1.))-sh*.3); }
      clay*=1.+.2*(vn(q*2.3+4.)-.5)+.16*(vn(q*vec2(.7,.5)+9.)-.5); // damp and dry patches
      clay=mix(clay,vec3(dot(clay,vec3(.4,.4,.2)))*vec3(1.35,1.,.78),.22*vn(q*.6+2.)); }
    // Windrows and uneven color across the cut, with darker soil at the grass lip.
    // Perpendicular return passes leave faint tire tracks at the edges of the cut.
    vec2 lanes=vec2(q.x+q.y,q.y-q.x)*.707107;
    float wheel=abs(fract(lanes.x/15.+.5)-.5)*15.;
    float tire=1.-smoothstep(.08,.18+fq,abs(wheel-.66));
    grass*=(.95+.08*vn(q*vec2(.24,.047)))*(1.-.09*tire*(1.-smoothstep(.13,.68,fq)));
    float dew=vn(lanes*vec2(.45,.024));
    grass*=mix(vec3(.90,.96,.96),vec3(1.06,1.04,1.),dew);
    // Rake lines and alternating cleat impressions in the base paths.
    vec2 lane=vec2(abs(q.x),abs(q.y-63.64));
    lane=vec2(lane.x+lane.y,lane.x-lane.y)*.707107;
    float spikeTrack=abs(lane.x-45.+.31*sin(floor(lane.y/5.)*3.14+1.));
    float printMask=1.-smoothstep(.06,.28,spikeTrack+abs(mod(lane.y,5.)-2.5)*.31);
    clay*=1.-.16*printMask*(1.-smoothstep(.1,.55,aw));
    grass*=1.+.036*sin(lane.x*.63)*smoothstep(132.,170.,r);
    // Filter blade grain, rake marks and cleat dimples before they alias.
    float detail=1.-smoothstep(.035,.18,fq);
    if(detail>0.){
      vec2 grain=q*vec2(13.,4.)+n2*2.;
      if(uEco<.5) grain.x+=.32*sin(q.y*.49+uTime*1.6+n2*3.);
      float blade=vn(grain);
      grass*=1.+detail*.23*(blade-.5)*(1.-gBlade);
      float furrow=sin(29.*r+5.*n2+3.*n4)*.05*(1.-smoothstep(.02,.055,fq)); // gone before the lines get finer than the picture can hold
      clay*=1.+detail*(furrow*(1.-wear)+.22*(blade-.5));
      if(r<7. || length(vec2(abs(q.x)-63.6,q.y-63.6))<5. || length(q-vec2(0.,127.3))<6.){
        vec2 studs=fract(q*vec2(4.,3.))-.5;
        float stamp=1.-smoothstep(.08,.23,length(studs));
        clay*=1.-.28*detail*stamp*smoothstep(.54,.82,n2);
      }
    }
    vec3 c=mix(grass, clay, dirt)*(1.-.46*dirt*(1.-dirt));
    c=mix(c, trk, track);
    // outside the park (beyond the outfield wall, and behind the stands): a concourse of dark concrete, never grass
    float outP = fair ? soft(r-(wallR+1.5),aw) : max(soft(length(q-vec2(0.,55.))-240.,aw)*soft(110.-q.y,aw), soft(r-470.,aw)); // foul ground down the lines stays grass
    if(!fair && uFoul.x>0.) outP=max(outP,soft(-gap-1.,aw));
    gDirt=max(max(dirt,track),outP); // no mowing stripes or turf shine outside the fence
    c=mix(c, (uFoul.x>0.&&uFoul.z<.5?vec3(.021,.042,.022):vec3(.06,.062,.07))*(.85+.3*fbm(q*.2)), outP); // a small-town park stands in rough grass
    // edge softening: a lip where grass meets clay
    spec = mix(mix(.018,.009,dirt),.015,track); // the track is matte: no sheen washing it out at low angles
    // chalk: foul lines, batter's boxes, catcher's box, coach boxes
    float ch=0.; float cw=(1.-smoothstep(.02,.09,fq))*step(uEco,.5); q+=(vec2(vn(q*7.),vn(q*7.+31.))-.5)*.05*cw+(vec2(vn(q*23.),vn(q*23.+9.))-.5)*.035*cw; // the edge crumbles
    float fd0=(abs(q.x)-q.y)*.7071, fw0=fwidth(fd0), fl=max(.22,fw0*.8), fk=uFan.y>1e6?0.:smoothstep(.1,.25,fw0); // far off, the foul line is thinner than a dot: drawn a dot wide and fainter, so it never breaks into dashes (the live batting view keeps its own)
    if(q.y>3. && r<wallR+1.) ch=max(ch, mix(line(fd0,.22),(1.-smoothstep(fl*.3,fl*1.2,abs(fd0)))*pow(.22/fl,.5),fk));
    float bx=abs(q.x);
    float box = max(line(bx-1.2,.12)*step(abs(q.y),3.), line(bx-5.2,.12)*step(abs(q.y),3.));
    box=max(box, (line(q.y-3.,.12)+line(q.y+3.,.12))*step(1.2,bx)*step(bx,5.2));
    float scuff=smoothstep(4.,.5,length((vec2(bx,q.y)-vec2(3.2,.3))*vec2(1.,.8)))*(.5+.5*vn(q*2.5)); // batters dig in and rub the lines out
    ch=max(ch,box*step(r,13.)*(1.-scuff*.85));
    c=mix(c, vec3(.75,.7,.62), scuff*.12*step(r,13.)); // a film of chalk dust
    // Batter and catcher markings, running lane, and worn on-deck rings.
    ch=max(ch,line(od-2.55,.075)*.72);
    ch=max(ch,line(q.y+8.,.11)*step(bx,1.8));
    ch=max(ch,line(bx-1.8,.11)*step(abs(q.y+5.5),2.5));
    ch=max(ch,line(offL-3.,.13)*step(45.,onL)*step(onL,90.));
    ch*= mix(.58+.42*n3,1.,smoothstep(4.,14.,r));
    ch*=1.-cw*.55*smoothstep(.52,.8,vn(q*15.)*.6+vn(q*41.)*.4); // thin spots where the dirt shows through
    c=mix(c, vec3(.80,.785,.74)*(.9+.2*mix(.5,vn(q*37.),cw)), ch); gChalk=ch;
    // the lights: brightest over the infield, falling off toward the wall and the foul corners,
    // with soft pools where the six towers aim
    float lightF=mix(1.12,.5,smoothstep(70.,wallR+10.,r))*mix(1.,.8,smoothstep(38.,60.,abs(ang)));
    vec2 tw[6]; tw[0]=vec2(-120.,140.); tw[1]=vec2(120.,140.); tw[2]=vec2(-150.,60.); tw[3]=vec2(150.,60.); tw[4]=vec2(-110.,300.); tw[5]=vec2(110.,300.);
    float pool=0.; for(int k=0;k<6;k++) pool+=exp(-dot(q-tw[k],q-tw[k])/5200.);
    lightF*=.68+.26*pool;
    lightF*=.93+.14*fbm(q*.013+uTime*.004); // thin cloud and haze drifting through the beams
    // Overlapping light cones at home and on the mound.
    lightF+=.21*exp(-r*r/125.)+.32*exp(-dm*dm/210.);
    // night grade: away from the infield the green cools and deepens, like turf at the edge of the lights
    float edge=smoothstep(140.,wallR,r);
    c*=mix(vec3(1.),vec3(.86,.9,1.06),edge);
    float l=dot(c,vec3(.299,.587,.114)); c=mix(c,vec3(l),.12*edge);
    return c*lightF;
  }
  // the stands. u.x runs along the row (one unit a seat), u.y up the rows from the front (one unit a row).
  // Lit from the field: the front rows are bright, the upper deck falls into shadow and haze, so the bowl has depth.
  // Night crowds are mostly dark and neutral, with the home colours in pockets; seats empty out toward the top.
  // Far away (a seat smaller than a pixel or so) it fades to the section's average, so it never sparkles.
  float rowF(float row){ return clamp(row/40.,0.,1.); }
  float rowLight(float row){ float f=rowF(row), rm=mod(row,14.);
    float lip=smoothstep(14.,8.5,rm); // the back rows of each deck sit in the shadow of the one above
    // The batting and pitching views (no real fans) keep the crowd they always had: it is what you see behind a pitch.
    bool live=uFan.y>1e6; return mix(1.3,live?.5:.68,pow(f,.7))*mix(live?.42:.61,1.,lip); }
  vec3 shirtAvg(){ return uTA*.38+uTB*.09+vec3(.8,.77,.7)*.1+vec3(.05,.052,.07)*.3+vec3(.2,.17,.16)*.2; }
  vec3 seatCol(){ return mix(vec3(.018,.025,.05),uTA*.26,.38); }
  vec3 crowdAvg(){ return mix(seatCol(),shirtAvg()*.9+vec3(.5,.38,.3)*.06,.82); }
  // a camera flash in one fan (or one patch of fans): each keeps its own beat (per seconds apart, give or take), and on
  // any beat it goes off with a chance set so about 'lit' of them glow at once; it pops and fades in about a tenth of a second
  float popFlash(vec2 c, float lit, float per){
    float P=per*(.6+.8*h21(c+4.1)), t=uTime/P+h21(c*1.71+.3), n=floor(t), s=fract(t)*P;
    if(h21(c*.93+n*vec2(1.7,3.3))>lit*P/.12) return 0.;
    return s<.035?1.:exp(-(s-.035)*30.);
  }
  float f_y(float y){ return fract(y); }
  // far away one figure stands for a small patch of seats: still a head over a pair of shoulders with shadow round it, never a flat tile
  vec3 speck(vec2 u, vec2 cs, float pocket, vec2 fw){
    vec2 g=u/cs; g.x+=.5*mod(floor(g.y),2.); vec2 ci=floor(g), aa=clamp(fw/cs,.02,.45); vec2 c=floor((ci+vec2(.5-.5*mod(ci.y,2.),.5))*cs);
    float k=h21(c+53.7), k2=h21(c+71.3); vec2 q=g-ci-vec2(.5+(k-.5)*.22,.03+(k2-.5)*.16);
    vec3 shirt=fanShirt(c,pocket,fanSide(c,uTA,uTC),uTB)*(.62+.8*k2), skin=fanSkin(c)*1.25, hair=k<.45?vec3(.03,.026,.028):k<.75?uTA*.8+.01:vec3(.16,.1,.06);
    float body=smoothstep(.43+aa.x*.5,.43-aa.x*.5,abs(q.x))*smoothstep(.56+aa.y*.5,.56-aa.y*.5,q.y);
    vec2 h=(q-vec2(0.,.7))/vec2(.23,.25); float head=smoothstep(1.+max(aa.x,aa.y)*2.,1.-max(aa.x,aa.y)*2.,length(h));
    vec3 col=mix(shirtAvg()*.16,shirt*mix(.45,1.15,smoothstep(-.05,.5,q.y)),body);
    return mix(col,mix(skin,hair,smoothstep(-.1,.45,h.y)),head)*1.22; }
  // one fan, drawn head and shoulders. q: across the seat (0 its middle) and up from the foot of the row; a head reaches into the row behind
  vec4 fan(vec2 c, vec2 q, float occ, float pocket, float up, float aa){
    if(h21(c)>occ) return vec4(0.);
    float h2=h21(c+7.3), h3=h21(c+19.1), h4=h21(c+29.7), h5=h21(c+43.3), h6=h21(c+61.9), t=uTime*(.5+h3*.8)+h2*40.;
    q.x-=(h5-.5)*.26+sin(t)*.018; q.y-=(h6-.5)*.16+up*.24+sin(t*1.7)*.008*(1.+uExcite*3.); q/=.93+.17*h4;
    vec3 shirt=fanShirt(c,pocket,fanSide(c,uTA,uTC),uTB), skin=fanSkin(c), hair=h4<.4?vec3(.035,.026,.022):h4<.62?vec3(.13,.07,.035):h4<.74?vec3(.34,.22,.1):h4<.8?vec3(.34,.33,.32):h4<.93?uTA*.9+.01:uTB*.7;
    // shoulders that slope to the neck, wider than the seat's half so neighbours touch
    float w=.47*sqrt(clamp(1.-pow(max(q.y-.16,0.)/.44,2.4),0.,1.)), body=smoothstep(aa,-aa,abs(q.x)-w)*smoothstep(.6+aa,.6-aa,q.y)*step(-.3,q.y);
    float side=clamp(abs(q.x)/.47,0.,1.); vec3 col=shirt*(1.12-.62*side*side)*mix(.3,1.1,smoothstep(-.12,.5,q.y));
    col*=1.-.4*smoothstep(.08,.0,abs(q.x))*step(.75,h3); // an open jacket
    vec2 hd=(q-vec2(0.,.79))/vec2(.205,.25); float r=length(hd), head=smoothstep(1.+aa*5.,1.-aa*5.,r);
    float neck=smoothstep(.075+aa,.075-aa,abs(q.x))*step(.5,q.y)*step(q.y,.7);
    col=mix(col,skin*.6,neck);
    vec3 face=skin*(1.35-.4*r*r)*mix(.66,1.12,smoothstep(.58,.85,q.y));
    float line=h6>.7?-.1:.18; // long hair comes down round the face
    float top=smoothstep(line-.12-aa*3.,line+.12+aa*3.,hd.y+abs(hd.x)*(h6>.7?.75:.2)); face=mix(face,hair*(.75+.6*max(hd.y,0.)),top);
    // Brim, cap crown, shaded eyes and a lit shoulder on the distant figures.
    if(h5>.44&&uFan.y<=1e6) {
      vec3 cap=h3>.48?uTA:uTB;
      face=mix(face,cap*(1.15-.42*r),smoothstep(.04,.22,hd.y));
      face*=1.-.34*smoothstep(.22,.02,abs(hd.y-.05));
    }
    if(uFan.y<=1e6) col+=shirt*.24*body*smoothstep(.28,.53,q.y);
    col=mix(col,face,head); float a=max(max(body,neck),head);
    if(up>.02&&h3>.4){ float s=abs(q.x)-(.3+.12*clamp(q.y-.5,0.,.5)); float arm=smoothstep(.055+aa,.055-aa,abs(s))*step(.42,q.y)*smoothstep(1.12+aa,1.12-aa,q.y)*smoothstep(.02,.3,up); col=mix(col,q.y>.72?skin:shirt,arm); a=max(a,arm); }
    return vec4(col,a);
  }
  vec3 crowd(vec2 u, out float em){
    vec2 fw=fwidth(u); float px=max(fw.x,fw.y), far=smoothstep(.15,.5,px);
    float row=floor(u.y), rf=rowF(row), lit=rowLight(u.y)*(1.+uExcite*.18); // the park brightens as it erupts
    float sec=floor(u.x/18.), sx=u.x-sec*18.;                      // sections 18 seats wide
    float aisle=step(sx,2.);                                          // a two-seat concrete stairway between sections
    float tier=step(mod(row,14.),1.99)*step(2.,row);                  // a two-row walkway every 14 rows: the bowl reads in decks
    float rm=mod(row,14.);
    float portal=step(mod(sec,2.),.5)*step(5.,sx)*step(sx,11.)*step(10.5,rm)*(1.-tier)*step(14.,row); // tunnels out to the concourse, below every other walkway
    float occ=min(1.,mix(.93,.72,rf)*uAttendance); // fuller down low, a few gaps up top
    float pocket=smoothstep(.45,.8,vn(u*vec2(.045,.12)+3.)); // home fans bunch together in sections
    float wv=exp(-pow(mod(u.x*.018+row*.004-uTime*.28,7.)-3.5,2.)*2.2)*(.35+uExcite*.65);
    em=0.;
    vec3 haze=vec3(.014,.018,.042); // night air: the far rows sink into dark blue, never into grey fog
    // the section's average, used far away and blended in as seats get small
    vec3 avg=mix(seatCol(),shirtAvg()+(uTA-vec3(.15))*.3*(pocket-.3),occ)*(.86+.28*vn(u*vec2(.06,.25)))*(.74+.52*vn(vec2(sec*.61,floor(row/14.)*1.9)+2.))*(1.+wv*.22)*.6;
    // still a crowd when one fan is a pixel or less: specks of shirts, faces and hair, each covering a few seats, always the same seats
    vec2 lod=max(log2(max(fw,vec2(1e-4))*2.7),0.), l0=floor(lod), lb=smoothstep(.2,.8,lod-l0); 
    vec3 sp0=mix(speck(u,exp2(l0),pocket,fw),speck(u,exp2(l0+vec2(1.,0.)),pocket,fw),lb.x), sp1=mix(speck(u,exp2(l0+vec2(0.,1.)),pocket,fw),speck(u,exp2(l0+1.),pocket,fw),lb.x);
    avg=mix(avg,mix(sp0,sp1,lb.y)*occ+seatCol()*(1.-occ)*.4,.78*(1.-.7*smoothstep(1.,5.,max(lod.x,lod.y))));
    avg=mix(avg,vec3(.082,.092,.12),aisle*.85);                       // stairs: lit concrete
    avg=mix(avg,vec3(.05,.058,.071),tier*.85);                           // walkway
    avg=mix(avg,vec3(.006,.006,.01),portal);                          // the tunnel mouths are black
    avg*=lit;
    avg=mix(avg,haze,rf*.3);
    float real=uFan.y>1e6?0.:smoothstep(uFan.y,uFan.y*1.55,uFan.x/length(vW-uCam))*(1.-aisle)*(1.-tier)*(1.-portal); // bare concrete steps wherever 3D fans sit
    // Keep the painted row until its full-height spectator takes over.
    real=smoothstep(.12+.68*h21(floor(u)+91.),.32+.68*h21(floor(u)+91.),real);
    vec3 stepC=vec3(.05,.052,.06)*(f_y(u.y)<.34?1.5:.6)*lit;
    if(far>.99){
      if(real>.99) return stepC*.62;
      // camera flashes from far away: the seats are smaller than a pixel here, so test one patch about a pixel wide;
      // its odds grow with the seats it covers, so a wide shot twinkles as much as a close one (more when the park erupts)
      float cs=exp2(ceil(log2(max(px*3.,1.)))); vec2 cc=floor(u/cs); // a patch about three pixels wide
      // each patch holds many fans: about this share of them is mid-flash at any moment (a few at rest, lots when it erupts)
      float share=uAttendance*(.00004+uExcite*.0007)*cs*cs*(1.-aisle)*(1.-tier)*(1.-portal);
      vec2 at=(cc+.2+.6*vec2(h21(cc+2.3),h21(cc+8.9)))*cs; // where in the patch it goes off
      float k=popFlash(cc,share,.7)*smoothstep(1.1,.2,length((u-at)/px)); // a round dot a pixel or two across
      if(k>.01) em=7.+k; // 7 and up = a white flash, its strength in the fraction (see uMode 2)
      return mix(avg,stepC,real)*.62; }
    vec2 c=floor(u), f=fract(u); float h=h21(c), h2=h21(c+7.3), h3=h21(c+19.1), h4=h21(c+29.7);
    float aa=max(px*1.5,.04); // edge softness: about a pixel, so shapes don't crawl as the camera moves
    vec3 seat=seatCol()*(.8+.3*h3);
    vec3 col;
    if(portal>.5){
      float lamp=1.-smoothstep(.12,.45,abs(rm-13.45));
      float door=smoothstep(.05,.9,min(sx-5.,11.-sx));
      float wash=door*exp(-abs(rm-12.8)*.92);
      col=mix(vec3(.006,.008,.018),vec3(.66,.42,.21),lamp);
      col+=wash*vec3(.18,.106,.035)+vec3(.035,.065,.09)*(1.-door);
      em=lamp*1.4+wash*.22;
    }
    else if(tier>.5){ col=vec3(.085,.085,.095)*(rm<1.?1.:.85);
      if(rm<1. && f.y<.12) col=vec3(.03,.032,.04);                    // the walkway's front edge
      if(rm>=1. && f.y>.82) col=vec3(.42,.42,.45);                    // a railing along the back of the walkway
      if(rm>=1. && f.y>.55 && f.y<.82 && fract(u.x*.25)<.06) col=vec3(.3,.3,.33); } // its posts
    else if(aisle>.5){ col=vec3(.16,.155,.15)*(f.y<.5?1.:.62);            // concrete steps: a lit tread, a shaded riser
      if(abs(sx-1.)<.06) col=vec3(.4,.4,.42); }                       // a handrail down the middle
    else {
      float ex=uExcite;
      float section=.76+.24*sin(uTime*4.+floor(u.x/12.)+row*.3);
      section+=.10*sin(uTime*7.+h*18.);
      section+=ex*.21*max(0.,sin(uTime*8.-row*.47));
      float keen=ex*section, up=max(keen*step(.25,h2), wv*step(.35,h4)), bob=up*.16;
      col=seat*mix(.16,.42,f.y); // an empty chair in the shade of the row in front
      vec4 A=fan(c,vec2(f.x-.5,f.y),occ,pocket,up,aa); col=mix(col,A.rgb,A.a);
      if(row>=1.&&rm>=1.){ vec2 d=c-vec2(0.,1.); float e2=h21(d+7.3), e4=h21(d+29.7); // heads from the row in front come up over their knees
        vec4 B=fan(d,vec2(f.x-.5,f.y+1.),occ,pocket,max(keen*step(.25,e2),wv*step(.35,e4)),aa); col*=1.-.45*B.a*(1.-B.a); col=mix(col,B.rgb,B.a); }
      // a phone held up at the face: a small white pop that fades, never the whole fan lighting up
      float k=popFlash(c,.0006+ex*.01,3.);
      if(k>.01&&h<=occ){ vec2 ph=(f-vec2(h3<.5?.34:.66,.7+bob))/vec2(1.,.9); float pd=smoothstep(.09+aa,.03,length(ph));
        col=mix(col,vec3(.9),k*smoothstep(.12,.06,length(ph))*.35); if(pd>.02) em=7.+k*pd; }
    }
    col=mix(col*lit,haze,rf*.3);
    if(real>0.) em*=1.-real;
    return mix(mix(col,avg,far),stepC,real)*.62; // the scene's lights do the rest
  }
  vec3 sky(vec3 d){
    float e=clamp(d.y,0.,1.);
    // deep navy overhead, lifting to a warm glow over the stands where the lights scatter in the haze
    vec3 c=mix(vec3(.03,.045,.12), vec3(.003,.007,.03), pow(e,.42));
    float dome=pow(1.-e,7.);
    float dusk=smoothstep(.12,.35,uHorizon.r)*(1.-.55*uWeather);
    c+=dusk*(vec3(.36,.10,.03)*exp(-abs(e-.05)*11.)+vec3(.10,.035,.085)*exp(-abs(e-.2)*7.))*(.75-.45*d.x);
    c+=uHorizon*dome*.68 + vec3(.06,.04,.05)*pow(1.-e,2.5)*.5;
    vec2 sp=d.xz/(d.y+.25)*90.; float s=h21(floor(sp)); vec2 fs=fract(sp)-.5;
    // a soft moon low over left-centre field, with a faint halo
    vec3 md=normalize(vec3(-.42,.36,-.83)); float mc=dot(d,md);
    float disc=smoothstep(.99976,.99985,mc);
    vec2 mp=vec2(dot(d,normalize(cross(md,vec3(0,1,0)))),d.y-md.y)*900.;
    float mare=.82+.18*fbm(mp*.06+3.);
    c=mix(c,vec3(.93,.91,.84)*mare*1.6,disc);
    c+=vec3(.16,.17,.2)*pow(max(mc,0.),2500.)*.6 + vec3(.05,.055,.07)*pow(max(mc,0.),60.)*.5;
    // thin clouds drifting by, lit warm from below near the horizon and cool by the moon higher up
    vec2 cp=d.xz/(d.y+.12)*1.6+vec2(uTime*.006,uTime*.002);
    float cloud=fbm(cp);
    if(uEco<.5) cloud+=.25*fbm(cp*3.1);
    else cloud+=.12;
    float cl=smoothstep(.48,.8,cloud+.17*uWeather-.09+uEve.w*.42)*smoothstep(.02,.12,e)*(1.-smoothstep(.55,.9,e));
    float under=uEco<.5?clamp((cloud-fbm(cp+vec2(.10,.16))-.25*.5)*2.6+.5,0.,1.):.5; // the side of each cloud facing the last light
    vec3 lit=mix(vec3(.15,.1,.08),vec3(.05,.055,.08),smoothstep(.05,.35,e))+vec3(.07,.07,.08)*pow(max(mc,0.),12.);
    lit += uHorizon*.72*pow(1.-e,5.);
    lit*=(.40+1.04*under)*mix(.43,1.,smoothstep(0.,.5,dusk));
    lit+=dusk*vec3(.52,.16,.07)*under*under*pow(1.-e,3.5)*(.8-.5*d.x);
    c=mix(c,lit,cl*(.58+.34*uWeather)*(1.-disc*.75));
    // The last light skims cloud edges along the western horizon.
    float west=pow(max(0.,dot(d,normalize(vec3(-.64,.07,-.79)))),5.);
    c+=vec3(.34,.081,.021)*west*exp(-abs(e-.087)*13.)*(1.-cl*.71)*(1.-uWeather*.55);
    c+=vec3(.043,.055,.075)*uWeather*dome;
    // the blue hour: a teal rim over the stands, deep blue overhead, clouds as dark shapes
    if(uEve.y>0.){ vec3 b=mix(vec3(.10,.19,.30),vec3(.012,.032,.125),pow(e,.46))+vec3(.34,.15,.055)*exp(-e*17.)*(.55-.45*d.x);
      b=mix(b,mix(vec3(.022,.034,.075),vec3(.10,.12,.19),under*under),cl*.72); c=mix(c,b,uEve.y); }
    // stars, fewer and dimmer near the glow, none through a cloud
    { float mag=h21(floor(sp)+7.), sz=.05+.1*mag*mag*mag; c+=step(.989,s)*smoothstep(sz,0.,length(fs+(vec2(mag,h21(floor(sp)+2.))-.5)*.6))*mix(vec3(1.,.86,.7),vec3(.75,.86,1.),h21(floor(sp)+3.))*smoothstep(.06,.45,e)*(.35+1.7*mag*mag)*(.85+.15*sin(uTime*(1.+3.*mag)+s*900.))*uEve.z*(1.-cl*.8)*(1.-disc); } // a few bright ones, many faint
    // the sun just off the edge of the park: gold low down, rose above it, blue at the top, clouds lit from underneath
    if(uEve.x>0.){ float sun=pow(max(0.,dot(d,normalize(vec3(-.72,.10,-.69)))),7.);
      vec3 g=mix(vec3(.60,.31,.13),vec3(.36,.25,.30),smoothstep(.01,.19,e)); g=mix(g,vec3(.095,.155,.33),smoothstep(.10,.60,e));
      g+=vec3(.62,.30,.08)*sun*exp(-e*3.2);
      g=mix(g,mix(vec3(.23,.16,.23),vec3(.86,.46,.25),under*under)*(1.+.5*sun),cl*.74); c=mix(c,g,uEve.x); }
    // a day game: blue sky, white clouds, no stars or moon (uDay 0 at night, 1 for complex ball and day games)
    if(uDay>0.){ vec3 dc=mix(vec3(.62,.74,.86),vec3(.20,.40,.74),pow(e,.55)); dc=mix(dc,vec3(.92,.94,.96),cl*.85); c=mix(c,dc,uDay); }
    return c;
  }
  void main(){
    vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; // mirrored models get a clockwise front face, so this holds for them too
    vec3 base=uColor*vC; float spec=uSpec, shin=uShin; vec3 em=uEmis; float alpha=1.;
    if(uUseTex==1 && uMode!=12){
      vec2 uv=vU;
      vec2 fd=vec2(9.); // which way this spot of the face looks out from the middle of the head: (0,0) is the nose
      if(uSurf==3){
        vec2 d=(uv-.5)*2.; float r=length(d); fd=r>1e-4?d/r*sin(min(r,1.)*1.6):d;
        // expression: uP.z draws the brows down and in (below 0 lifts them), uP.x below 0 turns the mouth down
        float x=abs(fd.x);
        fd.y+=uP.z*(1.-smoothstep(.02,.15,abs(fd.y-.2)))*smoothstep(.0,.06,x)*(1.-smoothstep(.5,.75,x))*(.022+.05*(1.-smoothstep(.05,.4,x)));
        fd.y-=min(uP.x,0.)*(1.-smoothstep(.04,.17,abs(fd.y+.43)))*(1.-smoothstep(.2,.4,x))*(.055*smoothstep(.02,.26,x)-.01);
        float q=length(fd); uv=q>1e-4?.5+fd/q*asin(min(q,1.))/1.6*.5*(r>.98?r/.98:1.):uv; if(r>.95) uv=vU;
      }
      vec4 t=texture(uTex,uv); base*=uSurf==4?t.rrr:t.rgb; if(uSurf==4) base=mix(uP2.rgb*vec3(1.3,1.17,1.05),base,t.b); alpha=t.a; if(alpha<uAlphaTest) discard;
      if(uSurf==3 && fd.x<2. && vL.z>0.){ // the eyes: lids that blink and narrow, a wet ball behind them, an iris that looks where uP2.xy points
        float sd=fd.x<0.?-1.:1.; vec2 e=vec2((fd.x*sd-.37)/.162,fd.y-.058); float ax=abs(e.x);
        float aa=max(fwidth(e.y),.0015);
        float phase=mod(uTime+uP.y,9.7);
        float lid=phase<5.?phase-2.1:phase-6.25;
        float blink=smoothstep(-.057,-.009,lid)*(1.-smoothstep(.009,.115,lid)), narrow=clamp(uP.w,0.,1.)*.45;
        float arch=max(0.,1.-pow(ax,2.15)), tilt=.007*e.x;
        float up=tilt+.042*arch*(1.-blink*1.2)*(1.-narrow)-.012*blink, lo=tilt-.033*arch*(1.-narrow*.7)-.004*blink;
        float open=smoothstep(-aa,aa,up-e.y)*smoothstep(-aa,aa,e.y-lo)*step(ax,1.);
        float glance=.018*smoothstep(.75,.97,sin(phase*3.85))*sin(phase*1.94);
        vec2 g=vec2((uP2.x*.30+glance)*sd,uP2.y*.022), i=vec2((e.x-g.x+.04)/.50,(e.y-g.y-.010)/.0515); float ir=length(i), ia=fwidth(ir)+.02;
        vec3 ic=uP2.z<.5?vec3(.075,.032,.014):uP2.z<1.5?vec3(.042,.077,.096):uP2.z<2.5?vec3(.13,.085,.03):vec3(.07,.12,.06);
        vec3 ball=vec3(.43,.394,.35)*(1.-.35*ax*ax); ball=mix(ball,vec3(.42,.2,.17),smoothstep(.75,1.,-e.x)*.7);
        float an=atan(i.y,i.x); vec3 iris=ic*(.7+.9*smoothstep(1.,.35,ir))*(.8+.4*vn(vec2(an*7.,ir*3.))); iris+=ic*1.1*smoothstep(.3,-.9,i.y)*smoothstep(.35,.7,ir);
        iris*=1.-.75*smoothstep(.78,1.,ir); iris=mix(iris,vec3(.006),1.-smoothstep(.53-ia,.53+ia,ir));
        ball=mix(ball,iris,1.-smoothstep(1.-ia,1.+ia,ir));
        ball*=mix(.42,1.,smoothstep(0.,.045,up-e.y)); // the lid's own shadow
        ball+=vec3(.95)*(1.-smoothstep(.10,.24,length(i-vec2(-.30*sd,.36))))*(1.-blink)+vec3(.25)*(1.-smoothstep(.06,.18,length(i-vec2(.34*sd,-.34))));
        float lash=(1.-smoothstep(.007,.015+aa,abs(e.y-up-.004)))*(1.-smoothstep(1.,1.08,ax)), low=(1.-smoothstep(.002,.008+aa,abs(e.y-lo)))*(1.-smoothstep(.95,1.05,ax));
        float fold=(1.-smoothstep(.003,.012+aa,abs(e.y-tilt-.075*pow(max(0.,1.-ax*ax*.8),.5)+.01)))*(1.-smoothstep(.9,1.1,ax));
        base*=1.-.36*fold*(1.-blink); base=mix(base,ball,open); base=mix(base,vec3(.02,.013,.011),lash*.9); base*=1.-.4*low; }
    }
    if(uMode==1){ base=field(vec2(vW.x,-vW.z),spec); shin=24.;
      float fd=length(vW-uCam), k=(1.-smoothstep(40.,95.,fd));
      if(k>.01 && uEco<.5){ vec2 q=vW.xz; float e=.05, fr=mix(5.,2.6,gDirt), fine=1.-smoothstep(20.,60.,fd);
        #define BUMP(P) (vn((P)*fr)*.6+vn((P)*fr*3.7+9.)*.38*fine)
        float h0=BUMP(q); vec2 g=vec2(BUMP(q+vec2(e,0.))-h0,BUMP(q+vec2(0.,e))-h0)/e; g/=1.+.35*length(g);
        N=normalize(N-vec3(g.x,0.,g.y)*k*mix(.10,.2,gDirt)*(1.-.5*gChalk)); base*=mix(1.,.72+.56*h0,k*.8*(1.-.7*gChalk)); } }
    else if(uMode==2){ float e; base=crowd(vU,e);
      // Lit stair noses and pools of warm aisle lighting on the distant decks.
      float stair=1.-smoothstep(.65,1.,abs(mod(vU.x,18.)-1.));
      float edge=1.-smoothstep(.035,.18,abs(fract(vU.y)-.13));
      float dots=stair*edge*(1.-smoothstep(.30,.88,fwidth(vU.y)));
      em+=vec3(.31,.21,.10)*dots;
      base*=.8+.16*smoothstep(.1,.9,fract(vU.y*.25));
      em+=e>6.5?vec3(1.,.97,.92)*4.5*(e-7.):base*e; spec=.02; }
    else if(uMode==3){ o=vec4(sky(normalize(vW-uCam))*uOut,1.); return; } // alpha: how far away (1 = sky), for the focus blur
    else if(uMode==4){ vec2 g=fract(vU*uP.xy); float on=step(.12,g.x)*step(g.x,.88)*step(.12,g.y)*step(g.y,.88);
      o=vec4((uEmis*on+vec3(.04))*uOut,dc()); return; }
    else if(uMode==5){ // outfield wall pads: each panel cushioned (lit in the middle, shadowed at the seams), a yellow line on top
      float px=fract(vU.x*uP.x), fw=fwidth(vU.x*uP.x), near=1.-smoothstep(.12,.45,fw);
      float seam=line(px-.5,.018+fw)*mix(.35,.85,near), pillow=mix(1.,.78+.36*sin(3.14159*fract(px+.5)),near); // the seams carry further out now
      float y=vW.y, H=y/max(vU.y,.02); // feet up the wall, and how tall it is here
      float bolt=line(vU.y-.12,.012)*near*.35; base=uColor*(1.-bolt);
      base=base*(1.-seam*.6)*pillow*(.88+.14*vn(vU*vec2(400.,8.)))*(.94+.12*h21(vec2(floor(vU.x*uP.x),3.))); // each pad weathered a little differently
      base*=mix(.45,1.,smoothstep(0.,.35,vU.y))*mix(.85,1.25,smoothstep(.3,.86,vU.y)); // dirt and shade near the track, brighter toward the lights
      em+=vec3(.012,.03,.008)*smoothstep(.45,0.,vU.y); // green light bouncing off the turf
      if(H>13.){ float up=smoothstep(9.9,10.1,y); // above the padding a tall wall is painted steel sheet, in tall ribs
        float rib=vU.x*10./1.5, rn=1.-smoothstep(.15,.5,fwidth(rib)), fl=vU.x*10./24.;
        vec3 sheet=(uColor*3.2+.022)*(.82+.3*rn*(abs(fract(rib)-.5)*2.-.5))*(.9+.2*vn(vec2(vU.x*5.,y*.12)))*(1.-.35*line(fract(fl)-.5,.006+fwidth(fl)));
        base=mix(base,sheet,up); base*=1.-.6*line(y-10.,.16); }
      if(uP.y>.5){ // ivy over old brick: leaves thick in patches, thinning out to bare brick near the top
        vec2 w=vec2(vU.x*10.,y); float pw=max(fwidth(w.x),fwidth(w.y)), fine=1.-smoothstep(.12,.45,pw), mid=1.-smoothstep(.5,1.6,pw);
        vec2 bk=vec2(w.x/.72+.5*mod(floor(w.y/.27),2.),w.y/.27), bf=fract(bk);
        float mortar=max(step(bf.x,.06),step(bf.y,.14))*fine; vec3 brick=vec3(.115,.05,.036)*(.8+.4*mix(.5,h21(floor(bk)),fine)); brick=mix(brick,vec3(.2,.17,.14),mortar);
        float a=vn(w*2.1), b=vn(w*5.3+9.), big=vn(w*vec2(.22,.3)+4.);
        float cover=smoothstep(.34,.46,big*.55+.62+mix(0.,(a-.5)*.5+(b-.5)*.3,mid)-smoothstep(H*.55,H*.98,y)*.75);
        vec3 leaf=mix(vec3(.012,.045,.01),vec3(.07,.17,.03),mix(.42,a*.55+b*.45,mid))*(.75+.5*big);
        leaf*=1.-fine*.45*smoothstep(.45,.2,vn(w*11.)); base=mix(brick,leaf,cover)*mix(.5,1.,smoothstep(0.,2.5,y)); spec=.04; }
      if(y>H-1.05) base=vec3(.95,.72,.08); else if(y>H-1.3) base*=.45; }
    else if(uMode==6){
      vec2 uv=vU+vec2(uP.x,0.);
      vec3 screen=texture(uTex,uv).rgb*uEmis.x;
      vec2 pitch=uv*vec2(textureSize(uTex,0))*.5;
      float resolved=1.-smoothstep(.26,.6,length(fwidth(pitch)));
      float led=1.-smoothstep(.29,.53,length(fract(pitch)-.5));
      screen*=1.+resolved*(led-.55)*.58;
      o=vec4(screen*uOut,dc()); return;
    }
    else if(uMode==8){ vec3 p=normalize(vL); float th=atan(p.z,p.x); float sm=p.y-.62*cos(2.*th)*sqrt(max(0.,1.-p.y*p.y))*.95;
      float seam=line(sm,.034);
      float stitch=th*9.55+abs(sm)*2.8;
      float st=line(fract(stitch)-.5,.19)*line(sm,.14)*(1.-smoothstep(.28,.7,fwidth(stitch)));
      float leather=1.+.055*(vn(p.xy*56.)-.5)*(1.-smoothstep(.01,.06,fwidth(p.x)));
      base=mix(vec3(.97,.95,.91)*leather, vec3(.68,.055,.05), max(seam*.78,st))*uColor; }
    else if(uMode==11){ // safety netting: a diamond mesh of thin dark cord. Up close the cords show; once they're finer
      // than a pixel the net becomes the faint veil it looks like from the stands
      vec2 q=vU*uP.xy; vec2 d=vec2(q.x+q.y,q.x-q.y); vec2 fw=max(fwidth(d),1e-4);
      vec2 g=abs(fract(d)-.5); float wcord=.07;
      vec2 cov=clamp((wcord-(.5-g))/fw+.5,0.,1.); float cord=max(cov.x,cov.y);
      float veil=.12; float k=smoothstep(.25,.6,max(fw.x,fw.y));
      alpha=mix(cord*.9,veil,k)*uP.z; base=vec3(.035,.037,.042); spec=.12; shin=30.; }
    else if(uMode==9){ float s=line(fract(vU.x*uP.x)-.5,.05)*(1.-smoothstep(.15,.4,fwidth(vU.x*uP.x))); base=mix(base, uP2.rgb, s*uP.y); }
    else if(uMode==12){
      bool sleeve=vU.x>1.5;
      float stripe=line(fract(vU.x*uP.x)-.5,.05)*(1.-smoothstep(.15,.4,fwidth(vU.x*uP.x)));
      // Front is split at the UV seam. Keep the placket symmetric through a twist.
      float x=min(vU.x,1.-vU.x), y=vU.y;
      float collar=.963-.069*max(0.,1.-x/.085);
      float trim=sleeve ? line(y-.915,.032)+line(y-.972,.012) : smoothstep(collar,collar+.005,y);
      base=mix(base,uP2.rgb*vC,max(trim,stripe*uP.y*.72));
      if(!sleeve){ float v=collar+.026, deep=smoothstep(v,v+.004,y)*(1.-smoothstep(.066,.076,x)); // inside the open neck: the undershirt, in the collar's shade
        base=mix(base,uP2.rgb*vC*(.2+.1*line(y-v-.03,.004)),deep); base*=1.-.35*line(y-v,.0035)*(1.-smoothstep(.07,.08,x))-.3*line(y-collar,.0025); }
      if(sleeve){
        base*=1.-.18*line(y-.855,.007);
        base*=1.-.22*line(y-.873,.004)*step(.36,fract(vU.x*44.))*(1.-smoothstep(.004,.02,fwidth(vU.x)));
        if(vU.x<3.5 && uP2.w>=0.){ // a round patch on one sleeve: the club's colour, a cream ring and a plain stitched baseball
          vec2 q=vec2((fract(vU.x-uP2.w+.5)-.5)*1.36,(y-.685)*.86)/.15; float r=length(q), aa=max(fwidth(r),.01);
          float on=1.-smoothstep(1.-aa,1.+aa,r);
          vec3 pc=mix(vec3(.74,.71,.64),uP2.rgb,smoothstep(.66-aa,.66+aa,r));
          pc=mix(pc,vec3(.74,.71,.64),line(r-.9,.035));
          float sm=abs(length(vec2(abs(q.x)-.86,q.y))-.56);
          pc=mix(pc,vec3(.55,.05,.045),line(sm,.045)*step(r,.64));
          pc*=1.-.3*line(r-.985,.03)*step(.4,fract(atan(q.y,q.x)*9.5));
          base*=1.-.3*(smoothstep(.96,1.02,r)-smoothstep(1.02,1.16,r)); // it stands a little proud of the cloth
          base=mix(base,pc*vC,on);
        }
      }else{
        float detail=1.-smoothstep(.006,.023,fwidth(vU.x));
        float edge=line(x-.017,.0035)*(1.-smoothstep(.83,.87,y));
        base=mix(base,uP2.rgb*vC,edge*.53*detail);
        float d=length(vec2(x*2.4,mod(y+.006,.151)-.0755));
        float button=(1.-smoothstep(.010,.015,d))*detail*step(y,.84);
        base*=1.-.35*line(d-.014,.005)*detail*step(y,.84);
        base=mix(base,vec3(.78,.76,.71)*vC,button);
        // stitching: a row down each side of the button strip and one under the collar
        float dash=step(.4,fract(y*150.));
        base*=1.-.2*line(x-.027,.0016)*dash*detail*step(y,.86);
        base*=1.-.2*line(y-collar+.012,.0025)*step(.4,fract(vU.x*150.))*detail;
        float hx=min(x,.5-x); // front and back alike
        if(uP.y<.01){ // plain shirts get a line of piping from the collar over the shoulder; pinstripes don't need it
          // A curved raglan seam runs continuously under the sleeve, without floating endpoints.
          float sweep=smoothstep(.58,.98,y);
          float pd=abs(hx-(.249-.165*sweep));
          float band=smoothstep(.56,.68,y)*(1.-smoothstep(.93,.967,y))*detail;
          base*=1.-.16*line(pd,.006)*band;
          base=mix(base,uP2.rgb*vC,line(pd,.0028)*band*.46);
          base*=1.-.16*line(pd-.006,.0016)*dash*band;
        }
        // breathable panels under the arms: rows of tiny holes, seen only up close
        float side=smoothstep(.205,.215,hx)*smoothstep(.2,.26,y)*(1.-smoothstep(.6,.66,y));
        vec2 mq=vec2(vU.x*230.,y*130.); float mw=max(fwidth(mq.x),fwidth(mq.y));
        base*=1.-side*(.05+.3*(1.-smoothstep(.2,.34,length(fract(mq)-.5)))*(1.-smoothstep(.3,.7,mw)));
      }
      if(!sleeve && uUseTex==1){
        vec4 ink=texture(uTex,vU);
        base=mix(base,pow(ink.rgb,vec3(2.2))*vC,ink.a);
      }
      if(uP.z>.5 && !sleeve){
        float mud=vn(vU*vec2(26.,14.))*.7+vn(vU*95.)*.3;
        base=mix(base,vec3(.27,.105,.042),smoothstep(.46,.78,mud)*(1.-smoothstep(.07,.42,y))*.65);
      }
    }
    else if(uMode==13){
      // Broad reflections from the light banks in the helmet clear coat.
      vec3 refl=reflect(normalize(vW-uCam),N); float strip=0.;
      for(int k=0;k<6;k++){ // each bank of lights shows up as its own small bright panel, bent round the shell
        vec3 t=normalize(vec3((k%2==0?-1.:1.)*(k<2?285.:k<4?265.:260.),215.,k<2?-148.:k<4?86.:-450.));
        vec3 sx=normalize(cross(vec3(0.,1.,0.),t)), sy=cross(t,sx); float f=dot(refl,t); vec2 q=abs(vec2(dot(refl,sx),dot(refl,sy)));
        // Lamp rows reflected in the clear coat, filtered as the player recedes.
        vec2 bulb=q*vec2(33.,28.);
        float cells=(1.-smoothstep(.23,.48,length(fract(bulb)-.5)))*(1.-smoothstep(.35,1.,length(fwidth(bulb))));
        strip+=(.73+.85*cells)*step(0.,f)*(1.-smoothstep(.13,.25,q.x))*(1.-smoothstep(.06,.13,q.y))*(k<2?.62:.3); }
      em+=vec3(.9,1.,1.15)*strip*.55;
      if(uEco<.5){ float hz=refl.y; vec3 env=mix(vec3(.022,.034,.014),vec3(.02,.025,.06),smoothstep(-.05,.02,hz)); // turf below, stands around, sky above
        float bowl=smoothstep(0.,.04,hz)*(1.-smoothstep(.2,.3,hz)); env+=bowl*uTA*.12*(.5+vn(vec2(atan(refl.x,refl.z)*22.,hz*60.)));
        env+=uHorizon*.4*exp(-abs(hz-.3)*9.); em+=env*(.35+1.4*pow(1.-max(dot(N,normalize(uCam-vW)),0.),4.)); }
      { float a=atan(vL.x,-vL.z), aa=fwidth(vL.y)+.004; // air vents round the back and crown, and the rolled edge of the shell
        for(int k=0;k<3;k++){ float c=float(k)*.52+.26, w=(abs(a)-c)*length(vL.xz); vec2 q=vec2(w,vL.y-(.235-.02*float(k))); q.y-=clamp(q.y,-.045,.045); float d=length(q);
          float hole=1.-smoothstep(.022,.022+aa,d), rim_=line(d-.03,.011+aa); base*=1.-.93*hole; spec*=1.-hole; em*=1.-hole; em+=uColor*rim_*step(vL.y,.2)*.25; } }
    }
    else if(uMode==17){ // the belt: loops in the trouser cloth and a dull metal buckle in front
      float a=fract(vU.x+.5)-.5, near=1.-smoothstep(.01,.04,fwidth(vU.x));
      float lp=line(abs(abs(a)-.27)-.17,.0065)*step(.07,abs(a));
      base=mix(base,uP2.rgb*vC*.92,lp);
      float bx=abs(a), by=abs(vU.y-.5); float bk=step(bx,.034)*step(by,.4);
      base=mix(base,vec3(.42,.4,.36)*vC,bk*near); spec=mix(spec,.7,bk*near); shin=mix(shin,40.,bk);
      base*=1.-.8*bk*near*step(bx,.02)*step(by,.2);
      base*=1.+.5*(1.-bk)*(1.-lp)*near*line(by-.36,.03)*step(.4,fract(vU.x*70.));
    }
    else if(uMode==18){ // trousers: pinstripes like the shirt, or a line of piping down the outside of each leg
      float leg=floor(vU.x*.5+.01), n=leg<.5?20.:12., a=fract(vU.x);
      float st=line(fract(a*n)-.5,.045)*(1.-smoothstep(.15,.4,fwidth(vU.x*n)));
      float sd=leg<.5?9.:abs(fract(a-(leg<1.5?uP.z:uP2.w)+.5)-.5); // uP.z and uP2.w: where the outside of each leg is
      base=mix(base,uP2.rgb*vC,max(st*uP.x,line(sd,.011)*uP.y*smoothstep(.02,.22,abs(dot(normalize(vN),normalize(uCam-vW))))));
      // Clay streaks follow the fabric around the outside knee, even as it bends.
      if(uP.w<.4 && leg>.5){
        vec2 cloth=vec2(sd*9.,vU.y);
        float grit=vn(cloth*vec2(42.,15.));
        float smear=length(vec2(sd*5.,(vU.y-(leg<1.5?.68:.46))*2.8));
        base=mix(base,vec3(.39,.174,.073),(.35+.46*grit)*(1.-smoothstep(.24,.96,smear+.32*grit)));
      }
    }
    else if(uMode==14){
      float panel=abs(fract(vU.x*6.)-.5);
      base*=1.-.28*(1.-smoothstep(.008,.035,panel))*(1.-smoothstep(.01,.08,fwidth(vU.x)));
      // cloth, not plastic: two rows of stitching beside each seam, a sewn eyelet in each panel and the weave
      float px=fwidth(vU.x*6.)+fwidth(vU.y), sharp=1.-smoothstep(.012,.05,px);
      float row=smoothstep(.012,.0,abs(panel-.055))*step(.3,fract(vU.y*46.))*step(.14,vU.y)*step(vU.y,.9);
      vec2 eye=vec2((panel-.5)*.62,(vU.y-.66)*.8); float ring=length(eye);
      base*=1.+sharp*(.3*row+.35*smoothstep(.012,.0,abs(ring-.03))-.7*smoothstep(.02,.012,ring));
      base*=.93+.14*mix(.5,vn(vU*vec2(420.,190.)),1.-smoothstep(.002,.01,px));
    }
    else if(uMode==15){
      float grain=vn(vec2(vU.x*44.,vL.y*2.));
      base*=.78+.38*grain;
      float wrap=fract(vL.y*15.+vU.x);
      if(vL.y<.88) base=vec3(.026,.032,.045)*(.68+.32*smoothstep(.04,.22,wrap));
      if(abs(vL.y-.91)<.028) base=vec3(.86,.68,.36);
    }
    else if(uMode==10){ vec2 g=floor(vU*vec2(uP.x,uP.y)); vec2 f=fract(vU*vec2(uP.x,uP.y));
      if(uP.z<.5){ // suites and concourses: floor-to-ceiling glass in slim frames, warm rooms lit from the ceiling
        vec2 fw=fwidth(vU*uP.xy); float k=1.-smoothstep(.12,.4,max(fw.x,fw.y)), id=h21(g), lit=mix(.12,.6+.5*h21(g+5.),step(.24,id));
        float w=step(.05,f.x)*step(f.x,.95)*step(.2,f.y)*step(f.y,.86), mull=max(line(fract(f.x*3.33+.17)-.5,.05),line(f.y-.36,.012));
        vec3 room=mix(vec3(1.,.68,.36),vec3(.95,.86,.7),h21(g+2.))*(.18+.95*smoothstep(.2,.86,f.y)*smoothstep(.2,.86,f.y));
        room*=1.-.75*step(f.y,.2+.24*vn(vec2(vU.x*uP.x*7.,g.y*3.))); // people at the glass
        base=vec3(.045,.05,.065); em=mix(vec3(.26,.18,.1),room*lit*w*(1.-.85*mull),k)*.62; }
      else { // the city at night: mostly dark offices, a few lit windows and the odd whole floor, warm and cool, sinking into haze
        float fl=h21(vec2(g.y,floor(vW.x*.02)+floor(vW.z*.02)*7.)), id=h21(g+floor(uTime*.03+h21(g)*5.));
        float cl=vn(g*vec2(.16,.11)+floor(vW.x*.013)*3.7+floor(vW.z*.013)*5.3); // offices still working come in patches
        float lit=max(step(.9-.28*cl,id)*step(.38,cl), step(.95,fl)*step(.15,id));
        float w=step(.15,f.x)*step(f.x,.85)*step(.22,f.y)*step(f.y,.7);
        vec3 wc=mix(vec3(1.,.78,.5),vec3(.7,.85,1.),step(.6,h21(g+3.1)))*(.55+.7*h21(g+7.7));
        base=vec3(.022,.026,.038)*vC*(.85+.3*vn(vec2(vW.x+vW.z,vW.y)*.03));
        em=wc*lit*w*1.5*mix(.25,1.,smoothstep(10.,220.,vW.y));
        // drawn as silhouettes: dark shapes against the glow on the horizon, the far ring fading into the haze
        float dd=length(vW-uCam), hz=smoothstep(1300.,3900.,dd);
        vec3 sil=base*(.9+.5*max(dot(N,-uL2D),0.))+em*mix(1.,.45,hz);
        float close=1.-smoothstep(800.,1500.,dd);
        if(close>0.){ // across the street: brick or stone you can make out, with sills, and roof edges catching the park's lights
          vec3 wall=vC/max(max(vC.r,vC.g),max(vC.b,.01))*vec3(.085,.08,.085)*(.75+.5*vn(vec2(vW.x+vW.z,vW.y)*.11));
          float cr=vW.y/1.2; wall*=1.-.18*step(fract(cr),.2)*(1.-smoothstep(.2,.6,fwidth(cr)));
          float fr=step(.09,f.x)*step(f.x,.91)*step(.15,f.y)*step(f.y,.77); wall=mix(wall,wall*1.75,fr*(1.-w));
          wall=mix(wall*(.55+.6*max(dot(N,normalize(vec3(0.,.35,1.))),0.)+.25*max(N.y,0.)), vec3(.012,.016,.028)+em*.8, w);
          sil=mix(sil,wall,close); }
        o=vec4(mix(sil, vec3(.07,.055,.085), hz*.8)*uOut,dc()); return; } }
    else if(uMode==19){ // the front of a stand: painted panels, a pale rail on top, the club's stripe under it, grime at the foot
      float px=vU.x*2., pf=fwidth(px); base*=(.88+.2*h21(vec2(floor(px),2.)))*(1.-.55*line(fract(px)-.5,.012+pf*.7)*(1.-smoothstep(.2,.5,pf)));
      base*=mix(.5,1.,smoothstep(0.,.45,vU.y)); base=mix(base,uTA*.55+.01,step(.74,vU.y)*step(vU.y,.88)*.85); if(vU.y>.95) base=vec3(.34,.36,.4); }
    else if(uMode==20){ // the underside of the upper deck: raking steel beams every few seats, cross members, pipes and a double row of lamps
      vec2 q=vec2(vU.x*uP.x,vU.y*uP.y); float fx=fwidth(q.x), fy=fwidth(q.y), kx=1.-smoothstep(.3,.8,fx), ky=1.-smoothstep(.3,.8,fy);
      float bx=abs(fract(q.x)-.5), by=abs(fract(q.y)-.5), beam=smoothstep(.40-fx,.43+fx,bx)*kx, side_=smoothstep(.34,.41,bx)*(1.-beam)*kx, joist=smoothstep(.455-fy,.47+fy,by)*ky;
      base=uColor*(.75+.4*vn(q*vec2(1.7,2.3)))*(1.-.55*side_); base=mix(base,uColor*1.9,max(beam,joist*.7));
      vec2 lp=vec2((fract(q.x*2.)-.5),(fract(q.y*.5)-.5)*2.6); float d=length(lp*vec2(1.4,1.)), on=step(.12,h21(floor(vec2(q.x*2.,q.y*.5))));
      em+=vec3(1.,.84,.6)*on*(smoothstep(.13+fx,.07,d)*3.2*kx+exp(-d*d*9.)*.11+.012)*(1.-.5*beam); spec=.05; }
    if(uUnlit==1){ o=vec4((base+em)*uOut,uMode==11?alpha:dc()); return; }
    vec3 Vd=normalize(uCam-vW);
    float foldAO=1.;
    if(uSurf==1 && uEco<.5){ // folds that catch the light: tilt the surface along the creases (close players only)
      vec3 px=dFdx(vW), py=dFdy(vW); vec2 ux=dFdx(vU), uy=dFdy(vU);
      float k=(1.-smoothstep(40.,95.,length(vW-uCam)))*(1.-smoothstep(.035,.1,length(ux)+length(uy)))*(1.-uP.w); // uP.w: how snug it fits (socks and sleeves barely crease)
      if(k>.01){ float h0=foldH(vU), hx=foldH(vU+ux)-h0, hy=foldH(vU+uy)-h0;
        vec3 r1=cross(py,N), r2=cross(N,px); float det=dot(px,r1);
        vec3 g=sign(det)*(hx*r1+hy*r2)/max(abs(det),1e-7); float gl=length(g); g/=1.+gl*.8; // steep creases level off, so cloth never turns to crumpled foil
        N=normalize(N-g*.25*k); foldAO=mix(1.,clamp(.77+.27*h0,.7,1.06),k); } }
    base*=foldAO;
    if(uSurf>=1){ // far-off players: a touch more contrast and colour, so a grey road uniform doesn't melt into the clay
      float farP=smoothstep(110.,260.,length(vW-uCam)); float l=dot(base,vec3(.299,.587,.114));
      base=mix(base, max(mix(vec3(l),base,1.45)*mix(1.,.78,step(.35,l)),0.), farP*.85); }
    float sh=shadowAt(vS);
    if(uMode==1) sh=mix(.14,1.,sh);
    float wr = uSurf==3 ? .34 : uSurf==2 ? .45 : uSurf==1 ? .2 : 0.; // skin and cloth let light wrap around the form
    float n1=dot(N,-uL1D), n2=dot(N,-uL2D);
    float d1=max((n1+wr)/(1.+wr),0.), d2=max((n2+wr)/(1.+wr),0.);
    if(uSurf==1){ // woven fabric: a fine weave and soft sheen, no plastic highlight
      // the weave fades out once a thread is smaller than about a pixel, so small or distant players don't shimmer
      vec2 wv=vU*vec2(900.,700.); float wf=1.-smoothstep(.6,1.6,max(length(fwidth(wv.x)),length(fwidth(wv.y))));
      base*=.94+.06*wf*sin(wv.x)*sin(wv.y)+.04*(vn(vU*vec2(60.,40.))-.5);
      float folds=sin(vU.y*58.+sin(vU.x*18.)*1.8);
      float crease=.014+.035*exp(-abs(vU.y-.29)*15.)+.029*exp(-abs(vU.y-.7)*22.);
      base*=1.+folds*crease*(1.-smoothstep(.005,.04,fwidth(vU.y)));
      // Offset rows of perforations disappear before they can alias.
      vec2 knit=vU*vec2(132.,96.);
      float meshFade=1.-smoothstep(.24,.76,length(fwidth(knit)));
      knit.x+=.5*mod(floor(knit.y),2.);
      base*=1.-.105*meshFade*(1.-smoothstep(.08,.28,length(fract(knit)-.5)));
      spec*=.35; shin=6.; }
    vec3 H1=normalize(-uL1D+Vd), H2=normalize(-uL2D+Vd);
    float fr=pow(1.-max(dot(N,Vd),0.),5.);
    if(uMode==13){ spec*=.42; shin*=1.5; } // a clear coat: the lamps show as small panels (above), not as one white patch
    float s1=pow(max(dot(N,H1),0.),shin)*(spec+fr*spec*2.), s2=pow(max(dot(N,H2),0.),shin)*spec;
    vec3 amb=mix(uGnd,uSky,N.y*.5+.5);
    if(uEco<.5 && uMode!=1 && vW.y<14.){ // light bouncing up off whatever is underfoot: green over grass, warm over dirt, fading with height
      vec2 g=vec2(vW.x,-vW.z); float rr=length(g), mm=length(g-vec2(0.,60.5));
      float dirt=max(max(smoothstep(15.,11.,rr),smoothstep(11.,7.,mm)),smoothstep(98.,92.,mm)*smoothstep(55.,59.,abs(g.x)+abs(g.y-62.))*step(0.,g.y));
      vec3 b=mix(vec3(.052,.112,.026),vec3(.22,.105,.055),dirt); amb=mix(amb,mix(amb*.86,b*1.25,.6),max(-N.y*.75+.25,0.)*exp(-vW.y*.16));
      if(uSurf>=1) amb*=mix(.62,1.,smoothstep(-.75,.45,N.y))*.92; } // and less light reaches the undersides
    amb*=mix(vec3(1.06,1.,.96),vec3(.91,.96,1.08),uWeather);
    amb+=vec3(.035,.03,.023)*uExcite;
    if(uMode==1) amb*=mix(.72,1.,sh); // shadows on the grass and clay read a little deeper and crisper
    vec3 c=base*(amb+uL1C*d1*sh+uL2C*d2)+uL1C*s1*sh+uL2C*s2+em;
    if(uMode!=1 && uMode!=2 && uMode!=20) c+=fr*uSky*.35*min(1.,spec*3.+.15)*smoothstep(-.1,.5,reflect(-Vd,N).y); // sky glancing off a surface: only where it could see the sky
    // High blue-white backlight picks out the shoulders and cap against the stands.
    if(uSurf==2){
      float edge=pow(1.-clamp(dot(N,Vd),0.,1.),2.5);
      float back=max(dot(N,normalize(vec3(.55,.76,-.62))),0.);
      c+=vec3(.32,.50,.78)*edge*back*.45;
    }
    if(uSurf==1) c=mix(c,base*(amb+.82*uL1C*d1*sh+.76*uL2C*d2),.75);
    if(uSurf==3){
      // a face lit like a portrait: one warm side, one cool side, the cap's shade across the brow, light bleeding through the skin
      float key=max(0.,(n1+.38)/1.38), brim=(1.-smoothstep(-.08,.31,vL.y))*.75+.25, under=smoothstep(-.95,-.3,vL.y);
      vec3 li=vec3(.305,.305,.345)*mix(.52,1.,under)+.66*uL1C*key*mix(.54,1.,sh)*brim+.46*uL2C*d2;
      li+=vec3(.20,.05,.02)*smoothstep(-.5,.1,n1)*(1.-smoothstep(.1,.6,n1)); li+=vec3(.10,.05,.025)*max(-N.y,0.);
      // Soft occlusion across the eye sockets and under the jaw. Keep the catchlights.
      float socket=length((abs(vL.x)-.135)*vec2(6.,0.)+vec2(0.,(vL.y-.03)*11.));
      li*=.84+.16*smoothstep(.0,1.,socket);
      // Soft reflected warmth on the cheek planes under the stadium lamps.
      float cheek=length((vec2(abs(vL.x),vL.y)-vec2(.17,-.11))*vec2(6.,8.));
      li+=vec3(.048,.012,.006)*(1.-smoothstep(.15,1.,cheek))*smoothstep(.0,.22,vL.z);
      // Cool stadium fill along the silhouette, warm light through thin ears.
      float edgeSkin=1.-clamp(dot(N,Vd),0.,1.);
      float earSkin=smoothstep(.31,.44,abs(vL.x))*(1.-smoothstep(.08,.26,vL.z));
      li+=vec3(.055,.09,.15)*edgeSkin*edgeSkin*under;
      li+=vec3(.19,.044,.019)*earSkin*max(0.,-n1);
      c=base*li*vec3(1.02,.961,.91);
      c+=uL1C*.05*pow(max(dot(N,H1),0.),22.)*brim+uL1C*.05*pow(max(dot(N,H1),0.),90.)*brim;
    }
    if(uSurf==3){
      float rim=pow(1.-clamp(dot(N,Vd),0.,1.),3.);
      c+=.052*rim*vec3(.65,.83,1.) + vec3(1.,.83,.72)*.045*pow(max(dot(N,H1),0.),30.);
    }
    if(uMode==13){
      vec3 refl=reflect(-Vd,N);
      float bank=pow(max(dot(refl,normalize(vec3(.55,.56,-.63))),0.),88.);
      c+=vec3(.55,.71,.96)*bank*.24+uSky*.16*smoothstep(.05,.8,refl.y);
    }
    if(uMode==8) c+=base*.32;
    if(uMode==22){
      // Traveling folds of light across the pennants. Scene time freezes with reduced motion.
      float wave=sin(vL.x*12.-uTime*4.+vL.y*1.7);
      c*=.94+.23*wave;
      c+=base*.19*(1.-smoothstep(.018,.046,abs(abs(vL.y)-.42)));
    }
    if(uMode==23 && uEco<.5){
      // Dirt along the bottom edge of the cleat and glints on the toe panel.
      float rimDirt=(1.-smoothstep(-.38,.06,vL.z))*(.4+.6*vn(vL.xy*24.));
      c=mix(c,vec3(.22,.119,.068),rimDirt*.44);
      c+=vec3(.13,.16,.19)*smoothstep(.44,.89,vL.y)*pow(max(dot(N,H1),0.),38.);
    }
    if(uMode==21 && uEco<.5){
      // Leather has a grainy topcoat, burnished along the pocket and binding.
      vec2 pore=vU*186.;
      float fade=1.-smoothstep(.3,1.4,length(fwidth(pore)));
      float patina=vn(pore*.09);
      c*=vec3(1.,.95,.92)*(.86+.22*patina+.18*fade*(vn(pore)-.5));
      c+=vec3(.05,.029,.012)*fade*smoothstep(.58,.84,patina);
      c+=vec3(.16,.092,.046)*pow(max(dot(N,H1),0.),32.)*(.4+patina);
    }
    if(uSurf==4){ vec3 T=normalize(vec3(0.,-1.,0.)+N*N.y); T=normalize(T+vec3(.25,0.,.25)*(vn(vU*vec2(260.,9.))-.5)); float th=dot(T,H1), tb=dot(T,H2); // each strand shines across its length, not at a point
      c+=(uL1C*pow(max(1.-th*th,0.),38.)*.05*sh+uL2C*pow(max(1.-tb*tb,0.),20.)*.05)*(.4+base*4.)*(.5+.9*vn(vU*vec2(340.,6.))); }
    if(uSurf==1 || uSurf==2){
      float edge=pow(1.-clamp(dot(N,Vd),0.,1.),3.)*max(0.,dot(N,-uL2D));
      c+=vec3(.076,.103,.14)*edge*(.75+.25*sh);
    }
    if(uSurf==1) c+=base*uL1C*pow(1.-max(dot(N,Vd),0.),3.)*.22*sh;                       // cloth sheen at the edges
    if(uSurf==2){ float t=smoothstep(-.45,.15,n1)*(1.-smoothstep(.15,.6,n1)); c+=base*vec3(.55,.12,.06)*t*uL1C*.5*sh; // warm light scattering under the skin
      c-=base*amb*.22;                                                                                        // less flat fill, so the form reads
      float sw=.55+.45*vn(vW.xy*38.+vW.z*21.);                                                                // sweat under the lights: a tight, broken highlight
      c+=uL1C*pow(max(dot(N,H1),0.),110.)*.32*sw*sh + uL2C*pow(max(dot(N,H2),0.),70.)*.18*sw;
      c*=.52; // bare hands and necks sit at the same exposure as the face
      float rim=pow(1.-max(dot(N,Vd),0.),3.)*max(dot(N,-uL2D)*.5+.5,0.);                                      // a cool edge from the far towers
      c+=vec3(.5,.6,.85)*rim*.16; }
    if(uMode==1){ // turf shines toward the lights at a low angle, brighter on the stripes that lie away from you
      float graze=pow(1.-clamp(Vd.y,0.,1.),4.), toL=0.; vec3 fl=normalize(vec3(-Vd.x,0.,-Vd.z)); toL=.55+.45*dot(fl,normalize(vec3(uL2D.x,0.,uL2D.z))*-1.);
      c+=(1.-gDirt)*graze*(.25+.75*gFlip)*vec3(.034,.067,.033)*(.6+toL)*mix(.35,1.,sh);
      c+=gDirt*graze*vec3(.05,.03,.02)*sh; }
    if(uMode==1){ float near=1.-smoothstep(60.,170.,length(vW.xz-vec2(0.,-55.)));
      if(near>0.){ float t=towerShadow(normalize(vec3(.55,.74,.4)))+towerShadow(normalize(vec3(-.62,.7,-.36)))+towerShadow(normalize(vec3(.64,.68,-.37)));
        c*=1.-.17*t*near; } }
    if(uSurf>=1){ // the far light banks: a bright, crisp edge that lifts every player off the background
      float e3=pow(1.-clamp(dot(N,Vd),0.,1.),uSurf==3?3.6:2.8); vec3 bl=normalize(vec3(-Vd.x*.75+.35,.62,-Vd.z*.75));
      c+=vec3(.78,.88,1.15)*e3*pow(max(dot(N,bl),0.),1.3)*(uSurf==1?.42:uSurf==2?.15:.22);
      c*=mix(.84,1.,smoothstep(0.,3.2,vW.y)); // legs fall off a little, and pick up warm light from the clay
      c+=base*vec3(.16,.065,.028)*max(-N.y*.6+.4,0.)*exp(-vW.y*.45); }
    c+=base*uFx.rgb*(.45+.55*max(N.y,0.)+.5*max(dot(N,normalize(vec3(0.,.35,-1.))),0.))*(uMode==1?.55+.75*gFlip*(1.-gDirt):1.); // firework light: strongest on whatever faces the outfield sky
    float dist=length(vW-uCam); float fg=1.-exp(-pow(dist*uFogD,1.6));
    c=mix(c,uFog,fg);
    o=vec4(c*uOut,uMode==11?alpha:dc()); // the net blends by its alpha; everything else stores its distance there
  }`;
  const VS_DEPTH = `#version 300 es
  layout(location=0) in vec3 aP; uniform mat4 uModel, uLVP; void main(){ gl_Position=uLVP*uModel*vec4(aP,1.); }`;
  const FS_DEPTH = `#version 300 es
  precision mediump float; out vec4 o; void main(){ o=vec4(1.); }`;
  const VS_PTS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in float aS;
  uniform mat4 uV, uPr; uniform float uScale; out vec4 vC;
  void main(){ vec4 v=uV*vec4(aP,1.); gl_Position=uPr*v; gl_PointSize=clamp(aS*uScale/max(.5,-v.z),1.,256.); vC=aC; }`;
  const FS_PTS = `#version 300 es
  precision mediump float; in vec4 vC; uniform float uOut; out vec4 o;
  void main(){ vec2 c=gl_PointCoord*2.-1.; float d=dot(c,c); if(d>1.)discard;
    if(vC.a<-1.5){ float v=-vC.a-2., an=fract(v)*6.28318, flip=.22+floor(v)*.2; vec2 p=mat2(cos(an),sin(an),-sin(an),cos(an))*c; // a scrap of paper: turned one way, tipped another
      if(abs(p.x)>.62||abs(p.y)>flip) discard; o=vec4(vC.rgb*uOut,1.); return; }
    if(vC.a<0.){ float k=-vC.a*(1.-d)*(1.-d); o=vec4(vC.rgb*k*uOut,k); return; } // a negative alpha is dust: it hides what's behind it
    float a=exp(-d*3.5)*(1.-d*d), k=exp(-d*14.); o=vec4((vC.rgb*a+vec3(max(vC.r,max(vC.g,vC.b)))*k*.55)*vC.a*uOut,0.); }`;
  const VS_FS = `#version 300 es
  out vec2 vU; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vU=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
  // glow, the way modern games do it: the bright parts shrink through a chain of ever smaller pictures and are added back
  // on the way up, so a lamp has a tight core, a soft halo and a faint wide veil, all perfectly round
  const FS_BRIGHT = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT; uniform float uTh, uIn; uniform vec2 uD; out vec4 o;
  vec3 t(vec2 k){ vec3 c=min(texture(uT,vU+k*uD).rgb*uIn,vec3(24.)); float l=dot(c,vec3(.2126,.7152,.0722)); return c*smoothstep(uTh,uTh+1.6,l)/(1.+l*.12); }
  void main(){ o=vec4((t(vec2(-1.,-1.))+t(vec2(1.,-1.))+t(vec2(-1.,1.))+t(vec2(1.,1.)))*.25,1.); }`;
  const FS_DOWN = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT; uniform vec2 uD; out vec4 o;
  void main(){ vec3 c=texture(uT,vU).rgb*.5;
    c+=(texture(uT,vU+uD*vec2(-1.,-1.)).rgb+texture(uT,vU+uD*vec2(1.,-1.)).rgb+texture(uT,vU+uD*vec2(-1.,1.)).rgb+texture(uT,vU+uD).rgb)*.125; o=vec4(c,1.); }`;
  const FS_UP = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT; uniform vec2 uD; uniform float uK; out vec4 o;
  void main(){ vec3 c=(texture(uT,vU+uD*vec2(-1.,0.)).rgb+texture(uT,vU+uD*vec2(1.,0.)).rgb+texture(uT,vU+uD*vec2(0.,-1.)).rgb+texture(uT,vU+uD*vec2(0.,1.)).rgb)*.1667
      +(texture(uT,vU+uD*vec2(-.5,-.5)).rgb+texture(uT,vU+uD*vec2(.5,-.5)).rgb+texture(uT,vU+uD*vec2(-.5,.5)).rgb+texture(uT,vU+uD*vec2(.5,.5)).rgb)*.0833; o=vec4(c*uK,1.); }`;
  // contact shading: where surfaces meet (feet on dirt, arm on chest, seat on step) less light gets in
  const FS_AO = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT, uZ; uniform float uFine; uniform vec2 uRes; uniform vec4 uRay; out vec4 o;
  uniform vec3 uEye, uRt, uUpv, uFw, uTow[6], uAirC, uTA, uTB; uniform float uTime, uShow; uniform int uNT;
  float h(float x){return fract(sin(x*12.9898+234.7)*43758.5453);}
  float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
  // the depth picture is far finer than the distances kept in the colour picture, whose steps drew faint rings on flat walls
  vec3 at(vec2 u){ vec3 r=vec3((u*2.-1.+uRay.zw)*uRay.xy,-1.);
    if(uFine>.5){ float z=textureLod(uZ,u,0.).r*2.-1.; return r*(2.*6000.*.6/(6000.6-z*5999.4)); }
    float a=min(textureLod(uT,u,0.).a,.9995), d=60.*a/(1.-a); return normalize(vec3((u*2.-1.+uRay.zw)*uRay.xy,-1.))*d; }
  vec3 airAt(float a0){ vec3 air=vec3(0.);
    // the night air itself: light scattering off haze between the camera and whatever is behind (exact for a point lamp), and in
    // it the shafts from each bank. Things in front of a tower hide its glow, because the light is added up only as far as they are
      vec3 rd=normalize(uFw+uRt*(vU.x*2.-1.+uRay.z)*uRay.x+uUpv*(vU.y*2.-1.+uRay.w)*uRay.y);
      float far=a0>.998?1500.:min(60.*a0/(1.-a0),1500.);
      for(int i=0;i<6;i++){ if(i>=uNT) break;
        vec3 q=uEye-uTow[i]; float b=dot(rd,q), s=1./sqrt(max(dot(q,q)-b*b,90.)), g=s*(atan((far+b)*s)-atan(b*s));
        vec3 np=q-rd*b; float down=clamp(-np.y*s,0.,1.); // where the ray passes the lamp: beams fall toward the field, not up into the sky
        float an=atan(dot(np,uRt),-dot(np,uUpv)); float ray=n1(an*9.+float(i)*7.+uTime*.05)*.6+n1(an*23.-uTime*.08)*.4;
        air+=uAirC*g*(s/(s+.014))*(.3+down*(.2+1.5*ray*ray))*mix(.3,1.,smoothstep(130.,420.,far));
      }
      if(uShow>.01) for(int i=0;i<7;i++){ // a home run: searchlights in the club's colours swing up from behind the outfield
        float f=float(i)-3., t=uTime*.9+float(i)*1.7; vec3 w=uEye-vec3(f*95.,70.,-560.+abs(f)*34.), bd=normalize(vec3(-f*.10+.42*sin(t),1.,.12*sin(t*.7)));
        float k=dot(rd,bd), dd=dot(rd,w), ee=dot(bd,w), den=max(1.-k*k,.004), tr=(k*ee-dd)/den, tb=(ee-k*dd)/den;
        if(tb>0.&&tr>0.&&tr<far){ float rad=5.+tb*.055, ds=length(w+rd*tr-bd*tb), e=ds/rad;
          air+=mix(uTA,uTB,mod(float(i),2.))*uShow*(exp(-e*e)*.34+exp(-e*e*9.)*.3)/(1.+tb*.0032); } }
    return air; }
  void main(){
    float a0=textureLod(uT,vU,0.).a; vec3 air=airAt(a0); if(a0>.77){ o=vec4(air,1.); return; } // beyond about 200 ft (where distances are too coarse and drew faint rings on flat walls) corners have nothing to gain
    vec2 px=1./uRes; vec3 p=at(vU); float d=length(p);
    vec2 sp=px*3.; // distances come in small steps, so a slope read from the very next pixel drew faint rings on floors and dirt: read it three pixels out
    vec3 r=at(vU+vec2(sp.x,0.))-p, l=p-at(vU-vec2(sp.x,0.)), u=at(vU+vec2(0.,sp.y))-p, b=p-at(vU-vec2(0.,sp.y));
    vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(b.z)?u:b));
    float R=clamp(d*.045,.55,7.), bias=.03+d*d*.000022, sr=R/(d*uRay.y*2.); // how big that is on screen
    float rot=6.28318*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))), occ=0.;
    for(int i=0;i<9;i++){ float f=(float(i)+.5)/9., t=float(i)*2.39996+rot; vec2 k=vec2(cos(t),sin(t))*sqrt(f)*sr; k.x*=uRes.y/uRes.x;
      vec3 v=at(vU+k)-p; float vv=dot(v,v); occ+=max(dot(v,n)-bias,0.)/(vv+.12*R*R)*smoothstep(R*R*2.6,R*R*.5,vv); }
    o=vec4(air,mix(clamp(1.-occ*R*.17,0.,1.),1.,smoothstep(.62,.77,a0))); }`;
  const FS_SOFT = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT; uniform vec2 uD; out vec4 o;
  void main(){ vec4 s=texture(uT,vU+uD*vec2(-.9,.45))+texture(uT,vU+uD*vec2(.45,.9))+texture(uT,vU+uD*vec2(.9,-.45))+texture(uT,vU+uD*vec2(-.45,-.9)); o=s*.25; }`;
  const FS_COMP = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT, uB1, uAO; uniform float uIn, uExp, uFlash, uBars, uTime, uSat, uFade, uDof, uFocus, uAir, uShow, uGrain; uniform vec2 uRes; out vec4 o;
  uniform vec3 uEye, uRt, uUpv, uFw, uTow[6], uAirC, uTA, uTB; uniform vec4 uRay; uniform int uNT; uniform mat4 uPVP; uniform vec2 uMB;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  // when the camera swings to follow a play, what lies beyond the players streaks a little, as it does through a real shutter.
  // The players stay sharp. uMB.x: how much (0 = off); uMB.y: how far off the nearest player is
  vec2 streak(float a){ if(uMB.x<=0.) return vec2(0.); float d=60.*min(a,.9985)/(1.-min(a,.9985));
    vec3 rd=normalize(uFw+uRt*(vU.x*2.-1.+uRay.z)*uRay.x+uUpv*(vU.y*2.-1.+uRay.w)*uRay.y); vec4 p=uPVP*vec4(uEye+rd*d,1.); if(p.w<1.) return vec2(0.);
    vec2 v=(vU-(p.xy/p.w*.5+.5))*uMB.x*smoothstep(uMB.y*1.3,uMB.y*2.1,d); float l=length(v); return l>.02?v*(.02/l):v; }
  // a filmic curve that keeps strong colours strong: bright reds and blues roll off without turning to white paste
  vec3 film(vec3 x){ vec3 a=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
    float l=max(x.r,max(x.g,x.b)), m=clamp((l*(2.51*l+.03))/(l*(2.43*l+.59)+.14),0.,1.); return mix(a,x/max(l,1e-4)*m,.35*(1.-smoothstep(1.2,5.,l))); }
  void main(){
    vec4 s0=texture(uT,vU), near_=texture(uAO,vU); vec3 c=s0.rgb*uIn; vec2 mv=streak(s0.a);
    if(uDof>.01){ // focus blur: only what lies behind the focus distance softens, and sharp things in front never smear onto it
      float coc=uDof*clamp((s0.a-uFocus)/.22,0.,1.);
      if(coc>.02){ float r=coc*7.*uRes.y/900.; vec3 acc=c; float wsum=1.; float rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; // an even dither, not random specks
        for(int i=0;i<14;i++){ float fi=float(i), a=fi*2.39996+rot, rr=r*sqrt((fi+.5)/14.); vec2 uv=vU+vec2(cos(a),sin(a))*rr/uRes+mv*(fi*.071-.46);
          vec4 t=texture(uT,uv); float w=smoothstep(uFocus-.02,uFocus+.03,t.a); acc+=t.rgb*uIn*w; wsum+=w; }
        c=acc/wsum; } }
    else if(length(mv*uRes)>1.2){ vec3 acc=c; float ws=1., j=h(vU*uRes)-.5; for(int i=0;i<9;i++){ vec4 t=texture(uT,vU+mv*((float(i)+.5+j)/9.-.5)); float w=step(s0.a*.9,t.a); acc+=t.rgb*uIn*w; ws+=w; } c=acc/ws; }
    else { vec2 k=1./uRes; vec3 q=(texture(uT,vU+vec2(k.x,0.)).rgb+texture(uT,vU-vec2(k.x,0.)).rgb+texture(uT,vU+vec2(0.,k.y)).rgb+texture(uT,vU-vec2(0.,k.y)).rgb)*.25*uIn;
      vec3 e=(c-q)*.45; c=max(c+clamp(e,-.12*c-.004,.12*c+.004),0.); } // a light crispening, capped so edges never ring
    float lum=dot(c,vec3(.2126,.7152,.0722));
    float ao=near_.a; c*=mix(mix(vec3(ao),vec3(1.),vec3(.12,.06,.0)),vec3(1.),smoothstep(1.4,3.2,lum));
    c*=1.-uShow*(1.-smoothstep(.7,1.6,lum))*(s0.a>.95?.5:.16); // house lights down for a home run show
    c+=near_.rgb+texture(uB1,vU).rgb;
    if(uAir>0.) for(int i=0;i<6;i++){ if(i>=uNT) break; // the fine blue streak a broadcast lens draws through a bank of lights, only while the bank itself is in view
      vec3 q=uTow[i]-uEye; float z=dot(q,uFw); if(z<1.) continue;
      vec2 p=(vec2(dot(q,uRt),dot(q,uUpv))/(z*uRay.xy)-uRay.zw+1.)*.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) continue;
      float on=smoothstep(.8,2.5,dot(texture(uB1,p).rgb,vec3(.333))); vec2 e=abs(vU-p)*vec2(uRes.x/uRes.y,1.);
      c+=on*(vec3(.22,.36,.8)*exp(-e.y*260.)*exp(-e.x*3.4)*.55+vec3(.5,.55,.7)*exp(-e.y*700.)*exp(-e.x*6.)*.5); }
    c*=uExp;
    // grade: cool, deep shadows against warm, bright light
    lum=dot(c,vec3(.2126,.7152,.0722)); c*=mix(vec3(.77,.942,1.19),vec3(1.025,1.,.98),smoothstep(.0,.42,lum));
    c=film(c);
    c=pow(c,vec3(1./2.2));
    c=mix(c,c*c*(3.-2.*c),.34); // contrast
    float l=dot(c,vec3(.2126,.7152,.0722)), sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); c=max(mix(vec3(l),c,uSat+.13*(1.-sat)),0.); // muted colours gain most, strong ones stay put
    vec2 d=vU-.5; c*=1.-dot(d,d)*.43;
    c+=(h(vU*uRes+fract(uTime)*91.)-.5)*.011*uGrain;
    c=mix(c,vec3(1.),uFlash);
    c*=1.-uFade;
    float bar=uBars*.11; if(vU.y<bar||vU.y>1.-bar) c=vec3(0.);
    o=vec4(c,uGrain>.5?1.:sqrt(dot(clamp(c,0.,1.),vec3(.299,.587,.114))));
  }`;
  // The last pass, on the finished picture. Edges against a lamp or a lit board are many times brighter than white, so the
  // first smoothing (done before the brightness curve) can't soften them: they come out as stair steps. This finds those steps and blends along
  // them, leaves flat areas alone, then lays the film grain on top so smooth skies never show bands.
  const FS_FXAA = `#version 300 es
  precision highp float; in vec2 vU; uniform sampler2D uT; uniform vec2 uD; uniform float uTime; out vec4 o;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
    vec4 m=texture(uT,vU); vec3 c=m.rgb;
    float a=textureOffset(uT,vU,ivec2(-1,1)).a, b=textureOffset(uT,vU,ivec2(1,1)).a, d=textureOffset(uT,vU,ivec2(-1,-1)).a, e=textureOffset(uT,vU,ivec2(1,-1)).a;
    float hi=max(m.a,max(max(a,b),max(d,e))), lo=min(m.a,min(min(a,b),min(d,e)));
    if(hi-lo>max(.055,hi*.14)){
      vec2 g=vec2((d+e)-(a+b),(a+d)-(b+e)); float q=max((a+b+d+e)*.03125,.0078);
      g=clamp(g/(min(abs(g.x),abs(g.y))+q),-6.,6.)*uD;
      vec3 A=.5*(texture(uT,vU-g*.1667).rgb+texture(uT,vU+g*.1667).rgb);
      vec4 p=texture(uT,vU-g*.5), r=texture(uT,vU+g*.5); vec3 B=A*.5+.25*(p.rgb+r.rgb); float l=.5*sqrt(dot(A,vec3(.299,.587,.114)))+.25*(p.a+r.a);
      c=l<lo||l>hi?A:B; }
    c+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.011;
    o=vec4(c,1.);
  }`;

  function compile(gl, vs, fs) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const p = gl.createProgram(), parts = [sh(gl.VERTEX_SHADER, vs), sh(gl.FRAGMENT_SHADER, fs)]; for (const x of parts) gl.attachShader(p, x); gl.linkProgram(p);
    // asking for the result makes the browser stop and wait, so ask only once every program has been handed over: they build side by side
    p.ready = () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(parts.map((x) => gl.getShaderInfoLog(x)).join("") + gl.getProgramInfoLog(p)); return p; };
    const cache = {};
    p.u = (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n)));
    return p;
  }

  // Some phones answer "is this point in shadow?" wrongly, which left the whole infield dark. Ask once with a known answer.
  function shadowsWork(gl, tex, fb) {
    try {
      const vs = `#version 300 es
      void main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.); }`, fs = `#version 300 es
      precision highp float; precision highp sampler2DShadow; uniform sampler2DShadow uShadow; out vec4 o; void main(){ o=vec4(texture(uShadow,vec3(.5,.5,.5))); }`;
      const q = compile(gl, vs, fs).ready(), t = gl.createTexture(), out = gl.createFramebuffer(), px = new Uint8Array(4), ok = [];
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.disable(gl.DEPTH_TEST);
      for (const d of [1, 0]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.clearDepth(d); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.viewport(0, 0, 1, 1); gl.useProgram(q); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(q.u("uShadow"), 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ok.push(d ? px[0] > 200 : px[0] < 50);
      }
      gl.clearDepth(1); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteTexture(t); gl.deleteFramebuffer(out); gl.deleteVertexArray(vao); gl.deleteProgram(q);
      return ok[0] && ok[1];
    } catch { gl.clearDepth(1); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return true; }
  }

  /* ---------- renderer ---------- */
  function Renderer(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl; this.cv = canvas;
    this.hdr = !!gl.getExtension("EXT_color_buffer_float");
    this.out = this.hdr ? 1 : 0.5; // without float buffers the scene is stored at half brightness and doubled later
    this.depth = compile(gl, VS_DEPTH, FS_DEPTH);
    this.pts = compile(gl, VS_PTS, FS_PTS);
    this.bright = compile(gl, VS_FS, FS_BRIGHT);
    this.down = compile(gl, VS_FS, FS_DOWN); this.up = compile(gl, VS_FS, FS_UP);
    this.aoP = compile(gl, VS_FS, FS_AO); this.soft = compile(gl, VS_FS, FS_SOFT);
    this.comp = compile(gl, VS_FS, FS_COMP);
    this.fxaa = compile(gl, VS_FS, FS_FXAA);
    const af = gl.getExtension("EXT_texture_filter_anisotropic"); this.aniso = af ? [af.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT))] : null;
    this.fsVao = gl.createVertexArray();
    this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
    this.shadowSize = 2048;
    const nearMap = this.makeShadow(); this.shadowTexN = nearMap.t; this.shadowFbN = nearMap.fb;
    const farMap = this.makeShadow(); this.shadowTex = farMap.t; this.shadowFb = farMap.fb;
    this.shadowByHand = /[?&]handshadow\b/.test(location.search) || !shadowsWork(gl, this.shadowTex, this.shadowFb);
    if (this.shadowByHand) {
      for (const x of [this.shadowTex, this.shadowTexN]) { gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.NONE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
    }
    this.lit = compile(gl, VS_LIT, FS_LIT.replace("#version 300 es\n", "#version 300 es\n" + (this.shadowByHand ? "#define SHADOW_BY_HAND\n#define SHADOW_T highp sampler2D\n" : "#define SHADOW_T highp sampler2DShadow\n")));
    for (const q of [this.depth, this.pts, this.bright, this.down, this.up, this.aoP, this.soft, this.comp, this.fxaa, this.lit]) q.ready();
    this.ptsBuf = gl.createBuffer(); this.ptsVao = gl.createVertexArray();
    gl.bindVertexArray(this.ptsVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptsBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    this.W = 0; this.H = 0; this.scale = 1;
    this.post = { exp: 1.05, flash: 0, bars: 0, sat: 1.08, fade: 1 };
  }
  const RP = Renderer.prototype;
  // the ball a shape fits inside: center and radius, in the shape's own space
  function boundOf(p) {
    let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], r2 = 0;
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; }
    const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    for (let i = 0; i < p.length; i += 3) { const x = p[i] - c[0], y = p[i + 1] - c[1], z = p[i + 2] - c[2]; r2 = Math.max(r2, x * x + y * y + z * z); }
    return [c[0], c[1], c[2], Math.sqrt(r2) * 1.02 + 0.05];
  }
  // the edges of what a camera (or a lamp's shadow picture) can see, as five or four planes; and whether a shape is wholly outside one
  const planes = new Float32Array(20);
  function setPlanes(m, n) { // left, right, bottom, top, and (n = 5) near
    for (let i = 0; i < n; i++) { const k = i >> 1, s = i & 1 ? -1 : 1, o = i * 4; let L = 0;
      for (let j = 0; j < 4; j++) { planes[o + j] = m[3 + j * 4] + s * m[k + j * 4]; if (j < 3) L += planes[o + j] * planes[o + j]; }
      L = Math.sqrt(L) || 1; for (let j = 0; j < 4; j++) planes[o + j] /= L; }
  }
  function outside(it, n) {
    const b = it.mesh.bound; if (!b) return false; // a body reshaped every frame: always drawn (players are culled as a whole in world.js)
    const m = it.model, x = m[0] * b[0] + m[4] * b[1] + m[8] * b[2] + m[12], y = m[1] * b[0] + m[5] * b[1] + m[9] * b[2] + m[13], z = m[2] * b[0] + m[6] * b[1] + m[10] * b[2] + m[14];
    const R = b[3] * Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2] + m[4] * m[4] + m[5] * m[5] + m[6] * m[6] + m[8] * m[8] + m[9] * m[9] + m[10] * m[10]); // never too small, whatever the stretch or slant
    for (let i = 0; i < n * 4; i += 4) if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -R) return true;
    return false;
  }
  RP.mesh = function (g) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const buffers = [];
    const buf = (data, loc, size) => { const b = gl.createBuffer(); buffers.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
    buf(g.p, 0, 3); buf(g.n, 1, 3); buf(g.u, 2, 2); buf(g.c, 3, 3);
    const big = g.p.length / 3 > 65535, ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(g.i) : new Uint16Array(g.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const src = this.keepSrc && { p: new Float32Array(g.p), i: big ? new Uint32Array(g.i) : new Uint16Array(g.i) }; // the ballpark's own shapes, so a home run can land on them
    return { src, vao, bound: boundOf(g.p), dispose() { gl.deleteVertexArray(vao); for (const b of buffers) gl.deleteBuffer(b); gl.deleteBuffer(ib); }, n: g.i.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
  };
  // a mesh whose positions, normals and shading are rewritten every frame (the players' bodies)
  RP.dynMesh = function (nv, u, idx) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const mk = (data, loc, size, usage) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); return b; };
    const bp = mk(new Float32Array(nv * 3), 0, 3, gl.DYNAMIC_DRAW), bn = mk(new Float32Array(nv * 3), 1, 3, gl.DYNAMIC_DRAW);
    mk(u, 2, 2, gl.STATIC_DRAW); const bc = mk(new Float32Array(nv * 3).fill(1), 3, 3, gl.DYNAMIC_DRAW);
    const big = nv > 65535, ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: idx.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, bp, bn, bc };
  };
  RP.updateMesh = function (m, p, n, c) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.bp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.bn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, n);
    if (c) { gl.bindBuffer(gl.ARRAY_BUFFER, m.bc); gl.bufferSubData(gl.ARRAY_BUFFER, 0, c); }
  };
  RP.texture = function (src, mip) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, ...this.aniso); } // lettering stays sharp on a sleeve or a wall seen at a slant
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    t.mip = mip; return t;
  };
  RP.updateTexture = function (t, src) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (t.mip) gl.generateMipmap(gl.TEXTURE_2D);
  };
  RP.makeShadow = function () {
    const gl = this.gl, s = this.shadowSize, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, s, s);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, fb };
  };
  function colorTarget(gl, w, h, fmt) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, fb, w, h };
  }
  RP.copyDepth = function (W, H) {
    const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.zFb);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST); return this.fineZ ? 0 : gl.getError(); // checked once, the first time
  };
  RP.resize = function (cssW, cssH, quality) {
    const gl = this.gl, dpr = Math.min(root.devicePixelRatio || 1, quality || 2);
    let W = Math.max(2, Math.round(cssW * dpr)), H = Math.max(2, Math.round(cssH * dpr));
    const cap = 2.6e6; if (W * H > cap) { const k = Math.sqrt(cap / (W * H)); W = Math.round(W * k); H = Math.round(H * k); }
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.cv.width = W; this.cv.height = H;
    const fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
    // drop old targets
    if (this.sceneZ) { gl.deleteTexture(this.sceneZ); gl.deleteFramebuffer(this.zFb); this.sceneZ = null; }
    for (const k of [this.sceneT, this.ldr, this.ao1, this.ao2, ...(this.glow || [])]) if (k) { gl.deleteTexture(k.t); gl.deleteFramebuffer(k.fb); }
    if (this.msColor) { gl.deleteRenderbuffer(this.msColor); gl.deleteRenderbuffer(this.msDepth); gl.deleteFramebuffer(this.msFb); }
    this.msFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFb);
    this.msColor = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msColor);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, fmt, W, H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msColor);
    this.msDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, W, H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msDepth);
    this.sceneT = colorTarget(gl, W, H, fmt); this.ldr = colorTarget(gl, W, H, gl.RGBA8);
    if (this.hdr && this.fineZ !== false) { // true depths for the contact shading. A graphics chip that can't copy them keeps the coarser ones
      while (gl.getError()) if (gl.isContextLost()) break;
      this.sceneZ = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sceneZ); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, W, H);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      this.zFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.zFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sceneZ, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      this.fineZ = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && !this.copyDepth(W, H);
      if (!this.fineZ) { gl.deleteTexture(this.sceneZ); gl.deleteFramebuffer(this.zFb); this.sceneZ = null; }
    }
    const at = (k) => [Math.max(2, W >> k), Math.max(2, H >> k)], small = this.hdr ? gl.R11F_G11F_B10F : gl.RGBA8;
    this.glow = []; for (let k = 1; k <= 6 && (H >> k) > 6; k++) this.glow.push(colorTarget(gl, ...at(k), small));
    this.ao1 = colorTarget(gl, ...at(1), fmt); this.ao2 = colorTarget(gl, ...at(1), fmt);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  /* scene: { items: [{mesh, mat, model, nm, shadow, hidden}], sky: item, cam: {eye, at, fov, up},
              light: {dir, col, dir2, col2, sky, gnd, fog, fogD, shadowBox: {center, ext}}, pts: Float32Array, nPts, time, excite, teamA, teamB } */
  RP.render = function (S) {
    const gl = this.gl, W = this.W, H = this.H, L = S.light;
    // camera
    const up = S.cam.up || [0, 1, 0];
    const view = M.lookAt(S.cam.eye, S.cam.at, up), proj = M.persp((S.cam.fov * Math.PI) / 180, W / H, 0.6, 6000);
    if (S.cam.shift) { proj[8] -= S.cam.shift[0]; proj[9] -= S.cam.shift[1]; } // off-centre framing (UI panels cover part of the canvas)
    const vp = M.mul(proj, view);
    // light camera (orthographic, aimed along the key light at the infield)
    let c = L.shadowBox.center, e = L.shadowBox.ext;
    if (S.eco && S.nearest != null && S.nearest < 70) { // power saving has only this one picture: when the play is out on the grass, take it there
      const f = V.sub(S.cam.at, S.cam.eye), l = Math.hypot(f[0], f[2]) || 1, d = S.nearest * Math.min(1, l / V.len(f)), q = [S.cam.eye[0] + f[0] / l * d, 0, S.cam.eye[2] + f[2] / l * d];
      if (Math.hypot(q[0] - c[0], q[2] - c[2]) > e) { const step = 10; c = [Math.round(q[0] / step) * step, 0, Math.round(q[2] / step) * step]; e = 48; }
    }
    const leye = V.sub(c, V.mul(L.dir, 400));
    const lview = M.lookAt(leye, c, Math.abs(L.dir[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
    const lvp = M.mul(M.ortho(-e, e, -e, e, 10, 900), lview);

    // the fine shadow picture: a small square of ground in front of the camera, starting at the nearest player. It moves in whole
    // dots and changes size in steps, so shadow edges never crawl
    let near = 0, lvn = lvp, nc = null;
    if (!S.eco && S.nearest != null && S.nearest < 90) {
      near = 17 * Math.pow(2, Math.max(0, Math.ceil(Math.log2(Math.max(1, (S.nearest * 0.62) / 17)) * 2)) / 2);
      const f = V.sub(S.cam.at, S.cam.eye), fl = Math.hypot(f[0], f[2]) || 1, d = Math.min(S.nearest, 90) * Math.min(1, fl / V.len(f)) + near * 0.42;
      nc = [S.cam.eye[0] + (f[0] / fl) * d, 2, S.cam.eye[2] + (f[2] / fl) * d];
      const z = V.norm(V.mul(L.dir, -1)), sx = V.norm(V.cross([0, 1, 0], z)), sy = V.cross(z, sx), dot = (2 * near) / this.shadowSize, snap = (a) => Math.round(V.dot(nc, a) / dot) * dot - V.dot(nc, a);
      nc = V.add(nc, V.add(V.mul(sx, snap(sx)), V.mul(sy, snap(sy))));
      const ne = V.sub(nc, V.mul(L.dir, 400)); lvn = M.mul(M.ortho(-near, near, -near, near, 10, 900), M.lookAt(ne, nc, [0, 1, 0]));
    }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    // 1. shadow maps
    gl.useProgram(this.depth); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    for (const fine of near ? [false, true] : [false]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fine ? this.shadowFbN : this.shadowFb); gl.clear(gl.DEPTH_BUFFER_BIT);
      setPlanes(fine ? lvn : lvp, 4); gl.uniformMatrix4fv(this.depth.u("uLVP"), false, fine ? lvn : lvp); gl.polygonOffset(fine ? 2.5 : 2, 4);
      for (const it of S.items) {
        if (it.hidden || it.culled || !it.shadow) continue;
        if (fine && it.who && Math.hypot(it.who.pos[0] - nc[0], it.who.pos[2] - nc[2]) > near * 1.5 + 9) continue; // too far off to throw anything into this square
        if (!fine && it.who && Math.hypot(it.who.pos[0] - c[0], it.who.pos[2] - c[2]) > e * 1.45) continue; // an outfielder is outside the wide picture
        if (outside(it, 4)) continue; // nothing of it falls in this picture
        const mesh = fine ? it.mesh : it.mesh.lo || it.mesh; // the wide one never needs the fine detail
        gl.uniformMatrix4fv(this.depth.u("uModel"), false, it.model);
        gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.n, mesh.type, 0);
      }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 2. scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFb); gl.viewport(0, 0, W, H);
    gl.clearColor(L.fog[0] * this.out, L.fog[1] * this.out, L.fog[2] * this.out, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (this.drawCrowd) this.drawCrowd(S, vp);
    const p = this.lit; gl.useProgram(p);
    gl.uniformMatrix4fv(p.u("uVP"), false, vp); gl.uniformMatrix4fv(p.u("uLVP"), false, lvp);
    gl.uniform3fv(p.u("uCam"), S.cam.eye);
    gl.uniform3fv(p.u("uL1D"), L.dir); gl.uniform3fv(p.u("uL1C"), L.col); gl.uniform3fv(p.u("uL2D"), L.dir2); gl.uniform3fv(p.u("uL2C"), L.col2);
    gl.uniform3fv(p.u("uHorizon"), L.horizon); gl.uniform3fv(p.u("uSky"), L.sky); gl.uniform3fv(p.u("uGnd"), L.gnd); gl.uniform3fv(p.u("uFog"), L.fog); gl.uniform1f(p.u("uFogD"), L.fogD);
    gl.uniform1fv(p.u("uWall"), S.wall || [0, 0, 0, 0, 0]); gl.uniform3fv(p.u("uFoul"), S.foul || [0, 0, 0]);
    gl.uniform1f(p.u("uDay"), L.day || 0); gl.uniform4fv(p.u("uEve"), L.eve || [0, 0, 1, 0]);
    gl.uniform1f(p.u("uWeather"),S.weather ?? (.5+.5*Math.sin(S.time*.033+L.horizon[0]*17)));
    gl.uniform1f(p.u("uEco"),S.eco?1:0); if (S.fans && S.fans.on) gl.uniform2f(p.u("uFan"), S.fans.size, S.fans.from); else gl.uniform2f(p.u("uFan"), 0, 1e9); gl.uniform4f(p.u("uFx"), ...(S.fx || [0, 0, 0]), 0);
    gl.uniform1f(p.u("uMow"), S.mow || 0); gl.uniform1f(p.u("uWear"), S.fieldWear || 0); gl.uniform1f(p.u("uAttendance"), S.attendance ?? 1);
    gl.uniform1f(p.u("uTime"), S.time); gl.uniform1f(p.u("uOut"), this.out); gl.uniform1f(p.u("uExcite"), S.excite || 0);
    gl.uniform3fv(p.u("uTA"), S.teamA); gl.uniform3fv(p.u("uTB"), S.teamB); gl.uniform3fv(p.u("uTC"), S.teamC || S.teamA);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(p.u("uShadow"), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowTexN); gl.uniform1i(p.u("uShadowN"), 2); gl.uniformMatrix4fv(p.u("uLVN"), false, lvn); gl.uniform1f(p.u("uNear"), near); gl.uniform1i(p.u("uTaps"), S.taps || 12);
    gl.uniform1i(p.u("uTex"), 0);
    // Let opaque geometry reject covered sky fragments before running the cloud shader.
    let sky = S.sky;
    let lastMat = null, ghost = false; const fading = [];
    const draw = (it) => {
      const m = it.mat;
      if (m !== lastMat) {
        gl.uniform3fv(p.u("uColor"), m.col || [1, 1, 1]); gl.uniform3fv(p.u("uEmis"), m.emis || [0, 0, 0]);
        gl.uniform1f(p.u("uSpec"), m.spec == null ? 0.25 : m.spec); gl.uniform1f(p.u("uShin"), m.shin || 32);
        gl.uniform1i(p.u("uMode"), m.mode || 0); gl.uniform1i(p.u("uUnlit"), m.unlit ? 1 : 0); gl.uniform1i(p.u("uSurf"), m.surf || 0);
        gl.uniform4fv(p.u("uP"), m.p || [0, 0, 0, 0]); gl.uniform4fv(p.u("uP2"), m.p2 || [0, 0, 0, 0]);
        gl.uniform1f(p.u("uAlphaTest"), m.alphaTest || 0);
        if (m.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.uniform1i(p.u("uUseTex"), m.mode === 6 ? 0 : 1); }
        else gl.uniform1i(p.u("uUseTex"), 0);
        if (m.cull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
        if (m.noDepth || m.blend) gl.depthMask(false); else gl.depthMask(true);
        if (m.blend) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); } else if (ghost) gl.enable(gl.BLEND); else gl.disable(gl.BLEND); // alpha keeps the distance behind // see-through (the backstop net)
        lastMat = m;
      }
      gl.uniformMatrix4fv(p.u("uModel"), false, it.model);
      gl.uniformMatrix3fv(p.u("uNM"), false, it.nm || (it.nm = M.normal(it.model)));
      if (it.flip == null || it.flipFor !== it.model) { const m = it.model; it.flipFor = m; it.flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0 ? -1 : 1; }
      gl.frontFace(it.flip < 0 ? gl.CW : gl.CCW);
      gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.n, it.mesh.type, 0);
    };
    // a player part-way through a fade: his nearest surface is found first, then laid over the finished picture as one
    // see-through figure, so nothing inside him shows
    const drawFading = () => {
      if (!fading.length) return;
      gl.colorMask(false, false, false, false); for (const it of fading) draw(it);
      gl.colorMask(true, true, true, true); ghost = true; lastMat = null;
      for (const it of fading) { const k = 1 - it.diss; gl.blendColor(0, 0, 0, k); gl.blendFuncSeparate(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, k > 0.5 ? gl.ONE : gl.ZERO, k > 0.5 ? gl.ZERO : gl.ONE); draw(it); } // alpha is a distance: it's taken whole from whichever shows more
      gl.disable(gl.BLEND); ghost = false; fading.length = 0; lastMat = null;
    };
    setPlanes(vp, 5);
    for (const it of S.items) {
      if (it.hidden || it.culled || outside(it, 5)) continue;
      if (it.mat.blend) { if (sky) {draw(sky);sky=null;} drawFading(); } // the net hangs in front of everyone
      if (it.diss > 0) fading.push(it); else draw(it);
    }
    if (sky) draw(sky);
    drawFading();
    gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    // 3. additive sprites
    if (S.nPts) {
      gl.useProgram(this.pts); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); // glows add light (alpha 0); dust covers
      gl.uniformMatrix4fv(this.pts.u("uV"), false, view); gl.uniformMatrix4fv(this.pts.u("uPr"), false, proj);
      gl.uniform1f(this.pts.u("uScale"), (H * 0.5) / Math.tan((S.cam.fov * Math.PI) / 360)); gl.uniform1f(this.pts.u("uOut"), this.out);
      gl.bindVertexArray(this.ptsVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptsBuf);
      gl.bufferData(gl.ARRAY_BUFFER, S.pts.subarray(0, S.nPts * 8), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, S.nPts);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    // 4. resolve MSAA
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneT.fb);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (this.sceneZ && !S.eco) this.copyDepth(W, H);
    // 5. bloom
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.fsVao);
    const pass = (prog, target, tex, set) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
      gl.viewport(0, 0, target ? target.w : W, target ? target.h : H);
      gl.useProgram(prog); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(prog.u("uT"), 0);
      if (set) set(prog); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const inv = 1 / this.out, G = this.glow, px = (q, t, k) => gl.uniform2f(q.u("uD"), (k || 1) / t.w, (k || 1) / t.h);
    pass(this.bright, G[0], this.sceneT.t, (q) => { gl.uniform1f(q.u("uTh"), 1.7); gl.uniform1f(q.u("uIn"), inv); gl.uniform2f(q.u("uD"), 0.5 / W, 0.5 / H); }); // only lamps, boards and flashes glow: lit uniforms keep their shading
    for (let k = 1; k < G.length; k++) pass(this.down, G[k], G[k - 1].t, (q) => px(q, G[k - 1]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let k = G.length - 1; k > 0; k--) pass(this.up, G[k - 1], G[k].t, (q) => { px(q, G[k]); gl.uniform1f(q.u("uK"), 0.72); });
    gl.disable(gl.BLEND);
    // 6. contact shading, from the distances kept beside the picture (skipped in battery saver)
    const ty = Math.tan((S.cam.fov * Math.PI) / 360), sh = S.cam.shift || [0, 0], ray = (q) => gl.uniform4f(q.u("uRay"), (ty * W) / H, ty, -sh[0], -sh[1]);
    const deep = this.hdr && !S.eco;
    const P = this.post, tw = (S.towers || []).slice(0, 6), fw = V.norm(V.sub(S.cam.at, S.cam.eye)), rt = V.norm(V.cross(fw, up)), uv = V.cross(rt, fw);
    const lamps = (q) => { gl.uniform3fv(q.u("uEye"), S.cam.eye); gl.uniform3fv(q.u("uRt"), rt); gl.uniform3fv(q.u("uUpv"), uv); gl.uniform3fv(q.u("uFw"), fw); ray(q);
      gl.uniform1i(q.u("uNT"), tw.length); if (tw.length) gl.uniform3fv(q.u("uTow"), tw.flat()); gl.uniform1f(q.u("uTime"), S.time); gl.uniform1f(q.u("uShow"), S.show || 0); };
    if (deep) {
      pass(this.aoP, this.ao1, this.sceneT.t, (q) => { gl.uniform2f(q.u("uRes"), this.ao1.w, this.ao1.h); lamps(q);
        gl.uniform1f(q.u("uFine"), this.sceneZ ? 1 : 0); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.sceneZ || this.sceneT.t); gl.uniform1i(q.u("uZ"), 4); gl.activeTexture(gl.TEXTURE0);
        gl.uniform3fv(q.u("uAirC"), L.air || [1.75, 1.72, 1.7]); gl.uniform3fv(q.u("uTA"), S.showA || S.teamA); gl.uniform3fv(q.u("uTB"), S.showB || S.teamB); });
      pass(this.soft, this.ao2, this.ao1.t, (q) => px(q, this.ao1));
    } else { gl.bindFramebuffer(gl.FRAMEBUFFER, this.ao2.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    pass(this.comp, S.eco ? null : this.ldr, this.sceneT.t, (q) => { gl.uniform1f(q.u("uGrain"), S.eco ? 1 : 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G[0].t); gl.uniform1i(q.u("uB1"), 1);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.ao2.t); gl.uniform1i(q.u("uAO"), 3);
      lamps(q); gl.uniform1f(q.u("uAir"), deep ? 1 : 0);
      gl.uniform1f(q.u("uIn"), inv); gl.uniform1f(q.u("uExp"), P.exp); gl.uniform1f(q.u("uFlash"), P.flash); gl.uniform1f(q.u("uBars"), P.bars);
      const cut = !this.prevVP || V.len(V.sub(S.cam.eye, this.prevEye)) > 7 || V.dot(fw, this.prevFw) < 0.97; // a new shot, not a move
      gl.uniformMatrix4fv(q.u("uPVP"), false, cut ? vp : this.prevVP); gl.uniform2f(q.u("uMB"), S.eco || S.still || cut ? 0 : 0.6, S.nearest == null ? 40 : S.nearest);
      this.prevVP = vp; this.prevEye = S.cam.eye.slice(); this.prevFw = fw;
      gl.uniform1f(q.u("uDof"), P.dof || 0); gl.uniform1f(q.u("uFocus"), (P.focus || 400) / ((P.focus || 400) + 60));
      gl.uniform1f(q.u("uTime"), S.time); gl.uniform1f(q.u("uSat"), P.sat); gl.uniform1f(q.u("uFade"), P.fade); gl.uniform2f(q.u("uRes"), W, H);
    });
    if (!S.eco) pass(this.fxaa, null, this.ldr.t, (q) => { gl.uniform2f(q.u("uD"), 1 / W, 1 / H); gl.uniform1f(q.u("uTime"), S.time); });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
    return { vp, view, proj };
  };

  root.DGL = { NOISE, compile, V, M, segment, G, box, lathe, sphere, cyl, quad, plane, xform, merge, tint, Renderer };
})(self);
