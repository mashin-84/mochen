      /* =========================================================================
       * v0.8.304 營地與第 1–9 關 2.5D 景深＋全 GPU 特效（WebGL1 + GLSL ES 1.00）
       * - 營地與第 1–9 關於 Tune.v("s1_25d") >= 0.5 時啟用
       * - 五大獨立特效預設全開（衝擊波空間折射、水墨衝擊幀＋色差＋動態模糊、GPU 劍氣絲帶＋3D 物理火花、
       *   動態點光源＋邊緣光＋地面倒影、2.5D 景深模糊＋GPU 輝光），可於「天機閣 → 手感調參」即時開關
       * - Procedural VFX shader techniques (ink arcs, cel-fissure slashes, comic impact frame, interactive ground mist, molten fissures,
       *   energy shield #104, xianxia sword rain #105, fierce slash #106, slash hit #107, thunder lance #95, frost eruption #72)
       *   adapted from 00GameDevs-VFX-Library (MIT, © 2026 00GameDevs @00vchannel).
       * - WebGL1 不可用或 context lost 時自動退回 2D 渲染，絕不報錯
       * ========================================================================= */
      const Stage1GL = (function () {
        const PPU = 100;
        const MID_W = 16.4, MID_H = MID_W * (515 / 1280), MID_X0 = -9.6, MID_Z = -3.6;
        const LANT_LX = MID_X0 + MID_W * 0.539, LANT_LY = MID_H * 0.253 - 0.14;
        const LANT_RX = MID_X0 + MID_W * 0.813, LANT_RY = MID_H * 0.250 - 0.14;
        const S2_MID_W = 19.6, S2_MID_H = S2_MID_W * (515 / 1280), S2_MID_X0 = -12.8, S2_MID_Z = -3.6;
        const S2_LANT_LX = S2_MID_X0 + S2_MID_W * 0.2299, S2_LANT_LY = S2_MID_H * 0.5539 - 0.18;
        const S2_LANT_RX = S2_MID_X0 + S2_MID_W * 0.8511, S2_LANT_RY = S2_MID_H * 0.6324 - 0.18;
        const S2_BAGUA_CX = -2.8;
        const S3_MID_W = 20.4, S3_MID_H = S3_MID_W * (515 / 1280), S3_MID_X0 = -13.2, S3_MID_Z = -3.6;
        const S3_PAV_X = S3_MID_X0 + S3_MID_W * 0.6453;
        const S4_MID_W = 16.8, S4_MID_H = 5.50, S4_MID_X0 = -8.4, S4_MID_Z = -3.6;
        const S4_RAIL_V = 99 / 515;
        const S5_MID_W = 20.6, S5_MID_H = S5_MID_W * (515 / 1280), S5_MID_X0 = -10.3, S5_MID_Z = -3.6;
        const S5_RAIL_V = 94 / 515;
        const S6_MID_W = 20.6, S6_MID_H = S6_MID_W * (515 / 1280), S6_MID_X0 = -10.3, S6_MID_Z = -3.6;
        const S6_RAIL_V = 0.1515;
        const S7_MID_W = 20.6, S7_MID_H = S7_MID_W * (525 / 1280), S7_MID_X0 = -10.3, S7_MID_Z = -3.6;
        const S7_RAIL_V = 0.2305;
        const S8_MID_W = 20.6, S8_MID_H = S8_MID_W * (525 / 1280), S8_MID_X0 = -10.3, S8_MID_Z = -3.6;
        const S8_RAIL_V = 0.1810;
        const S9_MID_W = 24.4, S9_MID_H = S9_MID_W * (525 / 1280), S9_MID_X0 = -12.2, S9_MID_Z = -3.6;
        const S9_RAIL_V = 0.1676;

        let glCvs = null, gl = null, ready = false, initTried = false, isShown = false;
        let fbo = null, fboTex = null, fboW = 0, fboH = 0;
        let morphCvs = null, morphTex = null, morphThr = null, morphDirRef = null;
        let s5WashTex = null;
        let pWorld = null, pMist = null, pRibbon = null, pPart = null, pPost = null, pVfx = null;
        let uWorld = null, uMist = null, uRibbon = null, uPart = null, uPost = null, uVfx = null;
        let aWorld = null, aMist = null, aRibbon = null, aPart = null, aPost = null, aVfx = null;
        let quadVbo = null, ribbonVbo = null, partVbo = null, postVbo = null;
        const quadVerts = new Float32Array(20);
        const texCache = new Map();
        const enabledLocs = new Set();

        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        const lerp = (a, b, t) => a + (b - a) * t;
        const easeOut = (t) => 1 - Math.pow(1 - t, 3);
        const isPOT = (n) => n > 0 && (n & (n - 1)) === 0;
        const to3DX = (wx) => (wx - 1600) / PPU;
        const to3DY = (wy) => (Config.groundY + GROUND_SINK - wy) / PPU;

        const m4 = {
          mul(a, b) {
            const o = new Float32Array(16);
            for (let c = 0; c < 4; c++) {
              for (let r = 0; r < 4; r++) {
                o[c * 4 + r] = a[0 * 4 + r] * b[c * 4 + 0] + a[1 * 4 + r] * b[c * 4 + 1] + a[2 * 4 + r] * b[c * 4 + 2] + a[3 * 4 + r] * b[c * 4 + 3];
              }
            }
            return o;
          },
          persp(fov, aspect, near, far) {
            const f = 1 / Math.tan(fov * 0.5), nf = 1 / (near - far);
            return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
          },
          lookAt(eye, tgt, up) {
            let zx = eye[0] - tgt[0], zy = eye[1] - tgt[1], zz = eye[2] - tgt[2];
            let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
            let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
            let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
            const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
            return new Float32Array([
              xx, yx, zx, 0,
              xy, yy, zy, 0,
              xz, yz, zz, 0,
              -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
              -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
              -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
              1
            ]);
          },
          projPt(vp, x, y, z) {
            const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
            const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
            const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
            if (Math.abs(cw) < 1e-5) return [0.5, 0.5, cw];
            return [(cx / cw) * 0.5 + 0.5, (cy / cw) * 0.5 + 0.5, cw];
          }
        };

        // 2D affine matrix helper mirroring Canvas2D translate/rotate/scale
        const a2d = {
          id: () => [1, 0, 0, 1, 0, 0],
          trans: (m, x, y) => [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]],
          scale: (m, sx, sy) => [m[0] * sx, m[1] * sx, m[2] * sy, m[3] * sy, m[4], m[5]],
          rot(m, r) {
            const c = Math.cos(r), s = Math.sin(r);
            return [m[0] * c + m[2] * s, m[1] * c + m[3] * s, -m[0] * s + m[2] * c, -m[1] * s + m[3] * c, m[4], m[5]];
          },
          pt: (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
        };

        // ---- GLSL ES 1.00 Shaders ----
        const VS_WORLD = `
          attribute vec3 aPos;
          attribute vec2 aUv;
          uniform mat4 uVP;
          varying vec2 vUv;
          varying vec3 vWorld;
          void main() {
            vUv = aUv;
            vWorld = aPos;
            gl_Position = uVP * vec4(aPos, 1.0);
          }
        `;
        const FS_WORLD = `
          precision mediump float;
          varying vec2 vUv;
          varying vec3 vWorld;
          uniform sampler2D uTex;
          uniform float uAlpha;
          uniform float uFlash;
          uniform float uFlipX;
          uniform float uMirrorX;
          uniform float uUvScaleX;
          uniform float uUvScaleY;
          uniform float uUvOffX;
          uniform vec4 uTint;
          uniform vec3 uAmbient;
          uniform float uFogAmt;
          uniform vec3 uFogCol;
          uniform float uIsFloor;
          uniform float uIsReflect;
          uniform float uIsShadow;
          uniform float uLightOn;
          uniform float uRimStr;
          uniform float uAddFx;
          uniform float uHueShift;
          uniform float uCharShade;
          uniform float uTheme;
          uniform float uS3;
          uniform float uS4;
          uniform float uS5;
          uniform float uS6;
          uniform float uS7;
          uniform vec4 uHole;
          uniform float uClipY;
          uniform float uTime;
          uniform vec3 uLightPos[4];
          uniform vec4 uLightCol[4];

          vec2 mirrorUv(vec2 uv) {
            if (uMirrorX > 1.5) return vec2(fract(uv.x), fract(uv.y));
            if (uMirrorX > 0.5) {
              float mu = abs(fract(uv.x * 0.5) * 2.0 - 1.0);
              return vec2(mu, clamp(uv.y, 0.0, 1.0));
            }
            return clamp(uv, 0.0, 1.0);
          }

          void main() {
            if (vWorld.y < uClipY) discard;
            if (uIsShadow > 6.5) {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float basinMask = smoothstep(1.0, 0.87, r);
              if (basinMask < 0.005) discard;
              float stoneLip = smoothstep(1.0, 0.89, r) * smoothstep(0.76, 0.89, r);
              float rip = sin(r * 17.0 - uTime * 2.6 + sin(p.x * 5.2 + uTime * 0.5) * 1.4 + cos(p.y * 4.7) * 1.1);
              float bub1 = exp(-pow(length(p - vec2(sin(uTime * 0.7) * 0.34, cos(uTime * 0.9) * 0.24)) * 9.0, 2.0));
              float bub2 = exp(-pow(length(p - vec2(cos(uTime * 0.6 + 2.1) * 0.42, sin(uTime * 0.8 + 1.3) * 0.30)) * 10.5, 2.0));
              float bub3 = exp(-pow(length(p - vec2(sin(uTime * 0.5 + 4.0) * 0.20, sin(uTime * 1.1 + 0.5) * 0.36)) * 12.0, 2.0));
              float bub = (bub1 + bub2 + bub3) * (0.55 + 0.45 * sin(uTime * 4.5));
              vec3 deepPool = vec3(0.20, 0.015, 0.04);
              vec3 midPool = vec3(0.46, 0.04, 0.09);
              vec3 col = mix(midPool, deepPool, smoothstep(0.84, 0.15, r));
              col += vec3(0.20, 0.03, 0.04) * clamp(rip * 0.5 + 0.5, 0.0, 1.0) * smoothstep(0.88, 0.20, r);
              col += uTint.rgb * bub * 0.65;
              float rimGlow = exp(-pow((r - 0.855) * 24.0, 2.0)) * (0.78 + 0.22 * sin(uTime * 3.8 + atan(p.y, p.x) * 3.0));
              col = mix(col, vec3(0.06, 0.03, 0.05), stoneLip * 0.55);
              col += uTint.rgb * rimGlow * 1.15;
              float a = clamp((basinMask * 0.92 + rimGlow * 0.35) * uAlpha, 0.0, 1.0);
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);
              return;
            }
            if (uIsShadow > 5.5) {
              vec2 p = vUv * 2.0 - 1.0;
              float env = smoothstep(1.0, 0.22, abs(p.x)) * smoothstep(1.0, 0.12, abs(p.y));
              float z1 = abs(fract(p.x * 2.6 + 0.17) - 0.5) * 2.0 - 0.5;
              float z2 = abs(fract(p.x * 6.3 + 0.63) - 0.5) * 2.0 - 0.5;
              float z3 = abs(fract(p.x * 13.7 + 0.29) - 0.5) * 2.0 - 0.5;
              float jag = z1 * 0.42 + z2 * 0.20 + z3 * 0.09;
              float mainD = abs(p.y - jag);
              float b1Mask = smoothstep(-0.05, 0.15, p.x);
              float b2Mask = smoothstep(0.05, -0.15, p.x);
              float branch1 = abs((p.y - jag) - max(0.0, p.x - 0.08) * 0.72 + z2 * 0.14) + (1.0 - b1Mask) * 0.8;
              float branch2 = abs((p.y - jag) + max(0.0, -p.x - 0.10) * 0.68 - z2 * 0.14) + (1.0 - b2Mask) * 0.8;
              float d = min(mainD, min(branch1 + 0.06, branch2 + 0.07));
              float charBed = smoothstep(0.50, 0.08, d) * env;
              float vein = smoothstep(0.15, 0.022, d) * env;
              float hotCore = smoothstep(0.058, 0.008, mainD) * env;
              float pulse = 0.84 + 0.16 * sin(uTime * 5.2 + p.x * 9.0);
              float cool = clamp(uFlash, 0.0, 1.0);
              vec3 charCol = vec3(0.05, 0.02, 0.04);
              vec3 magmaCol = mix(uTint.rgb * 0.42, uTint.rgb * 1.45 * pulse, cool);
              vec3 col = mix(charCol, magmaCol, vein * (0.28 + 0.72 * cool));
              col = mix(col, vec3(1.0, 0.96, 0.88), hotCore * cool * pulse * 0.92);
              float a = clamp((charBed * 0.84 + vein * 0.95) * uAlpha, 0.0, 1.0);
              if (a < 0.01) discard;
              gl_FragColor = vec4(col, a);
              return;
            }
            if (uIsShadow > 4.5) {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float fullDisc = clamp(uS6 + uS7, 0.0, 1.0);
              float horiz = mix(smoothstep(-0.28, 0.14, p.y), 1.0, fullDisc);
              float disc = smoothstep(0.36, 0.295, r) * horiz;
              float halo = (exp(-r * r * 4.2) * 0.52 + exp(-r * r * 14.0) * 0.32) * mix(smoothstep(-0.48, 0.06, p.y), 1.0, fullDisc);
              vec3 col = mix(uAmbient, uTint.rgb, disc);
              float a = clamp((disc * 0.94 + halo) * uAlpha, 0.0, 1.0);
              if (a < 0.006) discard;
              gl_FragColor = vec4(col, a);
              return;
            }
            if (uIsShadow > 3.5) {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float ang = atan(p.y, p.x);
              float oct = max(max(abs(p.x), abs(p.y)), (abs(p.x) + abs(p.y)) * 0.70710678);
              float outerRim = exp(-pow((oct - 0.86) * 32.0, 2.0)) * 0.92;
              float outerRim2 = exp(-pow((oct - 0.78) * 38.0, 2.0)) * 0.55;
              float midRing = exp(-pow((r - 0.70) * 36.0, 2.0)) * 0.78;
              float innerRing = exp(-pow((r - 0.42) * 38.0, 2.0)) * 0.88;
              float sec = floor((ang + 3.14159265) / 0.78539816);
              float locA = fract((ang + 3.14159265) / 0.78539816);
              float barMask = smoothstep(0.16, 0.24, locA) * smoothstep(0.84, 0.76, locA);
              float gapMask = smoothstep(0.06, 0.11, abs(locA - 0.5));
              float bit0 = mod(sec, 2.0) < 0.5 ? gapMask : 1.0;
              float bit1 = mod(floor(sec * 0.5), 2.0) < 0.5 ? gapMask : 1.0;
              float bit2 = mod(floor(sec * 0.25), 2.0) < 0.5 ? gapMask : 1.0;
              float b0 = exp(-pow((r - 0.495) * 38.0, 2.0)) * bit0;
              float b1 = exp(-pow((r - 0.560) * 38.0, 2.0)) * bit1;
              float b2 = exp(-pow((r - 0.625) * 38.0, 2.0)) * bit2;
              float trigrams = (b0 + b1 + b2) * barMask * 0.92;
              float spokes = pow(abs(cos(ang * 4.0)), 20.0) * smoothstep(0.41, 0.44, r) * smoothstep(0.99, 0.80, oct) * 0.60;
              float tAng = ang + uTime * 0.14;
              float cs = cos(uTime * 0.14), sn = sin(uTime * 0.14);
              vec2 tp = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
              float taiji = smoothstep(0.36, 0.33, r) * (0.28 + 0.38 * smoothstep(-0.03, 0.03, tp.x + sin(tp.y * 8.0) * 0.035));
              float dA = length(tp - vec2(0.0, 0.17));
              float dB = length(tp - vec2(0.0, -0.17));
              float yinYang = exp(-pow((dA - 0.17) * 26.0, 2.0)) * 0.68 + exp(-pow((dB - 0.17) * 26.0, 2.0)) * 0.68;
              float eye = smoothstep(0.065, 0.03, dA) * 0.92 + smoothstep(0.065, 0.03, dB) * 0.92;
              float ley = pow(1.0 - abs(sin(tAng * 4.0)), 14.0) * smoothstep(0.84, 0.90, oct) * smoothstep(1.0, 0.88, max(abs(p.x), abs(p.y))) * 0.32;
              float inlay = clamp(outerRim * 1.15 + outerRim2 * 0.85 + midRing * 1.05 + innerRing * 1.12 + trigrams + spokes + taiji * 0.82 + yinYang + eye + ley, 0.0, 1.0);
              float core = clamp((outerRim + innerRing + trigrams + yinYang + eye) * 0.95 + exp(-r * r * 7.0) * 0.25, 0.0, 1.0);
              float mask = smoothstep(1.0, 0.85, max(abs(p.x), abs(p.y)));
              float a = clamp(inlay * mask * uAlpha, 0.0, 0.88);
              if (a < 0.008) discard;
              vec3 baseTeal = uTint.g > 0.96 ? vec3(0.08, 0.52, 0.42) : vec3(0.10, 0.48, 0.50);
              vec3 col = mix(baseTeal, uTint.rgb, clamp(core, 0.0, 1.0));
              gl_FragColor = vec4(col, a);
              return;
            }
            if (uIsShadow > 2.5) {
              float gx = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
              float gy = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
              gl_FragColor = vec4(uTint.rgb, gx * gy * uAlpha);
              return;
            }
            if (uIsShadow > 1.5) {
              vec2 p = vUv * 2.0 - 1.0;
              float a = smoothstep(1.0, 0.0, length(p)) * uAlpha;
              if (a < 0.004) discard;
              gl_FragColor = vec4(uTint.rgb, a);
              return;
            }
            if (uIsShadow > 0.5) {
              vec2 p = vUv * 2.0 - 1.0;
              float a = smoothstep(1.0, 0.12, dot(p, p)) * uAlpha;
              if (a < 0.005) discard;
              vec3 shCol = mix(mix(mix(mix(mix(mix(vec3(0.03, 0.02, 0.04), vec3(0.20, 0.24, 0.36), uTheme), vec3(0.15, 0.22, 0.24), uS3), vec3(0.11, 0.16, 0.21), uS4), vec3(0.15, 0.09, 0.11), uS5), vec3(0.08, 0.05, 0.11), uS6), vec3(0.14, 0.17, 0.24), uS7);
              gl_FragColor = vec4(shCol, a);
              return;
            }

            vec2 uv = vUv;
            if (uFlipX < 0.0) uv.x = 1.0 - uv.x;
            uv.x = uv.x * uUvScaleX + uUvOffX;
            uv.y = uv.y * uUvScaleY;
            uv = mirrorUv(uv);

            vec4 tex = texture2D(uTex, uv);
            if (uAddFx > 1.5) {
              float lum = max(max(tex.r, tex.g), tex.b) * tex.a;
              float haloA = smoothstep(0.06, 0.30, lum);
              float coreT = smoothstep(0.18, 0.55, lum);
              vec3 coreCol = tex.rgb * uAmbient;
              if (uTint.a > 0.001) coreCol = mix(coreCol, uTint.rgb * max(0.35, lum) * 1.25, uTint.a);
              vec3 darkRim = uTint.a > 0.001 ? uTint.rgb * 0.28 : vec3(0.06, 0.20, 0.30);
              vec3 outCol = mix(darkRim, coreCol, coreT);
              float outA = clamp(haloA * uAlpha, 0.0, 1.0);
              if (uHole.z > 0.001) {
                float hD = length(vWorld.xy - uHole.xy);
                float hC = 1.0 - smoothstep(uHole.z * 0.45, uHole.z, hD);
                outA *= clamp(1.0 - hC * uHole.w, 0.0, 1.0);
              }
              if (outA < 0.01) discard;
              gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), outA);
              return;
            }
            if (uAddFx > 0.5) {
              vec3 c = tex.rgb * tex.a * uAmbient;
              if (uHueShift > 0.5) {
                c = vec3(c.b * 1.15, c.g * 0.90 + c.r * 0.35, c.r * 1.35);
              }
              if (uTint.a > 0.001) c = mix(c, uTint.rgb * max(max(c.r, c.g), c.b) * 1.35, uTint.a);
              c *= uAlpha;
              if (uHole.z > 0.001) {
                float hD = length(vWorld.xy - uHole.xy);
                float hC = 1.0 - smoothstep(uHole.z * 0.45, uHole.z, hD);
                c *= clamp(1.0 - hC * uHole.w, 0.0, 1.0);
              }
              if (c.r + c.g + c.b < 0.006) discard;
              gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
              return;
            }

            if (uIsFloor < 0.5 && tex.a < 0.015) discard;
            if (uIsReflect > 1.5) {
              float fade = smoothstep(1.0, 0.05, vUv.y);
              float sa = tex.a * uAlpha * (0.34 + 0.66 * fade);
              if (sa < 0.006) discard;
              vec3 silSh = mix(mix(mix(mix(mix(mix(vec3(0.03, 0.04, 0.09), vec3(0.22, 0.26, 0.38), uTheme), vec3(0.15, 0.22, 0.24), uS3), vec3(0.11, 0.16, 0.21), uS4), vec3(0.14, 0.08, 0.10), uS5), vec3(0.09, 0.06, 0.12), uS6), vec3(0.14, 0.17, 0.24), uS7);
              gl_FragColor = vec4(silSh, sa);
              return;
            }

            vec3 col = tex.rgb * uAmbient;
            float alpha = tex.a * uAlpha;
            if (uMirrorX < -0.5) alpha *= smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.88, vUv.x);

            if (uIsFloor > 1.5) {
              float ao = smoothstep(-3.85, -2.55, vWorld.z);
              float frontFade = smoothstep(5.8, 3.8, vWorld.z);
              float stoneWet = 0.90 + 0.10 * sin(vWorld.x * 1.4) * cos(vWorld.z * 1.9);
              vec3 colS1 = tex.rgb * uAmbient * stoneWet * (0.62 + 0.38 * ao) * (0.86 + 0.14 * frontFade);
              float jadeSheen = 0.94 + 0.06 * sin(vWorld.x * 1.1) * cos(vWorld.z * 1.5);
              vec3 colS2 = tex.rgb * uAmbient * jadeSheen * (0.78 + 0.22 * ao);
              float fogEnd = mix(smoothstep(2.6, 5.4, vWorld.z) * 0.72, smoothstep(3.2, 5.8, vWorld.z) * 0.45, clamp(uS5 + uS6 + uS7, 0.0, 1.0));
              colS2 = mix(colS2, uFogCol * 1.06, fogEnd);
              col = mix(colS1, colS2, uTheme);
              alpha = uAlpha;
            }

            float charOn = abs(uCharShade);
            float fSign = uCharShade < 0.0 ? -1.0 : 1.0;
            float topRim = 0.0;
            float leftRim = 0.0;
            float rightRim = 0.0;
            if (charOn > 0.5) {
              // 1) Theme-aware contrast & shadow tint (keeps ink lines crisp)
              vec3 gradeTarget = mix(col * col * 1.18 + vec3(0.02, 0.04, 0.09), col * col * 1.06 + vec3(0.06, 0.08, 0.13), uTheme);
              col = mix(col, gradeTarget, mix(0.24, 0.04, uTheme));
              // 2) Vertical sky gradient + real-height ground contact AO (fades when jumping)
              float hGrad = clamp(vWorld.y / 2.6, 0.0, 1.0);
              float groundAO = mix(mix(0.74, 0.92, uTheme), 1.0, smoothstep(0.0, mix(0.50, 0.30, uTheme), vWorld.y));
              float moonTop = mix(mix(0.92, 0.97, uTheme), mix(1.08, 1.04, uTheme), hGrad);
              col *= groundAO * moonTop;
              // 2b) Subtle upward jade-cyan bounce from Stage 2 Bagua floor array
              float jadeBounce = uTheme * clamp(1.0 - uS3 - uS4 - uS5 - uS6 - uS7, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.85, vWorld.y)) * smoothstep(0.0, 0.12, vWorld.y);
              col += vec3(0.18, 0.48, 0.44) * jadeBounce * 0.06;
              // 3) Directional silhouette masks in world space (+X right, -X left, +Y top)
              float aU = texture2D(uTex, clamp(uv + vec2(0.0, 0.015), 0.0, 1.0)).a;
              float aPosX = texture2D(uTex, clamp(uv + vec2(0.012 * fSign, 0.0), 0.0, 1.0)).a;
              float aNegX = texture2D(uTex, clamp(uv + vec2(-0.012 * fSign, 0.0), 0.0, 1.0)).a;
              float edgeGate = smoothstep(0.18, 0.68, tex.a);
              topRim = clamp((1.0 - aU) * 1.45, 0.0, 1.0) * edgeGate;
              rightRim = clamp((1.0 - aPosX) * 1.45, 0.0, 1.0) * edgeGate;
              leftRim = clamp((1.0 - aNegX) * 1.45, 0.0, 1.0) * edgeGate;
              // 4) Constant overhead rim light (silver-blue S1, pale mist S2-4, warm dusk S5, silver-rose S6, warm-gold S7)
              float moonRim = clamp(topRim * 0.95 + (leftRim + rightRim) * 0.22 * smoothstep(0.35, 1.6, vWorld.y), 0.0, 1.0);
              vec3 rimCol = mix(mix(mix(mix(vec3(0.46, 0.66, 0.96), vec3(0.78, 0.86, 0.98), uTheme), vec3(0.96, 0.68, 0.54), uS5), vec3(0.84, 0.88, 1.0), uS6), vec3(0.98, 0.92, 0.78), uS7);
              float rimK = mix(0.28 + 0.26 * hGrad, 0.14 + 0.10 * hGrad, uTheme);
              col += rimCol * moonRim * rimK * mix(vec3(1.0), clamp(1.0 - col * 0.55, 0.25, 1.0), uTheme);
            }

            if (uLightOn > 0.5) {
              vec3 glow = vec3(0.0);
              float rimMask = 0.0;
              float rimX = rightRim - leftRim;
              if (charOn < 0.5 && uRimStr > 0.01) {
                float aL = texture2D(uTex, clamp(uv + vec2(-0.014, 0.0), 0.0, 1.0)).a;
                float aR = texture2D(uTex, clamp(uv + vec2( 0.014, 0.0), 0.0, 1.0)).a;
                float aU2 = texture2D(uTex, clamp(uv + vec2( 0.0,  0.018), 0.0, 1.0)).a;
                rimMask = clamp((1.0 - min(aL, min(aR, aU2))) * 1.45, 0.0, 1.0);
              }
              for (int i = 0; i < 4; i++) {
                float rad = uLightCol[i].a;
                if (rad <= 0.01) continue;
                vec3 toL = uLightPos[i] - vWorld;
                float dist = length(toL);
                float att = clamp(1.0 - dist / rad, 0.0, 1.0);
                att = att * att;
                if (uIsFloor > 0.5) {
                  glow += uLightCol[i].rgb * att * mix(0.54, 0.36, uTheme);
                } else if (charOn > 0.5) {
                  float lxDir = toL.x / (abs(toL.x) + 0.65);
                  float lyDir = toL.y / (abs(toL.y) + 0.65);
                  float sideMatch = clamp(lxDir * rimX, 0.0, 1.0);
                  float topMatch = clamp(lyDir * topRim, 0.0, 1.0);
                  float dirRim = clamp(sideMatch + topMatch * 0.85, 0.0, 1.0);
                  float sideFill = clamp(0.5 + 0.5 * lxDir * rimX, 0.0, 1.0);
                  glow += uLightCol[i].rgb * att * (0.26 + sideFill * 0.12 + dirRim * uRimStr * 1.18);
                } else {
                  glow += uLightCol[i].rgb * att * (0.36 + rimMask * uRimStr * 1.05);
                }
              }
              if (uIsFloor > 0.5) {
                col += glow * (0.45 + 0.55 * tex.rgb);
              } else if (charOn > 0.5) {
                vec3 cg = glow * mix(1.0, 0.42, uTheme);
                cg = cg / (1.0 + cg * mix(0.25, 1.10, uTheme));
                vec3 hiProt = mix(vec3(1.0), clamp(1.0 - col * 0.78, 0.12, 1.0), uTheme);
                col += cg * (0.40 + 0.60 * tex.rgb) * hiProt;
              } else {
                col += glow * (0.40 + 0.60 * tex.rgb);
              }
            }
            if (charOn > 0.5 && uTheme > 0.5) {
              vec3 cHi = max(col - 0.88, 0.0);
              col = min(col, 0.88) + cHi / (1.0 + cHi * 3.0);
            }

            if (uIsReflect > 0.5 && uIsReflect < 1.5) {
              float fade = smoothstep(0.88, 0.0, vUv.y);
              alpha *= fade * mix(mix(mix(mix(0.34, 0.28, uTheme), 0.11, uS5), 0.30, uS6), 0.26, uS7);
              col = mix(col, mix(mix(mix(mix(mix(mix(vec3(0.45, 0.58, 0.78), vec3(0.66, 0.86, 0.84), uTheme), vec3(0.58, 0.72, 0.74), uS3), vec3(0.55, 0.68, 0.76), uS4), vec3(0.56, 0.42, 0.38), uS5), vec3(0.48, 0.38, 0.56), uS6), vec3(0.62, 0.68, 0.78), uS7), mix(0.22, 0.30, uTheme));
            }

            if (uTint.a > 0.001) col = mix(col, uTint.rgb, uTint.a);
            if (uFlash > 0.001) col = mix(col, vec3(1.0, 0.99, 0.96), clamp(uFlash, 0.0, 1.0));
            if (uFogAmt > 0.001) col = mix(col, uFogCol, clamp(uFogAmt, 0.0, 1.0));
            if (uHole.z > 0.001) {
              float hDist = length(vWorld.xy - uHole.xy);
              float hCut = 1.0 - smoothstep(uHole.z * 0.45, uHole.z, hDist);
              alpha *= clamp(1.0 - hCut * uHole.w, 0.0, 1.0);
              if (alpha < 0.01) discard;
            }
            gl_FragColor = vec4(col, alpha);
          }
        `;

        const FS_MIST = `
          precision mediump float;
          varying vec2 vUv;
          varying vec3 vWorld;
          uniform float uTime;
          uniform float uSeed;
          uniform float uAlpha;
          uniform vec3 uColor;
          uniform vec3 uLightPos[4];
          uniform vec4 uLightCol[4];
          uniform vec4 uActor0;
          uniform vec4 uActor1;
          uniform vec4 uBurst;

          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float fbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise(p);
              p *= 2.05;
              a *= 0.5;
            }
            return v;
          }
          void main() {
            vec2 flow = vec2(0.0);
            float part = 0.0;
            if (uActor0.w > 0.01) {
              vec2 d0 = vWorld.xy - uActor0.xy;
              float r0 = max(0.4, uActor0.w);
              float g0 = exp(-dot(d0, d0) / (r0 * r0));
              float sp0 = clamp(abs(uActor0.z) * 0.25, 0.0, 1.2);
              vec2 vDir0 = vec2(-d0.y, d0.x) * (uActor0.z >= 0.0 ? 1.0 : -1.0);
              flow += (vec2(uActor0.z * 0.06, 0.0) + vDir0 * 0.14 * sp0) * g0;
              part += g0 * (0.30 + 0.34 * sp0);
            }
            if (uActor1.w > 0.01) {
              vec2 d1 = vWorld.xy - uActor1.xy;
              float r1 = max(0.4, uActor1.w);
              float g1 = exp(-dot(d1, d1) / (r1 * r1));
              float sp1 = clamp(abs(uActor1.z) * 0.22, 0.0, 1.2);
              vec2 vDir1 = vec2(-d1.y, d1.x) * (uActor1.z >= 0.0 ? 1.0 : -1.0);
              flow += (vec2(uActor1.z * 0.05, 0.0) + vDir1 * 0.14 * sp1) * g1;
              part += g1 * (0.28 + 0.34 * sp1);
            }
            if (uBurst.w > 0.01) {
              vec2 db = vWorld.xy - uBurst.xy;
              float lb = max(0.05, length(db));
              float rb = max(0.5, uBurst.z);
              float ring = exp(-pow((lb - rb) / 1.35, 2.0)) * uBurst.w;
              flow -= (db / lb) * ring * 0.42;
              part += ring * 0.55;
            }
            vec2 p = vec2(vUv.x * 5.5 + uTime * 0.055 + uSeed, vUv.y * 2.4 - uSeed * 0.4) + flow;
            float n = fbm(p);
            float band = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
            float a = smoothstep(0.32, 0.85, n) * band * uAlpha * (1.0 - clamp(part, 0.0, 0.72));
            if (a < 0.005) discard;
            vec3 col = uColor;
            for (int i = 0; i < 4; i++) {
              float rad = uLightCol[i].a;
              if (rad <= 0.01) continue;
              float d = length(uLightPos[i] - vWorld);
              float att = clamp(1.0 - d / (rad * 1.3), 0.0, 1.0);
              col += uLightCol[i].rgb * att * att * 0.55;
            }
            gl_FragColor = vec4(col, a);
          }
        `;

        const VS_RIBBON = `
          attribute vec3 aPos;
          attribute vec2 aUv;
          attribute vec4 aCol;
          uniform mat4 uVP;
          varying vec2 vUv;
          varying vec4 vCol;
          void main() {
            vUv = aUv;
            vCol = aCol;
            gl_Position = uVP * vec4(aPos, 1.0);
          }
        `;
        const FS_RIBBON = `
          precision mediump float;
          varying vec2 vUv;
          varying vec4 vCol;
          uniform float uTime;
          uniform float uInkMode;
          uniform float uSeed;
          void main() {
            float u = vUv.x;
            float v = abs(vUv.y - 0.5) * 2.0;
            if (uInkMode > 0.5 && uInkMode < 1.5) {
              float taper = clamp(min(u / 0.28, (1.0 - u) / 0.38), 0.0, 1.0) * mix(1.25, 0.35, u);
              float grain = 1.0 + 0.24 * sin(u * 28.0 + uSeed * 31.0);
              float stripe = abs(sin(vUv.y * 25.13274 + 0.4 * sin(u * 7.0 + uSeed)));
              float dry = mix(1.0, smoothstep(0.16, 0.44, stripe), 0.72);
              float body = smoothstep(1.0, 0.40, v / max(0.35, grain));
              float a = clamp(body * dry * clamp(taper, 0.0, 1.0) * vCol.a, 0.0, 1.0);
              if (a < 0.01) discard;
              gl_FragColor = vec4(vCol.rgb, a);
              return;
            }
            if (uInkMode > 3.5) {
              float taper = pow(clamp(u, 0.0, 1.0), 0.30) * smoothstep(1.0, 0.72, u);
              float edgeLead = exp(-pow((vUv.y - 0.22) * 8.5, 2.0)) * 1.75;
              float bodyMask = smoothstep(0.96, 0.20, vUv.y) * smoothstep(0.0, 0.14, vUv.y);
              float field = 0.5 + 0.5 * sin(u * 22.0 - uTime * 34.0 + uSeed) * cos(vUv.y * 10.0 + u * 6.0);
              float vein = smoothstep(0.62, 0.94, field) * bodyMask * 0.72;
              float rimBack = exp(-pow((vUv.y - 0.62) * 6.0, 2.0)) * 0.58 * (0.65 + 0.35 * sin(u * 30.0 + uSeed * 4.0));
              vec3 hotCol = mix(vCol.rgb, vec3(1.0, 0.99, 0.96), clamp(edgeLead * 0.85 + vein * 0.32, 0.0, 1.0));
              float a = clamp((edgeLead + bodyMask * 0.78 + vein + rimBack) * taper * vCol.a, 0.0, 1.0);
              if (a < 0.008) discard;
              gl_FragColor = vec4(clamp(hotCol * a, 0.0, 1.0), 1.0);
              return;
            }
            if (uInkMode > 2.5) {
              float taper = pow(clamp(u, 0.0, 1.0), 0.30) * smoothstep(1.0, 0.68, u);
              float spine = smoothstep(0.28, 0.56, vUv.y) * smoothstep(1.0, 0.80, vUv.y);
              float notch = smoothstep(-0.35, 0.28, sin(u * 26.0 + uSeed * 9.0) * cos(vUv.y * 14.0));
              float outerBody = smoothstep(0.98, 0.52, v) * mix(0.62, 1.0, notch);
              float speck = smoothstep(0.76, 0.92, sin(u * 42.0 + uSeed * 13.0) * sin(vUv.y * 24.0 + uSeed * 5.0)) * smoothstep(0.66, 0.78, vUv.y);
              float a = clamp((spine * 0.92 + outerBody * 0.68 + speck * 0.85) * taper * vCol.a, 0.0, 1.0);
              if (a < 0.01) discard;
              gl_FragColor = vec4(vCol.rgb, a);
              return;
            }
            if (uInkMode > 1.5) {
              float taper = pow(clamp(u, 0.0, 1.0), 0.38) * smoothstep(1.0, 0.78, u);
              float field = 0.5 + 0.32 * sin(u * 18.0 - uTime * 26.0 + uSeed) * cos(v * 6.5 + u * 9.0);
              float fissure = 1.0 - smoothstep(0.03, 0.14, abs(field - 0.52));
              float core = exp(-pow((vUv.y - 0.32) * 5.2, 2.0)) * 1.55;
              float celBody = smoothstep(0.95, 0.35, v) * 0.85;
              float fStreak = fissure * 0.65 * smoothstep(0.95, 0.15, v);
              vec3 col = mix(vCol.rgb, vec3(1.0, 0.99, 0.95), clamp(core * 0.85 + fissure * 0.35, 0.0, 1.0));
              float a = clamp((core + celBody + fStreak) * taper * vCol.a, 0.0, 1.0);
              if (a < 0.008) discard;
              gl_FragColor = vec4(clamp(col * a, 0.0, 1.0), 1.0);
              return;
            }
            float taper = pow(clamp(u, 0.0, 1.0), 0.45) * smoothstep(1.0, 0.82, u);
            float streak = 0.72 + 0.28 * sin(u * 30.0 - uTime * 22.0 + v * 5.0);
            float inkSplit = 0.8 + 0.2 * cos(v * 9.0 + u * 18.0);
            float core = exp(-v * v * 9.5) * 1.45;
            float aura = smoothstep(1.0, 0.0, v) * 0.9 * streak * inkSplit;
            vec3 col = mix(vCol.rgb, vec3(1.0, 0.99, 0.95), clamp(core * 0.82, 0.0, 1.0));
            float a = clamp((core + aura) * taper * vCol.a, 0.0, 1.0);
            if (a < 0.008) discard;
            gl_FragColor = vec4(clamp(col * a, 0.0, 1.0), 1.0);
          }
        `;

        const FS_VFX = `
          precision mediump float;
          varying vec2 vUv;
          varying vec3 vWorld;
          uniform float uTime;
          uniform float uKind;
          uniform float uAge;
          uniform vec4 uParam;
          uniform vec4 uColA;
          uniform vec4 uColB;
          uniform vec4 uInk;

          void main() {
            vec2 p = vUv * 2.0 - 1.0;

            if (uKind < 1.5) {
              // #104 Energy Shield: translucent honeycomb hex dome with cracks & electric arcs
              float px = p.x * (uParam.z >= 0.0 ? 1.0 : -1.0);
              float r = length(vec2(px * 1.15, p.y * 0.92));
              float dome = smoothstep(1.0, 0.86, r);
              if (dome < 0.005) discard;
              vec2 hp = p * 5.2 + vec2(0.0, sin(uTime * 1.8) * 0.08);
              vec2 s = vec2(1.0, 1.7320508);
              vec2 a = mod(hp, s) - s * 0.5;
              vec2 b = mod(hp - s * 0.5, s) - s * 0.5;
              vec2 gv = dot(a, a) < dot(b, b) ? a : b;
              float hd = max(abs(gv.x), dot(abs(gv), vec2(0.5, 0.8660254)));
              float hexEdge = smoothstep(0.41, 0.485, hd);
              float hexFill = smoothstep(0.48, 0.10, hd);
              float fres = pow(clamp(r, 0.0, 1.0), 2.2) * dome;
              float guardBias = smoothstep(-0.88, 0.25, px) * 0.52 + 0.48;
              float pulse = 0.78 + 0.22 * sin(uTime * 4.2 + hp.y * 2.4);
              float dmg = clamp(uParam.x, 0.0, 1.0);
              float elec = clamp(uParam.y, 0.0, 1.0);
              float c1 = abs(p.y - 0.35 * sin(p.x * 7.5 + 1.2) - 0.14 * sin(p.x * 19.0));
              float c2 = abs((p.x + 0.12) - 0.32 * sin(p.y * 8.2 - 0.6) - 0.10 * cos(p.y * 17.0));
              float crMask = smoothstep(0.28, 0.55, dmg) * smoothstep(0.048, 0.008, c1);
              crMask += smoothstep(0.68, 0.96, dmg) * smoothstep(0.042, 0.007, c2);
              crMask = clamp(crMask, 0.0, 1.0) * dome * (dmg > 0.7 ? (0.65 + 0.35 * sin(uTime * 36.0)) : 1.0);
              float ang = atan(p.y, p.x);
              float arcRim = exp(-abs(r - 0.84 + 0.08 * sin(ang * 9.0 + uTime * 28.0)) * 26.0) * elec * dome;
              float arcDiag = exp(-abs((p.y + p.x * 0.5) - 0.12 * sin(p.x * 16.0 - uTime * 32.0)) * 28.0) * smoothstep(0.35, 0.95, elec) * dome;
              float outerLine = smoothstep(0.84, 0.92, r) * smoothstep(1.0, 0.92, r);
              vec3 col = mix(uColA.rgb, uColB.rgb, clamp(hexEdge * 0.45 + fres * 0.35, 0.0, 1.0));
              col = mix(col, uInk.rgb, clamp(outerLine * uInk.a * 0.85 + smoothstep(0.42, 0.495, hd) * 0.42 * uInk.a, 0.0, 0.86));
              col = mix(col, uColB.rgb * uColB.a, clamp(crMask * 0.92 + (arcRim + arcDiag) * 0.88, 0.0, 1.0));
              float alpha = (0.12 * hexFill + 0.22 * fres + hexEdge * 0.74 * pulse + outerLine * 0.76) * dome * guardBias;
              alpha = clamp(alpha + crMask * 0.88 + (arcRim + arcDiag) * 0.75, 0.0, 0.98) * uColA.a;
              if (alpha < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
              return;
            }

            if (uKind < 2.5) {
              // #107 Crimson / Ink Slash Hit burst
              float t = clamp(uAge, 0.0, 1.0);
              float env = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.18, 1.0, t));
              if (env < 0.005) discard;
              float ca = cos(uParam.x), sa = sin(uParam.x);
              vec2 rp = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
              float r = length(p);
              float ang = atan(p.y, p.x);
              float cleftLen = mix(0.35, 0.96, smoothstep(0.0, 0.22, t));
              float cleftW = mix(0.085, 0.014, t);
              float cleftProfile = cleftW * max(0.05, 1.0 - abs(rp.x) / max(0.05, cleftLen));
              float cleft = exp(-abs(rp.y) / max(0.006, cleftProfile)) * step(abs(rp.x), cleftLen);
              float cleftInk = exp(-abs(rp.y) / max(0.012, cleftProfile * 2.15)) * step(abs(rp.x), cleftLen * 1.04) * (1.0 - cleft);
              vec2 rp2 = vec2(rp.x * 0.4226 - rp.y * 0.9063, rp.x * 0.9063 + rp.y * 0.4226);
              float needle = exp(-abs(rp2.y) / max(0.006, 0.032 * max(0.05, 1.0 - abs(rp2.x) / 0.62))) * step(abs(rp2.x), 0.62) * (1.0 - t * 0.6);
              float ray = pow(abs(cos(ang * 4.0 + uParam.x * 2.0)), 14.0) * exp(-r * (4.6 + 2.5 * t));
              float core = exp(-r * r * (14.0 + 18.0 * t));
              float ringR = mix(0.22, 0.72, smoothstep(0.0, 0.85, t));
              float ringBreak = smoothstep(-0.25, 0.35, sin(ang * 3.0 + t * 9.0 + uParam.y));
              float ring = exp(-pow((r - ringR) * 20.0, 2.0)) * ringBreak * (1.0 - t * 0.55);
              float inkRing = exp(-pow((r - ringR * 1.04) * 16.0, 2.0)) * ringBreak * (1.0 - ring);
              float dotField = smoothstep(0.86, 0.96, sin(ang * 11.0 + uParam.y) * sin(r * 19.0 - t * 14.0)) * smoothstep(0.18, 0.35, r) * smoothstep(0.95, 0.65, r);
              float brightMask = clamp(cleft * 1.2 + needle * 0.9 + ray * 0.85 + core * 1.25 + ring * 0.88, 0.0, 1.0);
              float darkMask = clamp(cleftInk * 0.9 + inkRing * 0.75 + dotField * 0.95, 0.0, 1.0) * uInk.a;
              vec3 hotCol = mix(uColA.rgb, uColB.rgb, clamp(core * 0.9 + cleft * 0.65 + needle * 0.5, 0.0, 1.0));
              vec3 col = mix(uInk.rgb, hotCol, smoothstep(0.08, 0.55, brightMask));
              float alpha = clamp(max(brightMask, darkMask * 0.88) * env * uColA.a, 0.0, 1.0);
              if (alpha < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
              return;
            }

            if (uKind < 3.5) {
              // #105 Xianxia Sky Bagua Array & storm-cloud ink vortex
              float r = length(p);
              if (r > 1.0) discard;
              float ang = atan(p.y, p.x) + uTime * 0.28;
              float cs = cos(uTime * 0.28), sn = sin(uTime * 0.28);
              vec2 rp = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
              float oct = max(max(abs(rp.x), abs(rp.y)), (abs(rp.x) + abs(rp.y)) * 0.70710678);
              float swirl = sin(ang * 4.0 + r * 9.0 - uTime * 1.4) * cos(ang * 2.0 - r * 6.0 + uTime * 0.8);
              float cloud = smoothstep(1.0, 0.35, r) * smoothstep(0.05, 0.42, r) * (0.48 + 0.52 * swirl);
              float outerRim1 = exp(-pow((oct - 0.86) * 34.0, 2.0));
              float outerRim2 = exp(-pow((oct - 0.78) * 38.0, 2.0)) * 0.75;
              float ring1 = exp(-pow((r - 0.68) * 38.0, 2.0)) * 0.88;
              float ring2 = exp(-pow((r - 0.42) * 38.0, 2.0)) * 0.92;
              float ring3 = exp(-pow((r - 0.24) * 36.0, 2.0)) * 0.72;
              float sec = floor((ang + 3.14159265) / 0.78539816);
              float locA = fract((ang + 3.14159265) / 0.78539816);
              float barMask = smoothstep(0.14, 0.22, locA) * smoothstep(0.86, 0.78, locA);
              float gapMask = smoothstep(0.06, 0.11, abs(locA - 0.5));
              float bit0 = mod(sec, 2.0) < 0.5 ? gapMask : 1.0;
              float bit1 = mod(floor(sec * 0.5), 2.0) < 0.5 ? gapMask : 1.0;
              float bit2 = mod(floor(sec * 0.25), 2.0) < 0.5 ? gapMask : 1.0;
              float tri = (exp(-pow((r - 0.49) * 38.0, 2.0)) * bit0 + exp(-pow((r - 0.555) * 38.0, 2.0)) * bit1 + exp(-pow((r - 0.62) * 38.0, 2.0)) * bit2) * barMask;
              float spokes = pow(abs(cos(ang * 4.0)), 22.0) * smoothstep(0.24, 0.28, r) * smoothstep(0.95, 0.80, oct) * 0.72;
              float portals = pow(max(0.0, cos(ang * 8.0 - uTime * 2.2)), 10.0) * exp(-pow((r - 0.52) * 8.5, 2.0)) * uParam.x * 0.95;
              float rune = clamp(outerRim1 + outerRim2 + ring1 + ring2 + ring3 + tri + spokes + portals, 0.0, 1.0);
              vec3 col = mix(uInk.rgb, uColA.rgb, smoothstep(0.05, 0.55, rune));
              col = mix(col, uColB.rgb, clamp(outerRim1 * 0.62 + ring2 * 0.55 + tri * 0.55 + portals * 0.9, 0.0, 1.0));
              float alpha = clamp((cloud * 0.56 * uInk.a + rune * 0.90) * uColA.a * smoothstep(1.0, 0.90, r), 0.0, 0.96);
              if (alpha < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
              return;
            }

            if (uKind > 5.5) {
              // Stage 9 Mind-Mirror Moon (P1, p2=0) -> Crimson Blood-Eclipse Halo (P2, p2=1)
              float r = length(p);
              if (r > 1.0) discard;
              float p2 = clamp(uParam.x, 0.0, 1.0);
              float ult = clamp(uParam.y, 0.0, 1.0);
              float tm = uAge;
              float ang = atan(p.y, p.x);
              float edgeFade = smoothstep(1.0, 0.66, r);
              // Soft outer aura
              float aura = exp(-r * r * mix(3.4, 2.7, p2)) * (0.42 + 0.14 * sin(tm * 1.4) + 0.22 * ult * p2);
              // Luminous moon disc
              float moonDisc = smoothstep(0.45, 0.41, r);
              float moonTex = 0.90 + 0.08 * sin(p.x * 4.5 + sin(p.y * 3.8) * 1.1) * cos(p.y * 4.2 - p.x * 3.2) + 0.04 * sin(p.y * 2.6 - 0.5);
              // Obsidian eclipse disc sliding cleanly over moon center as p2: 0 -> 1
              vec2 discC = vec2(mix(0.55, 0.0, p2), mix(0.28, 0.0, p2));
              float occl = smoothstep(0.42, 0.35, length(p - discC)) * smoothstep(0.04, 0.35, p2);
              // Blazing corona rim around r = 0.44
              float rim = exp(-pow((r - 0.44) * 26.0, 2.0)) * (0.68 + 0.32 * p2 + 0.18 * sin(ang * 5.0 + tm * 2.2) + 0.28 * ult);
              // Counter-rotating fractured mirror halo rings
              float a1 = ang + tm * (0.20 + 0.22 * p2);
              float a2 = ang - tm * (0.28 + 0.30 * p2);
              float ring1 = exp(-pow((r - 0.62) * 38.0, 2.0)) * (0.42 + 0.58 * step(0.18, abs(sin(a1 * 6.0))));
              float ring2 = exp(-pow((r - 0.78) * 42.0, 2.0)) * (0.36 + 0.64 * step(0.24, abs(cos(a2 * 9.0))));
              // Six-fold hairline mirror-fracture rays
              float cracks = pow(max(0.0, abs(sin(ang * 6.0 + 0.4 + 0.04 * sin(tm * 1.6)))), 28.0) * smoothstep(0.42, 0.50, r) * smoothstep(0.92, 0.55, r) * (0.22 + 0.68 * p2 + 0.38 * ult);
              // Subtle ink-cloud wisp around outer corona
              float wisp = exp(-pow((r - 0.50) * 5.2, 2.0)) * (0.5 + 0.5 * sin(ang * 4.0 - r * 7.0 + tm * 1.1)) * (0.24 + 0.28 * p2);
              vec3 phaseCol = mix(uColA.rgb, uColB.rgb, p2);
              vec3 col = mix(uColA.rgb * 0.90, phaseCol, clamp(aura * 0.8 + wisp, 0.0, 1.0));
              col = mix(col, mix(vec3(0.92, 0.97, 1.0), vec3(0.98, 0.34, 0.32), p2) * moonTex, moonDisc * (1.0 - occl));
              col = mix(col, uInk.rgb, clamp(occl * 0.97, 0.0, 0.97));
              col = mix(col, mix(vec3(0.86, 0.97, 1.0), uColB.rgb * 1.15, p2), clamp(rim * 0.95 + (ring1 + ring2) * 0.75 + cracks * 0.85, 0.0, 1.0));
              float rawA = clamp((aura * 0.58 + moonDisc * 0.88 + rim * 0.96 + (ring1 + ring2) * 0.58 + cracks * 0.76 + wisp * 0.34) * edgeFade * uColA.a, 0.0, 0.96);
              if (rawA < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), rawA);
              return;
            }

            if (uKind > 4.5) {
              // Stage 8 Abyssal Rift (Phase 2, t3=0) -> Colossal Heavenly Calamity Eye (Phase 3, t3=1)
              float pr = length(p);
              float edgeFade = smoothstep(1.0, 0.62, pr);
              if (edgeFade < 0.004) discard;
              float t3 = clamp(uParam.x, 0.0, 1.0);
              float rage = clamp(uParam.y, 0.0, 1.0);
              float tm = uAge;
              // Aspect-corrected coords so iris and rune rings stay circular on wide quad (eyeHW/eyeHH ~ 1.4..1.88)
              float asp = mix(1.42, 1.88, t3);
              vec2 cp = vec2(p.x * asp, p.y);
              float cr = length(cp);
              float ang = atan(cp.y, cp.x);
              // Rift & almond eye aperture
              float xN = clamp(abs(p.x) / 0.80, 0.0, 1.0);
              float arch = max(0.0, 1.0 - xN * xN);
              float jag = (0.045 * sin(p.x * 16.0 + tm * 2.5) + 0.025 * cos(p.x * 31.0 - tm * 4.2)) * (1.0 - t3 * 0.78);
              float riftH = 0.09 + 0.17 * arch + jag;
              float eyeH = 0.56 * pow(arch, 0.78) * (0.94 + 0.06 * sin(tm * 2.2));
              float openH = mix(riftH, eyeH, t3);
              float dy = abs(p.y) - openH;
              float inside = smoothstep(0.025, -0.025, dy) * smoothstep(0.84, 0.66, abs(p.x));
              float lidRim = exp(-dy * dy * mix(160.0, 210.0, t3)) * smoothstep(0.88, 0.55, abs(p.x));
              float lidHalo = exp(-abs(dy) * 7.5) * smoothstep(0.92, 0.35, abs(p.x));
              // Radial lightning veins intensifying with rage
              float veinA = pow(max(0.0, abs(sin(ang * 7.0 + sin(cr * 8.0 - tm * 3.8) * 1.15 + tm * 0.6))), 12.0);
              float veinB = pow(max(0.0, abs(cos(ang * 13.0 - sin(cr * 12.0 + tm * 5.2) * 0.9))), 18.0);
              float veins = (veinA * 0.78 + veinB * 0.65) * smoothstep(0.18, 0.42, cr) * smoothstep(1.35, 0.48, cr) * (0.42 + 0.58 * rage + 0.25 * (1.0 - t3));
              // Outer nebula vortex
              float swirl = sin(ang * 3.0 + cr * 6.5 - tm * 1.5) * cos(ang * 2.0 - cr * 4.5 + tm * 0.9);
              float neb = exp(-pr * pr * 2.6) * (0.45 + 0.45 * swirl) * (0.68 + 0.28 * rage);
              // Two counter-rotating Daoist rune/tick rings around eye in Phase 3
              float rAng1 = ang + tm * 0.38;
              float rAng2 = ang - tm * 0.52;
              float ring1 = exp(-pow((cr - 0.66) * 34.0, 2.0)) * (0.45 + 0.55 * step(0.15, abs(sin(rAng1 * 12.0))));
              float ring2 = exp(-pow((cr - 0.86) * 38.0, 2.0)) * (0.40 + 0.60 * step(0.22, abs(cos(rAng2 * 18.0))));
              float ticks = pow(max(0.0, abs(cos(rAng1 * 8.0))), 20.0) * smoothstep(0.60, 0.65, cr) * smoothstep(0.92, 0.86, cr) * 0.75;
              float daoRings = (ring1 * 0.95 + ring2 * 0.80 + ticks) * t3;
              // Iris & vertical slit pupil (Phase 3)
              float irisR = 0.42;
              float irisMask = exp(-pow((cr - 0.30) * 8.5, 2.0)) * t3;
              float irisCore = smoothstep(irisR, 0.08, cr) * t3;
              float irisRim = exp(-pow((cr - irisR) * 28.0, 2.0)) * t3;
              float irisRay = (0.55 + 0.45 * sin(ang * 24.0 + tm * 2.4)) * irisMask;
              float slitW = mix(0.068, 0.036, rage) * (0.88 + 0.12 * sin(tm * 3.8));
              float slit = smoothstep(slitW, slitW * 0.28, abs(cp.x) + cp.y * cp.y * 0.14) * smoothstep(0.36, 0.14, abs(cp.y)) * t3;
              float slitGlow = exp(-pow((abs(cp.x) - slitW * 1.15) * 26.0, 2.0)) * smoothstep(0.36, 0.12, abs(cp.y)) * t3;
              // Rift dark abyss center (Phase 2)
              float riftVoid = inside * (1.0 - t3 * 0.65);
              vec3 bgCol = mix(uInk.rgb, uColA.rgb, clamp(neb * 0.65 + lidHalo * 0.72 + veins * 0.85, 0.0, 1.0));
              vec3 scleraCol = mix(uColA.rgb * 1.15, uColB.rgb, clamp(0.45 + 0.45 * (1.0 - smoothstep(0.35, 0.72, cr)), 0.0, 1.0));
              vec3 irisCol = mix(uColA.rgb, uColB.rgb, clamp(irisRay * 0.65 + irisRim * 0.92 + slitGlow * 0.85, 0.0, 1.0));
              vec3 eyeCol = mix(scleraCol * 0.85, irisCol, smoothstep(0.38, 0.26, cr));
              eyeCol = mix(eyeCol, vec3(0.05, 0.01, 0.09), clamp(slit * 0.96, 0.0, 1.0));
              vec3 col = mix(bgCol, mix(vec3(0.05, 0.01, 0.08), eyeCol, t3), clamp(inside, 0.0, 1.0));
              col = mix(col, uColB.rgb, clamp(lidRim * 0.92 + daoRings * 0.85 + veins * (0.45 + 0.45 * rage) + slitGlow * 0.65, 0.0, 1.0));
              float rawA = clamp(max(max(neb * 0.62, lidHalo * 0.74), max(inside * 0.94, max(lidRim * 0.98, max(daoRings * 0.90, veins * 0.88)))) * edgeFade * uColA.a, 0.0, 0.97);
              if (rawA < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), rawA);
              return;
            }

            if (uParam.w < 0.5) {
              // #95 Ground Celestial Thunder Sigil
              float r = length(p);
              if (r > 1.0) discard;
              float t = clamp(uAge, 0.0, 1.0);
              float ang = atan(p.y, p.x) + uTime * (1.2 + 2.8 * t);
              float ringOut = exp(-pow((r - 0.84) * 28.0, 2.0));
              float ringIn = exp(-pow((r - 0.58) * 30.0, 2.0)) * 0.85;
              float star = pow(abs(cos(ang * 2.5)), 16.0) * smoothstep(0.18, 0.28, r) * smoothstep(0.86, 0.62, r) * 0.88;
              float ticks = pow(abs(cos(ang * 10.0)), 14.0) * smoothstep(0.64, 0.68, r) * smoothstep(0.82, 0.78, r) * 0.75;
              float fill = smoothstep(mix(0.12, 0.88, t), 0.0, r) * (0.28 + 0.42 * t);
              float burst = smoothstep(0.82, 1.0, t) * exp(-pow((r - 0.45) * 3.8, 2.0)) * 0.95;
              float sig = clamp(ringOut + ringIn + star + ticks + fill + burst, 0.0, 1.0);
              vec3 col = mix(uInk.rgb, uColA.rgb, smoothstep(0.05, 0.45, sig));
              col = mix(col, uColB.rgb, clamp(ringOut * 0.55 + star * 0.45 + burst * 0.95, 0.0, 1.0));
              float a = clamp(sig * uColA.a * smoothstep(1.0, 0.90, r), 0.0, 0.96);
              if (a < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);
              return;
            }

            if (uParam.w < 1.5) {
              // #95 Upright Forked Plasma Lightning Pillar
              float t = clamp(uAge, 0.0, 1.0);
              float env = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.28, 1.0, t));
              if (env < 0.005) discard;
              float sd = uParam.x;
              float xOff = 0.14 * sin(vUv.y * 12.0 + uTime * 32.0 + sd) + 0.06 * sin(vUv.y * 29.0 - uTime * 45.0 + sd * 1.7);
              float dMain = abs(p.x - xOff);
              float bOff = xOff + 0.28 * sin(vUv.y * 7.0 + sd * 2.1) * smoothstep(0.10, 0.65, vUv.y);
              float dBranch = abs(p.x - bOff);
              float core = exp(-dMain * dMain * 180.0);
              float aura = exp(-dMain * 11.5) * 0.88 + exp(-dBranch * 22.0) * 0.52 * smoothstep(0.12, 0.55, vUv.y);
              float flare = exp(-length(vec2(p.x * 0.85, vUv.y * 3.8)) * 4.2) * 1.15;
              float vFade = smoothstep(1.0, 0.86, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
              float glow = clamp(core * 1.35 + aura + flare, 0.0, 1.0);
              vec3 col = mix(uInk.rgb, uColA.rgb, smoothstep(0.08, 0.50, glow));
              col = mix(col, uColB.rgb, clamp(core * 0.95 + flare * 0.55, 0.0, 1.0));
              float a = clamp(glow * env * vFade * uColA.a, 0.0, 0.98);
              if (a < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);
              return;
            }

            if (uParam.w < 2.5) {
              // #72 / #16 Glacial Frost Eruption Ring (flat on ground)
              float r = length(p);
              if (r > 1.0) discard;
              float t = clamp(uAge, 0.0, 1.0);
              float env = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.32, 1.0, t));
              if (env < 0.005) discard;
              float ang = atan(p.y, p.x) + uParam.x * 0.5;
              float spikes = 0.5 + 0.5 * cos(ang * 12.0);
              float hexS = 0.5 + 0.5 * cos(ang * 6.0);
              float ringR = mix(0.15, 0.90, 1.0 - pow(1.0 - t, 2.2));
              float frostEdge = ringR * (0.76 + 0.24 * spikes);
              float rim = exp(-pow((r - frostEdge) * 14.0, 2.0));
              float inner = smoothstep(frostEdge, 0.05, r) * (0.28 + 0.24 * hexS) * (1.0 - t * 0.45);
              float crack = smoothstep(0.86, 0.97, abs(sin(ang * 6.0 + r * 8.0))) * smoothstep(frostEdge, 0.0, r) * 0.72;
              float tot = clamp(rim * 1.15 + inner + crack * 0.65, 0.0, 1.0);
              vec3 col = mix(uInk.rgb, uColA.rgb, smoothstep(0.06, 0.52, tot));
              col = mix(col, uColB.rgb, clamp(rim * 0.78 + crack * 0.55, 0.0, 1.0));
              float a = clamp(tot * env * uColA.a * smoothstep(1.0, 0.88, r), 0.0, 0.95);
              if (a < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);
              return;
            }

            // Stage 8 Procedural Calamity Wave (low) & Towering Tribulation Wall (tall)
            float lead = uParam.x > 0.0 ? vUv.x : (1.0 - vUv.x);
            float isTall = uParam.y;
            float tm = uTime;
            if (isTall < 0.5) {
              float curve = 0.88 - 0.14 * vUv.y * vUv.y + 0.03 * sin(vUv.y * 16.0 - tm * 18.0);
              float dx = lead - curve;
              float crest = exp(-dx * dx * 85.0) * smoothstep(1.0, 0.04, vUv.y);
              float crestEdge = exp(-abs(dx) * 20.0) * smoothstep(1.0, 0.08, vUv.y);
              float body = smoothstep(0.0, 0.88, lead) * smoothstep(curve + 0.06, curve - 0.25, lead) * smoothstep(0.95, 0.05, vUv.y);
              float rip = 0.5 + 0.5 * sin(lead * 22.0 - tm * 26.0 + vUv.y * 9.0);
              float spark = exp(-pow(abs(vUv.y - 0.36 - 0.18 * sin(lead * 14.0 - tm * 22.0)), 2.0) * 90.0) * smoothstep(0.05, 0.85, lead);
              float lum = clamp(crest * 1.45 + crestEdge * 0.72 + body * (0.42 + 0.36 * rip) + spark * 0.75, 0.0, 1.0);
              vec3 col = mix(uInk.rgb, uColA.rgb, smoothstep(0.06, 0.48, lum));
              col = mix(col, uColB.rgb, clamp(crest * 1.05 + spark * 0.65, 0.0, 1.0));
              float a = clamp(lum * smoothstep(0.0, 0.18, lead) * smoothstep(1.0, 0.94, lead) * smoothstep(1.0, 0.72, vUv.y) * smoothstep(0.0, 0.06, vUv.y) * uColA.a, 0.0, 0.97);
              if (a < 0.008) discard;
              gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);
              return;
            }
            float bCurve = 0.89 - 0.08 * sin(vUv.y * 3.14159265) + 0.02 * sin(vUv.y * 23.0 - tm * 24.0);
            float dLead = lead - bCurve;
            float blade = exp(-dLead * dLead * 260.0);
            float aura = exp(-abs(dLead) * 18.0) * 0.82;
            float behind = smoothstep(0.04, 0.78, lead) * smoothstep(bCurve + 0.05, bCurve - 0.06, lead);
            float bolt1 = exp(-pow(abs(lead - (0.68 + 0.08 * sin(vUv.y * 15.0 + tm * 28.0) + 0.03 * sin(vUv.y * 33.0 - tm * 39.0))), 2.0) * 340.0);
            float bolt2 = exp(-pow(abs(lead - (0.44 + 0.06 * cos(vUv.y * 19.0 - tm * 22.0))), 2.0) * 280.0);
            float veil = behind * (0.40 + 0.26 * sin(vUv.y * 11.0 - tm * 14.0 + lead * 14.0) * cos(lead * 10.0 - tm * 9.0));
            float inkBand = behind * smoothstep(0.18, 0.52, lead) * smoothstep(0.84, 0.58, lead) * 0.52;
            float hotMask = clamp(blade * 1.40 + bolt1 * 1.05 + bolt2 * 0.72 + aura * 0.58, 0.0, 1.0);
            vec3 wCol = mix(uInk.rgb, uColA.rgb, smoothstep(0.06, 0.55, veil + aura * 0.75 + bolt2 * 0.6));
            wCol = mix(wCol, uColB.rgb, clamp(blade * 1.05 + bolt1 * 0.75, 0.0, 1.0));
            float edge = smoothstep(0.0, 0.28, lead) * smoothstep(1.0, 0.94, lead) * smoothstep(1.0, 0.78, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
            float wAlpha = clamp(max(hotMask, max(veil, inkBand * uInk.a)) * edge * uColA.a, 0.0, 0.96);
            if (wAlpha < 0.008) discard;
            gl_FragColor = vec4(clamp(wCol, 0.0, 1.0), wAlpha);
          }
        `;

        const VS_PART = `
          attribute vec3 aPos;
          attribute vec2 aUv;
          attribute vec4 aCol;
          attribute float aKind;
          uniform mat4 uVP;
          varying vec2 vUv;
          varying vec4 vCol;
          varying float vKind;
          void main() {
            vUv = aUv;
            vCol = aCol;
            vKind = aKind;
            gl_Position = uVP * vec4(aPos, 1.0);
          }
        `;
        const FS_PART = `
          precision mediump float;
          varying vec2 vUv;
          varying vec4 vCol;
          varying float vKind;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float r = length(p);
            float a = 0.0;
            vec3 col = vCol.rgb;
            if (vKind > 2.5) {
              float d = abs(p.x) * 2.2 + abs(p.y);
              float body = smoothstep(1.0, 0.80, d);
              float facet = smoothstep(0.0, 0.65, p.x * 0.8 + p.y * 0.5) * 0.42;
              float edge = smoothstep(0.68, 0.94, d) * body * 0.62;
              float outline = smoothstep(0.76, 0.96, d) * body;
              col = clamp(col + vec3(0.28, 0.38, 0.46) * facet + vec3(0.52, 0.72, 0.86) * edge, 0.0, 1.0);
              col = mix(col, vec3(0.32, 0.42, 0.60), outline * 0.48);
              a = body * vCol.a;
            } else if (vKind < 0.5) {
              a = exp(-r * r * 5.5) * vCol.a;
              col = mix(col, vec3(1.0, 0.98, 0.92), exp(-r * r * 14.0) * 0.75);
            } else if (vKind < 1.5) {
              a = smoothstep(1.0, 0.35, r) * vCol.a;
            } else {
              float ax = exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.1);
              float ay = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.1);
              float ctr = exp(-r * r * 16.0);
              float s = clamp(ax + ay + ctr, 0.0, 1.0);
              a = s * vCol.a;
              col = mix(col, vec3(1.0), clamp(ctr * 1.1, 0.0, 1.0));
            }
            if (a < 0.008) discard;
            if (vKind < 0.5 || (vKind > 1.5 && vKind < 2.5)) gl_FragColor = vec4(clamp(col * a, 0.0, 1.0), 1.0);
            else gl_FragColor = vec4(col, a);
          }
        `;

        const VS_POST = `
          attribute vec2 aPos;
          varying vec2 vUv;
          void main() {
            vUv = aPos * 0.5 + 0.5;
            gl_Position = vec4(aPos, 0.0, 1.0);
          }
        `;
        const FS_POST = `
          precision mediump float;
          varying vec2 vUv;
          uniform sampler2D uScene;
          uniform vec2 uTexel;
          uniform float uAspect;
          uniform vec2 uFocusUV;
          uniform float uEnableShock;
          uniform float uEnableImpact;
          uniform float uEnableDof;
          uniform float uBlend25d;
          uniform vec4 uShock0;
          uniform vec4 uShock1;
          uniform float uChroma;
          uniform float uZoomBlur;
          uniform float uImpact;
          uniform float uImpactInv;
          uniform float uFlashWhite;
          uniform float uRedPulse;
          uniform float uVignette;
          uniform float uTheme;

          vec2 applyWave(vec2 uv, vec4 sh, inout float ringGlow) {
            if (sh.w <= 0.001) return uv;
            vec2 dir = uv - sh.xy;
            vec2 asp = vec2(dir.x * uAspect, dir.y);
            float dist = length(asp);
            float thickness = 0.055 + sh.z * 0.08;
            float x = (dist - sh.z) / thickness;
            if (abs(x) < 1.0) {
              float fall = 1.0 - x * x;
              float disp = sin(x * 3.14159) * fall * sh.w * 0.032;
              vec2 n = dist > 0.0001 ? normalize(asp) : vec2(0.0);
              uv -= vec2(n.x / uAspect, n.y) * disp;
              ringGlow += fall * fall * sh.w * 0.65;
            }
            return uv;
          }

          vec3 sampleScene(vec2 uv, float blurAmt) {
            vec2 cu = clamp(uv, 0.001, 0.999);
            if (blurAmt < 0.002) return texture2D(uScene, cu).rgb;
            vec2 o = uTexel * blurAmt;
            vec3 s = texture2D(uScene, cu).rgb * 0.24;
            s += texture2D(uScene, clamp(cu + vec2( o.x,  0.0), 0.001, 0.999)).rgb * 0.14;
            s += texture2D(uScene, clamp(cu + vec2(-o.x,  0.0), 0.001, 0.999)).rgb * 0.14;
            s += texture2D(uScene, clamp(cu + vec2( 0.0,  o.y), 0.001, 0.999)).rgb * 0.14;
            s += texture2D(uScene, clamp(cu + vec2( 0.0, -o.y), 0.001, 0.999)).rgb * 0.14;
            s += texture2D(uScene, clamp(cu + vec2( o.x*0.7,  o.y*0.7), 0.001, 0.999)).rgb * 0.05;
            s += texture2D(uScene, clamp(cu + vec2(-o.x*0.7,  o.y*0.7), 0.001, 0.999)).rgb * 0.05;
            s += texture2D(uScene, clamp(cu + vec2( o.x*0.7, -o.y*0.7), 0.001, 0.999)).rgb * 0.05;
            s += texture2D(uScene, clamp(cu + vec2(-o.x*0.7, -o.y*0.7), 0.001, 0.999)).rgb * 0.05;
            return s;
          }

          void main() {
            vec2 uv = vUv;
            float ringGlow = 0.0;
            if (uEnableShock > 0.5) {
              uv = applyWave(uv, uShock0, ringGlow);
              uv = applyWave(uv, uShock1, ringGlow);
            }

            float dofBlur = 0.0;
            if (uEnableDof > 0.5 && uBlend25d > 0.05) {
              float topD = smoothstep(0.62, 0.98, vUv.y);
              float botD = smoothstep(0.16, 0.00, vUv.y);
              dofBlur = (topD * 3.2 + botD * 3.8) * uBlend25d;
            }

            vec3 col;
            float ca = uEnableImpact > 0.5 ? uChroma * 0.011 : 0.0;
            if (ca > 0.0005) {
              vec2 dir = uv - uFocusUV;
              float dLen = length(dir) + 0.08;
              vec2 off = normalize(dir + vec2(0.0001)) * ca * dLen;
              col.r = sampleScene(uv + off, dofBlur).r;
              col.g = sampleScene(uv, dofBlur).g;
              col.b = sampleScene(uv - off, dofBlur).b;
            } else {
              col = sampleScene(uv, dofBlur);
            }

            if (uEnableImpact > 0.5 && uZoomBlur > 0.01) {
              vec2 dir = (uv - uFocusUV) * uZoomBlur * 0.022;
              vec3 acc = col * 0.30;
              acc += texture2D(uScene, clamp(uv - dir * 1.0, 0.001, 0.999)).rgb * 0.22;
              acc += texture2D(uScene, clamp(uv - dir * 2.0, 0.001, 0.999)).rgb * 0.18;
              acc += texture2D(uScene, clamp(uv - dir * 3.0, 0.001, 0.999)).rgb * 0.16;
              acc += texture2D(uScene, clamp(uv - dir * 4.0, 0.001, 0.999)).rgb * 0.14;
              col = acc;
            }

            if (uEnableDof > 0.5) {
              float r1 = 3.2, r2 = 7.2;
              float bt1 = mix(0.78, 0.93, uTheme), bt2 = mix(0.84, 0.97, uTheme);
              vec3 b0 = texture2D(uScene, clamp(uv + uTexel * vec2( r1,  0.0), 0.001, 0.999)).rgb;
              vec3 b1 = texture2D(uScene, clamp(uv + uTexel * vec2(-r1,  0.0), 0.001, 0.999)).rgb;
              vec3 b2 = texture2D(uScene, clamp(uv + uTexel * vec2( 0.0,  r1), 0.001, 0.999)).rgb;
              vec3 b3 = texture2D(uScene, clamp(uv + uTexel * vec2( 0.0, -r1), 0.001, 0.999)).rgb;
              vec3 b4 = texture2D(uScene, clamp(uv + uTexel * vec2( r2,  r2), 0.001, 0.999)).rgb;
              vec3 b5 = texture2D(uScene, clamp(uv + uTexel * vec2(-r2,  r2), 0.001, 0.999)).rgb;
              vec3 b6 = texture2D(uScene, clamp(uv + uTexel * vec2( r2, -r2), 0.001, 0.999)).rgb;
              vec3 b7 = texture2D(uScene, clamp(uv + uTexel * vec2(-r2, -r2), 0.001, 0.999)).rgb;
              vec3 bloom = (max(b0 - bt1, 0.0) + max(b1 - bt1, 0.0) + max(b2 - bt1, 0.0) + max(b3 - bt1, 0.0)) * 0.16
                         + (max(b4 - bt2, 0.0) + max(b5 - bt2, 0.0) + max(b6 - bt2, 0.0) + max(b7 - bt2, 0.0)) * 0.12;
              col += bloom * mix(0.26, 0.07, uTheme);
            }

            if (ringGlow > 0.001) col += vec3(0.88, 0.95, 1.0) * ringGlow * 0.34;
            col += vec3(1.0, 0.97, 0.92) * uFlashWhite * 0.22;
            vec3 hi = max(col - 0.86, 0.0);
            col = min(col, 0.86) + hi / (1.0 + hi * 1.5);

            if (uRedPulse > 0.001) {
              vec2 rp = vUv - 0.5;
              float edge = smoothstep(0.18, 0.65, length(rp));
              col = mix(col, vec3(0.75, 0.08, 0.14), clamp(edge * uRedPulse, 0.0, 0.55));
            }

            if (uEnableImpact > 0.5 && uImpact > 0.01) {
              float lum = dot(col, vec3(0.299, 0.587, 0.114));
              vec2 ePx = uTexel * 1.6;
              float lR = dot(texture2D(uScene, clamp(uv + vec2( ePx.x, 0.0), 0.001, 0.999)).rgb, vec3(0.299, 0.587, 0.114));
              float lL = dot(texture2D(uScene, clamp(uv + vec2(-ePx.x, 0.0), 0.001, 0.999)).rgb, vec3(0.299, 0.587, 0.114));
              float lU = dot(texture2D(uScene, clamp(uv + vec2(0.0,  ePx.y), 0.001, 0.999)).rgb, vec3(0.299, 0.587, 0.114));
              float lD = dot(texture2D(uScene, clamp(uv + vec2(0.0, -ePx.y), 0.001, 0.999)).rgb, vec3(0.299, 0.587, 0.114));
              float edgeInk = smoothstep(0.10, 0.34, length(vec2(lR - lL, lU - lD)));
              float ink = clamp(smoothstep(0.26, 0.42, lum) - edgeInk * 0.75, 0.0, 1.0);
              if (uImpactInv > 0.5) ink = 1.0 - ink;
              vec2 dc = (uv - uFocusUV) * vec2(uAspect, 1.0);
              float dist = length(dc);
              float ang = atan(dc.y, dc.x);
              float lane = floor((ang + 3.14159265) * 24.0);
              float h0 = fract(sin(lane * 127.1 + uImpactInv * 19.3) * 43758.5453);
              float h1 = fract(sin(lane * 269.5 + 7.1) * 43758.5453);
              float laneU = abs(fract((ang + 3.14159265) * 24.0) - 0.5) * 2.0;
              float strokeW = mix(0.22, 0.72, h0) * smoothstep(0.08, 0.48, dist);
              float speedLine = (1.0 - smoothstep(strokeW * 0.5, strokeW, laneU)) * smoothstep(0.14 + h1 * 0.14, 0.42 + h1 * 0.18, dist) * step(0.32, h0);
              float starX = exp(-abs(dc.y) * 42.0) * exp(-abs(dc.x) * 3.8);
              float starY = exp(-abs(dc.x) * 42.0) * exp(-abs(dc.y) * 5.2);
              float starCore = exp(-dist * dist * 65.0);
              float hitStar = clamp(starX + starY + starCore, 0.0, 1.0);
              float bw = clamp(ink + (uImpactInv > 0.5 ? (speedLine * 0.65 + hitStar * 0.95) : (-speedLine * 0.55 + hitStar * 0.85)), 0.0, 1.0);
              col = mix(col, vec3(bw * 0.98, bw * 0.96, bw * 0.92), uImpact);
            }

            vec2 vp = vUv - 0.5;
            float vig = 1.0 - dot(vp, vp) * uVignette;
            col *= clamp(vig, 0.35, 1.0);
            gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
          }
        `;

        // ---- Shader & Buffer Helpers ----
        function compile(type, src) {
          const s = gl.createShader(type);
          gl.shaderSource(s, src);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.warn("Stage1GL shader compile error:", gl.getShaderInfoLog(s));
            gl.deleteShader(s);
            return null;
          }
          return s;
        }
        function makeProg(vsSrc, fsSrc) {
          const vs = compile(gl.VERTEX_SHADER, vsSrc);
          const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
          if (!vs || !fs) return null;
          const p = gl.createProgram();
          gl.attachShader(p, vs);
          gl.attachShader(p, fs);
          gl.linkProgram(p);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
          if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
            console.warn("Stage1GL link error:", gl.getProgramInfoLog(p));
            gl.deleteProgram(p);
            return null;
          }
          return p;
        }
        function getULocs(prog, names) {
          const o = {};
          for (const n of names) o[n] = gl.getUniformLocation(prog, n);
          return o;
        }
        function getALocs(prog, names) {
          const o = {};
          for (const n of names) o[n] = gl.getAttribLocation(prog, n);
          return o;
        }
        function useAttribs(locs) {
          const want = new Set();
          for (const l of locs) if (l >= 0) want.add(l);
          enabledLocs.forEach((l) => {
            if (!want.has(l)) { gl.disableVertexAttribArray(l); enabledLocs.delete(l); }
          });
          want.forEach((l) => {
            if (!enabledLocs.has(l)) { gl.enableVertexAttribArray(l); enabledLocs.add(l); }
          });
        }

        function ensureFBO(w, h) {
          if (!gl || (fbo && fboW === w && fboH === h)) return;
          fboW = w; fboH = h;
          if (fboTex) gl.deleteTexture(fboTex);
          if (fbo) gl.deleteFramebuffer(fbo);
          fboTex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, fboTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          fbo = gl.createFramebuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        function initGL() {
          if (ready) return true;
          glCvs = glCvs || document.getElementById("stage1-gl-canvas");
          if (!glCvs) return false;
          if (!initTried) {
            initTried = true;
            glCvs.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              ready = false;
              texCache.clear();
              enabledLocs.clear();
              fbo = null; fboTex = null; fboW = 0; fboH = 0;
              syncVisibility(false);
            });
            glCvs.addEventListener("webglcontextrestored", () => {
              ready = false;
              initGL();
            });
          }
          try {
            gl = glCvs.getContext("webgl", { alpha: false, antialias: true, premultipliedAlpha: false })
              || glCvs.getContext("experimental-webgl", { alpha: false, antialias: true, premultipliedAlpha: false });
          } catch (e) { gl = null; }
          if (!gl) return false;

          pWorld = makeProg(VS_WORLD, FS_WORLD);
          pMist = makeProg(VS_WORLD, FS_MIST);
          pRibbon = makeProg(VS_RIBBON, FS_RIBBON);
          pPart = makeProg(VS_PART, FS_PART);
          pPost = makeProg(VS_POST, FS_POST);
          pVfx = makeProg(VS_WORLD, FS_VFX);
          if (!pWorld || !pMist || !pRibbon || !pPart || !pPost || !pVfx) return false;

          uWorld = getULocs(pWorld, [
            "uVP", "uTex", "uAlpha", "uFlash", "uFlipX", "uMirrorX", "uUvScaleX", "uUvScaleY", "uUvOffX",
            "uTint", "uAmbient", "uFogAmt", "uFogCol", "uIsFloor", "uIsReflect", "uIsShadow", "uLightOn", "uRimStr",
            "uAddFx", "uHueShift", "uCharShade", "uTheme", "uS3", "uS4", "uS5", "uS6", "uS7", "uHole", "uClipY", "uTime", "uLightPos[0]", "uLightCol[0]"
          ]);
          uMist = getULocs(pMist, ["uVP", "uTime", "uSeed", "uAlpha", "uColor", "uLightPos[0]", "uLightCol[0]", "uActor0", "uActor1", "uBurst"]);
          uRibbon = getULocs(pRibbon, ["uVP", "uTime", "uInkMode", "uSeed"]);
          uPart = getULocs(pPart, ["uVP"]);
          uPost = getULocs(pPost, [
            "uScene", "uTexel", "uAspect", "uFocusUV", "uEnableShock", "uEnableImpact", "uEnableDof", "uBlend25d",
            "uShock0", "uShock1", "uChroma", "uZoomBlur", "uImpact", "uImpactInv", "uFlashWhite", "uRedPulse", "uVignette", "uTheme"
          ]);
          uVfx = getULocs(pVfx, ["uVP", "uTime", "uKind", "uAge", "uParam", "uColA", "uColB", "uInk"]);

          aWorld = getALocs(pWorld, ["aPos", "aUv"]);
          aMist = getALocs(pMist, ["aPos", "aUv"]);
          aRibbon = getALocs(pRibbon, ["aPos", "aUv", "aCol"]);
          aPart = getALocs(pPart, ["aPos", "aUv", "aCol", "aKind"]);
          aPost = getALocs(pPost, ["aPos"]);
          aVfx = getALocs(pVfx, ["aPos", "aUv"]);

          quadVbo = gl.createBuffer();
          ribbonVbo = gl.createBuffer();
          partVbo = gl.createBuffer();
          postVbo = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, postVbo);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

          ready = true;
          resize();
          return true;
        }

        function getTex(img, wantRepeat) {
          if (!ready || !img || !img.complete || !img.naturalWidth) return null;
          let rec = texCache.get(img);
          if (rec && rec.src === img.src && rec.w === img.naturalWidth && rec.h === img.naturalHeight) return rec;
          if (rec) { try { gl.deleteTexture(rec.tex); } catch (e) { } }
          const t = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          try {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          } catch (e) {
            gl.deleteTexture(t);
            return null;
          }
          const w = img.naturalWidth, h = img.naturalHeight;
          const wrap = (wantRepeat && isPOT(w) && isPOT(h)) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
          rec = { tex: t, w, h, src: img.src, repeat: wrap === gl.REPEAT };
          texCache.set(img, rec);
          return rec;
        }

        function getS5WashTex() {
          if (!ready || !gl) return null;
          if (s5WashTex) return s5WashTex;
          const W = 128, data = new Uint8Array(W * 4);
          const stops = [
            [0.00, 90, 10, 90, 0],
            [0.22, 120, 20, 120, 217],
            [0.50, 255, 140, 225, 242],
            [0.78, 120, 20, 120, 217],
            [1.00, 90, 10, 90, 0]
          ];
          for (let i = 0; i < W; i++) {
            const t = i / (W - 1);
            let s0 = stops[0], s1 = stops[stops.length - 1];
            for (let k = 0; k < stops.length - 1; k++) {
              if (t >= stops[k][0] && t <= stops[k + 1][0]) { s0 = stops[k]; s1 = stops[k + 1]; break; }
            }
            const u = s1[0] > s0[0] ? (t - s0[0]) / (s1[0] - s0[0]) : 0;
            const o = i * 4;
            data[o] = Math.round(lerp(s0[1], s1[1], u));
            data[o + 1] = Math.round(lerp(s0[2], s1[2], u));
            data[o + 2] = Math.round(lerp(s0[3], s1[3], u));
            data[o + 3] = Math.round(lerp(s0[4], s1[4], u));
          }
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          s5WashTex = tex;
          return tex;
        }

        function releaseStageTextures() {
          if (morphTex && gl) { try { gl.deleteTexture(morphTex); } catch (e) { } }
          morphTex = null; morphDirRef = null; morphThr = null;
          if (s5WashTex && gl) { try { gl.deleteTexture(s5WashTex); } catch (e) { } }
          s5WashTex = null;
          if (!ready) { texCache.clear(); return; }
          const mcImgs = new Set();
          if (typeof MC_IMGS !== "undefined") Object.values(MC_IMGS).forEach(im => { if (im) mcImgs.add(im); });
          if (typeof MCR_IMGS !== "undefined") MCR_IMGS.forEach(im => { if (im) mcImgs.add(im); });
          if (typeof MCI_IMGS !== "undefined") MCI_IMGS.forEach(im => { if (im) mcImgs.add(im); });
          for (const [im, rec] of texCache.entries()) {
            if (mcImgs.has(im)) continue;
            try { gl.deleteTexture(rec.tex); } catch (e) { }
            texCache.delete(im);
          }
        }

        function resize() {
          if (!glCvs) glCvs = document.getElementById("stage1-gl-canvas");
          if (!glCvs) return;
          const w = Math.max(320, canvas.width || 1280);
          const h = Math.max(180, canvas.height || 720);
          if (glCvs.width !== w || glCvs.height !== h) {
            glCvs.width = w;
            glCvs.height = h;
          }
          if (ready) ensureFBO(w, h);
        }

        function syncVisibility(on) {
          if (!glCvs) glCvs = document.getElementById("stage1-gl-canvas");
          if (!glCvs) return;
          const want = !!on;
          if (want === isShown) return;
          isShown = want;
          glCvs.style.display = want ? "block" : "none";
        }

        // ---- VFX State ----
        const fx = {
          time: 0,
          blend25d: 1.0,
          yawKick: 0,
          pitchKick: 0,
          zoomBoost: 0,
          chroma: 0,
          zoomBlur: 0,
          impactT: 0,
          impactMax: 0.07,
          impactInv: 0,
          flashWhite: 0,
          focusW: [0, 1.5, 0],
          shocks: [],
          ribbons: [],
          inkArcs: [],
          fissures: [],
          slashHits: [],
          vfxQuads: [],
          bagua2A: 0,
          bagua4A: 0,
          bagua8A: 0,
          s8DemonMix: 0,
          s8TribMix: 0,
          s8EyeRage: 0,
          particles: [],
          lights: [],
          leaves: []
        };
        let lastVP = null, lastCanvasW = 1280, lastCanvasH = 720, lastHalfVisH = 3.65;
        let lastLightPos = new Float32Array(12), lastLightCol = new Float32Array(16), lastFogCol = [0.18, 0.24, 0.34];

        function initLeaves(cx3) {
          fx.leaves.length = 0;
          for (let i = 0; i < 36; i++) {
            fx.leaves.push({
              x: cx3 + (Math.random() - 0.5) * 24,
              y: 0.4 + Math.random() * 6.5,
              z: -4.2 + Math.random() * 5.8,
              vx: -0.35 - Math.random() * 0.65,
              vy: -0.20 - Math.random() * 0.34,
              size: 0.055 + Math.random() * 0.085,
              phase: Math.random() * Math.PI * 2,
              ember: i % 5 === 0
            });
          }
        }
        initLeaves(-3.8);

        let hubEmberAcc = 0, hubWispAcc = 0;
        function reset(preload) {
          fx.shocks.length = 0;
          fx.ribbons.length = 0;
          fx.inkArcs.length = 0;
          fx.fissures.length = 0;
          fx.slashHits.length = 0;
          fx.vfxQuads.length = 0;
          fx.bagua2A = 0;
          fx.bagua4A = 0;
          fx.bagua8A = 0;
          fx.s8DemonMix = 0;
          fx.s8TribMix = 0;
          fx.s8EyeRage = 0;
          fx.s9P2Mix = 0;
          fx.s9UltMix = 0;
          fx.particles.length = 0;
          fx.lights.length = 0;
          morphDirRef = null; morphThr = null;
          fx.blend25d = 1.0;
          fx.chroma = 0; fx.zoomBlur = 0; fx.impactT = 0; fx.flashWhite = 0;
          fx.zoomBoost = 0; fx.yawKick = 0; fx.pitchKick = 0;
          hubEmberAcc = 0; hubWispAcc = 0;
          const leafCX = (typeof Game !== "undefined" && Game.mode === "hub")
            ? to3DX(-640)
            : to3DX((Game.camera && Game.camera.x != null ? Game.camera.x : 580) + Config.baseWidth * 0.5);
          initLeaves(leafCX);
          if (preload && typeof getBgArt === "function") {
            const stId = typeof Game !== "undefined" && Game._loadedStage ? Game._loadedStage : (typeof Boss !== "undefined" ? Boss.stageId : 1);
            const isH = typeof Game !== "undefined" && Game.mode === "hub";
            if (isH || stId === 1) {
              ["arena1_25d_sky", "arena1_25d_mid", "arena1_25d_floor", "arena1_25d_fg", "hub_fire_base", "hub_gate", "hub_gate_front", "hub_shimei_1", "hub_shimei_2", "hub_shimei_3", "hub_shimei_4"].forEach(getBgArt);
            }
            if (stId === 2 || isH) {
              ["arena2_25d_sky", "arena2_25d_mid", "arena2_25d_floor", "arena2_fg"].forEach(getBgArt);
            }
            if (stId === 3 || isH) {
              ["arena3_25d_sky", "arena3_25d_mid", "arena3_25d_floor", "arena3_fg"].forEach(getBgArt);
            }
            if (stId === 4 || isH) {
              ["arena4_25d_sky", "arena4_25d_spirit", "arena4_25d_mid", "arena4_25d_floor", "arena4_fg"].forEach(getBgArt);
            }
            if (stId === 5 || isH) {
              ["arena5_25d_sky", "arena5_25d_mid", "arena5_25d_floor", "arena5_fg"].forEach(getBgArt);
            }
            if (stId === 6 || isH) {
              ["arena6_25d_sky", "arena6_25d_mid", "arena6_25d_floor", "arena6_fg", "arena6_25d_avatar"].forEach(getBgArt);
            }
            if (stId === 7 || isH) {
              ["arena7_25d_sky", "arena7_25d_mid", "arena7_25d_floor", "arena7_fg"].forEach(getBgArt);
            }
            if (stId === 8 || isH) {
              ["arena8_25d_sky", "arena8_25d_mid", "arena8_25d_floor", "arena8_fg"].forEach(getBgArt);
            }
            if (stId === 9 || isH) {
              ["arena9_25d_sky", "arena9_25d_mid", "arena9_25d_floor", "arena9_fg"].forEach(getBgArt);
            }
          }
          if (preload && typeof fxSheet === "function") {
            fxSheet("campfire");
            fxSheet("xtz");
          }
        }

        function onEnterBattle(isS1) {
          if (!isS1) return;
          initGL();
          resize();
          reset(true);
          fx.blend25d = 1.0;
        }

        function isActive() {
          if (typeof Boss === "undefined" || typeof Game === "undefined" || typeof Tune === "undefined") return false;
          const is25dStage = Boss.stageId >= 1 && Boss.stageId <= 9;
          const okMode = Game.mode === "hub" || (is25dStage && (Game.mode === "battle" || Game.mode === "enter"));
          if (!okMode) return false;
          if (Tune.v("s1_25d") < 0.5) return false;
          return initGL();
        }

        // ---- VFX Spawners ----
        function spawnShock(wx, wy, strength, maxR, dur) {
          const x = to3DX(wx), y = to3DY(wy);
          fx.focusW[0] = x; fx.focusW[1] = y; fx.focusW[2] = 0;
          fx.shocks.unshift({ wx: x, wy: y, wz: 0, r: 0.015, maxR: maxR || 0.65, life: dur || 0.44, maxLife: dur || 0.44, strength: strength || 1.0 });
          if (fx.shocks.length > 2) fx.shocks.pop();
        }
        function addLight(wx, wy, wz, r, g, b, rad, life) {
          fx.lights.unshift({ x: to3DX(wx), y: to3DY(wy), z: wz || 0.4, r, g, b, rad, life, maxLife: life });
          if (fx.lights.length > 4) fx.lights.pop();
        }
        function addImpact(dur, inv) {
          fx.impactT = Math.max(fx.impactT, dur || 0.065);
          fx.impactMax = Math.max(0.03, dur || 0.065);
          fx.impactInv = inv ? 1 : 0;
        }
        function spawnArcRibbon(cx, cy, cz, rx, ry, a0, a1, facing, color, width, dur, tiltZ, opts) {
          const segs = 22, pts = [];
          for (let i = 0; i <= segs; i++) {
            const u = i / segs, ang = lerp(a0, a1, u);
            pts.push([cx + Math.cos(ang) * rx * facing, cy + Math.sin(ang) * ry, cz + Math.sin(u * Math.PI) * 0.22 * (tiltZ || 0)]);
          }
          const o = opts || {};
          fx.ribbons.push({
            pts, color, life: dur || 0.28, maxLife: dur || 0.28, width: width || 0.44,
            mode: o.mode || 0, add: o.add !== false, seed: o.seed != null ? o.seed : Math.random() * 12
          });
          if (fx.ribbons.length > 22) fx.ribbons.shift();
        }
        function spawnLineRibbon(x0, y0, z0, x1, y1, z1, color, width, dur, opts) {
          const segs = 10, pts = [];
          for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            pts.push([lerp(x0, x1, u), lerp(y0, y1, u), lerp(z0, z1, u)]);
          }
          const o = opts || {};
          fx.ribbons.push({
            pts, color, life: dur || 0.38, maxLife: dur || 0.38, width: width || 0.38,
            mode: o.mode || 0, add: o.add !== false, seed: o.seed != null ? o.seed : Math.random() * 12
          });
          if (fx.ribbons.length > 22) fx.ribbons.shift();
        }
        function spawnInkArcs(wx, wy, wz, opts) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const o = opts || {};
          fx.inkArcs.push({
            cx: to3DX(wx), cy: to3DY(wy), cz: wz || 0.16,
            radius: o.radius || 1.25,
            speed: o.speed || 1.0,
            dur: o.dur || 0.34,
            age: 0,
            count: o.count || 6,
            seed: Math.random() * 31.4,
            inkCol: o.inkCol || [0.04, 0.03, 0.07, 0.90],
            accentCol: o.accentCol || null
          });
          if (fx.inkArcs.length > 16) fx.inkArcs.shift();
        }
        function spawnRendSlash(wx0, wy0, wx1, wy1, wz, col, width, dur) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const x0 = to3DX(wx0), y0 = to3DY(wy0), x1 = to3DX(wx1), y1 = to3DY(wy1);
          const z = wz || 0.24, w = width || 0.44, d = dur || 0.38, sd = Math.random() * 16;
          spawnLineRibbon(x0, y0, z - 0.01, x1, y1, z - 0.01, [0.04, 0.03, 0.07, 0.95], w * 1.22, d * 1.08, { mode: 1, add: false, seed: sd });
          spawnLineRibbon(x0, y0, z, x1, y1, z, col || [0.76, 0.92, 1.0, 1.0], w, d, { mode: 2, add: true, seed: sd + 1.3 });
        }
        function spawnFissure(wx, gy, width3D, opts) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const o = opts || {};
          fx.fissures.push({
            x: to3DX(wx),
            z: o.z != null ? o.z : 0.02,
            w: width3D || 3.0,
            d: (width3D || 3.0) * 0.38,
            life: o.dur || 1.6,
            maxLife: o.dur || 1.6,
            col: o.col || [1.0, 0.34, 0.14]
          });
          if (fx.fissures.length > 8) fx.fissures.shift();
        }
        function spawnSparks3D(wx, wy, wz, count, col, spdMin, spdMax, kind) {
          const x = to3DX(wx), y = to3DY(wy);
          for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const elev = (Math.random() - 0.35) * 1.4;
            const spd = lerp(spdMin || 3, spdMax || 9, Math.random());
            fx.particles.push({
              x, y, z: wz + (Math.random() - 0.5) * 0.45,
              vx: Math.cos(ang) * spd,
              vy: Math.abs(Math.sin(ang)) * spd * 0.8 + elev * 2.5,
              vz: (Math.random() - 0.5) * spd * 0.55,
              size: 0.06 + Math.random() * 0.11,
              stretch: (kind || 0) === 0 ? 0.055 : 0,
              life: 0.24 + Math.random() * 0.36,
              maxLife: 0.6,
              col, kind: kind || 0, grav: kind === 1 ? 14 : 11, bounce: true
            });
          }
          if (fx.particles.length > 260) fx.particles.splice(0, fx.particles.length - 260);
        }
        function spawnStarburst(wx, wy, wz, size, col, dur) {
          fx.particles.push({
            x: to3DX(wx), y: to3DY(wy), z: wz || 0.15, vx: 0, vy: 0, vz: 0,
            size, stretch: 0, life: dur || 0.24, maxLife: dur || 0.24,
            col, kind: 2, grav: 0, bounce: false
          });
        }

        function spawnFierceSlash(cx, cy, cz, rx, ry, a0, a1, facing, opts) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const o = opts || {};
          const segs = 26, pts = [], ptsEdge = [];
          const tiltZ = o.tiltZ != null ? o.tiltZ : 1.1;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs, ang = lerp(a0, a1, u);
            const zOff = Math.sin(u * Math.PI) * 0.28 * tiltZ;
            pts.push([cx + Math.cos(ang) * rx * facing, cy + Math.sin(ang) * ry, cz + zOff]);
            if (o.edgeCol) ptsEdge.push([cx + Math.cos(ang) * (rx * 1.04) * facing, cy + Math.sin(ang) * (ry * 1.04), cz + zOff + 0.015]);
          }
          const w = o.width || 0.46, d = o.dur || 0.30, sd = Math.random() * 14.0;
          fx.ribbons.push({
            pts, color: o.inkCol || [0.05, 0.04, 0.07, 0.90],
            life: d * 1.12, maxLife: d * 1.12, width: w * 1.24, mode: 3.0, add: false, seed: sd
          });
          fx.ribbons.push({
            pts, color: o.mainCol || [0.24, 0.86, 1.0, 1.0],
            life: d, maxLife: d, width: w, mode: 4.0, add: true, seed: sd + 1.1
          });
          if (o.edgeCol) {
            fx.ribbons.push({
              pts: ptsEdge, color: o.edgeCol,
              life: d * 0.92, maxLife: d * 0.92, width: w * 0.52, mode: 4.0, add: true, seed: sd + 2.7
            });
          }
          while (fx.ribbons.length > 34) fx.ribbons.shift();
        }
        function spawnSlashHit(wx, wy, opts) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const o = opts || {};
          fx.slashHits.push({
            x: to3DX(wx), y: to3DY(wy), z: o.z || 0.26,
            size: o.size || 1.6,
            angle: o.angle != null ? o.angle : -0.45,
            age: 0, dur: o.dur || 0.36, seed: Math.random() * 19.0,
            colA: o.colA || [0.92, 0.14, 0.18, 1.0],
            colB: o.colB || [1.0, 0.86, 0.36, 1.2],
            ink: o.ink || [0.05, 0.03, 0.06, 0.92]
          });
          if (fx.slashHits.length > 14) fx.slashHits.shift();
        }

        // ---- Combat Event Hooks ----
        function onPlayerSlash(step, isRiposte, isCharged, isDive) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const dir = Player.facing;
          const mx = to3DX(Player.x), my = to3DY(Player.y - 105);
          if (isCharged) {
            spawnFierceSlash(mx + dir * 0.92, my + 0.10, 0.22, 2.85, 2.05, 1.48, -1.24, dir, {
              mainCol: [1.0, 0.74, 0.20, 1.0], edgeCol: [0.18, 0.92, 1.0, 0.95],
              inkCol: [0.14, 0.03, 0.05, 0.92], width: 0.66, dur: 0.40, tiltZ: 1.25
            });
            spawnFierceSlash(mx + dir * 0.74, my + 0.14, 0.18, 2.28, 1.72, -1.10, 1.32, dir, {
              mainCol: [0.36, 0.90, 1.0, 0.92], inkCol: [0.06, 0.04, 0.09, 0.72],
              width: 0.38, dur: 0.34, tiltZ: -0.95
            });
            spawnFissure(Player.x + dir * 130, Config.groundY, 3.0, { col: [1.0, 0.76, 0.24], dur: 1.2 });
            spawnSparks3D(Player.x + dir * 110, Player.y - 110, 0.18, 14, [1.0, 0.84, 0.32, 1.0], 4, 11, 0);
            spawnSparks3D(Player.x + dir * 110, Player.y - 105, 0.14, 6, [0.06, 0.04, 0.07, 0.90], 2, 7, 1);
            addLight(Player.x + dir * 120, Player.y - 120, 0.55, 1.15, 0.85, 0.32, 6.2, 0.35);
            fx.zoomBoost = Math.max(fx.zoomBoost, 0.08);
          } else if (isDive) {
            spawnLineRibbon(mx, my + 0.82, 0.19, mx + dir * 0.35, 0.08, 0.19, [0.06, 0.04, 0.08, 0.88], 0.58, 0.34, { mode: 3, add: false });
            spawnLineRibbon(mx, my + 0.82, 0.21, mx + dir * 0.35, 0.08, 0.21, [1.0, 0.86, 0.32, 1.0], 0.46, 0.30, { mode: 4, add: true });
            addLight(Player.x, Player.y - 80, 0.5, 1.0, 0.82, 0.32, 5.0, 0.26);
          } else if (isRiposte || step === 3) {
            spawnFierceSlash(mx + dir * 0.94, my + 0.04, 0.23, 2.55, 1.55, 1.48, -1.20, dir, {
              mainCol: [1.0, 0.82, 0.30, 1.0], edgeCol: [0.28, 0.92, 1.0, 0.90],
              inkCol: [0.06, 0.04, 0.08, 0.88], width: 0.54, dur: 0.34, tiltZ: 1.35
            });
            spawnFissure(Player.x + dir * 105, Config.groundY, 2.2, { col: [0.56, 0.88, 1.0], dur: 0.85 });
            addLight(Player.x + dir * 110, Player.y - 110, 0.5, 1.05, 0.82, 0.35, 5.2, 0.24);
          } else if (step === 2) {
            spawnFierceSlash(mx + dir * 0.82, my + 0.02, 0.22, 2.15, 1.55, -1.15, 1.28, dir, {
              mainCol: [0.28, 0.88, 1.0, 0.98], edgeCol: [0.82, 0.98, 1.0, 0.82],
              inkCol: [0.05, 0.04, 0.09, 0.82], width: 0.44, dur: 0.28, tiltZ: -1.2
            });
            addLight(Player.x + dir * 90, Player.y - 110, 0.45, 0.38, 0.82, 1.10, 4.6, 0.20);
          } else {
            spawnFierceSlash(mx + dir * 0.80, my + 0.05, 0.22, 2.10, 1.58, 1.42, -0.98, dir, {
              mainCol: [0.24, 0.84, 1.0, 0.98], edgeCol: [0.95, 0.90, 0.55, 0.72],
              inkCol: [0.05, 0.04, 0.09, 0.82], width: 0.42, dur: 0.28, tiltZ: 1.2
            });
            addLight(Player.x + dir * 90, Player.y - 110, 0.45, 0.35, 0.78, 1.05, 4.4, 0.18);
          }
        }
        function onBossSlash(moveType, perilType) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const dir = Boss.facing;
          const bx = to3DX(Boss.x), by = to3DY(Boss.y - 145);
          const isS2 = Boss.stageId === 2;
          const isS3 = Boss.stageId === 3;
          const isS4 = Boss.stageId === 4;
          const isS5 = Boss.stageId === 5;
          const isS6 = Boss.stageId === 6;
          const isS7 = Boss.stageId === 7;
          const isS8 = Boss.stageId === 8;
          const isS9 = Boss.stageId === 9;
          const isS8C = isS8 && (Boss.stance === "C" || Boss._form >= 3);
          const isS8B = isS8 && !isS8C && (Boss.stance === "B" || Config.bossPhase >= 2);
          const isS3B = isS3 && Boss.stance === "B";
          const isS5B = isS5 && Boss.stance === "B";
          const wMul = isS5B ? 1.35 : (isS3B || isS8C) ? 1.25 : isS8B ? 1.18 : (isS6 || isS7 || isS8 || isS9) ? 1.15 : 1.0;
          if (perilType === "thrust") {
            const col = isS9 ? [0.94, 0.16, 0.26, 0.98] : isS8 ? (isS8C ? [0.82, 0.42, 1.0, 0.98] : isS8B ? [0.96, 0.18, 0.48, 0.96] : [0.38, 0.88, 1.0, 0.96]) : isS7 ? [1.0, 0.84, 0.34, 0.96] : isS6 ? [0.96, 0.18, 0.30, 0.96] : isS5 ? (isS5B ? [1.0, 0.26, 0.42, 0.96] : [0.92, 0.24, 0.56, 0.96]) : isS4 ? [1.0, 0.28, 0.36, 0.96] : isS3 ? (isS3B ? [1.0, 0.44, 0.18, 0.96] : [1.0, 0.30, 0.44, 0.96]) : (isS2 ? [1.0, 0.28, 0.46, 0.96] : [1.0, 0.30, 0.22, 0.96]);
            const lc = isS9 ? [1.02, 0.20, 0.30] : isS8 ? (isS8C ? [0.96, 0.62, 1.22] : isS8B ? [1.02, 0.20, 0.52] : [0.36, 0.84, 1.08]) : isS7 ? [1.02, 0.82, 0.32] : isS6 ? [0.92, 0.18, 0.28] : isS5 ? (isS5B ? [0.92, 0.22, 0.34] : [0.78, 0.20, 0.52]) : isS4 ? [0.82, 0.24, 0.30] : isS3 ? (isS3B ? [0.78, 0.32, 0.14] : [0.72, 0.24, 0.38]) : (isS2 ? [0.70, 0.20, 0.32] : [1.25, 0.28, 0.16]);
            const tx1 = bx + dir * (isS5B ? 4.4 : 3.8);
            spawnLineRibbon(bx, by + 0.15, 0.20, tx1, by + 0.1, 0.20, [0.06, 0.03, 0.07, 0.88], 0.56 * wMul, 0.32, { mode: 3, add: false });
            spawnLineRibbon(bx, by + 0.15, 0.22, tx1, by + 0.1, 0.22, col, 0.46 * wMul, 0.28, { mode: 4, add: true });
            addLight(Boss.x + dir * 180, Boss.y - 140, 0.5, lc[0], lc[1], lc[2], 5.8, 0.26);
          } else if (perilType === "sweep") {
            const col = isS9 ? [0.94, 0.16, 0.26, 0.98] : isS8 ? (isS8C ? [0.82, 0.42, 1.0, 0.98] : isS8B ? [0.96, 0.18, 0.48, 0.96] : [0.38, 0.88, 1.0, 0.96]) : isS7 ? [1.0, 0.82, 0.32, 0.96] : isS6 ? [0.96, 0.18, 0.30, 0.96] : isS5 ? (isS5B ? [1.0, 0.26, 0.42, 0.96] : [0.92, 0.24, 0.56, 0.96]) : isS4 ? [1.0, 0.28, 0.36, 0.96] : isS3 ? (isS3B ? [1.0, 0.44, 0.18, 0.96] : [1.0, 0.30, 0.44, 0.96]) : (isS2 ? [1.0, 0.26, 0.48, 0.96] : [1.0, 0.24, 0.18, 0.96]);
            const lc = isS9 ? [1.02, 0.20, 0.30] : isS8 ? (isS8C ? [0.96, 0.62, 1.22] : isS8B ? [1.02, 0.20, 0.52] : [0.36, 0.84, 1.08]) : isS7 ? [1.02, 0.80, 0.30] : isS6 ? [0.92, 0.18, 0.28] : isS5 ? (isS5B ? [0.92, 0.22, 0.34] : [0.78, 0.20, 0.52]) : isS4 ? [0.82, 0.24, 0.30] : isS3 ? (isS3B ? [0.78, 0.32, 0.14] : [0.70, 0.22, 0.38]) : (isS2 ? [0.68, 0.18, 0.34] : [1.20, 0.24, 0.14]);
            spawnFierceSlash(bx + dir * 0.4, 0.55, 0.24, isS5B ? 3.8 : 3.0, 0.78, 1.25, -1.2, dir, {
              mainCol: col, inkCol: [0.06, 0.03, 0.07, 0.88], width: 0.52 * wMul, dur: 0.34, tiltZ: 1.15
            });
            addLight(Boss.x + dir * 120, Config.groundY - 70, 0.5, lc[0], lc[1], lc[2], 6.2, 0.30);
          } else {
            const col = isS9 ? [0.94, 0.16, 0.26, 0.98] : isS8 ? (isS8C ? [0.82, 0.42, 1.0, 0.98] : isS8B ? [0.96, 0.18, 0.48, 0.96] : [0.38, 0.88, 1.0, 0.96]) : isS7 ? (Config.bossPhase === 2 ? [0.42, 0.94, 0.96, 0.96] : [1.0, 0.86, 0.40, 0.96]) : isS6 ? [0.94, 0.20, 0.32, 0.96] : isS5 ? (isS5B ? [1.0, 0.26, 0.42, 0.96] : [0.92, 0.24, 0.56, 0.96]) : isS4 ? [0.66, 0.92, 1.0, 0.96] : isS3 ? (isS3B ? [1.0, 0.44, 0.18, 0.96] : [0.68, 0.78, 1.0, 0.94]) : (isS2 ? [0.36, 0.92, 0.86, 0.92] : [0.98, 0.36, 0.22, 0.92]);
            const lc = isS9 ? [1.02, 0.20, 0.30] : isS8 ? (isS8C ? [0.96, 0.62, 1.22] : isS8B ? [1.02, 0.20, 0.52] : [0.36, 0.84, 1.08]) : isS7 ? (Config.bossPhase === 2 ? [0.32, 0.88, 0.94] : [1.00, 0.82, 0.36]) : isS6 ? [0.88, 0.18, 0.28] : isS5 ? (isS5B ? [0.92, 0.22, 0.34] : [0.78, 0.20, 0.52]) : isS4 ? [0.42, 0.72, 0.92] : isS3 ? (isS3B ? [0.78, 0.32, 0.14] : [0.38, 0.48, 0.78]) : (isS2 ? [0.22, 0.56, 0.50] : [1.05, 0.34, 0.18]);
            spawnFierceSlash(bx + dir * (isS5B ? 1.15 : 0.65), by + (isS5B ? 0.55 : 0.1), 0.22, isS5B ? 3.2 : 2.45, isS5B ? 2.2 : 1.85, 1.38, -1.0, dir, {
              mainCol: col, inkCol: [0.06, 0.03, 0.07, 0.85], width: 0.46 * wMul, dur: 0.29, tiltZ: 1.05
            });
            addLight(Boss.x + dir * 130, Boss.y - 140, 0.45, lc[0], lc[1], lc[2], 5.2, 0.22);
          }
        }
        function onBossHit(wx, wy, kind, dir) {
          if (!isActive()) return;
          const heavy = kind === "heavy", guard = kind === "block";
          if (heavy) {
            spawnShock(wx, wy, 0.95, 0.55, 0.38);
            spawnInkArcs(wx, wy, 0.16, { radius: 1.15, count: 6, dur: 0.30, accentCol: [1.0, 0.85, 0.40, 0.72] });
            spawnSlashHit(wx, wy, { size: 2.15, angle: dir >= 0 ? -0.46 : 0.46, dur: 0.36, colA: [0.94, 0.16, 0.22, 1.0], colB: [1.0, 0.82, 0.28, 1.3], ink: [0.05, 0.03, 0.06, 0.92] });
            spawnSparks3D(wx, wy, 0.15, 22, [1.0, 0.85, 0.40, 1.0], 4, 11, 0);
            spawnSparks3D(wx, wy, 0.12, 8, [0.06, 0.06, 0.08, 0.90], 2, 7, 1);
            spawnStarburst(wx, wy, 0.22, 0.62, [1.0, 0.92, 0.58, 1.0], 0.20);
            addLight(wx, wy, 0.55, 0.92, 0.68, 0.30, 5.2, 0.28);
            fx.chroma = Math.max(fx.chroma, 0.65);
            fx.zoomBlur = Math.max(fx.zoomBlur, 0.38);
            fx.flashWhite = Math.max(fx.flashWhite, 0.16);
            fx.zoomBoost = Math.max(fx.zoomBoost, 0.06);
          } else if (!guard) {
            spawnSlashHit(wx, wy, { size: 1.38, angle: dir >= 0 ? -0.52 : 0.52, dur: 0.26, colA: [0.34, 0.88, 1.0, 0.95], colB: [0.96, 0.99, 1.0, 1.2], ink: [0.06, 0.08, 0.14, 0.72] });
            spawnSparks3D(wx, wy, 0.15, 11, [0.55, 0.90, 1.0, 1.0], 3, 8, 0);
            addLight(wx, wy, 0.5, 0.36, 0.68, 0.95, 4.2, 0.18);
            fx.chroma = Math.max(fx.chroma, 0.24);
          }
        }
        function onParry(wx, wy, dir) {
          if (!isActive()) return;
          spawnShock(wx, wy, 1.15, 0.66, 0.46);
          spawnInkArcs(wx, wy, 0.19, { radius: 1.35, count: 6, dur: 0.34, accentCol: [1.0, 0.88, 0.38, 0.85] });
          spawnSlashHit(wx, wy, { size: 2.25, angle: 0.35, dur: 0.34, colA: [1.0, 0.76, 0.18, 1.0], colB: [1.0, 0.98, 0.86, 1.35], ink: [0.16, 0.08, 0.02, 0.88] });
          spawnSparks3D(wx, wy, 0.18, 28, [1.0, 0.86, 0.34, 1.0], 5, 13, 0);
          spawnSparks3D(wx, wy, 0.12, 8, [0.05, 0.05, 0.08, 0.90], 2.5, 7, 1);
          spawnStarburst(wx, wy, 0.24, 0.85, [1.0, 0.92, 0.52, 1.0], 0.24);
          addLight(wx, wy, 0.65, 0.95, 0.70, 0.28, 6.2, 0.34);
          addImpact(0.060, 0);
          fx.chroma = Math.max(fx.chroma, 0.85);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.48);
          fx.flashWhite = Math.max(fx.flashWhite, 0.22);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.10);
          fx.yawKick = (dir >= 0 ? -1 : 1) * 0.055;
        }
        function onMikiri(wx, wy, dir) {
          if (!isActive()) return;
          spawnShock(wx, wy, 1.05, 0.60, 0.42);
          spawnSlashHit(wx, wy, { size: 2.15, angle: -0.42, dur: 0.34, colA: [0.22, 0.90, 1.0, 1.0], colB: [0.95, 1.0, 1.0, 1.35], ink: [0.04, 0.10, 0.18, 0.85] });
          spawnSparks3D(wx, wy, 0.18, 22, [0.35, 0.90, 1.0, 1.0], 4, 11, 0);
          spawnStarburst(wx, wy, 0.24, 0.82, [0.55, 0.95, 1.0, 1.0], 0.22);
          addLight(wx, wy, 0.60, 0.30, 0.72, 1.0, 6.0, 0.30);
          addImpact(0.055, 0);
          fx.chroma = Math.max(fx.chroma, 0.75);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.45);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.08);
        }
        function onArmorBreak(wx, wy, dir) {
          if (!isActive()) return;
          spawnShock(wx, wy, 1.22, 0.70, 0.48);
          spawnInkArcs(wx, wy, 0.20, { radius: 1.65, count: 9, dur: 0.38, accentCol: [1.0, 0.86, 0.35, 0.90] });
          spawnRendSlash(wx - (dir || 1) * 180, wy + 70, wx + (dir || 1) * 180, wy - 70, 0.24, [1.0, 0.86, 0.38, 1.0], 0.48, 0.38);
          spawnSlashHit(wx, wy, { size: 2.55, angle: -0.38, dur: 0.38, colA: [0.98, 0.28, 0.14, 1.0], colB: [1.0, 0.90, 0.36, 1.4], ink: [0.10, 0.03, 0.04, 0.92] });
          spawnSparks3D(wx, wy, 0.18, 28, [1.0, 0.84, 0.32, 1.0], 5, 12, 0);
          spawnStarburst(wx, wy, 0.25, 0.95, [1.0, 0.92, 0.56, 1.0], 0.26);
          addLight(wx, wy, 0.65, 0.98, 0.72, 0.28, 6.8, 0.38);
          addImpact(0.070, 1);
          fx.chroma = Math.max(fx.chroma, 0.90);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.56);
          fx.flashWhite = Math.max(fx.flashWhite, 0.28);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.11);
        }
        function onExecution(startWX, targetWX, facing, isJi) {
          if (!isActive()) return;
          const by = Boss.y - 125;
          spawnShock(Boss.x, by, 1.25, 0.82, 0.58);
          spawnInkArcs(Boss.x, by, 0.22, { radius: 1.95, count: 9, dur: 0.44, accentCol: [0.52, 0.92, 1.0, 0.85] });
          spawnRendSlash(startWX - facing * 140, by - 65, targetWX + facing * 180, by + 55, 0.26, [0.38, 0.88, 1.0, 0.95], 0.42, 0.48);
          spawnRendSlash(startWX - facing * 120, by + 45, targetWX + facing * 180, by - 75, 0.27, [1.0, 0.86, 0.32, 0.92], 0.40, 0.48);
          spawnSlashHit(Boss.x, by, { size: 2.75, angle: -0.44, dur: 0.42, colA: [0.96, 0.22, 0.24, 1.0], colB: [1.0, 0.88, 0.36, 1.4], ink: [0.05, 0.03, 0.06, 0.94] });
          spawnSlashHit(Boss.x, by, { size: 2.45, angle: 0.54, dur: 0.40, z: 0.28, colA: [0.32, 0.90, 1.0, 0.96], colB: [0.96, 0.99, 1.0, 1.35], ink: [0.04, 0.08, 0.14, 0.82] });
          if (isJi) {
            spawnRendSlash(Boss.x - facing * 380, by - 5, Boss.x + facing * 380, by - 5, 0.30, [1.0, 0.96, 0.88, 0.95], 0.48, 0.52);
          }
          spawnSparks3D(Boss.x, by, 0.22, 34, [1.0, 0.88, 0.42, 1.0], 5, 14, 0);
          spawnSparks3D(Boss.x, Boss.y - 110, 0.18, 14, [0.04, 0.04, 0.06, 0.92], 3, 9, 1);
          spawnStarburst(Boss.x, by, 0.30, 1.05, [0.82, 0.95, 1.0, 0.95], 0.32);
          addLight(Boss.x, Boss.y - 120, 0.75, 0.88, 0.72, 0.40, 7.0, 0.46);
          addImpact(0.075, 1);
          fx.chroma = 0.92;
          fx.zoomBlur = 0.65;
          fx.flashWhite = 0.32;
          fx.zoomBoost = 0.14;
          fx.yawKick = facing * 0.08;
        }
        function onPlayerHurt(heavy) {
          if (!isActive()) return;
          spawnShock(Player.x, Player.y - 95, heavy ? 1.1 : 0.65, heavy ? 0.62 : 0.42, heavy ? 0.42 : 0.30);
          spawnSparks3D(Player.x, Player.y - 95, 0.18, heavy ? 22 : 12, [1.0, 0.32, 0.24, 1.0], 3, 9, 0);
          addLight(Player.x, Player.y - 95, 0.55, 1.25, 0.26, 0.18, 5.8, 0.28);
          fx.chroma = Math.max(fx.chroma, heavy ? 0.92 : 0.52);
          fx.zoomBlur = Math.max(fx.zoomBlur, heavy ? 0.50 : 0.24);
          if (heavy) addImpact(0.06, 0);
        }
        function onBossImpact(wx, wy, isPhase) {
          if (!isActive()) return;
          const isS2 = Boss.stageId === 2;
          const isS3 = Boss.stageId === 3;
          const isS4 = Boss.stageId === 4;
          const isS5 = Boss.stageId === 5;
          const isS6 = Boss.stageId === 6;
          const isS7 = Boss.stageId === 7;
          const isS8 = Boss.stageId === 8;
          const isS9 = Boss.stageId === 9;
          const isS8C = isS8 && (Boss.stance === "C" || Boss._form >= 3);
          const isS8B = isS8 && !isS8C && (Boss.stance === "B" || Config.bossPhase >= 2);
          spawnShock(wx, wy, isPhase ? 1.32 : 1.05, isPhase ? 0.85 : 0.64, isPhase ? 0.56 : 0.44);
          spawnInkArcs(wx, wy, 0.18, { radius: isPhase ? 2.0 : 1.35, count: isPhase ? 9 : 6, dur: isPhase ? 0.42 : 0.32 });
          if (isS9) {
            spawnSparks3D(wx, wy, 0.16, isPhase ? 30 : 18, [0.98, 0.22, 0.32, 1.0], 4, 12.8, 0);
            spawnSparks3D(wx, wy, 0.16, isPhase ? 16 : 9, [0.80, 0.94, 1.0, 0.92], 3, 10.2, 3);
            addLight(wx, wy, 0.66, 1.12, 0.22, 0.34, isPhase ? 9.8 : 7.2, isPhase ? 0.60 : 0.38);
          } else if (isS8) {
            if (isS8C) {
              spawnSparks3D(wx, wy, 0.16, isPhase ? 32 : 20, [0.84, 0.48, 1.0, 1.0], 4, 13.0, 0);
              spawnSparks3D(wx, wy, 0.18, isPhase ? 18 : 10, [1.0, 0.92, 0.56, 0.94], 3.5, 11.0, 3);
              addLight(wx, wy, 0.68, 1.12, 0.68, 1.32, isPhase ? 10.2 : 7.4, isPhase ? 0.62 : 0.40);
            } else if (isS8B || isPhase) {
              spawnSparks3D(wx, wy, 0.16, isPhase ? 30 : 18, [0.98, 0.22, 0.52, 1.0], 4, 12.8, 0);
              spawnSparks3D(wx, wy, 0.15, isPhase ? 14 : 9, [0.18, 0.03, 0.12, 0.94], 3, 10.0, 1);
              addLight(wx, wy, 0.66, 1.12, 0.20, 0.56, isPhase ? 9.8 : 7.2, isPhase ? 0.60 : 0.38);
            } else {
              spawnSparks3D(wx, wy, 0.16, 18, [0.42, 0.90, 1.0, 1.0], 4, 12.0, 0);
              spawnSparks3D(wx, wy, 0.16, 9, [0.82, 0.96, 1.0, 0.90], 3, 9.8, 3);
              addLight(wx, wy, 0.65, 0.38, 0.86, 1.15, 7.0, 0.38);
            }
          } else if (isS7) {
            const p2X = isPhase || Config.bossPhase === 2;
            spawnSparks3D(wx, wy, 0.16, isPhase ? 30 : 18, p2X ? [0.42, 0.94, 0.96, 1.0] : [1.0, 0.86, 0.38, 1.0], 4, 12.5, 0);
            spawnSparks3D(wx, wy, 0.16, isPhase ? 16 : 9, p2X ? [0.68, 0.96, 0.94, 0.90] : [1.0, 0.96, 0.72, 0.88], 3, 10.0, 3);
            addLight(wx, wy, 0.65, p2X ? 0.32 : 1.08, p2X ? 0.88 : 0.86, p2X ? 0.96 : 0.34, isPhase ? 9.8 : 7.0, isPhase ? 0.60 : 0.38);
          } else if (isS6) {
            spawnSparks3D(wx, wy, 0.16, isPhase ? 30 : 18, isPhase ? [0.98, 0.24, 0.36, 1.0] : [0.98, 0.66, 0.80, 1.0], 4, 12.5, 0);
            spawnSparks3D(wx, wy, 0.16, isPhase ? 16 : 9, [0.16, 0.04, 0.08, 0.92], 3, 10.0, 1);
            addLight(wx, wy, 0.65, 0.98, 0.20, 0.32, isPhase ? 9.2 : 6.8, isPhase ? 0.58 : 0.38);
          } else if (isS5) {
            spawnSparks3D(wx, wy, 0.16, isPhase ? 30 : 18, isPhase ? [0.92, 0.38, 1.0, 1.0] : [1.0, 0.28, 0.44, 1.0], 4, 12.5, 0);
            spawnSparks3D(wx, wy, 0.16, isPhase ? 18 : 10, [0.22, 0.16, 0.20, 0.94], 3, 10.5, 3);
            addLight(wx, wy, 0.65, isPhase ? 0.85 : 0.96, isPhase ? 0.28 : 0.24, isPhase ? 1.0 : 0.36, isPhase ? 9.2 : 6.8, isPhase ? 0.58 : 0.38);
          } else if (isS4) {
            spawnSparks3D(wx, wy, 0.16, isPhase ? 26 : 16, [0.66, 0.94, 1.0, 1.0], 4, 12, 0);
            spawnSparks3D(wx, wy, 0.18, isPhase ? 18 : 10, [0.80, 0.94, 1.0, 0.94], 3, 10.5, 3);
            addLight(wx, wy, 0.65, 0.48, 0.80, 1.0, isPhase ? 8.8 : 6.4, isPhase ? 0.55 : 0.36);
          } else if (isS3) {
            if (isPhase || Boss.stance === "B") {
              spawnSparks3D(wx, wy, 0.15, isPhase ? 28 : 18, [1.0, 0.44, 0.18, 1.0], 4, 12, 0);
              spawnSparks3D(wx, wy, 0.10, isPhase ? 12 : 8, [0.06, 0.05, 0.07, 0.88], 2, 8, 1);
              addLight(wx, wy, 0.65, 0.82, 0.32, 0.14, isPhase ? 8.6 : 6.4, isPhase ? 0.55 : 0.36);
            } else {
              spawnSparks3D(wx, wy, 0.15, 16, [0.68, 0.78, 1.0, 1.0], 4, 11, 0);
              addLight(wx, wy, 0.65, 0.38, 0.48, 0.78, 6.2, 0.36);
            }
          } else if (isS2) {
            spawnSparks3D(wx, wy, 0.15, isPhase ? 26 : 16, [0.42, 0.96, 0.82, 1.0], 4, 11, 0);
            spawnSparks3D(wx, wy, 0.18, isPhase ? 18 : 10, [0.80, 0.72, 1.0, 0.92], 3, 10, 3);
            addLight(wx, wy, 0.65, 0.22, 0.65, 0.52, isPhase ? 8.2 : 6.2, isPhase ? 0.55 : 0.36);
          } else {
            spawnSparks3D(wx, wy, 0.15, isPhase ? 30 : 18, [1.0, 0.45, 0.18, 1.0], 4, 12, 0);
            spawnSparks3D(wx, wy, 0.10, isPhase ? 12 : 8, [0.06, 0.05, 0.07, 0.88], 2, 8, 1);
            addLight(wx, wy, 0.65, 1.35, 0.42, 0.16, isPhase ? 9.5 : 7.2, isPhase ? 0.55 : 0.36);
          }
          if (isPhase) addImpact(0.075, 1);
          fx.chroma = Math.max(fx.chroma, isPhase ? 0.95 : 0.55);
          fx.zoomBlur = Math.max(fx.zoomBlur, isPhase ? 0.65 : 0.35);
          fx.flashWhite = Math.max(fx.flashWhite, isPhase ? 0.52 : 0.24);
          fx.pitchKick = isPhase ? -0.05 : -0.03;
        }
        function onBeamSplit(wx, wy, facing) {
          if (!isActive()) return;
          const f = facing || 1;
          spawnShock(wx, wy, 1.48, 1.05, 0.64);
          spawnInkArcs(wx, wy, 0.22, { radius: 2.15, count: 9, dur: 0.46, accentCol: [0.76, 0.94, 1.0, 0.92] });
          spawnRendSlash(wx - f * 220, wy - 120, wx + f * 320, wy + 120, 0.26, [0.82, 0.96, 1.0, 1.0], 0.62, 0.52);
          spawnRendSlash(wx - f * 180, wy + 110, wx + f * 280, wy - 110, 0.27, [1.0, 0.88, 0.44, 0.96], 0.48, 0.46);
          spawnStarburst(wx, wy, 0.30, 1.55, [0.92, 0.98, 1.0, 1.0], 0.34);
          spawnSparks3D(wx, wy, 0.18, 32, [0.82, 0.95, 1.0, 1.0], 5, 15, 0);
          spawnSparks3D(wx, wy, 0.18, 18, [1.0, 0.72, 0.36, 1.0], 4, 12, 0);
          spawnSparks3D(wx, wy, 0.16, 16, [0.24, 0.18, 0.22, 0.92], 3.5, 11.5, 3);
          addLight(wx, wy, 0.72, 1.05, 1.18, 1.42, 10.5, 0.56);
          addImpact(0.10, 1);
          fx.chroma = 1.0;
          fx.zoomBlur = 0.78;
          fx.flashWhite = 0.58;
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.14);
          fx.yawKick = -f * 0.06;
        }
        function onQianJunFlash(wx, wy) {
          if (!isActive()) return;
          spawnStarburst(wx, wy, 0.28, 1.15, [0.82, 0.96, 1.0, 1.0], 0.24);
          addLight(wx, wy, 0.65, 1.05, 1.18, 1.45, 8.8, 0.26);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.06);
          fx.chroma = Math.max(fx.chroma, 0.35);
        }
        function onQianJunCleave(wx, gy, facing, parried) {
          if (!isActive()) return;
          const cx3 = to3DX(wx);
          spawnShock(wx, gy - 50, 1.55, 1.15, 0.72);
          spawnShock(wx, gy - 165, 1.15, 0.52, 0.42);
          spawnInkArcs(wx, gy - 80, 0.22, { radius: 2.1, count: 9, dur: 0.46, accentCol: parried ? [1.0, 0.90, 0.45, 0.92] : [0.84, 0.96, 1.0, 0.92] });
          spawnFissure(wx, gy, 3.6, { col: [1.0, 0.38, 0.14], dur: 2.0 });
          if (Tune.v("s1_ribbon") >= 0.5) {
            spawnLineRibbon(cx3, 6.8, 0.24, cx3, 0.05, 0.24, parried ? [1.0, 0.90, 0.45, 1.0] : [0.84, 0.95, 1.0, 1.0], 0.85, 0.55, { mode: 2, add: true });
            spawnArcRibbon(to3DX(Boss.x) + facing * 0.45, 1.65, 0.26, 3.35, 2.65, 1.65, -0.52, facing, [1.0, 0.36, 0.16, 1.0], 0.78, 0.48, 1.15, { mode: 2, add: true });
            spawnLineRibbon(cx3, 0.16, 0.22, cx3 + 4.4, 0.18, 0.22, [1.0, 0.56, 0.22, 0.98], 0.42, 0.44);
            spawnLineRibbon(cx3, 0.16, 0.22, cx3 - 4.4, 0.18, 0.22, [1.0, 0.56, 0.22, 0.98], 0.42, 0.44);
          }
          spawnStarburst(wx, gy - 110, 0.30, 1.65, parried ? [1.0, 0.92, 0.50, 1.0] : [0.92, 0.98, 1.0, 1.0], 0.34);
          spawnSparks3D(wx, gy - 40, 0.18, 36, [1.0, 0.46, 0.18, 1.0], 5, 15, 0);
          spawnSparks3D(wx, gy - 120, 0.20, 20, [0.84, 0.95, 1.0, 1.0], 4, 13, 0);
          spawnSparks3D(wx, gy - 25, 0.16, 18, [0.58, 0.64, 0.62, 0.96], 3.5, 11.5, 3);
          spawnSparks3D(wx, gy - 45, 0.12, 14, [0.06, 0.05, 0.08, 0.90], 2.5, 9.5, 1);
          addLight(wx, gy - 220, 0.75, 1.15, 1.28, 1.55, 11.0, 0.55);
          addLight(wx, gy - 30, 0.65, 1.25, 0.38, 0.14, 9.2, 0.72);
          if (!parried) addImpact(0.11, 1);
          else addImpact(0.07, 0);
          fx.chroma = 1.0;
          fx.zoomBlur = 0.85;
          fx.flashWhite = 0.65;
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.16);
          fx.pitchKick = -0.075;
          fx.yawKick = -facing * 0.06;
        }
        function onMirrorShatter(wx, wy, heavy) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const cnt = heavy ? 20 : 11;
          spawnSparks3D(wx, wy, 0.18, Math.ceil(cnt * 0.55), [0.76, 0.96, 1.0, 0.94], heavy ? 4 : 2.5, heavy ? 11 : 7.5, 3);
          spawnSparks3D(wx, wy, 0.16, Math.floor(cnt * 0.45), [0.82, 0.72, 1.0, 0.92], heavy ? 3.5 : 2.2, heavy ? 9.5 : 6.8, 3);
          addLight(wx, wy, 0.55, 0.35, 0.52, 0.68, heavy ? 6.0 : 4.2, heavy ? 0.36 : 0.22);
          if (heavy) {
            spawnShock(wx, wy, 0.95, 0.58, 0.40);
            spawnStarburst(wx, wy, 0.22, 0.78, [0.82, 0.96, 1.0, 0.96], 0.24);
            fx.chroma = Math.max(fx.chroma, 0.62);
          }
        }
        function onS6ThreadSnap(bx, by, mx, my) {
          if (!isActive()) return;
          onMirrorShatter(bx, by, true);
          const midX = (bx + mx) * 0.5, midY = (by + my) * 0.5;
          spawnRendSlash(mx, my, bx, by, 0.24, [1.0, 0.82, 0.34, 0.96], 0.42, 0.42);
          spawnRendSlash(mx, my + 24, bx, by - 18, 0.23, [0.98, 0.22, 0.32, 0.94], 0.34, 0.40);
          spawnInkArcs(midX, midY, 0.22, { radius: 1.85, count: 8, dur: 0.40, accentCol: [1.0, 0.78, 0.32, 0.92] });
          spawnShock(bx, by, 1.18, 0.72, 0.46);
          spawnShock(mx, my, 0.92, 0.56, 0.38);
          spawnSparks3D(midX, midY, 0.20, 26, [1.0, 0.28, 0.32, 1.0], 4.5, 13, 0);
          spawnSparks3D(midX, midY, 0.20, 20, [1.0, 0.86, 0.36, 1.0], 4.0, 11.5, 0);
          addLight(midX, midY, 0.70, 1.15, 0.52, 0.36, 8.2, 0.42);
          addImpact(0.085, 1);
          fx.chroma = Math.max(fx.chroma, 0.95);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.62);
          fx.flashWhite = Math.max(fx.flashWhite, 0.32);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.12);
        }
        function onS6BloodClimax(wx, gy, facing, parried) {
          if (!isActive()) return;
          const f = facing || 1, cx3 = to3DX(wx);
          spawnShock(wx, gy - 55, 1.65, 1.22, 0.76);
          spawnShock(wx, gy - 175, 1.25, 0.62, 0.48);
          spawnInkArcs(wx, gy - 105, 0.22, { radius: 2.25, count: 10, dur: 0.48, accentCol: parried ? [1.0, 0.90, 0.44, 0.94] : [0.98, 0.20, 0.28, 0.94] });
          spawnFissure(wx, gy, 4.0, { col: [0.95, 0.14, 0.24], dur: 2.2 });
          if (Tune.v("s1_ribbon") >= 0.5) {
            spawnLineRibbon(cx3, 6.8, 0.24, cx3, 0.05, 0.24, parried ? [1.0, 0.92, 0.48, 1.0] : [0.98, 0.22, 0.30, 1.0], 0.90, 0.56, { mode: 2, add: true });
            spawnArcRibbon(cx3 - f * 0.45, 1.75, 0.26, 3.55, 2.75, 1.70, -0.58, f, parried ? [1.0, 0.86, 0.36, 1.0] : [0.96, 0.16, 0.26, 1.0], 0.84, 0.50, 1.15, { mode: 2, add: true });
            spawnLineRibbon(cx3, 0.16, 0.22, cx3 + 4.8, 0.18, 0.22, [0.95, 0.22, 0.28, 0.98], 0.46, 0.46);
            spawnLineRibbon(cx3, 0.16, 0.22, cx3 - 4.8, 0.18, 0.22, [0.95, 0.22, 0.28, 0.98], 0.46, 0.46);
          }
          spawnStarburst(wx, gy - 125, 0.30, 1.75, parried ? [1.0, 0.94, 0.58, 1.0] : [1.0, 0.40, 0.40, 1.0], 0.36);
          spawnSparks3D(wx, gy - 65, 0.18, 34, [0.98, 0.24, 0.30, 1.0], 5, 15.5, 0);
          spawnSparks3D(wx, gy - 115, 0.20, 22, parried ? [1.0, 0.90, 0.42, 1.0] : [1.0, 0.55, 0.45, 1.0], 4, 13, 0);
          spawnSparks3D(wx, gy - 45, 0.12, 16, [0.06, 0.03, 0.06, 0.92], 2.5, 10.5, 1);
          addLight(wx, gy - 210, 0.78, 1.35, 0.28, 0.32, 11.2, 0.58);
          addLight(wx, gy - 35, 0.65, parried ? 1.28 : 1.15, parried ? 0.96 : 0.20, parried ? 0.36 : 0.24, 9.6, 0.70);
          addImpact(parried ? 0.115 : 0.085, parried ? 1 : 0);
          fx.chroma = 1.0;
          fx.zoomBlur = 0.80;
          fx.flashWhite = parried ? 0.56 : 0.34;
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.14);
          fx.yawKick = -f * 0.06;
        }
        function onS7ShieldBreak(wx, wy) {
          if (!isActive()) return;
          spawnShock(wx, wy, 1.38, 0.92, 0.56);
          spawnInkArcs(wx, wy, 0.22, { radius: 2.0, count: 9, dur: 0.42, accentCol: [1.0, 0.88, 0.42, 0.96] });
          spawnSlashHit(wx, wy, { size: 2.65, angle: -0.32, dur: 0.40, colA: [1.0, 0.74, 0.16, 1.0], colB: [1.0, 0.98, 0.84, 1.45], ink: [0.22, 0.10, 0.02, 0.92] });
          spawnStarburst(wx, wy, 0.28, 1.55, [1.0, 0.94, 0.62, 1.0], 0.32);
          spawnSparks3D(wx, wy, 0.20, 26, [1.0, 0.86, 0.38, 1.0], 5, 14.5, 0);
          spawnSparks3D(wx, wy, 0.18, 18, [1.0, 0.88, 0.42, 0.96], 4, 13.5, 3);
          addLight(wx, wy, 0.70, 1.35, 1.05, 0.42, 10.5, 0.58);
          addImpact(0.085, 1);
          fx.chroma = Math.max(fx.chroma, 0.88);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.58);
          fx.flashWhite = Math.max(fx.flashWhite, 0.42);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.10);
        }
        function onS7XuanwuStun(wx, wy) {
          if (!isActive()) return;
          const G7 = Config.groundY;
          spawnShock(wx, wy, 1.55, 1.30, 0.78);
          spawnShock(wx - 480, G7 - 40, 1.15, 0.75, 0.55);
          spawnShock(wx + 480, G7 - 40, 1.15, 0.75, 0.55);
          spawnInkArcs(wx, G7 - 90, 0.20, { radius: 2.8, count: 10, dur: 0.48, accentCol: [0.40, 0.94, 0.92, 0.92] });
          spawnFissure(wx - 360, G7, 3.8, { col: [0.30, 0.88, 0.92], dur: 2.4 });
          spawnFissure(wx + 360, G7, 3.8, { col: [0.98, 0.82, 0.36], dur: 2.4 });
          onS7FrostBurst(wx, G7, 1.75);
          spawnSparks3D(wx, G7 - 60, 0.20, 30, [0.44, 0.94, 0.96, 1.0], 5, 15.0, 3);
          spawnSparks3D(wx, G7 - 80, 0.20, 20, [1.0, 0.86, 0.40, 1.0], 4, 12.5, 0);
          addLight(wx, G7 - 120, 0.85, 0.42, 0.98, 1.02, 13.5, 0.72);
          addImpact(0.095, 1);
          fx.chroma = Math.max(fx.chroma, 0.92);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.62);
          fx.flashWhite = Math.max(fx.flashWhite, 0.40);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.09);
        }
        function onS7ThunderStrike(wx, gy) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          fx.vfxQuads.push({
            kind: 4.0, sub: 1.0, flat: false,
            x: to3DX(wx), y: 0.02, z: 0.06, w: 2.75, h: 7.4,
            age: 0, dur: 0.44, seed: Math.random() * 12.0,
            colA: [1.0, 0.72, 0.16, 1.0], colB: [1.0, 0.97, 0.88, 1.4], ink: [0.77, 0.26, 0.02, 0.9]
          });
          if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          spawnFissure(wx, gy, 2.8, { col: [1.0, 0.76, 0.22], dur: 1.8 });
          spawnSparks3D(wx, gy - 35, 0.16, 18, [1.0, 0.86, 0.34, 1.0], 4, 12, 0);
          addLight(wx, gy - 160, 0.6, 1.25, 0.95, 0.35, 8.5, 0.36);
          onBossImpact(wx, gy - 40, false);
        }
        function onS7FrostBurst(wx, wy, scale) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const sc = scale || 1.0;
          fx.vfxQuads.push({
            kind: 4.0, sub: 2.0, flat: true,
            x: to3DX(wx), y: 0.024, z: 0.04, w: 3.4 * sc, h: 1.65 * sc,
            age: 0, dur: 0.62, seed: Math.random() * 12.0,
            colA: [0.30, 0.84, 0.98, 0.95], colB: [0.94, 0.99, 1.0, 1.3], ink: [0.06, 0.16, 0.24, 0.75]
          });
          if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          spawnSparks3D(wx, wy - 20, 0.14, Math.round(12 * sc), [0.52, 0.92, 1.0, 0.96], 3.5, 10.5 * sc, 3);
        }
        function onSwordRainImpact(wx, gy, stageId) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          spawnFissure(wx, gy, 2.2, { col: stageId === 2 ? [0.22, 0.86, 0.92] : [0.36, 0.78, 1.0], dur: 1.35 });
          spawnSparks3D(wx, gy - 20, 0.12, 8, [0.52, 0.88, 1.0, 0.92], 3, 9, 3);
          const x3 = to3DX(wx);
          for (let i = 0; i < 5; i++) {
            fx.particles.push({
              x: x3 + (Math.random() - 0.5) * 0.55,
              y: 0.08 + Math.random() * 0.25,
              z: (Math.random() - 0.5) * 0.35,
              vx: (Math.random() - 0.5) * 1.1,
              vy: 2.2 + Math.random() * 2.0,
              vz: (Math.random() - 0.5) * 0.6,
              size: 0.07 + Math.random() * 0.07,
              stretch: 0,
              life: 0.55 + Math.random() * 0.35,
              maxLife: 0.9,
              col: [0.72, 0.97, 1.0, 0.92],
              kind: 0, grav: -1.6, bounce: false
            });
          }
          if (fx.particles.length > 260) fx.particles.splice(0, fx.particles.length - 260);
          spawnSlashHit(wx, gy - 24, { size: 1.15, angle: Math.PI * 0.5, dur: 0.24, colA: [0.18, 0.78, 1.0, 0.95], colB: [0.96, 1.0, 1.0, 1.2], ink: [0.05, 0.12, 0.24, 0.65] });
        }
        function onS8ShadowSlash(wx, side, isPhase3) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const s = side || 1;
          const by = Config.groundY - 115;
          const mainCol = isPhase3 ? [0.80, 0.36, 1.0, 0.98] : [0.96, 0.18, 0.48, 0.96];
          const hotCol = isPhase3 ? [1.0, 0.94, 0.56, 1.42] : [1.0, 0.74, 0.90, 1.36];
          const inkCol = isPhase3 ? [0.18, 0.04, 0.32, 0.92] : [0.22, 0.02, 0.14, 0.92];
          spawnRendSlash(wx + s * 280, by - 75, wx - s * 220, by + 65, 0.24, mainCol, 0.48, 0.36);
          spawnRendSlash(wx + s * 220, by + 55, wx - s * 200, by - 55, 0.25, hotCol, 0.32, 0.30);
          spawnSlashHit(wx, by, { size: isPhase3 ? 2.45 : 2.25, angle: s > 0 ? -0.42 : 0.42, dur: 0.34, colA: mainCol, colB: hotCol, ink: inkCol });
          spawnInkArcs(wx, by, 0.20, { radius: isPhase3 ? 1.75 : 1.55, count: 7, dur: 0.32, accentCol: mainCol });
          spawnSparks3D(wx, by, 0.18, isPhase3 ? 18 : 14, hotCol, 4, 12.5, 0);
          spawnSparks3D(wx, by, 0.14, 6, inkCol, 2.5, 8.5, 1);
          addLight(wx, by, 0.62, isPhase3 ? 0.94 : 0.98, isPhase3 ? 0.56 : 0.22, isPhase3 ? 1.05 : 0.52, 6.8, 0.32);
          fx.chroma = Math.max(fx.chroma, isPhase3 ? 0.68 : 0.56);
          fx.zoomBlur = Math.max(fx.zoomBlur, isPhase3 ? 0.38 : 0.30);
        }
        function onS8DemonPillar(wx, gy) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          fx.vfxQuads.push({
            kind: 4.0, sub: 1.0, flat: false,
            x: to3DX(wx), y: 0.02, z: 0.06, w: 2.35, h: 7.6,
            age: 0, dur: 0.48, seed: Math.random() * 12.0,
            colA: [0.94, 0.16, 0.48, 1.0], colB: [1.0, 0.78, 0.92, 1.38], ink: [0.22, 0.02, 0.14, 0.92]
          });
          if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          spawnFissure(wx, gy, 3.2, { col: [0.94, 0.18, 0.48], dur: 2.0 });
          spawnSlashHit(wx, gy - 85, { size: 2.45, angle: 0.08, dur: 0.36, colA: [0.94, 0.16, 0.48, 1.0], colB: [1.0, 0.80, 0.92, 1.35], ink: [0.18, 0.02, 0.12, 0.92] });
          spawnSparks3D(wx, gy - 45, 0.18, 22, [1.0, 0.28, 0.56, 1.0], 4, 13.5, 0);
          spawnSparks3D(wx, gy - 35, 0.15, 10, [0.18, 0.03, 0.12, 0.92], 3, 9.5, 1);
          addLight(wx, gy - 150, 0.65, 1.15, 0.22, 0.56, 9.2, 0.42);
          onBossImpact(wx, gy - 45, false);
        }
        function onS8DemonBurst(wx, gy) {
          if (!isActive()) return;
          fx.s8DemonMix = Math.max(fx.s8DemonMix || 0, 0.78);
          spawnShock(wx, gy - 90, 1.48, 1.15, 0.68);
          spawnInkArcs(wx, gy - 100, 0.20, { radius: 2.45, count: 10, dur: 0.46, accentCol: [0.96, 0.20, 0.52, 0.94] });
          spawnFissure(wx, gy, 4.6, { col: [0.96, 0.18, 0.50], dur: 2.6 });
          if (Tune.v("s1_ribbon") >= 0.5) {
            fx.vfxQuads.push({
              kind: 4.0, sub: 1.0, flat: false,
              x: to3DX(wx), y: 0.02, z: 0.08, w: 2.75, h: 8.2,
              age: 0, dur: 0.62, seed: Math.random() * 12.0,
              colA: [0.94, 0.16, 0.48, 1.0], colB: [1.0, 0.80, 0.94, 1.40], ink: [0.20, 0.02, 0.14, 0.94]
            });
            if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          }
          spawnSparks3D(wx, gy - 75, 0.20, 30, [1.0, 0.26, 0.54, 1.0], 5, 14.5, 0);
          spawnSparks3D(wx, gy - 65, 0.16, 14, [0.16, 0.02, 0.10, 0.94], 3, 10.5, 1);
          addLight(wx, gy - 160, 0.82, 1.25, 0.20, 0.58, 12.0, 0.68);
          addImpact(0.085, 1);
          fx.chroma = Math.max(fx.chroma, 0.92);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.62);
          fx.flashWhite = Math.max(fx.flashWhite, 0.40);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.10);
        }
        function onS8Phase3Burst(wx, gy) {
          if (!isActive()) return;
          fx.s8DemonMix = 1.0;
          fx.s8TribMix = Math.max(fx.s8TribMix || 0, 0.82);
          fx.s8EyeRage = Math.max(fx.s8EyeRage || 0, 0.72);
          spawnShock(wx, gy - 105, 1.60, 1.38, 0.80);
          spawnShock(wx, gy - 90, 1.22, 0.92, 0.58);
          spawnInkArcs(wx, gy - 110, 0.22, { radius: 2.75, count: 11, dur: 0.50, accentCol: [0.84, 0.44, 1.0, 0.96] });
          spawnFissure(wx - 220, gy, 4.0, { col: [0.76, 0.34, 1.0], dur: 2.8 });
          spawnFissure(wx + 220, gy, 4.0, { col: [1.0, 0.86, 0.42], dur: 2.8 });
          if (Tune.v("s1_ribbon") >= 0.5) {
            fx.vfxQuads.push({
              kind: 4.0, sub: 1.0, flat: false,
              x: to3DX(wx), y: 0.02, z: 0.09, w: 2.85, h: 8.5,
              age: 0, dur: 0.68, seed: Math.random() * 12.0,
              colA: [0.78, 0.36, 1.0, 1.0], colB: [1.0, 0.95, 0.62, 1.46], ink: [0.22, 0.04, 0.38, 0.94]
            });
            if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          }
          spawnSlashHit(wx, gy - 125, { size: 2.9, angle: -0.25, dur: 0.46, colA: [0.78, 0.34, 1.0, 1.0], colB: [1.0, 0.96, 0.66, 1.45], ink: [0.20, 0.04, 0.34, 0.94] });
          spawnStarburst(wx, gy - 130, 0.30, 1.65, [1.0, 0.92, 0.58, 1.0], 0.36);
          spawnSparks3D(wx, gy - 85, 0.22, 32, [0.84, 0.48, 1.0, 1.0], 5, 15.5, 0);
          spawnSparks3D(wx, gy - 95, 0.20, 22, [1.0, 0.92, 0.52, 1.0], 4, 13.5, 3);
          addLight(wx, gy - 180, 0.88, 1.18, 0.72, 1.38, 14.0, 0.78);
          addImpact(0.095, 1);
          fx.chroma = Math.max(fx.chroma, 0.98);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.68);
          fx.flashWhite = Math.max(fx.flashWhite, 0.46);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.12);
        }
        function onS8ThunderStrike(wx, gy, scale) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const sc = scale || 1.0;
          fx.vfxQuads.push({
            kind: 4.0, sub: 1.0, flat: false,
            x: to3DX(wx), y: 0.02, z: 0.06, w: 2.05 * sc, h: 7.8,
            age: 0, dur: 0.44, seed: Math.random() * 12.0,
            colA: [0.76, 0.34, 1.0, 1.0], colB: [1.0, 0.95, 0.66, 1.42], ink: [0.22, 0.04, 0.38, 0.92]
          });
          if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          spawnFissure(wx, gy, 2.7 * sc, { col: [0.80, 0.42, 1.0], dur: 1.65 });
          spawnSparks3D(wx, gy - 35, 0.16, Math.round(10 + 4 * sc), [0.88, 0.60, 1.0, 1.0], 4, 11.5 * sc, 0);
          addLight(wx, gy - 165, 0.62, 0.98, 0.62, 1.28, 7.8 * sc, 0.32);
          if (fx.shocks.length < 2) spawnShock(wx, gy - 40, 0.85 * sc, 0.55, 0.38);
          fx.chroma = Math.max(fx.chroma, 0.45 * sc);
          fx.flashWhite = Math.max(fx.flashWhite, 0.14 * sc);
        }
        function onS9MirrorCounter(wx, wy, facing) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          spawnShock(wx, wy, 1.25, 0.78, 0.48);
          spawnStarburst(wx, wy, 0.28, 1.15, [0.92, 0.96, 1.0, 1.0], 0.28);
          spawnSlashHit(wx, wy, { size: 2.35, angle: (facing || 1) >= 0 ? -0.35 : 0.35, dur: 0.36, colA: [0.96, 0.18, 0.30, 1.0], colB: [0.88, 0.96, 1.0, 1.40], ink: [0.12, 0.02, 0.05, 0.92] });
          spawnSparks3D(wx, wy, 0.20, 18, [0.76, 0.94, 1.0, 1.0], 4, 13.0, 3);
          spawnSparks3D(wx, wy, 0.18, 14, [0.98, 0.22, 0.32, 1.0], 4, 12.0, 0);
          spawnSparks3D(wx, wy, 0.14, 8, [0.10, 0.02, 0.05, 0.92], 2.5, 9.0, 1);
          addLight(wx, wy, 0.65, 1.05, 0.32, 0.44, 7.6, 0.38);
          addImpact(0.06, 0);
          fx.chroma = Math.max(fx.chroma, 0.80);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.44);
        }
        function onS9ShadowSlash(wx, side) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const s = side || 1;
          const by = Config.groundY - 115;
          const mainCol = [0.96, 0.18, 0.30, 0.98];
          const hotCol = [0.94, 0.96, 1.0, 1.38];
          const inkCol = [0.14, 0.02, 0.06, 0.92];
          spawnRendSlash(wx + s * 280, by - 75, wx - s * 220, by + 65, 0.24, mainCol, 0.48, 0.36);
          spawnRendSlash(wx + s * 220, by + 55, wx - s * 200, by - 55, 0.25, hotCol, 0.32, 0.30);
          spawnSlashHit(wx, by, { size: 2.35, angle: s > 0 ? -0.42 : 0.42, dur: 0.34, colA: mainCol, colB: hotCol, ink: inkCol });
          spawnInkArcs(wx, by, 0.20, { radius: 1.65, count: 7, dur: 0.32, accentCol: mainCol });
          spawnSparks3D(wx, by, 0.18, 16, hotCol, 4, 12.5, 0);
          spawnSparks3D(wx, by, 0.14, 6, inkCol, 2.5, 8.5, 1);
          addLight(wx, by, 0.62, 1.02, 0.22, 0.34, 6.8, 0.32);
          fx.chroma = Math.max(fx.chroma, 0.60);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.32);
        }
        function onS9LowSweep(wx, widthPx) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const hw = (widthPx || 620) * 0.5;
          const x0 = to3DX(wx - hw), x1 = to3DX(wx + hw);
          spawnLineRibbon(x0, 0.24, 0.22, x1, 0.24, 0.22, [0.08, 0.02, 0.04, 0.94], 0.54, 0.36, { mode: 1, add: false });
          spawnLineRibbon(x0, 0.25, 0.24, x1, 0.25, 0.24, [0.98, 0.20, 0.30, 0.98], 0.36, 0.30, { mode: 2, add: true });
          spawnFissure(wx, Config.groundY, Math.max(3.6, ((widthPx || 620) / PPU) * 0.75), { col: [0.94, 0.16, 0.28], dur: 1.8 });
          spawnSparks3D(wx, Config.groundY - 26, 0.18, 18, [1.0, 0.34, 0.40, 1.0], 4, 11.5, 0);
          addLight(wx, Config.groundY - 40, 0.55, 1.05, 0.18, 0.28, 8.0, 0.32);
          fx.chroma = Math.max(fx.chroma, 0.48);
        }
        function onS9MirrorPillar(wx, gy) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          fx.vfxQuads.push({
            kind: 4.0, sub: 1.0, flat: false,
            x: to3DX(wx), y: 0.02, z: 0.06, w: 2.35, h: 7.8,
            age: 0, dur: 0.50, seed: Math.random() * 12.0,
            colA: [0.94, 0.14, 0.24, 1.0], colB: [1.0, 0.84, 0.80, 1.40], ink: [0.16, 0.02, 0.06, 0.94]
          });
          if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          spawnFissure(wx, gy, 3.2, { col: [0.94, 0.16, 0.28], dur: 2.0 });
          spawnSlashHit(wx, gy - 85, { size: 2.45, angle: 0.08, dur: 0.36, colA: [0.94, 0.14, 0.24, 1.0], colB: [1.0, 0.84, 0.80, 1.38], ink: [0.16, 0.02, 0.06, 0.94] });
          spawnSparks3D(wx, gy - 45, 0.18, 22, [1.0, 0.26, 0.34, 1.0], 4, 13.5, 0);
          spawnSparks3D(wx, gy - 35, 0.15, 10, [0.16, 0.02, 0.06, 0.92], 3, 9.5, 1);
          addLight(wx, gy - 150, 0.65, 1.15, 0.20, 0.32, 9.2, 0.42);
          onBossImpact(wx, gy - 45, false);
        }
        function onS9MirrorRise(wx, gy) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          spawnShock(wx, gy - 35, 1.15, 0.85, 0.56);
          spawnInkArcs(wx, gy - 70, 0.18, { radius: 1.85, count: 8, dur: 0.40, accentCol: [0.80, 0.94, 1.0, 0.90] });
          spawnSparks3D(wx, gy - 40, 0.16, 16, [0.76, 0.94, 1.0, 1.0], 3, 10.5, 3);
          spawnSparks3D(wx, gy - 50, 0.16, 12, [0.96, 0.22, 0.32, 1.0], 3, 10.0, 0);
          addLight(wx, gy - 120, 0.62, 0.72, 0.88, 1.10, 8.2, 0.46);
        }
        function onS9Phase2Burst(wx, gy) {
          if (!isActive()) return;
          fx.s9P2Mix = Math.max(fx.s9P2Mix || 0, 0.82);
          spawnShock(wx, gy - 90, 1.52, 1.24, 0.72);
          spawnShock(wx, gy - 75, 1.18, 0.88, 0.54);
          spawnInkArcs(wx, gy - 100, 0.20, { radius: 2.55, count: 10, dur: 0.46, accentCol: [0.96, 0.18, 0.28, 0.96] });
          spawnFissure(wx - 200, gy, 3.8, { col: [0.94, 0.16, 0.28], dur: 2.6 });
          spawnFissure(wx + 200, gy, 3.8, { col: [0.98, 0.36, 0.32], dur: 2.6 });
          if (Tune.v("s1_ribbon") >= 0.5) {
            fx.vfxQuads.push({
              kind: 4.0, sub: 1.0, flat: false,
              x: to3DX(wx), y: 0.02, z: 0.08, w: 2.80, h: 8.4,
              age: 0, dur: 0.64, seed: Math.random() * 12.0,
              colA: [0.94, 0.14, 0.24, 1.0], colB: [1.0, 0.84, 0.80, 1.44], ink: [0.16, 0.02, 0.06, 0.94]
            });
            if (fx.vfxQuads.length > 20) fx.vfxQuads.shift();
          }
          spawnStarburst(wx, gy - 120, 0.28, 1.55, [1.0, 0.68, 0.64, 1.0], 0.34);
          spawnSparks3D(wx, gy - 75, 0.20, 30, [1.0, 0.24, 0.32, 1.0], 5, 14.5, 0);
          spawnSparks3D(wx, gy - 65, 0.16, 14, [0.14, 0.02, 0.06, 0.94], 3, 10.5, 1);
          addLight(wx, gy - 160, 0.82, 1.28, 0.20, 0.32, 12.5, 0.70);
          addImpact(0.09, 1);
          fx.chroma = Math.max(fx.chroma, 0.94);
          fx.zoomBlur = Math.max(fx.zoomBlur, 0.64);
          fx.flashWhite = Math.max(fx.flashWhite, 0.44);
          fx.zoomBoost = Math.max(fx.zoomBoost, 0.11);
        }
        function onS9MorphShift(wx, wy, entering) {
          if (!isActive()) return;
          spawnShock(wx, wy, entering ? 1.28 : 1.05, 0.88, 0.48);
          spawnInkArcs(wx, wy, 0.18, { radius: entering ? 2.15 : 1.75, count: 9, dur: 0.42, accentCol: entering ? [0.96, 0.16, 0.28, 0.96] : [0.76, 0.94, 1.0, 0.92] });
          spawnStarburst(wx, wy, 0.24, entering ? 1.18 : 0.92, entering ? [1.0, 0.42, 0.48, 1.0] : [0.80, 0.95, 1.0, 1.0], 0.28);
          spawnSparks3D(wx, wy, 0.18, entering ? 26 : 18, [0.82, 0.94, 1.0, 1.0], 4, 13.5, 3);
          spawnSparks3D(wx, wy, 0.16, entering ? 18 : 12, [0.96, 0.18, 0.30, 1.0], 4, 12.5, 0);
          addLight(wx, wy, 0.65, entering ? 1.15 : 0.72, entering ? 0.22 : 0.84, entering ? 0.34 : 1.08, 9.6, 0.40);
          fx.chroma = Math.max(fx.chroma, entering ? 0.55 : 0.36);
          fx.zoomBlur = Math.max(fx.zoomBlur, entering ? 0.32 : 0.20);
        }
        function onSparks(wx, wy, type, dirX) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const col = type === "parry" ? [1.0, 0.88, 0.36, 1.0]
            : type === "mikiri" ? [0.34, 0.90, 1.0, 1.0]
            : type === "execution" ? [1.0, 0.94, 0.56, 1.0]
            : type === "block" ? [1.0, 0.72, 0.42, 1.0]
            : [1.0, 0.54, 0.32, 1.0];
          const n = type === "execution" ? 18 : (type === "parry" || type === "mikiri") ? 12 : 7;
          spawnSparks3D(wx, wy, 0.12, n, col, 3, 9, 0);
        }
        function onDust(wx, wy, dir, n, power) {
          if (!isActive() || Tune.v("s1_ribbon") < 0.5) return;
          const x = to3DX(wx), y = to3DY(wy) + 0.08;
          const cnt = Math.min(6, Math.max(1, n || 2));
          for (let i = 0; i < cnt; i++) {
            fx.particles.push({
              x: x + (Math.random() - 0.5) * 0.35,
              y: y + Math.random() * 0.12,
              z: (Math.random() - 0.5) * 0.35,
              vx: (dir || 1) * (0.9 + Math.random() * 2.4) * (power || 1),
              vy: 0.45 + Math.random() * 1.4,
              vz: (Math.random() - 0.5) * 1.0,
              size: 0.14 + Math.random() * 0.22 * Math.min(1.4, power || 1),
              stretch: 0,
              life: 0.32 + Math.random() * 0.26,
              maxLife: 0.58,
              col: [0.62, 0.68, 0.78, 0.36],
              kind: 1, grav: -0.5, bounce: false
            });
          }
          if (fx.particles.length > 260) fx.particles.splice(0, fx.particles.length - 260);
        }

        // ---- Tick ----
        function tick(dt, simDt) {
          if (!isActive()) return;
          fx.time += dt;
          if (Game.mode === "hub" || (Game.mode === "enter" && (Boss.stageId >= 1 && Boss.stageId <= 9) && Player.x < 120)) {
            hubEmberAcc += dt * 8.0;
            while (hubEmberAcc >= 1) {
              hubEmberAcc -= 1;
              fx.particles.push({
                x: to3DX(HUB_FIRE_X) + (Math.random() - 0.5) * 0.55,
                y: 0.42 + Math.random() * 0.35,
                z: -0.02 + (Math.random() - 0.5) * 0.25,
                vx: (Math.random() - 0.5) * 0.55 + Math.sin(fx.time * 2.1) * 0.18,
                vy: 0.65 + Math.random() * 0.95,
                vz: (Math.random() - 0.5) * 0.25,
                size: 0.045 + Math.random() * 0.055,
                stretch: 0.025,
                life: 1.1 + Math.random() * 1.1,
                maxLife: 2.2,
                col: [1.0, 0.58, 0.18, 0.9],
                kind: 0, grav: -0.9, bounce: false
              });
            }
            hubWispAcc += dt * 1.4;
            while (hubWispAcc >= 1) {
              hubWispAcc -= 1;
              fx.particles.push({
                x: -28 + Math.random() * 11,
                y: 0.6 + Math.random() * 2.6,
                z: -2.2 + Math.random() * 2.0,
                vx: (Math.random() - 0.5) * 0.22,
                vy: 0.08 + Math.random() * 0.22,
                vz: (Math.random() - 0.5) * 0.12,
                size: 0.08 + Math.random() * 0.07,
                stretch: 0,
                life: 2.4 + Math.random() * 1.6,
                maxLife: 4.0,
                col: [0.45, 0.92, 0.95, 0.72],
                kind: 0, grav: 0, bounce: false
              });
            }
            if (fx.particles.length > 260) fx.particles.splice(0, fx.particles.length - 260);
          }
          if (Game.hazardZones && Game.hazardZones.length && Tune.v("s1_ribbon") >= 0.5) {
            for (const hz of Game.hazardZones) {
              if (hz.noDraw || hz.type !== "wind" || hz.warningTimer > 0) continue;
              if (Math.random() < dt * 26) {
                const a = Math.random() * Math.PI * 2;
                const rad = (hz.w * 0.45) / PPU;
                fx.particles.push({
                  x: to3DX(hz.x) + Math.cos(a) * rad,
                  y: 0.08 + Math.random() * 0.35,
                  z: Math.sin(a) * 0.55,
                  vx: -Math.sin(a) * 1.4,
                  vy: 1.6 + Math.random() * 2.1,
                  vz: Math.cos(a) * 0.6,
                  size: 0.065 + Math.random() * 0.07,
                  stretch: 0.03,
                  life: 0.45 + Math.random() * 0.35,
                  maxLife: 0.8,
                  col: [0.38, 0.95, 0.88, 0.82],
                  kind: 0, grav: -0.6, bounce: false
                });
              }
            }
            if (fx.particles.length > 260) fx.particles.splice(0, fx.particles.length - 260);
          }
          const targetB = Tune.v("s1_25d") >= 0.5 ? 1.0 : 0.0;
          fx.blend25d += (targetB - fx.blend25d) * Math.min(1, dt * 8);
          fx.zoomBoost *= Math.pow(0.015, dt);
          fx.yawKick *= Math.pow(0.03, dt);
          fx.pitchKick *= Math.pow(0.03, dt);
          fx.chroma = Math.max(0, fx.chroma - dt * 3.8);
          fx.zoomBlur = Math.max(0, fx.zoomBlur - dt * 3.4);
          fx.impactT = Math.max(0, fx.impactT - dt);
          fx.flashWhite = Math.max(0, fx.flashWhite - dt * 4.5);

          for (let i = fx.shocks.length - 1; i >= 0; i--) {
            const s = fx.shocks[i];
            s.life -= dt;
            s.r = s.maxR * easeOut(clamp(1 - s.life / s.maxLife, 0, 1));
            if (s.life <= 0) fx.shocks.splice(i, 1);
          }
          for (let i = fx.ribbons.length - 1; i >= 0; i--) {
            fx.ribbons[i].life -= dt;
            if (fx.ribbons[i].life <= 0) fx.ribbons.splice(i, 1);
          }
          for (let i = fx.inkArcs.length - 1; i >= 0; i--) {
            fx.inkArcs[i].age += dt;
            if (fx.inkArcs[i].age >= fx.inkArcs[i].dur) fx.inkArcs.splice(i, 1);
          }
          for (let i = fx.fissures.length - 1; i >= 0; i--) {
            fx.fissures[i].life -= dt;
            if (fx.fissures[i].life <= 0) fx.fissures.splice(i, 1);
          }
          for (let i = fx.slashHits.length - 1; i >= 0; i--) {
            fx.slashHits[i].age += dt;
            if (fx.slashHits[i].age >= fx.slashHits[i].dur) fx.slashHits.splice(i, 1);
          }
          for (let i = fx.vfxQuads.length - 1; i >= 0; i--) {
            fx.vfxQuads[i].age += dt;
            if (fx.vfxQuads[i].age >= fx.vfxQuads[i].dur) fx.vfxQuads.splice(i, 1);
          }
          const wantB2 = (typeof Boss !== "undefined" && (Boss.stageId === 2 || Boss.stageId === 9) && Boss._ult && Boss._ult.kind === "b2sword" && Boss._ult.t >= 0.35 && (!Boss._ult.res || (Boss._ult.t - Boss._ult.rt) < 0.5)) ? 1 : 0;
          fx.bagua2A = lerp(fx.bagua2A || 0, wantB2, Math.min(1, dt * (wantB2 ? 4.5 : 3.0)));
          const pp4 = typeof Boss !== "undefined" && Boss.stageId === 4 ? Boss._pp : null;
          const wantB4 = (typeof Boss !== "undefined" && (
            (Boss.stageId === 4 && pp4 && ((pp4.marks && pp4.marks.length > 0) || (pp4.rainAct && pp4.rainAct.st !== "recover") || (pp4.act && (pp4.act.key === "rain" || pp4.act.key === "rain2"))))
            || ((Boss.stageId === 4 || Boss.stageId === 9) && Boss._ult && Boss._ult.kind === "g_s4")
          )) ? 1 : 0;
          fx.bagua4A = lerp(fx.bagua4A || 0, wantB4, Math.min(1, dt * (wantB4 ? 4.5 : 3.0)));
          const isS8Now = typeof Boss !== "undefined" && Boss.stageId === 8;
          const wantB8 = (isS8Now && Boss._ult && Boss._ult.kind === "g_s8a" && Boss._ult.t >= 0.35 && Boss._ult.t < 3.45) ? 1 : 0;
          fx.bagua8A = lerp(fx.bagua8A || 0, wantB8, Math.min(1, dt * (wantB8 ? 5.0 : 3.2)));
          const wantS8D = (isS8Now && (Boss.stance === "B" || Boss.stance === "C" || Config.bossPhase >= 2 || (Game.dir && Game.dir.c && Game.dir.c.kind === "s8_demon" && Game.dir.t >= 0.85))) ? 1 : 0;
          const wantS8T = (isS8Now && (Boss.stance === "C" || Boss._form >= 3)) ? 1 : 0;
          const wantS8Eye = (isS8Now && Boss._ult && Boss._ult.kind === "g_s8c") ? 1 : 0;
          fx.s8DemonMix = lerp(fx.s8DemonMix || 0, wantS8D, Math.min(1, dt * 3.0));
          fx.s8TribMix = lerp(fx.s8TribMix || 0, wantS8T, Math.min(1, dt * 3.0));
          fx.s8EyeRage = lerp(fx.s8EyeRage || 0, wantS8Eye, Math.min(1, dt * (wantS8Eye ? 3.5 : 2.5)));
          const isS9Now = typeof Boss !== "undefined" && Boss.stageId === 9;
          const wantS9P2 = isS9Now ? (Boss._form >= 3 ? 1.0 : ((Config.bossPhase >= 2 || (Game.dir && Game.dir.c && Game.dir.c.kind === "s9_eclipse" && Game.dir.t >= 0.8)) ? 0.55 : 0.0)) : 0.0;
          const wantS9Ult = (isS9Now && !!Boss._ult) ? 1 : 0;
          fx.s9P2Mix = lerp(fx.s9P2Mix || 0, wantS9P2, Math.min(1, dt * 2.8));
          fx.s9UltMix = lerp(fx.s9UltMix || 0, wantS9Ult, Math.min(1, dt * (wantS9Ult ? 3.6 : 2.4)));
          if (isS9Now && Game.bossDeath && performance.now() >= Game.bossDeath.start) {
            const txM = to3DX(Player.x), tyM = to3DY(Player.y - 115);
            for (let mi = 0; mi < 2; mi++) {
              const pxM = to3DX(Boss.x + (Math.random() - 0.5) * 90);
              const pyM = to3DY(Boss.y - (60 + Math.random() * 160));
              fx.particles.push({
                x: pxM, y: pyM, z: 0.08 + (Math.random() - 0.5) * 0.25,
                vx: (txM - pxM) * 1.45 + (Math.random() - 0.5) * 0.45,
                vy: (tyM - pyM) * 1.45 + 0.35 + (Math.random() - 0.5) * 0.30,
                vz: (Math.random() - 0.5) * 0.35,
                size: 0.065 + Math.random() * 0.055,
                stretch: 0.03,
                life: 0.75 + Math.random() * 0.45,
                maxLife: 1.2,
                col: mi % 2 ? [1.0, 0.94, 0.68, 0.92] : [0.70, 0.96, 1.0, 0.88],
                kind: 0, grav: -0.25, bounce: false
              });
            }
            if (fx.particles.length > 260) fx.particles.splice(0, fx.particles.length - 260);
          }
          for (let i = fx.lights.length - 1; i >= 0; i--) {
            fx.lights[i].life -= dt;
            if (fx.lights[i].life <= 0) fx.lights.splice(i, 1);
          }
          const pdtBase = (Game.hitstopT > 0) ? dt * 0.15 : (simDt || dt);
          for (let i = fx.particles.length - 1; i >= 0; i--) {
            const p = fx.particles[i];
            const pdt = p.kind === 2 ? dt : pdtBase;
            p.x += p.vx * pdt;
            p.y += p.vy * pdt;
            p.z += p.vz * pdt;
            p.vy -= p.grav * pdt;
            if (p.bounce && p.y < 0.03) {
              p.y = 0.03;
              p.vy *= -0.45;
              p.vx *= 0.72;
              p.vz *= 0.72;
            }
            p.life -= dt;
            if (p.life <= 0) fx.particles.splice(i, 1);
          }

          const cx3 = to3DX((Game.camera.x || 0) + Config.baseWidth * 0.5);
          for (const l of fx.leaves) {
            l.x += (l.vx + Math.sin(fx.time * 1.1 + l.phase) * 0.25) * dt;
            l.y += l.vy * dt;
            if (l.y < 0.05 || l.x < cx3 - 13) {
              l.x = cx3 + 8 + Math.random() * 8;
              l.y = 4.2 + Math.random() * 3.2;
              l.z = -4.2 + Math.random() * 5.8;
            } else if (l.x > cx3 + 15) {
              l.x = cx3 - 10 + Math.random() * 6;
            }
          }
        }

        // ---- Draw Primitives ----
        function setWorldLights(u, lp, lc) {
          gl.uniform3fv(u["uLightPos[0]"], lp);
          gl.uniform4fv(u["uLightCol[0]"], lc);
        }
        function setMistInteractive() {
          const pVx = (typeof Player !== "undefined" ? (Player.vx || 0) : 0) / PPU;
          const bVx = (typeof Boss !== "undefined" ? (Boss.vx || 0) : 0) / PPU;
          const bRad = (typeof Boss !== "undefined" && ((Boss.stageId === 5 && Boss.stance === "B") || (Boss.stageId === 9 && Boss._morph && Boss._morph.id === 5))) ? 2.45 : 1.75;
          gl.uniform4f(uMist.uActor0, to3DX(Player.x), to3DY(Player.y - 75), pVx, 1.45);
          gl.uniform4f(uMist.uActor1, to3DX(Boss.x), to3DY(Boss.y - 100), bVx, (Boss._introHide ? 0.0 : bRad));
          const sh = fx.shocks[0];
          if (sh) gl.uniform4f(uMist.uBurst, sh.wx, sh.wy, sh.r * 8.0, sh.strength * clamp(sh.life / sh.maxLife, 0, 1));
          else gl.uniform4f(uMist.uBurst, 0, 0, 0, 0);
        }
        let lastTheme = 0.0, lastS3 = 0.0, lastS4 = 0.0, lastS5 = 0.0, lastS6 = 0.0, lastS7 = 0.0, lastS8 = 0.0, lastS9 = 0.0;
        function bindWorldBase(vp) {
          gl.useProgram(pWorld);
          gl.uniformMatrix4fv(uWorld.uVP, false, vp);
          gl.uniform1i(uWorld.uTex, 0);
          setWorldLights(uWorld, lastLightPos, lastLightCol);
          gl.uniform3fv(uWorld.uFogCol, lastFogCol);
          gl.uniform1f(uWorld.uMirrorX, 0.0);
          gl.uniform1f(uWorld.uUvScaleX, 1.0);
          gl.uniform1f(uWorld.uUvScaleY, 1.0);
          gl.uniform1f(uWorld.uUvOffX, 0.0);
          gl.uniform1f(uWorld.uFlipX, 1.0);
          gl.uniform1f(uWorld.uFlash, 0.0);
          gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
          gl.uniform1f(uWorld.uIsShadow, 0.0);
          gl.uniform1f(uWorld.uIsReflect, 0.0);
          gl.uniform1f(uWorld.uIsFloor, 0.0);
          gl.uniform1f(uWorld.uRimStr, 0.0);
          gl.uniform1f(uWorld.uAddFx, 0.0);
          gl.uniform1f(uWorld.uHueShift, 0.0);
          gl.uniform1f(uWorld.uCharShade, 0.0);
          gl.uniform1f(uWorld.uTheme, lastTheme);
          gl.uniform1f(uWorld.uS3, lastS3);
          gl.uniform1f(uWorld.uS4, lastS4);
          gl.uniform1f(uWorld.uS5, lastS5);
          gl.uniform1f(uWorld.uS6, lastS6);
          gl.uniform1f(uWorld.uS7, lastS7);
          gl.uniform4f(uWorld.uHole, 0.0, 0.0, 0.0, 0.0);
          gl.uniform1f(uWorld.uClipY, -999.0);
          gl.uniform1f(uWorld.uTime, fx.time);
          gl.uniform1f(uWorld.uFogAmt, 0.0);
          gl.uniform1f(uWorld.uLightOn, 0.0);
          gl.uniform3f(uWorld.uAmbient, 1, 1, 1);
          gl.uniform1f(uWorld.uAlpha, 1.0);
          useAttribs([aWorld.aPos, aWorld.aUv]);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
          gl.vertexAttribPointer(aWorld.aPos, 3, gl.FLOAT, false, 20, 0);
          gl.vertexAttribPointer(aWorld.aUv, 2, gl.FLOAT, false, 20, 12);
        }
        function bindVfxBase(vp) {
          gl.useProgram(pVfx);
          gl.uniformMatrix4fv(uVfx.uVP, false, vp);
          gl.uniform1f(uVfx.uTime, fx.time);
          useAttribs([aVfx.aPos, aVfx.aUv]);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
          gl.vertexAttribPointer(aVfx.aPos, 3, gl.FLOAT, false, 20, 0);
          gl.vertexAttribPointer(aVfx.aUv, 2, gl.FLOAT, false, 20, 12);
        }
        function drawQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, v0, u1, v1) {
          quadVerts[0] = x0; quadVerts[1] = y0; quadVerts[2] = z0; quadVerts[3] = u0; quadVerts[4] = v0;
          quadVerts[5] = x1; quadVerts[6] = y1; quadVerts[7] = z1; quadVerts[8] = u1; quadVerts[9] = v0;
          quadVerts[10] = x2; quadVerts[11] = y2; quadVerts[12] = z2; quadVerts[13] = u0; quadVerts[14] = v1;
          quadVerts[15] = x3; quadVerts[16] = y3; quadVerts[17] = z3; quadVerts[18] = u1; quadVerts[19] = v1;
          gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.DYNAMIC_DRAW);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }

        function drawSprite2DIn3D(img, sx, sy, sw, sh, m, lx0, ly0, lw, lh, z, opts) {
          const rec = getTex(img, false);
          if (!rec) return;
          opts = opts || {};
          const u0 = sx / rec.w, u1 = (sx + sw) / rec.w;
          const vTop = 1.0 - sy / rec.h, vBot = 1.0 - (sy + sh) / rec.h;
          const bl = a2d.pt(m, lx0, ly0 + lh);
          const br = a2d.pt(m, lx0 + lw, ly0 + lh);
          const tl = a2d.pt(m, lx0, ly0);
          const tr = a2d.pt(m, lx0 + lw, ly0);
          if (opts.contrastFx) {
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uWorld.uAddFx, 2.0);
          } else if (opts.add) {
            gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
            gl.uniform1f(uWorld.uAddFx, 1.0);
          } else {
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uWorld.uAddFx, 0.0);
          }
          gl.bindTexture(gl.TEXTURE_2D, rec.tex);
          gl.uniform1f(uWorld.uHueShift, opts.hueShift ? 1.0 : 0.0);
          gl.uniform1f(uWorld.uCharShade, opts.charShade || 0.0);
          gl.uniform1f(uWorld.uAlpha, opts.alpha == null ? 1.0 : opts.alpha);
          gl.uniform1f(uWorld.uFlash, opts.flash || 0.0);
          gl.uniform1f(uWorld.uIsReflect, opts.floorShadow ? 2.0 : (opts.reflect ? 1.0 : 0.0));
          gl.uniform1f(uWorld.uLightOn, opts.lightOn ? 1.0 : 0.0);
          gl.uniform1f(uWorld.uRimStr, opts.rimStr || 0.0);
          if (opts.ambient) gl.uniform3f(uWorld.uAmbient, opts.ambient[0], opts.ambient[1], opts.ambient[2]);
          else gl.uniform3f(uWorld.uAmbient, 1, 1, 1);
          if (opts.tint) gl.uniform4f(uWorld.uTint, opts.tint[0], opts.tint[1], opts.tint[2], opts.tint[3]);
          else gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
          if (opts.hole) gl.uniform4f(uWorld.uHole, opts.hole[0], opts.hole[1], opts.hole[2], opts.hole[3]);
          if (opts.clipY != null) gl.uniform1f(uWorld.uClipY, opts.clipY);
          if (opts.floorShadow) {
            const fs = opts.floorShadow;
            const projSh = (p) => {
              const hA = Math.max(0, (fs.groundY - p[1]) / PPU);
              return [to3DX(p[0]) + hA * (fs.skewX || 0), 0.015, z + hA * (fs.leanZ || 0.44)];
            };
            const q0 = projSh(bl), q1 = projSh(br), q2 = projSh(tl), q3 = projSh(tr);
            drawQuad(q0[0], q0[1], q0[2], q1[0], q1[1], q1[2], q2[0], q2[1], q2[2], q3[0], q3[1], q3[2], u0, vBot, u1, vTop);
          } else {
            const rf = opts.reflectY;
            const py = (p) => rf != null ? to3DY(2 * rf - p[1]) : to3DY(p[1]);
            drawQuad(
              to3DX(bl[0]), py(bl), z,
              to3DX(br[0]), py(br), z,
              to3DX(tl[0]), py(tl), z,
              to3DX(tr[0]), py(tr), z,
              u0, vBot, u1, vTop
            );
          }
          if (opts.add && !opts.contrastFx) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          if (opts.hole) gl.uniform4f(uWorld.uHole, 0.0, 0.0, 0.0, 0.0);
          if (opts.clipY != null) gl.uniform1f(uWorld.uClipY, -999.0);
          gl.uniform1f(uWorld.uAddFx, 0.0);
          gl.uniform1f(uWorld.uHueShift, 0.0);
          gl.uniform1f(uWorld.uCharShade, 0.0);
          gl.uniform1f(uWorld.uIsReflect, 0.0);
        }

        function drawSheetFxItem(f, z) {
          const sh = fxSheet(f.sheet);
          if (!sh || !sh.ok || !sh.img.naturalWidth) return;
          const t = clamp(f.age / Math.max(0.01, f.dur), 0, 1);
          const col = f.col >= 0 ? f.col : f.c0 + (f.loop ? Math.floor(f.age * f.fps) % f.nf : Math.min(f.nf - 1, Math.floor(t * f.nf)));
          const a = clamp(f.alpha * (t > 0.78 ? (1 - t) / 0.22 : 1), 0, 1);
          if (a < 0.01) return;
          const k = 1 + (f.grow || 0) * t, w = f.w * k, h = f.h * k;
          let dx = -w / 2, dy = -h / 2;
          if (f.anchor === "l") dx = 0;
          if (f.anchor === "b") dy = -h;
          let m = a2d.trans(a2d.id(), f.x, f.y);
          if (f.rot) m = a2d.rot(m, f.rot);
          m = a2d.scale(m, f.facing || 1, 1);
          let fxOpts;
          if (lastTheme > 0.5 && f.add !== false) {
            if (f.sheet === "boss2sw") {
              fxOpts = { contrastFx: true, add: false, alpha: a, tint: [0.16, 0.88, 0.94, 0.40] };
            } else if (f.sheet === "dir2") {
              fxOpts = { add: true, alpha: a * 0.72 };
            } else if (lastS3 > 0.5 && f.sheet === "dir3" && f.row === 0) {
              fxOpts = { contrastFx: true, add: false, alpha: clamp(a * 1.15, 0, 1), tint: [0.92, 0.22, 0.12, 0.42] };
            } else if (lastS3 > 0.5 && f.sheet === "dir3") {
              fxOpts = { add: true, alpha: a * 0.85 };
            } else if (lastS3 > 0.5 && f.sheet === "boss3fly" && f.row === 0) {
              fxOpts = { contrastFx: true, add: false, alpha: a, tint: [0.32, 0.80, 1.0, 0.45] };
            } else if (lastS3 > 0.5 && f.sheet === "boss3charge" && (f.row === 2 || f.row === 3)) {
              fxOpts = { contrastFx: true, add: false, alpha: a, tint: f.row === 2 ? [0.78, 0.90, 1.0, 0.35] : [0.72, 0.88, 1.0, 0.42] };
            } else {
              fxOpts = { add: true, alpha: a };
            }
          } else {
            fxOpts = { add: f.add !== false, alpha: a };
          }
          if (f.filter && (f.filter.indexOf("saturate(0.12)") >= 0 || f.filter.indexOf("saturate(0.1)") >= 0)) {
            fxOpts.tint = [0.94, 0.97, 1.0, 0.72];
            fxOpts.ambient = [1.35, 1.35, 1.35];
          }
          if (f.hole) {
            const H = f.hole();
            if (H) fxOpts.hole = [to3DX(H.x), to3DY(H.y), (H.r || 150) / PPU, H.a || 0.7];
          }
          drawSprite2DIn3D(sh.img, (col % 4) * 256, (f.row + Math.floor(col / 4)) * 256, 256, 256, m, dx, dy, w, h, z, fxOpts);
        }

        function fighterMatrix(d) {
          let m = a2d.trans(a2d.id(), d.x, d.y);
          if (d.rot) m = a2d.rot(m, d.rot);
          if (d.dfm) {
            m = a2d.trans(m, d.facing * d.dfm.ox, d.dfm.oy);
            m = a2d.rot(m, d.facing * d.dfm.rot);
            m = a2d.scale(m, d.dfm.sx, d.dfm.sy);
          }
          if (d.hrLean) m = a2d.rot(m, d.hrLean);
          const sx = (d.facing > 0 ? d.sx : -d.sx);
          m = a2d.scale(m, sx, d.sy);
          return m;
        }

        function drawParticleBatch(vp, tris, additive) {
          if (!tris.length) return;
          gl.useProgram(pPart);
          gl.uniformMatrix4fv(uPart.uVP, false, vp);
          if (additive) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
          else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.bindBuffer(gl.ARRAY_BUFFER, partVbo);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tris), gl.DYNAMIC_DRAW);
          useAttribs([aPart.aPos, aPart.aUv, aPart.aCol, aPart.aKind]);
          gl.vertexAttribPointer(aPart.aPos, 3, gl.FLOAT, false, 40, 0);
          gl.vertexAttribPointer(aPart.aUv, 2, gl.FLOAT, false, 40, 12);
          gl.vertexAttribPointer(aPart.aCol, 4, gl.FLOAT, false, 40, 20);
          gl.vertexAttribPointer(aPart.aKind, 1, gl.FLOAT, false, 40, 36);
          gl.drawArrays(gl.TRIANGLES, 0, tris.length / 10);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
        function pushQuadTris(arr, x, y, z, rx, ry, ux, uy, r, g, b, a, kind) {
          const p0x = x - rx - ux, p0y = y - ry - uy;
          const p1x = x + rx - ux, p1y = y + ry - uy;
          const p2x = x - rx + ux, p2y = y - ry + uy;
          const p3x = x + rx + ux, p3y = y + ry + uy;
          arr.push(
            p0x, p0y, z, 0, 0, r, g, b, a, kind,
            p1x, p1y, z, 1, 0, r, g, b, a, kind,
            p2x, p2y, z, 0, 1, r, g, b, a, kind,
            p2x, p2y, z, 0, 1, r, g, b, a, kind,
            p1x, p1y, z, 1, 0, r, g, b, a, kind,
            p3x, p3y, z, 1, 1, r, g, b, a, kind
          );
        }
        function drawAmbientLeaves(vp, zMin, zMax) {
          const darkArr = [], glowArr = [];
          const isS9 = lastS9 > 0.5;
          const isS8 = lastS8 > 0.5;
          const isS7 = lastS7 > 0.5;
          const isS6 = lastS6 > 0.5;
          const isS5 = lastS5 > 0.5;
          const isS4 = lastS4 > 0.5;
          const isS3 = lastS3 > 0.5;
          const isS2 = lastTheme > 0.5 && !isS3 && !isS4 && !isS5 && !isS6 && !isS7 && !isS8 && !isS9;
          let i = 0;
          for (const l of fx.leaves) {
            i++;
            if (l.z < zMin || l.z >= zMax) continue;
            if (isS9) {
              const s9P = (fx.s9P2Mix || 0) > 0.45;
              if (s9P) {
                if (i % 2 === 0) {
                  const s = l.size * 1.12;
                  const ey = 0.22 + ((fx.time * 0.85 + l.phase) % 6.2);
                  pushQuadTris(glowArr, l.x, ey, l.z, s, 0, 0, s, 0.98, 0.24, 0.30, 0.72, 0);
                } else {
                  const s = l.size * 1.02;
                  pushQuadTris(darkArr, l.x, l.y, l.z, s * 1.15, s * 0.40, -s * 0.30, s * 0.45, 0.14, 0.06, 0.10, 0.48, 1);
                }
              } else {
                const s = l.size * 1.04;
                if (i % 2 === 0) {
                  const py = 0.25 + ((l.y + fx.time * (0.20 + (i % 3) * 0.06)) % 6.2);
                  pushQuadTris(glowArr, l.x, py, l.z, s, 0, 0, s, 0.78, 0.92, 1.0, 0.58, 0);
                } else {
                  pushQuadTris(glowArr, l.x, l.y, l.z, s * 1.15, s * 0.35, -s * 0.32, s * 0.48, 0.92, 0.96, 1.0, 0.52, 0);
                }
              }
            } else if (isS8) {
              const s8T0 = (fx.s8TribMix || 0) > 0.45;
              const s8D0 = !s8T0 && (fx.s8DemonMix || 0) > 0.45;
              if (s8T0) {
                if (i % 2 === 0) {
                  const s = l.size * 1.12;
                  const ey = 0.25 + ((fx.time * 0.95 + l.phase) % 6.2);
                  const ec = i % 4 === 0 ? [1.0, 0.92, 0.56, 0.66] : [0.86, 0.52, 1.0, 0.68];
                  pushQuadTris(glowArr, l.x, ey, l.z, s, 0, 0, s, ec[0], ec[1], ec[2], ec[3], 0);
                } else {
                  const s = l.size * 0.95;
                  pushQuadTris(darkArr, l.x, l.y, l.z, s * 0.45, s * 1.55, -s * 0.25, s * 0.35, 0.16, 0.10, 0.28, 0.46, 1);
                }
              } else if (s8D0) {
                if (i % 3 === 0) {
                  const s = l.size * 1.15;
                  const ey = 0.22 + ((fx.time * 0.80 + l.phase) % 6.0);
                  pushQuadTris(glowArr, l.x, ey, l.z, s, 0, 0, s, 0.98, 0.24, 0.52, 0.72, 0);
                } else {
                  const s = l.size * 1.05;
                  pushQuadTris(darkArr, l.x, l.y, l.z, s * 1.2, s * 0.35, -s * 0.3, s * 0.45, 0.24, 0.06, 0.16, 0.50, 1);
                }
              } else {
                const s = l.size * 1.08;
                const my = 0.25 + ((l.y + fx.time * (0.28 + (i % 3) * 0.08)) % 6.2);
                const mc = i % 2 === 0 ? [0.44, 0.88, 1.0, 0.60] : [0.82, 0.96, 1.0, 0.52];
                pushQuadTris(glowArr, l.x, my, l.z, s, 0, 0, s, mc[0], mc[1], mc[2], mc[3], 0);
              }
            } else if (isS7) {
              const p2X = Config.bossPhase === 2;
              if (i % 2 === 0) {
                const s = l.size * (p2X ? 0.95 : 1.05);
                const ey = p2X ? l.y : (0.35 + ((fx.time * 0.42 + l.phase) % 6.2));
                const ec = p2X ? [0.62, 0.92, 0.98, 0.58] : [1.0, 0.90, 0.56, 0.62];
                pushQuadTris(glowArr, l.x, ey, l.z, s, 0, 0, s, ec[0], ec[1], ec[2], ec[3], 0);
              } else if (p2X) {
                const s = l.size * 0.85;
                pushQuadTris(darkArr, l.x, l.y, l.z, s * 0.5, s * 1.4, -s * 0.3, s * 0.3, 0.46, 0.72, 0.82, 0.32, 1);
              }
            } else if (isS6) {
              const p2B = Config.bossPhase === 2;
              if (i % 3 === 0) {
                const s = l.size * (p2B ? 1.15 : 0.92);
                const ey = 0.25 + ((fx.time * (p2B ? 0.72 : 0.45) + l.phase) % 5.8);
                const ec = p2B ? [1.0, 0.28, 0.36, 0.74] : [0.96, 0.70, 0.84, 0.64];
                pushQuadTris(glowArr, l.x, ey, l.z, s, 0, 0, s, ec[0], ec[1], ec[2], ec[3], 0);
              } else {
                const s = l.size * 1.12;
                pushQuadTris(darkArr, l.x, l.y, l.z, s * 1.25, s * 0.4, -s * 0.3, s * 0.5, 0.82, 0.56, 0.68, 0.48, 1);
              }
            } else if (isS5) {
              const p2W = Boss.stance === "B";
              if (l.z < -1.0 && i % 6 === 0) {
                const s = l.size * 2.1 * (0.85 + 0.15 * Math.sin(fx.time * 3.2 + l.phase));
                const wy = 0.72 + (i % 3) * 0.42 + Math.sin(fx.time * 1.4 + l.phase) * 0.22;
                const gc = p2W ? [0.76, 0.34, 0.98, 0.68] : [0.38, 0.98, 0.86, 0.68];
                pushQuadTris(glowArr, l.x, wy, l.z, s, 0, 0, s * 1.35, gc[0], gc[1], gc[2], gc[3], 0);
              } else if (i % 3 === 0) {
                const s = l.size * (p2W ? 1.25 : 0.95);
                const ey = 0.2 + ((fx.time * (p2W ? 0.95 : 0.52) + l.phase) % 5.6);
                const ec = p2W ? [1.0, 0.32, 0.56, 0.76] : [1.0, 0.56, 0.26, 0.62];
                pushQuadTris(glowArr, l.x, ey, l.z, s, 0, 0, s, ec[0], ec[1], ec[2], ec[3], 0);
              } else {
                const s = l.size * 1.05;
                pushQuadTris(darkArr, l.x, l.y, l.z, s * 1.2, s * 0.35, -s * 0.25, s * 0.45, 0.28, 0.22, 0.20, 0.42, 1);
              }
            } else if (isS4) {
              if (i % 5 === 0) {
                const s = l.size * 0.95;
                pushQuadTris(darkArr, l.x, l.y, l.z, s * 1.1, s * 0.35, -s * 0.3, s * 0.45, 0.24, 0.30, 0.36, 0.38, 1);
              } else {
                const s = l.size * 1.08;
                const my = 0.25 + ((l.y + fx.time * (0.28 + (i % 3) * 0.08)) % 6.2);
                const mc = i % 2 === 0 ? [0.62, 0.92, 0.98, 0.62] : [0.82, 0.95, 1.0, 0.50];
                pushQuadTris(glowArr, l.x, my, l.z, s, 0, 0, s, mc[0], mc[1], mc[2], mc[3], 0);
              }
            } else if (isS3) {
              if (Boss.stance === "B" && i % 4 === 0) {
                pushQuadTris(glowArr, l.x, 0.3 + ((fx.time * 0.65 + l.phase) % 4.2), l.z, l.size * 1.05, 0, 0, l.size * 1.05, 1.0, 0.42, 0.16, 0.72, 0);
              } else {
                const tilt = Math.sin(fx.time * 1.2 + l.phase) * 0.55;
                const cs = Math.cos(tilt), sn = Math.sin(tilt);
                const s = l.size * 1.45;
                const lc = i % 2 === 0 ? [0.34, 0.56, 0.38, 0.72] : [0.52, 0.68, 0.44, 0.65];
                pushQuadTris(darkArr, l.x, l.y, l.z, cs * s * 1.35, sn * s * 1.35, -sn * s * 0.32, cs * s * 0.32, lc[0], lc[1], lc[2], lc[3], 1);
              }
            } else if (isS2) {
              if (i % 5 < 2) {
                const s = l.size * 1.9;
                const by = l.y + Math.sin(fx.time * 1.3 + l.phase) * 0.14;
                const tilt = Math.sin(fx.time * 0.7 + l.phase) * 0.35;
                const cs = Math.cos(tilt), sn = Math.sin(tilt);
                const sh = i % 2 === 0 ? [0.76, 0.94, 1.0, 0.78] : [0.82, 0.74, 1.0, 0.76];
                pushQuadTris(darkArr, l.x, by, l.z, cs * s * 0.55, sn * s * 0.55, -sn * s * 1.25, cs * s * 1.25, sh[0], sh[1], sh[2], sh[3], 3);
              } else {
                const s = l.size * 1.15;
                const mc = i % 2 === 0 ? [0.46, 0.96, 0.88, 0.58] : [0.76, 0.68, 1.0, 0.52];
                pushQuadTris(glowArr, l.x, l.y + Math.cos(fx.time * 0.9 + l.phase) * 0.18, l.z, s, 0, 0, s, mc[0], mc[1], mc[2], mc[3], 0);
              }
            } else {
              const s = l.size;
              if (l.ember) pushQuadTris(glowArr, l.x, l.y, l.z, s, 0, 0, s, 1.0, 0.56, 0.22, 0.72, 0);
              else pushQuadTris(darkArr, l.x, l.y, l.z, s * 1.4, s * 0.4, -s * 0.3, s * 0.5, 0.14, 0.18, 0.24, 0.55, 1);
            }
          }
          drawParticleBatch(vp, darkArr, false);
          drawParticleBatch(vp, glowArr, true);
        }
        function drawDynamicParticles(vp) {
          const darkArr = [], glowArr = [];
          const allowAll = Tune.v("s1_ribbon") >= 0.5;
          let idx = 0;
          for (const p of fx.particles) {
            idx++;
            if (!allowAll && (idx % 4 !== 0) && p.kind !== 2) continue;
            const k = clamp(p.life / p.maxLife, 0, 1);
            const s = p.size * (p.kind === 2 ? (1.6 - 0.8 * k) : (p.kind === 3 ? (0.7 + 0.65 * k) : (0.4 + 0.6 * k)));
            let rx = s, ry = 0, ux = 0, uy = s;
            if (p.kind === 3) {
              const sp = Math.hypot(p.vx, p.vy) || 1;
              const ang = Math.atan2(p.vy, p.vx) + fx.time * 3.0 + idx;
              const cs = Math.cos(ang), sn = Math.sin(ang);
              rx = cs * s * 0.7; ry = sn * s * 0.7;
              ux = -sn * s * 1.45; uy = cs * s * 1.45;
            } else if (p.stretch > 0 && (Math.abs(p.vx) + Math.abs(p.vy)) > 0.2) {
              const sp = Math.hypot(p.vx, p.vy) || 1;
              const dx = p.vx / sp, dy = p.vy / sp;
              const len = s + sp * p.stretch;
              rx = dx * len; ry = dy * len;
              ux = -dy * s * 0.65; uy = dx * s * 0.65;
            }
            pushQuadTris((p.kind === 1 || p.kind === 3) ? darkArr : glowArr, p.x, p.y, p.z, rx, ry, ux, uy, p.col[0], p.col[1], p.col[2], p.col[3] * k, p.kind);
          }
          drawParticleBatch(vp, darkArr, false);
          drawParticleBatch(vp, glowArr, true);
        }

        // ---- Main WebGL1 Render ----
        function render() {
          if (!ready) return;
          resize();
          const w = glCvs.width, h = glCvs.height;
          lastCanvasW = w; lastCanvasH = h;
          const aspect = w / h;
          const isPortrait = h > w;

          const useShock = Tune.v("s1_shock") >= 0.5;
          const useImpact = Tune.v("s1_impact") >= 0.5;
          const useRibbon = Tune.v("s1_ribbon") >= 0.5;
          const useLights = Tune.v("s1_lights") >= 0.5;
          const useDof = Tune.v("s1_dof") >= 0.5;
          const b25 = fx.blend25d;

          // Camera tracking Game.camera smoothly with 2.5D parallax yaw/pitch
          const cam = Game.camera;
          let shX = 0, shY = 0, shRoll = 0;
          if (cam.trauma > 0) {
            const sh = cam.trauma * cam.trauma * Config.shakeMultiplier;
            const tt = cam.shakeClock * 28 * (cam.shakeRate || 1);
            const tr = cam.trauma, wX = clamp((tr - 0.3) / 0.2, 0, 1), wR = clamp((tr - 0.6) / 0.2, 0, 1);
            shX = 0.60 * sh * noise1(tt + 11.3) * wX;
            shY = 0.60 * sh * noise1(tt + 47.7);
            shRoll = 0.035 * sh * noise1(tt + 91.1) * wR;
          }
          const isS2Battle = Game.mode === "battle" && Boss.stageId === 2;
          const isS3Battle = Game.mode === "battle" && Boss.stageId === 3;
          const isS4Battle = Game.mode === "battle" && Boss.stageId === 4;
          const isS5Battle = Game.mode === "battle" && Boss.stageId === 5;
          const isS6Battle = Game.mode === "battle" && Boss.stageId === 6;
          const isS7Battle = Game.mode === "battle" && Boss.stageId === 7;
          const isS8Battle = Game.mode === "battle" && Boss.stageId === 8;
          const isS9Battle = Game.mode === "battle" && Boss.stageId === 9;
          const inHub = Game.mode === "hub" || (Game.mode === "enter" && (Boss.stageId >= 1 && Boss.stageId <= 9));
          const isPureHub = Game.mode === "hub";
          const s2Mix = isS2Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 2 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s3Mix = isS3Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 3 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s4Mix = isS4Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 4 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s5Mix = isS5Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 5 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s6Mix = isS6Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 6 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s7Mix = isS7Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 7 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s7XwMix = s7Mix > 0.001 ? clamp(Math.max(
            Config.bossPhase === 2 ? 1.0 : 0.0,
            (Game.dir && Game.dir.c && Game.dir.c.kind === "xuanwu_rise") ? clamp((Game.dir.t - 1.2) / 1.1, 0, 1) : 0.0
          ), 0, 1) : 0.0;
          const s8Mix = isS8Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 8 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s8D = s8Mix > 0.001 ? clamp(fx.s8DemonMix || 0, 0, 1) : 0.0;
          const s8T = s8Mix > 0.001 ? clamp(fx.s8TribMix || 0, 0, 1) : 0.0;
          const s9Mix = isS9Battle ? 1.0 : (Game.mode === "enter" && Boss.stageId === 9 ? clamp((Player.x - HUB_GATE_X) / Math.max(1, ARENA_ENTER_X - HUB_GATE_X), 0, 1) : 0.0);
          const s9P2 = s9Mix > 0.001 ? clamp(fx.s9P2Mix || 0, 0, 1) : 0.0;
          const s9Ult = s9Mix > 0.001 ? clamp(fx.s9UltMix || 0, 0, 1) : 0.0;
          const dayMix = clamp(s2Mix + s3Mix + s4Mix + s5Mix + s6Mix + s7Mix + s8Mix + s9Mix, 0, 1);
          const s1Vis = clamp(1 - dayMix, 0, 1);
          const isS2 = s2Mix > 0.5, isS3 = s3Mix > 0.5, isS4 = s4Mix > 0.5, isS5 = s5Mix > 0.5, isS6 = s6Mix > 0.5, isS7 = s7Mix > 0.5, isS8 = s8Mix > 0.5, isS9 = s9Mix > 0.5;
          lastTheme = dayMix; lastS3 = s3Mix; lastS4 = s4Mix; lastS5 = s5Mix; lastS6 = s6Mix; lastS7 = s7Mix; lastS8 = s8Mix; lastS9 = s9Mix;
          const camCenterWX = cam.x + Config.baseWidth * 0.5;
          const hubW = inHub ? clamp((-camCenterWX + 100) / 740, 0, 1) : 0;
          const tgtX = to3DX(camCenterWX) - shX;
          const tgtY = lerp(2.15, lerp(1.62, 1.84, hubW), b25) - (cam.y || 0) / PPU - shY;
          const baseHalfH = isPortrait ? Math.max(3.65, 4.8 / aspect) : 3.65;
          const effZoom = lerp(cam.zoom || 1, Math.min(cam.zoom || 1, 1.04), hubW);
          const halfVisH = baseHalfH / Math.max(0.45, effZoom) / (1 + fx.zoomBoost);
          lastHalfVisH = halfVisH;

          const fovDeg = lerp(5.0, 34.0, b25);
          const fovRad = fovDeg * Math.PI / 180;
          const dist = halfVisH / Math.tan(fovRad * 0.5);

          const battleYaw = 0.075 + clamp((Player.x - Boss.x) * 0.00014, -0.10, 0.10) + Math.sin(fx.time * 0.42) * 0.030 + fx.yawKick;
          const hubYaw = clamp((Player.x + 640) * 0.00014, -0.09, 0.09) + Math.sin(fx.time * 0.38) * 0.024 + fx.yawKick;
          const yawRaw = lerp(battleYaw, hubYaw, hubW);
          const yaw = yawRaw * Tune.v("s1_yaw") * b25;
          const pitch = (0.172 + fx.pitchKick) * b25 * clamp(1 + (cam.y || 0) / 600, 0.15, 1.0);

          const tgt = [tgtX, tgtY, 0];
          const eye = [
            tgt[0] + Math.sin(yaw) * Math.cos(pitch) * dist,
            tgt[1] + Math.sin(pitch) * dist,
            tgt[2] + Math.cos(yaw) * Math.cos(pitch) * dist
          ];
          const vp = m4.mul(
            m4.persp(fovRad, aspect, Math.max(0.5, dist - 24), dist + 55),
            m4.lookAt(eye, tgt, [Math.sin(shRoll), Math.cos(shRoll), 0])
          );
          lastVP = vp;

          // Gate barrier openness for Hub lighting & rendering
          const gateCX0 = HUB_GATE_L + 409 * HUB_GATE_S;
          const gateOpen = clamp(1 - (gateCX0 - Player.x - 40) / 260, 0, 1);

          // Build 4 dynamic point lights: combat bursts > ultimates/swords > Hub / Stage 1 / Stage 2 lights
          const activeLights = [];
          for (const l of fx.lights) {
            const k = clamp(l.life / l.maxLife, 0, 1);
            activeLights.push({ x: l.x, y: l.y, z: l.z, r: l.r * k, g: l.g * k, b: l.b * k, rad: l.rad });
          }
          if (typeof Ult !== "undefined" && Ult.waves && Ult.waves.length) {
            const sorted = Ult.waves.slice().sort((a, b) => Math.abs(a.x - Player.x) - Math.abs(b.x - Player.x));
            for (let i = 0; i < Math.min(2, sorted.length) && activeLights.length < 4; i++) {
              const wv = sorted[i];
              activeLights.push({ x: to3DX(wv.x), y: wv.big ? 2.2 : 0.9, z: 0.45, r: 1.25, g: 0.36, b: 0.12, rad: wv.big ? 8.2 : 6.4 });
            }
          }
          if (Boss._ult && Boss._ult.kind === "b2sword" && Boss._ult.org && !Boss._ult.gone && activeLights.length < 4) {
            const U2 = Boss._ult;
            const lpt = U2.res ? U2.tgt : (typeof ultB2Tip === "function" ? ultB2Tip(U2) : U2.tgt);
            if (lpt) activeLights.push({ x: to3DX(lpt.x), y: to3DY(lpt.y), z: 0.5, r: U2.res === "ref" ? 1.15 : 0.45, g: U2.res === "ref" ? 0.95 : 0.92, b: U2.res === "ref" ? 0.42 : 1.15, rad: 7.4 });
          }
          if (Game.flyingSwords && Game.flyingSwords.length && activeLights.length < 4) {
            const sw = Game.flyingSwords[0];
            if (Boss.stageId === 2) {
              activeLights.push({ x: to3DX(sw.x), y: to3DY(sw.y), z: 0.45, r: sw.reflected ? 0.65 : 0.18, g: sw.reflected ? 0.52 : 0.46, b: sw.reflected ? 0.18 : 0.62, rad: 3.6 });
            } else if (Boss.stageId === 4) {
              activeLights.push({ x: to3DX(sw.x), y: to3DY(sw.y), z: 0.45, r: sw.reflected ? 0.95 : 0.42, g: sw.reflected ? 0.82 : 0.84, b: sw.reflected ? 0.28 : 1.0, rad: 4.2 });
            } else {
              activeLights.push({ x: to3DX(sw.x), y: to3DY(sw.y), z: 0.45, r: 1.0, g: 0.45, b: 0.15, rad: 4.5 });
            }
          }
          if ((isS4 || isS9) && Boss._ult && Boss._ult.kind === "g_s4" && Boss._ult.sky && !Boss._ult.sky.broken && activeLights.length < 4) {
            const skyL = Boss._ult.sky, lK = 0.45 + 0.55 * (skyL.lv / 6);
            activeLights.push({
              x: to3DX(skyL.pv.x),
              y: to3DY(skyL.pv.y),
              z: skyL.z >= 0.85 ? 0.75 : 0.25,
              r: 0.58 * lK, g: 0.88 * lK, b: 1.15 * lK,
              rad: Game.gDimOn ? 10.5 : 7.6
            });
          }
          if (isS3 && Game.gDimOn && activeLights.length < 4) {
            activeLights.push({
              x: to3DX(Boss.x + Boss.facing * 40),
              y: to3DY(Game.ultDimY != null ? Game.ultDimY : Boss.y - 330),
              z: 0.55, r: 0.85, g: 0.96, b: 1.25, rad: 7.8
            });
          }
          if (isS3 && Game.hazardZones && Game.hazardZones.length && activeLights.length < 4) {
            const fz = Game.hazardZones.find(hz => !hz.noDraw && hz.type === "fire");
            if (fz) activeLights.push({ x: to3DX(fz.x), y: 0.45, z: 0.4, r: 0.88, g: 0.36, b: 0.16, rad: 6.2 });
          }
          if (isS9 && Boss._ult && Boss._ult.kind === "g_s6m" && activeLights.length < 4) {
            activeLights.push({ x: to3DX(Boss.x), y: to3DY(Boss.y - 220), z: 0.65, r: 1.08, g: 0.16, b: 0.24, rad: 10.2 });
          }
          if ((isS5 || isS9) && Boss._ult && Boss._ult.kind === "g_s5b" && activeLights.length < 4) {
            const U5 = Boss._ult, B5 = U5.bm;
            const mx5 = (B5 && B5.f) ? B5.f.x : (Boss.x + Boss.facing * 200);
            const my5 = (B5 && B5.f) ? B5.f.y : (Boss.y - 260);
            const isW5 = !!U5.dn;
            activeLights.push({
              x: to3DX(mx5), y: to3DY(my5), z: 0.65,
              r: isW5 ? 0.92 : 0.96, g: isW5 ? 0.98 : 0.36, b: isW5 ? 1.25 : 1.0,
              rad: isW5 ? 10.2 : 9.4
            });
            if (U5.cp && U5.cpx != null && activeLights.length < 4) {
              activeLights.push({ x: to3DX(U5.cpx), y: 0.35, z: 0.45, r: 0.95, g: 0.98, b: 1.22, rad: 6.8 });
            }
          }
          if (isS5 && (Boss._cd || 0) > 0.05 && Boss._orbPos && activeLights.length < 4) {
            const op = Boss._orbPos;
            activeLights.push({ x: to3DX(op.x), y: to3DY(op.y), z: 0.55, r: 0.88, g: 0.32, b: 1.10, rad: 7.6 });
          }
          if (inHub && useLights && camCenterWX < 120) {
            const fireFlk = 0.88 + 0.10 * Math.sin(fx.time * 7.5) + 0.05 * Math.sin(fx.time * 17.3);
            const gateVis = 1 - gateOpen;
            if (activeLights.length < 4) activeLights.push({ x: to3DX(HUB_FIRE_X), y: 0.72, z: 0.35, r: 1.38 * fireFlk, g: 0.64 * fireFlk, b: 0.18 * fireFlk, rad: 8.8 });
            if (activeLights.length < 4) activeLights.push({ x: to3DX(-1180), y: 1.35, z: -2.1, r: 0.95, g: 0.56, b: 0.22, rad: 6.2 });
            if (activeLights.length < 4) activeLights.push({ x: to3DX(HUB_NPC_X + 46), y: to3DY(Config.groundY - 205 + Math.sin(fx.time * 2) * 6), z: 0.25, r: 0.38, g: 0.76, b: 1.15, rad: 4.5 });
            if (activeLights.length < 4) activeLights.push({ x: to3DX(-335), y: 1.65, z: 0.15, r: 0.36 * gateVis, g: 0.92 * gateVis, b: 0.84 * gateVis, rad: 5.8 });
          } else if (isS2 && useLights) {
            const p2 = Config.bossPhase === 2;
            const bPulse = 0.88 + 0.12 * Math.sin(fx.time * 2.1);
            const flkL = 0.92 + 0.08 * Math.sin(fx.time * 6.8 + 0.3);
            const flkR = 0.92 + 0.08 * Math.sin(fx.time * 6.1 + 1.9);
            if (activeLights.length < 4) activeLights.push({ x: S2_BAGUA_CX, y: 0.55, z: -0.20, r: (p2 ? 0.14 : 0.16) * bPulse, g: (p2 ? 0.56 : 0.50) * bPulse, b: (p2 ? 0.42 : 0.46) * bPulse, rad: 6.2 });
            if (activeLights.length < 4) activeLights.push({ x: S2_LANT_LX, y: S2_LANT_LY, z: S2_MID_Z + 0.35, r: 0.76 * flkL, g: 0.32 * flkL, b: 0.16 * flkL, rad: 5.4 });
            if (activeLights.length < 4) activeLights.push({ x: S2_LANT_RX, y: S2_LANT_RY, z: S2_MID_Z + 0.35, r: 0.74 * flkR, g: 0.30 * flkR, b: 0.15 * flkR, rad: 5.4 });
            if (p2 && Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({ x: to3DX(Boss.x), y: 0.25, z: 0.45, r: 0.12, g: 0.46, b: 0.32, rad: 3.8 });
            }
          } else if (isS3 && useLights) {
            if (activeLights.length < 4) activeLights.push({ x: S3_PAV_X, y: 2.2, z: S3_MID_Z + 0.55, r: 0.38, g: 0.44, b: 0.42, rad: 6.6 });
            if (Boss.stance === "B" && Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({ x: to3DX(Boss.x), y: 0.25, z: 0.45, r: 0.44, g: 0.16, b: 0.10, rad: 3.8 });
            }
          } else if (isS4 && useLights) {
            const P4 = Boss._pp;
            if (Game.dir && Game.dir.c && Game.dir.c.kind === "descend" && activeLights.length < 4) {
              activeLights.push({ x: to3DX(P4 ? (P4.coreX || Boss.x) : Boss.x), y: 2.2, z: 0.35, r: 0.62, g: 0.88, b: 1.05, rad: 9.2 });
            }
            if (P4 && P4.phase === 1) {
              if (P4.sword && P4.sword.mode !== "gone" && activeLights.length < 4) {
                const stuck = P4.sword.mode === "stuck";
                activeLights.push({
                  x: to3DX(P4.sword.x),
                  y: to3DY(stuck ? Config.groundY - 180 : P4.sword.tip - 220),
                  z: 0.55,
                  r: stuck ? 0.95 : 0.40, g: stuck ? 0.74 : 0.78, b: stuck ? 0.26 : 0.90,
                  rad: stuck ? 6.4 : 5.4
                });
              }
              if (activeLights.length < 4) {
                activeLights.push({ x: to3DX(P4.spiritX), y: to3DY(Config.groundY - 480), z: -1.8, r: 0.32, g: 0.68, b: 0.82, rad: 6.2 });
              }
            } else if (Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({ x: to3DX(Boss.x), y: to3DY(Boss.y - 160), z: 0.45, r: 0.22, g: 0.44, b: 0.56, rad: 4.4 });
            }
          } else if (isS5 && useLights) {
            const gfFlk = 0.86 + 0.14 * Math.sin(fx.time * 4.7 + 0.8);
            if (Boss.stance === "B" && Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({ x: to3DX(Boss.x), y: to3DY(Boss.y - 210), z: 0.45, r: 0.92, g: 0.30, b: 0.65, rad: 6.0 });
            }
            if (activeLights.length < 4) activeLights.push({ x: 0.0, y: 2.8, z: -4.2, r: 0.68, g: 0.36, b: 0.28, rad: 11.5 });
            if (activeLights.length < 4) activeLights.push({ x: S5_MID_X0 + S5_MID_W * 0.26, y: 1.4, z: S5_MID_Z + 0.5, r: 0.20 * gfFlk, g: 0.74 * gfFlk, b: 0.68 * gfFlk, rad: 4.8 });
          } else if (isS6 && useLights) {
            const bmActive = (Config.bossPhase === 2) || (Game.dir && Game.dir.kind === "phase") || (Boss._ult && Boss._ult.kind === "g_s6");
            const pt6 = Game.partner;
            if (pt6 && pt6.alpha > 0.2 && activeLights.length < 4) {
              const chg = pt6.state === "chant" || pt6.state === "ultchant";
              activeLights.push({
                x: to3DX(pt6.x), y: to3DY(Config.groundY - 140), z: 0.45,
                r: chg ? (pt6.kind === "heal" ? 0.32 : 0.46) : 0.68,
                g: chg ? (pt6.kind === "heal" ? 0.92 : 0.84) : 0.62,
                b: chg ? (pt6.kind === "heal" ? 0.66 : 1.05) : 0.95,
                rad: chg ? 6.2 : 4.8
              });
            }
            if (Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({
                x: to3DX(Boss.x), y: to3DY(Boss.y - 165), z: 0.45,
                r: bmActive ? 1.02 : 0.78, g: bmActive ? 0.16 : 0.18, b: bmActive ? 0.28 : 0.26,
                rad: bmActive ? 6.8 : 5.0
              });
            }
            if (activeLights.length < 4) {
              activeLights.push({
                x: 1.6, y: 3.6, z: -4.0,
                r: bmActive ? 0.72 : 0.44, g: bmActive ? 0.18 : 0.52, b: bmActive ? 0.28 : 0.72,
                rad: 12.5
              });
            }
            if (Game.pools && Game.pools.length && activeLights.length < 4) {
              activeLights.push({ x: to3DX(Game.pools[0].x), y: 0.35, z: 0.35, r: 0.68, g: 0.10, b: 0.16, rad: 4.5 });
            }
          } else if (isS7 && useLights) {
            if (Config.bossPhase === 2) {
              if (Boss.hp > 0 && activeLights.length < 4) {
                activeLights.push({ x: to3DX(Boss.x), y: to3DY(Boss.y - 80), z: 0.55, r: 0.38, g: 0.90, b: 0.96, rad: 6.4 });
              }
              if (Game.xw && activeLights.length < 4) {
                const crL = Game.xw.legs.find(l => l.crack >= (xwDef() ? xwDef().crackHits : 3));
                if (crL) activeLights.push({ x: to3DX(crL.x), y: 0.65, z: 0.35, r: 0.98, g: 0.66, b: 0.28, rad: 4.8 });
              }
              if (activeLights.length < 4) activeLights.push({ x: -7.5, y: 4.6, z: -6.0, r: 0.36, g: 0.72, b: 0.80, rad: 14.0 });
            } else {
              if (Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
                const shOn = Boss._gd && Boss._gd.n > 0;
                activeLights.push({ x: to3DX(Boss.x), y: to3DY(Boss.y - 165), z: 0.55, r: shOn ? 1.02 : 0.86, g: shOn ? 0.86 : 0.72, b: shOn ? 0.42 : 0.40, rad: shOn ? 6.8 : 5.2 });
              }
              if (activeLights.length < 4) activeLights.push({ x: -7.5, y: 4.6, z: -6.0, r: 0.88, g: 0.78, b: 0.54, rad: 14.5 });
              if (activeLights.length < 4) activeLights.push({ x: to3DX(Player.x), y: to3DY(Player.y - 110), z: 0.8, r: 0.28, g: 0.56, b: 0.82, rad: 4.2 });
            }
          } else if (isS8 && useLights) {
            const s8D0 = fx.s8DemonMix || 0, s8T0 = fx.s8TribMix || 0;
            if (Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({
                x: to3DX(Boss.x), y: to3DY(Boss.y - 165), z: 0.55,
                r: lerp(lerp(0.38, 0.96, s8D0), 0.90, s8T0),
                g: lerp(lerp(0.84, 0.22, s8D0), 0.58, s8T0),
                b: lerp(lerp(1.02, 0.58, s8D0), 1.05, s8T0),
                rad: lerp(5.6, 7.2, Math.max(s8D0, s8T0))
              });
            }
            if (activeLights.length < 4) {
              activeLights.push({
                x: lerp(0.0, tgt[0], 0.5), y: 5.0, z: -6.0,
                r: lerp(lerp(0.46, 0.82, s8D0), 0.96, s8T0),
                g: lerp(lerp(0.62, 0.16, s8D0), 0.62, s8T0),
                b: lerp(lerp(0.92, 0.52, s8D0), 1.04, s8T0),
                rad: 15.0
              });
            }
            if (activeLights.length < 4) activeLights.push({ x: to3DX(Player.x), y: to3DY(Player.y - 110), z: 0.8, r: 0.28, g: 0.62, b: 0.92, rad: 4.4 });
          } else if (isS9 && useLights) {
            const isDiss9 = !!(Game.bossDeath && performance.now() >= Game.bossDeath.start);
            if (Boss.hp > 0 && !Boss._introHide && activeLights.length < 4) {
              activeLights.push({
                x: to3DX(Boss.x), y: to3DY(Boss.y - 145), z: 0.55,
                r: isDiss9 ? 0.98 : lerp(0.92, 1.12, s9P2),
                g: isDiss9 ? 0.92 : lerp(0.18, 0.20, s9P2),
                b: isDiss9 ? 0.68 : lerp(0.26, 0.30, s9P2),
                rad: isDiss9 ? 6.8 : lerp(5.4, 7.0, s9P2)
              });
            }
            if (activeLights.length < 4) {
              activeLights.push({
                x: lerp(0.0, tgt[0], 0.35), y: 4.8, z: -6.5,
                r: lerp(0.62, 0.96, s9P2),
                g: lerp(0.84, 0.24, s9P2),
                b: lerp(1.02, 0.32, s9P2),
                rad: 15.0
              });
            }
            if (activeLights.length < 4) activeLights.push({ x: to3DX(Player.x), y: to3DY(Player.y - 110), z: 0.8, r: 0.28, g: 0.66, b: 0.96, rad: 4.4 });
          } else if (useLights) {
            const flk1 = 0.90 + 0.10 * Math.sin(fx.time * 7.3 + 0.4) + 0.05 * Math.sin(fx.time * 13.7);
            const flk2 = 0.90 + 0.10 * Math.sin(fx.time * 6.5 + 2.1) + 0.05 * Math.sin(fx.time * 15.1);
            if (activeLights.length < 4) activeLights.push({ x: LANT_LX, y: LANT_LY, z: MID_Z + 0.35, r: 0.92 * flk1, g: 0.58 * flk1, b: 0.20 * flk1, rad: 6.4 });
            if (activeLights.length < 4) activeLights.push({ x: LANT_RX, y: LANT_RY, z: MID_Z + 0.35, r: 0.88 * flk2, g: 0.54 * flk2, b: 0.18 * flk2, rad: 6.2 });
            if (activeLights.length < 4) activeLights.push({ x: to3DX(Player.x), y: to3DY(Player.y - 120), z: 0.85, r: 0.18, g: 0.48, b: 0.78, rad: 4.2 });
          }
          lastLightPos.fill(0); lastLightCol.fill(0);
          for (let i = 0; i < Math.min(4, activeLights.length); i++) {
            const l = activeLights[i];
            lastLightPos[i * 3] = l.x; lastLightPos[i * 3 + 1] = l.y; lastLightPos[i * 3 + 2] = l.z;
            lastLightCol[i * 4] = l.r; lastLightCol[i * 4 + 1] = l.g; lastLightCol[i * 4 + 2] = l.b; lastLightCol[i * 4 + 3] = l.rad;
          }

          const mirrorDim = (Game.dir && Game.dir.c && Game.dir.c.kind === "mirror") ? (Game.dir.dim || 0) : 0;
          const dashDim = (Game.dir && Game.dir.c && Game.dir.c.kind === "dash") ? (Game.dir.a || 0) : 0;
          const s4DirDim = (Game.dir && Game.dir.c && (Game.dir.c.kind === "graveyard" || Game.dir.c.kind === "formtrans" || Game.dir.c.kind === "descend")) ? (Game.dir.dim || 0) : 0;
          const s5DirKind = (Game.dir && Game.dir.c) ? Game.dir.c.kind : null;
          const s5DirDim = (s5DirKind === "wolf" || s5DirKind === "morph") ? (Game.dir.dim || 0) : 0;
          const s6DirDim = isS6 && Game.dir && Game.dir.c && (Game.dir.c.kind === "bloodmoon" || Game.dir.kind === "phase") ? (Game.dir.a || 0) : 0;
          const s7DirDim = isS7 && Game.dir && Game.dir.c && (Game.dir.c.kind === "heaven_gate" || Game.dir.c.kind === "xuanwu_rise") ? (Game.dir.a || 0) : 0;
          const s8DirDim = isS8 && Game.dir && Game.dir.c && (Game.dir.c.kind === "s8_hall" || Game.dir.c.kind === "s8_demon") ? (Game.dir.a || 0) : 0;
          const s9DirDim = isS9 && Game.dir && Game.dir.c && (Game.dir.c.kind === "s9_mirror_rise" || Game.dir.c.kind === "s9_eclipse") ? (Game.dir.a || 0) : 0;
          const s6BloodMix = isS6 ? clamp(Math.max(Config.bossPhase === 2 ? 1.0 : 0.0, (Game.dir && Game.dir.kind === "phase") ? clamp(Game.dir.t / 1.35, 0, 1) : 0.0, (Boss._ult && Boss._ult.kind === "g_s6") ? 1.0 : 0.0), 0, 1) : 0.0;
          const s6U = ((isS6 && Boss._ult && Boss._ult.kind === "g_s6") || (isS9 && Boss._ult && Boss._ult.kind === "g_s6m")) ? Boss._ult : null;
          const s6AvA = s6U ? clamp(s6U.avatarA || 0, 0, 1) : 0.0;
          const s6ShK = s6U ? clamp(s6U.avatarShatter || 0, 0, 1) : 0.0;
          const b2UltDim = (Boss._ult && Boss._ult.kind === "b2sword") ? 0.38 : 0;
          const darkAmt = clamp(Math.max(
            (Game.ultDim || 0) * 0.78,
            (Game.darkVignetteAlpha || 0) * 0.82,
            (Boss._ucd || 0) * 0.75,
            (Boss._cd || 0) * 0.78,
            mirrorDim,
            dashDim,
            s4DirDim,
            s5DirDim,
            s6DirDim * 0.5,
            s7DirDim * 0.48,
            s8DirDim * 0.45,
            s9DirDim * 0.45,
            b2UltDim,
            (Game.dir && Game.dir.kind === "assist" ? (Game.dir.dark || 0) * 0.78 : 0)
          ), 0, 0.85);
          const ambMul = 1.0 - darkAmt * 0.78;
          const mTint = clamp(Math.max(mirrorDim * 1.15, b2UltDim * 1.4), 0, 1);
          const s3Dim = clamp(Math.max(dashDim * 1.5, isS3 ? (Game.ultDim || 0) * 0.95 : 0), 0, 1);
          const s4Dim = clamp(Math.max(s4DirDim * 1.4, isS4 ? (Game.ultDim || 0) * 0.95 : 0), 0, 1);
          const s5Crimson = clamp(s5DirKind === "wolf" ? s5DirDim * 1.85 : 0, 0, 1);
          const s5UltActive = isS5 && Boss._ult && (Boss._ult.kind === "g_s5a" || Boss._ult.kind === "g_s5b");
          const s5Purple = clamp(Math.max(s5DirKind === "morph" ? s5DirDim * 1.9 : 0, isS5 ? (Boss._cd || 0) * 1.15 : 0, s5UltActive ? (Game.ultDim || 0) * 1.15 : 0, (s5UltActive && Boss._ult.ch) ? 0.75 : 0), 0, 1);
          const s5FogR = lerp(lerp(0.64, 0.18, s5Crimson), 0.12, s5Purple);
          const s5FogG = lerp(lerp(0.50, 0.04, s5Crimson), 0.05, s5Purple);
          const s5FogB = lerp(lerp(0.48, 0.08, s5Crimson), 0.19, s5Purple);
          const s6FogR = lerp(0.22, 0.34, s6BloodMix);
          const s6FogG = lerp(0.20, 0.11, s6BloodMix);
          const s6FogB = lerp(0.32, 0.20, s6BloodMix);
          const s7FogR = lerp(0.76, 0.24, s7XwMix);
          const s7FogG = lerp(0.79, 0.42, s7XwMix);
          const s7FogB = lerp(0.86, 0.48, s7XwMix);
          const s8FogR = lerp(lerp(0.36, 0.42, s8D), 0.34, s8T);
          const s8FogG = lerp(lerp(0.42, 0.14, s8D), 0.20, s8T);
          const s8FogB = lerp(lerp(0.58, 0.32, s8D), 0.52, s8T);
          const s9FogR = lerp(0.16, 0.34, s9P2);
          const s9FogG = lerp(0.22, 0.10, s9P2);
          const s9FogB = lerp(0.32, 0.16, s9P2);
          const baseFogR = 0.18 * s1Vis + lerp(0.76, 0.12, mTint) * s2Mix + lerp(0.74, 0.10, s3Dim) * s3Mix + lerp(0.50, 0.08, s4Dim) * s4Mix + s5FogR * s5Mix + s6FogR * s6Mix + s7FogR * s7Mix + s8FogR * s8Mix + s9FogR * s9Mix;
          const baseFogG = 0.24 * s1Vis + lerp(0.81, 0.10, mTint) * s2Mix + lerp(0.83, 0.14, s3Dim) * s3Mix + lerp(0.58, 0.12, s4Dim) * s4Mix + s5FogG * s5Mix + s6FogG * s6Mix + s7FogG * s7Mix + s8FogG * s8Mix + s9FogG * s9Mix;
          const baseFogB = 0.34 * s1Vis + lerp(0.89, 0.28, mTint) * s2Mix + lerp(0.84, 0.24, s3Dim) * s3Mix + lerp(0.65, 0.20, s4Dim) * s4Mix + s5FogB * s5Mix + s6FogB * s6Mix + s7FogB * s7Mix + s8FogB * s8Mix + s9FogB * s9Mix;
          lastFogCol = [baseFogR * ambMul, baseFogG * ambMul, baseFogB * ambMul];

          const aSky = getBgArt("arena1_25d_sky");
          const aMid = getBgArt("arena1_25d_mid");
          const aFlr = getBgArt("arena1_25d_floor");
          const aFg = getBgArt("arena1_25d_fg");
          const tSky = aSky.ok ? getTex(aSky.img, false) : null;
          const tMid = aMid.ok ? getTex(aMid.img, false) : null;
          const tFlr = aFlr.ok ? getTex(aFlr.img, true) : null;
          const tFg = aFg.ok ? getTex(aFg.img, false) : null;
          const aSky2 = s2Mix > 0.001 ? getBgArt("arena2_25d_sky") : null;
          const aMid2 = s2Mix > 0.001 ? getBgArt("arena2_25d_mid") : null;
          const aFlr2 = s2Mix > 0.001 ? getBgArt("arena2_25d_floor") : null;
          const aFg2 = s2Mix > 0.001 ? getBgArt("arena2_fg") : null;
          const tSky2 = aSky2 && aSky2.ok ? getTex(aSky2.img, false) : null;
          const tMid2 = aMid2 && aMid2.ok ? getTex(aMid2.img, false) : null;
          const tFlr2 = aFlr2 && aFlr2.ok ? getTex(aFlr2.img, true) : null;
          const tFg2 = aFg2 && aFg2.ok ? getTex(aFg2.img, false) : null;
          const aSky3 = s3Mix > 0.001 ? getBgArt("arena3_25d_sky") : null;
          const aMid3 = s3Mix > 0.001 ? getBgArt("arena3_25d_mid") : null;
          const aFlr3 = s3Mix > 0.001 ? getBgArt("arena3_25d_floor") : null;
          const aFg3 = s3Mix > 0.001 ? getBgArt("arena3_fg") : null;
          const tSky3 = aSky3 && aSky3.ok ? getTex(aSky3.img, false) : null;
          const tMid3 = aMid3 && aMid3.ok ? getTex(aMid3.img, false) : null;
          const tFlr3 = aFlr3 && aFlr3.ok ? getTex(aFlr3.img, true) : null;
          const tFg3 = aFg3 && aFg3.ok ? getTex(aFg3.img, false) : null;
          const aSky4 = s4Mix > 0.001 ? getBgArt("arena4_25d_sky") : null;
          const aSpr4 = s4Mix > 0.001 ? getBgArt("arena4_25d_spirit") : null;
          const aMid4 = s4Mix > 0.001 ? getBgArt("arena4_25d_mid") : null;
          const aFlr4 = s4Mix > 0.001 ? getBgArt("arena4_25d_floor") : null;
          const aFg4 = s4Mix > 0.001 ? getBgArt("arena4_fg") : null;
          const tSky4 = aSky4 && aSky4.ok ? getTex(aSky4.img, false) : null;
          const tSpr4 = aSpr4 && aSpr4.ok ? getTex(aSpr4.img, false) : null;
          const tMid4 = aMid4 && aMid4.ok ? getTex(aMid4.img, false) : null;
          const tFlr4 = aFlr4 && aFlr4.ok ? getTex(aFlr4.img, true) : null;
          const tFg4 = aFg4 && aFg4.ok ? getTex(aFg4.img, false) : null;
          const aSky5 = s5Mix > 0.001 ? getBgArt("arena5_25d_sky") : null;
          const aMid5 = s5Mix > 0.001 ? getBgArt("arena5_25d_mid") : null;
          const aFlr5 = s5Mix > 0.001 ? getBgArt("arena5_25d_floor") : null;
          const aFg5 = s5Mix > 0.001 ? getBgArt("arena5_fg") : null;
          const tSky5 = aSky5 && aSky5.ok ? getTex(aSky5.img, false) : null;
          const tMid5 = aMid5 && aMid5.ok ? getTex(aMid5.img, false) : null;
          const tFlr5 = aFlr5 && aFlr5.ok ? getTex(aFlr5.img, true) : null;
          const tFg5 = aFg5 && aFg5.ok ? getTex(aFg5.img, false) : null;
          const aSky6 = s6Mix > 0.001 ? getBgArt("arena6_25d_sky") : null;
          const aMid6 = s6Mix > 0.001 ? getBgArt("arena6_25d_mid") : null;
          const aFlr6 = s6Mix > 0.001 ? getBgArt("arena6_25d_floor") : null;
          const aFg6 = s6Mix > 0.001 ? getBgArt("arena6_fg") : null;
          const tSky6 = aSky6 && aSky6.ok ? getTex(aSky6.img, false) : null;
          const tMid6 = aMid6 && aMid6.ok ? getTex(aMid6.img, false) : null;
          const tFlr6 = aFlr6 && aFlr6.ok ? getTex(aFlr6.img, true) : null;
          const tFg6 = aFg6 && aFg6.ok ? getTex(aFg6.img, false) : null;
          const aSky7 = s7Mix > 0.001 ? getBgArt("arena7_25d_sky") : null;
          const aMid7 = s7Mix > 0.001 ? getBgArt("arena7_25d_mid") : null;
          const aFlr7 = s7Mix > 0.001 ? getBgArt("arena7_25d_floor") : null;
          const aFg7 = s7Mix > 0.001 ? getBgArt("arena7_fg") : null;
          const tSky7 = aSky7 && aSky7.ok ? getTex(aSky7.img, false) : null;
          const tMid7 = aMid7 && aMid7.ok ? getTex(aMid7.img, false) : null;
          const tFlr7 = aFlr7 && aFlr7.ok ? getTex(aFlr7.img, true) : null;
          const tFg7 = aFg7 && aFg7.ok ? getTex(aFg7.img, false) : null;
          const aSky8 = s8Mix > 0.001 ? getBgArt("arena8_25d_sky") : null;
          const aMid8 = s8Mix > 0.001 ? getBgArt("arena8_25d_mid") : null;
          const aFlr8 = s8Mix > 0.001 ? getBgArt("arena8_25d_floor") : null;
          const aFg8 = s8Mix > 0.001 ? getBgArt("arena8_fg") : null;
          const tSky8 = aSky8 && aSky8.ok ? getTex(aSky8.img, false) : null;
          const tMid8 = aMid8 && aMid8.ok ? getTex(aMid8.img, false) : null;
          const tFlr8 = aFlr8 && aFlr8.ok ? getTex(aFlr8.img, true) : null;
          const tFg8 = aFg8 && aFg8.ok ? getTex(aFg8.img, false) : null;
          const aSky9 = s9Mix > 0.001 ? getBgArt("arena9_25d_sky") : null;
          const aMid9 = s9Mix > 0.001 ? getBgArt("arena9_25d_mid") : null;
          const aFlr9 = s9Mix > 0.001 ? getBgArt("arena9_25d_floor") : null;
          const aFg9 = s9Mix > 0.001 ? getBgArt("arena9_fg") : null;
          const tSky9 = aSky9 && aSky9.ok ? getTex(aSky9.img, false) : null;
          const tMid9 = aMid9 && aMid9.ok ? getTex(aMid9.img, false) : null;
          const tFlr9 = aFlr9 && aFlr9.ok ? getTex(aFlr9.img, true) : null;
          const tFg9 = aFg9 && aFg9.ok ? getTex(aFg9.img, false) : null;

          // ---- Pass 1: Render 2.5D scene into FBO ----
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.viewport(0, 0, w, h);
          gl.disable(gl.DEPTH_TEST);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          const s5ClrR = lerp(lerp(0.52, 0.14, s5Crimson), 0.10, s5Purple);
          const s5ClrG = lerp(lerp(0.39, 0.03, s5Crimson), 0.04, s5Purple);
          const s5ClrB = lerp(lerp(0.39, 0.06, s5Crimson), 0.16, s5Purple);
          const s6ClrR = lerp(0.14, 0.22, s6BloodMix);
          const s6ClrG = lerp(0.12, 0.06, s6BloodMix);
          const s6ClrB = lerp(0.22, 0.13, s6BloodMix);
          const s7ClrR = lerp(0.66, 0.16, s7XwMix);
          const s7ClrG = lerp(0.72, 0.30, s7XwMix);
          const s7ClrB = lerp(0.82, 0.38, s7XwMix);
          const s8ClrR = lerp(lerp(0.24, 0.28, s8D), 0.22, s8T);
          const s8ClrG = lerp(lerp(0.29, 0.08, s8D), 0.12, s8T);
          const s8ClrB = lerp(lerp(0.44, 0.22, s8D), 0.38, s8T);
          const s9ClrR = lerp(0.06, 0.16, s9P2);
          const s9ClrG = lerp(0.10, 0.04, s9P2);
          const s9ClrB = lerp(0.16, 0.07, s9P2);
          const clrR = 0.08 * s1Vis + lerp(0.64, 0.08, mTint) * s2Mix + lerp(0.64, 0.07, s3Dim) * s3Mix + lerp(0.42, 0.06, s4Dim) * s4Mix + s5ClrR * s5Mix + s6ClrR * s6Mix + s7ClrR * s7Mix + s8ClrR * s8Mix + s9ClrR * s9Mix;
          const clrG = 0.11 * s1Vis + lerp(0.70, 0.06, mTint) * s2Mix + lerp(0.76, 0.10, s3Dim) * s3Mix + lerp(0.50, 0.09, s4Dim) * s4Mix + s5ClrG * s5Mix + s6ClrG * s6Mix + s7ClrG * s7Mix + s8ClrG * s8Mix + s9ClrG * s9Mix;
          const clrB = 0.18 * s1Vis + lerp(0.80, 0.22, mTint) * s2Mix + lerp(0.78, 0.18, s3Dim) * s3Mix + lerp(0.58, 0.16, s4Dim) * s4Mix + s5ClrB * s5Mix + s6ClrB * s6Mix + s7ClrB * s7Mix + s8ClrB * s8Mix + s9ClrB * s9Mix;
          gl.clearColor(clrR * ambMul, clrG * ambMul, clrB * ambMul, 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT);

          bindWorldBase(vp);

          // 1) Sky + top-row extension (supports Hub/Stage 1 -> Stage 2 / Stage 3 cross-fade)
          if (tSky && s1Vis > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky.tex);
            gl.uniform1f(uWorld.uAlpha, s1Vis);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 2.6);
            gl.uniform1f(uWorld.uUvOffX, -0.8);
            gl.uniform3f(uWorld.uAmbient, 0.94 * ambMul, 0.96 * ambMul, 1.02 * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.06 * b25);
            const bw = 42, bz = -11.5;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.0, bz, bw, 14.0, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 13.95, bz, bw, 13.95, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.97, 1, 0.995);
          }
          if (tSky2 && s2Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky2.tex);
            gl.uniform1f(uWorld.uAlpha, s2Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 2.6);
            gl.uniform1f(uWorld.uUvOffX, -0.8);
            gl.uniform3f(uWorld.uAmbient, lerp(0.98, 0.72, mTint) * ambMul, lerp(0.99, 0.66, mTint) * ambMul, lerp(1.02, 1.08, mTint) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.04 * b25);
            const bw = 42, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.0, bz, bw, 14.0, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 13.95, bz, bw, 13.95, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          if (tSky3 && s3Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky3.tex);
            gl.uniform1f(uWorld.uAlpha, s3Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 2.6);
            gl.uniform1f(uWorld.uUvOffX, -0.8);
            gl.uniform3f(uWorld.uAmbient, lerp(0.98, 0.62, s3Dim) * ambMul, lerp(1.0, 0.66, s3Dim) * ambMul, lerp(1.0, 0.86, s3Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.04 * b25);
            const bw = 42, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.0, bz, bw, 14.0, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 13.95, bz, bw, 13.95, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          if (tSky4 && s4Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky4.tex);
            gl.uniform1f(uWorld.uAlpha, s4Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 3.484);
            gl.uniform1f(uWorld.uUvOffX, -1.242);
            gl.uniform3f(uWorld.uAmbient, lerp(0.84, 0.46, s4Dim) * ambMul, lerp(0.88, 0.52, s4Dim) * ambMul, lerp(0.92, 0.66, s4Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.05 * b25);
            const bw = 48, bz = -11.45;
            drawQuad(-bw, -5.0, bz, bw, -5.0, bz, -bw, 10.5, bz, bw, 10.5, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 10.45, bz, bw, 10.45, bz, -bw, 26.0, bz, bw, 26.0, bz, 0, 0.96, 1, 0.995);
          }
          if (tSpr4 && s4Mix > 0.001) {
            const P4 = Boss._pp;
            const dDesc = Game.dir && Game.dir.c && Game.dir.c.kind === "descend" ? Game.dir : null;
            let spFade = (!P4 || P4.phase === 1) ? 0.84 : (P4.phase === "t" ? lerp(0.84, 0.28, clamp(P4.tt / 2.8, 0, 1)) : 0.28);
            let spScaleX = 1.0;
            if (dDesc) {
              const dk = clamp((dDesc.t - 1.0) / 1.4, 0, 1);
              spScaleX = lerp(1.0, 0.35, dk);
              spFade = lerp(0.78, 0.22, dk);
            }
            const spX = P4 ? to3DX(P4.spiritX) * 0.55 : 0.55;
            const spH = 5.55, spW = spH * (tSpr4.w / tSpr4.h) * spScaleX;
            const spBob = Math.sin(fx.time * 0.8) * 0.08;
            const spY0 = 1.65 + spBob, sz = -7.8;
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSpr4.tex);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            gl.uniform1f(uWorld.uLightOn, 0.0);
            gl.uniform1f(uWorld.uAlpha, s4Mix * spFade);
            gl.uniform3f(uWorld.uAmbient, lerp(0.86, 0.46, s4Dim) * ambMul, lerp(0.92, 0.56, s4Dim) * ambMul, lerp(0.96, 0.72, s4Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.14 * b25);
            drawQuad(spX - spW * 0.5, spY0, sz, spX + spW * 0.5, spY0, sz, spX - spW * 0.5, spY0 + spH, sz, spX + spW * 0.5, spY0 + spH, sz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tSky5 && s5Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky5.tex);
            gl.uniform1f(uWorld.uAlpha, s5Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 2.6);
            gl.uniform1f(uWorld.uUvOffX, -0.8);
            const skR = lerp(lerp(0.96, 0.72, s5Crimson), 0.56, s5Purple);
            const skG = lerp(lerp(0.84, 0.24, s5Crimson), 0.30, s5Purple);
            const skB = lerp(lerp(0.80, 0.28, s5Crimson), 0.62, s5Purple);
            gl.uniform3f(uWorld.uAmbient, skR * ambMul, skG * ambMul, skB * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.04 * b25);
            const bw = 42, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.0, bz, bw, 14.0, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 13.95, bz, bw, 13.95, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          if (s5Mix > 0.001) {
            const bloodSun = clamp(s5Crimson + s5Purple * 0.85, 0, 1);
            gl.uniform1f(uWorld.uIsShadow, 5.0);
            gl.uniform1f(uWorld.uLightOn, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uAlpha, s5Mix * lerp(0.92, 0.75, darkAmt));
            gl.uniform4f(uWorld.uTint, lerp(1.0, 0.98, bloodSun), lerp(0.78, 0.24, bloodSun), lerp(0.54, 0.22, bloodSun), 1.0);
            gl.uniform3f(uWorld.uAmbient, lerp(0.96, 0.78, bloodSun), lerp(0.52, 0.14, bloodSun), lerp(0.38, 0.24, bloodSun));
            drawQuad(-4.5, -0.8, -11.15, 4.5, -0.8, -11.15, -4.5, 8.2, -11.15, 4.5, 8.2, -11.15, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsShadow, 0.0);
          }
          if (tSky6 && s6Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky6.tex);
            gl.uniform1f(uWorld.uAlpha, s6Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.6);
            gl.uniform1f(uWorld.uUvOffX, -0.3);
            const sk6R = lerp(0.90, 0.88, s6BloodMix);
            const sk6G = lerp(0.88, 0.42, s6BloodMix);
            const sk6B = lerp(0.98, 0.54, s6BloodMix);
            gl.uniform3f(uWorld.uAmbient, sk6R * ambMul, sk6G * ambMul, sk6B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.05 * b25);
            const bw = 42, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.0, bz, bw, 14.0, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 13.95, bz, bw, 13.95, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          if (s6Mix > 0.001) {
            gl.uniform1f(uWorld.uIsShadow, 5.0);
            gl.uniform1f(uWorld.uLightOn, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uAlpha, s6Mix * lerp(0.95, 0.88, Math.max(0, darkAmt - s6AvA * 0.6)));
            gl.uniform4f(uWorld.uTint, lerp(0.94, 1.0, s6BloodMix), lerp(0.98, lerp(0.30, 0.16, s6AvA), s6BloodMix), lerp(1.0, lerp(0.26, 0.16, s6AvA), s6BloodMix), 1.0);
            gl.uniform3f(uWorld.uAmbient, lerp(0.58, lerp(0.82, 1.05, s6AvA), s6BloodMix), lerp(0.68, lerp(0.14, 0.10, s6AvA), s6BloodMix), lerp(0.88, lerp(0.22, 0.14, s6AvA), s6BloodMix));
            const mHs = lerp(3.10, 5.75, s6AvA);
            const mCy = lerp(2.65, 3.10, s6AvA);
            drawQuad(-0.35 - mHs, mCy - mHs, -11.15, -0.35 + mHs, mCy - mHs, -11.15, -0.35 - mHs, mCy + mHs, -11.15, -0.35 + mHs, mCy + mHs, -11.15, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsShadow, 0.0);
          }
          if (tSky7 && s7Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky7.tex);
            gl.uniform1f(uWorld.uAlpha, s7Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.6);
            gl.uniform1f(uWorld.uUvOffX, -0.3);
            const sk7R = lerp(1.02, 0.38, s7XwMix);
            const sk7G = lerp(0.98, 0.62, s7XwMix);
            const sk7B = lerp(0.92, 0.72, s7XwMix);
            gl.uniform3f(uWorld.uAmbient, sk7R * ambMul, sk7G * ambMul, sk7B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, lerp(0.03, 0.08, s7XwMix) * b25);
            const bw = 46, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.5, bz, bw, 14.5, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 14.45, bz, bw, 14.45, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          if (s7Mix > 0.001) {
            gl.uniform1f(uWorld.uIsShadow, 5.0);
            gl.uniform1f(uWorld.uLightOn, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uAlpha, s7Mix * lerp(0.86, 0.68, s7XwMix) * lerp(1.0, 0.75, darkAmt));
            gl.uniform4f(uWorld.uTint, lerp(1.0, 0.62, s7XwMix), lerp(0.94, 0.90, s7XwMix), lerp(0.76, 0.96, s7XwMix), 1.0);
            gl.uniform3f(uWorld.uAmbient, lerp(0.98, 0.34, s7XwMix), lerp(0.86, 0.68, s7XwMix), lerp(0.62, 0.78, s7XwMix));
            const sHs = lerp(3.4, 4.1, s7XwMix);
            drawQuad(-7.5 - sHs, 4.6 - sHs, -11.15, -7.5 + sHs, 4.6 - sHs, -11.15, -7.5 - sHs, 4.6 + sHs, -11.15, -7.5 + sHs, 4.6 + sHs, -11.15, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsShadow, 0.0);
          }
          if (tSky8 && s8Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky8.tex);
            gl.uniform1f(uWorld.uAlpha, s8Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.6);
            gl.uniform1f(uWorld.uUvOffX, -0.3);
            const sk8R = lerp(lerp(0.82, 0.68, s8D), 0.56, s8T);
            const sk8G = lerp(lerp(0.86, 0.28, s8D), 0.38, s8T);
            const sk8B = lerp(lerp(0.98, 0.54, s8D), 0.76, s8T);
            gl.uniform3f(uWorld.uAmbient, sk8R * ambMul, sk8G * ambMul, sk8B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, lerp(lerp(0.05, 0.12, s8D), 0.10, s8T) * b25);
            const bw = 46, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.5, bz, bw, 14.5, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 14.45, bz, bw, 14.45, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          // Stage 8 Abyssal Rift (Phase 2) & Colossal Heavenly Calamity Eye (Phase 3)
          if (s8Mix > 0.001 && (s8D > 0.02 || s8T > 0.02) && Tune.v("s1_ribbon") >= 0.5) {
            const eyeX = lerp(0.0, tgt[0], 0.15);
            const eyeHW = lerp(4.6, 4.9, s8T);
            const eyeHH = lerp(2.9, 2.65, s8T);
            const eyeY = lerp(4.15, 2.95, s8T);
            const eyeZ = -8.6;
            const eyeA = clamp(Math.max(s8D, s8T), 0, 1) * s8Mix * lerp(1.0, 0.92, darkAmt);
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uVfx.uKind, 5.0);
            gl.uniform1f(uVfx.uAge, fx.time);
            gl.uniform4f(uVfx.uParam, s8T, fx.s8EyeRage || 0, eyeA, 1.0);
            gl.uniform4f(uVfx.uColA, lerp(0.90, 0.78, s8T), lerp(0.14, 0.40, s8T), lerp(0.46, 1.0, s8T), eyeA);
            gl.uniform4f(uVfx.uColB, 1.0, lerp(0.68, 0.94, s8T), lerp(0.86, 0.52, s8T), 1.38);
            gl.uniform4f(uVfx.uInk, lerp(0.18, 0.14, s8T), 0.02, lerp(0.14, 0.28, s8T), 0.92);
            drawQuad(eyeX - eyeHW, eyeY - eyeHH, eyeZ, eyeX + eyeHW, eyeY - eyeHH, eyeZ, eyeX - eyeHW, eyeY + eyeHH, eyeZ, eyeX + eyeHW, eyeY + eyeHH, eyeZ, 0, 0, 1, 1);
            bindWorldBase(vp);
          }
          if (tSky9 && s9Mix > 0.001) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tSky9.tex);
            gl.uniform1f(uWorld.uAlpha, s9Mix);
            gl.uniform1f(uWorld.uMirrorX, 1.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.6);
            gl.uniform1f(uWorld.uUvOffX, -0.3);
            const sk9R = lerp(0.88, 0.78, s9P2);
            const sk9G = lerp(0.92, 0.34, s9P2);
            const sk9B = lerp(1.00, 0.42, s9P2);
            gl.uniform3f(uWorld.uAmbient, sk9R * ambMul, sk9G * ambMul, sk9B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, lerp(0.04, 0.12, s9P2) * b25);
            const bw = 46, bz = -11.45;
            drawQuad(-bw, -4.2, bz, bw, -4.2, bz, -bw, 14.5, bz, bw, 14.5, bz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            drawQuad(-bw, 14.45, bz, bw, 14.45, bz, -bw, 28.0, bz, bw, 28.0, bz, 0, 0.96, 1, 0.995);
          }
          // Stage 9 Mind-Mirror Moon (P1) -> Crimson Blood-Eclipse Halo (P2)
          if (s9Mix > 0.001 && Tune.v("s1_ribbon") >= 0.5) {
            const hx = lerp(0.0, tgt[0], 0.14);
            const hy = 3.55;
            const hz = -8.6;
            const hs = lerp(3.65, 4.15, s9P2);
            const haloA = s9Mix * lerp(0.95, 0.88, darkAmt);
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uVfx.uKind, 6.0);
            gl.uniform1f(uVfx.uAge, fx.time);
            gl.uniform4f(uVfx.uParam, s9P2, s9Ult, haloA, 1.0);
            gl.uniform4f(uVfx.uColA, 0.74, 0.92, 1.0, haloA);
            gl.uniform4f(uVfx.uColB, 1.0, 0.24, 0.28, 1.40);
            gl.uniform4f(uVfx.uInk, 0.04, 0.05, 0.09, 0.96);
            drawQuad(hx - hs, hy - hs, hz, hx + hs, hy - hs, hz, hx - hs, hy + hs, hz, hx + hs, hy + hs, hz, 0, 0, 1, 1);
            bindWorldBase(vp);
          }

          // 1b) Hub Camp Backdrop (cropped above dirt curb v=0.212, feathered edges into sky)
          if (inHub && BG_ART.camp && BG_ART.camp.ok && s1Vis > 0.02) {
            const tCamp = getTex(BG_ART.camp.img, false);
            if (tCamp) {
              gl.bindTexture(gl.TEXTURE_2D, tCamp.tex);
              gl.uniform1f(uWorld.uAlpha, s1Vis);
              gl.uniform1f(uWorld.uMirrorX, -1.0);
              gl.uniform1f(uWorld.uUvScaleX, 1.0);
              gl.uniform1f(uWorld.uUvScaleY, 1.0);
              gl.uniform1f(uWorld.uUvOffX, 0.0);
              gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
              gl.uniform1f(uWorld.uRimStr, 0.0);
              gl.uniform3f(uWorld.uAmbient, 0.88 * ambMul, 0.92 * ambMul, 1.0 * ambMul);
              gl.uniform1f(uWorld.uFogAmt, 0.06 * b25);
              drawQuad(-32.6, -0.18, -3.65, -13.6, -0.18, -3.65, -32.6, 8.20, -3.65, -13.6, 8.20, -3.65, 0, 0.212, 1, 1.0);
              gl.uniform1f(uWorld.uMirrorX, 0.0);
              gl.uniform1f(uWorld.uFogAmt, 0.0);
              gl.uniform1f(uWorld.uLightOn, 0.0);
            }
          }

          // 2) Drifting procedural mist (ink mist in S1, cloud-sea mist in S2, morning bamboo mist in S3, golden/teal cloud sea in S7, twilight/storm mist in S8)
          gl.useProgram(pMist);
          gl.uniformMatrix4fv(uMist.uVP, false, vp);
          gl.uniform1f(uMist.uTime, fx.time);
          gl.uniform1f(uMist.uSeed, 1.3);
          gl.uniform1f(uMist.uAlpha, (0.30 + 0.12 * b25) * s1Vis + 0.34 * s2Mix + 0.30 * s3Mix + 0.34 * s4Mix + 0.28 * s5Mix + 0.30 * s6Mix + lerp(0.32, 0.38, s7XwMix) * s7Mix + lerp(lerp(0.30, 0.36, s8D), 0.38, s8T) * s8Mix + lerp(0.28, 0.36, s9P2) * s9Mix);
          const s5MistR = lerp(lerp(0.84, 0.38, s5Crimson), 0.28, s5Purple);
          const s5MistG = lerp(lerp(0.60, 0.12, s5Crimson), 0.14, s5Purple);
          const s5MistB = lerp(lerp(0.54, 0.16, s5Crimson), 0.40, s5Purple);
          const s6MistR = lerp(0.42, 0.62, s6BloodMix);
          const s6MistG = lerp(0.38, 0.18, s6BloodMix);
          const s6MistB = lerp(0.56, 0.30, s6BloodMix);
          const s7MistR = lerp(0.92, 0.32, s7XwMix);
          const s7MistG = lerp(0.90, 0.58, s7XwMix);
          const s7MistB = lerp(0.86, 0.64, s7XwMix);
          const s8MistR = lerp(lerp(0.52, 0.64, s8D), 0.60, s8T);
          const s8MistG = lerp(lerp(0.58, 0.20, s8D), 0.38, s8T);
          const s8MistB = lerp(lerp(0.76, 0.46, s8D), 0.78, s8T);
          const s9MistR = lerp(0.40, 0.58, s9P2);
          const s9MistG = lerp(0.52, 0.16, s9P2);
          const s9MistB = lerp(0.68, 0.24, s9P2);
          const mistR = (0.34 * ambMul + 0.03) * s1Vis + lerp(0.84, 0.28, mTint) * ambMul * s2Mix + lerp(0.86, 0.22, s3Dim) * ambMul * s3Mix + lerp(0.68, 0.16, s4Dim) * ambMul * s4Mix + s5MistR * ambMul * s5Mix + s6MistR * ambMul * s6Mix + s7MistR * ambMul * s7Mix + s8MistR * ambMul * s8Mix + s9MistR * ambMul * s9Mix;
          const mistG = (0.44 * ambMul + 0.04) * s1Vis + lerp(0.88, 0.24, mTint) * ambMul * s2Mix + lerp(0.92, 0.28, s3Dim) * ambMul * s3Mix + lerp(0.76, 0.22, s4Dim) * ambMul * s4Mix + s5MistG * ambMul * s5Mix + s6MistG * ambMul * s6Mix + s7MistG * ambMul * s7Mix + s8MistG * ambMul * s8Mix + s9MistG * ambMul * s9Mix;
          const mistB = (0.58 * ambMul + 0.05) * s1Vis + lerp(0.96, 0.50, mTint) * ambMul * s2Mix + lerp(0.93, 0.42, s3Dim) * ambMul * s3Mix + lerp(0.82, 0.34, s4Dim) * ambMul * s4Mix + s5MistB * ambMul * s5Mix + s6MistB * ambMul * s6Mix + s7MistB * ambMul * s7Mix + s8MistB * ambMul * s8Mix + s9MistB * ambMul * s9Mix;
          gl.uniform3f(uMist.uColor, mistR, mistG, mistB);
          setWorldLights(uMist, lastLightPos, lastLightCol);
          setMistInteractive();
          useAttribs([aMist.aPos, aMist.aUv]);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
          gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
          gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
          drawQuad(-42, 0.0, -5.6, 42, 0.0, -5.6, -42, 6.2, -5.6, 42, 6.2, -5.6, 0, 0, 1, 1);

          // 3) Midground Architecture (Stage 1 Paifang / Stage 2 Pavilions / Stage 3 Bamboo Grove & Pavilion)
          bindWorldBase(vp);
          if (tMid && s1Vis > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid.tex);
            gl.uniform1f(uWorld.uAlpha, s1Vis);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.35);
            gl.uniform3f(uWorld.uAmbient, 0.88 * ambMul, 0.92 * ambMul, 1.0 * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.08 * b25);
            const gz = lerp(-1.2, MID_Z, b25);
            const midY0 = -0.18;
            const railV = 0.255, railH = MID_H * railV;
            const gateL = MID_X0 + MID_W * 0.21;
            const gateR = MID_X0 + MID_W * 0.99;
            const wingW = MID_W * 0.15;
            for (let wx = gateL + 0.04; wx > -16.2; wx -= wingW) {
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, 0.61, 0, 0.76, railV);
            }
            for (let wx = gateR - 0.04; wx < 34.0; wx += wingW) {
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, 0.61, 0, 0.76, railV);
            }
            drawQuad(gateL, midY0, gz, gateR, midY0, gz, gateL, MID_H + midY0, gz, gateR, MID_H + midY0, gz, 0.21, 0, 0.99, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid2 && s2Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid2.tex);
            gl.uniform1f(uWorld.uAlpha, s2Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.22);
            gl.uniform3f(uWorld.uAmbient, lerp(0.95, 0.68, mTint) * ambMul, lerp(0.96, 0.66, mTint) * ambMul, lerp(1.0, 0.96, mTint) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.07 * b25);
            const gz = lerp(-1.2, S2_MID_Z, b25);
            const midY0 = -0.18;
            const railV = 0.205, railH = S2_MID_H * railV;
            const wingW = S2_MID_W * 0.1234375;
            const uW0 = 0.4383, uW1 = 0.5617;
            const endW = S2_MID_W * (70 / 1280);
            const leftPostX = S2_MID_X0 - endW;
            drawQuad(leftPostX, midY0, gz, S2_MID_X0 + 0.01, midY0, gz, leftPostX, railH + midY0, gz, S2_MID_X0 + 0.01, railH + midY0, gz, uW0, 0, 0.4930, railV);
            for (let wx = leftPostX; wx > -36.0; wx -= wingW) {
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, uW0, 0, uW1, railV);
            }
            const rightEdgeX = S2_MID_X0 + S2_MID_W;
            const rightPostX = rightEdgeX + endW;
            drawQuad(rightEdgeX - 0.01, midY0, gz, rightPostX, midY0, gz, rightEdgeX - 0.01, railH + midY0, gz, rightPostX, railH + midY0, gz, 0.5070, 0, uW1, railV);
            for (let wx = rightPostX; wx < 36.0; wx += wingW) {
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, uW0, 0, uW1, railV);
            }
            drawQuad(S2_MID_X0, midY0, gz, S2_MID_X0 + S2_MID_W, midY0, gz, S2_MID_X0, S2_MID_H + midY0, gz, S2_MID_X0 + S2_MID_W, S2_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid3 && s3Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid3.tex);
            gl.uniform1f(uWorld.uAlpha, s3Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.22);
            gl.uniform3f(uWorld.uAmbient, lerp(0.95, 0.62, s3Dim) * ambMul, lerp(0.98, 0.66, s3Dim) * ambMul, lerp(0.97, 0.80, s3Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.07 * b25);
            const gz = lerp(-1.2, S3_MID_Z, b25);
            const midY0 = -0.18;
            const railV = 48 / 515, railH = S3_MID_H * railV;
            const wingW = S3_MID_W * 0.08;
            let li = 0;
            for (let wx = S3_MID_X0 + 0.01; wx > -36.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? 0.08 : 0.0, uR = li % 2 === 0 ? 0.0 : 0.08;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, uL, 0, uR, railV);
            }
            let ri = 0;
            for (let wx = S3_MID_X0 + S3_MID_W - 0.01; wx < 36.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 0.92, uR = ri % 2 === 0 ? 0.92 : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, uL, 0, uR, railV);
            }
            drawQuad(S3_MID_X0, midY0, gz, S3_MID_X0 + S3_MID_W, midY0, gz, S3_MID_X0, S3_MID_H + midY0, gz, S3_MID_X0 + S3_MID_W, S3_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid4 && s4Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid4.tex);
            gl.uniform1f(uWorld.uAlpha, s4Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.24);
            gl.uniform3f(uWorld.uAmbient, lerp(0.82, 0.48, s4Dim) * ambMul, lerp(0.86, 0.52, s4Dim) * ambMul, lerp(0.90, 0.64, s4Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.10 * b25);
            const gz = lerp(-1.2, S4_MID_Z, b25);
            const midY0 = -0.18;
            const railV = S4_RAIL_V, railH = S4_MID_H * railV;
            const wingW = S4_MID_W * 0.10;
            let li = 0;
            for (let wx = S4_MID_X0 + 0.01; wx > -40.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? 0.10 : 0.0, uR = li % 2 === 0 ? 0.0 : 0.10;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, uL, 0, uR, railV);
            }
            let ri = 0;
            for (let wx = S4_MID_X0 + S4_MID_W - 0.01; wx < 40.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 0.90, uR = ri % 2 === 0 ? 0.90 : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, uL, 0, uR, railV);
            }
            drawQuad(S4_MID_X0, midY0, gz, S4_MID_X0 + S4_MID_W, midY0, gz, S4_MID_X0, S4_MID_H + midY0, gz, S4_MID_X0 + S4_MID_W, S4_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid5 && s5Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid5.tex);
            gl.uniform1f(uWorld.uAlpha, s5Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.24);
            const mR = lerp(lerp(0.92, 0.62, s5Crimson), 0.50, s5Purple);
            const mG = lerp(lerp(0.84, 0.28, s5Crimson), 0.30, s5Purple);
            const mB = lerp(lerp(0.82, 0.32, s5Crimson), 0.58, s5Purple);
            gl.uniform3f(uWorld.uAmbient, mR * ambMul, mG * ambMul, mB * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.08 * b25);
            const gz = lerp(-1.2, S5_MID_Z, b25);
            const midY0 = -0.62;
            const railV = S5_RAIL_V, railH = S5_MID_H * railV;
            const wingU = 0.06, wingW = S5_MID_W * wingU;
            let li = 0;
            for (let wx = S5_MID_X0 + 0.01; wx > -40.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? wingU : 0.0, uR = li % 2 === 0 ? 0.0 : wingU;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, uL, 0, uR, railV);
            }
            let ri = 0;
            for (let wx = S5_MID_X0 + S5_MID_W - 0.01; wx < 40.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 1.0 - wingU, uR = ri % 2 === 0 ? 1.0 - wingU : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, uL, 0, uR, railV);
            }
            drawQuad(S5_MID_X0, midY0, gz, S5_MID_X0 + S5_MID_W, midY0, gz, S5_MID_X0, S5_MID_H + midY0, gz, S5_MID_X0 + S5_MID_W, S5_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid6 && s6Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid6.tex);
            gl.uniform1f(uWorld.uAlpha, s6Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.28);
            const m6R = lerp(0.84, 0.90, s6BloodMix);
            const m6G = lerp(0.84, 0.56, s6BloodMix);
            const m6B = lerp(0.95, 0.66, s6BloodMix);
            gl.uniform3f(uWorld.uAmbient, m6R * ambMul, m6G * ambMul, m6B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.08 * b25);
            const gz = lerp(-1.2, S6_MID_Z, b25);
            const midY0 = -0.35;
            const railV = S6_RAIL_V, railH = S6_MID_H * railV;
            const wingU = 0.06, wingW = S6_MID_W * wingU;
            let li = 0;
            for (let wx = S6_MID_X0 + 0.01; wx > -40.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? wingU : 0.0, uR = li % 2 === 0 ? 0.0 : wingU;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, uL, 0, uR, railV);
            }
            let ri = 0;
            for (let wx = S6_MID_X0 + S6_MID_W - 0.01; wx < 40.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 1.0 - wingU, uR = ri % 2 === 0 ? 1.0 - wingU : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, uL, 0, uR, railV);
            }
            drawQuad(S6_MID_X0, midY0, gz, S6_MID_X0 + S6_MID_W, midY0, gz, S6_MID_X0, S6_MID_H + midY0, gz, S6_MID_X0 + S6_MID_W, S6_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          // 2b) Stage 7 Phase 2 Colossal Xuanwu Titan Background Layer (strictly behind tMid7 balustrade)
          if (isS7 && s7Mix > 0.001 && typeof xwOn === "function" && xwOn() && typeof getXwSprites === "function") {
            const X = Game.xw, C = xwDef(), G7 = Config.groundY, xsp = getXwSprites().imgs;
            const crN = X.legs.filter(l => l.crack >= C.crackHits).length;
            const bIm = (X.stun > 0 || crN >= 3) ? (xsp.body_cracked || xsp.body) : xsp.body;
            const zTitan = lerp(-1.4, -4.65, b25);
            const riseOff = (1 - easeOut(clamp(X.riseP == null ? 1 : X.riseP, 0, 1))) * 11.0;
            const sinkOff = X.low * 3.2;
            const breathY = Math.sin(fx.time * 0.78) * 0.20 * (1 - X.low * 0.6);
            const hitK = (X.bodyHitT || 0) > 0 ? (X.bodyHitT / 0.22) : 0;
            const tremX = hitK > 0 ? Math.sin(fx.time * 68) * 0.14 * hitK : 0;
            const titanCx = to3DX(X.cx) + tremX;
            const titanW = 39.0;
            const xwBgAmb = [0.78 * ambMul, 0.90 * ambMul, 0.94 * ambMul];

            // Idle coiled serpent tail emerging behind left balustrade clouds (when not sweeping/fallen)
            if (X.stun <= 0 && !(X.act && X.act.k === "tail") && X.sweepT <= 0) {
              const tImBg = xsp.tail_idle;
              if (tImBg && tImBg.complete && tImBg.naturalWidth) {
                const swayY = Math.sin(fx.time * 0.95 + 0.8) * 24;
                const tw7 = 760, th7 = 540;
                const mTBg = a2d.trans(a2d.id(), X.cx - 640 + Math.sin(fx.time * 0.6) * 20, G7 - 310 + swayY + riseOff * PPU + sinkOff * PPU * 0.55);
                gl.uniform1f(uWorld.uFogAmt, 0.22 * b25);
                drawSprite2DIn3D(tImBg, 0, 0, tImBg.naturalWidth, tImBg.naturalHeight, mTBg, -tw7 * (605 / 620), -th7 * (215 / 440), tw7, th7, lerp(-1.3, -4.10, b25), {
                  ambient: [0.64 * ambMul, 0.78 * ambMul, 0.80 * ambMul], lightOn: useLights, rimStr: 0.28, alpha: s7Mix
                });
                gl.uniform1f(uWorld.uFogAmt, 0.0);
              }
            }

            // Mountain-sized colossal Xuanwu carapace behind balustrade (only half/part fits in viewport)
            if (bIm && bIm.complete && bIm.naturalWidth) {
              const tBody = getTex(bIm, false);
              if (tBody) {
                const titanH = titanW * (bIm.naturalHeight / Math.max(1, bIm.naturalWidth));
                const yBot = -3.6 - riseOff - sinkOff + breathY;
                const yTop = yBot + titanH;
                gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
                gl.bindTexture(gl.TEXTURE_2D, tBody.tex);
                gl.uniform1f(uWorld.uAddFx, 0.0);
                gl.uniform1f(uWorld.uHueShift, 0.0);
                gl.uniform1f(uWorld.uCharShade, 0.0);
                gl.uniform1f(uWorld.uIsReflect, 0.0);
                gl.uniform1f(uWorld.uIsFloor, 0.0);
                gl.uniform1f(uWorld.uIsShadow, 0.0);
                gl.uniform1f(uWorld.uMirrorX, 0.0);
                gl.uniform1f(uWorld.uUvScaleX, 1.0);
                gl.uniform1f(uWorld.uUvScaleY, 1.0);
                gl.uniform1f(uWorld.uUvOffX, 0.0);
                gl.uniform1f(uWorld.uClipY, -10.0);
                gl.uniform1f(uWorld.uAlpha, s7Mix);
                gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
                gl.uniform1f(uWorld.uRimStr, 0.42);
                gl.uniform3f(uWorld.uAmbient, xwBgAmb[0], xwBgAmb[1], xwBgAmb[2]);
                gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
                gl.uniform1f(uWorld.uFogAmt, lerp(0.13, 0.20, X.low) * b25);
                gl.uniform1f(uWorld.uFlash, hitK > 0 ? 0.16 * hitK : 0.0);
                drawQuad(titanCx - titanW * 0.5, yBot, zTitan, titanCx + titanW * 0.5, yBot, zTitan, titanCx - titanW * 0.5, yTop, zTitan, titanCx + titanW * 0.5, yTop, zTitan, 0, 0, 1, 1);
                gl.uniform1f(uWorld.uFlash, 0.0);
                gl.uniform1f(uWorld.uRimStr, 0.0);
                gl.uniform1f(uWorld.uFogAmt, 0.0);
              }
            }

            // Drifting cloud-sea mist strip curling across titan lower flanks behind balustrade
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 1.15);
            gl.uniform1f(uMist.uSeed, 7.4);
            gl.uniform1f(uMist.uAlpha, 0.30 * s7Mix);
            gl.uniform3f(uMist.uColor, s7MistR * ambMul, s7MistG * ambMul, s7MistB * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            const zMistXw = lerp(-1.25, -4.05, b25);
            drawQuad(-36, -0.3, zMistXw, 36, -0.3, zMistXw, -36, 3.4, zMistXw, 36, 3.4, zMistXw, 0, 0, 1, 1);
            bindWorldBase(vp);
          }
          if (tMid7 && s7Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid7.tex);
            gl.uniform1f(uWorld.uAlpha, s7Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.30);
            const m7R = lerp(0.98, 0.72, s7XwMix);
            const m7G = lerp(0.96, 0.85, s7XwMix);
            const m7B = lerp(0.92, 0.90, s7XwMix);
            gl.uniform3f(uWorld.uAmbient, m7R * ambMul, m7G * ambMul, m7B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, lerp(0.06, 0.12, s7XwMix) * b25);
            const gz = lerp(-1.2, S7_MID_Z, b25);
            const midY0 = -0.35;
            const railV = S7_RAIL_V, railH = S7_MID_H * railV;
            const wingU = 0.055, wingW = S7_MID_W * wingU;
            let li = 0;
            for (let wx = S7_MID_X0 + 0.01; wx > -44.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? wingU : 0.0, uR = li % 2 === 0 ? 0.0 : wingU;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, railH + midY0, gz, wx, railH + midY0, gz, uL, 0, uR, railV);
            }
            let ri = 0;
            for (let wx = S7_MID_X0 + S7_MID_W - 0.01; wx < 44.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 1.0 - wingU, uR = ri % 2 === 0 ? 1.0 - wingU : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, railH + midY0, gz, wx + wingW, railH + midY0, gz, uL, 0, uR, railV);
            }
            drawQuad(S7_MID_X0, midY0, gz, S7_MID_X0 + S7_MID_W, midY0, gz, S7_MID_X0, S7_MID_H + midY0, gz, S7_MID_X0 + S7_MID_W, S7_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid8 && s8Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid8.tex);
            gl.uniform1f(uWorld.uAlpha, s8Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.34);
            const m8R = lerp(lerp(0.84, 0.88, s8D), 0.88, s8T);
            const m8G = lerp(lerp(0.88, 0.56, s8D), 0.72, s8T);
            const m8B = lerp(lerp(0.96, 0.74, s8D), 0.98, s8T);
            gl.uniform3f(uWorld.uAmbient, m8R * ambMul, m8G * ambMul, m8B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, lerp(lerp(0.08, 0.14, s8D), 0.12, s8T) * b25);
            const gz = lerp(-1.2, S8_MID_Z, b25);
            const midY0 = -0.35;
            const railV = S8_RAIL_V, railH = S8_MID_H * railV;
            const wingU = 0.085, wingW = S8_MID_W * wingU;
            let li = 0;
            for (let wx = S8_MID_X0 + 0.01; wx > -44.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? wingU : 0.0, uR = li % 2 === 0 ? 0.0 : wingU;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, S8_MID_H + midY0, gz, wx, S8_MID_H + midY0, gz, uL, 0, uR, 1);
            }
            let ri = 0;
            for (let wx = S8_MID_X0 + S8_MID_W - 0.01; wx < 44.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 1.0 - wingU, uR = ri % 2 === 0 ? 1.0 - wingU : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, S8_MID_H + midY0, gz, wx + wingW, S8_MID_H + midY0, gz, uL, 0, uR, 1);
            }
            drawQuad(S8_MID_X0, midY0, gz, S8_MID_X0 + S8_MID_W, midY0, gz, S8_MID_X0, S8_MID_H + midY0, gz, S8_MID_X0 + S8_MID_W, S8_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }
          if (tMid9 && s9Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tMid9.tex);
            gl.uniform1f(uWorld.uAlpha, s9Mix);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.38);
            const m9R = lerp(0.84, 0.90, s9P2);
            const m9G = lerp(0.88, 0.46, s9P2);
            const m9B = lerp(0.96, 0.56, s9P2);
            gl.uniform3f(uWorld.uAmbient, m9R * ambMul, m9G * ambMul, m9B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, lerp(0.08, 0.14, s9P2) * b25);
            const gz = lerp(-1.2, S9_MID_Z, b25);
            const midY0 = -0.35;
            const wingU = 0.035, wingW = S9_MID_W * wingU;
            let li = 0;
            for (let wx = S9_MID_X0 + 0.01; wx > -44.0; wx -= wingW, li++) {
              const uL = li % 2 === 0 ? wingU : 0.0, uR = li % 2 === 0 ? 0.0 : wingU;
              drawQuad(wx - wingW, midY0, gz, wx, midY0, gz, wx - wingW, S9_MID_H + midY0, gz, wx, S9_MID_H + midY0, gz, uL, 0, uR, 1);
            }
            let ri = 0;
            for (let wx = S9_MID_X0 + S9_MID_W - 0.01; wx < 44.0; wx += wingW, ri++) {
              const uL = ri % 2 === 0 ? 1.0 : 1.0 - wingU, uR = ri % 2 === 0 ? 1.0 - wingU : 1.0;
              drawQuad(wx, midY0, gz, wx + wingW, midY0, gz, wx, S9_MID_H + midY0, gz, wx + wingW, S9_MID_H + midY0, gz, uL, 0, uR, 1);
            }
            drawQuad(S9_MID_X0, midY0, gz, S9_MID_X0 + S9_MID_W, midY0, gz, S9_MID_X0, S9_MID_H + midY0, gz, S9_MID_X0 + S9_MID_W, S9_MID_H + midY0, gz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
          }

          // 3b) #105 Xianxia Sky Bagua Formation & Storm-Cloud Vortex (Stage 2 b2sword, Stage 4 sword rain / g_s4, Stage 8 g_s8a)
          const useB2 = (isS2 || isS9) && fx.bagua2A > 0.01;
          const useB4 = (isS4 || isS9) && !useB2 && fx.bagua4A > 0.01;
          const useB8 = isS8 && fx.bagua8A > 0.01;
          if (Tune.v("s1_ribbon") >= 0.5 && (useB2 || useB4 || useB8)) {
            const bA = useB2 ? fx.bagua2A : (useB8 ? fx.bagua8A : fx.bagua4A);
            const bCx = to3DX(useB2 ? Player.x : (useB8 ? Boss.x : (Boss._pp ? Boss._pp.spiritX : Boss.x)));
            const bHW = useB2 ? 5.8 : (useB8 ? 6.4 : 8.2);
            const camLift = useB2 ? Math.max(0, -(cam.y || 0) / PPU) : 0;
            const bYFront = useB2 ? (4.90 + camLift * 0.55) : (useB8 ? 4.95 : 5.15);
            const bYRear = useB2 ? (3.65 + camLift * 0.55) : (useB8 ? 3.55 : 3.25);
            const bZFront = useB2 ? 0.85 : (useB8 ? 0.10 : -0.65);
            const bZRear = useB2 ? -1.15 : (useB8 ? -2.05 : -3.15);
            const rainOn = useB2
              ? !!(typeof Ult !== "undefined" && Ult.rain && Ult.rain.length)
              : (useB8 ? true : !!((Boss._pp && Boss._pp.marks && Boss._pp.marks.length) || (Boss._ult && Boss._ult.kind === "g_s4")));
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uVfx.uKind, 3.0);
            gl.uniform1f(uVfx.uAge, fx.time);
            gl.uniform4f(uVfx.uParam, rainOn ? 1.0 : 0.35, 0.0, 0.0, 0.0);
            gl.uniform4f(uVfx.uColA, useB2 ? 0.16 : (useB8 ? 0.30 : 0.22), useB2 ? 0.76 : (useB8 ? 0.84 : 0.72), 1.0, bA * 0.92);
            gl.uniform4f(uVfx.uColB, 0.92, 0.99, 1.0, 1.28);
            gl.uniform4f(uVfx.uInk, 0.04, 0.09, 0.19, 0.90);
            drawQuad(bCx - bHW, bYFront, bZFront, bCx + bHW, bYFront, bZFront, bCx - bHW, bYRear, bZRear, bCx + bHW, bYRear, bZRear, 0, 0, 1, 1);
            if (rainOn) {
              gl.useProgram(pRibbon);
              gl.uniformMatrix4fv(uRibbon.uVP, false, vp);
              gl.uniform1f(uRibbon.uTime, fx.time);
              gl.uniform1f(uRibbon.uInkMode, 4.0);
              gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVbo);
              useAttribs([aRibbon.aPos, aRibbon.aUv, aRibbon.aCol]);
              gl.vertexAttribPointer(aRibbon.aPos, 3, gl.FLOAT, false, 36, 0);
              gl.vertexAttribPointer(aRibbon.aUv, 2, gl.FLOAT, false, 36, 12);
              gl.vertexAttribPointer(aRibbon.aCol, 4, gl.FLOAT, false, 36, 20);
              gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
              const bgData = new Float32Array(2 * 2 * 9);
              for (let ri = 0; ri < 12; ri++) {
                const ph = (fx.time * (1.8 + (ri % 3) * 0.45) + ri * 0.37) % 1.0;
                const rx = bCx + ((ri - 5.5) / 5.5) * bHW * 0.85 + Math.sin(ri * 3.1) * 0.35;
                const rz = useB2 ? (-0.95 + (ri % 4) * 0.50) : (useB8 ? (-1.6 + (ri % 4) * 0.42) : (-2.4 + (ri % 4) * 0.35));
                const yHead = lerp(bYFront - 0.15, 0.1, ph);
                const yTail = yHead + 1.45;
                const hw = 0.045 + (ri % 3) * 0.015;
                const aS = bA * (0.34 + 0.22 * (1 - ph)) * Math.sin(ph * Math.PI);
                gl.uniform1f(uRibbon.uSeed, ri * 1.9);
                bgData[0] = rx - hw; bgData[1] = yTail; bgData[2] = rz; bgData[3] = 0; bgData[4] = 0;
                bgData[5] = 0.22; bgData[6] = 0.80; bgData[7] = 1.0; bgData[8] = aS;
                bgData[9] = rx + hw; bgData[10] = yTail; bgData[11] = rz; bgData[12] = 0; bgData[13] = 1;
                bgData[14] = 0.22; bgData[15] = 0.80; bgData[16] = 1.0; bgData[17] = aS;
                bgData[18] = rx - hw; bgData[19] = yHead; bgData[20] = rz; bgData[21] = 1; bgData[22] = 0;
                bgData[23] = 0.88; bgData[24] = 0.98; bgData[25] = 1.0; bgData[26] = aS;
                bgData[27] = rx + hw; bgData[28] = yHead; bgData[29] = rz; bgData[30] = 1; bgData[31] = 1;
                bgData[32] = 0.88; bgData[33] = 0.98; bgData[34] = 1.0; bgData[35] = aS;
                gl.bufferData(gl.ARRAY_BUFFER, bgData, gl.DYNAMIC_DRAW);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
              }
              gl.uniform1f(uRibbon.uInkMode, 0.0);
              gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            }
            bindWorldBase(vp);
          }

          // 4) Courtyard Floor (Stage 1 Bluestone / Stage 2 Jade Terrace + Bagua / Stage 3 Flagstone)
          if (tFlr && s1Vis > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform3f(uWorld.uAmbient, 0.90 * ambMul, 0.94 * ambMul, 1.02 * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s1Vis);
            gl.uniform1f(uWorld.uUvScaleX, 68.0 / 4.2);
            gl.uniform1f(uWorld.uUvScaleY, 9.45 / 4.2);
            drawQuad(-34, 0, 5.6, 34, 0, 5.6, -34, 0, -3.85, 34, 0, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr2 && s2Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr2.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform3f(uWorld.uAmbient, lerp(0.98, 0.72, mTint) * ambMul, lerp(1.0, 0.70, mTint) * ambMul, lerp(1.02, 0.94, mTint) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s2Mix);
            gl.uniform1f(uWorld.uUvScaleX, 68.0 / 4.2);
            gl.uniform1f(uWorld.uUvScaleY, 9.45 / 4.2);
            drawQuad(-34, 0.002, 5.6, 34, 0.002, 5.6, -34, 0.002, -3.85, 34, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr3 && s3Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr3.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform3f(uWorld.uAmbient, lerp(0.98, 0.64, s3Dim) * ambMul, lerp(1.0, 0.68, s3Dim) * ambMul, lerp(1.0, 0.84, s3Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s3Mix);
            gl.uniform1f(uWorld.uUvScaleX, 68.0 / 4.2);
            gl.uniform1f(uWorld.uUvScaleY, 9.45 / 4.2);
            drawQuad(-34, 0.002, 5.6, 34, 0.002, 5.6, -34, 0.002, -3.85, 34, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr4 && s4Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr4.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            gl.uniform3f(uWorld.uAmbient, lerp(0.82, 0.48, s4Dim) * ambMul, lerp(0.86, 0.54, s4Dim) * ambMul, lerp(0.90, 0.66, s4Dim) * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s4Mix);
            gl.uniform1f(uWorld.uUvScaleX, 80.0 / 4.4);
            gl.uniform1f(uWorld.uUvScaleY, 10.05 / 4.4);
            drawQuad(-40, 0.002, 6.2, 40, 0.002, 6.2, -40, 0.002, -3.85, 40, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr5 && s5Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr5.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            const fR = lerp(lerp(0.92, 0.62, s5Crimson), 0.50, s5Purple);
            const fG = lerp(lerp(0.84, 0.28, s5Crimson), 0.30, s5Purple);
            const fB = lerp(lerp(0.82, 0.32, s5Crimson), 0.58, s5Purple);
            gl.uniform3f(uWorld.uAmbient, fR * ambMul, fG * ambMul, fB * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s5Mix);
            gl.uniform1f(uWorld.uUvScaleX, 80.0 / 4.4);
            gl.uniform1f(uWorld.uUvScaleY, 10.05 / 4.4);
            drawQuad(-40, 0.002, 6.2, 40, 0.002, 6.2, -40, 0.002, -3.85, 40, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr6 && s6Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr6.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            const f6R = lerp(0.86, 0.92, s6BloodMix);
            const f6G = lerp(0.84, 0.74, s6BloodMix);
            const f6B = lerp(0.94, 0.78, s6BloodMix);
            gl.uniform3f(uWorld.uAmbient, f6R * ambMul, f6G * ambMul, f6B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s6Mix);
            gl.uniform1f(uWorld.uUvScaleX, 80.0 / 4.4);
            gl.uniform1f(uWorld.uUvScaleY, 10.05 / 4.4);
            drawQuad(-40, 0.002, 6.2, 40, 0.002, 6.2, -40, 0.002, -3.85, 40, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr7 && s7Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr7.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            const f7R = lerp(0.96, 0.72, s7XwMix);
            const f7G = lerp(0.95, 0.86, s7XwMix);
            const f7B = lerp(0.92, 0.90, s7XwMix);
            gl.uniform3f(uWorld.uAmbient, f7R * ambMul, f7G * ambMul, f7B * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s7Mix);
            gl.uniform1f(uWorld.uUvScaleX, 88.0 / 4.4);
            gl.uniform1f(uWorld.uUvScaleY, 15.35 / 4.4);
            drawQuad(-44, 0.002, 11.5, 44, 0.002, 11.5, -44, 0.002, -3.85, 44, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr8 && s8Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr8.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            const f8FlR = lerp(lerp(0.84, 0.88, s8D), 0.84, s8T);
            const f8FlG = lerp(lerp(0.88, 0.62, s8D), 0.72, s8T);
            const f8FlB = lerp(lerp(0.96, 0.78, s8D), 0.96, s8T);
            gl.uniform3f(uWorld.uAmbient, f8FlR * ambMul, f8FlG * ambMul, f8FlB * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s8Mix);
            gl.uniform1f(uWorld.uUvScaleX, 80.0 / 4.4);
            gl.uniform1f(uWorld.uUvScaleY, 11.05 / 4.4);
            drawQuad(-40, 0.002, 7.2, 40, 0.002, 7.2, -40, 0.002, -3.85, 40, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (tFlr9 && s9Mix > 0.001) {
            gl.bindTexture(gl.TEXTURE_2D, tFlr9.tex);
            gl.uniform1f(uWorld.uMirrorX, 2.0);
            gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
            const f9FlR = lerp(0.82, 0.88, s9P2);
            const f9FlG = lerp(0.88, 0.64, s9P2);
            const f9FlB = lerp(0.96, 0.70, s9P2);
            gl.uniform3f(uWorld.uAmbient, f9FlR * ambMul, f9FlG * ambMul, f9FlB * ambMul);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 2.0);
            gl.uniform1f(uWorld.uAlpha, s9Mix);
            gl.uniform1f(uWorld.uUvScaleX, 80.0 / 4.4);
            gl.uniform1f(uWorld.uUvScaleY, 11.05 / 4.4);
            drawQuad(-40, 0.002, 7.2, 40, 0.002, 7.2, -40, 0.002, -3.85, 40, 0.002, -3.85, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
          }
          if (isS6 && ((Game.pools && Game.pools.length) || (Game.bossDeath && Game.bossDeath.out))) {
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uWorld.uIsShadow, 7.0);
            gl.uniform4f(uWorld.uTint, lerp(0.95, 1.0, s6BloodMix), lerp(0.24, 0.18, s6BloodMix), lerp(0.28, 0.22, s6BloodMix), 1.0);
            for (const z6 of (Game.pools || [])) {
              const fadeIn = clamp((z6.t || 0) / 0.35, 0, 1);
              const fadeOut = z6.dur ? clamp((z6.dur - z6.t) / 0.55, 0, 1) : 1;
              const cx6 = to3DX(z6.x), hw6 = ((z6.w * 0.54) / PPU) * lerp(0.68, 1.0, fadeOut);
              const hz6 = lerp(0.55, 0.92, fadeOut);
              gl.uniform1f(uWorld.uAlpha, fadeIn * fadeOut * s6Mix);
              drawQuad(cx6 - hw6, 0.012, hz6 + 0.04, cx6 + hw6, 0.012, hz6 + 0.04, cx6 - hw6, 0.012, -hz6 + 0.04, cx6 + hw6, 0.012, -hz6 + 0.04, 0, 0, 1, 1);
            }
            if (Game.bossDeath && Game.bossDeath.out) {
              const e6 = Math.max(0, (performance.now() - Game.bossDeath.t0) / 1000);
              const mp6 = clamp(e6 / 0.85, 0, 1);
              const cxD = to3DX(Boss.x), hwD = lerp(0.50, 2.05, mp6), hzD = lerp(0.32, 0.92, mp6);
              gl.uniform1f(uWorld.uAlpha, clamp(e6 / 0.42, 0, 1) * s6Mix);
              drawQuad(cxD - hwD, 0.014, hzD, cxD + hwD, 0.014, hzD, cxD - hwD, 0.014, -hzD, cxD + hwD, 0.014, -hzD, 0, 0, 1, 1);
            }
            gl.uniform1f(uWorld.uIsShadow, 0.0);
            gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
          }
          if (s2Mix > 0.05) {
            const p2B = Config.bossPhase === 2;
            const bGlow = s2Mix * (0.76 + 0.12 * Math.sin(fx.time * 1.8));
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uWorld.uIsShadow, 4.0);
            gl.uniform1f(uWorld.uAlpha, bGlow);
            gl.uniform4f(uWorld.uTint, p2B ? 0.30 : 0.38, p2B ? 0.98 : 0.94, p2B ? 0.72 : 0.84, 1.0);
            const bRx = 5.0, bZ0 = 2.65, bZ1 = -3.35;
            drawQuad(S2_BAGUA_CX - bRx, 0.008, bZ0, S2_BAGUA_CX + bRx, 0.008, bZ0, S2_BAGUA_CX - bRx, 0.008, bZ1, S2_BAGUA_CX + bRx, 0.008, bZ1, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsShadow, 0.0);
          }

          // 5) 3D Contact Shadows
          const bd = Boss._glDraw, pd = Player._glDraw;
          const s6MeltK = (isS6 && bd && bd.s6Melt) ? bd.s6Melt : 0;
          const s6HideSh = (isS6 && bd && bd.s6NoShadow) ? 1 : s6MeltK;
          const drawShadow = (wx, lift, rx, rz, aBase) => {
            const k = clamp(1 - Math.max(0, lift) / 420, 0.15, 1);
            const sx = to3DX(wx), rr = rx * clamp(1 - Math.max(0, lift) / 900, 0.5, 1);
            gl.uniform1f(uWorld.uIsShadow, 1.0);
            gl.uniform1f(uWorld.uAlpha, aBase * k);
            drawQuad(sx - rr, 0.01, rz, sx + rr, 0.01, rz, sx - rr, 0.01, -rz, sx + rr, 0.01, -rz, 0, 0, 1, 1);
            gl.uniform1f(uWorld.uIsShadow, 0.0);
          };
          const gyHub = Config.groundY;
          const hubFlickVal = (inHub && typeof hubFlick === "function") ? hubFlick() : 1.0;
          const hubGateX = HUB_GATE_L, hubGateY = gyHub - 1259 * HUB_GATE_S + GROUND_SINK - 8;
          const hubGateW = 1476 * HUB_GATE_S, hubGateH = 1315 * HUB_GATE_S;
          const hubTalking = typeof DLG !== "undefined" && DLG.active && Game.mode === "hub";
          const hubCyc = fx.time % 8;
          const shimeiPose = hubTalking ? 3 : hubCyc > 6.4 ? 4 : (Math.floor(fx.time / 0.9) % 2) + 1;
          const aShimei = inHub ? getBgArt("hub_shimei_" + shimeiPose) : null;
          const aHubGate = inHub ? getBgArt("hub_gate") : null;
          const aHubGateF = inHub ? getBgArt("hub_gate_front") : null;
          const aFireBase = inHub ? getBgArt("hub_fire_base") : null;
          const sK = 0.346, shimeiM = a2d.scale(a2d.trans(a2d.id(), HUB_NPC_X, gyHub + GROUND_SINK), -sK, sK);

          if (inHub) {
            drawShadow(HUB_FIRE_X, 0, 0.95, 0.42, 0.48);
            if (aShimei && aShimei.ok) drawShadow(HUB_NPC_X, 0, 0.65, 0.45, 0.36);
          }
          if (bd && !Boss._introHide && !Boss._ilDraw && s6HideSh < 0.99) {
            let bRx = 1.48, bRz = 0.92;
            if (isS5) {
              const sm = Boss._scaleMul || 1;
              const isGiant = Boss.stance === "B";
              bRx = (isGiant ? 2.65 : 1.35) * sm;
              bRz = (isGiant ? 1.15 : 0.78) * sm;
            } else if (isS6) {
              bRx = 1.65;
              bRz = 0.98;
            } else if (isS7) {
              bRx = 1.62;
              bRz = 0.96;
            }
            drawShadow(Boss.x, Config.groundY - Boss.y, bRx, bRz, (useLights ? 0.46 : 0.68) * (1 - s6HideSh));
          }
          if (isS7 && typeof xwOn === "function" && xwOn()) {
            const X = Game.xw, C = xwDef(), G7 = Config.groundY;
            if (X.stun > 0) drawShadow(xwTailX() + 15, 0, 4.5, 1.15, 0.50);
            X.legs.forEach((l) => {
              if (l.st !== "aim" && l.st !== "plant" && l.st !== "lift") return;
              const lift = l.st === "plant" ? 0 : (l.st === "lift" ? lerp(0, 520, clamp(1 - l.t / 0.5, 0, 1)) : 480);
              drawShadow(l.x, lift, 1.95, 0.92, 0.48);
            });
            if (Boss.hp > 0) drawShadow(Boss.x, G7 - Boss.y, 1.95, 0.88, 0.38);
          }
          if (pd) drawShadow(Player.x, PG() - Player.y, 0.94, 0.68, useLights ? 0.42 : 0.62);
          if (isS4 && Boss._pp && Game.mode === "battle" && !Boss._pp._hide) {
            const P4s = Boss._pp, Gs = Config.groundY;
            if (P4s.sword && P4s.sword.mode !== "gone") drawShadow(P4s.sword.x, Gs - P4s.sword.tip, 0.95, 0.46, 0.34);
            for (const hs of P4s.hands) {
              drawShadow(hs.x, Gs - hs.y, 0.72, 0.34, 0.28);
            }
          }
          if ((isS4 || isS9) && Boss._ult && Boss._ult.kind === "g_s4" && Boss._ult.sw) {
            const Gs = Config.groundY;
            for (const sw4 of Boss._ult.sw) {
              if (sw4.st !== "gone" && sw4.a > 0.05) drawShadow(sw4.x, Gs - sw4.y, 0.56, 0.26, 0.22 * sw4.a);
            }
          }
          if (useLights && b25 > 0.08) {
            if (inHub && aHubGate && aHubGate.ok) {
              drawSprite2DIn3D(aHubGate.img, 0, 0, aHubGate.img.naturalWidth, aHubGate.img.naturalHeight, a2d.id(), hubGateX, hubGateY, hubGateW, hubGateH, -0.19, {
                alpha: 0.32,
                floorShadow: { groundY: gyHub + GROUND_SINK, skewX: 0.50 * hubFlickVal, leanZ: 0.34 * b25 }
              });
            }
            if (inHub && aShimei && aShimei.ok) {
              drawSprite2DIn3D(aShimei.img, 0, 0, aShimei.img.naturalWidth, aShimei.img.naturalHeight, shimeiM, -200, -695, 400, 700, -0.28, {
                alpha: 0.38,
                floorShadow: { groundY: gyHub + GROUND_SINK, skewX: 0.55 * hubFlickVal, leanZ: 0.36 * b25 }
              });
            }
            if (bd && bd.img && !Boss._introHide && !Boss._ilDraw && !bd.deathRot && s6HideSh < 0.99 && (!bd.isMirror || ((bd.s9RiseP == null || bd.s9RiseP >= 0.35) && (bd.s9Dissolve || 0) <= 0.7))) {
              const hk = clamp(1 - Math.max(0, Config.groundY - Boss.y) / 360, 0.15, 1);
              const bOxS = bd.anchorX != null ? bd.anchorX : -450, bOyS = bd.anchorY != null ? bd.anchorY : -560;
              const s9ShFade = bd.isMirror ? clamp((1 - (bd.s9Dissolve || 0)) * ((bd.s9RiseP == null) ? 1 : bd.s9RiseP), 0, 1) : 1;
              drawSprite2DIn3D(bd.img, 0, 0, bd.img.naturalWidth, bd.img.naturalHeight, fighterMatrix(bd), bOxS, bOyS, bd.img.naturalWidth, bd.img.naturalHeight, 0.0, {
                alpha: 0.42 * bd.alpha * hk * (1 - s6HideSh) * s9ShFade,
                floorShadow: { groundY: Config.groundY + GROUND_SINK, skewX: clamp((Boss.x - 1600) * 0.00018, -0.22, 0.22), leanZ: 0.44 * b25 }
              });
            }
            if (pd && pd.img) {
              const hk = clamp(1 - Math.max(0, PG() - Player.y) / 360, 0.15, 1);
              const useHubSh = inHub && (isPureHub || Player.x < 120);
              const pSkew = useHubSh ? clamp((Player.x - HUB_FIRE_X) / 420, -0.95, 0.95) * hubFlickVal : clamp((Player.x - 1600) * 0.00018, -0.22, 0.22);
              const pLean = useHubSh ? 0.38 * b25 : 0.44 * b25;
              drawSprite2DIn3D(pd.img, 0, 0, pd.img.naturalWidth, pd.img.naturalHeight, fighterMatrix(pd), -pd.img.naturalWidth / 2, 31 - pd.img.naturalHeight, pd.img.naturalWidth, pd.img.naturalHeight, 0.0, {
                alpha: 0.40 * pd.alpha * hk,
                floorShadow: { groundY: PG() + GROUND_SINK, skewX: pSkew, leanZ: pLean }
              });
            }
          }

          // 5b) Molten Vein Ground Fissures (global Plan A VFX — 00GameDevs-VFX-Library)
          if (fx.fissures.length > 0 && Tune.v("s1_ribbon") >= 0.5) {
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uWorld.uIsShadow, 6.0);
            for (const fi of fx.fissures) {
              const k = clamp(fi.life / fi.maxLife, 0, 1);
              if (k <= 0.01) continue;
              gl.uniform1f(uWorld.uFlash, k);
              gl.uniform1f(uWorld.uAlpha, clamp(k * 1.4, 0, 1));
              gl.uniform4f(uWorld.uTint, fi.col[0], fi.col[1], fi.col[2], 1.0);
              drawQuad(fi.x - fi.w * 0.5, 0.018, fi.z + fi.d, fi.x + fi.w * 0.5, 0.018, fi.z + fi.d, fi.x - fi.w * 0.5, 0.018, fi.z - fi.d, fi.x + fi.w * 0.5, 0.018, fi.z - fi.d, 0, 0, 1, 1);
            }
            gl.uniform1f(uWorld.uIsShadow, 0.0);
            gl.uniform1f(uWorld.uFlash, 0.0);
            gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
          }

          // 5c) Procedural Ground VFX (#95 Thunder/Demon Sigils & #72 Frost Eruption Rings)
          const hasS7Sigil = (isS7 || isS9) && typeof GU !== "undefined" && GU.hz && GU.hz.some(h => !h.done && h.art && h.art[0] === "boss7afx" && h.art[1] === 2);
          const hasS8Sigil = (isS8 || isS9) && typeof GU !== "undefined" && GU.hz && GU.hz.some(h => !h.done && (h.s8Thunder || h.s8DemonPillar));
          const hasS9Sigil = isS9 && typeof GU !== "undefined" && GU.hz && GU.hz.some(h => !h.done && h.s9Pillar);
          const hasFlatVfx = fx.vfxQuads.some(q => q.flat);
          if (Tune.v("s1_ribbon") >= 0.5 && (hasS7Sigil || hasS8Sigil || hasS9Sigil || hasFlatVfx)) {
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            if (hasS7Sigil) {
              for (const h of GU.hz) {
                if (h.done || !h.art || h.art[0] !== "boss7afx" || h.art[1] !== 2) continue;
                const sx = to3DX(h.x), hw = (h.w * 0.88) / PPU, hd = 0.78;
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                gl.uniform1f(uVfx.uKind, 4.0);
                gl.uniform1f(uVfx.uAge, pr);
                gl.uniform4f(uVfx.uParam, (h.x * 0.02) % 6.28, 0, 0, 0.0);
                gl.uniform4f(uVfx.uColA, 1.0, 0.72, 0.16, 0.96);
                gl.uniform4f(uVfx.uColB, 1.0, 0.97, 0.88, 1.35);
                gl.uniform4f(uVfx.uInk, 0.62, 0.24, 0.02, 0.82);
                drawQuad(sx - hw, 0.022, 0.04 + hd, sx + hw, 0.022, 0.04 + hd, sx - hw, 0.022, 0.04 - hd, sx + hw, 0.022, 0.04 - hd, 0, 0, 1, 1);
              }
            }
            if (hasS8Sigil) {
              for (const h of GU.hz) {
                if (h.done || (!h.s8Thunder && !h.s8DemonPillar)) continue;
                const sx = to3DX(h.x), hw = ((h.w || 200) * 0.56) / PPU, hd = 0.74;
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                gl.uniform1f(uVfx.uKind, 4.0);
                gl.uniform1f(uVfx.uAge, pr);
                gl.uniform4f(uVfx.uParam, (h.x * 0.023) % 6.28, 0, 0, 0.0);
                if (h.s8DemonPillar) {
                  gl.uniform4f(uVfx.uColA, 0.94, 0.16, 0.48, 0.96);
                  gl.uniform4f(uVfx.uColB, 1.0, 0.76, 0.92, 1.32);
                  gl.uniform4f(uVfx.uInk, 0.24, 0.02, 0.14, 0.86);
                } else {
                  gl.uniform4f(uVfx.uColA, 0.78, 0.36, 1.0, 0.96);
                  gl.uniform4f(uVfx.uColB, 1.0, 0.94, 0.68, 1.38);
                  gl.uniform4f(uVfx.uInk, 0.24, 0.06, 0.40, 0.86);
                }
                drawQuad(sx - hw, 0.022, 0.04 + hd, sx + hw, 0.022, 0.04 + hd, sx - hw, 0.022, 0.04 - hd, sx + hw, 0.022, 0.04 - hd, 0, 0, 1, 1);
              }
            }
            if (hasS9Sigil) {
              for (const h of GU.hz) {
                if (h.done || !h.s9Pillar) continue;
                const sx = to3DX(h.x), hw = ((h.w || 200) * 0.56) / PPU, hd = 0.74;
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                gl.uniform1f(uVfx.uKind, 4.0);
                gl.uniform1f(uVfx.uAge, pr);
                gl.uniform4f(uVfx.uParam, (h.x * 0.029) % 6.28, 0, 0, 0.0);
                gl.uniform4f(uVfx.uColA, 0.96, 0.16, 0.28, 0.96);
                gl.uniform4f(uVfx.uColB, 1.0, 0.82, 0.78, 1.38);
                gl.uniform4f(uVfx.uInk, 0.20, 0.02, 0.06, 0.88);
                drawQuad(sx - hw, 0.022, 0.04 + hd, sx + hw, 0.022, 0.04 + hd, sx - hw, 0.022, 0.04 - hd, sx + hw, 0.022, 0.04 - hd, 0, 0, 1, 1);
              }
            }
            for (const q of fx.vfxQuads) {
              if (!q.flat) continue;
              const tq = clamp(q.age / Math.max(0.01, q.dur), 0, 1);
              gl.uniform1f(uVfx.uKind, q.kind);
              gl.uniform1f(uVfx.uAge, tq);
              gl.uniform4f(uVfx.uParam, q.seed || 0, 0, 0, q.sub || 0);
              gl.uniform4f(uVfx.uColA, q.colA[0], q.colA[1], q.colA[2], q.colA[3]);
              gl.uniform4f(uVfx.uColB, q.colB[0], q.colB[1], q.colB[2], q.colB[3]);
              gl.uniform4f(uVfx.uInk, q.ink[0], q.ink[1], q.ink[2], q.ink[3]);
              const hw = q.w * 0.5, hd = q.h * 0.5;
              drawQuad(q.x - hw, q.y, q.z + hd, q.x + hw, q.y, q.z + hd, q.x - hw, q.y, q.z - hd, q.x + hw, q.y, q.z - hd, 0, 0, 1, 1);
            }
            bindWorldBase(vp);
          }

          // 6) 3D Ground Reflections (Wet-Stone in S1 / Mirror-Jade in S2)
          const pt6Gl = isS6 && Game.partner && Game.partner._glDraw;
          if (pt6Gl && pt6Gl.alpha > 0.05) {
            drawShadow(pt6Gl.x, Math.max(24, Config.groundY - pt6Gl.y + 32), 0.78, 0.32, 0.34 * pt6Gl.alpha);
          }
          const fMul = 0.35 + 0.65 * ambMul;
          const d23Mix = clamp(s2Mix + s3Mix, 0, 1);
          const f8R = lerp(lerp(0.92, 0.96, s8D), 0.98, s8T);
          const f8G = lerp(lerp(0.94, 0.86, s8D), 0.92, s8T);
          const f8B = lerp(lerp(1.00, 0.94, s8D), 1.00, s8T);
          const f9R = lerp(0.94, 0.98, s9P2);
          const f9G = lerp(0.96, 0.88, s9P2);
          const f9B = lerp(1.00, 0.90, s9P2);
          const fighterAmb = useLights
            ? [
              lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.76, 0.96, d23Mix), 0.82, s4Mix), 0.92, s5Mix), lerp(0.92, 0.96, s6BloodMix), s6Mix), lerp(0.98, 0.88, s7XwMix), s7Mix), f8R, s8Mix), f9R, s9Mix) * fMul,
              lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.82, 0.97, d23Mix), 0.87, s4Mix), 0.86, s5Mix), lerp(0.92, 0.88, s6BloodMix), s6Mix), lerp(0.96, 0.96, s7XwMix), s7Mix), f8G, s8Mix), f9G, s9Mix) * fMul,
              lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.94, 0.99, d23Mix), 0.92, s4Mix), 0.84, s5Mix), lerp(0.98, 0.92, s6BloodMix), s6Mix), lerp(0.92, 0.99, s7XwMix), s7Mix), f8B, s8Mix), f9B, s9Mix) * fMul
            ]
            : [
              lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.86, 0.99, d23Mix), 0.90, s4Mix), 0.97, s5Mix), 0.98, s6Mix), lerp(0.99, 0.93, s7XwMix), s7Mix), 0.98, s8Mix), f9R, s9Mix) * fMul,
              lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.91, 1.00, d23Mix), 0.93, s4Mix), 0.93, s5Mix), 0.96, s6Mix), lerp(0.98, 0.98, s7XwMix), s7Mix), 0.96, s8Mix), f9G, s9Mix) * fMul,
              lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.99, 1.00, d23Mix), 0.97, s4Mix), 0.91, s5Mix), 1.00, s6Mix), lerp(0.96, 1.00, s7XwMix), s7Mix), 1.00, s8Mix), f9B, s9Mix) * fMul
            ];
          const reflAmb = [fighterAmb[0] * lerp(0.72, 0.86, dayMix), fighterAmb[1] * lerp(0.78, 0.94, dayMix), fighterAmb[2] * lerp(0.88, 0.92, dayMix)];

          // Stage 7 Phase 2 Xuanwu Foreground Crossing Pass (NO foreground body! Only sky-dropping legs & giant fallen/sweeping tail)
          if (isS7 && typeof xwOn === "function" && xwOn() && typeof getXwSprites === "function") {
            const X = Game.xw, C = xwDef(), G7 = Config.groundY, xsp = getXwSprites().imgs;
            const nowXw = performance.now();
            const xwAmb = [fighterAmb[0] * 0.82, fighterAmb[1] * 0.90, fighterAmb[2] * 0.88];
            const xwMossTint = [0.10, 0.22, 0.18, 0.12];

            // Fallen giant tail (Option A stun) OR tail sweep attack crossing over left balustrade
            if (X.stun > 0) {
              const txBase = xwTailX() - 295, tyBase = G7 - 122;
              const bx0 = X.cx - 940, by0 = G7 - 275, bz0 = lerp(-1.0, -3.50, b25);
              const bx1 = txBase + 95, by1 = tyBase + 6, bz1 = -0.19;
              const cpx = (bx0 + bx1) * 0.5 + 15, cpy = G7 - 255;
              const imNT = xsp.neck_thick;
              if (imNT && imNT.complete && imNT.naturalWidth) {
                const bSegs = 14;
                for (let s = 0; s < bSegs; s++) {
                  const t = (s + 0.5) / bSegs, om = 1 - t;
                  const px = om * om * bx0 + 2 * om * t * cpx + t * t * bx1;
                  const py = om * om * by0 + 2 * om * t * cpy + t * t * by1;
                  const tx = 2 * om * (cpx - bx0) + 2 * t * (bx1 - cpx);
                  const ty = 2 * om * (cpy - by0) + 2 * t * (by1 - cpy);
                  const ang = Math.atan2(ty, tx);
                  const segZ = lerp(bz0, bz1, Math.pow(t, 0.82));
                  const nw = 215, nh = lerp(228, 204, t);
                  const mB = a2d.scale(a2d.rot(a2d.trans(a2d.id(), px, py), ang), 1, Math.cos(ang) < 0 ? -1 : 1);
                  gl.uniform1f(uWorld.uFogAmt, lerp(0.18, 0.0, t) * b25);
                  drawSprite2DIn3D(imNT, 0, 0, imNT.naturalWidth, imNT.naturalHeight, mB, -nw * 0.5, -nh * 0.5, nw, nh, segZ, {
                    ambient: xwAmb, lightOn: useLights, rimStr: 0.25, clipY: -1.2, flash: X.tailT > 0 ? 0.55 : 0, tint: xwMossTint
                  });
                }
                gl.uniform1f(uWorld.uFogAmt, 0.0);
              }
              const tImL = xsp.tail_limp || xsp.tail_idle;
              if (tImL && tImL.complete && tImL.naturalWidth) {
                const tw7 = 780, th7 = 554;
                const pulse = 0.5 + 0.5 * Math.sin(nowXw / 130);
                const mTL = a2d.scale(a2d.rot(a2d.trans(a2d.id(), txBase, tyBase), -0.10), -1, 1);
                drawSprite2DIn3D(tImL, 0, 0, tImL.naturalWidth, tImL.naturalHeight, mTL, -tw7 * (605 / 620), -th7 * (215 / 440), tw7, th7, -0.18, {
                  ambient: xwAmb, lightOn: useLights, rimStr: 0.62, clipY: -1.2,
                  flash: X.tailT > 0 ? 0.72 : 0,
                  tint: [1.0, 0.90, 0.45, 0.12 + 0.07 * pulse]
                });
              }
            } else if ((X.act && X.act.k === "tail") || X.sweepT > 0) {
              const tKey = X.sweepT > 0 ? "tail_sweep" : "tail_raised";
              const tIm = xsp[tKey] || xsp.tail_idle;
              if (tIm && tIm.complete && tIm.naturalWidth) {
                const tw7 = 940, th7 = 665;
                const warnP = (X.act && X.act.k === "tail" && X.sweepT <= 0) ? clamp(X.act.t / Math.max(0.1, C.tail.wind), 0, 1) : 0;
                const mT = a2d.scale(a2d.trans(a2d.id(), X.cx - 860, X.sweepT > 0 ? (G7 - 150) : (G7 - 260 - warnP * 90)), -1, 1);
                drawSprite2DIn3D(tIm, 0, 0, tIm.naturalWidth, tIm.naturalHeight, mT, -tw7 * (605 / 620), -th7 * (215 / 440), tw7, th7, -0.20, {
                  ambient: xwAmb, lightOn: useLights, rimStr: 0.70, clipY: -1.2,
                  flash: X.tailT > 0 ? 0.65 : 0,
                  tint: warnP > 0 ? [1.0, 0.42, 0.42, 0.18 * warnP] : xwMossTint
                });
              }
            }

            // Upscaled pillar legs ONLY when slamming/planted/retracting (tops extend cleanly off top of viewport)
            X.legs.forEach((l, i) => {
              if (l.st !== "aim" && l.st !== "plant" && l.st !== "lift") return;
              const isFront = i >= 2;
              const cracked = l.crack >= C.crackHits;
              const planted = l.st === "plant";
              let fy = G7 - 480 + Math.sin(nowXw / 80) * 14;
              if (l.st === "plant") fy = G7 + 14;
              else if (l.st === "lift") fy = lerp(G7 + 14, G7 - 720, clamp(1 - l.t / 0.5, 0, 1));
              const lKey = (isFront ? "leg_f_" : "leg_b_") + (planted ? "plant" : "up") + (cracked ? "_cr" : "");
              const lIm = xsp[lKey] || xsp.leg_f_plant;
              if (lIm && lIm.complete && lIm.naturalWidth) {
                const lw7 = 460, lh7 = 795;
                const legTopY7 = fy - lh7;
                const lTint = (l.st === "plant" && !cracked && X.stun <= 0) ? [1.0, 0.88, 0.42, 0.14] : null;
                drawSprite2DIn3D(lIm, 0, 0, lIm.naturalWidth, lIm.naturalHeight, a2d.id(), l.x - lw7 * 0.5, legTopY7, lw7, lh7, isFront ? -0.26 : -0.30, {
                  ambient: xwAmb, lightOn: useLights, rimStr: 0.45, clipY: -0.02, flash: l.hitT > 0 ? 0.65 : 0, tint: lTint || xwMossTint
                });
              }
            });
          }
          if (useLights && b25 > 0.08) {
            if (inHub && aShimei && aShimei.ok) {
              drawSprite2DIn3D(aShimei.img, 0, 0, aShimei.img.naturalWidth, aShimei.img.naturalHeight, shimeiM, -200, -695, 400, 700, -0.29, {
                reflect: true, reflectY: gyHub + GROUND_SINK, alpha: b25 * 0.78, ambient: reflAmb, lightOn: false
              });
            }
            if (inHub && fxReady("campfire")) {
              const fsR = fxSheet("campfire"), cellR = fsR.img.naturalWidth / 4, fR = Math.floor(fx.time * 8) % 8;
              drawSprite2DIn3D(fsR.img, (fR % 4) * cellR, (fR < 4 ? 0 : 1) * cellR, cellR, cellR, a2d.id(), HUB_FIRE_X - 62, gyHub - 128, 124, 124, -0.06, {
                add: true, reflect: true, reflectY: gyHub + GROUND_SINK, alpha: b25 * 0.48, ambient: [1.0, 0.82, 0.62]
              });
            }
            if (pt6Gl && pt6Gl.img && pt6Gl.alpha > 0.05) {
              const ptmR = a2d.scale(a2d.trans(a2d.id(), pt6Gl.x, pt6Gl.y), pt6Gl.facing > 0 ? pt6Gl.scale : -pt6Gl.scale, pt6Gl.scale);
              drawSprite2DIn3D(pt6Gl.img, 0, 0, pt6Gl.img.naturalWidth, pt6Gl.img.naturalHeight, ptmR, -450, -535, 900, 600, -0.09, {
                reflect: true, reflectY: Config.groundY + GROUND_SINK, alpha: b25 * 0.72 * pt6Gl.alpha, ambient: reflAmb, lightOn: false
              });
            }
            if (bd && bd.img && !Boss._introHide && !bd.deathRot && (Config.groundY - Boss.y) < 220) {
              const hf = clamp(1 - Math.max(0, Config.groundY - Boss.y) / 220, 0, 1);
              const bOxR = bd.anchorX != null ? bd.anchorX : -450;
              const bOyR = bd.anchorY != null ? bd.anchorY : -560;
              const rOpts = {
                reflect: true,
                reflectY: Config.groundY + GROUND_SINK,
                alpha: isS9 ? (b25 * 0.96 * bd.alpha * hf * (1 - (bd.s9Dissolve || 0) * 0.85)) : (b25 * 0.90 * bd.alpha * hf),
                ambient: isS9 ? [0.95, 1.0, 1.04] : reflAmb,
                lightOn: false
              };
              if (isS9) rOpts.tint = bd.isMorph ? [0.58, 0.78, 0.95, 0.44] : [0.62, 0.86, 1.0, 0.36];
              drawSprite2DIn3D(bd.img, 0, 0, bd.img.naturalWidth, bd.img.naturalHeight, fighterMatrix(bd), bOxR, bOyR, bd.img.naturalWidth, bd.img.naturalHeight, -0.02, rOpts);
            }
            if (pd && pd.img && (PG() - Player.y) < 220) {
              const hf = clamp(1 - Math.max(0, PG() - Player.y) / 220, 0, 1);
              const pROpts = {
                reflect: true,
                reflectY: PG() + GROUND_SINK,
                alpha: isS9 ? (b25 * 0.96 * pd.alpha * hf) : (b25 * 0.90 * pd.alpha * hf),
                ambient: isS9 ? [1.0, 0.88, 0.90] : reflAmb,
                lightOn: false
              };
              if (isS9) pROpts.tint = [0.86, 0.14, 0.22, lerp(0.36, 0.56, s9P2)];
              drawSprite2DIn3D(pd.img, 0, 0, pd.img.naturalWidth, pd.img.naturalHeight, fighterMatrix(pd), -pd.img.naturalWidth / 2, 31 - pd.img.naturalHeight, pd.img.naturalWidth, pd.img.naturalHeight, -0.02, pROpts);
            }
          }

          // 7) Far Ambient Leaves & Warm Embers
          drawAmbientLeaves(vp, -5.0, -0.15);

          // 8) Back fxList (restore pWorld first! Route Stage 2 dir2 row 0 & Stage 3 dir3 row 0 auras behind Boss)
          bindWorldBase(vp);
          const isBackFx = (f) => !!(f.back || (s2Mix > 0.5 && f.sheet === "dir2" && f.row === 0) || (s3Mix > 0.5 && f.sheet === "dir3" && f.row === 0));
          for (const f of Game.fxList) {
            if (isBackFx(f)) drawSheetFxItem(f, -0.05);
          }

          // 9) Fighter Afterimages
          for (const ai of Game.afterimages) {
            if (!ai.spr || !ai.spr.naturalWidth) continue;
            const colHex = ai.color || "#7dd3fc";
            const r = parseInt(colHex.slice(1, 3), 16) / 255 || 0.45;
            const g = parseInt(colHex.slice(3, 5), 16) / 255 || 0.85;
            const b = parseInt(colHex.slice(5, 7), 16) / 255 || 1.0;
            let m = a2d.trans(a2d.id(), ai.x, ai.y + GROUND_SINK);
            m = a2d.scale(m, ai.f > 0 ? ai.s : -ai.s, ai.s);
            const iw = ai.spr.naturalWidth, ih = ai.spr.naturalHeight;
            drawSprite2DIn3D(ai.spr, 0, 0, iw, ih, m, -iw / 2, (ai.by || 31) - ih, iw, ih, -0.04, {
              alpha: clamp(ai.alpha * 0.82, 0, 1),
              tint: [r, g, b, 0.90],
              ambient: [1, 1, 1],
              lightOn: false
            });
          }

          // 9b) Stage 4 Parts Back (spirit core orb, boss4warn, rain marks, shards) & SWORD_GHOSTS
          if (isS4 && Boss._pp && Game.mode === "battle") {
            const P4 = Boss._pp, G4 = Config.groundY, now4 = performance.now() / 1000;
            const warnOk = fxReady("boss4warn");
            const drawW4 = (row, p, x, y, w, h, flip) => {
              if (!warnOk) return;
              const shW = fxSheet("boss4warn");
              drawSprite2DIn3D(shW.img, Math.min(3, Math.floor(clamp(p, 0, 0.999) * 4)) * 256, row * 256, 256, 256, a2d.scale(a2d.trans(a2d.id(), x, y), flip || 1, 1), -w / 2, -h / 2, w, h, -0.044, { add: true, alpha: 0.94 });
            };
            if (P4.phase === 1 && fxReady("boss4fx")) {
              const F4 = fxSheet("boss4fx"), col = Math.floor(now4 * 4) % 4;
              drawSprite2DIn3D(F4.img, col * 256, 0, 256, 256, a2d.trans(a2d.id(), P4.spiritX, G4 - 480), -40, -40, 80, 80, -0.045, { add: true, alpha: 0.55 });
            }
            const acts4 = [...new Set([P4.act, P4.side, P4.rainAct, ...(P4.facts || [])])].filter(Boolean);
            for (const a of acts4) {
              const m4w = a.m, p = a.st === "windup" ? Math.min(1, a.t / Math.max(0.01, m4w.windup)) : 1;
              if (a.key === "sky" && a.st === "windup") drawW4(0, p, a.x, G4 - 0.39 * 640, 640, 640, 1);
              else if (a.key === "palm" && (a.st === "windup" || a.st === "active") && a.hand) { const wP = 2 * m4w.r / 0.75; drawW4(1, p, a.hand.x, G4 + 2 - 0.16 * wP, wP, wP, 1); }
              else if ((a.key === "sweep" || a.key === "grab") && a.st === "windup") { const x0 = Math.min(a.x0, a.x1), x1 = Math.max(a.x0, a.x1); drawW4(2, p, (x0 + x1) / 2, a.key === "grab" ? G4 - 70 : G4 - 20, (x1 - x0) / 0.88, 230, Math.sign(a.x1 - a.x0) || 1); }
              else if (a.key === "pincer" && a.st === "windup" && a.s === 1) drawW4(3, p, a.x0 - 640, G4 - 76, (1280 + 160) / 0.84, 170, 1);
            }
            for (const k4 of P4.marks) {
              const p = 1 - k4.warn / Math.max(0.01, k4.w0), wM = 2 * k4.r / 0.75;
              if (warnOk) drawW4(1, p, k4.x, G4 + 2 - 0.16 * wM, wM, wM, 1);
              if (k4.warn < 0.18 && fxReady("boss4fx")) {
                const fy = G4 - 40 - (k4.warn / 0.18) * 520, fs = fxSheet("boss4fx").img;
                drawSprite2DIn3D(fs, 3 * 256, 3 * 256, 256, 256, a2d.rot(a2d.trans(a2d.id(), k4.x, fy), Math.PI / 2), -0.87 * 170, -85, 170, 170, -0.036, { add: true, alpha: 0.95 });
              }
            }
            if (P4.shards && P4.shards.length) {
              const shTris = [];
              for (let si = 0; si < P4.shards.length; si++) {
                const sh4 = P4.shards[si], sa = clamp(sh4.t * 2, 0, 1);
                const sx = to3DX(sh4.x);
                if (sh4.fly) {
                  const sy = to3DY(sh4.y);
                  const ang = Math.atan2(-(sh4.vy || 0), sh4.vx || 1) + si * 0.4;
                  const cs = Math.cos(ang), sn = Math.sin(ang);
                  pushQuadTris(shTris, sx, sy, -0.034, cs * 0.10, sn * 0.10, -sn * 0.22, cs * 0.22, 0.72, 0.88, 0.96, sa * 0.92, 3);
                } else {
                  const sy = to3DY(G4 - 36);
                  pushQuadTris(shTris, sx, sy, -0.034, 0.075, 0, 0, 0.36, 0.68, 0.82, 0.92, sa * 0.88, 3);
                }
              }
              drawParticleBatch(vp, shTris, false);
              bindWorldBase(vp);
            }
          }
          if (typeof SWORD_GHOSTS !== "undefined" && SWORD_GHOSTS.length) {
            for (const sg of SWORD_GHOSTS) {
              const gk = 1 - sg.t / sg.life;
              if (gk <= 0 || !sg.img || !sg.img.complete || !sg.img.naturalWidth) continue;
              const mg = a2d.rot(a2d.trans(a2d.id(), sg.x, sg.y), sg.ang);
              drawSprite2DIn3D(sg.img, 0, 0, sg.img.naturalWidth, sg.img.naturalHeight, mg, sg.dx, sg.dy, sg.w, sg.h, -0.030, {
                alpha: sg.a * gk, tint: [0.39, 0.45, 0.55, 0.92], ambient: [1, 1, 1], lightOn: false
              });
            }
          }

          // 10) Back Combat Auras, Ult Art, Flying Swords, Fire Walls
          if (Boss._auraDraw && fxReady("peril_aura")) {
            const ad = Boss._auraDraw, sh = fxSheet("peril_aura");
            const m = a2d.trans(a2d.id(), ad.cx, ad.cy);
            drawSprite2DIn3D(sh.img, ad.col * 256, ad.row * 256, 256, 256, m, -ad.cell / 2, -ad.cell / 2, ad.cell, ad.cell, -0.03, { add: true, alpha: ad.alpha });
          }
          const chg = typeof chargeInfo === "function" ? chargeInfo() : null;
          if (chg && chg.ready && fxReady("mc_charge")) {
            const sh = fxSheet("mc_charge"), col = Math.floor(performance.now() / 110) % 4;
            const m = a2d.trans(a2d.id(), Player.x, Player.y + GROUND_SINK - 125);
            drawSprite2DIn3D(sh.img, col * 256, 3 * 256, 256, 256, m, -165, -165, 330, 330, -0.03, { add: true, alpha: 0.90 });
          }
          if (Player.tishenActive && !(Game.dir && Game.dir.kind === "assist") && fxReady("xtz_shield")) {
            const SH = fxSheet("xtz_shield"), nowS = performance.now() / 1000, inv = Player.invulnTimer > 0.05;
            const age = (performance.now() - (Player._shieldT0 || 0)) / 1000, sz = 310;
            const row = age < 0.5 ? 2 : (inv ? 1 : 0);
            const col = age < 0.5 ? Math.min(3, Math.floor(age / 0.125)) : Math.floor(nowS * 8) % 4;
            const m = a2d.trans(a2d.id(), Player.x, Player.y - 125);
            drawSprite2DIn3D(SH.img, col * 256, row * 256, 256, 256, m, -sz / 2, -sz / 2, sz, sz, -0.03, { add: true, alpha: inv ? 1.0 : 0.85 });
          }
          const orb = typeof orbCurrent === "function" ? orbCurrent() : null;
          if (orb && orb.z < 0) drawXtzOrb3D(orb, -0.03);

          // Stage 1 grab_peril ground array (ult.webp)
          const stCur = Stages[Boss.stageId];
          const mvCur = stCur && stCur.moves && stCur.moves[Boss.moveType];
          if (Boss.stageId === 1 && mvCur && mvCur.ultimate && (Boss.state === "windup" || Boss.state === "active") && fxReady("ult")) {
            const sh = fxSheet("ult"), r = mvCur.range * 0.75, W = r * 2.7, gx = Boss.grabZoneX, gy = Config.groundY;
            const nowS = performance.now() / 1000, windup = Boss.state === "windup";
            const p = windup ? 1 - Boss.stateTimer / (Boss.stateDur || 1) : 1;
            const f0 = windup ? Math.min(3, Math.floor(p * 4)) : Math.floor(nowS * 8) % 4;
            const m0 = a2d.trans(a2d.id(), gx, gy);
            drawSprite2DIn3D(sh.img, f0 * 256, windup ? 0 : 256, 256, 256, m0, -W / 2, -W / 2, W, W, -0.03, { add: true, alpha: 0.95 });
            if (!windup || p > 0.45) {
              drawSprite2DIn3D(sh.img, (Math.floor(nowS * 9) % 4) * 256, 512, 256, 256, m0, -W / 2, -W * 0.78, W, W, -0.03, { add: true, alpha: windup ? Math.min(1, (p - 0.45) * 2.2) : 1 });
            }
            if (!windup) {
              const q = 1 - Boss.stateTimer / (Boss.stateDur || 1), S2 = W * 1.15;
              drawSprite2DIn3D(sh.img, Math.min(3, Math.floor(q * 4)) * 256, 768, 256, 256, m0, -S2 / 2, -S2 + 6, S2, S2, -0.03, { add: true, alpha: 1.0 });
            }
          }

          // Hazard zones (Stage 2 exclusive_zone wind vortex & future zoneArt sheets)
          if (Game.hazardZones && Game.hazardZones.length) {
            for (const hz of Game.hazardZones) {
              if (hz.noDraw) continue;
              const hzA = clamp(hz.duration / (hz.maxDur || 1), 0, 1);
              const isWarn = hz.warningTimer > 0;
              const zA = stCur && stCur.zoneArt && stCur.zoneArt[hz.type];
              if (zA && zA[2] === "flat" && fxReady(zA[0])) {
                if (!isWarn) {
                  const sh = fxSheet(zA[0]), dw = hz.w * 1.2;
                  const col = Math.floor(performance.now() / 90) % 4;
                  drawSprite2DIn3D(sh.img, col * 256, zA[1] * 256, 256, 256, a2d.trans(a2d.id(), hz.x, hz.y), -dw / 2, -dw * 0.89, dw, dw, -0.028, { add: true, alpha: Math.min(1, hzA * 2.2) });
                }
              } else if (zA && fxReady(zA[0])) {
                const sh = fxSheet(zA[0]), up = zA[2] === "up";
                const col = up ? (isWarn ? 0 : 1 + Math.floor(performance.now() / 130) % 3) : Math.floor(performance.now() / 110) % 4;
                const zw = hz.w * (up ? 1.15 : 1.25), zh = up ? zw : zw * 0.5;
                drawSprite2DIn3D(sh.img, col * 256, zA[1] * 256, 256, 256, a2d.trans(a2d.id(), hz.x, hz.y), -zw / 2, up ? -zh * 0.92 : -zh * 0.56, zw, zh, -0.028,
                  (s3Mix > 0.5 && zA[0] === "boss3bfx")
                    ? { contrastFx: true, add: false, alpha: isWarn ? 0.55 + 0.25 * Math.sin(performance.now() / 60) : Math.min(1, hzA * 1.4), tint: [1.0, 0.34, 0.14, 0.44] }
                    : { add: true, alpha: isWarn ? 0.45 + 0.25 * Math.sin(performance.now() / 60) : Math.min(1, hzA * 1.4) }
                );
              } else {
                const xL = to3DX(hz.x - hz.w * 0.5), xR = to3DX(hz.x + hz.w * 0.5);
                const pulse = 0.72 + 0.28 * Math.sin(fx.time * (isWarn ? 16 : 9));
                const isWind = hz.type === "wind";
                if (isWind) {
                  const baseA = isWarn ? 0.36 * pulse : 0.48 * Math.min(1, hzA * 1.4);
                  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
                  gl.uniform1f(uWorld.uIsShadow, 3.0);
                  gl.uniform4f(uWorld.uTint, 0.10, 0.58, 0.64, 1.0);
                  gl.uniform1f(uWorld.uAlpha, baseA);
                  drawQuad(xL, 0.018, 0.90, xR, 0.018, 0.90, xL, 0.018, -0.90, xR, 0.018, -0.90, 0, 0, 1, 1);
                  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
                  const gStr = isWarn ? 0.26 * pulse : 0.36 * Math.min(1, hzA * 1.4) * pulse;
                  gl.uniform4f(uWorld.uTint, 0.36 * gStr, 0.94 * gStr, 0.90 * gStr, 1.0);
                  gl.uniform1f(uWorld.uAlpha, 1.0);
                  drawQuad(xL + 0.1, 0.022, 0.72, xR - 0.1, 0.022, 0.72, xL + 0.1, 0.022, -0.72, xR - 0.1, 0.022, -0.72, 0, 0, 1, 1);
                  if (!isWarn) {
                    const wa = clamp(hzA * 1.3, 0, 1) * 0.46 * pulse;
                    for (let k = 0; k < 5; k++) {
                      const ph = (k * 0.21 + fx.time * 0.58) % 1;
                      const xb = lerp(xL + 0.18, xR - 0.18, ph);
                      const skew = 0.48 + 0.22 * Math.sin(fx.time * 5 + k * 1.7);
                      const topY = 1.45 + 0.28 * Math.sin(fx.time * 7 + k * 2.1);
                      const wA = wa * Math.sin(ph * Math.PI);
                      gl.uniform4f(uWorld.uTint, 0.52 * wA, 0.96 * wA, 0.94 * wA, 1.0);
                      drawQuad(xb - 0.14, 0.04, 0.02, xb + 0.14, 0.04, 0.02, xb + skew - 0.06, topY, 0.02, xb + skew + 0.06, topY, 0.02, 0, 0, 1, 1);
                    }
                  }
                  gl.uniform1f(uWorld.uIsShadow, 0.0);
                  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
                } else {
                  const fStr = isWarn ? 0.42 * pulse : (0.68 * Math.min(1, hzA * 1.4) * pulse);
                  const rgb = hz.type === "ice" ? [0.48, 0.84, 1.0] : [0.96, 0.34, 0.28];
                  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
                  gl.uniform1f(uWorld.uIsShadow, 3.0);
                  gl.uniform4f(uWorld.uTint, rgb[0] * fStr, rgb[1] * fStr, rgb[2] * fStr, 1.0);
                  gl.uniform1f(uWorld.uAlpha, 1.0);
                  drawQuad(xL, 0.02, 0.88, xR, 0.02, 0.88, xL, 0.02, -0.88, xR, 0.02, -0.88, 0, 0, 1, 1);
                  gl.uniform1f(uWorld.uIsShadow, 0.0);
                  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
                }
              }
            }
          }

          // Flying weapons (Stage 1 halberd / Stage 2 horizontal & vertical boss2sw; Stage 6 drawn in front of Boss & Moon Shield)
          const drawFlyingSwords3D = (zPos) => {
            for (const sw of Game.flyingSwords) {
              const fsa = stCur && (sw.kind ? (stCur.bulletArts && stCur.bulletArts[sw.kind]) : stCur.flySwordArt);
              if (!fsa || !fxReady(fsa.sheet)) continue;
              const sh = fxSheet(fsa.sheet), fr = fsa.frames || [0, 1, 2, 3];
              const fIdx = fr[Math.floor(performance.now() / 1000 * (fsa.fps || 12)) % fr.length];
              const fw = fsa.w || 290, k = fw / 256;
              if (sw._wb == null) sw._wb = Math.floor(Math.random() * 6);
              const wb = typeof wobble === "function" ? wobble(sw._wb) : { x: 0, y: 0, r: 0 };
              let m = a2d.trans(a2d.id(), sw.x + wb.x, sw.y + wb.y);
              m = a2d.rot(m, Math.atan2(sw.vy, sw.vx) + (fsa.rot || 0) + wb.r);
              drawSprite2DIn3D(sh.img, fIdx * 256, (fsa.row || 0) * 256, 256, 256, m, -(fsa.tipX != null ? fsa.tipX * k : fw * 0.95), -(fsa.tipY != null ? fsa.tipY * k : fw / 2), fw, fw, zPos,
                s2Mix > 0.5
                  ? { contrastFx: true, alpha: 1.0, tint: sw.reflected ? [1.0, 0.82, 0.20, 0.72] : [0.16, 0.88, 0.94, 0.46] }
                  : { add: true, alpha: 1.0, tint: sw.reflected ? [1.0, 0.85, 0.25, 0.75] : null }
              );
            }
          };
          if (!isS6 && !isS7 && !isS8 && !isS9) drawFlyingSwords3D(0.02);

          // Stage 3 grab_peril swordRain (boss3fx row 3, tip at cell 0.66, 0.82)
          if (Game.mode === "battle" && mvCur && mvCur.swordRain && Boss.perilType === "grab") {
            let fall = -1, sAlpha = 1;
            if (Boss.state === "windup") {
              const p = 1 - Boss.stateTimer / (Boss.stateDur || 1);
              fall = Math.pow(clamp((p - 0.25) / 0.75, 0, 1), 2);
              sAlpha = Math.min(1, 0.25 + p * 1.2);
            } else if (Boss.state === "active") {
              fall = 1;
            } else if (Boss.state === "recover") {
              fall = 1;
              sAlpha = clamp(Boss.stateTimer / ((mvCur.recover || 0.8) * 0.5), 0, 1);
            }
            const srArtK = stCur && stCur.swordRainArt;
            if (fall >= 0 && srArtK && fxReady(srArtK)) {
              const shR = fxSheet(srArtK), r = mvCur.range * 0.75, n = mvCur.swordRain;
              const colR = Boss.state === "windup" ? 0 : Boss.state === "active" ? 1 : (sAlpha > 0.5 ? 2 : 3);
              const drawA = clamp(sAlpha * (Boss.state === "recover" ? 1.6 : 1), 0, 1);
              for (let i = 0; i < n; i++) {
                const f = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
                const x = Boss.grabZoneX + f * r * 0.92, hover = 420 * (1 - fall);
                const tipY = Config.groundY + 4 - 8 * Math.abs(f) - hover - (i % 2) * 12;
                const S = 190 + (i % 3) * 18, mir = i % 2 ? -1 : 1;
                const msr = a2d.scale(a2d.trans(a2d.id(), x, tipY), mir, 1);
                drawSprite2DIn3D(shR.img, colR * 256, 3 * 256, 256, 256, msr, -S * 0.66, -S * 0.82, S, S, 0.028,
                  s3Mix > 0.5
                    ? { contrastFx: true, add: false, alpha: drawA, tint: [0.52, 0.68, 1.0, 0.42] }
                    : { add: true, alpha: drawA }
                );
              }
            }
          }

          // Stage 3/8 GU.hz 3D sprites: g_s3a ghost, g_s3b flying twin swords, g_s8b/g_s8c phantom clones
          if (Game.mode === "battle" && typeof GU !== "undefined" && GU.hz && GU.hz.length) {
            const nowMsG = performance.now(), G3 = Config.groundY;
            for (const h of GU.hz) {
              if (h.done) continue;
              if (h.type === "strike" && h.shape === "cross" && h.side && h.ghost8) {
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                const gx = h.x + h.side * (h.srcOff || 260);
                const isC = h.ghost8 === "c";
                const kg = isC ? 0.70 : 0.67;
                const SPg8 = typeof getBossSprite === "function" ? getBossSprite(isC ? "boss8c" : "boss8b") : null;
                const ig8 = SPg8 && SPg8.imgs && (SPg8.imgs["08_windup_thrust"] || SPg8.imgs["01_idle1"]);
                if (ig8 && ig8.complete && ig8.naturalWidth) {
                  const mg8 = a2d.scale(a2d.trans(a2d.id(), gx, G3 + GROUND_SINK), -h.side * kg, kg);
                  drawSprite2DIn3D(ig8, 0, 0, ig8.naturalWidth, ig8.naturalHeight, mg8, -450, -560, ig8.naturalWidth, ig8.naturalHeight, -0.018, {
                    alpha: 0.34 + 0.56 * pr,
                    tint: isC ? [0.84, 0.62, 1.0, 0.88] : [0.76, 0.14, 0.44, 0.90],
                    ambient: [1, 1, 1], lightOn: false
                  });
                }
                if (fxReady("boss8fx")) {
                  const sh8 = fxSheet("boss8fx"), zSz8 = 360;
                  const fxRow = isC ? 2 : 1;
                  const ms8 = a2d.scale(a2d.trans(a2d.id(), gx - h.side * 65, G3 - 135), -h.side, 1);
                  drawSprite2DIn3D(sh8.img, Math.min(3, Math.floor(pr * 4)) * 256, fxRow * 256, 256, 256, ms8, -zSz8 / 2, -zSz8 / 2, zSz8, zSz8, -0.016, {
                    add: true, alpha: 0.78 + 0.20 * pr
                  });
                }
              } else if (h.type === "strike" && h.shape === "cross" && h.side && h.ghost9) {
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                const gx = h.x + h.side * (h.srcOff || 260);
                const ig9 = typeof MC_IMGS !== "undefined" ? (MC_IMGS["34_dash_b"] || MC_IMGS["11_thrust"] || MC_IMGS["09_slash1"]) : null;
                if (ig9 && ig9.complete && ig9.naturalWidth) {
                  const iw9 = ig9.naturalWidth, ih9 = ig9.naturalHeight;
                  const kg9 = (typeof MC_SCALE !== "undefined" ? MC_SCALE : 0.44);
                  const mg9 = a2d.scale(a2d.trans(a2d.id(), gx, G3 + GROUND_SINK), -h.side * kg9, kg9);
                  drawSprite2DIn3D(ig9, 0, 0, iw9, ih9, mg9, -iw9 / 2, 31 - ih9, iw9, ih9, -0.018, {
                    alpha: 0.36 + 0.56 * pr,
                    tint: [0.92, 0.16, 0.28, 0.90],
                    ambient: [1, 1, 1], lightOn: false
                  });
                }
                if (fxReady("boss9fx")) {
                  const sh9 = fxSheet("boss9fx"), zSz9 = 380;
                  const ms9 = a2d.scale(a2d.trans(a2d.id(), gx - h.side * 65, G3 - 135), -h.side, 1);
                  drawSprite2DIn3D(sh9.img, Math.min(3, Math.floor(pr * 4)) * 256, 0, 256, 256, ms9, -zSz9 / 2, -zSz9 / 2, zSz9, zSz9, -0.016, {
                    add: true, alpha: 0.80 + 0.18 * pr
                  });
                }
              } else if (h.type === "strike" && h.shape === "cross" && h.side && h.ghost) {
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                const gx = h.x + h.side * (h.srcOff || 260);
                const kg = typeof bossVis === "function" ? bossVis(stCur).k : 0.46;
                const SPg = typeof getBossSprite === "function" ? getBossSprite("boss3") : null;
                const ig = SPg && SPg.imgs && SPg.imgs["us5_crouch"];
                if (ig && ig.complete && ig.naturalWidth) {
                  const mg = a2d.scale(a2d.trans(a2d.id(), gx, G3 + GROUND_SINK), -h.side * kg, kg);
                  drawSprite2DIn3D(ig, 0, 0, ig.naturalWidth, ig.naturalHeight, mg, -450, -560, ig.naturalWidth, ig.naturalHeight, -0.02, {
                    alpha: 0.25 + 0.55 * pr, tint: [0.43, 0.16, 0.85, 0.92], ambient: [1, 1, 1], lightOn: false
                  });
                }
                if (fxReady("boss3shadow")) {
                  const shG = fxSheet("boss3shadow"), zSz = 360;
                  drawSprite2DIn3D(shG.img, Math.min(3, Math.floor(pr * 4)) * 256, 256, 256, 256, a2d.trans(a2d.id(), gx, G3), -zSz / 2, -zSz * 0.85, zSz, zSz, -0.019, {
                    add: true, alpha: 0.85
                  });
                }
              } else if (h.tw && fxReady("boss3fly")) {
                const shF = fxSheet("boss3fly"), wF = 330, fIdx = Math.floor(nowMsG / 70) % 4;
                if (h._wb == null) h._wb = Math.floor(Math.random() * 6);
                const wb = typeof wobble === "function" ? wobble(h._wb) : { x: 0, y: 0, r: 0 };
                const mf = a2d.scale(a2d.rot(a2d.trans(a2d.id(), h.x - h.dir * wF * 0.41 + wb.x, G3 - 130 + wb.y), wb.r), h.dir, 1);
                drawSprite2DIn3D(shF.img, fIdx * 256, 0, 256, 256, mf, -wF / 2, -wF / 2, wF, wF, 0.026,
                  s3Mix > 0.5
                    ? { contrastFx: true, add: false, alpha: 1.0, tint: [0.32, 0.80, 1.0, 0.45] }
                    : { add: true, alpha: 1.0 }
                );
              } else if (h.type === "wave" && !h.cut && h.art && fxReady(h.art[0])) {
                const isS7Wall = h.art[0] === "boss7afx" && h.art[1] === 3;
                const shW = fxSheet(h.art[0]), zW = h.low ? 420 : (isS7Wall ? 540 : 660), colW = h.t < 0.08 ? 0 : 1;
                const mw = a2d.scale(a2d.trans(a2d.id(), h.x + (isS7Wall ? h.dir * 22 : -h.dir * zW * 0.16), G3 + GROUND_SINK - zW * (isS7Wall ? 0.48 : 0.45)), h.dir, 1);
                drawSprite2DIn3D(shW.img, colW * 256, h.art[1] * 256, 256, 256, mw, -zW * 0.5, -zW * 0.5, zW, zW, 0.036,
                  isS7Wall
                    ? { contrastFx: true, add: false, alpha: 0.96, tint: [1.0, 0.72, 0.12, 0.58] }
                    : { add: true, alpha: 0.96 }
                );
              }
            }
          }

          // Stage 1 Ult.waves (b1fire low & tall fire walls)
          if (typeof Ult !== "undefined" && Ult.waves && Ult.waves.length && fxReady("boss1ult")) {
            const c = ULT_CFG.b1fire, G = Config.groundY, nowMs = performance.now();
            const imgBase = fxSheet("boss1ult").img;
            for (const wv of Ult.waves) {
              if (wv.cut) continue;
              const cfg = wv.big ? c.big : c.low, row = wv.big ? 3 : 2, S = cfg.draw;
              const Hb = wv.big ? (G + GROUND_SINK) - ultViewTop() + 260 : S;
              const gs = wv.big ? "b1tallgif" : "b1lowgif";
              const useGif = Tune.v("gifFx") && fxReady(gs);
              const Wg = wv.big ? 1000 : (useGif ? S * 1.4 : S);
              const Hg = wv.big ? Hb : (useGif ? Wg * 236 / 602 : S);
              const fy = groundFxY(useGif ? gs : "boss1ult", useGif ? 0 : row, Hg);
              if (wv.big) {
                const x0w = to3DX(wv.x - wv.dir * Wg * 0.95), x1w = to3DX(wv.x + wv.dir * 25);
                const xL = Math.min(x0w, x1w), xR = Math.max(x0w, x1w);
                const yB = to3DY(fy), yT = to3DY(fy - Hg * 0.85);
                gl.uniform1f(uWorld.uIsShadow, 3.0);
                gl.uniform4f(uWorld.uTint, 0.52, 0.04, 0.10, 1.0);
                gl.uniform1f(uWorld.uAlpha, 0.72);
                drawQuad(xL, yB, -0.025, xR, yB, -0.025, xL, yT, -0.025, xR, yT, -0.025, wv.dir > 0 ? 0 : 1, 0, wv.dir > 0 ? 1 : 0, 1);
                gl.uniform1f(uWorld.uIsShadow, 0.0);
              }
              let m = a2d.trans(a2d.id(), wv.x, fy);
              m = a2d.scale(m, wv.dir, 1);
              if (useGif) {
                const fi = Math.floor(nowMs / 75 + (wv.dir > 0 ? 0 : 8)) % 16;
                drawSprite2DIn3D(fxSheet(gs).img, (fi % 4) * 256, Math.floor(fi / 4) * 256, 256, 256, m, -Wg * 0.985, -Hg, Wg, Hg, 0.025, { add: true, alpha: 0.95 });
              } else {
                const col = Math.floor(nowMs / 70 + (wv.dir > 0 ? 0 : 2)) % 4;
                drawSprite2DIn3D(imgBase, col * 256, row * 256, 256, 256, m, -Wg * 0.92, -Hg, Wg, Hg, 0.025, { add: true, alpha: wv.big ? 1.0 : 0.95 });
              }
            }
          }

          // Stage 2 Ult b2sword (falling sword rain + giant descending / clashing / reflected sword)
          if (Boss._ult && Boss._ult.kind === "b2sword") {
            const U = Boss._ult, c = U.c, T = c.t, nowMs = performance.now(), G = Config.groundY;
            if (typeof Ult !== "undefined" && Ult.rain && Ult.rain.length && fxReady("boss2ult")) {
              const imgR = fxSheet("boss2ult").img, Sf = 380, top = (typeof ultViewTop === "function" ? ultViewTop() : 0) - 120;
              for (const s of Ult.rain) {
                const p = 1 - (s.tf - U.t) / T.fall;
                if (s.done || p < 0) continue;
                const yTip = top + (G + 6 - top) * Math.min(1, p * p), col = Math.floor(nowMs / 70) % 4;
                drawSprite2DIn3D(imgR, col * 256, 256, 256, 256, a2d.trans(a2d.id(), s.x, yTip), -Sf / 2, -Sf * 0.87, Sf, Sf, 0.03, { add: true, alpha: 1.0 });
              }
            }
            if (U.org && U.tgt && !U.gone && fxReady("boss2ult2")) {
              const g = c.giant, imgG = fxSheet("boss2ult2").img, col = Math.floor(nowMs / 80) % 4;
              let S = g.S, tip, ang, a = 1, white = 0;
              U.ang = Math.atan2(U.tgt.y - U.org.y, U.tgt.x - U.org.x);
              if (!U.res) {
                tip = typeof ultB2Tip === "function" ? ultB2Tip(U) : U.tgt;
                ang = U.ang;
                a = U.gp == null ? (U.ga || 0) : 1;
              } else if (U.res === "ref") {
                const rt = U.t - U.rt;
                if (U.brT == null || rt <= U.brT + T.back) {
                  if (U.brT == null) {
                    ang = U.ang;
                    const j = 14 + (U.jit || 0);
                    tip = { x: U.tgt.x - Math.cos(ang) * j, y: U.tgt.y - Math.sin(ang) * j };
                    white = 0.25 + 0.6 * (U.ck || 0);
                  } else {
                    white = 1;
                    ang = U.ang + Math.PI;
                    S = g.S * 0.6;
                    const bp = Math.min(1, U.bp || 0), back = { x: Boss.x, y: Boss.y - 150 }, stPt = U.tgt;
                    tip = { x: stPt.x + (back.x - stPt.x) * bp * bp, y: stPt.y + (back.y - stPt.y) * bp * bp };
                  }
                }
              } else {
                tip = U.tgt;
                ang = U.ang;
                a = Math.max(0, 1 - Math.max(0, U.t - U.rt - 0.3) / 0.2);
              }
              if (tip && a > 0.01) {
                const gm = a2d.rot(a2d.trans(a2d.id(), tip.x, tip.y), ang);
                const swTint = U.res === "ref" ? [0.95, 0.90, 0.45, 0.28] : [0.30, 0.88, 1.0, 0.32];
                drawSprite2DIn3D(imgG, col * 256, 256, 256, 256, gm, -S * 0.965, -S / 2, S, S, 0.035, { add: true, alpha: a, tint: swTint });
                if (white > 0.01) {
                  drawSprite2DIn3D(imgG, col * 256, 256, 256, 256, gm, -S * 0.965, -S / 2, S, S, 0.036, { add: true, alpha: 0.8 * Math.min(1, white), tint: [0.95, 0.90, 0.45, 0.28] });
                }
              }
            }
          }

          // 10b) Hub Campfire, Red Mountain Gate Back, Jade Barrier, Junior Sister & XuanTian Orb
          if (inHub) {
            if (aFireBase && aFireBase.ok) {
              drawSprite2DIn3D(aFireBase.img, 0, 0, aFireBase.img.naturalWidth, aFireBase.img.naturalHeight, a2d.id(), HUB_FIRE_X - 78, gyHub - 58, 156, 76, -0.04, {
                ambient: [1.05 * ambMul, 0.92 * ambMul, 0.82 * ambMul],
                lightOn: useLights
              });
            }
            if (fxReady("campfire")) {
              const fs = fxSheet("campfire"), cell = fs.img.naturalWidth / 4, ff = Math.floor(fx.time * 8) % 8;
              drawSprite2DIn3D(fs.img, (Math.floor(fx.time * 2) % 4) * cell, 3 * cell, cell, cell, a2d.id(), HUB_FIRE_X - 70, gyHub - 300, 140, 140, -0.05, { add: true, alpha: 0.42 });
              drawSprite2DIn3D(fs.img, (ff % 4) * cell, (ff < 4 ? 0 : 1) * cell, cell, cell, a2d.id(), HUB_FIRE_X - 62, gyHub - 128, 124, 124, -0.02, { add: true, alpha: 0.96 });
              drawSprite2DIn3D(fs.img, (Math.floor(fx.time * 4) % 4) * cell, 2 * cell, cell, cell, a2d.id(), HUB_FIRE_X - 60, gyHub - 200, 120, 120, -0.01, { add: true, alpha: 0.85 });
            }
            if (aHubGate && aHubGate.ok) {
              drawSprite2DIn3D(aHubGate.img, 0, 0, aHubGate.img.naturalWidth, aHubGate.img.naturalHeight, a2d.id(), hubGateX, hubGateY, hubGateW, hubGateH, -0.18, {
                ambient: [0.80 * ambMul, 0.84 * ambMul, 0.94 * ambMul],
                lightOn: useLights,
                rimStr: 0.65
              });
            }
            if (gateOpen > 0.85 && !Game._gateChimed) { Game._gateChimed = true; if (typeof Sound !== "undefined") Sound.play("assist", 0.15, 1.25); }
            if (gateOpen < 0.3) Game._gateChimed = false;
            const barA = (1 - gateOpen) * (0.5 + 0.08 * Math.sin(fx.time * 2.2));
            if (barA > 0.01) {
              const bL = to3DX(HUB_GATE_L + 409 * HUB_GATE_S), bR = to3DX(HUB_GATE_L + 911 * HUB_GATE_S);
              const bB = to3DY(gyHub + GROUND_SINK), bT = to3DY(gyHub - (1259 - 625) * HUB_GATE_S);
              const bm = barA * 0.58;
              gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
              gl.uniform1f(uWorld.uIsShadow, 3.0);
              gl.uniform4f(uWorld.uTint, 0.42 * bm, 0.95 * bm, 0.88 * bm, 1.0);
              gl.uniform1f(uWorld.uAlpha, 1.0);
              drawQuad(bL, bB, -0.05, bR, bB, -0.05, bL, bT, -0.05, bR, bT, -0.05, 0, 0, 1, 1);
              for (let i = 0; i < 7; i++) {
                const ph = (fx.time * 0.6 + i * 0.31) % 1;
                const fx3 = lerp(bL, bR, (i * 0.137 + fx.time * 0.05) % 1);
                const fy0 = lerp(bB, bT, ph * 0.78), fy1 = Math.min(bT, fy0 + 0.42);
                const fa = barA * 0.62 * Math.sin(ph * Math.PI);
                gl.uniform4f(uWorld.uTint, 0.78 * fa, 1.0 * fa, 0.96 * fa, 1.0);
                drawQuad(fx3 - 0.015, fy0, -0.045, fx3 + 0.015, fy0, -0.045, fx3 - 0.015, fy1, -0.045, fx3 + 0.015, fy1, -0.045, 0, 0, 1, 1);
              }
              gl.uniform1f(uWorld.uIsShadow, 0.0);
              gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            }
            if (aShimei && aShimei.ok) {
              drawSprite2DIn3D(aShimei.img, 0, 0, aShimei.img.naturalWidth, aShimei.img.naturalHeight, shimeiM, -200, -695, 400, 700, -0.28, {
                ambient: fighterAmb,
                lightOn: useLights,
                rimStr: 1.0,
                charShade: useLights ? -1.0 : 0.0
              });
            }
            if (fxReady("xtz")) {
              const A = fxSheet("xtz"), col = Math.floor(performance.now() / 120) % 4, sz = 70;
              const oy = gyHub - 205 + Math.sin(fx.time * 2) * 6;
              drawSprite2DIn3D(A.img, col * 256, 0, 256, 256, a2d.trans(a2d.id(), HUB_NPC_X + 46, oy), -sz / 2, -sz / 2, sz, sz, -0.20, { add: true, alpha: 1.0 });
            }
          }

          // 10c) Stage 2 Mirror Intro 8 Converging Ghosts (no shadows)
          if (Game.dir && Game.dir.c && Game.dir.c.kind === "mirror" && Game.dir.ghostT0 != null) {
            const Dm = Game.dir, u = (Dm.t - Dm.ghostT0) / 1.0;
            if (u >= 0 && u <= 1) {
              const SP = stCur && stCur.sprite ? getBossSprite(stCur.sprite) : null;
              const gImg = SP && SP.imgs && SP.imgs["01_idle1"];
              if (gImg && gImg.complete && gImg.naturalWidth) {
                const kg = bossVis(stCur).k, offs = [-430, -310, -200, -105, 105, 200, 310, 430], e = u * u * (3 - 2 * u);
                const ga = 0.62 * (1 - u) * (u < 0.12 ? u / 0.12 : 1);
                for (let i = 0; i < offs.length; i++) {
                  const gf = i % 2 ? 1 : -1;
                  const gm = a2d.scale(a2d.trans(a2d.id(), Boss.x + offs[i] * (1 - 0.85 * e), Boss.y + GROUND_SINK), gf * kg, kg);
                  drawSprite2DIn3D(gImg, 0, 0, gImg.naturalWidth, gImg.naturalHeight, gm, -450, -560, gImg.naturalWidth, gImg.naturalHeight, -0.025, {
                    alpha: ga,
                    tint: [0.68, 0.86, 1.0, 0.25],
                    ambient: fighterAmb,
                    lightOn: useLights,
                    rimStr: 0.6
                  });
                }
              }
            }
          }

          // 10d) Stage 2 Illusion Clones (mirror_split — identical to real Boss EXCEPT NO shadow & NO reflection!)
          if (Game.mode === "battle" && Game.illusions && Game.illusions.length && bd && bd.img) {
            for (const il of Game.illusions) {
              if (il.alpha <= 0.01) continue;
              const ilD = Object.assign({}, bd, { x: il.x, facing: il.facing, alpha: bd.alpha * il.alpha, prevImg: null });
              const ilShade = useLights ? (il.facing >= 0 ? 1.0 : -1.0) : 0.0;
              const ilOx = ilD.anchorX != null ? ilD.anchorX : -450, ilOy = ilD.anchorY != null ? ilD.anchorY : -560;
              drawSprite2DIn3D(bd.img, 0, 0, bd.img.naturalWidth, bd.img.naturalHeight, fighterMatrix(ilD), ilOx, ilOy, bd.img.naturalWidth, bd.img.naturalHeight, -0.018, {
                alpha: ilD.alpha,
                flash: ilD.flash ? 0.45 : 0,
                tint: ilD.frozen ? [0.35, 0.65, 1.0, 0.45] : null,
                ambient: fighterAmb,
                lightOn: useLights,
                rimStr: 1.0,
                charShade: ilShade
              });
            }
          }

          // 10e) Stage 4 Directors (graveyard rising sword/rings/hand & descend core orb/emerging keyframes)
          const drawG4Sky = (front) => {
            if (!(isS4 || isS9) || !Boss._ult || Boss._ult.kind !== "g_s4" || !Boss._ult.sky) return;
            const U4 = Boss._ult, sky = U4.sky;
            if (sky.a <= 0 || sky.broken) return;
            const k4 = sky.lv / 6, al = sky.a * (0.16 + 0.74 * k4) + Math.max(0, sky.flash) * 0.25;
            const SW = typeof partImg === "function" ? partImg("sw1") : null;
            const AU = fxReady("b4auragif") ? fxSheet("b4auragif").img : null;
            const HD = fxReady("boss4intro") ? fxSheet("boss4intro").img : null;
            const nowMs4 = performance.now(), zL = front ? 0.055 : -0.024;
            const drawBody = (x, y, th, L, a, ghost, z) => {
              z = z || 1;
              const K = SW ? L / SW.naturalHeight : 1, swW = SW ? SW.naturalWidth * K : 50;
              const mB = a2d.rot(a2d.trans(a2d.id(), x, y), th - Math.PI / 2);
              if (SW) {
                drawSprite2DIn3D(SW, 0, 0, SW.naturalWidth, SW.naturalHeight, mB, -swW / 2, -L * 0.1, swW, L, zL, ghost
                  ? { alpha: a, tint: [0.58, 0.64, 0.72, 0.92], ambient: [1, 1, 1], lightOn: false }
                  : { alpha: a, flash: sky.flash > 0 ? 0.45 : 0, ambient: [1, 1, 1], lightOn: useLights, rimStr: 0.6 }
                );
              }
              if (!ghost && AU && sky.lv >= 3) {
                const f = Math.floor(nowMs4 / 80) % 16, H = L * 1.15, W = H * 160 / 360;
                drawSprite2DIn3D(AU, (f % 4) * 256, Math.floor(f / 4) * 256, 256, 256, mB, -W / 2, -L * 0.18, W, H, zL + 0.001, { add: true, alpha: sky.a * (sky.lv >= 6 ? 1 : 0.55) });
              }
              if (!ghost && HD && sky.ha > 0) {
                const S = 380 * z / 256, col = Math.floor(nowMs4 / 160) % 4;
                const hm = (sky.hd || -1) > 0 ? a2d.scale(mB, -1, 1) : mB;
                drawSprite2DIn3D(HD, col * 256, 512, 256, 256, hm, -125 * S, -165 * S, 256 * S, 256 * S, zL + 0.002, { add: true, alpha: sky.ha });
              }
            };
            for (const q of sky.gh) {
              if ((q.z >= 0.85) === front) drawBody(q.x, q.y, q.th, q.L, q.a * Math.min(1, al), true, q.z);
            }
            if ((sky.z >= 0.85) === front && sky.sa > 0) {
              drawBody(sky.pv.x, sky.pv.y, sky.th, sky.L, Math.min(1, al) * sky.sa * (sky.z < 0.85 ? 0.8 : 1), false, sky.z);
            }
          };
          if (isS4 && Game.dir && Game.dir.c) {
            const D4 = Game.dir, dk = D4.c.kind, G4 = Config.groundY, now4 = performance.now() / 1000;
            if (dk === "graveyard" && D4.draw) {
              const d = D4.draw, A4 = typeof partsDef === "function" && partsDef() && partsDef().art;
              const sw1 = typeof partImg === "function" ? partImg("sw1") : null;
              if (A4 && sw1) {
                const K = A4.swK, tp = A4.swTip[0], ms = a2d.trans(a2d.id(), d.x, d.tip);
                const sA = Math.min(1, d.ru * 1.6);
                drawSprite2DIn3D(sw1, 0, 0, sw1.naturalWidth, sw1.naturalHeight, ms, -tp[0] * K, -tp[1] * K, sw1.naturalWidth * K, sw1.naturalHeight * K, -0.022, {
                  alpha: sA, clipY: 0.0, ambient: [0.95, 0.98, 1.0], lightOn: useLights, rimStr: 0.65
                });
                if (D4.pulled) {
                  drawSprite2DIn3D(sw1, 0, 0, sw1.naturalWidth, sw1.naturalHeight, ms, -tp[0] * K, -tp[1] * K, sw1.naturalWidth * K, sw1.naturalHeight * K, -0.021, {
                    add: true, alpha: sA * 0.42, clipY: 0.0, ambient: [1.3, 1.4, 1.5]
                  });
                }
              }
              if (D4.ringsOn && fxReady("boss4intro")) {
                const Ai = fxSheet("boss4intro"), col = Math.min(3, Math.floor((D4.t - D4.c.ringsAt) / 0.28) + (D4.t - D4.c.ringsAt > 1.0 ? Math.floor(now4 * 6) % 2 : 0));
                drawSprite2DIn3D(Ai.img, col * 256, 256, 256, 256, a2d.trans(a2d.id(), d.x, d.tip), -105, -548, 210, 210, -0.020, { add: true, alpha: 0.98 });
              }
              if (D4.hand && fxReady("boss4intro")) {
                const Ai = fxSheet("boss4intro"), col = Math.floor(now4 * 6) % 4, hu = Math.min(1, (D4.t - D4.handT0) / 0.7), hy = d.tip - 640 - (1 - hu) * 420;
                drawSprite2DIn3D(Ai.img, col * 256, 512, 256, 256, a2d.trans(a2d.id(), d.x, hy), -190, -60, 380, 380, -0.018, { add: true, alpha: Math.min(1, hu * 1.5) * 0.9 });
              }
            } else if (dk === "descend") {
              const P4 = Boss._pp, cx = D4.cx != null ? D4.cx : (P4 ? P4.coreX : Boss.x), t = D4.t;
              if (fxReady("boss4fx") && t >= 0.1 && t < 1.4) {
                const u = Math.min(1, (t - 0.1) / 1.1), y = G4 - 520 + u * 360, a = t < 1.2 ? 1 : Math.max(0, 1 - (t - 1.2) / 0.2), col = Math.floor(now4 * 6) % 4;
                drawSprite2DIn3D(fxSheet("boss4fx").img, col * 256, 256, 256, 256, a2d.trans(a2d.id(), cx, y), -60, -60, 120, 120, -0.018, { add: true, alpha: a * 0.95 });
              }
              const u = (t - 1.25) / 1.9;
              if (u > 0 && stCur && stCur.sprite) {
                const SP4 = getBossSprite(stCur.sprite);
                if (SP4) {
                  const kk = ["51_desc_a", "52_desc_b", "53_desc_c", "54_desc_d"], ki = u < 0.26 ? 0 : u < 0.5 ? 1 : u < 0.76 ? 2 : 3;
                  let key = kk[ki], im4 = SP4.imgs[key];
                  if (!(im4 && im4.complete && im4.naturalWidth)) { key = u < 0.3 ? "17_kneel" : u < 0.62 ? "14_cast" : "01_idle1"; im4 = SP4.imgs[key] || (key === "17_kneel" && SP4.death.kneel.ok ? SP4.death.kneel.img : null); }
                  if (im4 && im4.complete && im4.naturalWidth) {
                    const kd = bossVis(stCur).k, a = Math.min(1, u * 1.6), br = Math.max(0, 1 - u) * 0.72, face = Player.x >= cx ? 1 : -1;
                    const sc = 0.95 + 0.05 * Math.min(1, u * 1.3), rise = (1 - Math.min(1, u * 1.2)) * 26;
                    const md = a2d.scale(a2d.trans(a2d.id(), cx, G4 + GROUND_SINK + rise), face * kd * sc, kd * sc);
                    drawSprite2DIn3D(im4, 0, 0, im4.naturalWidth, im4.naturalHeight, md, -450, -560, im4.naturalWidth, im4.naturalHeight, -0.014, {
                      alpha: a, flash: br, ambient: fighterAmb, lightOn: useLights, rimStr: 0.9, charShade: useLights ? (face >= 0 ? 1.0 : -1.0) : 0.0
                    });
                  }
                }
              }
            }
          }

          // 10f) Stage 4 g_s4 Sky Sword (back depth) & 6 U.sw swords + aiming golden silk lines
          if ((isS4 || isS9) && Boss._ult && Boss._ult.kind === "g_s4") {
            drawG4Sky(false);
            const U4 = Boss._ult, nowMs4 = performance.now(), uiOk = fxReady("boss4ui");
            for (const s of (U4.sw || [])) {
              if (s.st === "gone" || s.a <= 0) continue;
              const planted = s.st === "planted";
              if (s.st === "aim" && uiOk) {
                const tx = Player.x - s.x, ty = Player.y - 100 - s.y, d = Math.hypot(tx, ty);
                const ma = a2d.rot(a2d.trans(a2d.id(), s.x, s.y), Math.atan2(ty, tx));
                drawSprite2DIn3D(fxSheet("boss4ui").img, (Math.floor(nowMs4 / 90) % 4) * 256, 0, 256, 256, ma, 0, -70, d, 140, 0.022, { add: true, alpha: 0.92 });
              }
              const img4 = typeof partImg === "function" ? partImg(s.d + (s.st === "aim" || s.st === "fly" ? "2" : "1")) : null;
              if (img4) {
                const K = 0.45;
                if (s.st === "fly" && typeof swordGhostMove === "function") {
                  swordGhostMove(s, "f", img4, s.x, s.y, s.phi - Math.PI / 2, -147 * K, -398 * K, img4.naturalWidth * K, img4.naturalHeight * K, 40);
                } else {
                  s._gf = null;
                }
                const ms = a2d.rot(a2d.trans(a2d.id(), s.x, s.y), s.phi - Math.PI / 2);
                drawSprite2DIn3D(img4, 0, 0, img4.naturalWidth, img4.naturalHeight, ms, -147 * K, -398 * K, img4.naturalWidth * K, img4.naturalHeight * K, planted ? -0.015 : 0.024, {
                  alpha: s.a * (planted ? 0.9 : 1), clipY: planted ? 0.0 : null, ambient: [0.95, 0.98, 1.0], lightOn: useLights, rimStr: 0.7
                });
              }
            }
          }

          // 10g) Stage 4 Parts Front (Giant Jade Sword + 3 seal rings + crack, 6 Formation Swords)
          if (isS4 && Boss._pp && Game.mode === "battle" && !Boss._pp._hide) {
            const P4 = Boss._pp, G4 = Config.groundY, now4 = performance.now() / 1000;
            const sw = P4.sword, A4 = typeof partsDef === "function" && partsDef() && partsDef().art;
            if (sw && sw.mode !== "gone" && A4) {
              const simg = typeof partImg === "function" ? partImg(sw.mode === "stuck" ? "sw2" : sw.mode === "crack" ? "sw3" : "sw1") : null;
              if (simg) {
                const K = A4.swK, tp = A4.swTip[sw.mode === "stuck" ? 1 : 0];
                if ((sw.mode === "fall" || sw.mode === "sweep") && typeof swordGhostMove === "function") {
                  swordGhostMove(sw, "m", simg, sw.x, sw.tip, sw.ang, -tp[0] * K, -tp[1] * K, simg.naturalWidth * K, simg.naturalHeight * K, 36);
                } else {
                  sw._gm = null;
                }
                const msw = a2d.rot(a2d.trans(a2d.id(), sw.x, sw.tip), sw.ang);
                drawSprite2DIn3D(simg, 0, 0, simg.naturalWidth, simg.naturalHeight, msw, -tp[0] * K, -tp[1] * K, simg.naturalWidth * K, simg.naturalHeight * K, -0.016, {
                  alpha: 1.0, flash: sw.flash > 0 ? 0.55 : 0, clipY: sw.tip > G4 - 30 ? 0.0 : null, ambient: [0.95, 0.98, 1.0], lightOn: useLights, rimStr: 0.72
                });
                const nS = (typeof partsDef === "function" && partsDef().seals) || 3;
                if (fxReady(A4.fx)) {
                  const fs = fxSheet(A4.fx).img;
                  for (let i = 0; i < P4.seals && i < nS; i++) {
                    const on = sw.mode === "stuck", wR = on ? 92 : 64, col = on ? (Math.floor(now4 * 6) % 2) : 0;
                    drawSprite2DIn3D(fs, col * 256, 2 * 256, 256, 256, msw, -wR / 2, -A4.ringY[i] - wR / 2, wR, wR, -0.013, { add: true, alpha: on ? 1.0 : 0.58 });
                  }
                }
                if (sw.mode === "stuck") {
                  const sx = to3DX(sw.x);
                  gl.uniform1f(uWorld.uIsShadow, 3.0);
                  gl.uniform4f(uWorld.uTint, 0.08, 0.12, 0.18, 1.0);
                  gl.uniform1f(uWorld.uAlpha, 0.85);
                  drawQuad(sx - 0.72, 0.012, 0.08, sx + 0.72, 0.012, 0.08, sx - 0.72, 0.012, -0.08, sx + 0.72, 0.012, -0.08, 0, 0, 1, 1);
                  gl.uniform1f(uWorld.uIsShadow, 0.0);
                }
              }
            }
            for (const h4 of P4.hands) {
              const himg = typeof partImg === "function" && typeof handPose === "function" ? partImg(handPose(h4)) : null;
              if (!himg) continue;
              const K = SWORD_L / himg.naturalHeight;
              const a4 = [P4.act, ...(P4.facts || [])].find(x => x && x.hand === h4);
              if (a4 && a4.st === "active" && (a4.key === "grab" || a4.key === "pincer" || a4.key === "palm") && typeof swordGhostMove === "function") {
                swordGhostMove(h4, "h", himg, h4.x, h4.y, h4.ang, -himg.naturalWidth * K / 2, -SWORD_L, himg.naturalWidth * K, SWORD_L, 30);
              } else {
                h4._gh = null;
              }
              const mh = a2d.rot(a2d.trans(a2d.id(), h4.x, h4.y), h4.ang);
              const isDead4 = !!h4.dead;
              drawSprite2DIn3D(himg, 0, 0, himg.naturalWidth, himg.naturalHeight, mh, -himg.naturalWidth * K / 2, -SWORD_L, himg.naturalWidth * K, SWORD_L, h4.y > G4 - 30 ? -0.015 : -0.012, {
                alpha: isDead4 ? 0.72 : 1.0, flash: h4.flash > 0 ? 0.55 : 0, clipY: h4.y > G4 - 30 ? 0.0 : null,
                ambient: isDead4 ? [0.76, 0.82, 0.88] : [0.95, 0.98, 1.0], lightOn: !isDead4 && useLights, rimStr: isDead4 ? 0.0 : 0.72
              });
            }
          }

          // 10h) Stage 5 Special Draws (morph dissolve/cracks/pillar, g_s5a shadows, g_s5b ground rubble)
          if (isS5 && Game.dir && Game.dir.c && Game.dir.c.kind === "morph" && Game.dir.t < Game.dir.c.burstAt) {
            const D5 = Game.dir, c5 = D5.c, t5 = D5.t, G5 = Config.groundY;
            const F5 = fxReady("boss5morph") ? fxSheet("boss5morph") : null;
            const W5 = 330 * (Boss._scaleMul || 1);
            const m5 = clamp((t5 - c5.shardAt) / Math.max(0.01, c5.boneAt - c5.shardAt), 0, 1);
            if (t5 >= c5.shardAt && stCur && stCur.sprite) {
              const SP5 = getBossSprite(stCur.sprite);
              const img5 = SP5 && SP5.imgs && SP5.imgs[t5 < 0.9 ? "07_windup" : "59_s_howl"];
              if (img5 && img5.complete && img5.naturalWidth) {
                const iw = img5.naturalWidth, ih = img5.naturalHeight, CS = 20;
                const cols = Math.ceil(iw / CS), rows = Math.ceil(ih / CS);
                if (!morphCvs) morphCvs = document.createElement("canvas");
                if (morphCvs.width !== iw || morphCvs.height !== ih) { morphCvs.width = iw; morphCvs.height = ih; }
                if (morphDirRef !== D5 || !morphThr || morphThr.length !== cols * rows) {
                  morphDirRef = D5;
                  morphThr = new Float32Array(cols * rows);
                  for (let r = 0; r < rows; r++) {
                    for (let q = 0; q < cols; q++) morphThr[r * cols + q] = 0.5 * Math.random() + 0.5 * (D5.fl ? 1 - q / cols : q / cols);
                  }
                }
                const og = morphCvs.getContext("2d"), mm = m5 * 1.12 - 0.06;
                og.globalCompositeOperation = "source-over"; og.clearRect(0, 0, iw, ih); og.drawImage(img5, 0, 0);
                for (let r = 0; r < rows; r++) {
                  for (let q = 0; q < cols; q++) {
                    const th = morphThr[r * cols + q];
                    if (th < mm) { og.globalCompositeOperation = "destination-out"; og.fillStyle = "#000"; og.fillRect(q * CS, r * CS, CS, CS); }
                    else if (th < mm + 0.07) { og.globalCompositeOperation = "source-atop"; og.fillStyle = "rgba(255,120,40,0.85)"; og.fillRect(q * CS, r * CS, CS, CS); }
                  }
                }
                og.globalCompositeOperation = "source-over";
                if (!morphTex) morphTex = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, morphTex);
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, morphCvs);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                const k5 = bossVis(stCur).k;
                const mM = a2d.scale(a2d.trans(a2d.id(), Boss.x, Boss.y + GROUND_SINK), Boss.facing * k5, k5);
                const bl = a2d.pt(mM, -450, -560 + ih), br = a2d.pt(mM, -450 + iw, -560 + ih);
                const tl = a2d.pt(mM, -450, -560), tr = a2d.pt(mM, -450 + iw, -560);
                gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
                gl.uniform1f(uWorld.uAddFx, 0.0);
                gl.uniform1f(uWorld.uIsReflect, 0.0);
                gl.uniform1f(uWorld.uIsShadow, 0.0);
                gl.uniform1f(uWorld.uMirrorX, 0.0);
                gl.uniform1f(uWorld.uUvScaleX, 1.0);
                gl.uniform1f(uWorld.uUvScaleY, 1.0);
                gl.uniform1f(uWorld.uUvOffX, 0.0);
                gl.uniform1f(uWorld.uFlipX, 1.0);
                gl.uniform1f(uWorld.uFlash, 0.0);
                gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
                gl.uniform1f(uWorld.uAlpha, 1.0);
                gl.uniform3f(uWorld.uAmbient, fighterAmb[0], fighterAmb[1], fighterAmb[2]);
                gl.uniform1f(uWorld.uLightOn, useLights ? 1.0 : 0.0);
                gl.uniform1f(uWorld.uRimStr, 0.9);
                gl.uniform1f(uWorld.uCharShade, useLights ? (Boss.facing >= 0 ? 1.0 : -1.0) : 0.0);
                drawQuad(to3DX(bl[0]), to3DY(bl[1]), -0.01, to3DX(br[0]), to3DY(br[1]), -0.01, to3DX(tl[0]), to3DY(tl[1]), -0.01, to3DX(tr[0]), to3DY(tr[1]), -0.01, 0, 0, 1, 1);
                gl.uniform1f(uWorld.uCharShade, 0.0);
                gl.uniform1f(uWorld.uLightOn, 0.0);
                gl.uniform1f(uWorld.uRimStr, 0.0);
              }
            }
            if (F5 && t5 >= c5.crackAt && t5 < c5.boneAt) {
              const col = Math.min(3, Math.floor((t5 - c5.crackAt) / Math.max(0.01, (c5.shardAt - c5.crackAt) / 4)));
              const fade = 0.75 * Math.max(0, 1 - m5 * 1.7);
              if (fade > 0.01) {
                drawSprite2DIn3D(F5.img, col * 256, 0, 256, 256, a2d.scale(a2d.trans(a2d.id(), Boss.x, G5), Boss.facing, 1), -W5 / 2, -W5 * 0.9, W5, W5, -0.004, { add: true, alpha: 0.95 * fade });
              }
            }
            if (F5 && t5 >= c5.boneAt - 1.2) {
              const u = Math.min(1, (t5 - (c5.boneAt - 1.2)) / Math.max(0.01, c5.burstAt - c5.boneAt + 1.2));
              const ws = 360 + 380 * u;
              drawSprite2DIn3D(F5.img, 256, 768, 256, 256, a2d.trans(a2d.id(), Boss.x, G5 + 20), -ws / 2, -ws * 0.95, ws, ws, -0.002, { add: true, alpha: 0.9 * u });
            }
          }
          if (isS5 && Boss._ult && Boss._ult.kind === "g_s5a" && typeof GU !== "undefined" && GU.hz) {
            const G5 = Config.groundY, now5 = performance.now();
            const S5Sh = typeof s5sh === "function" ? s5sh() : null;
            for (const h of GU.hz) {
              if (!h.shadow || h.done || h.type !== "strike") continue;
              const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
              if (S5Sh && fxReady(S5Sh[0])) {
                const imgS = fxSheet(S5Sh[0]).img;
                const zSz = h.w * 1.9 * (0.75 + 0.25 * pr);
                const row = pr < 0.4 ? 0 : 1;
                const col = row === 0 ? Math.min(3, Math.floor(pr / 0.4 * 4)) : Math.floor(now5 / 110) % 4;
                const dy = -zSz * (S5Sh[1] ? 0.6 : 0.55);
                drawSprite2DIn3D(imgS, col * 256, row * 256, 256, 256, a2d.trans(a2d.id(), h.x, G5 + 4), -zSz / 2, dy, zSz, zSz, -0.022, {
                  add: !!S5Sh[1], alpha: S5Sh[1] ? 0.75 + 0.25 * pr : 0.6 + 0.4 * pr
                });
              } else {
                const wEll = h.w * (0.55 + 0.45 * pr) * 0.6 / PPU;
                const hEll = (22 + 10 * pr) / PPU;
                const sx = to3DX(h.x);
                gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
                gl.uniform1f(uWorld.uIsShadow, 2.0);
                gl.uniform4f(uWorld.uTint, 0.14, 0.04, 0.28, 1.0);
                gl.uniform1f(uWorld.uAlpha, 0.55 + 0.35 * pr);
                drawQuad(sx - wEll, 0.014, hEll, sx + wEll, 0.014, hEll, sx - wEll, 0.014, -hEll, sx + wEll, 0.014, -hEll, 0, 0, 1, 1);
                gl.uniform1f(uWorld.uIsShadow, 0.0);
                gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
              }
            }
          }
          if ((isS5 || isS9) && Boss._ult && Boss._ult.kind === "g_s5b" && Boss._ult.rub && Boss._ult.rub.length) {
            const U5 = Boss._ult, G5 = Config.groundY;
            const rest0 = (U5.g && U5.g.rest) ? U5.g.rest[0] : 99;
            const aRub = U5.t < rest0 ? 1 : Math.max(0, 1 - (U5.t - rest0) / 0.6);
            const real = fxReady("boss5rubble"), ph = !real && fxReady("b5rockgif");
            if (aRub > 0.01 && (real || ph)) {
              const imgR = fxSheet(real ? "boss5rubble" : "b5rockgif").img;
              for (const r of U5.rub) {
                const wr = 270 * r.s, k = real ? r.i : 10 + (r.i % 2);
                const hr = real ? wr : wr * 0.5625, foot = real ? 250 / 256 : 228 / 256;
                const ry = G5 + (real ? 0.25 * wr : 6);
                drawSprite2DIn3D(imgR, (k % 4) * 256, Math.floor(k / 4) * 256, 256, 256, a2d.scale(a2d.trans(a2d.id(), r.x, ry), r.f, 1), -wr / 2, -hr * foot, wr, hr, -0.024, {
                  add: !real, alpha: aRub * (real ? 1.0 : 0.16)
                });
              }
            }
          }

          // 10c) Stage 6 Colossal Blood-Demon Avatar, Blood-Moon Light Shaft & Giant Swirling Vortex
          if ((isS6 || isS9) && s6AvA > 0.01) {
            const avB = getBgArt("arena6_25d_avatar");
            const avImg = avB && avB.ok ? avB.img : null;
            const avBob = Math.sin(fx.time * 2.2) * 18;
            const avH = lerp(460, 610, s6AvA) * (1 + 0.35 * s6ShK);
            const avW = avImg ? avH * (avImg.naturalWidth / Math.max(1, avImg.naturalHeight)) : avH;
            const avFootY = lerp(Config.groundY + 75, Config.groundY + 35, s6AvA) + avBob;
            const avAlpha = s6AvA * 0.92;
            if (fxReady("boss6fx")) {
              const shB6A = fxSheet("boss6fx").img;
              // Vertical crimson blood-moon shaft descending onto Boss
              drawSprite2DIn3D(shB6A, 2 * 256, 2 * 256, 256, 256, a2d.trans(a2d.id(), Boss.x, Config.groundY + 25), -260, -980, 520, 980, -0.42, {
                add: true, alpha: s6AvA * (0.28 + 0.08 * Math.sin(fx.time * 4.5))
              });
            }
            if (avImg) {
              const avMat = a2d.trans(a2d.id(), Boss.x, avFootY);
              drawSprite2DIn3D(avImg, 0, 0, avImg.naturalWidth, avImg.naturalHeight, avMat, -avW * 0.5, -avH, avW, avH, -0.36, {
                alpha: avAlpha,
                ambient: [1.0, lerp(0.76, 0.96, s6ShK), lerp(0.78, 0.96, s6ShK)],
                flash: s6ShK * 0.85,
                lightOn: false
              });
              drawSprite2DIn3D(avImg, 0, 0, avImg.naturalWidth, avImg.naturalHeight, avMat, -avW * 0.515, -avH * 1.015, avW * 1.03, avH * 1.03, -0.34, {
                add: true,
                alpha: s6AvA * (0.26 + 0.14 * Math.sin(fx.time * 6.5)),
                tint: [1.0, 0.20, 0.22, 0.55],
                ambient: [1.0, 0.32, 0.34],
                lightOn: false
              });
            }
            if (fxReady("boss6fx")) {
              const shB6V = fxSheet("boss6fx").img;
              const colV = Math.floor(fx.time * 8) % 3;
              const szV = 420 + 260 * s6AvA;
              const vm = a2d.rot(a2d.trans(a2d.id(), Boss.x, Boss.y - 175), fx.time * 1.4);
              drawSprite2DIn3D(shB6V, colV * 256, 3 * 256, 256, 256, vm, -szV * 0.5, -szV * 0.5, szV, szV, -0.22, {
                add: true, alpha: s6AvA * (0.48 + 0.12 * Math.sin(fx.time * 7.2))
              });
            }
            if (s6AvA > 0.25 && Math.random() < 0.65 && fx.particles.length < 220) {
              fx.particles.push({
                x: to3DX(Boss.x) + (Math.random() - 0.5) * 6.5,
                y: 0.1 + Math.random() * 1.2,
                z: -0.30 + (Math.random() - 0.5) * 0.8,
                vx: (Math.random() - 0.5) * 0.85,
                vy: 1.4 + Math.random() * 1.8,
                vz: (Math.random() - 0.5) * 0.3,
                size: 0.09 + Math.random() * 0.10,
                stretch: 0.06, life: 1.15, maxLife: 1.15,
                col: Math.random() < 0.35 ? [1.0, 0.62, 0.38] : [0.96, 0.18, 0.26],
                kind: 1, grav: -0.2, bounce: false
              });
            }
          }

          // 11) Upright Fighters (Meiyue behind, Boss mid, Mo Chen in front)
          if (pt6Gl && pt6Gl.img && pt6Gl.alpha > 0.05) {
            if (isS6 && pt6Gl.state === "depart" && Math.random() < 0.45 && fx.particles.length < 220) {
              fx.particles.push({
                x: to3DX(pt6Gl.x) + (Math.random() - 0.5) * 0.9,
                y: to3DY(pt6Gl.y - 40 - Math.random() * 140),
                z: -0.05 + (Math.random() - 0.5) * 0.3,
                vx: (Math.random() - 0.5) * 0.45,
                vy: 0.95 + Math.random() * 1.15,
                vz: (Math.random() - 0.5) * 0.2,
                size: 0.08 + Math.random() * 0.08,
                stretch: 0, life: 1.35, maxLife: 1.35,
                col: Math.random() < 0.5 ? [0.99, 0.84, 0.94] : [0.92, 0.96, 1.0],
                kind: 1, grav: -0.25, bounce: false
              });
            }
            const ptm = a2d.scale(a2d.trans(a2d.id(), pt6Gl.x, pt6Gl.y), pt6Gl.facing > 0 ? pt6Gl.scale : -pt6Gl.scale, pt6Gl.scale);
            const ptShade = useLights ? (pt6Gl.facing >= 0 ? 1.0 : -1.0) : 0.0;
            drawSprite2DIn3D(pt6Gl.img, 0, 0, pt6Gl.img.naturalWidth, pt6Gl.img.naturalHeight, ptm, -450, -535, 900, 600, -0.08, {
              alpha: pt6Gl.alpha,
              flash: pt6Gl.hit ? 0.5 : 0,
              tint: pt6Gl.stun ? [0.68, 0.62, 0.84, 0.25] : null,
              ambient: fighterAmb,
              lightOn: useLights,
              rimStr: 0.95,
              charShade: ptShade
            });
          }
          if (bd && bd.img && !Boss._introHide) {
            const bOx = bd.anchorX != null ? bd.anchorX : -450;
            const bOy = bd.anchorY != null ? bd.anchorY : -560;
            let bm = fighterMatrix(bd);
            let bTint = bd.frozen ? [0.35, 0.65, 1.0, 0.45] : null;
            let bAmb = fighterAmb;
            let bRim = 1.0;
            let bClipY = null;
            if (isS6 && bd.s6Melt > 0.01) {
              bm = a2d.scale(bm, 1 + bd.s6Melt * 0.25, lerp(1.0, 0.14, bd.s6Melt));
              bTint = [0.82, 0.06, 0.14, clamp(bd.s6Melt * 0.78, 0, 0.78)];
            } else if (bd.isMirror) {
              const riseP = bd.s9RiseP != null ? bd.s9RiseP : 1;
              const diss = bd.s9Dissolve || 0;
              if (riseP < 0.999) {
                const riseDrop = (1 - easeOut(clamp(riseP, 0, 1))) * 270;
                bm = a2d.trans(bm, 0, riseDrop / Math.max(0.1, bd.sy || 1));
                bClipY = -0.02;
              }
              if (diss < 0.85 && !bd.flash) {
                const bmAura = a2d.scale(bm, 1.045, 1.025);
                drawSprite2DIn3D(bd.img, 0, 0, bd.img.naturalWidth, bd.img.naturalHeight, bmAura, bOx, bOy, bd.img.naturalWidth, bd.img.naturalHeight, -0.014, {
                  add: true,
                  alpha: bd.alpha * (0.44 + 0.14 * s9P2) * (1 - diss),
                  tint: [0.96, 0.14, 0.22, 0.95],
                  ambient: [1, 1, 1],
                  lightOn: false,
                  clipY: bClipY
                });
              }
              bAmb = [lerp(fighterAmb[0] * 0.34, 1.05, diss), lerp(fighterAmb[1] * 0.30, 1.05, diss), lerp(fighterAmb[2] * 0.36, 1.02, diss)];
              bTint = bd.frozen ? [0.35, 0.65, 1.0, 0.45]
                : (diss > 0.02 ? [0.92, 0.96, 0.88, clamp(diss * 0.88, 0, 0.88)] : [0.14, 0.02, 0.06, 0.42]);
              bRim = 1.35;
            } else if (bd.isMorph) {
              const mFade = Math.max(0, 1 - (bd.morphAge || 0) / 0.35);
              if (!bd.flash) {
                const bmAura = a2d.scale(bm, 1.042, 1.022);
                drawSprite2DIn3D(bd.img, 0, 0, bd.img.naturalWidth, bd.img.naturalHeight, bmAura, bOx, bOy, bd.img.naturalWidth, bd.img.naturalHeight, -0.014, {
                  add: true,
                  alpha: bd.alpha * (0.34 + 0.35 * mFade),
                  tint: [0.96, 0.14, 0.24, 0.95],
                  ambient: [1, 1, 1],
                  lightOn: false
                });
              }
              bTint = bd.frozen ? [0.35, 0.65, 1.0, 0.45] : [0.22, 0.03, 0.07, 0.22];
              bRim = 1.32;
            }
            const bossShade = useLights ? (bd.facing >= 0 ? 1.0 : -1.0) : 0.0;
            const bOpts = {
              alpha: bd.alpha,
              flash: bd.flash ? 0.45 : 0,
              tint: bTint,
              ambient: bAmb,
              lightOn: useLights,
              rimStr: bRim,
              charShade: bossShade
            };
            if (bClipY != null) bOpts.clipY = bClipY;
            drawSprite2DIn3D(bd.img, 0, 0, bd.img.naturalWidth, bd.img.naturalHeight, bm, bOx, bOy, bd.img.naturalWidth, bd.img.naturalHeight, -0.01, bOpts);
            if (bd.prevImg && bd.prevAlpha > 0.01) {
              drawSprite2DIn3D(bd.prevImg, 0, 0, bd.prevImg.naturalWidth, bd.prevImg.naturalHeight, bm, bOx, bOy, bd.prevImg.naturalWidth, bd.prevImg.naturalHeight, -0.008, {
                alpha: bd.alpha * bd.prevAlpha, ambient: bAmb, lightOn: useLights, rimStr: 0.5, charShade: bossShade
              });
            }
          }
          if (pd && pd.img) {
            const pm = fighterMatrix(pd);
            const playerShade = useLights ? (pd.facing >= 0 ? 1.0 : -1.0) : 0.0;
            const iw = pd.img.naturalWidth, ih = pd.img.naturalHeight;
            drawSprite2DIn3D(pd.img, 0, 0, iw, ih, pm, -iw / 2, 31 - ih, iw, ih, 0.01, {
              alpha: pd.alpha,
              flash: pd.flash ? 0.45 : 0,
              ambient: fighterAmb,
              lightOn: useLights,
              rimStr: 1.0,
              charShade: playerShade
            });
            if (pd.prevImg && pd.prevAlpha > 0.01) {
              drawSprite2DIn3D(pd.prevImg, 0, 0, pd.prevImg.naturalWidth, pd.prevImg.naturalHeight, pm, -pd.prevImg.naturalWidth / 2, 31 - pd.prevImg.naturalHeight, pd.prevImg.naturalWidth, pd.prevImg.naturalHeight, 0.012, {
                alpha: pd.alpha * pd.prevAlpha, ambient: fighterAmb, lightOn: useLights, rimStr: 0.4, charShade: playerShade
              });
            }
            if (pd.idleNext && pd.idleMix > 0.02) {
              drawSprite2DIn3D(pd.idleNext, 0, 0, pd.idleNext.naturalWidth, pd.idleNext.naturalHeight, pm, -450, -529, pd.idleNext.naturalWidth, pd.idleNext.naturalHeight, 0.011, {
                alpha: pd.alpha * pd.idleMix, ambient: fighterAmb, lightOn: useLights, rimStr: 0.4, charShade: playerShade
              });
            }
          }
          // Hub red mountain gate front pillar layered in front of Mo Chen
          if (inHub && aHubGateF && aHubGateF.ok) {
            drawSprite2DIn3D(aHubGateF.img, 0, 0, aHubGateF.img.naturalWidth, aHubGateF.img.naturalHeight, a2d.id(), hubGateX, hubGateY, hubGateW, hubGateH, 0.26, {
              ambient: [0.80 * ambMul, 0.84 * ambMul, 0.94 * ambMul],
              lightOn: useLights,
              rimStr: 0.55
            });
          }

          // 12) Front Combat FX, Charge Glow, XTZ Orb, Cue Rings, Pips
          if (isS6 && Boss.hp > 0 && (Boss._ptShield > 0 || (Boss._ult && Boss._ult.kind === "g_s6" && !Boss._ult.broken)) && fxReady("meiyuefx")) {
            const shM = fxSheet("meiyuefx").img;
            const colM = Math.floor(fx.time * 6) % 3;
            const shA = Boss._ptShield > 0 ? clamp(Boss._ptShield / 1.0, 0.35, 1) * 0.80 : 0.84;
            drawSprite2DIn3D(shM, colM * 256, 1 * 256, 256, 256, a2d.trans(a2d.id(), Boss.x, Boss.y - 176), -218, -218, 436, 436, 0.032, { add: true, alpha: shA });
          }
          if (isS6 && Boss._ult && Boss._ult.kind === "g_s6" && Boss._ult.phase === "climax_full" && fxReady("boss6fx")) {
            const U6 = Boss._ult, shB6 = fxSheet("boss6fx").img;
            const pr6 = clamp(((U6.t || 0) - (U6.climaxT || 0)) / 0.85, 0, 1);
            const sz6 = 220 + 300 * pr6;
            const colB6 = Math.floor(fx.time * 10) % 3;
            drawSprite2DIn3D(shB6, colB6 * 256, 3 * 256, 256, 256, a2d.trans(a2d.id(), Boss.x, Boss.y - 315), -sz6 * 0.5, -sz6 * 0.5, sz6, sz6, 0.036, { add: true, alpha: 0.94 });
          }
          if (isS7 && Config.bossPhase === 1 && Boss.hp > 0 && !Boss._introHide && Boss._gd && Boss._gd.n > 0) {
            const gd7 = Boss._gd;
            const dmg7 = clamp((3 - gd7.n) / 2, 0, 1);
            const elec7 = gd7.blk > 0 ? 1.0 : (gd7.n === 1 ? 0.65 : 0.15);
            const cx7 = to3DX(Boss.x + Boss.facing * 26), cy7 = to3DY(Boss.y - 148);
            const hw7 = (gd7.blk > 0 ? 3.05 : 2.75) * 0.5, hh7 = (gd7.blk > 0 ? 3.55 : 3.25) * 0.5;
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uVfx.uKind, 1.0);
            gl.uniform1f(uVfx.uAge, fx.time);
            gl.uniform4f(uVfx.uParam, dmg7, elec7, Boss.facing >= 0 ? 1.0 : -1.0, gd7.blk > 0 ? 1.0 : 0.0);
            gl.uniform4f(uVfx.uColA, 1.0, 0.78, 0.18, gd7.blk > 0 ? 0.98 : 0.88);
            gl.uniform4f(uVfx.uColB, 1.0, 0.98, 0.86, 1.35);
            gl.uniform4f(uVfx.uInk, 0.42, 0.24, 0.04, 0.72);
            drawQuad(cx7 - hw7, cy7 - hh7, 0.036, cx7 + hw7, cy7 - hh7, 0.036, cx7 - hw7, cy7 + hh7, 0.036, cx7 + hw7, cy7 + hh7, 0.036, 0, 0, 1, 1);
            bindWorldBase(vp);
          }
          if (isS9 && Boss.hp > 0 && !Boss._introHide && Boss.moveType === "counter_stance" && (Boss.state === "windup" || Boss.state === "active") && Tune.v("s1_ribbon") >= 0.5) {
            const cx9 = to3DX(Boss.x + Boss.facing * 24), cy9 = to3DY(Boss.y - 135);
            const hw9 = 2.75 * 0.5, hh9 = 3.25 * 0.5;
            const act9 = Boss.state === "active" ? 1.0 : 0.45;
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uVfx.uKind, 1.0);
            gl.uniform1f(uVfx.uAge, fx.time * 1.15);
            gl.uniform4f(uVfx.uParam, 0.25, 0.72 * act9, Boss.facing >= 0 ? 1.0 : -1.0, act9 > 0.8 ? 1.0 : 0.0);
            gl.uniform4f(uVfx.uColA, 0.94, 0.18, 0.30, 0.92);
            gl.uniform4f(uVfx.uColB, 0.84, 0.96, 1.0, 1.36);
            gl.uniform4f(uVfx.uInk, 0.10, 0.02, 0.05, 0.82);
            drawQuad(cx9 - hw9, cy9 - hh9, 0.038, cx9 + hw9, cy9 - hh9, 0.038, cx9 - hw9, cy9 + hh9, 0.038, cx9 + hw9, cy9 + hh9, 0.038, 0, 0, 1, 1);
            bindWorldBase(vp);
          }
          if (isS7 && typeof xwOn === "function" && xwOn() && Boss.hp > 0 && typeof getXwSprites === "function") {
            const X = Game.xw, C = xwDef(), G7 = Config.groundY, xsp = getXwSprites().imgs;
            const riseY = (1 - easeOut(clamp(X.riseP == null ? 1 : X.riseP, 0, 1))) * 480;
            const hSc = Boss.state === "staggered" ? 1.24 : 1.42;
            const hw7 = 360 * hSc, hh7 = 280 * hSc;
            const xwHeadAmb = [fighterAmb[0] * 0.78, fighterAmb[1] * 0.89, fighterAmb[2] * 0.87];
            const xwHeadTint = [0.12, 0.24, 0.20, 0.13];
            const nx0 = X.cx + 760, ny0 = G7 - 540 + X.low * 240 + riseY, nz0 = lerp(-1.1, -3.35, b25);
            const hx = Boss.x, hy = Boss.y - Boss.h * 0.5 + riseY;
            const hKey = (Boss.state === "staggered" || X.stun > 0) ? "head_dazed"
              : (X.hurtT > 0 || Boss.flashFrames > 0) ? "head_hurt"
              : X.roarT > 0 ? "head_roar"
              : (X.bite > 0 || (X.act && X.act.k === "bite")) ? "head_bite"
              : (X.act && X.act.k === "ice") ? "head_spit"
              : "head_hover";
            const hBackYMap = { head_hover: -28, head_spit: -38, head_dazed: 3, head_bite: -3, head_roar: -22, head_hurt: -28 };
            const hDir = Boss.facing >= 0 ? 1 : -1;
            const hBackX = hx - hDir * (98 * hSc);
            const hBackY = hy + (hBackYMap[hKey] || -24) * hSc;
            const ctrlX = Boss.state === "staggered" ? (hBackX + 260) : ((nx0 + hBackX) * 0.5 + 85);
            const ctrlY = Boss.state === "staggered" ? lerp(ny0, hBackY, 0.72) : (Math.min(ny0, hBackY) - 165);
            let arcLen = 0, prevX = nx0, prevY = ny0;
            for (let k = 1; k <= 10; k++) {
              const tk = k / 10, ok = 1 - tk;
              const qx = ok * ok * nx0 + 2 * ok * tk * ctrlX + tk * tk * hBackX;
              const qy = ok * ok * ny0 + 2 * ok * tk * ctrlY + tk * tk * hBackY;
              arcLen += Math.hypot(qx - prevX, qy - prevY);
              prevX = qx; prevY = qy;
            }
            const segN = clamp(Math.ceil(arcLen / 30), 12, 28);
            const segStep = arcLen / segN;
            const imNThick = xsp.neck_thick;
            if (imNThick && imNThick.complete && imNThick.naturalWidth) {
              const nhStart = 245 * hSc, nhEnd = 164 * hSc;
              for (let s = 0; s < segN; s++) {
                const t = segN > 1 ? (s / (segN - 1)) : 1;
                const om = 1 - t;
                const px = om * om * nx0 + 2 * om * t * ctrlX + t * t * hBackX;
                const py = om * om * ny0 + 2 * om * t * ctrlY + t * t * hBackY;
                const tx = 2 * om * (ctrlX - nx0) + 2 * t * (hBackX - ctrlX);
                const ty = 2 * om * (ctrlY - ny0) + 2 * t * (hBackY - ctrlY);
                const ang = Math.atan2(ty, tx);
                const nh = lerp(nhStart, nhEnd, t);
                const nw = Math.max(nh * 1.28, segStep * 2.85);
                const segZ = lerp(nz0, 0.055, Math.pow(t, 0.78));
                const mN = a2d.scale(a2d.rot(a2d.trans(a2d.id(), px, py), ang), 1, Math.cos(ang) < 0 ? -1 : 1);
                gl.uniform1f(uWorld.uFogAmt, lerp(0.16, 0.0, t) * b25);
                drawSprite2DIn3D(imNThick, 0, 0, imNThick.naturalWidth, imNThick.naturalHeight, mN, -nw * 0.5, -nh * 0.5, nw, nh, segZ, {
                  ambient: xwHeadAmb, lightOn: useLights, rimStr: 0.12, alpha: 0.99, clipY: -1.0, tint: xwHeadTint
                });
              }
              gl.uniform1f(uWorld.uFogAmt, 0.0);
            }
            const hIm = xsp[hKey] || xsp.head_hover;
            if (hIm && hIm.complete && hIm.naturalWidth) {
              const mH = a2d.scale(a2d.trans(a2d.id(), hx, hy), Boss.facing >= 0 ? 1 : -1, 1);
              drawSprite2DIn3D(hIm, 0, 0, hIm.naturalWidth, hIm.naturalHeight, mH, -hw7 * 0.5, -hh7 * 0.5, hw7, hh7, 0.058, {
                ambient: xwHeadAmb, lightOn: useLights, rimStr: 0.22, flash: Boss.flashFrames > 0 ? 0.5 : 0, tint: xwHeadTint
              });
            }
          }
          if (isS6 || isS7 || isS8 || isS9) drawFlyingSwords3D(0.062);
          if (chg && chg.blade && fxReady("mc_charge")) {
            const sh = fxSheet("mc_charge"), ang = Math.atan2(chg.ty - chg.hy, chg.tx - chg.hx);
            const L = Math.hypot(chg.tx - chg.hx, chg.ty - chg.hy), W = L / 0.82;
            const bm = a2d.rot(a2d.trans(a2d.id(), chg.bx, chg.by), ang);
            if (!chg.ready) {
              const cc = Math.min(3, Math.floor(chg.cp * 4));
              drawSprite2DIn3D(sh.img, cc * 256, 0, 256, 256, bm, -W * 0.85, -W * 0.85, W * 1.7, W * 1.7, 0.04, { add: true, alpha: 0.8 + 0.2 * chg.cp });
            }
            drawSprite2DIn3D(sh.img, (Math.floor(performance.now() / 90) % 4) * 256, 256, 256, 256, bm, -W / 2, -W / 2, W, W, 0.04, { add: true, alpha: chg.ready ? 1.0 : 0.35 + 0.65 * chg.cp });
            if (chg.ready) {
              const z = 90 + 25 * Math.sin(performance.now() / 80);
              drawSprite2DIn3D(sh.img, 0, 512, 256, 256, a2d.trans(a2d.id(), chg.tx, chg.ty), -z / 2, -z / 2, z, z, 0.042, { add: true, alpha: 0.95 });
            }
          }
          if (orb && orb.z >= 0) drawXtzOrb3D(orb, 0.04);

          if (Boss._cueDraw && fxReady("cue")) {
            const cd = Boss._cueDraw, sh = fxSheet("cue");
            drawSprite2DIn3D(sh.img, cd.col * 256, cd.row * 256, 256, 256, a2d.trans(a2d.id(), cd.x, cd.y), -cd.cs / 2, -cd.cs / 2, cd.cs, cd.cs, 0.045, { add: true, alpha: cd.alpha });
          }
          // Stage 4 Parts windup warning rings (strictly pure-additive mark.webp)
          if (isS4 && Boss._pp && Game.mode === "battle" && !Boss._pp._hide && fxReady("mark")) {
            const P4 = Boss._pp, G4 = Config.groundY, mkImg = fxSheet("mark").img;
            const acts4 = [P4.act, P4.side, ...(P4.facts || [])].filter(Boolean);
            for (const a of acts4) {
              if (a.st !== "windup" || a.key === "plant") continue;
              const p = clamp(a.t / Math.max(0.01, a.m.windup), 0, 0.999);
              let mx = P4.sword.x, my = Math.max(70, P4.sword.tip - 60);
              if (a.hand) { mx = a.hand.x; my = a.key === "palm" ? G4 - 40 : a.hand.y - 40; }
              if (a.key === "sweep") { mx = P4.sword.x; my = G4 - 30; }
              const row = (a.m.isPerilous || a.m.unblockable) ? 1 : 0;
              drawSprite2DIn3D(mkImg, Math.min(3, Math.floor(p * 4)) * 256, row * 256, 256, 256, a2d.trans(a2d.id(), mx, my), -100, -100, 200, 200, 0.047, { add: true, alpha: 1.0 });
            }
          }
          // 12b) Stage 4 g_s4 foreground Sky Sword sweep (sky.z >= 0.85)
          if ((isS4 || isS9) && Boss._ult && Boss._ult.kind === "g_s4") drawG4Sky(true);
          // b1fire wave & b2sword giant sword cue ring on Player
          if (typeof Ult !== "undefined" && Config.parryCueLevel > 0 && fxReady("cue")) {
            let best = null;
            const U = Boss._ult, c = ULT_CFG.b1fire;
            if (U && U.kind === "b2sword" && !U.res && U.t >= U.c.t.launch - 0.35) {
              best = { tl: U.c.t.launch + U.c.t.fly - U.t, big: false };
            }
            if (U && U.c === c) {
              const T = c.t, k = ultK(), sx = Boss.x + Boss.facing * c.stabDx * k;
              if (U.wN < 3) best = { tl: T.w1 + U.wN * T.gap - U.t + Math.abs(Player.x - sx) / c.low.speed, big: false };
              else if (!U.ev.roar) best = { tl: T.roar - U.t + Math.abs(Player.x - Boss.x) / c.big.speed, big: true };
            }
            for (const wv of Ult.waves) {
              if (wv.done) continue;
              const d = (Player.x - wv.x) * wv.dir;
              if (d <= 0) continue;
              const tl = d / (wv.big ? c.big.speed : c.low.speed);
              if (!best || tl < best.tl) best = { tl, big: wv.big };
            }
            if (best && best.tl > 0 && best.tl <= 0.35) {
              const pr = 1 - best.tl / 0.35, dia = 240 - 180 * pr;
              const col = best.tl <= 0.05 ? 3 : (pr < 0.35 ? 0 : pr < 0.7 ? 1 : 2);
              const fr = [0.9, 0.7, 0.35, 0.9][col], cs = col === 3 ? 260 : dia / fr;
              drawSprite2DIn3D(fxSheet("cue").img, col * 256, (best.big ? 1 : 0) * 256, 256, 256, a2d.trans(a2d.id(), Player.x, Player.y - 105), -cs / 2, -cs / 2, cs, cs, 0.048, { add: true, alpha: 0.5 + 0.5 * pr });
            }
          }
          // Stage 5 g_s5b full-screen sweeping fire wall (with radial Player uHole cutout, BELOW guCue!)
          if ((isS5 || isS9) && Boss._ult && Boss._ult.kind === "g_s5b" && Boss._ult.ov && Boss._ult.ov.k >= 0.01 && Boss._ult.sw) {
            const U5 = Boss._ult, O = U5.ov;
            const scrVP = new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, 1, 0, -1, -1, 0, 1]);
            const pcH = project(Player.x, Player.y - 80, 0.04);
            const washOk = fxReady("b5washgif");
            const cx = w * 0.5 + (U5.f0 || 1) * O.s * w * 2.2, ww = w * 1.7, x0 = cx - ww * 0.5;
            gl.uniformMatrix4fv(uWorld.uVP, false, scrVP);
            gl.uniform1f(uWorld.uMirrorX, 0.0);
            gl.uniform1f(uWorld.uUvScaleX, 1.0);
            gl.uniform1f(uWorld.uUvScaleY, 1.0);
            gl.uniform1f(uWorld.uUvOffX, 0.0);
            gl.uniform1f(uWorld.uFlipX, 1.0);
            gl.uniform1f(uWorld.uFlash, 0.0);
            gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
            gl.uniform1f(uWorld.uIsShadow, 0.0);
            gl.uniform1f(uWorld.uIsReflect, 0.0);
            gl.uniform1f(uWorld.uIsFloor, 0.0);
            gl.uniform1f(uWorld.uLightOn, 0.0);
            gl.uniform1f(uWorld.uRimStr, 0.0);
            gl.uniform1f(uWorld.uFogAmt, 0.0);
            gl.uniform1f(uWorld.uHueShift, 0.0);
            gl.uniform1f(uWorld.uCharShade, 0.0);
            gl.uniform1f(uWorld.uClipY, -999.0);
            gl.uniform3f(uWorld.uAmbient, 1, 1, 1);
            gl.uniform4f(uWorld.uHole, pcH.x, h - pcH.y, 170 * pcH.scale, 0.72);
            const wTex = getS5WashTex();
            if (wTex) {
              gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
              gl.bindTexture(gl.TEXTURE_2D, wTex);
              gl.uniform1f(uWorld.uAddFx, 0.0);
              gl.uniform1f(uWorld.uAlpha, clamp(O.k * (washOk ? 0.55 : 1.0), 0, 1));
              drawQuad(x0, 0, 0, x0 + ww, 0, 0, x0, h, 0, x0 + ww, h, 0, 0, 0, 1, 1);
            }
            if (washOk) {
              const recW = getTex(fxSheet("b5washgif").img, false);
              if (recW) {
                const idx = clamp(Math.floor((0.6 - O.s) / 1.2 * 16), 0, 15);
                const col = idx % 4, row = Math.floor(idx / 4);
                const u0 = col / 4, u1 = (col + 1) / 4;
                const uL = (U5.f0 || 1) > 0 ? u1 : u0, uR = (U5.f0 || 1) > 0 ? u0 : u1;
                const vTop = 1 - row / 4, vBot = 1 - (row + 1) / 4;
                gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
                gl.bindTexture(gl.TEXTURE_2D, recW.tex);
                gl.uniform1f(uWorld.uAddFx, 1.0);
                gl.uniform1f(uWorld.uAlpha, clamp(0.35 + O.k, 0, 1));
                drawQuad(0, 0, 0, w, 0, 0, 0, h, 0, w, h, 0, uL, vBot, uR, vTop);
              }
            } else if (fxReady("boss5beam")) {
              const recB = getTex(fxSheet("boss5beam").img, false);
              if (recB) {
                const c0 = Math.floor(performance.now() / 70);
                gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
                gl.bindTexture(gl.TEXTURE_2D, recB.tex);
                gl.uniform1f(uWorld.uAddFx, 1.0);
                gl.uniform1f(uWorld.uAlpha, clamp(O.k * 0.85, 0, 1));
                for (let i = 0; i < 3; i++) {
                  const cc = (c0 + i) % 4, u0 = cc / 4, u1 = (cc + 1) / 4;
                  const uL = (i % 2) ? u1 : u0, uR = (i % 2) ? u0 : u1;
                  const cy = h - h * (0.2 + 0.32 * i);
                  drawQuad(x0, cy - h * 0.9, 0, x0 + ww, cy - h * 0.9, 0, x0, cy + h * 0.9, 0, x0 + ww, cy + h * 0.9, 0, uL, 0.25, uR, 0.5);
                }
              }
            }
            gl.uniform4f(uWorld.uHole, 0.0, 0.0, 0.0, 0.0);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            bindWorldBase(vp);
          }
          // Stage 3+ GU.hz parry/red cue ring on Player (strictly pure-additive, identical game-wide)
          if (Game.mode === "battle" && typeof guCue === "function" && Config.parryCueLevel > 0 && fxReady("cue")) {
            const gc = guCue();
            if (gc && gc.tl > 0 && gc.tl <= 0.35) {
              const pr = 1 - gc.tl / 0.35, dia = 240 - 180 * pr;
              const col = gc.tl <= 0.05 ? 3 : (pr < 0.35 ? 0 : pr < 0.7 ? 1 : 2);
              const fr = [0.9, 0.7, 0.35, 0.9][col], cs = col === 3 ? 260 : dia / fr;
              drawSprite2DIn3D(fxSheet("cue").img, col * 256, gc.row * 256, 256, 256, a2d.trans(a2d.id(), Player.x, Player.y - 70), -cs / 2, -cs / 2, cs, cs, 0.049, { add: true, alpha: 0.5 + 0.5 * pr });
            }
          }

          // Combo Pips (pips_a) above Boss head
          if (typeof PIPS !== "undefined" && PIPS.art && fxReady(PIPS.art[0])) {
            const busy = Boss.state === "windup" || Boss.state === "active";
            const stC = Stages[Boss.stageId], mm = busy && stC && stC.moves[Boss.moveType];
            const nowS = performance.now() / 1000;
            const showPips = (busy && mm && mm.isCombo && (mm.comboTotalHits || 3) >= 2 && !Boss._ilDraw) || PIPS.used.some(t => t && nowS - t < 0.4);
            if (showPips) {
              const sh = fxSheet(PIPS.art[0]);
              for (let i = 0; i < PIPS.n; i++) {
                const last = i === PIPS.n - 1, px = PIPS.x0 + i * PIPS.gap, zsz = 58 * (last ? 1.4 : 1), u = PIPS.used[i];
                let row = PIPS.art[1], col, sz = zsz, al = last ? 1 : 0.92;
                if (!u) { col = Math.floor(nowS * 8 + i) % 4; sz = zsz * (1 + 0.05 * Math.sin(nowS * 14 + i)); }
                else { const e = nowS - u; if (e >= 0.4) continue; row += 1; col = Math.min(3, Math.floor(e / 0.1)); sz = zsz * 1.15; al = 1; }
                const rPad = sz * 0.55 / PPU, wx3 = to3DX(px), wy3 = to3DY(PIPS.y);
                gl.uniform1f(uWorld.uIsShadow, 2.0);
                gl.uniform4f(uWorld.uTint, 0.09, 0.06, 0.14, 1.0);
                gl.uniform1f(uWorld.uAlpha, 0.62 * al);
                drawQuad(wx3 - rPad, wy3 - rPad, 0.041, wx3 + rPad, wy3 - rPad, 0.041, wx3 - rPad, wy3 + rPad, 0.041, wx3 + rPad, wy3 + rPad, 0.041, 0, 0, 1, 1);
                gl.uniform1f(uWorld.uIsShadow, 0.0);
                drawSprite2DIn3D(sh.img, col * 256, row * 256, 256, 256, a2d.trans(a2d.id(), px, PIPS.y), -sz / 2, -sz / 2, sz, sz, 0.043, { add: true, hueShift: !!PIPS.armor, alpha: al });
              }
            }
          }

          // Front fxList
          for (const f of Game.fxList) {
            if (!isBackFx(f)) drawSheetFxItem(f, 0.045);
          }

          // 13) GPU Ribbon Blade Trails, Calligraphic Ink Arcs, #105 Sword Rain Trails & g_s5b Volumetric Beam Sheath
          const hasBeam5 = (isS5 || isS9) && Boss._ult && Boss._ult.kind === "g_s5b" && Boss._ult.bm;
          const hasRain2 = (isS2 || isS9) && Boss._ult && Boss._ult.kind === "b2sword" && typeof Ult !== "undefined" && Ult.rain && Ult.rain.length > 0;
          const hasRain4 = isS4 && Boss._pp && Boss._pp.marks && Boss._pp.marks.length > 0;
          if (useRibbon && (fx.ribbons.length > 0 || fx.inkArcs.length > 0 || hasBeam5 || hasRain2 || hasRain4)) {
            gl.useProgram(pRibbon);
            gl.uniformMatrix4fv(uRibbon.uVP, false, vp);
            gl.uniform1f(uRibbon.uTime, fx.time);
            gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVbo);
            useAttribs([aRibbon.aPos, aRibbon.aUv, aRibbon.aCol]);
            gl.vertexAttribPointer(aRibbon.aPos, 3, gl.FLOAT, false, 36, 0);
            gl.vertexAttribPointer(aRibbon.aUv, 2, gl.FLOAT, false, 36, 12);
            gl.vertexAttribPointer(aRibbon.aCol, 4, gl.FLOAT, false, 36, 20);
            const drawRibbonStrip = (pts, col, hwBase, alphaMul, mode, seed, add, flatEnds) => {
              const n = pts.length;
              if (n < 2) return;
              if (add) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
              else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
              gl.uniform1f(uRibbon.uInkMode, mode);
              gl.uniform1f(uRibbon.uSeed, seed);
              const data = new Float32Array(n * 2 * 9);
              for (let i = 0; i < n; i++) {
                const u = i / (n - 1), p = pts[i];
                const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n - 1, i + 1)];
                let tx = next[0] - prev[0], ty = next[1] - prev[1];
                const tl = Math.hypot(tx, ty) || 1;
                const nx = -ty / tl, ny = tx / tl;
                const taperW = flatEnds ? (0.78 + 0.22 * Math.sin(u * Math.PI)) : Math.sin(u * Math.PI);
                const hw = hwBase * taperW;
                const colA = col[3] * alphaMul;
                const i0 = i * 18, i1 = i0 + 9;
                data[i0] = p[0] + nx * hw; data[i0 + 1] = p[1] + ny * hw; data[i0 + 2] = p[2];
                data[i0 + 3] = u; data[i0 + 4] = 0;
                data[i0 + 5] = col[0]; data[i0 + 6] = col[1]; data[i0 + 7] = col[2]; data[i0 + 8] = colA;
                data[i1] = p[0] - nx * hw; data[i1 + 1] = p[1] - ny * hw; data[i1 + 2] = p[2];
                data[i1 + 3] = u; data[i1 + 4] = 1;
                data[i1 + 5] = col[0]; data[i1 + 6] = col[1]; data[i1 + 7] = col[2]; data[i1 + 8] = colA;
              }
              gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, n * 2);
            };
            for (const ia of fx.inkArcs) {
              const pr = clamp(ia.age / Math.max(0.01, ia.dur), 0, 1);
              const eP = 1 - Math.pow(1 - pr, 3);
              const fade = 1 - pr;
              const segs = 8;
              for (let k = 0; k < ia.count; k++) {
                const band = k % 3;
                const rad = ia.radius * (0.38 + band * 0.34 + eP * (0.55 + band * 0.28) * ia.speed);
                const ang0 = ia.seed + k * (Math.PI * 2 / Math.max(1, ia.count)) + band * 0.52 + pr * 0.35 * (band % 2 === 0 ? 1 : -1);
                const span = (0.75 + 0.42 * Math.sin(k * 2.1 + ia.seed)) * (1 - pr * 0.22);
                const hw = (0.12 + band * 0.04) * (1 - pr * 0.68) * (ia.radius * 0.72);
                const pts = [];
                for (let i = 0; i <= segs; i++) {
                  const a = ang0 + span * (i / segs);
                  pts.push([ia.cx + Math.cos(a) * rad, ia.cy + Math.sin(a) * rad, ia.cz + band * 0.004]);
                }
                drawRibbonStrip(pts, ia.inkCol, hw, fade, 1.0, ia.seed + k * 1.7, false, false);
                if (ia.accentCol && band === 2) {
                  const aPts = pts.map(p => [p[0], p[1], p[2] + 0.015]);
                  drawRibbonStrip(aPts, ia.accentCol, hw * 0.72, fade, 2.0, ia.seed + k * 2.3, true, false);
                }
              }
            }
            for (const rb of fx.ribbons) {
              const k = clamp(rb.life / rb.maxLife, 0, 1);
              drawRibbonStrip(rb.pts, rb.color, rb.width * (0.45 + 0.55 * k), k, rb.mode || 0.0, rb.seed || 0.0, rb.add !== false, false);
            }
            if (hasRain2) {
              const U2 = Boss._ult, T2 = U2.c.t, G2 = Config.groundY;
              const top2 = (typeof ultViewTop === "function" ? ultViewTop() : 0) - 120;
              for (const s2 of Ult.rain) {
                const p2 = 1 - (s2.tf - U2.t) / T2.fall;
                if (s2.done || p2 < 0) continue;
                const yTip2 = top2 + (G2 + 6 - top2) * Math.min(1, p2 * p2);
                const sx3 = to3DX(s2.x), syBot = to3DY(yTip2), syTop = to3DY(yTip2 - 360);
                const trPts = [];
                for (let j = 0; j <= 6; j++) trPts.push([sx3, lerp(syTop, syBot, j / 6), 0.025]);
                drawRibbonStrip(trPts, [0.16, 0.74, 1.0, 0.88], 0.16, 1.0, 4.0, (s2.x * 0.03) % 9.0, true, false);
              }
            }
            if (hasRain4) {
              const G4r = Config.groundY;
              for (const k4 of Boss._pp.marks) {
                if (k4.warn >= 0.30) continue;
                const yTip4 = G4r - 40 - (k4.warn / 0.30) * 620;
                const sx3 = to3DX(k4.x), syBot = to3DY(yTip4), syTop = to3DY(yTip4 - 360);
                const trPts = [];
                for (let j = 0; j <= 6; j++) trPts.push([sx3, lerp(syTop, syBot, j / 6), 0.025]);
                drawRibbonStrip(trPts, [0.22, 0.78, 1.0, 0.92], 0.18, 1.0, 4.0, (k4.x * 0.04) % 9.0, true, false);
              }
            }
            if (hasBeam5) {
              const U5 = Boss._ult, B5 = U5.bm;
              const mx = (B5.f ? B5.f.x : (Boss.x + B5.dir * 200));
              const my = (B5.f ? B5.f.y : (Boss.y - 280));
              const ex = mx + B5.dir * Math.cos(B5.rot) * B5.L;
              const ey = my + Math.sin(B5.rot) * B5.L;
              const x0 = to3DX(mx), y0 = to3DY(my), x1 = to3DX(ex), y1 = to3DY(ey);
              const pts = [];
              for (let i = 0; i <= 10; i++) {
                const u = i / 10;
                pts.push([lerp(x0, x1, u), lerp(y0, y1, u), 0.048]);
              }
              const bStr = B5.str != null ? B5.str : 1;
              const bHW = clamp(((B5.H || 1000) * 0.0012) * (U5.dn ? 0.55 : 0.85) * (0.35 + 0.65 * Math.sqrt(Math.max(0, bStr))), 0.25, 1.35);
              const bCol = U5.dn ? [0.82, 0.94, 1.0, 0.52 * bStr] : [0.88, 0.34, 1.0, 0.42 * bStr];
              drawRibbonStrip(pts, bCol, bHW, 1.0, 2.0, 4.2, true, true);
            }
            gl.uniform1f(uRibbon.uInkMode, 0.0);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          }

          // 14) Front GPU Sparks, Crystal Shards & Ambient Motes/Leaves
          drawAmbientLeaves(vp, -0.15, 4.0);
          drawDynamicParticles(vp);

          // 14a) Procedural Upright VFX (#95 Thunder Columns, #107 Slash Hit Bursts & Stage 8 Calamity Waves/Walls)
          const hasS8Wave = (isS8 || isS9) && typeof GU !== "undefined" && GU.hz && GU.hz.some(h => h.type === "wave" && !h.cut && h.s8Wave);
          if (useRibbon && (fx.slashHits.length > 0 || hasS8Wave || fx.vfxQuads.some(q => !q.flat))) {
            bindVfxBase(vp);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            if (hasS8Wave) {
              for (const hw8 of GU.hz) {
                if (hw8.type !== "wave" || hw8.cut || !hw8.s8Wave) continue;
                const isTall = hw8.s8Wave === "tall";
                const depth3 = Math.max(1.2, (hw8.depth || 170) / PPU) * (isTall ? 1.55 : 1.35);
                const h3 = isTall ? 7.6 : 1.28;
                const xLead = to3DX(hw8.x);
                const xTail = to3DX(hw8.x - hw8.dir * depth3 * PPU);
                const xL = Math.min(xLead, xTail), xR = Math.max(xLead, xTail);
                gl.uniform1f(uVfx.uKind, 4.0);
                gl.uniform1f(uVfx.uAge, 0.5);
                gl.uniform4f(uVfx.uParam, hw8.dir > 0 ? 1.0 : -1.0, isTall ? 1.0 : 0.0, 0.0, 3.0);
                if (isTall) {
                  gl.uniform4f(uVfx.uColA, 0.72, 0.28, 1.0, 0.94);
                  gl.uniform4f(uVfx.uColB, 1.0, 0.90, 0.56, 1.35);
                  gl.uniform4f(uVfx.uInk, 0.20, 0.04, 0.34, 0.88);
                } else {
                  gl.uniform4f(uVfx.uColA, 0.88, 0.64, 1.0, 0.95);
                  gl.uniform4f(uVfx.uColB, 1.0, 0.96, 0.68, 1.38);
                  gl.uniform4f(uVfx.uInk, 0.32, 0.10, 0.44, 0.84);
                }
                drawQuad(xL, 0.02, 0.068, xR, 0.02, 0.068, xL, 0.02 + h3, 0.068, xR, 0.02 + h3, 0.068, 0, 0, 1, 1);
              }
            }
            for (const q of fx.vfxQuads) {
              if (q.flat) continue;
              const tq = clamp(q.age / Math.max(0.01, q.dur), 0, 1);
              gl.uniform1f(uVfx.uKind, q.kind);
              gl.uniform1f(uVfx.uAge, tq);
              gl.uniform4f(uVfx.uParam, q.seed || 0, 0, 0, q.sub || 0);
              gl.uniform4f(uVfx.uColA, q.colA[0], q.colA[1], q.colA[2], q.colA[3]);
              gl.uniform4f(uVfx.uColB, q.colB[0], q.colB[1], q.colB[2], q.colB[3]);
              gl.uniform4f(uVfx.uInk, q.ink[0], q.ink[1], q.ink[2], q.ink[3]);
              drawQuad(q.x - q.w * 0.5, q.y, q.z, q.x + q.w * 0.5, q.y, q.z, q.x - q.w * 0.5, q.y + q.h, q.z, q.x + q.w * 0.5, q.y + q.h, q.z, 0, 0, 1, 1);
            }
            for (const sh of fx.slashHits) {
              const tsh = clamp(sh.age / Math.max(0.01, sh.dur), 0, 1);
              const hs = sh.size * 0.5;
              gl.uniform1f(uVfx.uKind, 2.0);
              gl.uniform1f(uVfx.uAge, tsh);
              gl.uniform4f(uVfx.uParam, sh.angle, sh.seed || 0, 0, 0);
              gl.uniform4f(uVfx.uColA, sh.colA[0], sh.colA[1], sh.colA[2], sh.colA[3]);
              gl.uniform4f(uVfx.uColB, sh.colB[0], sh.colB[1], sh.colB[2], sh.colB[3]);
              gl.uniform4f(uVfx.uInk, sh.ink[0], sh.ink[1], sh.ink[2], sh.ink[3]);
              drawQuad(sh.x - hs, sh.y - hs, sh.z, sh.x + hs, sh.y - hs, sh.z, sh.x - hs, sh.y + hs, sh.z, sh.x + hs, sh.y + hs, sh.z, 0, 0, 1, 1);
            }
          }

          // 14b) Low Front Mist for Stage 2 (cloud-sea), Stage 3 (bamboo mist), Stage 4 (sword haze) & Stage 5 (dusk ash drift)
          if (s2Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.85);
            gl.uniform1f(uMist.uSeed, 7.1);
            gl.uniform1f(uMist.uAlpha, 0.36 * s2Mix);
            gl.uniform3f(uMist.uColor, lerp(0.88, 0.28, mTint) * ambMul, lerp(0.92, 0.26, mTint) * ambMul, lerp(0.98, 0.50, mTint) * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 18, -1.9, 2.85, tgt[0] + 18, -1.9, 2.85, tgt[0] - 18, 0.42, 2.85, tgt[0] + 18, 0.42, 2.85, 0, 0, 1, 1);
          }
          if (s3Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.80);
            gl.uniform1f(uMist.uSeed, 9.3);
            gl.uniform1f(uMist.uAlpha, 0.26 * s3Mix);
            gl.uniform3f(uMist.uColor, lerp(0.86, 0.24, s3Dim) * ambMul, lerp(0.93, 0.30, s3Dim) * ambMul, lerp(0.94, 0.44, s3Dim) * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 18, -1.9, 2.85, tgt[0] + 18, -1.9, 2.85, tgt[0] - 18, 0.42, 2.85, tgt[0] + 18, 0.42, 2.85, 0, 0, 1, 1);
          }
          if (s4Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.72);
            gl.uniform1f(uMist.uSeed, 11.7);
            gl.uniform1f(uMist.uAlpha, 0.26 * s4Mix);
            gl.uniform3f(uMist.uColor, lerp(0.72, 0.18, s4Dim) * ambMul, lerp(0.80, 0.24, s4Dim) * ambMul, lerp(0.85, 0.36, s4Dim) * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 22, -1.9, 2.85, tgt[0] + 22, -1.9, 2.85, tgt[0] - 22, 0.44, 2.85, tgt[0] + 22, 0.44, 2.85, 0, 0, 1, 1);
          }
          if (s5Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.88);
            gl.uniform1f(uMist.uSeed, 14.3);
            gl.uniform1f(uMist.uAlpha, 0.24 * s5Mix);
            const lmR = lerp(lerp(0.82, 0.40, s5Crimson), 0.30, s5Purple);
            const lmG = lerp(lerp(0.58, 0.12, s5Crimson), 0.14, s5Purple);
            const lmB = lerp(lerp(0.52, 0.16, s5Crimson), 0.40, s5Purple);
            gl.uniform3f(uMist.uColor, lmR * ambMul, lmG * ambMul, lmB * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 22, -1.9, 2.85, tgt[0] + 22, -1.9, 2.85, tgt[0] - 22, 0.42, 2.85, tgt[0] + 22, 0.42, 2.85, 0, 0, 1, 1);
          }
          if (s6Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.82);
            gl.uniform1f(uMist.uSeed, 19.1);
            gl.uniform1f(uMist.uAlpha, 0.25 * s6Mix);
            gl.uniform3f(uMist.uColor, lerp(0.32, 0.50, s6BloodMix) * ambMul, lerp(0.24, 0.14, s6BloodMix) * ambMul, lerp(0.42, 0.24, s6BloodMix) * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 22, -1.9, 2.85, tgt[0] + 22, -1.9, 2.85, tgt[0] - 22, 0.40, 2.85, tgt[0] + 22, 0.40, 2.85, 0, 0, 1, 1);
          }
          if (s7Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.78);
            gl.uniform1f(uMist.uSeed, 23.7);
            gl.uniform1f(uMist.uAlpha, lerp(0.28, 0.34, s7XwMix) * s7Mix);
            gl.uniform3f(uMist.uColor, lerp(0.84, 0.24, s7XwMix) * ambMul, lerp(0.82, 0.48, s7XwMix) * ambMul, lerp(0.76, 0.56, s7XwMix) * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 26, -1.9, 2.85, tgt[0] + 26, -1.9, 2.85, tgt[0] - 26, 0.46, 2.85, tgt[0] + 26, 0.46, 2.85, 0, 0, 1, 1);
          }

          // 15) Foreground Corner Silhouettes (S1 pines / S2 railing + shards / S3 bamboo shoots + rocks / S4 stone swords / S5 wasteland fg / S7 heavenly ruins)
          if (tFg && s1Vis > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg.tex);
            gl.uniform1f(uWorld.uAlpha, 0.96 * s1Vis);
            gl.uniform4f(uWorld.uTint, 0.04, 0.06, 0.11, 0.25);
            gl.uniform3f(uWorld.uAmbient, 0.68 * ambMul, 0.74 * ambMul, 0.86 * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(8.4, 8.2, b25);
            const fh = fw * 2.0 * (720 / 1280);
            const fy0 = lerp(-2.28, -2.18, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (tFg2 && s2Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg2.tex);
            gl.uniform1f(uWorld.uAlpha, 0.94 * s2Mix);
            gl.uniform4f(uWorld.uTint, 0.18, 0.20, 0.30, 0.16);
            gl.uniform3f(uWorld.uAmbient, lerp(0.82, 0.56, mTint) * ambMul, lerp(0.85, 0.56, mTint) * ambMul, lerp(0.94, 0.82, mTint) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(9.2, 9.0, b25);
            const fh = fw * 2.0 * (639 / 2576);
            const fy0 = lerp(-2.35, -2.25, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (tFg3 && s3Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg3.tex);
            gl.uniform1f(uWorld.uAlpha, 0.94 * s3Mix);
            gl.uniform4f(uWorld.uTint, 0.12, 0.20, 0.18, 0.16);
            gl.uniform3f(uWorld.uAmbient, lerp(0.84, 0.54, s3Dim) * ambMul, lerp(0.88, 0.58, s3Dim) * ambMul, lerp(0.86, 0.68, s3Dim) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(9.2, 9.0, b25);
            const fh = fw * 2.0 * (639 / 2576);
            const fy0 = lerp(-2.35, -2.25, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (tFg4 && s4Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg4.tex);
            gl.uniform1f(uWorld.uAlpha, 0.92 * s4Mix);
            gl.uniform4f(uWorld.uTint, 0.14, 0.20, 0.26, 0.18);
            gl.uniform3f(uWorld.uAmbient, lerp(0.56, 0.34, s4Dim) * ambMul, lerp(0.62, 0.38, s4Dim) * ambMul, lerp(0.70, 0.50, s4Dim) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(11.0, 10.8, b25);
            const fh = fw * 2.0 * (515 / 2576);
            const fy0 = lerp(-2.65, -2.55, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (tFg5 && s5Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg5.tex);
            gl.uniform1f(uWorld.uAlpha, 0.92 * s5Mix);
            gl.uniform4f(uWorld.uTint, 0.18, 0.10, 0.12, 0.22);
            const fgR = lerp(lerp(0.74, 0.44, s5Crimson), 0.36, s5Purple);
            const fgG = lerp(lerp(0.60, 0.18, s5Crimson), 0.20, s5Purple);
            const fgB = lerp(lerp(0.56, 0.20, s5Crimson), 0.40, s5Purple);
            gl.uniform3f(uWorld.uAmbient, fgR * ambMul, fgG * ambMul, fgB * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(9.4, 9.2, b25);
            const fh = fw * 2.0 * (639 / 2576);
            const fy0 = lerp(-2.35, -2.25, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (tFg6 && s6Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg6.tex);
            gl.uniform1f(uWorld.uAlpha, 0.90 * s6Mix);
            gl.uniform4f(uWorld.uTint, 0.12, 0.06, 0.14, 0.20);
            gl.uniform3f(uWorld.uAmbient, lerp(0.66, 0.72, s6BloodMix) * ambMul, lerp(0.58, 0.42, s6BloodMix) * ambMul, lerp(0.72, 0.50, s6BloodMix) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(9.4, 9.2, b25);
            const fh = fw * 2.0 * (400 / 1600);
            const fy0 = lerp(-2.35, -2.25, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (tFg7 && s7Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg7.tex);
            gl.uniform1f(uWorld.uAlpha, 0.88 * s7Mix);
            gl.uniform4f(uWorld.uTint, lerp(0.30, 0.12, s7XwMix), lerp(0.28, 0.22, s7XwMix), lerp(0.26, 0.28, s7XwMix), 0.12);
            gl.uniform3f(uWorld.uAmbient, lerp(0.86, 0.58, s7XwMix) * ambMul, lerp(0.86, 0.68, s7XwMix) * ambMul, lerp(0.90, 0.74, s7XwMix) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(10.6, 10.2, b25) / Math.max(0.68, effZoom);
            const fh = fw * 2.0 * (400 / 1600);
            const fy0 = lerp(-2.35, -2.25, b25) - Math.max(0, 0.92 - effZoom) * 2.6;
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (s8Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.82);
            gl.uniform1f(uMist.uSeed, 29.3);
            gl.uniform1f(uMist.uAlpha, lerp(lerp(0.26, 0.34, s8D), 0.36, s8T) * s8Mix);
            const fm8R = lerp(lerp(0.42, 0.54, s8D), 0.52, s8T);
            const fm8G = lerp(lerp(0.48, 0.16, s8D), 0.32, s8T);
            const fm8B = lerp(lerp(0.68, 0.36, s8D), 0.68, s8T);
            gl.uniform3f(uMist.uColor, fm8R * ambMul, fm8G * ambMul, fm8B * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 26, -1.9, 2.85, tgt[0] + 26, -1.9, 2.85, tgt[0] - 26, 0.44, 2.85, tgt[0] + 26, 0.44, 2.85, 0, 0, 1, 1);
          }
          if (tFg8 && s8Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg8.tex);
            gl.uniform1f(uWorld.uAlpha, 0.90 * s8Mix);
            gl.uniform4f(uWorld.uTint, lerp(lerp(0.14, 0.28, s8D), 0.22, s8T), lerp(lerp(0.18, 0.08, s8D), 0.14, s8T), lerp(lerp(0.28, 0.22, s8D), 0.32, s8T), 0.16);
            gl.uniform3f(uWorld.uAmbient, lerp(lerp(0.76, 0.68, s8D), 0.78, s8T) * ambMul, lerp(lerp(0.80, 0.48, s8D), 0.66, s8T) * ambMul, lerp(lerp(0.90, 0.64, s8D), 0.88, s8T) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(9.2, 9.0, b25);
            const fh = fw * 2.0 * (720 / 1280);
            const fy0 = lerp(-2.32, -2.22, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }
          if (s9Mix > 0.01) {
            gl.useProgram(pMist);
            gl.uniformMatrix4fv(uMist.uVP, false, vp);
            gl.uniform1f(uMist.uTime, fx.time * 0.72);
            gl.uniform1f(uMist.uSeed, 37.9);
            gl.uniform1f(uMist.uAlpha, lerp(0.24, 0.34, s9P2) * s9Mix);
            const fm9R = lerp(0.32, 0.56, s9P2);
            const fm9G = lerp(0.42, 0.14, s9P2);
            const fm9B = lerp(0.58, 0.22, s9P2);
            gl.uniform3f(uMist.uColor, fm9R * ambMul, fm9G * ambMul, fm9B * ambMul);
            setWorldLights(uMist, lastLightPos, lastLightCol);
            setMistInteractive();
            useAttribs([aMist.aPos, aMist.aUv]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
            gl.vertexAttribPointer(aMist.aPos, 3, gl.FLOAT, false, 20, 0);
            gl.vertexAttribPointer(aMist.aUv, 2, gl.FLOAT, false, 20, 12);
            drawQuad(tgt[0] - 26, -1.9, 2.85, tgt[0] + 26, -1.9, 2.85, tgt[0] - 26, 0.36, 2.85, tgt[0] + 26, 0.36, 2.85, 0, 0, 1, 1);
          }
          if (tFg9 && s9Mix > 0.001) {
            bindWorldBase(vp);
            gl.bindTexture(gl.TEXTURE_2D, tFg9.tex);
            gl.uniform1f(uWorld.uAlpha, 0.92 * s9Mix);
            gl.uniform4f(uWorld.uTint, lerp(0.10, 0.28, s9P2), lerp(0.14, 0.06, s9P2), lerp(0.22, 0.10, s9P2), 0.18);
            gl.uniform3f(uWorld.uAmbient, lerp(0.76, 0.72, s9P2) * ambMul, lerp(0.82, 0.42, s9P2) * ambMul, lerp(0.92, 0.48, s9P2) * ambMul);
            const fz = lerp(0.35, 2.65, b25);
            const fgX = tgt[0] - clamp(tgt[0] * 0.08, -1.2, 1.2);
            const fw = lerp(9.2, 9.0, b25);
            const fh = fw * 2.0 * (720 / 1280);
            const fy0 = lerp(-2.32, -2.22, b25);
            drawQuad(fgX - fw, fy0, fz, fgX + fw, fy0, fz, fgX - fw, fy0 + fh, fz, fgX + fw, fy0 + fh, fz, 0, 0, 1, 1);
          }

          // ---- Pass 2: Fullscreen Post-Processing ----
          let redPulse = 0;
          if (typeof Ult !== "undefined" && Ult.waves) {
            for (const wv of Ult.waves) {
              if (!wv.big) continue;
              const d = (Player.x - wv.x) * wv.dir;
              const near = d > 0 ? Math.max(0, 1 - d / 900) : Math.max(0, 1 + d / 500);
              redPulse = Math.max(redPulse, near * 0.45);
            }
          }

          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, w, h);
          gl.disable(gl.BLEND);
          gl.useProgram(pPost);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, fboTex);
          gl.uniform1i(uPost.uScene, 0);
          gl.uniform2f(uPost.uTexel, 1 / w, 1 / h);
          gl.uniform1f(uPost.uAspect, aspect);
          const fp = m4.projPt(vp, fx.focusW[0], fx.focusW[1], fx.focusW[2]);
          gl.uniform2f(uPost.uFocusUV, clamp(fp[0], 0.1, 0.9), clamp(fp[1], 0.1, 0.9));
          gl.uniform1f(uPost.uEnableShock, useShock ? 1.0 : 0.0);
          gl.uniform1f(uPost.uEnableImpact, useImpact ? 1.0 : 0.0);
          gl.uniform1f(uPost.uEnableDof, useDof ? 1.0 : 0.0);
          gl.uniform1f(uPost.uBlend25d, b25);
          for (let i = 0; i < 2; i++) {
            const s = fx.shocks[i];
            const loc = i === 0 ? uPost.uShock0 : uPost.uShock1;
            if (s) {
              const sp = m4.projPt(vp, s.wx, s.wy, s.wz);
              gl.uniform4f(loc, sp[0], sp[1], s.r, s.strength * clamp(s.life / s.maxLife, 0, 1));
            } else {
              gl.uniform4f(loc, 0.5, 0.5, 0, 0);
            }
          }
          gl.uniform1f(uPost.uChroma, useImpact ? fx.chroma : 0.0);
          gl.uniform1f(uPost.uZoomBlur, useImpact ? fx.zoomBlur : 0.0);
          const imp = (useImpact && fx.impactT > 0) ? clamp(fx.impactT / fx.impactMax, 0, 1) * 0.94 : 0.0;
          gl.uniform1f(uPost.uImpact, imp);
          gl.uniform1f(uPost.uImpactInv, fx.impactInv);
          gl.uniform1f(uPost.uFlashWhite, Math.min(0.42, Math.max(fx.flashWhite, (Game.flashWhiteOverlay || 0) * 0.36)));
          gl.uniform1f(uPost.uRedPulse, redPulse);
          gl.uniform1f(uPost.uVignette, lerp(0.42, 0.22, dayMix) + darkAmt * 0.56);
          gl.uniform1f(uPost.uTheme, dayMix);

          gl.bindBuffer(gl.ARRAY_BUFFER, postVbo);
          useAttribs([aPost.aPos]);
          gl.vertexAttribPointer(aPost.aPos, 2, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.bindTexture(gl.TEXTURE_2D, null);

          // ---- Post-Screen Additive Calligraphy (crisp above DoF, zero black boxes) ----
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
          const scrVP = new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, 1, 0, -1, -1, 0, 1]);
          gl.useProgram(pWorld);
          gl.uniformMatrix4fv(uWorld.uVP, false, scrVP);
          gl.uniform1i(uWorld.uTex, 0);
          gl.uniform1f(uWorld.uMirrorX, 0.0);
          gl.uniform1f(uWorld.uUvScaleX, 1.0);
          gl.uniform1f(uWorld.uUvScaleY, 1.0);
          gl.uniform1f(uWorld.uUvOffX, 0.0);
          gl.uniform1f(uWorld.uFlipX, 1.0);
          gl.uniform1f(uWorld.uFlash, 0.0);
          gl.uniform4f(uWorld.uTint, 0, 0, 0, 0);
          gl.uniform1f(uWorld.uIsShadow, 0.0);
          gl.uniform1f(uWorld.uIsReflect, 0.0);
          gl.uniform1f(uWorld.uIsFloor, 0.0);
          gl.uniform1f(uWorld.uLightOn, 0.0);
          gl.uniform1f(uWorld.uFogAmt, 0.0);
          gl.uniform1f(uWorld.uAddFx, 1.0);
          gl.uniform1f(uWorld.uHueShift, 0.0);
          gl.uniform1f(uWorld.uCharShade, 0.0);
          gl.uniform1f(uWorld.uTheme, 0.0);
          gl.uniform1f(uWorld.uS3, 0.0);
          gl.uniform1f(uWorld.uS4, 0.0);
          gl.uniform1f(uWorld.uS5, 0.0);
          gl.uniform1f(uWorld.uS6, 0.0);
          gl.uniform1f(uWorld.uS7, 0.0);
          gl.uniform4f(uWorld.uHole, 0.0, 0.0, 0.0, 0.0);
          gl.uniform1f(uWorld.uClipY, -999.0);
          gl.uniform1f(uWorld.uTime, fx.time);
          gl.uniform3f(uWorld.uAmbient, 1, 1, 1);
          useAttribs([aWorld.aPos, aWorld.aUv]);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
          gl.vertexAttribPointer(aWorld.aPos, 3, gl.FLOAT, false, 20, 0);
          gl.vertexAttribPointer(aWorld.aUv, 2, gl.FLOAT, false, 20, 12);

          drawPostCalligraphy(w, h);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }

        function drawXtzOrb3D(o, z) {
          const D = Game.dir && Game.dir.kind === "assist" ? Game.dir : null;
          const on = Player.assistAvailable || !!D, now = performance.now();
          const comet = !!(D && D.phase === "dash" && fxReady("xtz"));
          const size = (D ? 96 : 64) * (o.z < 0 ? 0.85 : 1);
          if (comet) {
            const A = fxSheet("xtz"), col = Math.floor(D.tp * 18) % 3;
            const ang = Math.atan2(Boss.y - 110 - o.y, Boss.x - o.x), cz = 170;
            const m = a2d.rot(a2d.trans(a2d.id(), o.x, o.y), ang);
            drawSprite2DIn3D(A.img, col * 256, 512, 256, 256, m, -cz * 0.78, -cz / 2, cz, cz, z, { add: true, alpha: 1 });
          } else if (fxReady("xtz")) {
            const A = fxSheet("xtz"), col = Math.floor(now / 120) % 4;
            drawSprite2DIn3D(A.img, col * 256, (on ? 0 : 1) * 256, 256, 256, a2d.trans(a2d.id(), o.x, o.y), -size / 2, -size / 2, size, size, z, { add: true, alpha: o.z < 0 ? 0.7 : 1 });
          }
          if (D && D.star && fxReady("xtz_star")) {
            const S = D.star, sz = 60 * S.s, I = fxSheet("xtz_star").img;
            const m = a2d.rot(a2d.trans(a2d.id(), o.x, o.y), S.a);
            drawSprite2DIn3D(I, 0, 0, I.naturalWidth, I.naturalHeight, m, -sz / 2, -sz / 2, sz, sz, z + 0.002, { add: true, alpha: S.alpha });
          }
        }

        function drawScreenImg(img, cx, cy, dw, dh, alpha) {
          const rec = getTex(img, false);
          if (!rec || alpha < 0.01) return;
          gl.bindTexture(gl.TEXTURE_2D, rec.tex);
          gl.uniform1f(uWorld.uAlpha, clamp(alpha, 0, 1));
          const x0 = cx - dw * 0.5, x1 = cx + dw * 0.5;
          const yBot = (ctxH - (cy + dh * 0.5)), yTop = (ctxH - (cy - dh * 0.5));
          drawQuad(x0, yBot, 0, x1, yBot, 0, x0, yTop, 0, x1, yTop, 0, 0, 0, 1, 1);
        }
        let ctxH = 720;
        function drawPostCalligraphy(w, h) {
          ctxH = h;
          const nc = Game.nameCard;
          if (nc && nc.img && nc.img.complete && nc.img.naturalWidth) {
            if (nc.slide) {
              const ms = Game.dir ? (Game.dir.t - nc.d0) * 1000 : performance.now() - nc.t0;
              if (ms <= nc.tin + nc.hold + nc.tout) {
                const iw = Math.min(w * 0.56, h * 1.6), ih = iw * nc.img.height / nc.img.width, cy = h * 0.5;
                const off = w / 2 + iw * 0.75;
                let px, mv = 0;
                if (ms < nc.tin) { const k = ms / nc.tin; px = w / 2 - off * Math.pow(1 - k, 3); mv = 1 - k; }
                else if (ms < nc.tin + nc.hold) px = w / 2 + ((ms - nc.tin) / nc.hold - 0.5) * 16;
                else { const k = (ms - nc.tin - nc.hold) / nc.tout; px = w / 2 + off * k * k * k; mv = k; }
                if (mv > 0.05) {
                  for (let i = 3; i >= 1; i--) drawScreenImg(nc.img, px - Math.sign(mv) * mv * i * 38, cy, iw, ih, 0.22 / i);
                }
                drawScreenImg(nc.img, px, cy, iw, ih, 1.0);
              }
            } else {
              const e = performance.now() - nc.t0;
              if (e <= nc.dur) {
                const a = Math.min(Math.min(1, e / 200), Math.min(1, (nc.dur - e) / 600));
                let pop = 1 + 0.12 * Math.pow(1 - Math.min(1, e / 260), 2), sx = 0, sy = 0, a2 = a;
                if (nc.slam) {
                  pop = e < 140 ? 2.6 - 1.6 * (e / 140) * (e / 140) : 1 + 0.09 * Math.sin((e - 140) / 80) * Math.exp(-(e - 140) / 170);
                  const sh = Math.max(0, 1 - e / 320) * 16; sx = (Math.random() - 0.5) * sh; sy = (Math.random() - 0.5) * sh;
                  a2 = Math.min(a, Math.min(1, e / 50));
                }
                const iw = Math.min(w * 0.5, h * 1.5) * pop, ih = iw * nc.img.height / nc.img.width;
                drawScreenImg(nc.img, w * 0.5 + sx, h * 0.25 + sy, iw, ih, a2);
              }
            }
          }
          if (Game.executionBannerTimer > 0) {
            const kill = !!Game.executionBannerKill;
            const T = fxSheet(kill ? "exec_t1" : "exec_t2");
            if (T.ok) {
              const dur = Game.executionBannerDur || 2.0, rem = Game.executionBannerTimer, t = dur - rem;
              const fo = Math.min(1, rem / 0.4);
              const IM = T.img;
              const w1 = kill ? Math.min(w * 0.36, h * 0.7) : Math.min(w * 0.5, h * 0.9);
              const h1 = w1 * IM.height / IM.width;
              const a1 = Math.min(1, t / 0.1) * fo;
              const sc = 1 + 0.45 * Math.max(0, 1 - t / 0.16) + 0.04 * (t / dur);
              drawScreenImg(IM, w * 0.5, h * (kill ? 0.36 : 0.38), w1 * sc, h1 * sc, a1);
            }
          }
        }

        // ---- 2D Projection & Pure Vector/Text Overlays ----
        function project(wx, wy, wz) {
          if (!lastVP) return { x: 0, y: 0, scale: 1 };
          const p = m4.projPt(lastVP, to3DX(wx), to3DY(wy), wz || 0);
          const dScale = (lastCanvasH * 0.5) / (lastHalfVisH * PPU);
          return { x: p[0] * lastCanvasW, y: (1 - p[1]) * lastCanvasH, scale: Math.max(0.4, dScale) };
        }

        function draw2DOverlays(c, w, h) {
          const inBattle = Game.mode === "battle";
          if (Game.mode === "hub" && Game.hubNpcNear && !(typeof DLG !== "undefined" && DLG.active)) {
            const pc = project(HUB_NPC_X, Config.groundY - 252, 0.08);
            c.save();
            c.font = `700 ${Math.round(15 * pc.scale)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
            c.textAlign = "center";
            c.fillStyle = "rgba(226,232,255,0.92)";
            c.shadowColor = "rgba(0,0,0,0.85)";
            c.shadowBlur = 8;
            c.fillText("師妹", pc.x, pc.y);
            c.restore();
          }
          const st = Stages[Boss.stageId];
          const mv = st && st.moves && st.moves[Boss.moveType];

          // 0) Hazard zone warnings & floor boundary outlines
          if (inBattle && Game.hazardZones && Game.hazardZones.length) {
            for (const hz of Game.hazardZones) {
              if (hz.noDraw) continue;
              const isWarn = hz.warningTimer > 0;
              const zA = st && st.zoneArt && st.zoneArt[hz.type];
              const pL = project(hz.x - hz.w * 0.5, hz.y, 0.05);
              const pR = project(hz.x + hz.w * 0.5, hz.y, 0.05);
              const pT = project(hz.x, hz.y - hz.h - 24, 0.05);
              c.save();
              c.strokeStyle = hz.type === "wind" ? (isWarn ? "rgba(103,232,249,0.9)" : "rgba(45,212,191,0.55)") : (hz.type === "ice" ? "rgba(125,211,252,0.75)" : "rgba(248,113,113,0.75)");
              c.lineWidth = isWarn ? 2.5 : 1.5;
              if (isWarn) c.setLineDash([8, 6]);
              c.beginPath(); c.moveTo(pL.x, pL.y); c.lineTo(pR.x, pR.y); c.stroke();
              c.setLineDash([]);
              if (isWarn && !(zA && zA[2] === "flat")) {
                c.font = `700 ${Math.round(14 * pT.scale)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
                c.fillStyle = "#fde047";
                c.textAlign = "center";
                c.shadowColor = "rgba(0,0,0,0.85)";
                c.shadowBlur = 6;
                c.fillText("⚠️ 煞氣即將爆發！", pT.x, pT.y);
              }
              c.restore();
            }
          }

          // 0b) Stage 3+ GU.hz ground telegraphs, pillar strips, and post-hit flashes
          if (inBattle && !Game.bossDeath && typeof GU !== "undefined" && GU.hz && GU.hz.length) {
            const G3 = Config.groundY;
            for (const h of GU.hz) {
              if (h.noDraw || h.type !== "strike") continue;
              const col = h.kind === "parry" ? "253, 224, 71" : "248, 113, 113";
              const hw = (h.w || 160) * 0.5;
              c.save();
              if (!h.done) {
                const pr = clamp(h.t / Math.max(0.01, h.delay), 0, 1);
                if (h.shape === "low") {
                  const p0 = project(h.x - hw, G3 - 34, 0.05), p1 = project(h.x + hw, G3, 0.05);
                  c.fillStyle = `rgba(${col}, ${0.12 + 0.25 * pr})`;
                  c.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
                  c.strokeStyle = `rgba(${col}, 0.9)`; c.lineWidth = 2.5;
                  c.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
                } else {
                  const pc = project(h.x, G3 + 2, 0.05);
                  const rx = hw * pc.scale, ry = 16 * pc.scale;
                  c.strokeStyle = `rgba(${col}, 0.9)`; c.lineWidth = 3;
                  c.beginPath(); c.ellipse(pc.x, pc.y, rx, ry, 0, 0, Math.PI * 2); c.stroke();
                  c.fillStyle = `rgba(${col}, ${0.15 + 0.3 * pr})`;
                  c.beginPath(); c.ellipse(pc.x, pc.y, rx * pr, ry * pr, 0, 0, Math.PI * 2); c.fill();
                  if (h.shape === "pillar" && !(h.art && fxReady(h.art[0])) && !h.s8Thunder && !h.s8DemonPillar && !h.s9Pillar) {
                    const pW = hw * 0.8 * pc.scale;
                    c.fillStyle = `rgba(${col}, ${0.05 + 0.09 * pr})`;
                    c.fillRect(pc.x - pW, 0, pW * 2, pc.y);
                  }
                }
              } else {
                const a = clamp(1 - (h.ft || 0) / 0.3, 0, 1);
                if (a > 0.01) {
                  c.globalCompositeOperation = "lighter";
                  if (h.shape === "low") {
                    if (!h.s9Low) {
                      const p0 = project(h.x - hw, G3 - 46, 0.05), p1 = project(h.x + hw, G3, 0.05);
                      c.fillStyle = `rgba(${col}, ${0.85 * a})`;
                      c.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
                    }
                  } else if (h.shape === "cross") {
                    if (!h.ghost8 && !h.ghost9) {
                      const pA = project(h.x + (h.side || 1) * 280, G3 - 150, 0.06);
                      const pB = project(h.x - (h.side || 1) * 200, G3 - 60, 0.06);
                      c.strokeStyle = `rgba(255, 255, 255, ${a})`; c.lineWidth = 10 * a + 2;
                      c.shadowColor = `rgb(${col})`; c.shadowBlur = 20;
                      c.beginPath(); c.moveTo(pA.x, pA.y); c.lineTo(pB.x, pB.y); c.stroke();
                    }
                  } else if (!(h.art && fxReady(h.art[0])) && !h.s8Thunder && !h.s8DemonPillar && !h.s9Pillar) {
                    const pL = project(h.x - hw, G3 + 6, 0.05), pR = project(h.x + hw, G3 + 6, 0.05);
                    const gr = c.createLinearGradient(pL.x, 0, pR.x, 0);
                    gr.addColorStop(0, `rgba(${col}, 0)`);
                    gr.addColorStop(0.5, `rgba(255, 255, 255, ${0.9 * a})`);
                    gr.addColorStop(1, `rgba(${col}, 0)`);
                    c.fillStyle = gr;
                    c.fillRect(pL.x, 0, pR.x - pL.x, pL.y);
                  }
                }
              }
              c.restore();
            }
          }

          // 0c) Stage 5 g_s5b early pulsing red warning ring (before final 0.35s standard cue countdown)
          if (inBattle && (Boss.stageId === 5 || Boss.stageId === 9) && Boss._ult && Boss._ult.kind === "g_s5b" && Boss._ult.wh && typeof GU !== "undefined") {
            const w5 = Boss._ult.wh;
            if (!w5.done && GU.hz.includes(w5) && w5.delay - w5.t > 0.35) {
              const pu = 0.5 + 0.5 * Math.sin(performance.now() / 90);
              const pc = project(Player.x, Player.y - 70, 0.06);
              c.save();
              c.strokeStyle = `rgba(248, 113, 113, ${0.55 + 0.35 * pu})`;
              c.lineWidth = 5;
              c.shadowColor = "#ef4444";
              c.shadowBlur = 14;
              c.beginPath();
              c.arc(pc.x, pc.y, (78 + 6 * pu) * pc.scale, 0, Math.PI * 2);
              c.stroke();
              c.restore();
            }
          }

          // 0d) Stage 6 Moonlight Tether, Meiyue HUD + 3-Hit Break Pips, Boss Moon Shield & g_s6 Charge HUD
          if (inBattle && Boss.stageId === 6 && Game.partner && Game.partner.alpha > 0.05) {
            const p6 = Game.partner, d6 = Stages[6] && Stages[6].partner, now6 = performance.now();
            const G6 = Config.groundY;
            const fy6 = (p6._glDraw && p6._glDraw.y != null) ? p6._glDraw.y : (G6 - 18 - Math.sin((p6.bob || 0) * 2.2) * 8 + (p6.state === "stun" ? 18 : 0));
            // Blood blast radial flash
            const U6 = Boss._ult && Boss._ult.kind === "g_s6" ? Boss._ult : null;
            if (U6 && U6.blastT > 0) {
              c.save();
              const bg6 = c.createRadialGradient(w * 0.5, h * 0.5, h * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
              bg6.addColorStop(0, `rgba(220, 38, 38, ${Math.min(0.42, U6.blastT * 0.9)})`);
              bg6.addColorStop(1, `rgba(127, 29, 29, ${Math.min(0.72, U6.blastT * 1.4)})`);
              c.fillStyle = bg6; c.fillRect(0, 0, w, h);
              c.restore();
            }
            // Crimson Blood Puppet-Threads & Snap Recoil (Boss controlling Meiyue)
            const puppetOn = Boss.hp > 0 && !Game.bossDeath && !Boss._introHide &&
              p6.state !== "stun" && p6.state !== "blink" && p6.state !== "freed" && p6.state !== "depart" && p6.state !== "gone";
            const bAnchors = [
              [Boss.x + Boss.facing * 62, Boss.y - 198],
              [Boss.x + Boss.facing * 22, Boss.y - 228],
              [Boss.x - Boss.facing * 22, Boss.y - 182]
            ];
            const mAnchors = [
              [p6.x - 26, fy6 - 130],
              [p6.x, fy6 - 188],
              [p6.x + 28, fy6 - 138]
            ];
            if (puppetOn) {
              const taut = (p6.state === "chant" || p6.state === "ultchant" || p6.state === "petal") ? 1 : 0;
              const pulse = 0.78 + 0.22 * Math.sin(now6 / (taut ? 90 : 180));
              c.save();
              c.lineCap = "round";
              for (let ti = 0; ti < 3; ti++) {
                const pa = project(bAnchors[ti][0], bAnchors[ti][1], 0.045);
                const pb = project(mAnchors[ti][0], mAnchors[ti][1], 0.045);
                const droop = (taut ? 24 : 58) + ti * 14 + Math.sin(now6 / 260 + ti * 2.1) * (taut ? 4 : 9);
                const mx = (pa.x + pb.x) * 0.5;
                const my = (pa.y + pb.y) * 0.5 + droop * pb.scale;
                c.strokeStyle = `rgba(185, 28, 28, ${(taut ? 0.52 : 0.38) * pulse * p6.alpha})`;
                c.lineWidth = (taut ? 4.4 : 3.4) * pb.scale;
                c.beginPath(); c.moveTo(pa.x, pa.y); c.quadraticCurveTo(mx, my, pb.x, pb.y); c.stroke();
                c.strokeStyle = `rgba(252, 128, 128, ${(taut ? 0.92 : 0.78) * pulse * p6.alpha})`;
                c.lineWidth = (taut ? 1.8 : 1.35) * pb.scale;
                c.beginPath(); c.moveTo(pa.x, pa.y); c.quadraticCurveTo(mx, my, pb.x, pb.y); c.stroke();
                c.fillStyle = `rgba(239, 68, 68, ${0.88 * p6.alpha})`;
                c.beginPath(); c.arc(pb.x, pb.y, 3.0 * pb.scale, 0, Math.PI * 2); c.fill();
              }
              c.restore();
            } else if ((p6.snapT || 0) > 0) {
              const k = clamp(p6.snapT / 0.75, 0, 1);
              c.save();
              c.lineCap = "round";
              for (let ti = 0; ti < 3; ti++) {
                const pa = project(bAnchors[ti][0], bAnchors[ti][1], 0.045);
                const pb = project(mAnchors[ti][0], mAnchors[ti][1], 0.045);
                const mx = (pa.x + pb.x) * 0.5, my = (pa.y + pb.y) * 0.5 + (1 - k) * 75 * pb.scale;
                const bx2 = lerp(pa.x, mx, k * 0.65), by2 = lerp(pa.y, my, k * 0.65);
                const mx2 = lerp(pb.x, mx, k * 0.65), my2 = lerp(pb.y, my, k * 0.65);
                c.strokeStyle = `rgba(248, 113, 113, ${k * 0.9})`;
                c.lineWidth = 2.0 * pb.scale;
                c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(bx2, by2); c.moveTo(pb.x, pb.y); c.lineTo(mx2, my2); c.stroke();
              }
              c.restore();
            }
            // Moonlight Tether & Ground Rune Circle
            if (p6.state === "chant" || p6.state === "ultchant") {
              const isUlt6 = p6.state === "ultchant", isHeal6 = p6.kind === "heal";
              const rgb = isUlt6 ? "244, 114, 182" : isHeal6 ? "134, 239, 172" : "165, 243, 252";
              const pr6 = clamp((p6.t || 0) / Math.max(0.1, p6.dur || 2.5), 0, 1);
              const pHand = project(p6.x + p6.facing * 28, fy6 - 138, 0.05);
              const pMid = project((p6.x + Boss.x) * 0.5, Math.min(fy6, Boss.y) - 320, 0.05);
              const pBoss = project(Boss.x, Boss.y - 165, 0.05);
              c.save();
              c.lineCap = "round";
              c.globalCompositeOperation = "lighter";
              c.strokeStyle = `rgba(${rgb}, ${0.26 + 0.16 * Math.sin(now6 / 80)})`;
              c.lineWidth = (isUlt6 ? 18 : 13) * pHand.scale;
              c.beginPath(); c.moveTo(pHand.x, pHand.y); c.quadraticCurveTo(pMid.x, pMid.y, pBoss.x, pBoss.y); c.stroke();
              c.strokeStyle = isUlt6 ? `rgba(255, 240, 248, ${0.85 + 0.15 * Math.sin(now6 / 60)})` : `rgba(${rgb}, ${0.72 + 0.25 * Math.sin(now6 / 95)})`;
              c.lineWidth = (3.5 + pr6 * 4.5 + (isUlt6 ? 2 : 0)) * pHand.scale;
              c.setLineDash([16, 10]); c.lineDashOffset = -now6 / 12;
              c.beginPath(); c.moveTo(pHand.x, pHand.y); c.quadraticCurveTo(pMid.x, pMid.y, pBoss.x, pBoss.y); c.stroke();
              c.setLineDash([]);
              const pFoot = project(p6.x, G6 + 2, 0.04);
              c.strokeStyle = `rgba(${rgb}, ${0.65 + 0.25 * Math.sin(now6 / 90)})`;
              c.lineWidth = 3.5 * pFoot.scale;
              c.beginPath(); c.ellipse(pFoot.x, pFoot.y, (76 + 28 * pr6) * pFoot.scale, (15 + 6 * pr6) * pFoot.scale, 0, 0, Math.PI * 2); c.stroke();
              c.restore();
            }
            // Meiyue Overhead HUD
            if (d6 && p6.state !== "gone" && p6.state !== "freed" && p6.state !== "depart") {
              const pTop = project(p6.x, fy6 - 248, 0.08);
              const sc6 = clamp(pTop.scale, 0.65, 1.35);
              if (pTop.x >= -60 && pTop.x <= w + 60) {
                const bw = 96 * sc6, bh = Math.max(5, 7 * sc6);
                let py = pTop.y;
                c.save();
                c.textAlign = "center";
                if (p6.state === "stun") {
                  c.font = `800 ${Math.round(18 * sc6)}px 'Noto Serif TC', serif`;
                  c.fillStyle = "#fde047"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 6;
                  c.fillText("失神 " + Math.ceil(p6.t), pTop.x, py - 32 * sc6);
                }
                if (p6.state === "ultchant") {
                  const left = p6.hitsLeft != null ? p6.hitsLeft : Math.max(0, Math.ceil((d6.maxPosture - p6.posture) / 50));
                  const gp = 22 * sc6, x0 = pTop.x - gp * 0.5;
                  for (let i = 0; i < 2; i++) {
                    const lit = i < left;
                    c.save();
                    c.translate(x0 + i * gp, py - 32 * sc6);
                    c.rotate(Math.PI * 0.25);
                    c.fillStyle = lit ? "#f9a8d4" : "rgba(30, 41, 59, 0.72)";
                    c.strokeStyle = lit ? "#fef08a" : "#64748b";
                    c.lineWidth = 2;
                    const s = (lit ? 6.8 : 5.2) * sc6;
                    c.fillRect(-s, -s, s * 2, s * 2); c.strokeRect(-s, -s, s * 2, s * 2);
                    c.restore();
                  }
                  c.font = `800 ${Math.round(13 * sc6)}px 'Noto Serif TC', serif`;
                  c.fillStyle = "#fde047"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 5;
                  c.fillText(`破陣 ${left}/2`, pTop.x, py - 46 * sc6);
                }
                c.font = `700 ${Math.round(14 * sc6)}px 'Noto Serif TC', serif`;
                c.fillStyle = "#f5d0fe"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 5;
                c.fillText(d6.name, pTop.x, py - 12 * sc6);
                c.shadowBlur = 0;
                c.fillStyle = "rgba(15,23,42,0.82)"; c.fillRect(pTop.x - bw * 0.5, py - bh * 0.5, bw, bh);
                c.fillStyle = p6.state === "stun" ? "#fde047" : "#f59e0b";
                c.fillRect(pTop.x - bw * 0.5, py - bh * 0.5, bw * (p6.state === "stun" ? 1 : clamp(p6.posture / d6.maxPosture, 0, 1)), bh);
                if (p6.state === "chant" || p6.state === "ultchant") {
                  const prC = clamp((p6.t || 0) / Math.max(0.1, p6.dur || 2.5), 0, 1);
                  c.fillStyle = "rgba(15,23,42,0.82)"; c.fillRect(pTop.x - bw * 0.5, py + bh + 2, bw, bh);
                  c.fillStyle = p6.state === "ultchant" ? "#f472b6" : p6.kind === "heal" ? "#4ade80" : "#67e8f9";
                  c.fillRect(pTop.x - bw * 0.5, py + bh + 2, bw * prC, bh);
                }
                c.restore();
              } else if (p6.state === "chant" || p6.state === "petal" || p6.state === "ultchant") {
                // Off-screen safety edge badge
                const ex = pTop.x < 40 ? 48 : w - 48, ey = h * 0.42, dirE = pTop.x < 40 ? -1 : 1;
                const colE = p6.state === "petal" ? "#f9a8d4" : p6.kind === "shield" ? "#67e8f9" : "#4ade80";
                c.save();
                c.globalAlpha = 0.78 + 0.22 * Math.sin(now6 / 100);
                c.fillStyle = "rgba(15,23,42,0.86)"; c.strokeStyle = colE; c.lineWidth = 3;
                c.beginPath(); c.arc(ex, ey, 26, 0, Math.PI * 2); c.fill(); c.stroke();
                c.fillStyle = colE;
                c.beginPath(); c.moveTo(ex + dirE * 40, ey); c.lineTo(ex + dirE * 28, ey - 10); c.lineTo(ex + dirE * 28, ey + 10); c.closePath(); c.fill();
                c.font = "800 18px 'Noto Serif TC', serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff";
                c.fillText(p6.state === "petal" ? "花" : p6.kind === "shield" ? "盾" : "癒", ex, ey + 1);
                c.restore();
              }
            }
            // Boss Moon Shield Timer Bar
            if (Boss._ptShield > 0 && Boss.hp > 0 && d6) {
              const pb = project(Boss.x, Boss.y - 368, 0.08);
              const bw = 128 * clamp(pb.scale, 0.7, 1.3);
              c.save();
              c.fillStyle = "rgba(15,23,42,0.78)"; c.fillRect(pb.x - bw * 0.5, pb.y, bw, 7);
              c.fillStyle = "#67e8f9"; c.fillRect(pb.x - bw * 0.5, pb.y, bw * clamp(Boss._ptShield / d6.shield.dur, 0, 1), 7);
              c.font = `700 ${Math.round(13 * clamp(pb.scale, 0.7, 1.3))}px 'Noto Serif TC', serif`;
              c.textAlign = "center"; c.fillStyle = "#a5f3fc"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 5;
              c.fillText("月華護體", pb.x, pb.y - 6);
              c.restore();
            }
            // g_s6 Phase-Aware Charge Bar & Callout (under Boss feet so Avatar crown & eyes remain unobstructed)
            if (U6 && Boss.state === "ult") {
              const isBrk = U6.phase === "climax_broken";
              const isFull = U6.phase === "climax_full";
              const prU = isFull
                ? clamp(((U6.t || 0) - (U6.climaxT || 0)) / 0.85, 0, 1)
                : isBrk ? clamp(((U6.t || 0) - (U6.climaxT || 0)) / 1.16, 0, 1)
                : clamp((U6.t || 0) / (U6.b1Dur || 3.6), 0, 1);
              const pu6 = project(Boss.x, Config.groundY + 26, 0.08);
              const scU = clamp(pu6.scale, 0.72, 1.3), bw = 216 * scU;
              const colBar = isBrk ? "#fde047" : (isFull || prU > 0.75) ? "#f87171" : "#f97316";
              const colTxt = isBrk ? "#fde047" : isFull ? "#f87171" : "#fecaca";
              const labelU = isBrk
                ? "血線已斷！招架老祖血神爪！"
                : isFull ? "血神降臨！瞬步避開血爆！"
                : "血神大法｜彈反血刃或砍魅月 2 次斷線";
              c.save();
              c.fillStyle = "rgba(15,23,42,0.88)"; c.fillRect(pu6.x - bw * 0.5, pu6.y, bw, 12 * scU);
              c.fillStyle = colBar;
              c.fillRect(pu6.x - bw * 0.5, pu6.y, bw * prU, 12 * scU);
              c.strokeStyle = colTxt; c.lineWidth = 1.5;
              c.strokeRect(pu6.x - bw * 0.5, pu6.y, bw, 12 * scU);
              c.font = `800 ${Math.round(15 * scU)}px 'Noto Serif TC', serif`;
              c.textAlign = "center"; c.fillStyle = colTxt;
              c.shadowColor = "rgba(0,0,0,0.92)"; c.shadowBlur = 6;
              c.fillText(labelU, pu6.x, pu6.y + 30 * scU);
              c.restore();
            }
          }

          // 1) Ground telegraphs (pure vector, source-over)
          if (inBattle && (Boss.state === "windup" || Boss.state === "active") && mv) {
            const p = Boss.state === "windup" ? 1 - Boss.stateTimer / (Boss.stateDur || 1) : 1;
            c.save();
            if (Boss.perilType === "thrust") {
              const p0 = project(Boss.x, Config.groundY - 48, 0.05);
              const p1 = project(Boss.x + Boss.facing * (mv.range + 90), Config.groundY - 48, 0.05);
              c.strokeStyle = `rgba(239, 68, 68, ${0.42 + p * 0.52})`;
              c.lineWidth = (4 + p * 4) * p0.scale * 0.9;
              c.setLineDash([12, 8]);
              c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
            } else if (Boss.perilType === "sweep") {
              const p0 = project(Boss.x - mv.range, Config.groundY, 0.05);
              const p1 = project(Boss.x + mv.range, Config.groundY - 26, 0.05);
              c.fillStyle = `rgba(239, 68, 68, ${0.18 + p * 0.28})`;
              c.strokeStyle = `rgba(248, 113, 113, ${0.55 + p * 0.40})`;
              c.lineWidth = 2;
              c.fillRect(p0.x, p1.y, p1.x - p0.x, p0.y - p1.y);
              c.strokeRect(p0.x, p1.y, p1.x - p0.x, p0.y - p1.y);
            } else if ((Boss.perilType === "grab" || Boss.perilType === "leap") && !(mv.ultimate && fxReady("ult"))) {
              const r = mv.range * (Boss.perilType === "leap" ? 1.0 : 0.75);
              const pc = project(Boss.grabZoneX, Config.groundY, 0.05);
              const rx = r * pc.scale, ry = 20 * pc.scale;
              c.fillStyle = `rgba(220, 38, 38, ${0.18 + p * 0.34})`;
              c.beginPath(); c.ellipse(pc.x, pc.y, rx, ry, 0, 0, Math.PI * 2); c.fill();
              c.strokeStyle = "#f87171"; c.lineWidth = 2.5;
              c.beginPath(); c.ellipse(pc.x, pc.y, rx * p, ry * p, 0, 0, Math.PI * 2); c.stroke();
            }
            c.restore();
            if (typeof drawThreatMarker === "function" && Boss.state === "windup" && !mv.isMobility && (mv.damage > 0 || mv.isCombo || mv.isZone)) {
              const key = Boss.isPerilous ? "tg_red" : mv.armor ? (mv.chargeBreak ? "tg_blue2" : "tg_blue") : "tg_yellow";
              const txt = mv.hintText || (Boss.isPerilous ? "紅圈【危】：突刺類可在完美窗口內招架看破；橫掃、橫穿、躍斬類不能擋，要跳、瞬步或側閃" : mv.armor ? "藍圈：霸體，普攻打不斷；可招架或閃開" : "黃圈：可招架（在紅圈收縮到底時按招架）");
              hintOnce(mv.hintKey || key, txt);
            }
          }

          // 0e) Stage 7 Phase 1 Golden Shield pips & Phase 2 Xuanwu leg / shell / tail HUD
          if (inBattle && Boss.stageId === 7 && Boss.hp > 0 && !Game.bossDeath) {
            const now7 = performance.now();
            if (Config.bossPhase === 1 && !Boss._introHide && Boss._gd && Stages[7].guard) {
              const gd = Boss._gd, maxH = Stages[7].guard.hits;
              const pG = project(Boss.x, Boss.y - 365, 0.08);
              const sc7 = pG.scale;
              c.save();
              c.textAlign = "center";
              if (gd.n > 0) {
                const bw = 112 * sc7, bh = 28 * sc7;
                c.fillStyle = "rgba(18, 22, 34, 0.72)";
                c.strokeStyle = gd.blk > 0 ? "#ffffff" : "rgba(253, 224, 71, 0.85)";
                c.lineWidth = Math.max(1.2, 1.8 * sc7);
                c.beginPath(); c.roundRect(pG.x - bw * 0.5, pG.y - bh * 0.5, bw, bh, 8 * sc7); c.fill(); c.stroke();
                c.font = `800 ${Math.round(13 * sc7)}px 'Noto Serif TC', serif`;
                c.fillStyle = "#fef08a";
                c.fillText(`金光盾 ${gd.n}/${maxH}`, pG.x - 16 * sc7, pG.y + 4.5 * sc7);
                for (let i = 0; i < maxH; i++) {
                  const dx = pG.x + (26 + i * 13) * sc7, dy = pG.y, r = 4.6 * sc7;
                  c.beginPath(); c.moveTo(dx, dy - r); c.lineTo(dx + r, dy); c.lineTo(dx, dy + r); c.lineTo(dx - r, dy); c.closePath();
                  if (i < gd.n) { c.fillStyle = "#fde047"; c.fill(); }
                  else { c.strokeStyle = "rgba(253, 224, 71, 0.45)"; c.lineWidth = 1.2; c.stroke(); }
                }
              } else if (gd.down > 0) {
                c.font = `800 ${Math.round(15 * sc7)}px 'Noto Serif TC', serif`;
                c.fillStyle = "#7dd3fc"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 6;
                c.fillText(`破盾 ${Math.ceil(gd.down)}s`, pG.x, pG.y + 4 * sc7);
              }
              c.restore();
            } else if (typeof xwOn === "function" && xwOn()) {
              const X = Game.xw, C = xwDef(), G7 = Config.groundY;
              if (X.stun > 0) {
                const pC = project(X.cx, G7 - 365, 0.06);
                const wx = xwTailX(), pT = project(wx, G7 - 125, 0.07);
                const pu = 0.65 + 0.35 * Math.sin(now7 / 110);
                c.save();
                c.fillStyle = `rgba(253, 224, 71, ${0.18 * pu})`;
                c.strokeStyle = "#fde047"; c.lineWidth = 4 * pT.scale;
                c.beginPath(); c.arc(pT.x, pT.y, 58 * pT.scale, 0, Math.PI * 2); c.fill(); c.stroke();
                const labelTxt = "巨尾弱點｜蓄力斬！";
                c.textAlign = "center";
                c.font = `900 ${Math.round(20 * pT.scale)}px 'Noto Serif TC', serif`;
                const lxT = pT.x, lyT = pT.y - 74 * pT.scale;
                const twPill = c.measureText(labelTxt).width + 26 * pT.scale, thPill = 30 * pT.scale, rp = 15 * pT.scale;
                const px0 = lxT - twPill * 0.5, py0 = lyT - thPill * 0.5;
                c.fillStyle = "rgba(10, 18, 28, 0.78)";
                c.strokeStyle = "rgba(253, 224, 71, 0.65)";
                c.lineWidth = 1.5;
                c.beginPath();
                c.moveTo(px0 + rp, py0);
                c.lineTo(px0 + twPill - rp, py0);
                c.quadraticCurveTo(px0 + twPill, py0, px0 + twPill, py0 + rp);
                c.lineTo(px0 + twPill, py0 + thPill - rp);
                c.quadraticCurveTo(px0 + twPill, py0 + thPill, px0 + twPill - rp, py0 + thPill);
                c.lineTo(px0 + rp, py0 + thPill);
                c.quadraticCurveTo(px0, py0 + thPill, px0, py0 + thPill - rp);
                c.lineTo(px0, py0 + rp);
                c.quadraticCurveTo(px0, py0, px0 + rp, py0);
                c.closePath();
                c.fill();
                c.stroke();
                c.fillStyle = "#fef08a"; c.shadowColor = "rgba(0,0,0,0.92)"; c.shadowBlur = 8;
                c.fillText(labelTxt, lxT, lyT + 7 * pT.scale);
                c.font = `900 ${Math.round(28 * pT.scale)}px 'Noto Serif TC', serif`;
                c.fillText("尾", pT.x, pT.y + 10 * pT.scale);
                c.font = `800 ${Math.round(24 * pC.scale)}px 'Noto Serif TC', serif`;
                c.fillStyle = "#fde68a";
                c.fillText(`玄武崩沉 ${Math.ceil(X.stun)}s`, pC.x, pC.y);
                c.restore();
              } else {
                X.legs.forEach((l) => {
                  if (l.st !== "plant") return;
                  const cracked = l.crack >= C.crackHits;
                  const pl = project(l.x, G7 - 290, 0.06);
                  const scL = pl.scale, bw = 104 * scL, bh = 8 * scL;
                  c.save();
                  c.fillStyle = "rgba(12, 18, 28, 0.84)";
                  c.fillRect(pl.x - bw * 0.5, pl.y, bw, bh);
                  c.fillStyle = cracked ? "#fb923c" : "#fde047";
                  c.fillRect(pl.x - bw * 0.5, pl.y, bw * clamp(l.t / C.plant, 0, 1), bh);
                  c.font = `900 ${Math.round(18 * scL)}px 'Noto Serif TC', serif`;
                  c.textAlign = "center"; c.shadowColor = "rgba(0,0,0,0.92)"; c.shadowBlur = 6;
                  c.fillStyle = cracked ? "#fdba74" : "#fef08a";
                  c.fillText(cracked ? "已裂" : "砍！", pl.x, pl.y - 10 * scL);
                  // Crack pips under timer bar
                  for (let k = 0; k < C.crackHits; k++) {
                    const pxk = pl.x + (k - (C.crackHits - 1) * 0.5) * 14 * scL, pyk = pl.y + bh + 9 * scL, rk = 4.2 * scL;
                    c.beginPath(); c.moveTo(pxk, pyk - rk); c.lineTo(pxk + rk, pyk); c.lineTo(pxk, pyk + rk); c.lineTo(pxk - rk, pyk); c.closePath();
                    if (k < Math.floor(l.crack)) { c.fillStyle = "#fb923c"; c.fill(); }
                    else { c.strokeStyle = "rgba(253, 224, 71, 0.65)"; c.lineWidth = 1.2; c.stroke(); }
                  }
                  c.restore();
                });
              }
            }
          }

          // 2) Player vector rings (riposte gold ellipse, charge ring, parry arc)
          if (Player.riposteTimer > 0 && Player.state !== "hitstun") {
            const k = Math.min(1, Player.riposteTimer / 1.2), pc = project(Player.x, PG() + 3, 0.05);
            c.save();
            c.globalAlpha = 0.35 + 0.35 * Math.abs(Math.sin(performance.now() / 90));
            c.strokeStyle = "#fde047"; c.lineWidth = 3;
            c.beginPath(); c.ellipse(pc.x, pc.y, (26 + 46 * k) * pc.scale, (6 + 8 * k) * pc.scale, 0, 0, Math.PI * 2); c.stroke();
            c.restore();
          }
          if (typeof chargeShown === "function" && chargeShown()) {
            const cp = Math.min(1, (combatNow() - Player.attackChargeStartTime) / 450);
            const pc = project(Player.x, Player.y - Player.h * 0.5, 0.05);
            const noSt = Player.stamina < 25;
            c.save();
            c.lineWidth = 3.5;
            c.strokeStyle = noSt ? "rgba(148,163,184,0.8)" : cp >= 1 ? "#fde047" : "rgba(56,189,248,0.85)";
            c.beginPath(); c.arc(pc.x, pc.y, 38 * pc.scale, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * cp); c.stroke();
            c.restore();
          }
          if (Player.state === "parry") {
            const el = combatNow() - Player.parryStartMs, isPerf = el <= getParryWindowMs(false);
            const pc = project(Player.x, Player.y - 46, 0.05);
            c.save();
            c.strokeStyle = isPerf ? "#fde047" : "rgba(180,83,9,0.65)";
            c.lineWidth = isPerf ? 4.5 : 2.5;
            const sA = Player.facing > 0 ? -0.85 : Math.PI - 0.85, eA = Player.facing > 0 ? 0.85 : Math.PI + 0.85;
            c.beginPath(); c.arc(pc.x, pc.y, 54 * pc.scale, sA, eA); c.stroke();
            c.restore();
          }

          // 3) Fallback vector C4 cue ONLY if cue.webp isn't loaded
          if (inBattle && !fxReady("cue") && !Boss._ilDraw && Boss.nextImpactIn > 0 && Boss.nextImpactIn <= 0.35 && Config.parryCueLevel > 0) {
            const pc = project(Boss.x, Boss.y - Boss.h * 0.5, 0.06);
            const col = Boss.isPerilous ? "#ef4444" : "#fde047";
            c.save();
            c.translate(pc.x, pc.y);
            if (Config.parryCueLevel === 2) {
              const r = (120 - 90 * (1 - Boss.nextImpactIn / 0.35)) * pc.scale;
              c.strokeStyle = col; c.lineWidth = 2.5;
              c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
            }
            c.restore();
          }

          // 4) Stage 4 Parts posture bars, perilous "危" kanji, and g_s4 merge counter UI
          if (inBattle && Boss.stageId === 4 && Boss._pp && !Boss._pp._hide) {
            const P4 = Boss._pp, G4 = Config.groundY;
            for (const h4 of P4.hands) {
              const broken4 = h4.brokenT > 0 || h4.dead;
              if (h4.posture > 0 && !broken4) {
                const cx = h4.x + Math.sin(h4.ang) * SWORD_L * 0.5;
                const cy = h4.y - Math.cos(h4.ang) * SWORD_L * 0.5 - Math.abs(Math.cos(h4.ang)) * SWORD_L * 0.5 - 26;
                const pc = project(cx, cy, 0.07), bw = 120 * pc.scale, bh = Math.max(5, 7 * pc.scale);
                c.save();
                c.fillStyle = "rgba(15,23,42,0.72)"; c.fillRect(pc.x - bw / 2, pc.y, bw, bh);
                c.fillStyle = h4.posture >= 80 ? "#f97316" : "#fde047"; c.fillRect(pc.x - bw / 2, pc.y, bw * clamp(h4.posture / 100, 0, 1), bh);
                c.restore();
              }
            }
            const acts4 = [P4.act, P4.side, ...(P4.facts || [])].filter(Boolean);
            for (const a of acts4) {
              if (a.st !== "windup" || !a.m.isPerilous) continue;
              let mx = P4.sword.x, my = Math.max(70, P4.sword.tip - 60);
              if (a.hand) { mx = a.hand.x; my = a.key === "palm" ? G4 - 40 : a.hand.y - 40; }
              if (a.key === "sweep") { mx = P4.sword.x; my = G4 - 30; }
              const pc = project(mx, my - 120, 0.08);
              const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.12;
              c.save();
              c.translate(pc.x, pc.y); c.scale(pulse, pulse);
              c.font = `900 ${Math.round(44 * pc.scale)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
              c.textAlign = "center"; c.fillStyle = "#ef4444";
              c.shadowColor = "#ef4444"; c.shadowBlur = 14;
              c.fillText("危", 0, 0);
              c.restore();
            }
          }
          if (inBattle && (Boss.stageId === 4 || Boss.stageId === 9) && Boss._ult && Boss._ult.kind === "g_s4") {
            const U4 = Boss._ult, sky4 = U4.sky;
            if (sky4 && !sky4.broken && (U4.ph === "merge" || (U4.ph === "swing" && !sky4.sw)) && fxReady("boss4uis")) {
              const I = fxSheet("boss4uis").img, tNow = performance.now() / 1000, scU = h / 720;
              const N4 = 6, z = 64 * scU, gp = 32 * scU, cx = w * 0.80, x0 = cx - (N4 - 1) * gp / 2, y = Math.max(106, h * 0.155);
              sky4.lt = sky4.lt || [];
              const bw = N4 * gp + 46 * scU, g2 = c.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
              g2.addColorStop(0, "rgba(10,14,28,0)"); g2.addColorStop(0.2, "rgba(10,14,28,0.62)"); g2.addColorStop(0.8, "rgba(10,14,28,0.62)"); g2.addColorStop(1, "rgba(10,14,28,0)");
              c.save(); c.fillStyle = g2; c.fillRect(cx - bw / 2, y - 30 * scU, bw, 60 * scU);
              for (let i = 0; i < N4; i++) {
                const on = i < sky4.lv;
                if (on && !sky4.lt[i]) sky4.lt[i] = tNow;
                const e = on ? tNow - sky4.lt[i] : 0;
                const row = !on ? 2 : e < 0.4 ? 3 : 1;
                const col = row === 3 ? Math.min(3, Math.floor(e / 0.1)) : Math.floor(tNow * 7 + i) % 4;
                c.globalAlpha = !on ? 0.9 : sky4.lv >= N4 ? 0.85 + 0.15 * Math.sin(tNow * 12) : 1;
                c.drawImage(I, col * 256, row * 256, 256, 256, x0 + i * gp - z / 2, y - z / 2, z, z);
              }
              c.restore();
            }
          }

          // 4b) "危" kanji & "決" reticle
          if (inBattle && !Boss._ilDraw && !(Boss._pp && Boss._pp.phase !== 2) && Boss.isPerilous && (Boss.state === "windup" || Boss.state === "active")) {
            const hy = Boss._headY != null ? Boss._headY : (Boss.y - Boss.h);
            const pc = project(Boss.x, hy - 28, 0.08);
            const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.12;
            c.save();
            c.translate(pc.x, pc.y); c.scale(pulse, pulse);
            c.font = `900 ${Math.round(44 * pc.scale)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
            c.textAlign = "center"; c.fillStyle = "#ef4444";
            c.shadowColor = "#ef4444"; c.shadowBlur = 14;
            c.fillText("危", 0, 0);
            c.restore();
          }
          if (inBattle && !Boss._ilDraw && Boss.state === "staggered") {
            const pc = project(Boss.x, Boss.y - Boss.h * 0.55, 0.08);
            const pulse = 1 + Math.sin(performance.now() * 0.02) * 0.14;
            c.save();
            c.translate(pc.x, pc.y); c.scale(pulse, pulse);
            const r = 22 * pc.scale;
            c.fillStyle = "rgba(220,38,38,0.9)"; c.strokeStyle = "#fde047"; c.lineWidth = 3;
            c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
            c.font = `900 ${Math.round(20 * pc.scale)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
            c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle";
            c.fillText("決", 0, 1);
            c.restore();
          }

          // 5) Floating combat text (when enabled)
          for (const ft of Game.floatingTexts) {
            const pc = project(ft.x, ft.y, 0.08);
            const a = clamp(ft.life / ft.maxLife, 0, 1);
            c.save();
            c.font = `800 ${Math.round(16 * ft.scale * pc.scale)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
            c.textAlign = "center"; c.fillStyle = ft.color; c.globalAlpha = a;
            c.shadowColor = "rgba(0,0,0,0.85)"; c.shadowBlur = 6;
            c.fillText(ft.text, pc.x, pc.y);
            c.restore();
          }

          // 6) Screen-space subtitle synced with WebGL1 nameCard
          const nc = Game.nameCard;
          if (nc && nc.img && nc.img.complete && nc.img.naturalWidth) {
            if (nc.slide) {
              const ms = Game.dir ? (Game.dir.t - nc.d0) * 1000 : performance.now() - nc.t0;
              if (ms > nc.tin + nc.hold + nc.tout) {
                Game.nameCard = null;
              } else if (nc.sub) {
                const iw = Math.min(w * 0.56, h * 1.6), ih = iw * nc.img.height / nc.img.width, cy = h * 0.5;
                const off = w / 2 + iw * 0.75;
                const px = ms < nc.tin ? w / 2 - off * Math.pow(1 - ms / nc.tin, 3) : ms < nc.tin + nc.hold ? w / 2 + ((ms - nc.tin) / nc.hold - 0.5) * 16 : w / 2 + off * Math.pow((ms - nc.tin - nc.hold) / nc.tout, 3);
                c.save();
                c.font = `700 ${Math.round(h * 0.04)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
                c.textAlign = "center"; c.fillStyle = "#fde68a"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 8;
                c.fillText(String(nc.sub).split("").join(" "), px, cy + ih / 2 + h * 0.035);
                c.restore();
              }
            } else {
              const e = performance.now() - nc.t0;
              if (e > nc.dur) Game.nameCard = null;
              else if (nc.sub) {
                const a = Math.min(Math.min(1, e / 200), Math.min(1, (nc.dur - e) / 600));
                const pop = nc.slam ? (e < 140 ? 2.6 - 1.6 * (e / 140) * (e / 140) : 1 + 0.09 * Math.sin((e - 140) / 80) * Math.exp(-(e - 140) / 170)) : 1;
                const iw = Math.min(w * 0.5, h * 1.5) * pop, ih = iw * nc.img.height / nc.img.width;
                c.save();
                c.globalAlpha = a * clamp((e - 250) / 250, 0, 1);
                c.font = `700 ${Math.round(h * 0.038)}px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif`;
                c.textAlign = "center"; c.fillStyle = "#fde68a"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 8;
                c.fillText(String(nc.sub).split("").join(" "), w * 0.5, h * 0.25 + ih / 2 + h * 0.03);
                c.restore();
              }
            }
          }

          // 7) Director overlay (drop speedlines + soft edge tint)
          if (typeof drawDirOverlay === "function") drawDirOverlay(w, h);

          // 8) Fallback execution banner text ONLY if active calligraphy webp isn't ready
          if (Game.executionBannerTimer > 0 && !fxReady(Game.executionBannerKill ? "exec_t1" : "exec_t2")) {
            c.save();
            c.globalAlpha = Math.min(1, Game.executionBannerTimer * 1.5);
            c.font = "900 36px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif";
            c.textAlign = "center"; c.fillStyle = "#fef08a";
            c.shadowColor = "#f59e0b"; c.shadowBlur = 22;
            c.fillText("【 破 勢 處 決 ・ 一 劍 青 雲 】", w * 0.5, h * 0.24 + 12);
            c.restore();
          }
        }

        return {
          init: initGL,
          isActive,
          syncVisibility,
          resize,
          reset,
          onEnterBattle,
          releaseStageTextures,
          tick,
          render,
          project,
          draw2DOverlays,
          onPlayerSlash,
          onBossSlash,
          onBossHit,
          onParry,
          onMikiri,
          onArmorBreak,
          onExecution,
          onPlayerHurt,
          onBossImpact,
          onQianJunFlash,
          onQianJunCleave,
          onBeamSplit,
          onMirrorShatter,
          onS6ThreadSnap,
          onS6BloodClimax,
          onS7ShieldBreak,
          onS7XuanwuStun,
          onS7ThunderStrike,
          onS7FrostBurst,
          onS8ShadowSlash,
          onS8DemonPillar,
          onS8DemonBurst,
          onS8Phase3Burst,
          onS8ThunderStrike,
          onS9MirrorCounter,
          onS9ShadowSlash,
          onS9LowSweep,
          onS9MirrorPillar,
          onS9MirrorRise,
          onS9Phase2Burst,
          onS9MorphShift,
          onSwordRainImpact,
          spawnInkArcs,
          spawnRendSlash,
          spawnSlashHit,
          spawnFissure,
          onSparks,
          onDust,
          get ready() { return ready; },
          get stats() {
            return {
              active: isActive(),
              texCount: texCache.size,
              shocks: fx.shocks.length,
              ribbons: fx.ribbons.length,
              inkArcs: fx.inkArcs.length,
              fissures: fx.fissures.length,
              slashHits: fx.slashHits.length,
              vfxQuads: fx.vfxQuads.length,
              particles: fx.particles.length,
              lights: fx.lights.length
            };
          }
        };
      })();
      window.__S1GL = Stage1GL;
