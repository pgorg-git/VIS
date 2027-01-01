import{H as ee,L as p,s as te,g as ae,h as se}from"./main-BlhSslii.js";import"./styles-DQ-g-eiO.js";const ie=1e3,re=2.27;function ne(){return{size:[1,1],unit:1,devicePx:1,blurShift:0,center:[0,0],half:[1,1],radius:1,bevel:1,refract:0,mag:0,disp:0,blurC:.35,blurE:2.2,frost:0,rim:.55,caustic:.08,inner:.1,topRefl:.3,shOp:.12,shSoft:34,shOff:22,stretch:[1,1],shift:[0,0],frostCenter:[.98,.98,.99],frostEdge:[.89,.89,.91],surface:[.87,.87,.89],lensOn:1,lightDir:[0,-1],lightMix:0,light:[0,0,1,0],fgHide:0}}const oe=new Float32Array([-1,1,0,1,-1,-1,0,0,1,1,1,1,-1,-1,0,0,1,-1,1,0,1,1,1,1]),le=`#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,ue=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

layout( std140 ) uniform Lens {
  vec2 uSize;
  float uUnit;
  vec2 uCenter;
  vec2 uStretch;
  vec2 uHalf;
  float uRadius;
  float uBevel;
  float uRefract;
  vec2 uShift;
  float uMag;
  float uDisp;
  float uBlurC;
  float uBlurE;
  float uBlurShift;
  vec3 uSurface;
  float uTopRefl;
  vec3 uFrostCenter;
  vec3 uFrostEdge;
  float uFrost;
  float uInner;
  vec2 uLightDir;
  float uLightMix;
  float uDevicePx;
  float uRim;
  float uCaustic;
  vec4 uLight;
  float uLensOn;
  float uFgHide;
  float uShSoft;
  float uShOff;
  float uShOp;
};
uniform sampler2D uBack;
uniform sampler2D uFront;

in vec2 vUv;
out vec4 outColor;

vec2 px;
vec2 p;
vec2 st;
vec2 stBack;
vec4 baseTexel;
vec4 base;
vec2 local;
vec2 q;
float dist;
vec2 qH;
float h;
vec2 qHx;
vec2 qHy;
vec3 normal;
float depth;
float edge;
vec2 qDx;
vec2 qDy;
vec2 sdfSlope;
vec2 sdfDir;
vec2 refr;
vec2 origin;
vec2 magnified;
vec2 atG;
vec2 uvG;
float disp;
vec2 atR;
vec2 uvR;
vec2 stR;
float lod;
vec4 texelR;
vec2 uvGreen;
vec2 stG;
vec4 texelG;
vec2 atB;
vec2 uvB;
vec2 stB;
vec4 texelB;
vec3 glass;
float nx;
float up;
float left;
float right;
float down;
float lightCos;
float facing;
vec3 rimCol;
float away;
float lean;
float rimW;
float aa;
float mask;
vec2 stFg;
vec2 stFront;
vec4 fgTexel;
vec4 fg;
vec2 qNear;
vec2 qFar;
float keep;
vec4 col;

void main() {
  px = ( vec2( vUv.x, ( 1.0 - vUv.y ) ) * uSize );
  p = ( px / vec2( uUnit ) );
  st = vec2( vUv.x, vUv.y );
  stBack = st;
  baseTexel = texture( uBack, stBack );
  base = baseTexel;

  // The lens: this pixel from its centre, and how far outside its edge (negative inside)
  local = ( ( p - uCenter ) / uStretch );
  q = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  dist = ( ( length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) ) - uRadius );

  // Surface normal from the bevel height field (0 at the rim, 1 across the flat middle)
  qH = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  h = sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qH, 0.0 ) ) + min( max( qH.x, qH.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) );
  qHx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qHy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  normal = normalize( vec3( ( - ( ( vec2( ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHx, 0.0 ) ) + min( max( qHx.x, qHx.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ), ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHy, 0.0 ) ) + min( max( qHy.x, qHy.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ) ) / vec2( 1.25 ) ) * vec2( 42.0 ) ) ), 1.0 ) );
  depth = clamp( ( 1.0 - h ), 0.0, 1.0 );
  edge = smoothstep( ( uBevel * 0.35 ), 0.0, ( - dist ) );
  qDx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qDy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  // On the diagonal of a box's flat middle a step to either side leaves the distance as it was:
  // the slope is ( 0, 0 ), and normalize() of that is not a number, which some GPUs draw as a
  // stray pixel. There the glass is flat, so it faces nowhere. Every other pixel is as it was.
  sdfSlope = vec2( ( ( ( length( max( qDx, 0.0 ) ) + min( max( qDx.x, qDx.y ), 0.0 ) ) - uRadius ) - dist ), ( ( ( length( max( qDy, 0.0 ) ) + min( max( qDy.x, qDy.y ), 0.0 ) ) - uRadius ) - dist ) );
  sdfDir = ( dot( sdfSlope, sdfSlope ) > 0.0 ) ? normalize( sdfSlope ) : vec2( 0.0 );

  // Refraction with chromatic dispersion; the layers are read where nothing was drawn as the
  // surface the control sits on
  refr = ( - ( ( sdfDir * vec2( uRefract ) ) * vec2( pow( edge, 1.6 ) ) ) );
  origin = ( uCenter + uShift );
  magnified = ( local * vec2( ( 1.0 / ( ( uMag * h ) + 1.0 ) ) ) );
  atG = ( ( ( origin + magnified ) + refr ) * vec2( uUnit ) );
  uvG = clamp( vec2( ( atG.x / uSize.x ), ( 1.0 - ( atG.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  disp = ( uDisp * 0.35 );
  atR = ( ( ( origin + magnified ) + ( refr * vec2( ( disp + 1.0 ) ) ) ) * vec2( uUnit ) );
  uvR = clamp( vec2( ( atR.x / uSize.x ), ( 1.0 - ( atR.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stR = uvR;
  lod = max( ( mix( uBlurC, uBlurE, pow( edge, 1.3 ) ) + uBlurShift ), 0.0 );
  texelR = textureLod( uBack, stR, lod );
  uvGreen = uvG;
  stG = uvGreen;
  texelG = textureLod( uBack, stG, lod );
  atB = ( ( ( origin + magnified ) + ( refr * vec2( ( 1.0 - disp ) ) ) ) * vec2( uUnit ) );
  uvB = clamp( vec2( ( atB.x / uSize.x ), ( 1.0 - ( atB.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stB = uvB;
  texelB = textureLod( uBack, stB, lod );
  glass = vec3( ( texelR.xyz + ( vec3( ( 1.0 - texelR.w ) ) * uSurface ) ).x, ( texelG.xyz + ( vec3( ( 1.0 - texelG.w ) ) * uSurface ) ).y, ( texelB.xyz + ( vec3( ( 1.0 - texelB.w ) ) * uSurface ) ).z );

  // Top reflection
  nx = ( local.x / uHalf.x );
  glass = ( glass * pow( clamp( ( vec3( 1.0 ) - ( vec3( 1.0, 1.0, 0.72 ) * vec3( ( ( ( ( smoothstep( 0.75, -0.05, ( local.y / uHalf.y ) ) * ( ( nx * -0.12 ) + 1.0 ) ) * uTopRefl ) * 0.6 ) + 0.02 ) ) ) ), vec3( 0.0 ), vec3( 1.0 ) ), vec3( 0.45454545454545453 ) ) );

  // Frosted resting state
  glass = mix( glass, mix( uFrostCenter, uFrostEdge, pow( depth, 1.6 ) ), uFrost );

  // Inner shading
  up = clamp( ( - sdfDir.y ), 0.0, 1.0 );
  left = clamp( ( - sdfDir.x ), 0.0, 1.0 );
  right = clamp( sdfDir.x, 0.0, 1.0 );
  down = clamp( sdfDir.y, 0.0, 1.0 );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.19 ), ( uBevel * -0.024 ), dist ) * ( ( ( up + ( left * 0.6 ) ) + ( right * 0.3 ) ) + ( down * 0.15 ) ) ) * uInner ) * 2.2 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.73 ), ( uBevel * -0.13 ), dist ) * left ) * uInner ) * 2.0 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( exp( ( - pow( abs( ( ( dist + ( uBevel * 0.45 ) ) / ( uBevel * 0.26 ) ) ), 2.0 ) ) ) * ( ( ( ( right * 0.9 ) + ( up * 0.5 ) ) + ( left * 0.4 ) ) + ( down * 0.3 ) ) ) * uInner ) * 1.5 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );

  // Rim light + fresnel. With a pointer on the page the rim faces the cursor instead: a bright
  // lit side and a faint cool bounce on the far side, so the highlight drifts a little as the
  // cursor moves. Only lean the fixed studio lighting toward the cursor (0.4): a full swing
  // reads as fake.
  lightCos = dot( sdfDir, uLightDir );
  facing = clamp( lightCos, 0.0, 1.0 );
  rimCol = mix( vec3( 1.0, 1.0, 1.0 ), mix( vec3( 0.82, 0.9, 1.08 ), vec3( 1.2, 0.95, 0.78 ), smoothstep( 0.1, -0.5, nx ) ), ( down * 0.6 ) );
  away = clamp( ( - lightCos ), 0.0, 1.0 );
  lean = ( uLightMix * 0.4 );
  rimCol = mix( rimCol, vec3( 0.12, 0.6, 1.2 ), ( mix( left, away, lean ) * 0.85 ) );
  rimW = max( ( uDevicePx * 1.1 ), 1.0 );
  glass = ( glass + ( rimCol * vec3( ( ( ( smoothstep( ( rimW * 1.6 ), 0.0, abs( ( dist + ( rimW * 1.8 ) ) ) ) * mix( ( ( ( ( pow( right, 2.0 ) * exp( ( - pow( abs( ( local.y / 30.0 ) ), 2.0 ) ) ) ) * 0.9 ) + ( pow( down, 2.0 ) * 0.2 ) ) + ( pow( left, 2.0 ) * 0.55 ) ), ( ( pow( facing, 2.0 ) * 0.9 ) + ( pow( away, 2.0 ) * 0.55 ) ), lean ) ) * uRim ) + ( ( pow( clamp( ( 1.0 - normal.z ), 0.0, 1.0 ), 6.0 ) * mix( right, facing, lean ) ) * 0.02 ) ) ) ) );

  // Caustic
  glass = ( glass + ( vec3( 1.0, 0.92, 0.86 ) * vec3( ( ( smoothstep( 0.72, 0.98, depth ) * down ) * uCaustic ) ) ) );

  // Pointer light (LIGHT in engine.ts): white laid over the glass, strongest under the
  // pointer and falling off evenly to nothing at its radius.
  glass = mix( glass, vec3( 1.0, 1.0, 1.0 ), ( uLight.w * max( ( 1.0 - ( length( ( ( p - uCenter ) - uLight.xy ) ) / max( uLight.z, 0.001 ) ) ), 0.0 ) ) );

  // The edge of the lens, one pixel soft
  aa = max( fwidth( dist ), 0.0001 );
  mask = ( smoothstep( aa, ( - aa ), dist ) * uLensOn );

  // Foreground layer on top (optionally hidden inside the clear lens)
  stFg = vec2( vUv.x, vUv.y );
  stFront = stFg;
  fgTexel = texture( uFront, stFront );
  fg = ( fgTexel * vec4( ( 1.0 - ( ( mask * ( 1.0 - uFrost ) ) * uFgHide ) ) ) );

  // Glass drop shadow (tight + ambient), kept close to the glass and faded at the canvas border
  qNear = ( ( abs( ( local - vec2( 0.0, uShOff ) ) ) - uHalf ) + vec2( uRadius ) );
  qFar = ( ( abs( ( local - vec2( 0.0, ( uShOff * 1.6 ) ) ) ) - uHalf ) + vec2( uRadius ) );
  keep = pow( clamp( ( 1.0 - ( ( clamp( ( ( ( ( ( 1.0 - smoothstep( -6.0, uShSoft, ( ( length( max( qNear, 0.0 ) ) + min( max( qNear.x, qNear.y ), 0.0 ) ) - uRadius ) ) ) * uShOp ) + ( ( 1.0 - smoothstep( -10.0, ( uShSoft * 1.5 ), ( ( length( max( qFar, 0.0 ) ) + min( max( qFar.x, qFar.y ), 0.0 ) ) - uRadius ) ) ) * uShOp ) ) * ( ( smoothstep( -0.1, 0.9, ( local.y / uHalf.y ) ) * 0.92 ) + 0.08 ) ) * smoothstep( -4.0, 14.0, dist ) ), 0.0, 0.85 ) * smoothstep( 0.0, 14.0, min( min( px.x, px.y ), min( ( uSize.x - px.x ), ( uSize.y - px.y ) ) ) ) ) * uLensOn ) ), 0.0, 1.0 ), 0.45454545454545453 );

  // Outside the lens the backdrop under its shadow, inside it the glass, and the foreground over both
  col = ( fg + ( mix( vec4( ( base.xyz * vec3( keep ) ), ( base.w + ( ( 1.0 - base.w ) * ( 1.0 - keep ) ) ) ), vec4( clamp( glass, vec3( 0.0 ), vec3( 1.0 ) ), 1.0 ), mask ) * vec4( ( 1.0 - fg.w ) ) ) );
  outColor = max( vec4( col.xyz, col.w ), 0.0 );
}
`,K=["uSize","uUnit","uCenter","uStretch","uHalf","uRadius","uBevel","uRefract","uShift","uMag","uDisp","uBlurC","uBlurE","uBlurShift","uSurface","uTopRefl","uFrostCenter","uFrostEdge","uFrost","uInner","uLightDir","uLightMix","uDevicePx","uRim","uCaustic","uLight","uLensOn","uFgHide","uShSoft","uShOff","uShOp"];function j(){const m=document.createElement("canvas");return m.width=2,m.height=2,m}function Q(m){var t;const E=(t=m.closest("[data-theme]"))==null?void 0:t.getAttribute("data-theme");return E?E==="dark"?"dark":"light":document.documentElement.classList.contains("dark")?"dark":"light"}function A(m,E){const[t,b,R]=se(E);m[0]=t,m[1]=b,m[2]=R}async function ce(){const m=document.createElement("canvas"),E=m.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!E)throw new Error("WebGL2 is not available");const t=E;let b=0,R=0,l,n=new Float32Array(0),T=!1;function _(){const e=(h,c)=>{const i=t.createShader(h);return t.shaderSource(i,c),t.compileShader(i),i},a=e(t.VERTEX_SHADER,le),o=e(t.FRAGMENT_SHADER,ue),s=t.createProgram();if(t.attachShader(s,a),t.attachShader(s,o),t.bindAttribLocation(s,0,"aPos"),t.bindAttribLocation(s,1,"aUv"),t.linkProgram(s),!t.getProgramParameter(s,t.LINK_STATUS)){if(t.isContextLost())return!1;for(const h of[a,o])t.getShaderParameter(h,t.COMPILE_STATUS)||console.warn("[liquid-glass] control shader failed to compile",t.getShaderInfoLog(h));throw new Error("The glass shader did not link")}t.useProgram(s),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,oe,t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,16,0),t.enableVertexAttribArray(1),t.vertexAttribPointer(1,2,t.FLOAT,!1,16,8);const u=t.getUniformBlockIndex(s,"Lens");t.uniformBlockBinding(s,u,0);const f=t.getActiveUniforms(s,t.getUniformIndices(s,[...K]),t.UNIFORM_OFFSET);return l=Object.fromEntries(K.map((h,c)=>[h,f[c]/4])),n=new Float32Array(t.getActiveUniformBlockParameter(s,u,t.UNIFORM_BLOCK_DATA_SIZE)/4),t.bindBufferBase(t.UNIFORM_BUFFER,0,t.createBuffer()),t.bufferData(t.UNIFORM_BUFFER,n.byteLength,t.DYNAMIC_DRAW),t.uniform1i(t.getUniformLocation(s,"uBack"),0),t.uniform1i(t.getUniformLocation(s,"uFront"),1),t.disable(t.BLEND),t.disable(t.DEPTH_TEST),t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,!0),t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),t.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,t.NONE),!0}T=_();function O(e,a,o,s){return t.activeTexture(t.TEXTURE0+a),e?t.bindTexture(t.TEXTURE_2D,e):(e=t.createTexture(),t.bindTexture(t.TEXTURE_2D,e),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,s?t.LINEAR_MIPMAP_LINEAR:t.LINEAR)),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,t.RGBA,t.UNSIGNED_BYTE,o),s&&t.generateMipmap(t.TEXTURE_2D),e}const x=new Set,D=window.matchMedia("(prefers-reduced-motion: reduce)");let L=0;const v=()=>{L||(L=requestAnimationFrame(W))};let B=!1,F=0;const P=e=>{if(clearTimeout(F),B!==e){B=e;for(const a of x)a.onGone(B)}};m.addEventListener("webglcontextlost",e=>{e.preventDefault(),T=!1,clearTimeout(F),F=window.setTimeout(()=>P(!0),ie)}),m.addEventListener("webglcontextrestored",()=>{for(const e of x)e.bgTex=e.fgTex=null,e.dirty=!0;b=m.width,R=m.height,T=_(),T&&P(!1),v()});const k=new IntersectionObserver(e=>{for(const a of e)for(const o of x)o.canvas===a.target&&(o.visible=a.isIntersecting,o.visible&&(o.dirty=!0));v()}),I=()=>{x.forEach(e=>e.dirty=!0),v()};new MutationObserver(I).observe(document.documentElement,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),new MutationObserver(I).observe(document.documentElement,{attributes:!0,attributeFilter:["class"]});function q(e,a){const o=Math.min(window.devicePixelRatio||1,2),s=Math.max(2,Math.round(a.width*o)),u=Math.max(2,Math.round(a.height*o));if(!(s===e.devW&&u===e.devH&&o===e.dpr)){e.devW=s,e.devH=u,e.dpr=o,e.canvas.width=s,e.canvas.height=u;for(const f of[e.bgCanvas,e.fgCanvas])f.width=s,f.height=u}}const d={x:0,y:0,active:!1,moved:!1,mix:0};window.addEventListener("pointermove",e=>{d.x=e.clientX,d.y=e.clientY,d.active=!0,d.moved=!0,v()},{passive:!0}),window.addEventListener("scroll",()=>{d.moved=!0,v()},{passive:!0,capture:!0}),document.documentElement.addEventListener("pointerleave",()=>{d.active=!1,d.moved=!0,v()});for(const e of["pointerdown","pointerup","pointercancel","pointerout"])window.addEventListener(e,v,{passive:!0,capture:!0});const g={x:0,y:0,over:null,id:-1};window.addEventListener("pointermove",e=>{e.pointerId===g.id&&(g.x=e.clientX,g.y=e.clientY,g.over=e.target)},{passive:!0,capture:!0}),window.addEventListener("pointerdown",e=>{e.button!==0||ee.has(e)||(g.x=e.clientX,g.y=e.clientY,g.over=e.target,g.id=e.pointerId)},{passive:!0,capture:!0});const G=e=>{if(e.pointerId===g.id){g.id=-1;for(const a of x)a.light.press=!1}};window.addEventListener("pointerup",G,{passive:!0,capture:!0}),window.addEventListener("pointercancel",G,{passive:!0,capture:!0});const N=e=>{if(e.key!==" "&&e.key!=="Enter")return;const a=e.type==="keydown";if(a&&e.repeat)return;const o=document.activeElement;for(const s of x){const u=s.canvas.parentElement,f=a&&!!o&&!!u&&(u.contains(o)||o.contains(u));f&&!s.light.key&&!s.light.press&&(s.light.x=s.light.y=0),s.light.key=f}v()};window.addEventListener("keydown",N,!0),window.addEventListener("keyup",N,!0),window.addEventListener("focusout",()=>{for(const e of x)e.light.key=!1;v()},!0);function J(e,a,o,s){const u=e.light,f=e.u.light;if(e.lensHx>0&&g.id!==-1&&!u.press){const y=e.canvas.getBoundingClientRect(),Y=y.left+e.lensX*a.unit,V=y.top+e.lensY*a.unit,U=e.canvas.parentElement;Math.abs(g.x-Y)<=e.lensHx*a.unit&&Math.abs(g.y-V)<=e.lensHy*a.unit&&!!U&&g.over instanceof Node&&U.contains(g.over)&&!U.matches(':disabled, [data-disabled], [aria-disabled="true"]')&&(u.press=!0,u.x=g.x-Y,u.y=g.y-V)}const h=u.press||u.key,c=h?p.press:0;let i=!1;s?(u.glow.x=c,u.glow.v=0):i=te(u.glow,c,h?{omega:2*Math.PI/Math.max(p.rise,.01),zeta:Math.min(1,Math.max(.05,1-p.riseBounce))}:{omega:2*Math.PI/Math.max(p.fade,.01),zeta:1},o);const r=Math.min(1,Math.max(0,u.glow.x)),w=Q(e.canvas)==="dark"?p.strengthDark:p.strength,S=Math.min(Math.max(p.sizeMin,p.sizeMax),Math.max(p.sizeMin,p.size*2*Math.max(e.lensHx,e.lensHy)*a.unit)),M=r>0?[u.x/a.unit,u.y/a.unit,S/a.unit,r*Math.min(1,Math.max(0,w))]:[0,0,1,0],X=M[0]!==f[0]||M[1]!==f[1]||M[2]!==f[2]||M[3]!==f[3];if(X)for(let y=0;y<4;y++)f[y]=M[y];return{changed:X,moving:i}}function z(e,a){const o=e.canvas.getBoundingClientRect(),s=d.x-(o.left+e.lensX*a.unit),u=d.y-(o.top+e.lensY*a.unit),h=Math.hypot(s,u)>.5?Math.round(Math.atan2(u,s)*(360/Math.PI)):e.aim,c=a.cursorLight?d.mix:0,i=c===e.u.lightMix&&(c===0||h===e.aim);return h!==e.aim&&(e.aim=h,e.u.lightDir[0]=Math.cos(h*Math.PI/360),e.u.lightDir[1]=Math.sin(h*Math.PI/360)),e.u.lightMix=c,!i}function H(e){if(!T||!e.bgTex||!e.fgTex)return;(b<e.devW||R<e.devH)&&(b=m.width=Math.max(b,e.devW),R=m.height=Math.max(R,e.devH)),t.viewport(0,R-e.devH,e.devW,e.devH),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,e.bgTex),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,e.fgTex);const a=e.u;n.set(a.size,l.uSize),n[l.uUnit]=a.unit,n[l.uDevicePx]=a.devicePx,n[l.uBlurShift]=a.blurShift,n.set(a.center,l.uCenter),n.set(a.half,l.uHalf),n[l.uRadius]=a.radius,n[l.uBevel]=a.bevel,n[l.uRefract]=a.refract,n[l.uMag]=a.mag,n[l.uDisp]=a.disp,n[l.uBlurC]=a.blurC,n[l.uBlurE]=a.blurE,n[l.uFrost]=a.frost,n[l.uRim]=a.rim,n[l.uCaustic]=a.caustic,n[l.uInner]=a.inner,n[l.uTopRefl]=a.topRefl,n[l.uShOp]=a.shOp,n[l.uShSoft]=a.shSoft,n[l.uShOff]=a.shOff,n.set(a.stretch,l.uStretch),n.set(a.shift,l.uShift),n.set(a.frostCenter,l.uFrostCenter),n.set(a.frostEdge,l.uFrostEdge),n.set(a.surface,l.uSurface),n[l.uLensOn]=a.lensOn,n.set(a.lightDir,l.uLightDir),n[l.uLightMix]=a.lightMix,n.set(a.light,l.uLight),n[l.uFgHide]=a.fgHide,t.bufferSubData(t.UNIFORM_BUFFER,0,n),t.drawArrays(t.TRIANGLES,0,6),e.ctx.clearRect(0,0,e.devW,e.devH),e.ctx.drawImage(m,0,0,e.devW,e.devH,0,0,e.devW,e.devH)}function $(e,a){const o=performance.now(),s=e.spec();q(e,s);const u=Q(e.canvas),f=ae[u],h=e.bgCanvas.getContext("2d"),c=e.fgCanvas.getContext("2d");for(const w of[h,c])w.setTransform(1,0,0,1,0,0),w.clearRect(0,0,e.devW,e.devH),w.setTransform(e.dpr,0,0,e.dpr,0,0);const i=s.draw(h,c,f,u);T&&(e.bgTex=O(e.bgTex,0,e.bgCanvas,!0),e.fgTex=O(e.fgTex,1,e.fgCanvas,!1));const r=e.u;r.size[0]=e.devW,r.size[1]=e.devH,r.unit=s.unit*e.dpr,r.devicePx=1/(s.unit*e.dpr),r.blurShift=Math.log2(Math.max(s.unit*e.dpr/re,.001)),r.center[0]=i.x,r.center[1]=i.y,r.half[0]=Math.max(i.hx,.5),r.half[1]=Math.max(i.hy,.5),r.radius=Math.max(0,Math.min(i.radius,Math.min(i.hx,i.hy)-.5)),r.bevel=Math.max(i.bevel,1),r.refract=i.refract,r.mag=i.mag,r.disp=i.disp,r.blurC=i.blurCenter,r.blurE=i.blurEdge,r.frost=i.frost,r.rim=i.rim,r.caustic=i.caustic,r.inner=i.inner,r.topRefl=i.topRefl,r.shOp=i.shadowOpacity,r.shSoft=i.shadowSoftness,r.shOff=i.shadowOffset,r.stretch[0]=i.stretchX,r.stretch[1]=i.stretchY,r.shift[0]=i.shiftX,r.shift[1]=0,A(r.frostCenter,i.frostCenter??f.frostCenter),A(r.frostEdge,i.frostEdge??f.frostEdge),(a||!e.surface)&&(e.surface=getComputedStyle(e.canvas).getPropertyValue("--glass-surface").trim()||f.surface),A(r.surface,e.surface.startsWith("#")?e.surface:f.surface),r.lensOn=i.visible===!1?0:1,r.fgHide=s.fgUnderLens??0,e.lensX=i.x,e.lensY=i.y,e.lensHx=i.visible===!1?0:i.hx*i.stretchX,e.lensHy=i.visible===!1?0:i.hy*i.stretchY,z(e,s),H(e),e.renders++,e.renderMs+=performance.now()-o}let C=0;function W(e){var h;L=0;const a=C?Math.min((e-C)/1e3,1/30):1/60;C=e;const o=d.active?1:0,s=d.mix;d.mix=D.matches?o:d.mix+(o-d.mix)*Math.min(1,a*6),Math.abs(d.mix-o)<.002&&(d.mix=o);const u=d.moved||d.mix!==s;d.moved=!1;let f=d.mix!==o;for(const c of x){const i=c.spec(),r=((h=i.step)==null?void 0:h.call(i,a,D.matches))??!1;if(r&&(f=!0),!c.visible)continue;const w=J(c,i,a,D.matches);if(w.moving&&(f=!0),r||c.dirty||i.alwaysRender){const S=c.dirty;c.dirty=!1,$(c,S),i.alwaysRender&&(f=!0)}else if(u&&c.devW>0){const S=c.spec();(S.cursorLight&&z(c,S)||w.changed)&&H(c)}else w.changed&&c.devW>0&&H(c)}f?L=requestAnimationFrame(W):C=0}return v(),{async createView(e,a,o){const s={canvas:e,ctx:e.getContext("2d",{willReadFrequently:!1}),spec:a,onGone:o,bgCanvas:j(),fgCanvas:j(),bgTex:null,fgTex:null,u:ne(),devW:0,devH:0,dpr:0,dirty:!0,visible:!0,surface:"",lensX:0,lensY:0,aim:9999,lensHx:0,lensHy:0,light:{glow:{x:0,v:0},x:0,y:0,press:!1,key:!1},renders:0,renderMs:0};return x.add(s),B&&o(!0),k.observe(e),q(s,a()),v(),{invalidate:()=>{s.dirty=!0,v()},stats:()=>({renders:s.renders,ms:s.renderMs}),dispose:()=>{x.delete(s),k.unobserve(e),t.deleteTexture(s.bgTex),t.deleteTexture(s.fgTex)}}}}}let Z=null;function me(){return Z??(Z=ce()),Z}export{me as getGlassRuntime};
