      /* 第 3 關大招灰盒與正式時間軸（自 57_gult.js 拆分） */
        /* ===== v0.8.209 第 3 關新大招灰盒（取代寒川十字／玄鐵龍捲；關鍵格先借現有圖，圈與波是程式畫的佔位） ===== */
        /* 一階段雙劍「寒川影殺」：貼身快速四連斬 → 化影消失、從背後背刺（要先轉身面向才擋得到）→ 現身空中斜落刺 → 十字收尾。
           七刀全部可完美招架（post 4／5／10，完美招架實際加倍＝每刀架勢 +8～10、收尾 +20，七刀共 62）；瞬步只是躲開；七刀全完美＝莫寒川踉蹌 2.6 秒 */
      GULT.g_s3a = (U) => {
          const ev = [], G = Config.groundY, D = 0.45; U.pp = 0;
          const fr = (k) => { Boss._ultFrame = k; }, ok = () => { U.pp++; }, kS = bossVis(Stages[Boss.stageId]).k;
          const shd = (row, x, y, w, o) => { if (fxReady("boss3shadow")) spawnFx("boss3shadow", row, x, y, Object.assign({ w, h: w, dur: 0.45 }, o || {})); }; /* v0.8.216 生圖 boss3shadow：0 化影、1 現身、2 落刺光痕、3 落地爆光 */
          ev.push([0, () => fr("61_ua_guard")]);
          ev.push([1.2, () => hintOnce("gu3a", "寒川影殺｜每刀都能完美招架　他消失＝從背後來，先轉身")]);
          ev.push([0.55, () => { U.follow = 125; fr("23_x_wind"); Sound.play("c_dash_light", 0.85, 1.0); }]);
          let t = gChain(ev, 0.65 - 0.40, [0.40, 0.40, 0.36, 0.36], (i) => guStrike({ x: Player.x, track: true, lock: 0.15, w: 200, delay: D, kind: "parry", dmg: 72, post: 4, srcBoss: true, label: "【影殺連斬】", quiet: true, onParry: ok,
            onFire: () => { fr(["us1_strike1", "us2_strike2", "us3_strike3", "us4_strike4"][i]); Boss._kickMs = performance.now(); Sound.play("c_slash_light", 0.8, 1 + i * 0.06); if (fxReady("boss3fx")) spawnFx("boss3fx", 0, Boss.x + Boss.facing * 110, Boss.y - 120, { w: 300, dur: 0.18, facing: Boss.facing }); } }));
          { const T0 = 0.65 - 0.40, gp = [0.40, 0.40, 0.36, 0.36], AN = [null, "ua2_wind2", null, "us5_crouch"]; let c = T0; /* v0.8.245 起手格：第 2 刀前低身沉劍、第 4 刀前蹲身收劍（出手前 0.15 秒換上，前一刀出手格先停 0.2 秒以上） */
            gp.forEach((g2, i) => { c += g2; if (AN[i]) { const k = AN[i]; ev.push([c + D - 0.15, () => fr(k)]); } }); }
          t += D; /* 第 4 刀命中時刻 */
          ev.push([t + 0.18, () => fr("us5_crouch")]); /* v0.8.245 原本 0.04 秒就換掉，第 4 刀雙刺幾乎看不到 */
          ev.push([t + 0.22, () => { /* 化影：背後出現影子 0.65 秒後背刺 */
            U.follow = 0; shd(0, Boss.x, Boss.y - 20, 560 * kS * 0.95, { anchor: "b" }); gVanish(true); const side = -Player.facing;
            spawnFloatingText(Player.x, Player.y - 150, "背後！", "#fde047", 0.9); Sound.play("c_vanish", 0.85, 1.0);
            guStrike({ x: Player.x, track: true, lock: 0.2, w: 200, delay: 0.65, kind: "parry", needFace: true, ghost: true, side, srcOff: 120, shape: "cross", dmg: 88, post: 5, label: "【背刺】", onParry: ok,
              onFire: (h) => { Boss.x = gClampX(h.x + h.side * 120); gVanish(false); Boss.facing = -h.side; fr("us6_back"); shd(1, Boss.x, Boss.y - 20, 560 * kS * 0.95, { anchor: "b", dur: 0.35 }); Sound.play("c_appear_stab", 0.95, 1.0); } });
          }]);
          t += 0.22 + 0.65;
          ev.push([t + 0.2, () => { shd(0, Boss.x, Boss.y - 20, 560 * kS * 0.95, { anchor: "b" }); gVanish(true); }]);
          ev.push([t + 0.35, () => { /* 現身空中 → 斜落刺 */
            Boss._introHide = false; Boss._ultAir = true; fr("us7_dive"); Boss.x = gClampX(Player.x - Player.facing * 60); Boss.y = G - 330; Boss.facing = gSide(); shd(1, Boss.x, Boss.y - 150, 420, { dur: 0.3 }); shd(2, Boss.x + Boss.facing * 110, G - 190, 440, { dur: 0.7, facing: Boss.facing }); Sound.play("c_vanish", 0.6, 1.25);
            U.air = guStrike({ x: Player.x, track: true, lock: 0.25, w: 210, delay: 0.7, kind: "parry", shape: "pillar", dmg: 88, post: 5, label: "【落影刺】", onParry: ok,
              onFire: (h) => { U.air = null; Boss.x = gClampX(h.x - Boss.facing * 70); Boss.y = G; Boss._ultAir = false; fr("us8_land"); shd(3, Boss.x + Boss.facing * 60, groundFxY("boss3shadow", 3, 520), 520, { anchor: "b", dur: 0.5 }); if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(Boss.x + Boss.facing * 60, G - 40, false); triggerShake(0, 0.35, 16, 0.2); Sound.play("c_stab_ground", 0.95, 1.0); } });
          }]);
          t += 0.35 + 0.7;
          ev.push([t + 0.2, () => { /* 十字收尾：舉劍停一拍（遲刃）再合擊 */
            U.follow = 150; fr("74_ua_r1"); Sound.play("b3_draw", 0.8, 1.0);
            guStrike({ x: Player.x, track: true, lock: 0.2, w: 300, delay: 0.8, kind: "parry", dmg: 120, post: 10, srcBoss: true, label: "【寒川十字】", onParry: ok,
              onFire: () => { U.follow = 0; fr("77_ua_x"); Sound.play("s3_cross", 1.0, 1.0); if (fxReady("boss3ult")) { spawnFx("boss3ult", 0, Boss.x + Boss.facing * 150, Boss.y - 140, { w: 480, h: 480, dur: 0.24, nf: 3, facing: Boss.facing }); spawnFx("boss3ult", 1, Boss.x + Boss.facing * 150, Boss.y - 190, { w: 300, h: 560, dur: 0.24, nf: 3, facing: Boss.facing }); } } });
          }]);
          ev.push([t + 0.45, () => fr("75_ua_r2")]);
          t += 0.2 + 0.8;
          const g = { ev, dim: [[0, 0.6]], rest: [t + 0.3, 1.2], restText: "〔收劍喘息〕" };
          ev.push([t + 0.25, () => {
            if (U.pp >= 7) { g.rest = [t + 0.3, 2.6]; g.restText = "〔七劍盡破・莫寒川踉蹌！〕"; fr("67_ua_recoil"); damageBossPosture(15, null); triggerHitstopMs(100); addTrauma(0.45); Sound.play("mikiri", 1.0, 0.8); Boss.x = gClampX(Boss.x - Boss.facing * 90); }
            else fr("66_ua_pant");
          }]);
          g.tick = (dt) => {
            Game.ultNoFace = GU.hz.some(h => h.needFace && !h.done); /* 背刺期間：招架不自動轉身 */
            if (U.follow) { const s = gSide(); Boss.facing = s; Boss.x += (gClampX(Player.x - s * U.follow) - Boss.x) * Math.min(1, dt * 11); }
            if (U.air) { const p = Math.min(1, U.air.t / U.air.delay); Boss.x += (U.air.x - Boss.facing * 70 - Boss.x) * Math.min(1, dt * 8); Boss.y = G - 330 * (1 - p * p * p); }
          };
          return g;
      };
        /* 二階段重劍「千鈞鎖脈」（v0.8.235 使用者定案，拿掉光壁與蓄力斬破陣）：
           ① 不論距離，空洞騎士式衝刺到主角背後斬 ×2（0.55／0.50 秒，要轉身招架）；
           ② 舉重劍過頭 0.4 秒＋集氣 1.2 秒，期間腰間兩把輕劍輪流飛向主角（腰高、招架或瞬步；離他 >450px 飛更快更密＝不能跑遠）；
           ③ 頂點劍閃 0.25 秒 → 下揮（人在遠處先衝刺貼上）：完美招架＝踉蹌 3 秒＋架勢 +20；瞬步＝閃過無獎勵；普通格擋＝扣 150 擊飛；沒擋＝max(400, 當前血量×75%)（無視受擊無敵、低於 400 致死）＋擊飛。
           大招期間架勢最多 95%（capPost）。飛劍是程式畫的佔位（待生圖）。 */
      GULT.g_s3b = (U) => {
          const ev = [], G = Config.groundY;
          const fr = (k) => { Boss._ultFrame = k; };
          const D1 = Tune.v("s3b_d1"), D2 = Tune.v("s3b_d2"), CH = Tune.v("s3b_charge"), FL = Tune.v("s3b_flash"), SG = Tune.v("s3b_swGap"); /* v0.8.237 時間可在調參面板改 */
          const T1 = 0.25, T2 = T1 + D1 + 0.25, T3 = T2 + D2 + 0.3; /* 第一刀衝刺、第二刀衝刺、舉劍集氣 */
          const g = { ev, dim: [[0, 0.5], [T3, T3 + CH + 0.3]], rest: [99, 1.5], restText: "〔收劍喘息〕" };
          U.ph = "open"; U.follow = 0; U.capPost = true; /* 大招進行中架勢最多 95%：要靠最後一刀完美招架才破 */
          /* 力量感：命中頓幀、震屏、鏡頭推近；lunge＝往主角踏步（最近停在主角前 150px） */
          const impact = (lunge, stopMs, shk, zoom) => {
            const s = gSide(); Boss.facing = s; Boss.x = gClampX(Player.x - s * Math.max(150, Math.abs(Player.x - Boss.x) - lunge)); U.hold = 0.22;
            triggerHitstopMs(stopMs); triggerShake(s, 0.3, shk, 0.18); addTrauma(shk / 80);
            Game.camera.zoom = Math.max(Game.camera.zoom, Game.camera.targetZoom + zoom);
          };
          /* 空洞騎士式衝刺：dur 秒內真的移動到 x，沿路留單色剪影殘影（同主角瞬步的 Game.afterimages） */
          const dashTo = (x, dur, next) => { /* v0.8.240 衝刺用生圖 qj1_dash，煞停 qj2_stop 0.12 秒再接 next；起點衝刺光痕（boss3fly 列 3）＋墨煙（ink2 列 2） */
            const fc = x >= Boss.x ? 1 : -1; U.dash = { x0: Boss.x, x1: gClampX(x), t: 0, dur, gt: 0, next: next || null }; Boss.facing = fc; U.hold = dur + 0.15; Sound.play("c_dash_heavy", 0.95, 1.0);
            if (next) fr("qj1_dash");
            if (fxReady("boss3fly")) spawnFx("boss3fly", 3, Boss.x + fc * 140, Boss.y - 150, { w: 420, dur: 0.25, facing: fc });
            if (fxReady("ink2")) spawnFx("ink2", 2, Boss.x + fc * 60, Boss.y - 130, { w: 380, dur: 0.45, add: false, alpha: 0.55, back: true, facing: fc });
            else if (fxReady("spark")) spawnFx("spark", 1, Boss.x, G - 10, { w: 160, dur: 0.25 }); };
          /* 繞背：不論多遠，都衝到主角面向的反方向 170px（背後貼場邊就改正面） */
          const blink = () => {
            const back = -Player.facing; let x = Player.x + back * 170; if (x < 140 || x > Config.worldWidth - 140) x = Player.x - back * 170;
            const far = Math.abs(x - Boss.x); dashTo(x, Math.min(0.24, 0.12 + far / 9000), Boss._ultFrame); U.follow = 170;
            if ((x - Player.x) * Player.facing < 0) spawnFloatingText(Player.x, Player.y - 150, "背後！", "#fde047", 0.7);
          };
          const strike = (delay, dmg, post, hit, fire, extra) => guStrike(Object.assign({ x: Player.x, track: true, lock: Math.min(0.2, delay * 0.45), w: 260, delay, kind: "parry", dmg, post, srcBoss: true, quiet: true, label: "【千鈞鎖脈】",
            onFire: () => { fr(hit); Boss._kickMs = performance.now(); fire(); } }, extra || {}));
          ev.push([0, () => { fr("uc8_command"); Boss.facing = gSide(); Sound.play("b3_draw", 0.9, 1.0);
            hintOnce("gu3b3", "千鈞鎖脈｜背後先轉身　飛劍擋或閃　劍閃完美招架"); }]);
          /* 第一、二刀：繞背斬（要轉身招架） */
          ev.push([T1, () => { U.ph = "chain"; fr("hs1_wind"); blink();
            strike(D1, 85, 8, "hs3_hit", () => { impact(40, 60, 14, 0.03); Sound.play("c_swing_heavy", 0.9, 1.05); Sound.play("hit", 0.5, 0.8); }, { needFace: true, label: "【背後斬】" }); }]);
          ev.push([T2, () => { fr("26_charge_wind"); blink();
            strike(D2, 95, 10, "27_charge_hit", () => { impact(50, 70, 18, 0.04); Sound.play("c_swing_heavy", 1.0, 0.95); Sound.play("hit", 0.6, 0.7); }, { needFace: true, label: "【背後斬】" }); }]);
          /* 第三刀 千鈞一擊：舉劍 0.4 → 集氣 1.2（雙劍輪流飛向主角）→ 頂點劍閃停 0.25 → 用力下揮 */
          /* v0.8.239 千鈞一擊演出（使用者：要像第 5 關噴火一樣有力）：全畫面暗場＋冷白光暈聚在劍上、鏡頭拉近對準他、
             劍尖聚光（光點往劍收）→ 劍閃光圈 → 砸下：縱向光柱＋地面衝擊波＋亮暗閃＋暗場瞬間放開。
             專屬特效圖 boss3charge（0 聚光、1 劍閃光圈、2 縱劈光柱、3 地裂衝擊）還沒生，先借第 5 關 boss5charge（0、1、2）＋boss3shadow 列 3。 */
          const CF = (Stages[3].fxSheets || []).includes("boss3charge") ? "boss3charge" : "boss5charge";
          const tip = () => ({ x: Boss.x + Boss.facing * 40, y: Boss.y - 340 });
          g.camZ = 0.12;
          ev.push([T3, () => { U.ph = "charge"; U.follow = 0; fr("qj3_raise"); Boss.facing = gSide(); Sound.play("c_gather", 1.0, 1.0); spawnFloatingText(Boss.x, Boss.y - 280, "千鈞一擊！", "#fca5a5", 1.0);
            g.camZ = 0.22; g.camF = 0.72; Game.gDimOn = true; Game.ultDimRGB = "175, 215, 255"; Game.ultDimY = Boss.y - 330;
            if (Tune.v("gifFx") && fxReady("gathergif")) { const p0 = tip(); spawnFx("gathergif", 0, p0.x, p0.y, { w: 600, dur: CH - FL, loop: true, fps: 12, seq: true, alpha: 0.9, follow: tip }); } /* v0.8.243 GIF 轉的 16 格無縫循環集氣 */
            else if (fxReady(CF)) { const p0 = tip(); spawnFx(CF, 0, p0.x, p0.y, { w: 560, dur: CH - FL, loop: true, fps: 9, c0: 0, nf: 3, alpha: 0.9, follow: tip }); }
            strike(CH, 320, 40, "qj5_cleave", () => { U.capPost = false; impact(65, 160, 42, 0.16); hapticBuzz([80, 25, 120]);
              Sound.play("c_slam_huge", 1.0, 0.92); Sound.play("execution", 0.55, 0.62);
              Game.gDimOn = false; Game.ultDim = U.won ? Game.ultDim * 0.25 : Math.max(Game.ultDim, 0.72); g.camZ = 0.16; screenFlash("rgba(235,245,255,0.88)", 0.82, 0.42); addTrauma(0.75); /* 暗場短暫停留再放開＋強閃白 */
              if (!U.won && !Game.defeated) { Game.slowT = Math.max(Game.slowT, 0.26); Game.slowScale = Math.min(Game.slowScale || 1, 0.42); }
              const ix = Boss.x + Boss.facing * 150; inkBurst(ix, G - 140, 300, 0.45, 1);
              emitDust(ix, G, 1, 8, 1.9); emitDust(ix, G, -1, 8, 1.9);
              if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onQianJunCleave(ix, G, Boss.facing, !!U.won);
              if (fxReady("ink2")) spawnFx("ink2", 3, ix, groundFxY("ink2", 3, 740), { anchor: "b", w: 740, dur: 0.72, add: false, alpha: 0.75, back: true, facing: Boss.facing });
              if (CF === "boss3charge" && fxReady(CF)) spawnFx(CF, 3, ix, groundFxY(CF, 3, 820), { anchor: "b", w: 820, dur: 0.72, facing: Boss.facing });
              if (fxReady("heavyhit")) spawnFx("heavyhit", 3, ix, groundFxY("heavyhit", 3, 640), { anchor: "b", w: 640, dur: 0.65, facing: Boss.facing }); /* v0.8.242 重劍砸地光塵 */
              if (CF === "boss3charge" && fxReady(CF)) spawnFx(CF, 2, ix, groundFxY(CF, 2, 1120), { anchor: "b", w: 920, h: 1120, dur: 0.60, facing: Boss.facing, alpha: 1 }); /* 縱劈光柱 */
              else if (fxReady("spark")) spawnFx("spark", 3, ix, G - 200, { w: 620, dur: 0.45, alpha: 0.9 });
              if (fxReady("boss3shadow")) spawnFx("boss3shadow", 3, Boss.x + Boss.facing * 120, groundFxY("boss3shadow", 3, 560), { anchor: "b", w: 560, dur: 0.5, facing: Boss.facing }); },
              { w: 300, lock: 0.25, blockDmg: 150, hpPct: 0.75, minDmg: 320 /* 乘 BOSS_DMG_K(1.25)＝實傷 400 */, ignoreHurtInv: true, dodgePlain: true, label: "【千鈞一擊】",
              onParry: () => { U.won = true; U.capPost = false; Game.gDimOn = false; fr("22_slam_rec"); damageBossPosture(20, "【以小博大】架勢 +"); triggerHitstopMs(120); addTrauma(0.6); Game.slowT = 0.45; Game.slowScale = 0.3; Sound.play("c_clang_big", 1.0, 1.0);
                spawnFloatingText(Boss.x, Boss.y - 260, "〔千鈞被頂回〕", "#fde047", 1.2); Boss.x = gClampX(Boss.x - gSide() * 120); g.rest = [U.t + 0.05, 3.0]; g.restText = "〔千鈞被頂回・莫寒川踉蹌〕"; fr("16_stagger"); } });
          }]);
          ev.push([T3 + 0.3, () => { fr("qj4_peak"); swordOut(0); }]); /* v0.8.236 飛劍提早：第二把離最後一刀 ≥0.6 秒，避開「0.5 秒內連按招架窗口縮小」（預設值下） */
          /* 雙劍：腰間兩把輕劍輪流飛向主角（腰高，不能跳過：招架或瞬步）；離他超過 450px 飛得更快、間隔更短＝不能跑遠 */
          const swordOut = (i) => {
            const s = gSide(), far = Math.abs(Player.x - Boss.x) > 450;
            guWave({ x: Boss.x + s * 60, dir: s, speed: far ? 1350 : 900, kind: "parry", dmg: 70, post: 8, depth: 120, life: 3, tw: true, sword: true, label: "【飛劍】",
              onParry: (h) => { if (fxReady("boss3fly")) spawnFx("boss3fly", 2, Player.x - h.dir * 30, G - 130, { w: 320, dur: 0.35 }); } });
            if (fxReady("boss3fly")) spawnFx("boss3fly", 1, Boss.x + s * 80, G - 130, { w: 260, dur: 0.22, facing: s });
            Sound.play("c_sword_throw", 0.85, 1.0 + i * 0.08);
            if (i < 1) { ev.push([U.t + (far ? SG * 0.78 : SG), () => swordOut(i + 1)]); ev.sort((p, q) => p[0] - q[0]); }
          };
          ev.push([T3 + CH - FL, () => { /* 停頓劍閃：這一閃之後 FL 秒落刀 */ Sound.play("c_shing", 0.9, 1.0); if (fxReady("spark")) spawnFx("spark", 2, Boss.x + Boss.facing * 40, Boss.y - 330, { w: 300, dur: 0.25 });
            if (fxReady(CF)) { const p0 = tip(); spawnFx(CF, 1, p0.x, p0.y, { w: 440, dur: Math.max(0.2, FL), alpha: 0.95, follow: tip }); }
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onQianJunFlash) { const p0 = tip(); Stage1GL.onQianJunFlash(p0.x, p0.y); }
            g.camZ = 0.28; hapticBuzz(30); }]);
          ev.push([T3 + CH - Math.min(FL, 0.15), () => { /* 落刀前：人在遠處就衝刺貼上（逃不掉，只能招架或瞬步） */ const s = gSide(); if (Math.abs(Player.x - Boss.x) > 260) dashTo(Player.x - s * 180, 0.12); }]);
          ev.push([T3 + CH + 0.15, () => { if (U.won) return; fr("qj6_after"); g.rest = [U.t + 0.3, 1.5]; }]);
          g.tick = (dt) => {
            Game.ultNoFace = GU.hz.some(h => h.needFace && !h.done); /* 背後斬期間：招架不自動轉身 */
            if (U.dash) { const D = U.dash; D.t += dt; const p = Math.min(1, D.t / D.dur), e = 1 - (1 - p) * (1 - p);
              Boss.x = D.x0 + (D.x1 - D.x0) * e; D.gt -= dt;
              if (D.gt <= 0 && Boss._curImg && Game.afterimages.length < 24) { D.gt = 0.016; Game.afterimages.push({ x: Boss.x, y: Boss.y, w: Boss.w, h: Boss.h, alpha: 0.6, spr: Boss._curImg, s: bossVis(Stages[Boss.stageId]).k, f: Boss.facing, color: "#64748b", by: 40 }); }
              if (p >= 1) { const nx = D.next; U.dash = null; Boss.facing = gSide(); if (nx) { fr("qj2_stop"); ev.push([U.t + 0.12, () => { if (Boss._ultFrame === "qj2_stop") fr(nx); }]); ev.sort((p2, q) => p2[0] - q[0]); } if (fxReady("spark")) spawnFx("spark", 1, Boss.x, G - 10, { w: 200, dur: 0.3, facing: Boss.facing }); triggerShake(0, 0.2, 6, 0.1); } }
            if (U.hold > 0) U.hold -= dt;
            if (U.follow && !(U.hold > 0)) { const s = gSide(); Boss.facing = s; Boss.x += (gClampX(Player.x - s * U.follow) - Boss.x) * Math.min(1, dt * 8); }
            if (U.ph === "charge" && !U.won && U.t < T3 + CH - FL) { /* 集氣：劍身聚光、地面微震 */
              U.cg = (U.cg || 0) - dt; if (U.cg <= 0) { U.cg = 0.14; if (fxReady("spark")) spawnFx("spark", 1, Boss.x + Boss.facing * (20 + Math.random() * 60), Boss.y - 300 - Math.random() * 60, { w: 70 + Math.random() * 50, dur: 0.3 }); }
              Game.camera.trauma = Math.max(Game.camera.trauma || 0, 0.12);
            }
          };
          g.draw = () => { /* 佔位：飛劍（淡藍劍身＋拖光），待生圖 */
            const now = performance.now();
            for (const h of GU.hz) {
              if (!h.tw || h.done) continue;
              if (fxReady("boss3fly")) { /* v0.8.240 生圖飛劍（列 0，圖朝右、劍尖約在格寬 0.91） */
                const I = fxSheet("boss3fly").img, w = 330, f = Math.floor(now / 70) % 4; if (h._wb == null) h._wb = Math.floor(Math.random() * 6); const wb = wobble(h._wb);
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(h.x - h.dir * w * 0.41 + wb.x, G - 130 + wb.y); ctx.rotate(wb.r); ctx.scale(h.dir, 1);
                ctx.drawImage(I, f * 256, 0, 256, 256, -w / 2, -w / 2, w, w); ctx.restore(); continue;
              }
              const y = G - 130, L = 150; if (h._wb == null) h._wb = Math.floor(Math.random() * 6); const wb = wobble(h._wb);
              ctx.save(); ctx.translate(h.x + wb.x, y + wb.y); ctx.rotate(wb.r); ctx.scale(h.dir * 1.5, 1.5);
              const gr = ctx.createLinearGradient(-L - 160, 0, 0, 0); gr.addColorStop(0, "rgba(186, 230, 253, 0)"); gr.addColorStop(1, "rgba(186, 230, 253, 0.7)");
              ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = gr; ctx.fillRect(-L - 160, -6, L + 160, 12);
              ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "#e2e8f0"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -5); ctx.lineTo(-L, -4); ctx.lineTo(-L, 4); ctx.lineTo(-22, 5); ctx.closePath(); ctx.fill();
              ctx.strokeStyle = "#475569"; ctx.lineWidth = 1.5; ctx.stroke();
              ctx.fillStyle = "#94a3b8"; ctx.fillRect(-L - 6, -12, 6, 24); ctx.fillStyle = "#7c2d12"; ctx.fillRect(-L - 40, -3.5, 34, 7);
              ctx.restore();
            }
          };
          return g;
      };
