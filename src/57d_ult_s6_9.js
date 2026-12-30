      /* 第 6～9 關大招（灰盒；自 57_gult.js 拆分） */
        /* 第 6 關 化血老祖「血神大法」（方案 C：血線操偶彈反破陣＋血神法相壓頂終結）：
           第一拍（0..3.6s）：血月暴脹、巨型血神法相降臨；老祖強控魅月發出 3 道黃圈血刃（完美招架或直接砍魅月 2 次即震斷血線）。
           第二拍 A（已斷線）：血線盡斷觸發水墨定格 → 老祖暴怒下壓黃圈「血神噬天爪」，招架即震碎法相重創長破綻！
           第二拍 B（未斷線）：法相成形砸下全場紅圈「血月滅世爆」，瞬步躲避並於腳下殘留 3 秒血池。 */
      GULT.g_s6 = (U) => {
          const ev = [], B1_DUR = 3.6, p = Game.partner, G = Config.groundY;
          U.phase = "intro"; U.broken = false; U.avatarA = 0; U.avatarShatter = 0;
          U.climaxT = 0; U.climaxStep = 0; U.climaxParried = false; U.blastT = 0;
          U.b1Dur = B1_DUR; U.bladeShots = 0; U.baseY = G;
          const cleanupUltBlades = () => {
            for (let i = Game.flyingSwords.length - 1; i >= 0; i--) {
              const sw = Game.flyingSwords[i];
              if (sw.ultBlade && !sw.reflected) Game.flyingSwords.splice(i, 1);
            }
          };
          const fireUltBlade = () => {
            if (U.phase !== "puppet" || !ptLive() || p.state !== "ultchant") return;
            const dir = Player.x >= p.x ? 1 : (Player.x < p.x ? -1 : (p.facing || -1));
            p.facing = dir; p.castFlashT = 0.28;
            U.bladeShots++;
            Game.flyingSwords.push({
              x: p.x + dir * 48, y: G - 155, vx: dir * 740, vy: 0, dir,
              damage: 115, reflected: false, life: 2.8, color: "#fda4af",
              trajectory: "linear", kind: "petal", fromPartner: true, ultBlade: true,
              onRefl: (sw) => {
                sw._ultSnapped = true;
                sw.vx = (p.x >= Player.x ? 1 : -1) * 1150;
                sw.dir = Math.sign(sw.vx) || 1;
                if (typeof ptUltSnapHit === "function") ptUltSnapHit(1, "〔彈反斷線！〕");
              }
            });
            Sound.play("flysword", 0.85, 1.22 + U.bladeShots * 0.1);
          };
          const triggerThreadSnap = () => {
            U.broken = true; U.phase = "climax_broken"; U.climaxT = U.t; U.climaxStep = 0;
            Boss._gImm = false; Boss._ultFrame = "u6_break";
            GU.hz.length = 0; cleanupUltBlades();
            spawnFloatingText(Boss.x, Boss.y - 290, "〔血線盡斷・老祖反撲！準備招架！〕", "#fde047", 1.45);
            if (fxReady("meiyuefx")) spawnFx("meiyuefx", 1, Boss.x, Boss.y - 155, { col: 3, c0: 3, nf: 1, w: 540, dur: 0.56 });
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
              if (Stage1GL.onS6ThreadSnap) Stage1GL.onS6ThreadSnap(Boss.x, Boss.y - 165, p ? p.x : Boss.x, G - 135);
              else { Stage1GL.onMirrorShatter(Boss.x, Boss.y - 155, true); Stage1GL.onArmorBreak(Boss.x, Boss.y - 140, Player.facing); }
            }
            triggerHitstopMs(110); addTrauma(0.5); Sound.play("mikiri", 1.0, 1.1); Sound.play("parry", 0.95, 0.72);
          };
          const cue = () => {
            for (const sw of Game.flyingSwords) {
              if (!sw.ultBlade || sw.reflected) continue;
              const dist = (Player.x - sw.x) * sw.dir;
              if (dist > 0) {
                const tl = dist / Math.max(1, Math.abs(sw.vx));
                if (tl > 0 && tl <= 0.35) return { tl, row: 0 };
              }
            }
            return null;
          };
          const g = {
            ev, dim: [[0, 0.72]], camZ: -0.06, rest: [8.5, 1.4], cue,
            end: () => {
              cleanupUltBlades();
              Boss.y = G; Boss._ultAir = false; Boss._gImm = false; Boss._ultFrame = null;
              Game.ultDimRGB = null; Game.ultDimY = null;
            }
          };
          ev.push([0.08, () => {
            Boss._ultAir = true; Boss._gImm = true;
            Boss._ultFrame = "u6_channel";
            Game.ultDimRGB = "195, 16, 44"; Game.ultDimY = G - 310;
            Sound.play("peril", 1.0, 0.62); addTrauma(0.45);
            hintOnce("gu6", "血神大法｜彈反血刃或砍魅月2次斷線，再招架老祖！");
            if (fxReady("boss6fx")) spawnFx("boss6fx", 3, Boss.x, G - 260, { w: 420, dur: 0.75, alpha: 0.92 });
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(Boss.x, G - 180, true);
            if (ptLive() && p.state !== "stun") {
              const s = Boss.x >= Player.x ? -1 : 1;
              let x = Player.x + s * 360;
              if (x < 220 || x > Config.worldWidth - 220) x = Player.x - s * 360;
              p.x = gClampX(x); p.state = "ultchant"; p.kind = "shield"; p.t = 0; p.dur = B1_DUR;
              p.posture = 0; p.hitsLeft = 2; p.alpha = 1; p.castFlashT = 0;
              ptBlinkFx(p.x);
              spawnFloatingText(p.x, G - 245, "魅月：……血線牽魂……救我……", "#f9a8d4", 1.25);
              U.phase = "puppet";
            } else {
              U.broken = true; U.phase = "climax_broken"; U.climaxT = U.t + 0.30; U.climaxStep = 0;
              Boss._gImm = false;
              spawnFloatingText(Boss.x, G - 290, "〔魅月失神・老祖強催血神！〕", "#fde047", 1.4);
            }
          }]);
          [1.05, 1.85, 2.65].forEach(at => ev.push([at, fireUltBlade]));
          [1.50, 2.40].forEach(at => ev.push([at, () => {
            if (U.phase !== "puppet") return;
            guStrike({
              x: Player.x, track: true, lock: 0.32, w: 145, delay: 0.85, kind: "red", dmg: 100,
              shape: "pillar", art: ["boss6fx", 2], label: "【血柱】", quiet: true,
              onFire: (h) => {
                if (fxReady("boss6fx")) spawnFx("boss6fx", 2, h.x, groundFxY("boss6fx", 2, 420), { anchor: "b", w: 300, h: 420, dur: 0.45 });
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(h.x, G - 50, false);
              }
            });
          }]));
          g.tick = (dt) => {
            if (U.blastT > 0) U.blastT -= dt;
            if (U.mv) gMove(U, dt);
            if (U.avatarShatter > 0) {
              U.avatarShatter = Math.min(1, U.avatarShatter + dt * 2.8);
              U.avatarA = Math.max(0, 1 - U.avatarShatter);
            } else if (U.phase === "puppet" || U.phase === "climax_broken" || U.phase === "climax_full") {
              U.avatarA = Math.min(1, U.avatarA + dt * 2.2);
            } else if (U.phase === "resolved") {
              U.avatarA = Math.max(0, U.avatarA - dt * 2.4);
            }
            if (U.phase === "puppet") {
              const targetY = G - 48;
              Boss.y += (targetY - Boss.y) * Math.min(1, dt * 4.5);
              Game.ultDimY = Boss.y - 250;
              if (!ptLive() || p.state === "stun" || p.hitsLeft <= 0) {
                triggerThreadSnap();
              } else if (U.t >= B1_DUR) {
                U.phase = "climax_full"; U.climaxT = U.t; U.climaxStep = 0;
                GU.hz.length = 0; cleanupUltBlades();
                if (p && p.state === "ultchant") { p.state = "idle"; p.cd = 3.0; p.kind = null; }
                spawnFloatingText(Boss.x, Boss.y - 300, "〔血神法相成形！快瞬步避開血爆！〕", "#fca5a5", 1.45);
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onQianJunFlash) {
                  Stage1GL.onQianJunFlash(Boss.x, Boss.y - 240);
                }
                Sound.play("peril", 1.0, 0.55);
                guStrike({
                  x: Player.x, track: true, lock: 0.15, w: 1500, delay: 0.85, kind: "red", dmg: 280,
                  shape: "pillar", noDraw: true, label: "【血月滅世爆】",
                  onFire: () => {
                    U.blastT = 0.65; U.phase = "resolved";
                    Boss.y = G; Boss._ultAir = false; Boss._gImm = false; Boss._ultFrame = null;
                    Game.flashWhiteOverlay = 0.85; triggerShake(0, 0.85, 48, 0.65); hapticBuzz([60, 30, 90]); Sound.play("execution", 0.95, 0.58);
                    if (fxReady("boss6fx")) spawnFx("boss6fx", 3, Boss.x, G - 190, { col: 3, c0: 3, nf: 1, w: 1050, dur: 0.7 });
                    if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
                      if (Stage1GL.onS6BloodClimax) Stage1GL.onS6BloodClimax(Boss.x, G, Boss.facing, false);
                      else {
                        Stage1GL.onBossImpact(Boss.x, G - 140, true);
                        if (Stage1GL.spawnFissure) Stage1GL.spawnFissure(Boss.x, G, 3.8, { col: [0.92, 0.14, 0.24] });
                      }
                    }
                    if (typeof spawnBloodPool === "function") spawnBloodPool(Boss.x, 320, 3.0);
                    g.rest = [U.t + 0.40, 1.4];
                  }
                });
              }
            } else if (U.phase === "climax_broken") {
              const el = U.t - U.climaxT;
              if (el < 0.48) {
                if (el >= 0) {
                  Boss.y += ((G - 18) - Boss.y) * Math.min(1, dt * 8.0);
                  Boss.facing = gSide();
                  Boss._ultFrame = el < 0.25 ? "u6_break" : "07_windup";
                }
                if (U.climaxStep === 0 && el >= 0.30) {
                  U.climaxStep = 1;
                  if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onQianJunFlash) {
                    Stage1GL.onQianJunFlash(Boss.x, Boss.y - 200);
                  }
                  Sound.play("peril", 0.9, 0.85);
                }
              } else if (U.climaxStep < 2) {
                U.climaxStep = 2;
                const dir = gSide(); Boss.facing = dir;
                U.mv = { x0: Boss.x, y0: Boss.y, x1: gClampX(Player.x - dir * 145), y1: G, t: 0, dur: 0.45, ease: "in", trail: true };
                guStrike({
                  x: Player.x, track: true, lock: 0.24, w: 380, delay: 0.68, kind: "parry", dmg: 260, post: 55,
                  srcBoss: true, shape: "cross", noDraw: true, label: "【血神噬天爪】",
                  onParry: () => {
                    U.climaxParried = true; U.stop = true; U.phase = "resolved"; U.avatarShatter = 0.001;
                    U.mv = null; Boss.y = G; Boss._ultAir = false; Boss._gImm = false; Boss._ultFrame = "16_stagger";
                    if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
                      if (Stage1GL.onS6BloodClimax) Stage1GL.onS6BloodClimax(Boss.x, G, Boss.facing, true);
                      else Stage1GL.onBossImpact(Boss.x, G - 100, true);
                    }
                    Boss.hp = Math.max(1, Boss.hp - 220); damageBossPosture(65, null);
                    g.rest = [U.t, 3.2]; g.restText = "〔血神法相崩碎・老祖重創！〕";
                    triggerHitstopMs(140); addTrauma(0.75); Sound.play("execution", 0.9, 0.75); Sound.play("mikiri", 1.0, 0.85);
                  },
                  onFire: () => {
                    U.mv = null; Boss.y = G; Boss._ultAir = false; Boss._gImm = false;
                    if (!U.climaxParried) {
                      Boss._ultFrame = "09_slash";
                      if (fxReady("boss6fx")) spawnFx("boss6fx", 0, Boss.x + Boss.facing * 120, G - 150, { w: 580, dur: 0.42, facing: Boss.facing });
                      if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
                        if (Stage1GL.onS6BloodClimax) Stage1GL.onS6BloodClimax(Boss.x, G, Boss.facing, false);
                        else Stage1GL.onBossImpact(Boss.x, G - 100, true);
                      }
                      Sound.play("execution", 0.8, 0.6);
                      U.phase = "resolved"; g.rest = [U.t + 0.38, 1.4]; g.restText = "〔血氣反噬・收勢〕";
                    }
                  }
                });
              } else if (el >= 0.83 && !U.climaxParried && U.phase === "climax_broken") {
                Boss._ultFrame = "09_slash";
              }
            }
          };
          return g;
      };
        /* 第 9 關幻形版「血神大法」（無魅月仙子）：血神法相降臨＋3 道血柱＋2 道可彈反血刃 → 血神噬天爪終結（招架震碎法相） */
      GULT.g_s6m = (U) => {
          const ev = [], G = Config.groundY;
          U.phase = "channel"; U.broken = false; U.avatarA = 0; U.avatarShatter = 0;
          U.climaxParried = false; U.blastT = 0; U.climaxStep = 0;
          const cleanupUltBlades = () => {
            for (let i = Game.flyingSwords.length - 1; i >= 0; i--) {
              const sw = Game.flyingSwords[i];
              if (sw.ultBlade && !sw.reflected) Game.flyingSwords.splice(i, 1);
            }
          };
          const fireBloodBlade = () => {
            const dir = gSide(); Boss.facing = dir;
            Game.flyingSwords.push({
              x: Boss.x + dir * 70, y: G - 155, vx: dir * 780, vy: 0, dir,
              damage: 120, reflected: false, life: 2.8, color: "#fda4af",
              trajectory: "linear", kind: "petal", ultBlade: true
            });
            Sound.play("flysword", 0.85, 1.15);
          };
          const cue = () => {
            for (const sw of Game.flyingSwords) {
              if (!sw.ultBlade || sw.reflected) continue;
              const dist = (Player.x - sw.x) * sw.dir;
              if (dist > 0) {
                const tl = dist / Math.max(1, Math.abs(sw.vx));
                if (tl > 0 && tl <= 0.35) return { tl, row: 0 };
              }
            }
            return null;
          };
          const g = {
            ev, dim: [[0, 3.6]], camZ: -0.06, rest: [5.2, 1.4], restText: "〔血神法相消散・破綻〕", cue,
            end: () => {
              cleanupUltBlades();
              Boss.y = G; Boss._ultAir = false; Boss._ultFrame = null;
              Game.ultDimRGB = null; Game.ultDimY = null;
            }
          };
          ev.push([0.08, () => {
            Boss._ultAir = true; Boss._ultFrame = "u6_channel";
            Game.ultDimRGB = "195, 16, 44"; Game.ultDimY = G - 310;
            Sound.play("peril", 1.0, 0.62); addTrauma(0.45);
            hintOnce("gu6m", "幻形・血神大法｜閃開血柱、彈反血刃，最後招架【血神噬天爪】！");
            if (fxReady("boss6fx")) spawnFx("boss6fx", 3, Boss.x, G - 260, { w: 460, dur: 0.78, alpha: 0.94 });
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(Boss.x, G - 180, true);
          }]);
          [0.75, 1.55, 2.35].forEach(at => ev.push([at, () => {
            guStrike({
              x: Player.x, track: true, lock: 0.32, w: 155, delay: 0.85, kind: "red", dmg: 110,
              shape: "pillar", art: ["boss6fx", 2], label: "【血柱】", quiet: true,
              onFire: (h) => {
                if (fxReady("boss6fx")) spawnFx("boss6fx", 2, h.x, groundFxY("boss6fx", 2, 440), { anchor: "b", w: 320, h: 440, dur: 0.45 });
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(h.x, G - 50, false);
              }
            });
          }]));
          [1.15, 2.05].forEach(at => ev.push([at, fireBloodBlade]));
          ev.push([2.90, () => {
            U.phase = "climax"; U.climaxStep = 1;
            cleanupUltBlades();
            const dir = gSide(); Boss.facing = dir;
            Boss._ultFrame = "07_windup";
            if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onQianJunFlash) Stage1GL.onQianJunFlash(Boss.x, Boss.y - 210);
            Sound.play("peril", 0.95, 0.82);
            U.mv = { x0: Boss.x, y0: Boss.y, x1: gClampX(Player.x - dir * 145), y1: G, t: 0, dur: 0.45, ease: "in", trail: true };
            guStrike({
              x: Player.x, track: true, lock: 0.24, w: 380, delay: 0.68, kind: "parry", dmg: 260, post: 55,
              srcBoss: true, shape: "cross", noDraw: true, label: "【血神噬天爪】",
              onParry: () => {
                U.climaxParried = true; U.phase = "resolved"; U.avatarShatter = 0.001;
                U.mv = null; Boss.y = G; Boss._ultAir = false; Boss._ultFrame = "16_stagger";
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
                  if (Stage1GL.onS6BloodClimax) Stage1GL.onS6BloodClimax(Boss.x, G, Boss.facing, true);
                  else Stage1GL.onBossImpact(Boss.x, G - 100, true);
                }
                Boss.hp = Math.max(1, Boss.hp - 220); damageBossPosture(65, null);
                g.rest = [U.t, 3.0]; g.restText = "〔血神法相崩碎・破綻！〕";
                triggerHitstopMs(140); addTrauma(0.75); Sound.play("execution", 0.9, 0.75); Sound.play("mikiri", 1.0, 0.85);
              },
              onFire: () => {
                U.mv = null; Boss.y = G; Boss._ultAir = false;
                if (!U.climaxParried) {
                  Boss._ultFrame = "09_slash";
                  if (fxReady("boss6fx")) spawnFx("boss6fx", 0, Boss.x + Boss.facing * 120, G - 150, { w: 580, dur: 0.42, facing: Boss.facing });
                  if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
                    if (Stage1GL.onS6BloodClimax) Stage1GL.onS6BloodClimax(Boss.x, G, Boss.facing, false);
                    else Stage1GL.onBossImpact(Boss.x, G - 100, true);
                  }
                  Sound.play("execution", 0.8, 0.6);
                  U.phase = "resolved"; g.rest = [U.t + 0.38, 1.4]; g.restText = "〔血氣反噬・收勢〕";
                }
              }
            });
          }]);
          g.tick = (dt) => {
            if (U.blastT > 0) U.blastT -= dt;
            if (U.mv) gMove(U, dt);
            if (U.avatarShatter > 0) {
              U.avatarShatter = Math.min(1, U.avatarShatter + dt * 2.8);
              U.avatarA = Math.max(0, 1 - U.avatarShatter);
            } else if (U.phase === "channel" || U.phase === "climax") {
              U.avatarA = Math.min(1, U.avatarA + dt * 2.4);
              if (U.phase === "channel") {
                Boss.y += ((G - 48) - Boss.y) * Math.min(1, dt * 4.5);
                Game.ultDimY = Boss.y - 250;
              }
            } else if (U.phase === "resolved") {
              U.avatarA = Math.max(0, U.avatarA - dt * 2.4);
            }
          };
          return g;
      };
        /* 第 7 關 金甲天將「天罡雷陣」：三道天雷依序追打主角（紅圈）→ 舉盾衝鋒橫穿全場兩趟（頂天金牆：完美招架＝撞停破盾；普通格擋會被推著扣劍勢；瞬步可穿）→ 喘息 */
      GULT.g_s7a = (U) => {
          const ev = [];
          ev.push([0.05, () => { gFrOr("24_thunder_call", "14_cast"); }]);
          ev.push([1.4, () => hintOnce("gu7a", "天罡雷陣｜雷圈走開　金盾衝鋒：完美招架破盾")]);
          [0.9, 1.6, 2.3].forEach((at) => ev.push([at, () => {
            gFrOr("25_thunder_strike", "09_slash");
            guStrike({ x: Player.x, track: true, lock: 0.35, w: 170, delay: 0.8, kind: "red", dmg: 130, shape: "pillar", label: "【天雷】", art: ["boss7afx", 2],
              onFire: (h) => {
                if (fxReady("boss7afx")) spawnFx("boss7afx", 2, h.x, groundFxY("boss7afx", 2, 620), { anchor: "b", w: 300, h: 620, dur: 0.42 });
                if (typeof Stage1GL !== "undefined") {
                  if (Stage1GL.onS7ThunderStrike) Stage1GL.onS7ThunderStrike(h.x, Config.groundY);
                  else if (Stage1GL.onBossImpact) Stage1GL.onBossImpact(h.x, Config.groundY - 40, false);
                }
              } });
          }]));
          const charge = (at) => ev.push([at, () => {
            if (U.stopped) return;
            const dir = gSide(); Boss.facing = dir; U.chg = { dir, t: 0 };
            gFrOr("26_shield_charge", "11_thrust");
            guWave({ x: Boss.x, dir, speed: 1000, depth: 130, kind: "parry", dmg: 180, post: 30, label: "【金盾衝鋒】", ride: true, art: ["boss7afx", 3],
              onParry: () => {
                U.stopped = true; U.chg = null;
                if (Boss._gd && Stages[Boss.stageId].guard) { Boss._gd.n = 0; Boss._gd.down = Stages[Boss.stageId].guard.down; }
                Boss._shieldBrkT = 0.55; gFrOr("27_charge_stop", "16_stagger");
                if (fxReady("boss7afx")) spawnFx("boss7afx", 1, Boss.x + Boss.facing * 24, Boss.y - 135, { w: 420, dur: 0.48, col: 3, nf: 1 });
                if (typeof Stage1GL !== "undefined" && Stage1GL.onS7ShieldBreak) Stage1GL.onS7ShieldBreak(Boss.x, Boss.y - 120);
                U.g.rest = [U.t, 3.0]; U.g.restText = "〔撞停！金光盾碎〕";
                GU.hz.length = 0; triggerHitstopMs(110); addTrauma(0.5);
              } });
          }]);
          charge(3.9); charge(5.6);
          const g = { ev, dim: [[0, 0.8], [3.2, 3.9]], rest: [7.0, 2.0], restText: "〔天將收勢喘息〕" };
          g.tick = (dt) => { /* 天將跟著金牆衝 */
            if (g.rested && !U.stopped) gFrOr("28_rest", "16_stagger");
            const w = GU.hz.find(h => h.ride && h.t < 1.4);
            if (w && !U.stopped) Boss.x = gClampX(w.x - w.dir * 60);
          };
          return g;
      };
        /* 第 7 關 玄武「玄冥噴泉」（v0.8.182 巨型版）：水柱一格一格從場地一端掃到另一端，只留一格安全（沒有紅圈的那格），來回兩趟
           → 四隻腳連環踩踏追打主角（紅圈，間隔 0.7）→ 四足齊落不動 3 秒：全部可砍（大破綻） */
      GULT.g_s7b = (U) => {
          const ev = [], W = Config.worldWidth, cell = 230, n = Math.floor((W - 300) / cell);
          ev.push([0.05, () => {
            if (xwOn()) Game.xw.roarT = 1.0;
            if (fxReady("dir7")) spawnFx("dir7", 3, Boss.x, Boss.y - 40, { w: 460, dur: 0.9 });
          }]);
          ev.push([1.4, () => hintOnce("gu7b", "玄冥噴泉｜站無紅圈空格　四足齊落全力砍腳")]);
          const sweep = (t0, rev) => ev.push([t0, () => {
            const pi = Math.max(1, Math.min(n - 2, Math.round((Player.x - 150) / cell) + (Math.random() < 0.5 ? -2 : 2)));
            for (let i = 0; i < n; i++) {
              if (i === pi) continue;
              const k = rev ? n - 1 - i : i;
              guStrike({ x: 150 + cell * (i + 0.5), w: cell - 14, delay: 1.0 + k * 0.07, kind: "red", dmg: 150, shape: "pillar", label: "【玄冥水柱】", art: ["boss7bfx", 2], quiet: k % 3 !== 0,
                onFire: (h) => {
                  if (fxReady("boss7bfx")) spawnFx("boss7bfx", 2, h.x, groundFxY("boss7bfx", 2, 640), { anchor: "b", w: 280, h: 640, dur: 0.55 });
                  if (typeof Stage1GL !== "undefined" && Stage1GL.onS7FrostBurst) Stage1GL.onS7FrostBurst(h.x, Config.groundY, 0.95);
                } });
            }
          }]);
          sweep(0.9, false); sweep(3.1, true);
          [5.4, 6.1, 6.8, 7.5].forEach((at, i) => ev.push([at, () => { if (!xwOn() || Game.xw.stun > 0) return; xwStompStrike(i, { dmg: 150, delay: 0.8, lock: 0.3, lo: 150, hi: W - 150, onFire: (h) => xwPlant(i, h.x, 11.9 - at) }); }]));
          return { ev, dim: [[0, 0.8]], rest: [8.7, 3.0], restText: "〔四足齊落・全部可砍！〕" };
      };
        /* 第 8 關一階段（人・劍修）「青雲劍訣・天河」：五把飛劍逐把射出（可折射，間隔 0.45）→ 瞬身突刺收尾（接一般危招「突刺」＝看破）*/
      GULT.g_s8a = (U) => {
          const ev = [];
          ev.push([0.4, () => { Boss._ultFrame = "14_cast"; }]);
          ev.push([1.4, () => hintOnce("gu8a", "天河劍訣｜飛劍逐把招架折回　最後【危】突刺：瞬步看破")]);
          for (let i = 0; i < 5; i++) ev.push([0.9 + i * 0.45, () => {
            const dir = gSide(); Boss.facing = dir; Boss._ultFrame = "14_cast";
            const sx = Boss.x + dir * 50, sy = Config.groundY - 170 + (i % 3) * 35;
            Game.flyingSwords.push({ x: sx, y: sy, vx: dir * 780, vy: 0, dir, damage: 105, reflected: false, life: 2.6, color: "#7dd3fc", trajectory: "linear", kind: null });
            if (fxReady("boss8fx")) spawnFx("boss8fx", 0, sx + dir * 24, sy, { w: 220, dur: 0.24, facing: dir, alpha: 0.92 });
            if (typeof Stage1GL !== "undefined" && Stage1GL.onBossSlash) Stage1GL.onBossSlash("a_fly", null);
            Sound.play("flysword", 0.7, 1 + i * 0.06); Boss._kickMs = performance.now();
          }]);
          const g = { ev, dim: [[0, 0.8]], rest: [3.5, 0.01] };
          g.tick = () => { if (U.t >= 3.45 && !U.fin) { U.fin = true; const st = Stages[Boss.stageId]; ultEnd(false); Boss.aiCooldown = 0; triggerBossMove(st.moves.a_thrust ? "a_thrust" : "thrust_peril"); } };
          return g;
      };
        /* 第 8 關二階段（魔染）「無相魔影殺」：四道魔影站在主角左右，依序撲殺（逐下招架，越來越快，第 4 下慢半拍）→ 真身從背後擒拿（紅圈，瞬步）→ 喘息 */
      GULT.g_s8b = (U) => {
          const ev = [], D = 0.8;
          ev.push([1.4, () => hintOnce("gu8b", "無相魔影殺｜魔影逐下招架　真身擒拿紅圈：瞬步")]);
          ev.push([0.6, () => gVanish(true)]);
          let t = gChain(ev, 0.9 - D, [D, 0.55, 0.45, 0.4, 0.8], (i) => guStrike({
            x: Player.x, track: true, lock: 0.2, w: 190, delay: D, kind: "parry", dmg: 100, post: 10,
            src: Player.x + (i % 2 ? 1 : -1) * 260, side: i % 2 ? 1 : -1, shape: "cross", ghost8: "b", label: "【魔影撲殺】",
            onFire: (h) => { if (typeof Stage1GL !== "undefined" && Stage1GL.onS8ShadowSlash) Stage1GL.onS8ShadowSlash(h.x, h.side, false); }
          }));
          t += D;
          ev.push([t + 0.25, () => guStrike({
            x: Player.x, track: true, lock: 0.3, w: 200, delay: 0.85, kind: "red", dmg: 300, shape: "pillar", s8DemonPillar: true, label: "【無相擒拿】",
            onFire: (h) => {
              Boss.x = gClampX(h.x - Player.facing * 90); gVanish(false); Boss.facing = gSide();
              if (typeof Stage1GL !== "undefined" && Stage1GL.onS8DemonPillar) Stage1GL.onS8DemonPillar(h.x, Config.groundY);
            }
          })]);
          return { ev, dim: [[0, t + 1.1]], rest: [t + 1.3, 2.2], restText: "〔魔氣反噬・破綻〕" };
      };
        /* 第 8 關三階段（天道附體）「天劫・萬象歸墟」期末考：劫雷找空格 ×2 → 矮劫波（跳）→ 頂天劫牆（瞬步穿）→ 天罰五連（逐下招架，最後一下慢）→ 長喘息 */
      GULT.g_s8c = (U) => {
          const ev = [], W = Config.worldWidth, cell = 210, D = 0.8;
          ev.push([0.4, () => { Boss._ultFrame = "14_cast"; }]);
          ev.push([1.4, () => hintOnce("gu8c", "萬象歸墟｜空格躲雷 → 矮波跳 → 高牆瞬步 → 五連招架")]);
          const field = (t0) => ev.push([t0, () => {
            Boss._ultFrame = "14_cast";
            const base = Player.x, safe = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2));
            for (let i = -5; i <= 5; i++) {
              if (i === safe) continue;
              const x = base + i * cell;
              if (x < 100 || x > W - 100) continue;
              guStrike({
                x, w: cell - 14, delay: 1.15, kind: "red", dmg: 150, shape: "pillar", s8Thunder: true, label: "【劫雷】", quiet: i !== 0,
                onFire: (h) => { if (typeof Stage1GL !== "undefined" && Stage1GL.onS8ThunderStrike) Stage1GL.onS8ThunderStrike(h.x, Config.groundY, 1.0); }
              });
            }
          }]);
          field(0.9); field(2.5);
          ev.push([4.2, () => { Boss._ultFrame = "14_cast"; const d = gSide(); guWave({ x: Boss.x, dir: d, low: true, s8Wave: "low", kind: "parry", speed: 820, dmg: 110, label: "【劫波】" }); guWave({ x: Boss.x, dir: -d, low: true, s8Wave: "low", kind: "parry", speed: 820, dmg: 110 }); }]);
          ev.push([5.3, () => { Boss._ultFrame = "14_cast"; const d = gSide(); guWave({ x: Boss.x, dir: d, s8Wave: "tall", kind: "red", speed: 900, depth: 170, dmg: 240, label: "【劫牆】" }); guWave({ x: Boss.x, dir: -d, s8Wave: "tall", kind: "red", speed: 900, depth: 170, dmg: 240 }); }]);
          let t = gChain(ev, 7.0 - D, [D, 0.6, 0.5, 0.4, 0.4, 0.8], (i) => guStrike({
            x: Player.x, track: true, lock: 0.2, w: 190, delay: D, kind: "parry", dmg: 85, post: 10,
            src: Player.x + (i % 2 ? 1 : -1) * 260, side: i % 2 ? 1 : -1, shape: "cross", ghost8: "c", label: "【天罰】",
            onFire: (h) => { if (typeof Stage1GL !== "undefined" && Stage1GL.onS8ShadowSlash) Stage1GL.onS8ShadowSlash(h.x, h.side, true); }
          }));
          return { ev, dim: [[0, 0.8], [6.3, 7.0]], rest: [t + D + 0.4, 3.0], restText: "〔劫眼閉合・天道力竭〕" };
      };
        /* 第 9 關 心魔「三念歸一」：心魔隱去，連出五式，每式隨機是 斬（黃圈＝招架）／掃（紅色低帶＝跳）／絕（紅圈追蹤＝瞬步或走開），考讀顏色與三種動詞 → 現身喘息 */
      GULT.g_s9 = (U) => {
          const ev = [], D = 0.9;
          ev.push([1.4, () => hintOnce("gu9", "三念歸一｜黃圈招架　貼地紅帶跳　紅圈走開或瞬步")]);
          ev.push([0.6, () => gVanish(true)]);
          let last = -1;
          let t = gChain(ev, 1.0 - D, [D, 1.0, 1.0, 0.9, 0.9], () => {
            let k = Math.floor(Math.random() * 3); if (k === last) k = (k + 1) % 3; last = k;
            const s = Math.random() < 0.5 ? -1 : 1;
            if (k === 0) guStrike({ x: Player.x, track: true, lock: 0.2, w: 190, delay: D, kind: "parry", dmg: 100, post: 12, src: Player.x + s * 260, side: s, shape: "cross", ghost9: true, label: "【心魔・斬】", onFire: (h) => { if (typeof Stage1GL !== "undefined" && Stage1GL.onS9ShadowSlash) Stage1GL.onS9ShadowSlash(h.x, h.side); } });
            else if (k === 1) guStrike({ x: Player.x, track: true, lock: 0.25, w: 620, delay: D, kind: "jump", dmg: 170, shape: "low", s9Low: true, label: "【心魔・掃】", onFire: (h) => { if (fxReady("boss9fx")) spawnFx("boss9fx", 0, h.x, Config.groundY - 40, { w: 540, dur: 0.34, alpha: 0.94 }); if (typeof Stage1GL !== "undefined" && Stage1GL.onS9LowSweep) Stage1GL.onS9LowSweep(h.x, h.w); } });
            else guStrike({ x: Player.x, track: true, lock: 0.3, w: 200, delay: D, kind: "red", dmg: 200, shape: "pillar", s9Pillar: true, label: "【心魔・絕】", onFire: (h) => { if (fxReady("boss9fx")) spawnFx("boss9fx", 3, h.x, groundFxY("boss9fx", 3, 560), { anchor: "b", w: 460, h: 560, dur: 0.56, alpha: 0.96 }); if (typeof Stage1GL !== "undefined" && Stage1GL.onS9MirrorPillar) Stage1GL.onS9MirrorPillar(h.x, Config.groundY); } });
          });
          ev.push([t + D + 0.1, () => {
            Boss.x = gClampX(Player.x + (Math.random() < 0.5 ? -1 : 1) * 200);
            gVanish(false);
            Boss.facing = gSide();
            Boss._ultFrame = "18_plant";
            if (fxReady("boss9fx")) spawnFx("boss9fx", 3, Boss.x, groundFxY("boss9fx", 3, 460), { anchor: "b", w: 380, h: 460, dur: 0.65, alpha: 0.92 });
            if (typeof Stage1GL !== "undefined" && Stage1GL.onS9MirrorRise) Stage1GL.onS9MirrorRise(Boss.x, Config.groundY);
          }]);
          return { ev, dim: [[0, t + D]], rest: [t + D + 0.3, 2.4], restText: "〔心魔現形・破綻〕" };
      };
      Object.keys(GULT).forEach(k => { ULT_CFG[k] = { img: {}, t: {} }; });
