      /* 第 5 關大招（幽影噬月、魔焰獸玉；自 57_gult.js 拆分） */
        /* v0.8.269 第 5 關兩招大招重做（使用者 2026-11-21 定案「都做」）。共用：U.mv 補間移動 Boss（in／out／arc）＋殘影 */
        /* 小狼「幽影噬月」：每一撲都看得到（原本整隻隱身、只有紅圈）。伏身 → 竄上天出畫面 → 地上黑影追著主角（＝紅圈）→ 從天俯衝落下（紅：移動或瞬步）×2
           → 第三撲＝大招最後一下統一演出：竄起懸在主角頭上（暗場＋聚光＋拉近）→ 時停 0.3 → 閃光 → 俯衝（黃：完美招架＝彈飛摔地、架勢 +35、破綻 3 秒；
             瞬步＝閃過無獎勵；沒擋／閃開＝落地震出左右矮波（跳）→ 伏地喘息）。黑影是程式畫的佔位。 */
      GULT.g_s5a = (U) => {
          const ev = [], G = Config.groundY, fr = (k) => { Boss._ultFrame = k; };
          const FIN = Tune.v("s5a_fin"), FRZ = 0.3, DV = 0.3, HV = 290; /* HV＝第三撲懸空高度（太高會在鏡頭拉近時出畫面） */
          const g = { ev, dim: [[0, 0.5]], rest: [99, 1.8], restText: "〔小狼力竭喘息〕", camZ: 0.1 };
          const at = (t, fn) => { ev.push([t, fn]); ev.sort((p, q) => p[0] - q[0]); };
          const mv = (x1, y1, dur, ease, trail) => { U.mv = { x0: Boss.x, y0: Boss.y, x1, y1, t: 0, dur, ease, trail }; };
          const landFx = (x, big) => { Boss.y = G; emitDust(x, G, -1, 3, big ? 1.6 : 1.1); emitDust(x, G, 1, 3, big ? 1.6 : 1.1);
            if (fxReady("wolf2")) spawnFx("wolf2", 3, x, groundFxY("wolf2", 3, big ? 520 : 400), { anchor: "b", w: big ? 520 : 400, dur: 0.45 }); triggerShake(0, 0.3, big ? 18 : 10, 0.2);
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
              Stage1GL.onBossImpact(x, G - 35, !!big);
              if (big && Stage1GL.spawnFissure) Stage1GL.spawnFissure(x, G, 2.8, { col: [0.76, 0.30, 0.98], dur: 1.8 });
            }
            s5fx(2, x, big ? 560 : 440, { dur: 0.5, alpha: 0.85 }); }; /* 撲落衝擊 */
          const coil = () => { fr("48_sp_coil"); Boss.y = G; Boss.facing = gSide(); Sound.play("w_snarl", 0.7, 1.15); };
          const rise = (x1, y1, dur) => { fr("49_sp_rise"); Boss._ultAir = true; s5fx(3, Boss.x, 380, { dur: 0.55, alpha: 0.8 }); /* 化影竄起 */ mv(x1, y1, dur, y1 < G - 600 ? "in" : "out", true); Sound.play("w_claw", 0.8, 0.9); emitDust(Boss.x, G, -Boss.facing, 3, 1.0); };
          ev.push([0.05, () => { fr("59_s_howl"); Sound.play("w_howl", 0.8, 1.15); hintOnce("gu5a", "幽影噬月｜地上黑影＝落點：前兩撲移動或瞬步　第三撲（黃圈跟著你）：瞬步閃開或完美招架"); }]);
          const pounce = (t0, i) => {
            at(t0, coil);
            at(t0 + 0.15, () => {
              rise(Boss.x + Boss.facing * 140, G - 900, 0.26);
              at(U.t + 0.26, () => { Boss._introHide = true; });
              const h = guStrike({ x: Player.x, track: true, lock: 0.32, w: 190, delay: 0.95 - i * 0.08, kind: "red", dmg: 160, shape: "pillar", shadow: true, quiet: true, label: "【幽影撲殺】",
                onFire: (hh) => { U.mv = null; Boss.x = gClampX(hh.x); Boss._ultAir = false; fr("51_sp_land"); landFx(Boss.x, false); Sound.play("w_snap", 0.9, 1.0); } });
              at(U.t + h.delay - DV, () => { Boss._introHide = false; Boss.facing = Player.x >= h.x ? 1 : -1; Boss.x = gClampX(h.x - Boss.facing * 200); Boss.y = G - 720; gFrOr("u5_dive", "50_sp_dive");
                mv(gClampX(h.x), G, DV, "in", true); Sound.play("w_bark", 0.9, 1.05); });
            });
          };
          pounce(0.7, 0); pounce(2.15, 1);
          const T3 = 3.5;
          at(T3, coil);
          at(T3 + 0.15, () => { /* 第三撲：竄起懸在主角頭上（看得到），聚氣 */
            const s = gSide(); rise(gClampX(Player.x - s * 90), G - HV, 0.32); Sound.play("w_howl", 0.6, 1.35);
            U.fin = true; Game.gDimOn = true; Game.ultDimRGB = "196, 150, 255"; g.camZ = 0.08; g.camF = 0.5; g.dim.push([U.t, U.t + 0.32 + FIN + FRZ + DV + 0.1]);
            spawnFloatingText(Player.x, G - 470, "幽影噬月・終", "#d8b4fe", 1.1); Sound.play("c_gather", 0.9, 1.15);
            const fo = () => ({ x: Boss.x, y: Boss.y - 60 });
            if (Tune.v("gifFx") && fxReady("gathergif")) spawnFx("gathergif", 0, fo().x, fo().y, { w: 420, dur: 0.32 + FIN, loop: true, fps: 12, seq: true, alpha: 0.8, follow: fo });
            else if (fxReady("boss5charge")) spawnFx("boss5charge", 0, fo().x, fo().y, { w: 460, dur: 0.32 + FIN, loop: true, fps: 9, c0: 0, nf: 3, alpha: 0.85, follow: fo });
            const h = guStrike({ x: Player.x, track: true, lock: 0, w: 240, chase: true, /* v0.8.281 落點一路跟著主角（原本撲下前 0.62 秒鎖定，走開就躲掉）：只能瞬步或格擋 */ delay: 0.32 + FIN + FRZ + DV, kind: "parry", dmg: 220, post: 30, dodgePlain: true, shadow: true, quiet: true, label: "【幽影噬月】",
              onParry: () => { U.won = true; },
              onFire: (hh) => {
                U.mv = null; U.dive = false; U.fin = false; Game.gDimOn = false; Game.ultDim *= 0.25; g.camZ = 0.06; g.camF = 0; screenFlash("rgba(245,235,255,0.75)", 0.7, 0.35); addTrauma(0.45); triggerHitstopMs(100); /* 暗場瞬間放開＋亮暗閃 */
                if (U.won) { /* 完美招架：小狼被彈飛、摔地破綻 */
                  const d = -Boss.facing; gFrOr("u5_knock", "15_hurt"); Boss._ultAir = true; mv(gClampX(Boss.x + d * 320), G, 0.45, "arc", true); /* 往俯衝的反方向彈開 */
                  if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
                    Stage1GL.onParry(Player.x, Player.y - 105, Player.facing);
                    if (Stage1GL.spawnRendSlash) Stage1GL.spawnRendSlash(Player.x - d * 140, Player.y - 150, Player.x + d * 180, Player.y - 70, 0.24, [0.85, 0.56, 1.0, 1.0], 0.46, 0.38);
                  }
                  damageBossPosture(35, "【彈飛幽影】架勢 +"); Sound.play("c_clang_big", 1.0, 1.1); Sound.play("w_yelp", 1.0, 0.95); Game.slowT = 0.35; Game.slowScale = 0.35; triggerHitstopMs(120); addTrauma(0.6);
                  spawnFloatingText(Player.x, Player.y - 150, "〔看破幽影〕", "#fde047", 1.2);
                  at(U.t + 0.45, () => { Boss._ultAir = false; landFx(Boss.x, true); gFrOr("u5_crash", "16_stagger"); });
                  g.rest = [U.t + 0.5, 3.0]; g.restText = "〔小狼被彈飛・摔地破綻〕";
                } else { /* 沒擋、瞬步閃過或普通格擋：落地 → 假裝收招 → 小偷襲 */
                  Boss.x = gClampX(hh.x); Boss._ultAir = false; fr("51_sp_land"); landFx(Boss.x, true); Sound.play("m_stomp", 0.7, 1.35); Boss.facing = gSide();
                  /* v0.8.282 小偷襲（使用者定案）：瞬步閃過／普通格擋／被打中 → 跪地假裝收招 → 突然抬頭低吼（預兆）→ 墨濺震波左右竄出（可跳、招架、瞬步）→ 才真正喘息；完美招架彈飛就沒有這段 */
                  const FK = Tune.v("s5a_fake"), TL = Tune.v("s5a_tell"), WS = Tune.v("s5a_wspd"), t0 = U.t;
                  at(t0 + 0.3, () => fr("17_kneel"));
                  at(t0 + FK, () => { fr("59_s_howl"); Boss.facing = gSide(); Sound.play("w_snarl", 1.0, 0.9); hapticBuzz(25); /* 預兆：抬頭低吼＋腳下墨氣竄起 */
                    s5fx(3, Boss.x, 420, { dur: TL + 0.2, alpha: 0.85 });
                    spawnFloatingText(Boss.x, G - 260, "！", "#fde047", 0.6); });
                  at(t0 + FK + TL, () => { const x = Boss.x; fr("51_sp_land"); landFx(x, true); Sound.play("m_stomp", 0.9, 1.2); Sound.play("w_bark", 0.9, 0.9);
                    U.wsp = WS; U.wv = [1, -1].map(d => { guWave({ x, dir: d, low: true, kind: "parry", speed: WS, dmg: 110, life: 0.9, noDraw: !!s5sh(), label: "【墨影偷襲】" }); return { x, dir: d, lx: x, t: 0 }; }); });
                  at(t0 + FK + TL + 0.35, () => fr("17_kneel")); g.rest = [t0 + FK + TL + 0.35, 1.8];
                }
              } });
            at(U.t + 0.32, () => { gFrOr("u5_hover", "23_pounce_fly"); U.hover = h; });
            at(U.t + 0.32 + FIN, () => { U.hover = null; U.mv = null; Game.ultLock = true; Player.vx = 0; g.camZ = 0.12; hapticBuzz(30); }); /* 時停：懸在空中 */
            at(U.t + 0.32 + FIN + FRZ, () => { Game.ultLock = false; Sound.play("c_shing", 1.0, 1.05); screenFlash("rgba(245,235,255,0.6)", 0.5, 0.18); /* 閃光＝出手訊號 */
              if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onQianJunFlash) Stage1GL.onQianJunFlash(Boss.x, Boss.y - 60);
              if (fxReady("spark")) spawnFx("spark", 2, Boss.x, Boss.y - 60, { w: 340, dur: 0.3 });
              Boss.facing = h.x >= Boss.x ? 1 : -1; gFrOr("u5_dive", "50_sp_dive"); mv(gClampX(h.x - Boss.facing * 40), G, DV, "in", true); U.dive = true; Sound.play("w_bark", 1.0, 0.9); });
          });
          g.tick = (dt) => {
            gMove(U, dt);
            { const F = GU.hz.find(q => q.chase && !q.done); if (F) { F.x = Player.x; if (U.mv && U.dive) U.mv.x1 = gClampX(F.x - Boss.facing * 40); } } /* 俯衝途中也追著主角改落點 */
            if (U.hover) { const s = Boss.x <= U.hover.x ? 1 : -1; Boss.facing = s; Boss.x += (gClampX(U.hover.x - s * 90) - Boss.x) * Math.min(1, dt * 4); Boss.y = G - HV + Math.sin(U.t * 7) * 8; }
            if (U.fin) Game.ultDimY = Boss.y - 60;
            if (U.wv && s5sh()) for (const w of U.wv) { /* 落地墨濺：波頭每 95px 炸一朵（演出） */
              w.t += dt; w.x += w.dir * (U.wsp || 760) * dt; if (w.t > 0.9 || Math.abs(w.x - w.lx) < 95) continue; w.lx = w.x;
              s5fx(2, w.x, 300, { dur: 0.45, alpha: 0.8, facing: w.dir }); emitDust(w.x, Config.groundY, w.dir, 2, 0.8);
            }
          };
          g.draw = () => gShadows();
          return g;
      };
        /* 大狼「魔焰獸玉」v0.8.270（使用者 2026-11-21 定案：火焰連續不斷、哥吉拉式熱線；上甩選 A＝完美招架硬擋）：
           ①蓄力（暗場、獸玉凝聚）：繞到背後躲（v0.8.280 拿掉「跳起砍頭 N 下打斷」：一次離地只能空中攻擊一次，集氣 2.3 秒內實際做不到）
           ②火柱往前噴 → ③不斷火，朝鏡頭方向橫掃回頭（火柱縮短→掠過鏡頭閃光→往身後拉長；前方掃過中央就安全，躲背後的人要趁這時穿回前面）→ 停在身後、停火
           ④最後一下：低頭白色集氣（冷白暗場）→ 時停 → 閃光 → 白色光焰柱先朝下打地 → 頭往上甩、光柱跟著上掃，沿地面炸出碎石
             光柱掃過主角那一刻＝黃：完美招架＝劍劈開光柱分流（角力 0.6 秒）→ 大狼破防；瞬步＝閃過無獎勵；沒擋＝重傷。碎石只是演出不扣血。
           火柱自繪（boss5beam 列 2，anchor:"l" 以嘴為軸旋轉／縮放）；白色光柱＝同圖去彩提亮（佔位，待生圖）。 */
      GULT.g_s5b = (U) => {
          const ev = [], G = Config.groundY, fr = (k) => { Boss._ultFrame = k; };
          const CH = Tune.v("s5b_charge"), B1 = Tune.v("s5b_beam1"), SWI = Tune.v("s5b_sweep"), CR = Tune.v("s5b_cross"), SW = SWI + CR, CH2 = Tune.v("s5b_charge2");
          const DEC = Tune.v("s5b_decay"), FRZ = 0.3, DH = 0.35, UP = 0.45, A0 = 0.78, A1 = -0.6; /* DEC＝掃到身後後火焰逐漸衰弱噴完（v0.8.272）；時停、朝下打地、上甩；角度：+45° 朝下 → −34° 朝上（v0.8.277 原 −60° 會穿過抬頭格的上顎，改成對齊嘴張開方向） */
          const g = { ev, dim: [], rest: [99, 1.4], restText: "〔狼王噴焰力竭〕", camZ: 0.1 };
          const at = (t, fn) => { ev.push([t, fn]); ev.sort((p, q) => p[0] - q[0]); };
          const MO = { "64_br_deep": [194, -150], "65_br_g1": [180, -250], "66_br_g2": [180, -250], "67_br_coil2": [136, -380], "68_br_lunge": [236, -286], "69_br_fire2": [236, -286], "63_br_rec": [200, -260] }; /* 嘴部座標（同 b_breath.beam） */
          const mouth = () => { const k = Boss._ultFrame, m = MO[k]; if (!m) return { x: Boss.x + Boss.facing * 200, y: Boss.y - 260 }; return toW(k, m); };
          const BMO = { "69_br_fire2": [236, -286], u5_turn: [196, -305], u5_firedown: [190, -169], u5_fireup: [177, -402] }; /* v0.8.273 噴射格的嘴（cut_keys 量） */
          Object.assign(MO, BMO, { u5_lowgather: [196, -152], u5_spent: [200, -250], u5_recoil: [190, -330], u5_raise1: [194, -151], u5_raise2: [200, -144], u5_raise3: [201, -176], u5_raise4: [202, -300], u5_raise5: [209, -349], u5_raise6: [201, -369] }); /* v0.8.293 集氣抬頭 6 格（嘴裡白光位置量） */
          const IMO = { u5_turn: 1, u5_firedown: 1, u5_fireup: 1, u5_lowgather: 1, u5_spent: 1, u5_recoil: 1, u5_raise1: 1, u5_raise2: 1, u5_raise3: 1, u5_raise4: 1, u5_raise5: 1, u5_raise6: 1 }; /* v0.8.276 新生圖格的嘴座標是原圖像素：要乘上大狼縮放 k、加 GROUND_SINK（原本沒乘，偏 5%） */
          const toW = (k, m) => { const K = IMO[k] ? bossVis(Stages[Boss.stageId]).k : 1; return { x: Boss.x + Boss.facing * m[0] * K, y: Boss.y + (IMO[k] ? GROUND_SINK : 0) + m[1] * K }; };
          const ghost = (col, n, dx, vx, vy, dec, ff) => { const im = Boss._curImg, F = ff || Boss.facing; if (!im || Game.afterimages.length > 26) return; /* v0.8.277 空洞騎士式殘影：舊姿勢的單色剪影，往動作反方向漂移淡出 */
            for (let i = 0; i < n; i++) Game.afterimages.push({ x: Boss.x + F * dx * i, y: Boss.y, w: Boss.w, h: Boss.h, alpha: 0.6 / (1 + i * 0.7), spr: im, s: bossVis(Stages[Boss.stageId]).k, f: F, color: col, by: 40, vx: F * vx, vy, decay: dec }); };
          const bmo = () => { if (U.mo) return U.mo; const k = BMO[Boss._ultFrame] ? Boss._ultFrame : "69_br_fire2"; return toW(k, BMO[k]); }; /* 火柱起點；上甩時 U.mo 在兩格嘴之間內插 */
          const fxH = (...a) => { const n = Game.fxList.length; spawnFx(...a); const f = Game.fxList.length > n ? Game.fxList[Game.fxList.length - 1] : null; if (f) (U.fxs = U.fxs || []).push(f); return f; };
          const beamOn = (white, L0) => { /* 自繪火柱：每幀改 w（長度）、facing（方向）、rot（仰俯角） */
            const m = bmo(), W5 = white && fxReady("boss5white");
            const wfo = () => { const q = bmo(), B = U.bm; return B ? { x: q.x + B.dir * Math.cos(B.rot) * 28, y: q.y + Math.sin(B.rot) * 28 } : q; }; /* v0.8.274 起點往嘴前 28px，不蓋狼臉 */
            const RG = white && fxReady("b5raygif"), FG = !white && fxReady("b5beamgif"); /* v0.8.286 GIF 循環版（prompts/5/18、19，16 格序列）優先 */
            const FS = FG && fxReady("b5beamsolid"), H0 = RG ? 560 : W5 ? 260 : FG ? 1000 : 1250; /* v0.8.288 火柱 1300→1000（使用者：再細一點） */
            const f = RG ? fxH("b5raygif", 0, m.x, m.y, { w: L0, h: H0, dur: 99, loop: true, seq: true, fps: 12, facing: Boss.facing, anchor: "l", alpha: 1, follow: wfo })
              : W5 ? fxH("boss5white", 1, m.x, m.y, { w: L0, h: H0, dur: 99, loop: true, fps: 12, facing: Boss.facing, anchor: "l", alpha: 1, follow: wfo }) /* v0.8.273 生圖白色熱線；v0.8.274 高 640→260（射線感） */
              : FS ? fxH("b5beamsolid", 0, m.x, m.y, { w: L0, h: H0, dur: 99, loop: true, seq: true, fps: 12, facing: Boss.facing, anchor: "l", alpha: 1, add: false, follow: bmo, hole: () => ({ x: Player.x, y: Player.y - 85, r: 150, a: 0.7 }) }) /* v0.8.291 主角周圍挖半透明洞；v0.8.288 不透明版（使用者：不要這麼透明、要凝實）：依亮度轉透明度、一般混色 */
              : FG ? fxH("b5beamgif", 0, m.x, m.y, { w: L0, h: H0, dur: 99, loop: true, seq: true, fps: 12, facing: Boss.facing, anchor: "l", alpha: 0.96, follow: bmo })
              : fxReady("boss5beam") ? fxH("boss5beam", 2, m.x, m.y, { w: L0, h: H0, dur: 99, loop: true, fps: 14, facing: Boss.facing, anchor: "l", alpha: 0.96, follow: bmo }) : null;
            if (f && white && !W5 && !RG) f.filter = "saturate(0.12) brightness(1.55)";
            U.bm = { f, dir: Boss.facing, L: L0, Lt: 1500, rot: 0, dmg: !white, bt: 0, hb: false, H: H0 };
            if (white && fxReady("boss5white")) { const gl = () => { const q = wfo(), B = U.bm; return B ? { x: q.x + B.dir * Math.cos(B.rot) * 45, y: q.y + Math.sin(B.rot) * 45 } : q; }; U.wglow = fxH("boss5white", 0, gl().x, gl().y, { w: 125, dur: 99, loop: true, fps: 10, c0: 2, nf: 2, alpha: 1, follow: gl }); } /* v0.8.291 白光球蓋住熱線接嘴的垂直線 */
            if (!white && U.orb && fxReady("b5gathergif")) { U.orb.dur = U.orb.age; U.orb.loop = false; const ob = () => { const q = orbAt(), d = U.bm ? U.bm.dir : Boss.facing; return { x: q.x + d * 30, y: q.y }; }; U.orb = fxH("b5gathergif", 0, ob().x, ob().y, { w: 300, dur: 99, loop: true, fps: 10, c0: 12, nf: 4, alpha: 1, follow: ob }); } /* v0.8.289 魔焰球重新放到火柱上層（原本先產生、被不透明火柱蓋住），蓋住火柱接嘴處 */
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(m.x, m.y, !!white);
            screenFlash(white ? "rgba(240,245,255,0.7)" : "rgba(210,160,255,0.55)", 0.4, 0.3); addTrauma(0.6); triggerHitstopMs(70); hapticBuzz([40, 20, 60]);
            Sound.play("execution", 0.8, white ? 0.7 : 0.5); Sound.play("m_roar", 1.0, white ? 0.72 : 0.85);
          };
          const killCp = () => { if (U.cpFx) { U.cpFx.dur = U.cpFx.age + 0.15; U.cpFx.loop = false; } U.cpFx = null; U.cp = null; };
          const beamOff = () => { killCp(); if (U.wglow) { U.wglow.dur = U.wglow.age + 0.25; U.wglow.loop = false; U.wglow = null; } if (U.orb) { U.orb.dur = U.orb.age + 0.35; U.orb.loop = false; U.orb = null; } /* 火柱噴完：嘴邊魔焰球收掉 */ const B = U.bm; if (!B) return; if (B.f) { B.f.dur = B.f.age + 0.3; } U.bm = null; };
          /* 背後離牆太近：先往場中挪一步，否則繞不到身後 */
          { const s = gSide(), back = s > 0 ? Boss.x - 140 : Config.worldWidth - 140 - Boss.x;
            if (back < 380) { fr("04_walk2"); U.mv = { x0: Boss.x, y0: G, x1: gClampX(Boss.x + s * (380 - back)), y1: G, t: 0, dur: 0.35, ease: "out", trail: true }; } }
          const PA = Tune.v("s5b_hold"), T0 = 0.4, T1 = T0 + CH, TH = T1 + B1, TSW = TH + PA + FRZ, TS = TSW + SW + DEC, TC = TS + 0.3, TF = TC + CH2 + FRZ;
          const R6 = (() => { const SPn = getBossSprite("boss5b"); return SPn && SPn.imgs.u5_raise6 && SPn.imgs.u5_raise6.naturalWidth; })(); /* v0.8.293 有抬頭 6 格就用 */
          at(T0, () => { U.ch = true; Boss.facing = gSide(); if (R6) { fr("u5_raise1"); } /* v0.8.294 拿掉 260ms 長疊化（使用者：淡化反而奇怪），恢復預設短淡化 */ else gFrOr("u5_lowgather", "64_br_deep"); /* v0.8.292 64／65／66 原圖嘴尖被切成直線（早期切圖），改用完整的新生圖格 */
            Game.gDimOn = true; Game.ultDimRGB = "200, 120, 255"; g.dim.push([T0, T1]); Sound.play("m_growl", 1.0, 0.85);
            hintOnce("gu5b", `魔焰獸玉｜蓄力：繞到背後躲　回頭回掃：紅圈縮到底按瞬步　白色熱線：完美招架劈開`); });
          if (R6) [2, 3, 4, 5, 6].forEach((n, i) => at(T0 + CH * (i + 1) / 6, () => { if (!U.stop) fr("u5_raise" + n); })); /* 6 格平均 */
          else [["u5_lowgather", "65_br_g1"], ["u5_turn", "66_br_g2"], ["67_br_coil2", "67_br_coil2"]].forEach((k, i) => at(T0 + CH * (i + 1) / 4, () => { if (!U.stop) gFrOr(k[0], k[1]); }));
          const orbAt = () => { const B = U.bm, q = B ? bmo() : mouth(), d = B ? B.dir : Boss.facing; return { x: q.x + d * 70, y: q.y }; }; /* v0.8.287 魔焰球：嘴前 70px（不蓋狼頭） */
          at(T0 + 0.5, () => { if (U.stop) return; const m = mouth();
            if (fxReady("b5gathergif")) { /* v0.8.287 GIF 集氣（prompts/5/20）；播到 78% 時接上「集滿脈動」循環（最後 4 格），一路留到火柱噴完 */
              fxH("b5gathergif", 0, orbAt().x, orbAt().y, { w: 400, dur: CH - 0.5, seq: true, alpha: 1, back: true, follow: orbAt }); /* v0.8.291 畫在狼後面（原本白光吃掉嘴尖，看起來像嘴被切掉） */
              at(T0 + 0.5 + (CH - 0.5) * 0.76, () => { if (U.stop) return; U.orb = fxH("b5gathergif", 0, orbAt().x, orbAt().y, { w: 300, dur: 99, loop: true, fps: 10, c0: 12, nf: 4, alpha: 1, back: true, follow: orbAt }); });
            } else {
            fxH("boss5beam", 0, m.x, m.y, { w: 340, dur: CH - 0.5, alpha: 0.95, follow: mouth });
            fxH("boss5charge", 0, m.x, m.y, { w: 620, dur: CH - 0.5, loop: true, fps: 9, c0: 0, nf: 3, alpha: 0.9, follow: mouth }); }
            Sound.play("c_gather", 0.9, 0.8); Sound.play("peril", 0.8, 0.45); hapticBuzz([20, 20, 30]); });
          at(T1 - 0.3, () => { if (U.stop) return; const m = mouth(); fxH("boss5charge", 1, m.x, m.y, { w: 460, dur: 0.3, alpha: 0.95, follow: mouth }); Sound.play("assist", 0.7, 1.6); hapticBuzz(30); });
          at(T1, () => { Boss._xfDur = 0; if (U.stop) return; U.ch = false; Game.gDimOn = false; gFrOr("u5_turn", "69_br_fire2"); U.f0 = Boss.facing; beamOn(false, 200);
            if (fxReady("boss5charge")) spawnFx("boss5charge", 2, Boss.x + Boss.facing * 464, Boss.y - 280, { w: 800, dur: 0.55, facing: Boss.facing, alpha: 0.95 }); });
          at(TH, () => { if (U.stop) return; /* v0.8.278 回頭前：暗場＋鏡頭拉近（火柱照噴、不再扣血）→ 時停 → 閃光 → 回頭；回頭掠過鏡頭那一刻＝紅（只能瞬步） */
            if (U.bm) U.bm.dmg = false; U.hold = true; Game.gDimOn = true; Game.ultDimRGB = "200, 120, 255"; g.camZ = 0.08; g.camF = 0.5; g.dim.push([TH, TSW]);
            spawnFloatingText(Boss.x, G - 480, "要回頭了！", "#f0abfc", 1.0); Sound.play("m_growl", 1.0, 0.8); Sound.play("peril", 0.8, 0.6); hapticBuzz([20, 20, 30]);
            hintOnce("gu5b3", "魔焰回掃｜紅圈縮到底（火牆蓋過你）那一刻按瞬步");
            U.wh = guStrike({ x: Player.x, track: true, lock: 0, w: 99999, delay: PA + FRZ + SWI * 0.5 + CR * 0.5, kind: "red", dmg: 220, quiet: true, noDraw: true, label: "【魔焰回掃】" }); });
          at(TH + PA, () => { if (U.stop) return; Game.ultLock = true; Player.vx = 0; g.camZ = 0.11; hapticBuzz(30); }); /* 時停 */
          at(TSW, () => { if (U.stop) return; Game.ultLock = false; U.hold = false; Game.gDimOn = false; Game.ultDim *= 0.25; g.camZ = 0.1; g.camF = 0;
            Sound.play("c_shing", 1.0, 0.8); screenFlash("rgba(240,190,255,0.6)", 0.5, 0.2); /* 閃光＝出手訊號 */
            U.sw = { t: 0, crossed: false }; Sound.play("m_roar", 0.9, 0.95); });
          at(TSW + SW, () => { if (U.stop) return; U.sw = null; U.ov = null; U.dec = { t: 0 }; }); /* 火焰甩到身後：這口氣慢慢噴完 */
          at(TS, () => { if (U.stop) return; U.dec = null; beamOff(); gFrOr("u5_spent", "63_br_rec"); Sound.play("m_growl", 0.8, 1.25); /* 噴完：嘴邊殘煙、喘一口 */
            const m = bmo(); if (fxReady("boss5flame")) spawnFx("boss5flame", 3, m.x, m.y + 30, { w: 360, dur: 0.9, alpha: 0.7 }); emitDust(m.x, m.y + 20, Boss.facing, 3, 0.6); });
          at(TC, () => { if (U.stop) return; /* 低頭白色集氣（大招最後一下的統一演出） */
            Boss.facing = gSide(); gFrOr("u5_lowgather", "64_br_deep"); U.fin = true; Game.gDimOn = true; Game.ultDimRGB = "225, 235, 255"; g.camZ = 0.06; g.camF = 0.5; g.dim.push([TC, TF + DH + UP + 0.4]);
            spawnFloatingText(Boss.x, G - 500, "魔焰獸玉・終", "#e0f2fe", 1.1); Sound.play("c_gather", 1.0, 0.8); Sound.play("m_growl", 0.9, 0.7);
            if (Tune.v("gifFx") && fxReady("gathergif")) fxH("gathergif", 0, mouth().x, mouth().y, { w: 560, dur: CH2 + FRZ, loop: true, fps: 12, seq: true, alpha: 0.9, follow: mouth });
            else if (fxReady("boss5charge")) { const f = fxH("boss5charge", 0, mouth().x, mouth().y, { w: 560, dur: CH2 + FRZ, loop: true, fps: 9, c0: 0, nf: 3, alpha: 0.9, follow: mouth }); if (f) f.filter = "saturate(0.1) brightness(1.5)"; }
            if (fxReady("boss5white")) { const fo = () => { const m = mouth(); return { x: m.x + Boss.facing * 70, y: m.y + 10 }; }; fxH("boss5white", 0, fo().x, fo().y, { w: 300, dur: CH2 + FRZ, alpha: 1, follow: fo }); } /* v0.8.274 集氣球移到嘴前、縮小，不蓋狼臉 */ /* v0.8.273 生圖白色集氣（4 格長大） */
            else if (fxReady("boss5beam")) { const f = fxH("boss5beam", 0, mouth().x, mouth().y, { w: 280, dur: CH2 + FRZ, alpha: 0.95, follow: mouth }); if (f) f.filter = "saturate(0.1) brightness(1.6)"; } });
          at(TF - FRZ, () => { if (U.stop) return; Boss.facing = gSide(); Game.ultLock = true; Player.vx = 0; g.camZ = 0.1; hapticBuzz(30); }); /* 時停 */
          at(TF, () => { if (U.stop) return; /* 閃光＝出手：白色光焰柱先朝下打地 */
            Game.ultLock = false; Sound.play("c_shing", 1.0, 0.85); screenFlash("rgba(245,250,255,0.7)", 0.5, 0.2);
            gFrOr("u5_firedown", "69_br_fire2"); beamOn(true, 300); U.bm.rot = A0; U.dn = { t: 0, lastX: null, n: 0 };
            const m = bmo(), dx = Math.max(80, Math.abs(Player.x - m.x)), ac = Math.atan2((G - 120) - m.y, dx);
            const pc = Math.max(0.05, Math.min(0.95, Math.sqrt(Math.max(0, (A0 - ac) / (A0 - A1)))));
            guStrike({ x: Boss.x + Boss.facing * 1100, w: 2200, delay: DH + UP * pc, kind: "parry", dmg: 260, post: 0, srcBoss: true, quiet: true, noDraw: true, dodgePlain: true, label: "【白焰熱線】",
              onParry: () => { U.won = true; },
              onFire: () => {
                finish();
                if (!U.won) return;
                killCp(); U.split = { t: 0, rot: U.bm ? U.bm.rot : 0 }; Game.ultLock = true; Player.vx = 0; /* 劈開光柱：光柱停在主角身上 0.6 秒 */
                Sound.play("c_clang_big", 1.0, 0.95); triggerHitstopMs(120); Game.slowT = 0.35; Game.slowScale = 0.4; spawnFloatingText(Player.x, Player.y - 160, "〔劍劈熱線〕", "#fde047", 1.2);
                const sw = () => ({ x: Player.x + Player.facing * 30, y: Player.y - 110 });
                if (fxReady("boss5white")) { const z = 640; fxH("boss5white", 3, sw().x, sw().y, { w: z, h: z, dur: 0.75, loop: true, fps: 14, facing: U.f1, anchor: "l", alpha: 1, rot: U.split.rot * U.f1, follow: () => { const q = sw(), r = U.split ? U.split.rot : 0; return { x: q.x - U.f1 * Math.cos(r) * z * 0.39, y: q.y - Math.sin(r) * z * 0.39 }; } }); } /* v0.8.273 生圖劍劈分流（星芒在格寬 0.39） */
                else if (fxReady("boss5beam")) [-0.26, 0.26].forEach(d => { const f = fxH("boss5beam", 2, sw().x, sw().y, { w: 900, h: 700, dur: 0.75, loop: true, fps: 14, facing: U.f1, anchor: "l", alpha: 0.75, rot: ((U.split.rot + d) * U.f1), follow: sw }); if (f) f.filter = "saturate(0.12) brightness(1.55)"; });
              } });
            U.f1 = Boss.facing;
            hintOnce("gu5b2", "白焰熱線掃過你的那一刻：完美招架＝劍劈開光柱");
          });
          const rubble = (x) => { if (x < 40 || x > Config.worldWidth - 40) return; (U.rub = U.rub || []).push({ x, i: Math.floor(Math.random() * 16), f: Math.random() < 0.5 ? 1 : -1, s: 0.85 + Math.random() * 0.3 }); }; /* v0.8.278 光柱經過的地面留下碎石，到大招攻擊結束才淡掉 */
          g.draw = () => {
            const R = U.rub; if (!R || !R.length) return;
            const a = U.t < g.rest[0] ? 1 : Math.max(0, 1 - (U.t - g.rest[0]) / 0.6); if (a <= 0) return;
            const real = fxReady("boss5rubble"), ph = !real && fxReady("b5rockgif"); if (!real && !ph) return;
            const img = fxSheet(real ? "boss5rubble" : "b5rockgif").img;
            ctx.save(); ctx.globalAlpha = a * (real ? 1 : 0.16); if (ph) ctx.globalCompositeOperation = "lighter";
            for (const r of R) { const w = 270 * r.s, k = real ? r.i : 10 + (r.i % 2); /* 佔位：碎石動圖第 9～11 格（地面殘煙碎石） */
              const h = real ? w : w * 0.5625, foot = real ? 250 / 256 : 228 / 256; /* v0.8.279 生圖碎石：地面帶在格內 y155～250，上緣比地平線高約 30px、往下延伸 */
              ctx.save(); ctx.translate(r.x, G + (real ? 0.25 * w : 6)); ctx.scale(r.f, 1); ctx.drawImage(img, (k % 4) * 256, Math.floor(k / 4) * 256, 256, 256, -w / 2, -h * foot, w, h); ctx.restore(); }
            ctx.restore();
          };
          const erupt = (x, big) => { /* 沿地面炸出碎石（演出，不扣血） */
            if (x < 60 || x > Config.worldWidth - 60) return;
            emitDust(x, G, -1, 3, big ? 1.8 : 1.3); emitDust(x, G, 1, 3, big ? 1.8 : 1.3);
            if (fxReady("b5rockgif")) { const w = big ? 720 : 420; spawnFx("b5rockgif", 0, x, groundFxY("b5rockgif", 0, w * 0.5625), { anchor: "b", w, h: w * 0.5625, dur: 0.95, seq: true, facing: Math.random() < 0.5 ? 1 : -1 }); } /* v0.8.273 生圖碎石炸裂 */
            else if (fxReady("heavyhit")) spawnFx("heavyhit", big ? 3 : 2, x, groundFxY("heavyhit", big ? 3 : 2, big ? 520 : 380), { anchor: "b", w: big ? 520 : 380, dur: 0.55, facing: U.f1 || 1 });
            if (big && fxReady("boss5white")) spawnFx("boss5white", 2, x, groundFxY("boss5white", 2, 520), { anchor: "b", w: 520, dur: 0.5 }); /* 打地爆光 */
            else if (fxReady("wolf2") && !fxReady("b5rockgif")) spawnFx("wolf2", 3, x, groundFxY("wolf2", 3, big ? 460 : 320), { anchor: "b", w: big ? 460 : 320, dur: 0.45 });
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
              if (Stage1GL.spawnFissure) Stage1GL.spawnFissure(x, G, big ? 3.2 : 1.9, { col: [0.72, 0.90, 1.0], dur: big ? 2.0 : 1.4 });
              if (big) Stage1GL.onBossImpact(x, G - 30, false);
              else Stage1GL.onSparks(x, G - 25, "block", U.f1 || 1);
            }
            triggerShake(0, 0.25, big ? 20 : 9, 0.18);
          };
          function finish() { U.fin = false; Game.gDimOn = false; Game.ultDim *= 0.25; g.camZ = 0.06; g.camF = 0; screenFlash("rgba(245,250,255,0.75)", 0.7, 0.35); addTrauma(0.45); triggerHitstopMs(100); }
          g.cue = () => { /* 火柱沒有 guStrike：自訂紅圈倒數（站在會被噴到的那一側才顯示） */
            if (U.stop) return null;
            const side = Player.x >= Boss.x ? 1 : -1, near = Math.abs(Player.x - Boss.x) < 1700;
            if (U.ch && U.t > T1 - 1.0 && near && side === Boss.facing) return { tl: T1 - U.t, row: 1 };
            return null;
          };
          g.drawTop = () => { /* v0.8.271 橫掃回頭掠過鏡頭：一面火牆從前方往身後橫掃過整面螢幕（螢幕座標；紅圈倒數畫在它上面）；v0.8.278 畫到離屏畫布，主角周圍挖半透明洞 */
            const O = U.ov, T = ctx.getTransform();
            if (O && O.k >= 0.01 && U.sw) {
              const cv = ctx.canvas, W = cv.width, H = cv.height, cx = W / 2 + U.f0 * O.s * W * 2.2, ww = W * 1.7, x0 = cx - ww / 2; /* 從前方那側掃進、身後那側掃出（s：0.6→−0.6） */
              const oc = U.oc || (U.oc = document.createElement("canvas")); if (oc.width !== W || oc.height !== H) { oc.width = W; oc.height = H; }
              const c = oc.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.clearRect(0, 0, W, H);
              const gr = c.createLinearGradient(x0, 0, x0 + ww, 0);
              gr.addColorStop(0, "rgba(90, 10, 90, 0)"); gr.addColorStop(0.22, "rgba(120, 20, 120, 0.85)"); gr.addColorStop(0.5, "rgba(255, 140, 225, 0.95)"); gr.addColorStop(0.78, "rgba(120, 20, 120, 0.85)"); gr.addColorStop(1, "rgba(90, 10, 90, 0)");
              c.globalAlpha = O.k * (fxReady("b5washgif") ? 0.55 : 1); c.fillStyle = gr; c.fillRect(0, 0, W, H);
              if (fxReady("b5washgif")) { /* v0.8.273 生圖火牆（GIF 16 格：左進右出）：s 0.6→−0.6 對應第 0→15 格；噴火方向朝右時左右翻轉 */
                const img = fxSheet("b5washgif").img, idx = Math.max(0, Math.min(15, Math.floor((0.6 - O.s) / 1.2 * 16)));
                c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, 0.35 + O.k);
                c.translate(U.f0 > 0 ? W : 0, 0); c.scale(U.f0 > 0 ? -1 : 1, 1); c.drawImage(img, (idx % 4) * 256, Math.floor(idx / 4) * 256, 256, 256, 0, 0, W, H); c.restore();
              } else if (fxReady("boss5beam")) { const img = fxSheet("boss5beam").img, c0 = Math.floor(performance.now() / 70);
                c.globalCompositeOperation = "lighter";
                for (let i = 0; i < 3; i++) { const cc = (c0 + i) % 4, y = H * (0.2 + 0.32 * i);
                  c.save(); c.globalAlpha = O.k * 0.85; c.translate(x0 + (i % 2 ? ww : 0), y); c.scale(i % 2 ? -1 : 1, 1); c.drawImage(img, cc * 256, 2 * 256, 256, 256, 0, -H * 0.9, ww, H * 1.8); c.restore(); } }
              { const q = T.transformPoint(new DOMPoint(Player.x, Player.y - 80)), r = 170 * T.a; /* 主角周圍挖洞：中心只留 30% 火 */
                c.globalCompositeOperation = "destination-out"; c.globalAlpha = 1; const hg = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
                hg.addColorStop(0, "rgba(0,0,0,0.7)"); hg.addColorStop(0.6, "rgba(0,0,0,0.55)"); hg.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = hg; c.fillRect(q.x - r, q.y - r, r * 2, r * 2); }
              ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(oc, 0, 0); ctx.restore();
            }
            const w = U.wh; /* v0.8.278 回頭前就在主角身上亮紅圈（最後 0.35 秒交給標準縮圈倒數） */
            if (w && !w.done && GU.hz.includes(w) && w.delay - w.t > 0.35) {
              const pu = 0.5 + 0.5 * Math.sin(performance.now() / 90);
              ctx.save(); ctx.strokeStyle = `rgba(248, 113, 113, ${0.55 + 0.35 * pu})`; ctx.lineWidth = 5; ctx.shadowColor = "#ef4444"; ctx.shadowBlur = 14;
              ctx.beginPath(); ctx.arc(Player.x, Player.y - 70, 78 + 6 * pu, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
            }
          };
          g.tick = (dt) => {
            gMove(U, dt);
            if (U.fin) Game.ultDimY = mouth().y; else if (U.hold) Game.ultDimY = bmo().y;
            const B = U.bm;
            if (U.sw && B) { /* 橫掃回頭：s 由 1 → −1（cos），|s|＝火柱可見長度，過 0＝掠過鏡頭、頭轉向身後 */
              const S = U.sw; S.t += dt; const hi = SWI * 0.5, tt = S.t; /* v0.8.274 三段：起步慢（s 1→0.6）→ 掠過鏡頭等速 CR 秒（0.6→−0.6，使用者調參定案 1.5 秒）→ 甩到身後變慢（−0.6→−1） */
              const s = tt < hi ? 1 - 0.4 * Math.pow(tt / hi, 2) : tt < hi + CR ? 0.6 - 1.2 * (tt - hi) / CR : -1 + 0.4 * Math.pow(1 - Math.min(1, (tt - hi - CR) / hi), 2);
              B.dir = s >= 0 ? U.f0 : -U.f0; B.L = B.Lt = 1500; Boss.facing = B.dir; /* v0.8.271 不再縮短：轉向鏡頭時火牆糊滿整面螢幕（drawTop），最濃時在幕後轉到身後 */
              const kk = Math.max(0, 1 - Math.abs(s) / 0.6); U.ov = { k: kk * kk * (3 - 2 * kk), s };
              if (U.ov.k > 0.5) { Game.camera.trauma = Math.max(Game.camera.trauma || 0, 0.55); if (!S.wh) { S.wh = true; Sound.play("c_dash_heavy", 1.0, 0.7); hapticBuzz([30, 20, 60]); } }
              if (!S.crossed && s < 0) { S.crossed = true; ghost("#f0abfc", 3, 34, 200, 0, 1.0, U.f0); const m = bmo(); /* v0.8.277 轉身：原本朝向的剪影往原方向甩出 */ /* 掠過鏡頭：口部大閃光 */
                if (fxReady("boss5charge")) spawnFx("boss5charge", 1, m.x, m.y, { w: 820, dur: 0.35, alpha: 1 }); screenFlash("rgba(230,180,255,0.55)", 0.45, 0.22); addTrauma(0.4); hapticBuzz(40); Sound.play("execution", 0.7, 0.7); }
            }
            if (B) {
              B.L += (B.Lt - B.L) * Math.min(1, dt * 16);
              let str = 1; if (U.dec) { U.dec.t += dt; const q = Math.min(1, U.dec.t / DEC); str = (1 - q) * (1 - q) * (0.82 + 0.18 * Math.sin(U.dec.t * 47)); B.Lt = 1500 * (0.5 + 0.5 * (1 - q)); } /* 衰弱：變細、變淡、變短、閃爍 */
              B.str = str;
              if (B.f) { B.f.w = B.L; B.f.h = B.H * Math.max(0.45, Math.min(1, Math.sqrt(B.L / 1500))) * (1 + (U.sw && U.ov ? U.ov.k * 1.1 : 0)) * (0.3 + 0.7 * Math.sqrt(str)); B.f.alpha = 0.96 * (0.2 + 0.8 * Math.sqrt(str)); B.f.facing = B.dir; B.f.rot = B.rot * B.dir; } /* 轉向鏡頭時火柱變粗 */
              Game.camera.trauma = Math.max(Game.camera.trauma || 0, 0.28 * B.str);
              if (B.dmg && B.str > 0.2 && Player.state !== "execution") { /* 水平火柱：頂天、從嘴往前 L 的範圍持續傷害（每 0.3 秒） */
                const m = bmo(), lo = Math.min(m.x, m.x + B.dir * B.L), hi = Math.max(m.x, m.x + B.dir * B.L);
                B.hc = Math.max(0, (B.hc || 0) - dt);
                if (Player.x >= lo && Player.x <= hi && Player.invulnTimer <= 0 && !(Player.hurtInv > 0) && B.hc <= 0) { /* v0.8.278 碰到火柱＝正式受擊：硬直、往火外擊飛 */
                  B.hc = 0.7; const kd = Player.x >= m.x ? 1 : -1;
                  if (ultHardBlock(120, kd, "【硬接火柱】")) Player.vx = kd * 520;
                  else { takeDamage(bossDmg(120), kd, "【魔焰灼身】"); Player.vx = kd * 900; Player.vy = Math.min(Player.vy || 0, -380); }
                }
              }
            }
            if (U.dn && B) { /* 白色光焰柱：朝下打地 DH 秒 → 上甩 UP 秒（角度 A0→A1，二次加速）；沿地面炸碎石 */
              const D = U.dn; D.t += dt;
              if (U.split) { B.rot = U.split.rot; const dx = Math.abs(Player.x - bmo().x); B.Lt = Math.max(120, dx / Math.max(0.2, Math.cos(B.rot)) - 20); /* 被劍擋住：光柱只到主角 */
                U.split.t += dt; U.split.st = (U.split.st || 0) - dt;
                if (U.split.st <= 0) { U.split.st = 0.06; spawnSparks(Player.x + Player.facing * 30, Player.y - 110, "block", Player.facing); Sound.play("block", 0.5, 0.8 + Math.random() * 0.2); triggerShake(0, 0.2, 8, 0.1); hapticBuzz(15); }
                if (U.split.t >= 0.6) { /* 劈開到底：光柱崩散、狼王破防 */
                  U.split = null; U.dn = null; U.mo = null; Game.ultLock = false; beamOff(); (U.fxs || []).forEach(f => { if (f.anchor === "l") f.dur = f.age + 0.2; });
                  const m = bmo(); if (fxReady("boss5charge")) spawnFx("boss5charge", 1, m.x, m.y, { w: 640, dur: 0.4 }); if (fxReady("spark")) spawnFx("spark", 3, Player.x, Player.y - 110, { w: 520, dur: 0.45 });
                  if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onBeamSplit) Stage1GL.onBeamSplit(Player.x, Player.y - 110, U.f1 || Player.facing);
                  Sound.play("execution", 1.0, 0.65); Sound.play("m_roar", 1.0, 1.3); addTrauma(0.6); triggerHitstopMs(110);
                  Boss.hp = Math.max(1, Boss.hp - 100); damageBossPosture(60, "【劍劈熱線】架勢 +"); showBanner("劍劈熱線", "以　小　博　大", 1200, "#e0f2fe");
                  gFrOr("u5_recoil", "16_stagger"); at(U.t + 0.7, () => fr("16_stagger")); g.rest = [U.t + 0.1, 3.2]; g.restText = "〔熱線被劈散・狼王破防〕";
                }
                return;
              }
              const p = Math.max(0, Math.min(1, (D.t - DH) / UP)); B.rot = A0 + (A1 - A0) * p * p;
              { const want = B.rot > 0.3 ? "u5_firedown" : B.rot > -0.25 ? "u5_turn" : "u5_fireup"; /* v0.8.276 依光柱角度換頭：朝下 → 平噴 → 抬頭；起點＝當下那張圖的嘴（原本兩格嘴之間內插、頭卻在 45% 一次跳，光柱與頭各自往上） */
                if (Boss._ultFrame !== want) { ghost("#e0e7ff", 2, -24, -60, 140, 2.0); gFrOr(want, Boss._ultFrame); } U.mo = null; } /* 抬頭：舊姿勢殘影往下、往後沉 */
              if (B.rot > 0.06) { const m = bmo(), cx = m.x + U.f1 * ((G - m.y) / Math.tan(B.rot)); /* 光柱與地面交點 */
                U.cp = { x: cx, y: G }; U.cpx = cx;
                if (!U.cpFx && fxReady("boss5white")) U.cpFx = fxH("boss5white", 2, cx, groundFxY("boss5white", 2, 380), { anchor: "b", w: 380, dur: 99, loop: true, fps: 16, c0: 1, nf: 3, follow: () => ({ x: U.cpx, y: groundFxY("boss5white", 2, 380) }) }); /* v0.8.278 落點持續爆光 */
                if (D.lastX == null) { D.lastX = cx; erupt(cx, true); rubble(cx); Sound.play("b3_plunge", 0.9, 0.7); }
                else while (Math.abs(cx - D.lastX) >= 65) { D.lastX += Math.sign(cx - D.lastX) * 65; D.k2 = (D.k2 || 0) + 1; if (D.k2 % 2 === 0) { erupt(D.lastX, false); rubble(D.lastX); } else emitDust(D.lastX, G, U.f1 || 1, 2, 0.9); if ((D.n = (D.n || 0) + 1) % 3 === 0) Sound.play("b3_plunge", 0.6, 0.85 + Math.random() * 0.2); } }
              else killCp();
              if (D.t >= DH + UP + 0.3) { U.dn = null; U.mo = null; beamOff(); if (!U.won) { gFrOr("u5_spent", "63_br_rec"); g.rest = [U.t + 0.3, 1.5]; } }
            }
          };
          return g;
      };
