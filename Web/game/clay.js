// ---- The clay look: everything in Tōkonto is modelled by hand ------------------------------------------------------------------------
// Duncan, 2027-01-01: "the whole game should have a distinctive clay like feel to it". The light stays real (sun, sky, lamps, wet
// roads); what it falls on is clay. This file rewrites three.js's own shader chunks once, before any material is compiled, so every lit
// surface gets it with no list to keep: streets, towers, shops and their rooms, trains, cars, trees, Seiko and the crowd, and whatever
// another file adds tomorrow.
//
//   colour    a photograph has grain, a lump of clay does not. Each colour map is read twice, sharp and smoothed; the small differences
//             (grain, stains, weave) are melted away and the strong ones (lettering, window frames, road paint, eyes, a jacket's edge)
//             are kept. Then a little more pigment, no dead black, and the faint marbling of colour kneaded by hand.
//   relief    thumb dents, the flats left by a modelling tool and, close up, the ridges of a fingerprint, worked out in the object's own
//             space so they stay put on a walking man or a moving car. Photographed normal maps keep their shape at half strength.
//   surface   matte. Metal and lacquer become painted clay; glass, puddles and wet roads stay shiny, like a glaze.
//   light     a soft shadow edge (clay lets a little light in) and a powdery rim where a surface turns away.
//
// Low and medium tiers and older computers get the same colour treatment; the relief needs a per-pixel lit material (medium and up) and
// is switched off on machines the GPU guard calls legacy. High and Ultra add the rounded, hand-pressed edges in game/nextgen.js.
//
// Switches: ?clay=0 / ?clay=1 (remembered), Settings > Graphics > Clay look (takes effect on the next start, because shaders are
// compiled once). Tuning: KONTO_CLAY.k, read when the page loads. A shader that must not be clay (water) defines CLAY_OFF.
// Loads straight after three.js and game/gpu-guard.js, before anything makes a material.
(function () {
  "use strict";
  if (typeof THREE === "undefined" || !THREE.ShaderChunk) return;
  const CLAY = window.KONTO_CLAY = {
    version: "1.0.0", on: true, relief: true,
    k: {
      smooth: 6.4,      // texels (as a power of two) left across a colour map once it is smoothed: 2^6.4 = 84
      keepLo: 0.05, keepHi: 0.24, grain: 0.18,   // differences under keepLo are grain (this much is left), over keepHi are drawing (all kept)
      pigment: 1.28, floor: 0.014, marble: 0.09,
      dent: 1.5, print: 1.0, photoRelief: 0.5,
      matte: 0.84, matteK: 0.72, metal: 0.25,
      wrap: 0.16, rim: 0.30
    }
  };
  try {
    const q = (/[?&]clay=([01])\b/.exec(location.search) || [])[1];
    if (q !== undefined) localStorage.setItem("konto.clay", q);
    CLAY.on = localStorage.getItem("konto.clay") !== "0";
  } catch (e) { /* private mode: on */ }
  CLAY.set = function (on) { try { localStorage.setItem("konto.clay", on ? "1" : "0"); } catch (e) { /* none */ } CLAY.next = !!on; return "after a restart"; };
  CLAY.next = CLAY.on;
  CLAY.report = () => ({ version: CLAY.version, on: CLAY.on, relief: CLAY.relief, next: CLAY.next });
  if (!CLAY.on) { console.log("[Clay] off (?clay=1 turns it on)"); return; }
  try { if (window.GPU_GUARD && GPU_GUARD.legacy) CLAY.relief = false; } catch (e) { /* none */ }

  const C = THREE.ShaderChunk, L = THREE.ShaderLib, K = CLAY.k, f = x => { const s = String(+x.toFixed(5)); return /[.e]/.test(s) ? s : s + ".0"; };
  // put text before / after a chunk, or swap a line in it; a chunk that does not hold the line is left alone and named in the console
  const after = (name, text) => { C[name] += "\n" + text; };
  const before = (name, text) => { C[name] = text + "\n" + C[name]; };
  const swap = (name, a, b) => { if (C[name].indexOf(a) < 0) { console.warn("[Clay] " + name + " has changed; part of the look is missing"); return; } C[name] = C[name].split(a).join(b); };

  // the Lambert fragment shader has no define of its own to tell it by
  L.lambert.fragmentShader = "#define CLAY_LAMBERT\n" + L.lambert.fragmentShader;
  const LIT = "( defined( STANDARD ) || defined( PHONG ) || defined( TOON ) || defined( CLAY_LAMBERT ) ) && ! defined( CLAY_OFF )";
  const PIXEL_LIT = "( defined( STANDARD ) || defined( PHONG ) || defined( TOON ) ) && ! defined( CLAY_OFF )";

  // ------------------------------------------------------------------ where on the object this is, in metres
  after("uv_pars_vertex", `#if defined( STANDARD ) || defined( PHONG ) || defined( TOON ) || defined( LAMBERT )
  #define CLAY_VERT
  varying highp vec4 vClayW;   // xyz: where; w: 1 on a skinned body (the fragment shader has no USE_SKINNING of its own to ask)
#endif`);
  after("project_vertex", `#ifdef CLAY_VERT
  {
    vec3 clayS = vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
    #ifdef USE_INSTANCING
      clayS *= vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) );
    #endif
    #ifdef USE_SKINNING
      vClayW = vec4( position * clayS * 7.0, 1.0 );   // (in the rest pose, so it moves with the body) a person is modelled with fingertips, a tower with the whole hand
    #else
      vClayW = vec4( transformed * clayS, 0.0 );
    #endif
  }
#endif`);

  // ------------------------------------------------------------------ helpers, in front of every lit fragment shader
  after("uv_pars_fragment", `#if ${LIT}
  #define CLAY_ON
  varying highp vec4 vClayW;
  #define vClay vClayW.xyz
  #define clayBody vClayW.w
  highp float clayHash( highp vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  // smooth noise (x) and its slope (yzw): the slope bends the normal without the blocks that screen derivatives of the noise would leave
  highp vec4 clayNoise( highp vec3 x ) {
    highp vec3 f0 = floor( x ), i = mod( f0, 289.0 ), j = mod( f0 + 1.0, 289.0 ), w = x - f0;   // both corners wrapped, or a seam shows where the lattice turns over
    highp vec3 u = w * w * w * ( w * ( w * 6.0 - 15.0 ) + 10.0 ), du = 30.0 * w * w * ( w * ( w - 2.0 ) + 1.0 );
    float a = clayHash( i ), b = clayHash( vec3( j.x, i.yz ) ), c = clayHash( vec3( i.x, j.y, i.z ) ), d = clayHash( vec3( j.xy, i.z ) );
    float e = clayHash( vec3( i.xy, j.z ) ), g = clayHash( vec3( j.x, i.y, j.z ) ), h = clayHash( vec3( i.x, j.yz ) ), k = clayHash( j );
    float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = - a + b + c - d + e - g - h + k;
    return vec4( - 1.0 + 2.0 * ( a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z ),
      2.0 * du * vec3( k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y ) );
  }
  // the colour map with its grain melted and its drawing kept; lift: how much finer than usual to stay (atlases)
  #if __VERSION__ >= 300
  vec4 clayMelt( sampler2D t, vec2 uv, vec4 sharp, float lift ) {
    vec2 size = vec2( textureSize( t, 0 ) ), dx = dFdx( uv ) * size, dy = dFdy( uv ) * size;
    float own = 0.5 * log2( max( max( dot( dx, dx ), dot( dy, dy ) ), 1e-6 ) );
    float base = max( log2( max( size.x, size.y ) ) - ${f(K.smooth)} - lift, 0.0 );
    base = max( base - 1.3 * clayBody, 0.0 );
    vec4 soft = textureLod( t, uv, clamp( max( own + 1.0, base ), 0.0, base + 3.0 ) );
    soft.rgb = mix( sharp.rgb, soft.rgb, smoothstep( 0.9, 1.0, soft.a ) );        // not across a cut-out edge: what lies outside it is black
    vec3 d = sharp.rgb - soft.rgb;
    float keep = mix( ${f(K.grain)}, 1.0, smoothstep( ${f(K.keepLo)}, ${f(K.keepHi)}, max( abs( d.r ), max( abs( d.g ), abs( d.b ) ) ) ) );
    return vec4( soft.rgb + d * keep, sharp.a );
  }
  #else
  vec4 clayMelt( sampler2D t, vec2 uv, vec4 sharp, float lift ) { return sharp; }
  #endif
#endif`);

  // ------------------------------------------------------------------ colour
  swap("map_fragment", "texelColor = mapTexelToLinear( texelColor );", `#ifdef CLAY_ON
    texelColor = clayMelt( map, vUv, texelColor, 0.0 );
    #if defined( STANDARD ) && ! defined( USE_METALNESSMAP ) && __VERSION__ >= 300
      // bare metal becomes painted clay below, and the scratches in its photograph, hidden by the shine until now, read as peeling paint
      if ( metalness > 0.6 ) texelColor.rgb = mix( textureLod( map, vUv, 7.0 ).rgb, texelColor.rgb, 0.12 );
    #endif
  #endif
  texelColor = mapTexelToLinear( texelColor );`);
  after("alphatest_fragment", `#ifdef CLAY_ON
  {
    float clayL = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );   // (people keep their own colouring: skin with more pigment in it went orange)
    diffuseColor.rgb *= 1.0 / ( 1.0 + 0.55 * max( clayL - 0.30, 0.0 ) );   // pigment, not bleach: white plaster in full sun used to burn out to a blank
    diffuseColor.rgb = max( mix( vec3( clayL ), diffuseColor.rgb, mix( ${f(K.pigment)}, 1.0, clayBody ) ), vec3( 0.0 ) ) * ${f(1 - K.floor)} + ${f(K.floor)};
    ${CLAY.relief ? `float clayFar = 1.0 - smoothstep( 0.25, 1.2, max( length( dFdx( vClay ) ), length( dFdy( vClay ) ) ) );
    clayFar *= 1.0 - 0.75 * clayBody;
    if ( clayFar > 0.0 ) diffuseColor.rgb *= 1.0 + ${f(K.marble)} * clayFar * clayNoise( vClay * vec3( 0.6, 1.3, 0.6 ) ).x;` : ""}
  }
#endif`);

  // ------------------------------------------------------------------ relief
  swap("normal_fragment_maps", "mapN.xy *= normalScale;", `mapN.xy *= normalScale;
  #ifdef CLAY_ON
    mapN.xy *= ${f(K.photoRelief)};
  #endif`);
  if (CLAY.relief) after("normal_fragment_maps", `#if ${PIXEL_LIT}
  {
    highp vec3 cx = dFdx( vClay ), cy = dFdy( vClay );
    float foot = max( length( cx ), length( cy ) );                       // metres of surface under this pixel
    vec3 slope = vec3( 0.0 );
    float fade = 1.0 - smoothstep( 0.35, 1.20, foot );
    if ( fade > 0.0 ) slope += clayNoise( vClay * 0.42 + 11.3 ).yzw * 0.10 * fade;  // the slab it was cut from was never quite flat
    fade = 1.0 - smoothstep( 0.10, 0.40, foot );
    if ( fade > 0.0 ) slope += clayNoise( vClay * 1.5 ).yzw * 0.085 * fade;  // the heel of the hand
    fade = 1.0 - smoothstep( 0.03, 0.12, foot );
    if ( fade > 0.0 ) slope += clayNoise( vClay * 5.5 + 31.7 ).yzw * 0.034 * fade;  // thumbs
    slope *= ${f(K.dent)};
    // streets, pavements and floors were rolled, not thumbed: seen at a low angle the dents ran together into streaks like drifting smoke
    slope *= mix( 1.0, 0.3, smoothstep( 0.90, 0.98, dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) ) );
    fade = 1.0 - smoothstep( 0.0035, 0.011, foot );
    if ( fade > 0.0 ) {
      // a fingerprint here and there: rings about a point inside a cell, pressed into a soft oval
      highp vec3 cell = floor( vClay * 1.9 ), q = ( fract( vClay * 1.9 ) - 0.5 ) / 1.9;
      float fpA = clayHash( mod( cell, 289.0 ) ), fpB = clayHash( mod( cell + 7.0, 289.0 ) );
      if ( fpA > 0.45 ) {
        vec3 o = ( vec3( fpB, fract( fpB * 7.3 ), fract( fpB * 13.7 ) ) - 0.5 ) * 0.16;
        highp vec3 v = q - o; float r = max( length( v ), 1e-4 );
        float press = smoothstep( 0.17, 0.06, r );
        slope += v / r * sin( r * 190.0 + 2.0 * clayNoise( vClay * 9.0 ).x ) * 0.16 * press * fade * ${f(K.print)} * ( 1.0 - 0.7 * clayBody );   // (faint on people: a whole ring on a cheek read as a scar)
      }
    }
    slope *= mix( 1.0, 0.10, clayBody );   // a person's vClay runs seven times as fast as metres, so a slope in it is seven times as steep; cloth and skin want it gentler still
    // the slope, known in the object's space, carried to the view through how both change across the screen
    vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
    vec3 r1v = cross( sy, normal ), r2v = cross( normal, sx );
    float det = dot( sx, r1v );
    vec3 g = sign( det ) * ( dot( slope, cx ) * r1v + dot( slope, cy ) * r2v );
    vec3 bent = abs( det ) * normal - g;
    float bl = dot( bent, bent );
    if ( bl > 1e-20 ) normal = bent / sqrt( bl );
  }
#endif`);

  // ------------------------------------------------------------------ surface
  before("lights_physical_fragment", `#ifdef CLAY_ON
  {
    // under 0.2 is glass, a puddle or a wet road: glazed, and left nearly alone
    float glaze = 1.0 - smoothstep( 0.14, 0.30, roughnessFactor );
    glaze *= 1.0 - smoothstep( 0.5, 0.7, metalnessFactor );   // (not polished metal: its roughness map straddles the line, and window frames came out half mirror, half paint, like peeling)
    roughnessFactor = mix( mix( roughnessFactor, ${f(K.matte)}, ${f(K.matteK)} ), max( roughnessFactor, 0.07 ), glaze );
    metalnessFactor *= mix( ${f(K.metal)}, 1.0, glaze * 0.5 );
  }
#endif`);
  // lacquer over car paint: a thin glaze, not a mirror
  swap("lights_physical_fragment", "material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );", `material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
  #ifdef CLAY_ON
    material.clearcoat *= 0.35; material.clearcoatRoughness = max( material.clearcoatRoughness, 0.34 );
  #endif`);

  // ------------------------------------------------------------------ light
  swap("lights_physical_pars_fragment", "reflectedLight.directDiffuse += ( 1.0 - clearcoatDHR ) * irradiance * BRDF_Diffuse_Lambert( material.diffuseColor );", `#ifdef CLAY_ON
    // light that goes in a little and comes out warmer past the shadow line; the total stays what it was
    float clayNL = dot( geometry.normal, directLight.direction );
    vec3 clayW = ${f(K.wrap)} * vec3( 1.25, 1.0, 0.8 );
    vec3 clayIr = saturate( ( vec3( clayNL ) + clayW ) / ( ( 1.0 + clayW ) * ( 1.0 + clayW ) ) ) * directLight.color;
    #ifndef PHYSICALLY_CORRECT_LIGHTS
      clayIr *= PI;
    #endif
    reflectedLight.directDiffuse += ( 1.0 - clearcoatDHR ) * clayIr * BRDF_Diffuse_Lambert( material.diffuseColor );
  #else
    reflectedLight.directDiffuse += ( 1.0 - clearcoatDHR ) * irradiance * BRDF_Diffuse_Lambert( material.diffuseColor );
  #endif`);
  after("lights_fragment_end", `#if defined( CLAY_ON ) && defined( RE_IndirectDiffuse )
  {
    float clayRim = 1.0 - saturate( dot( geometry.normal, geometry.viewDir ) );
    reflectedLight.indirectDiffuse *= 1.0 + ${f(K.rim)} * clayRim * clayRim * clayRim;
  }
#endif`);
  console.log("[Clay] " + CLAY.version + " on" + (CLAY.relief ? "" : " (colour only on this machine)"));
})();
