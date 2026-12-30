      /* 第 4 關大招（六劍朝宗；自 57_gult.js 拆分） */
        /* v0.8.249 第 4 關 人形劍魂「六劍朝宗」（使用者 2026-11-19 設計，灰盒）：
           ① 召六劍＋天劍虛影（浮在空中）→ ② 攻擊期（Tune s4_atk 秒）六劍輪流飛斬主角（黃圈、可招架）：
              完美招架＝劍被彈飛插地；沒完美（被砍、普通格擋、閃開、跑開）＝劍飛回空中、之後還會再來 →
           ③ 時間到：空中剩 n 把劍匯入天劍（每多一把越凝實；6 把全匯＝強烈閃光震屏）→
           ④ 天劍揮 n+1 下（範圍 900px、瞬步無效，只能招架；普通格擋扣少量血；倒數第二下前停頓＝遲刃）。
           架勢：整招的招架都不加架勢（U.noPost）；最後一下完美招架、且天劍每一下都完美＝架勢直接打滿（破防）。
           三階段最多放 2 次（Stages[4].ultMax）。⚠ 飛劍、天劍、刀光全是程式畫的佔位（待生圖）。 */
      GULT.g_s4 = (U) => {
          const G = Config.groundY, N = 6, ATK = Tune.v("s4_atk"), GAP = Tune.v("s4_gap"), FLY = Tune.v("s4_fly"), SWG = Tune.v("s4_swGap");
          const F = Math.min(0.32, FLY * 0.4), A = FLY - F; /* 每把：瞄準 A 秒 → 飛 F 秒 */
          const g = { ev: [], dim: [[0, 1.3]], rest: [999, 2.2], restText: "〔劍魂力竭〕", camZ: 0.08 };
          U.noPost = true; U.ph = "summon"; U.side = Player.x >= Boss.x ? -1 : 1; U.next = 0; U.swOk = 0; U.trail = [];
          const sky = U.sky = { x: gClampX((Boss.x + Player.x) / 2), y: G - 480, lv: 0, a: 0, flash: 0, pv: null, L: 450, z: 1, sa: 1, th: Math.PI / 2, sw: null, gh: [], ghT: 0, ha: 0 };
          sky.pv = { x: sky.x, y: sky.y }; /* v0.8.252 天劍以握點 pv（巨手握處＝劍柄）＋劍尖方向 th＋劍長 L 表示；匯聚前直立懸在 (x, y) */
          const slot = (i) => ({ x: sky.x + (i - (N - 1) / 2) * 125, y: G - 300 - (2.5 - Math.abs(i - (N - 1) / 2)) * 26 });
          const DES = ["fs1", "fs3", "fs2", "fs4", "fs1", "fs3"]; /* 飛劍沿用劍陣 4 種劍圖 */
          const mid = () => ({ x: sky.pv.x + Math.cos(sky.th) * sky.L * 0.4, y: sky.pv.y + Math.sin(sky.th) * sky.L * 0.4 }); /* 天劍劍身中點 */
          /* v0.8.252 天劍揮擊（使用者 2026-11-20）：天劍懸在古靈頭頂，由第一階段那隻半透明巨手（boss4intro 列 2）握住劍柄，
             每下：舉到後上方 → 在空中斜著往下揮向主角（劍長拉到剛好砍到主角胸口）→ 順勢揮到他腳邊。劍尖畫出使用者手繪的那條弧線。 */
          /* v0.8.253 天劍有景深（使用者 2026-11-20）：一開始在古靈頭頂後上方「遠處」（小、淡）→ 斜著往下揮、同時朝鏡頭衝過來（越來越大）
             → 砍中主角時最大 → 順勢衝出鏡頭（更大、淡出）→ 下一下再從遠處出現。巨手跟著劍一起縮放。
             z＝縮放（遠 0.42 → 命中 1.25 → 衝出 2.0）；z<0.85 畫在角色後面，之後畫在最上層（從鏡頭前掠過）。 */
          /* v0.8.255 天劍以「圓心」旋轉（使用者 2026-11-20 圖示：黃圈＝圓心在古靈頭頂上方偏主角側，紅線＝各格劍身）：
             劍身沿半徑朝外、劍柄離圓心 R0（巨手握處），像時鐘指針大範圍轉一整圈：頭頂後上方 → 轉過頭頂往主角那側 → 斜下掃過主角（劍身中段命中）
             → 轉到下方、經過他身後 → 回到上方。景深：轉到前下方（朝主角）劍最大、上方與後方最小（z＜0.85 畫在角色後面）。全程連續。 */
          const TS = 0.32, TB = 0.45, TAU = Math.PI * 2, ZF = 0.45, BL = 450, R0 = 110; /* TS：開始下揮到砍中；TB：砍中後繞一圈回到上方 */
          const center = () => ({ x: gClampX(Boss.x + gSide() * 80), y: G - 330 });
          const raiseAng = (big) => -Math.PI / 2 - gSide() * (big ? 0.7 : 0.45); /* 舉劍：劍朝上偏後（背對主角那側） */
          const unwrap = (from, to, dir) => { let dl = (((to - from) % TAU) + TAU) % TAU; if (dir < 0 && dl > 0) dl -= TAU; return from + dl; }; /* dir＞0 順時針（角度變大） */
          const chest = () => ({ x: Player.x, y: Player.y - 100 });
          const zAt = (th, W) => { const f = Math.pow((1 + Math.cos(th - W.front)) / 2, 1.6); return ZF + (W.zh - ZF) * f; }; /* 越朝「前方」（主角下方）越大 */
          const startCut = () => { /* 開始下揮：鎖定主角位置；算出命中角度與命中時的大小（劍身中段剛好在主角胸口） */
            const d = gSide(), c = chest(), C = center(); sky.C = C;
            const hit = Math.atan2(c.y - C.y, c.x - C.x), D = Math.hypot(c.x - C.x, c.y - C.y);
            const zh = Math.max(1, Math.min(3, D / (R0 + BL * 0.6))); /* 圓心到胸口＝(R0＋劍長×0.6)×z */
            const ahit = unwrap(sky.th, hit, d), W = { t: 0, d, a0: sky.th, ahit, aend: unwrap(ahit, raiseAng(U.fin), d) + (Math.abs(unwrap(ahit, raiseAng(U.fin), d) - ahit) < 1.5 ? d * TAU : 0), front: hit + d * 0.35, zh };
            sky.sw = W; sky.hd = d; /* v0.8.301 記住揮劍方向：巨手依此翻面 */
          };
          U.sw = []; for (let i = 0; i < N; i++) U.sw.push({ i, st: "rise", x: Boss.x, y: Boss.y - 160, phi: Math.PI / 2, t: 0, a: 0, d: DES[i] });
          const fr = (k) => { Boss._ultFrame = k; };
          const frOr = (k, fb) => { const SP = getBossSprite((Boss._morph && Boss._morph.sprite) || Stages[Boss.stageId].sprite), im = SP && SP.imgs[k]; fr(im && im.naturalWidth ? k : fb); }; /* v0.8.259 新關鍵格還沒生好就用替代格 */
          const ease = (o, x, y, k) => { o.x += (x - o.x) * k; o.y += (y - o.y) * k; };
          const launch = (s) => {
            let side = U.side = -U.side; if (Player.x + side * 420 > Config.worldWidth - 80 || Player.x + side * 420 < 80) side = U.side = -side;
            s.st = "aim"; s.t = 0; s.side = side; s.ok = false; s.lx = Player.x + side * 420; s.ly = G - 160;
            fr((s.lx - Boss.x) * Boss.facing < 0 ? "u3_back" : "u2_point"); /* 劍從他背後出手＝回指 */
            Sound.play("c_shing", 0.55, 1.15 + Math.random() * 0.1);
            /* v0.8.256 飛劍改「真的飛」判定（使用者：走開、甚至往劍走都打不到）：瞄準期間跟著主角保持 420px；出手後朝主角胸口直線飛，
               到胸口高度後水平繼續飛（走路躲不掉、迎上去更早碰到）；劍尖碰到主角身體那一刻才結算招架（guHit）。 */
            s.hit = false;
            s.h = { kind: "parry", dmg: 80, post: 18, dodgePlain: true, label: "【六劍・飛斬】",
              onParry: () => { s.ok = true; if (fxReady("boss4ult")) spawnFx("boss4ult", 2, Player.x + s.side * 45, Player.y - 125, { w: 280, dur: 0.4, facing: s.side }); } };
          };
          const swordResolve = (s) => { /* 劍碰到主角：完美招架＝彈飛插地；其他（被砍、普通格擋、瞬步閃過）＝飛回空中 */
            s.hit = true; const pc = Progress.parryCount;
            guHit(s.lx, s.h);
            if (s.ok) { s.st = "bounce"; s.t = 0; s.bx0 = s.x; s.by0 = s.y; s.bx1 = gClampX(Player.x + s.side * (150 + Math.random() * 60)); Sound.play("s4_sword_planted", 0.95, 1.0); spawnFloatingText(s.bx1, G - 250, "劍落！", "#fde047", 0.8); }
            else { s.st = "ret"; s.t = 0; Sound.play("c_slash_light", 0.6, 1.0); }
          };
          const swing = (i, cnt) => {
            const last = i === cnt - 1; /* 只揮一下時，那一下就是最後一下 */
            const FIN = 1.2, FRZ = 0.3; /* 最後一下：暗場聚光 FIN 秒 → 時停 FRZ 秒 → 閃光同時俯衝 */
            const wind = last ? FIN + FRZ + TS : i === 0 ? 1.1 : (cnt >= 4 && i === cnt - 2 ? SWG + 0.4 : SWG);
            if (i === 0) fr("u5_swingw");
            else { /* v0.8.259 上一刀命中後：順勢（u7）→ 手從身後繞上來（u8）→ 舉臂（u5）；原本命中瞬間就切回舉臂 */
              const t1 = U.t; frOr("u7_follow", "u6_swing");
              const tu = Math.max(0.2, Math.min(0.4, wind - TS - 0.02)); g.ev.push([t1 + Math.min(0.18, tu - 0.02), () => { if (!U.fin) frOr("u8_reraise", "u5_swingw"); }], [t1 + tu, () => { if (!U.fin) fr("u5_swingw"); }]); /* 最後一刀改擺聚劍，不被蓋掉 */ g.ev.sort((p2, q) => p2[0] - q[0]);
            }
            if (i === cnt - 2 && cnt >= 4) spawnFloatingText(sky.pv.x, sky.pv.y - 120, "…", "#e0f2fe", 0.9);
            const t0 = U.t, at = (dtv, fn) => { g.ev.push([t0 + dtv, fn]); g.ev.sort((p2, q) => p2[0] - q[0]); };
            if (last) { /* 大招最後一下的統一演出（第 3、5 關同款）：暗場＋聚光＋鏡頭拉近 → 時停 → 閃光 → 出手 → 命中亮暗閃、暗場放開 */
              U.fin = true; Game.gDimOn = true; Game.ultDimRGB = "186, 230, 253"; Game.ultDimY = sky.pv.y; g.camZ = 0.06; g.camF = 0.5; g.dim.push([t0, t0 + wind + 0.1]); fr("u4_gather"); /* 鏡頭對準兩人中間，主角要看得到自己 */
              Sound.play("c_gather", 1.0, 0.95); spawnFloatingText(sky.pv.x, sky.pv.y - 150, "天劍・終", "#fca5a5", 1.1);
              const tip = () => ({ x: sky.pv.x + Math.cos(sky.th) * sky.L * 0.95, y: sky.pv.y + Math.sin(sky.th) * sky.L * 0.95 });
              if (fxReady("gathergif") && Tune.v("gifFx")) spawnFx("gathergif", 0, sky.pv.x, sky.pv.y, { w: 560, dur: FIN, loop: true, fps: 12, seq: true, alpha: 0.85, follow: mid });
              at(FIN, () => { Game.ultLock = true; Player.vx = 0; sky.flash = 1; g.camZ = 0.1; hapticBuzz(30); }); /* 時停：主角不能動，天劍高舉懸停 */
              at(FIN + FRZ, () => { Game.ultLock = false; Sound.play("c_shing", 1.0, 0.9); screenFlash("rgba(240,249,255,0.6)", 0.5, 0.18); /* 閃光＝出手訊號 */
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Stage1GL.onQianJunFlash) { const p0 = tip(); Stage1GL.onQianJunFlash(p0.x, p0.y); }
                if (fxReady("spark")) { const p0 = tip(); spawnFx("spark", 2, p0.x, p0.y, { w: 420, dur: 0.3 }); } startCut(); fr("u6_swing"); Sound.play("s4_sky_swing", 1.0, 0.85); });
            } else at(wind - TS, () => { startCut(); fr("u6_swing"); Sound.play("s4_sky_swing", 0.9, 1.12 - sky.lv * 0.04); }); /* v0.8.261 天劍揮擊音在開始下劈時播（由遠到近），越凝實越低沉 */
            guStrike({ x: Player.x, track: true, lock: TS + 0.02, w: 900, delay: wind, kind: "parry", dmg: last ? 110 : 70, src: sky.pv.x, quiet: true, noDraw: true, noDodge: true, blockDmg: 25, label: "【天劍】",
              onParry: () => { U.swOk++; if (last) U.lastOk = true; },
              onFire: () => {
                const d = -gSide();
                if (fxReady("boss4ult2")) spawnFx("boss4ult2", 3, Player.x - d * 30, Player.y - 105, { w: last ? 520 : 380, dur: 0.4, facing: -d }); /* 命中閃 */
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(Player.x - d * 30, Player.y - 105, last);
                triggerShake(-d, 0.3, 12 + sky.lv * 3, 0.2); /* 揮擊音改在下劈開始（s4_sky_swing），命中由招架／受擊音負責 */ hapticBuzz(20 + sky.lv * 6);
                if (!last) { swing(i + 1, cnt); return; }
                U.fin = false; Game.gDimOn = false; Game.ultDim *= 0.25; g.camZ = 0.08; g.camF = 0; screenFlash("rgba(235,245,255,0.75)", 0.7, 0.35); addTrauma(0.45); triggerHitstopMs(100); /* 暗場瞬間放開＋亮暗閃 */
                if (U.swOk === cnt) { /* 天劍每一下都完美＝以小博大：架勢直接打滿 */
                  U.noPost = false; Game.slowT = 0.5; Game.slowScale = 0.3; Sound.play("c_clang_big", 1.0, 0.9); Sound.play("s4_sky_shatter", 1.0, 0.95); triggerHitstopMs(120); addTrauma(0.6);
                  showBanner("六劍歸一", "天　劍　崩　碎", 1300, "#7dd3fc"); sky.broken = 1;
                  { const m0 = mid(); if (fxReady("boss4ult2")) spawnFx("boss4ult2", 2, m0.x, m0.y, { w: 620, dur: 0.7 }); if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onMirrorShatter(m0.x, m0.y, true); } /* 天劍崩碎（生圖） */
                  damageBossPosture(Boss.maxPosture, "【天劍崩碎】架勢打滿！", null, true, false, true);
                } else if (U.lastOk) { /* v0.8.258 方案 A：最後一下完美＝一定有大回饋（慢動作、天劍當場彈碎、重擊音），架勢依「天劍完美幾下／共幾下」給比例 */
                  const pct = U.swOk / cnt, m0 = mid();
                  U.noPost = false; Game.slowT = 0.35; Game.slowScale = 0.35; Sound.play("c_clang_big", 1.0, 1.0); Sound.play("s4_sky_shatter", 0.9, 1.0); triggerHitstopMs(110); addTrauma(0.45); hapticBuzz([40, 20, 60]);
                  sky.broken = 1; sky.gh.length = 0;
                  if (fxReady("boss4ult2")) spawnFx("boss4ult2", 2, m0.x, m0.y, { w: 600 * Math.max(0.8, sky.z), dur: 0.7 });
                  if (fxReady("boss4ult")) spawnFx("boss4ult", 2, sky.pv.x, sky.pv.y, { w: 340 * Math.max(0.8, sky.z), dur: 0.45 });
                  if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onMirrorShatter(m0.x, m0.y, true);
                  showBanner("天劍彈碎", `完　美　${U.swOk}／${cnt}`, 1100, "#7dd3fc");
                  damageBossPosture(Boss.maxPosture * pct, `【天劍彈碎】架勢 +${Math.round(pct * 100)}%`, null, true);
                } else {
                  spawnFloatingText(Boss.x, Boss.y - 240, U.swOk ? `〔天劍未破：${cnt} 下要全部完美〕` : "〔劍魂收劍〕", "#cbd5e1", 1.3);
                  g.ev.push([U.t + 0.28, () => { /* v0.8.257 最後一刀揮完：巨手與天劍一起碎裂消失（不再停在空中再不見） */
                    if (sky.broken) return; const m0 = mid(); sky.broken = 1; sky.gh.length = 0;
                    if (fxReady("boss4ult2")) spawnFx("boss4ult2", 2, m0.x, m0.y, { w: 560 * Math.max(0.8, sky.z), dur: 0.7 });
                    if (fxReady("boss4ult")) spawnFx("boss4ult", 2, sky.pv.x, sky.pv.y, { w: 320 * Math.max(0.8, sky.z), dur: 0.45 });
                    if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onMirrorShatter(m0.x, m0.y, true);
                    Sound.play("s4_sky_shatter", 0.85, 1.05); triggerShake(0, 0.2, 8, 0.15);
                  }]); g.ev.sort((p2, q) => p2[0] - q[0]);
                }
                g.rest = [U.t + 0.45, 2.2];
                frOr("u7_follow", "u6_swing"); g.ev.push([U.t + 0.45, () => { if (Boss._ult) frOr("17_kneel", "u6_swing"); }]); g.ev.sort((p2, q) => p2[0] - q[0]); /* 力竭喘息格 */
              } });
          };
          g.ev.push([0, () => { fr("u1_summon"); Boss.facing = gSide(); Sound.play("s4_summon", 1.0, 1.0); }]); /* v0.8.261 專屬召劍音 */
          U.sw.forEach((s, i) => g.ev.push([0.35 + i * 0.09, () => { const p = slot(i); if (fxReady("boss4ult")) spawnFx("boss4ult", 0, p.x, p.y, { w: 230, dur: 0.5 }); s.x = p.x; s.y = p.y; s.a = 1; }])); /* v0.8.250 召劍光（生圖） */
          g.ev.push([1.4, () => { U.ph = "atk"; U.atkEnd = U.t + ATK; fr("u2_point"); hintOnce("gu4n", "六劍朝宗｜完美招架＝打落飛劍　空中剩越多，天劍砍越多下"); }]);
          g.tick = (dt) => {
            const t = U.t; Boss.facing = gSide();
            sky.a = Math.min(1, sky.a + dt * 1.5); if (sky.flash > 0) sky.flash -= dt * 3;
            for (const s of U.sw) {
              s.t += dt;
              if (s.st === "rise" || s.st === "air") { const p = slot(s.i); ease(s, p.x, p.y + Math.sin(performance.now() / 600 + s.i) * 8, Math.min(1, dt * 5)); s.phi += (Math.PI / 2 - s.phi) * Math.min(1, dt * 6); s.a = Math.min(1, s.a + dt * 2.5); if (s.st === "rise" && s.t > 0.8) s.st = "air"; }
              else if (s.st === "aim") { s.lx = gClampX(Player.x + s.side * 420); ease(s, s.lx, s.ly, Math.min(1, dt * 9)); const ty = Player.y - 100; s.phi = Math.atan2(ty - s.y, Player.x - s.x); if (s.t >= A) { s.st = "fly"; s.t = 0;
                  const tx = Player.x, ty2 = Player.y - 110, dx = tx - s.x, dy = ty2 - s.y, dd = Math.max(1, Math.hypot(dx, dy)), sp = dd / F; s.vx = dx / dd * sp; s.vy = dy / dd * sp; s.ty = ty2; s.dir = dx >= 0 ? 1 : -1; s.vx = s.dir * Math.max(Math.abs(s.vx), 900);
                  Sound.play("c_sword_throw", 0.75, 1.1 + Math.random() * 0.1);
                if (fxReady("boss4ult")) { const fd = Math.cos(s.phi) >= 0 ? 1 : -1; spawnFx("boss4ult", 1, s.x, s.y, { w: 340, h: 200, dur: F + 0.1, facing: fd, follow: () => ({ x: s.x - fd * 120, y: s.y }) }); } } }
              else if (s.st === "fly") { /* 直線飛：到胸口高度後改水平；劍尖碰到主角身體＝結算；飛過主角 320px 或出場＝沒中、飛回 */
                s.x += s.vx * dt; s.y += s.vy * dt; if ((s.vy > 0 && s.y >= s.ty) || (s.vy < 0 && s.y <= s.ty)) { s.y = s.ty; s.vy = 0; } s.phi = Math.atan2(s.vy, s.vx);
                if (!s.hit && Player.state !== "execution" && Math.abs(s.x - Player.x) < 40 && s.y > Player.y - 235 && s.y < Player.y + 6) swordResolve(s);
                else if ((s.x - Player.x) * s.dir > 320 || s.x < 60 || s.x > Config.worldWidth - 60 || s.t > 2.5) { s.st = "ret"; s.t = 0; } }
              else if (s.st === "bounce") { const p = Math.min(1, s.t / 0.4); s.x = s.bx0 + (s.bx1 - s.bx0) * p; s.y = s.by0 + (G + 22 - s.by0) * p - Math.sin(p * Math.PI) * 160; s.phi += dt * 22 * s.side; if (p >= 1) { s.st = "planted"; s.phi = Math.PI / 2 + s.side * 0.22; s.x = s.bx1; s.y = G + 22; if (fxReady("boss4ult")) spawnFx("boss4ult", 3, s.x, groundFxY("boss4ult", 3, 240), { anchor: "b", w: 240, dur: 0.5 }); emitDust(s.x, G, 1, 3, 1.0); emitDust(s.x, G, -1, 3, 1.0); addTrauma(0.15); } }
              else if (s.st === "ret") { const p = slot(s.i); ease(s, p.x, p.y, Math.min(1, dt * 6)); s.phi += (Math.PI / 2 - s.phi) * Math.min(1, dt * 5); if (s.t > 0.55) s.st = "air"; }
              else if (s.st === "merge") { if (s.t >= 0) { { const m0 = mid(); ease(s, m0.x, m0.y, Math.min(1, dt * 7)); } s.phi += (Math.PI / 2 - s.phi) * Math.min(1, dt * 8); if (s.t > 0.35) { s.st = "gone"; sky.lv++; sky.flash = 1; { const m0 = mid(); if (fxReady("boss4ult2")) spawnFx("boss4ult2", 1, m0.x, m0.y - 60, { w: 260, dur: 0.4 }); } Sound.play("c_gather", 0.45, 1.3 + sky.lv * 0.06); hapticBuzz(12); } } }
              if (U.ph === "rest" && s.st === "planted") s.a = Math.max(0, s.a - dt * 0.6);
            }
            if (U.ph === "atk") {
              const busy = U.sw.some(s => s.st === "aim" || s.st === "fly" || s.st === "bounce" || s.st === "ret"), air = U.sw.filter(s => s.st === "air");
              U.next -= dt;
              if (U.next <= 0 && t + A + F < U.atkEnd && air.length && !U.sw.some(s => s.st === "aim")) { const s = air[Math.floor(Math.random() * air.length)]; launch(s); U.next = GAP * (0.85 + Math.random() * 0.3); }
              const allDown = !U.sw.some(s => s.st !== "planted");
              if ((t >= U.atkEnd || allDown) && !busy) { /* ③ 匯聚 */
                U.ph = "merge"; U.n = U.sw.filter(s => s.st === "air").length; fr("u4_gather"); if (U.n) Sound.play("s4_sky_merge", 0.75 + U.n * 0.04, 1.08 - U.n * 0.03); /* v0.8.261 天劍凝實音（越多劍越大聲、越低沉） */
                if (U.n && Tune.v("gifFx") && fxReady("b4mergegif")) spawnFx("b4mergegif", 0, sky.x, sky.y + 225, { w: 600, dur: 0.6 + U.n * 0.2 + 0.3, loop: true, fps: 12, seq: true, alpha: 0.85, follow: mid }); /* v0.8.250 劍匯天劍 GIF */ g.dim.push([t, t + 0.6 + U.n * 0.2 + 0.9]);
                let k = 0; for (const s of U.sw) if (s.st === "air") { s.st = "merge"; s.t = -k * 0.2; k++; }
                spawnFloatingText(sky.x, G - 560, U.n ? `${U.n} 劍歸宗` : "天劍無劍可歸", U.n ? "#fca5a5" : "#a5f3fc", 1.2);
                U.mergeEnd = t + 0.6 + U.n * 0.2;
                if (!U.n) hintOnce("gu4zero", "六劍全落：天劍虛弱，只砍一下——完美招架就破他的架勢！");
              }
            } else if (U.ph === "merge" && t >= U.mergeEnd) {
              U.ph = "swing"; fr("14_cast");
              if (U.n >= N && fxReady("b4burstgif")) { const m0 = mid(); spawnFx("b4burstgif", 0, m0.x, m0.y, { w: 1000, dur: 1.0, fps: 16, seq: true }); } /* 六劍全歸爆發 GIF */
              if (U.n >= N) { screenFlash("rgba(186,230,253,0.85)", 0.7, 0.4); triggerShake(0, 0.6, 34, 0.5); addTrauma(0.6); if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onBossImpact(sky.pv.x, sky.pv.y, true); hapticBuzz([50, 30, 80]); Sound.play("c_slam_huge", 0.9, 1.1); showBanner("天劍凝實", "六　劍　歸　宗", 1200, "#fca5a5"); }
              else if (U.n >= 3) { triggerShake(0, 0.35, 16, 0.3); Sound.play("c_shing", 0.9, 0.9); }
              hintOnce("gu4sw", "天劍 " + (U.n + 1) + " 下｜瞬步閃不開　全部完美＝破架勢");
              swing(0, U.n + 1);
            }
            if (U.ph === "swing" || U.ph === "rest") { /* 以圓心旋轉：沒在揮時舉在上方；揮時轉一整圈 */
              sky.ha = Math.min(0.9, sky.ha + dt * 2); sky.sa = Math.min(1, sky.sa + dt * 3);
              const Ct = center(); if (!sky.C) sky.C = { x: sky.pv.x - Math.cos(sky.th) * R0 * sky.z, y: sky.pv.y - Math.sin(sky.th) * R0 * sky.z }; const kc = Math.min(1, dt * 4); if (!sky.sw) { sky.C.x += (Ct.x - sky.C.x) * kc; sky.C.y += (Ct.y - sky.C.y) * kc; }
              const W = sky.sw;
              if (W && !Game.ultLock) {
                W.t += dt;
                if (W.t < TS) { const u = W.t / TS; sky.th = W.a0 + (W.ahit - W.a0) * Math.pow(u, 1.7); } /* 加速劈下 */
                else if (W.t < TS + TB) { const u = (W.t - TS) / TB; sky.th = W.ahit + (W.aend - W.ahit) * (1 - (1 - u) * (1 - u)); } /* 繼續轉、經過他身後回到上方（減速） */
                else { sky.th = W.aend; sky.sw = null; }
                sky.z = zAt(sky.th, W);
                sky.ghT -= dt; if (sky.ghT <= 0) { sky.ghT = 0.04; } /* 殘影每 0.04 秒一道（約 5 道） */
              } else if (!Game.ultLock && U.ph === "swing") { /* 舉劍：慢慢轉到上方偏後、縮小 */
                const ra = raiseAng(U.fin); let da = ra - sky.th; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
                sky.th += da * Math.min(1, dt * (U.fin ? 3 : 6)) + (U.fin ? Math.sin(performance.now() / 40) * 0.004 : 0);
                sky.z += ((U.fin ? 0.55 : ZF) - sky.z) * Math.min(1, dt * 5);
              }
              sky.L = BL * sky.z; sky.pv.x = sky.C.x + Math.cos(sky.th) * R0 * sky.z; sky.pv.y = sky.C.y + Math.sin(sky.th) * R0 * sky.z; /* 握點＝圓心沿劍身方向 R0 */
              if (W && !Game.ultLock && sky.ghT === 0.04) sky.gh.push({ x: sky.pv.x, y: sky.pv.y, th: sky.th, L: sky.L, z: sky.z, a: 0.45 });
            } else { sky.pv.x = sky.x; sky.pv.y = sky.y; sky.th = Math.PI / 2; sky.L = 450; sky.z = 1; sky.sa = 1; sky.ha = Math.max(0, sky.ha - dt * 2); }
            for (let i = sky.gh.length - 1; i >= 0; i--) { sky.gh[i].a -= dt * 2.25; if (sky.gh[i].a <= 0) sky.gh.splice(i, 1); } /* 0.2 秒淡出 */
            if (g.rested && U.ph !== "rest") U.ph = "rest";
            for (let i = U.trail.length - 1; i >= 0; i--) { U.trail[i].t += dt; if (U.trail[i].t > 0.3) U.trail.splice(i, 1); }
          };
          /* 佔位繪製：飛劍、天劍、刀光（待生圖） */
          const blade = (x, y, phi, L, W, fill, stroke, alpha, glow) => {
            ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(phi);
            if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 22; }
            ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(0, -W * 0.5); ctx.lineTo(L * 0.86, -W * 0.5); ctx.lineTo(L, 0); ctx.lineTo(L * 0.86, W * 0.5); ctx.lineTo(0, W * 0.5); ctx.closePath(); ctx.fill();
            ctx.shadowBlur = 0; ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.5, W * 0.08); ctx.stroke();
            ctx.fillStyle = stroke; ctx.fillRect(-W * 0.2, -W * 1.1, W * 0.4, W * 2.2); ctx.fillStyle = "#7c2d12"; ctx.fillRect(-W * 2.2, -W * 0.3, W * 2, W * 0.6);
            ctx.restore();
          };
          g.draw = () => {
            const k = sky.lv / N, al = sky.a * (sky.broken ? 0 : 0.16 + 0.74 * k) + Math.max(0, sky.flash) * 0.25;
            const SW = partImg("sw1"), AU = fxReady("b4auragif") && fxSheet("b4auragif").img, now = performance.now();
            if (!fxReady("boss4ult2")) for (const tr of U.trail) { /* 備案：程式畫刀光弧（生圖沒載到才用） */
              const a = 1 - tr.t / 0.3; ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = `rgba(224, 242, 254, ${0.45 * a})`; ctx.lineWidth = 16 + tr.k * 4; ctx.shadowColor = "#7dd3fc"; ctx.shadowBlur = 30;
              ctx.beginPath(); ctx.arc(tr.x, tr.y, 420, Math.PI / 2 - Math.max(tr.a0, tr.a1), Math.PI / 2 - Math.min(tr.a0, tr.a1)); ctx.stroke(); ctx.restore();
            }
            if (sky.a > 0 && !sky.broken) {
              const HD = fxReady("boss4intro") && fxSheet("boss4intro").img;
              const body = (x, y, th, L, a, ghost, z) => { /* 握點 (x,y)＝劍柄；sw1 圖劍首在上、劍尖朝下，握處約在圖長 10%；z＝景深縮放 */
                z = z || 1; const K = SW ? L / SW.naturalHeight : 1, sw = SW ? SW.naturalWidth * K : 50;
                ctx.save(); ctx.translate(x, y); ctx.rotate(th - Math.PI / 2); ctx.globalAlpha = a;
                const SL = ghost && SW ? silImg(SW, "#94a3b8") : null; /* v0.8.258 空洞騎士式：殘影＝單色劍形剪影（不再是發光複製） */
                if (SL) ctx.drawImage(SL, -sw / 2, -L * 0.1, sw, L);
                else if (SW) { if (sky.flash > 0 && !ghost) ctx.filter = "brightness(1.8)"; ctx.drawImage(SW, -sw / 2, -L * 0.1, sw, L); ctx.filter = "none"; }
                else { ctx.fillStyle = "#bae6fd"; ctx.fillRect(-25, -L * 0.1, 50, L); }
                if (!ghost && AU && sky.lv >= 3) { /* 凝實光焰（GIF 16 格循環，圖已壓成正方形：還原 160:360 比例） */
                  const f = Math.floor(now / 80) % 16, H = L * 1.15, W = H * 160 / 360; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = sky.a * (sky.lv >= N ? 1 : 0.55);
                  ctx.drawImage(AU, (f % 4) * 256, Math.floor(f / 4) * 256, 256, 256, -W / 2, -L * 0.18, W, H);
                }
                if (!ghost && HD && sky.ha > 0) { /* 第一階段那隻半透明巨手（boss4intro 列 2，手腕在上、握處約在格內 (125,165)） */
                  const S = 380 * z / 256, col = Math.floor(now / 160) % 4; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = sky.ha;
                  if ((sky.hd || -1) > 0) ctx.scale(-1, 1); /* v0.8.301 主角在古靈右側時劍反向旋轉，手要沿劍軸翻面（使用者：握法是反的） */
                  ctx.drawImage(HD, col * 256, 512, 256, 256, -125 * S, -165 * S, 256 * S, 256 * S);
                }
                ctx.restore();
              };
              U.drawSky = (front) => { /* 遠（z<0.85）畫在角色後面、近的畫在最上層 */
                for (const q of sky.gh) if ((q.z >= 0.85) === front) body(q.x, q.y, q.th, q.L, q.a * Math.min(1, al), true, q.z); /* 揮劍殘影（單色剪影） */
                if ((sky.z >= 0.85) === front && sky.sa > 0) body(sky.pv.x, sky.pv.y, sky.th, sky.L, Math.min(1, al) * sky.sa * (sky.z < 0.85 ? 0.8 : 1), false, sky.z);
              };
              U.drawSky(false);
              if (U.ph === "merge" || (U.ph === "swing" && !sky.sw)) {
                if (fxReady("boss4uis")) U.cntOn = true; /* v0.8.288 匯劍計數改生圖，畫在最上層（drawTop） */
                else { ctx.save(); ctx.font = "800 22px 'Noto Serif TC', serif"; ctx.textAlign = "center"; ctx.fillStyle = sky.lv >= N ? "#fca5a5" : "#e0f2fe"; ctx.globalAlpha = 0.9; ctx.fillText("天劍 " + "◆".repeat(sky.lv) + "◇".repeat(N - sky.lv), sky.pv.x, sky.pv.y - 120); ctx.restore(); }
              }
            }
            for (const s of U.sw) {
              if (s.st === "gone" || s.a <= 0) continue;
              const planted = s.st === "planted";
              if (s.st === "aim") { const tx = Player.x - s.x, ty = Player.y - 100 - s.y, d = Math.hypot(tx, ty);
                if (fxReady("boss4ui")) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.9; ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(ty, tx)); /* v0.8.288 瞄準線改生圖金色靈絲（列 0 循環、拉長到兩點距離） */
                  ctx.drawImage(fxSheet("boss4ui").img, (Math.floor(now / 90) % 4) * 256, 0, 256, 256, 0, -70, d, 140); ctx.restore(); }
                else { ctx.save(); ctx.strokeStyle = "rgba(253, 224, 71, 0.55)"; ctx.setLineDash([12, 10]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(Player.x, Player.y - 100); ctx.stroke(); ctx.restore(); } }
              const img = partImg(s.d + (s.st === "aim" || s.st === "fly" ? "2" : "1"));
              if (img) { /* v0.8.250 劍陣生圖（劍尖朝下、劍尖約在 (147, 398)）：以劍尖為準旋到 phi 方向 */
                const K = 0.45;
                if (s.st === "fly") swordGhostMove(s, "f", img, s.x, s.y, s.phi - Math.PI / 2, -147 * K, -398 * K, img.naturalWidth * K, img.naturalHeight * K, 40); else s._gf = null; /* v0.8.259 飛劍剪影殘影 */ ctx.save(); ctx.globalAlpha = s.a * (planted ? 0.9 : 1);
                if (planted) { ctx.beginPath(); ctx.rect(s.x - 300, s.y - 600, 600, G + 4 - (s.y - 600)); ctx.clip(); } /* 插進地裡的部分不畫 */
                ctx.translate(s.x, s.y); ctx.rotate(s.phi - Math.PI / 2);
                ctx.drawImage(img, -147 * K, -398 * K, img.naturalWidth * K, img.naturalHeight * K); ctx.restore();
              } else {
                const L = 150, hx = s.x - Math.cos(s.phi) * L, hy = s.y - Math.sin(s.phi) * L;
                blade(hx, hy, s.phi, L, 13, planted ? "#94a3b8" : "#e2e8f0", planted ? "#475569" : "#7dd3fc", s.a * (planted ? 0.85 : 1), s.st === "fly" || s.st === "aim" ? "#fde047" : null);
              }
            }
          };
          g.drawTop = () => { if (U.drawSky && !sky.broken && sky.a > 0) U.drawSky(true);
            if (U.cntOn && (U.ph === "merge" || (U.ph === "swing" && !sky.sw))) { /* v0.8.288 匯劍計數（prompts/4/10，不透明版 boss4uis）：列 1 已匯入、列 2 空槽、列 3 點亮 0.4 秒；位置＝Boss 血條下方，避開天劍白光 */
              const I = fxSheet("boss4uis").img, t = performance.now() / 1000, z = 64, gp = 32, cx = Game.camera.x + Config.baseWidth * 0.8, x0 = cx - (N - 1) * gp / 2, y = ultViewTop() + 112; sky.lt = sky.lt || [];
              { const bw = N * gp + 46, g2 = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0); g2.addColorStop(0, "rgba(10,14,28,0)"); g2.addColorStop(0.2, "rgba(10,14,28,0.6)"); g2.addColorStop(0.8, "rgba(10,14,28,0.6)"); g2.addColorStop(1, "rgba(10,14,28,0)");
                ctx.save(); ctx.fillStyle = g2; ctx.fillRect(cx - bw / 2, y - 30, bw, 60); ctx.restore(); }
              ctx.save();
              for (let i = 0; i < N; i++) { const on = i < sky.lv; if (on && !sky.lt[i]) sky.lt[i] = t; const e = on ? t - sky.lt[i] : 0;
                const row = !on ? 2 : e < 0.4 ? 3 : 1, col = row === 3 ? Math.min(3, Math.floor(e / 0.1)) : Math.floor(t * 7 + i) % 4;
                ctx.globalAlpha = !on ? 0.9 : sky.lv >= N ? 0.85 + 0.15 * Math.sin(t * 12) : 1; ctx.drawImage(I, col * 256, row * 256, 256, 256, x0 + i * gp - z / 2, y - z / 2, z, z); }
              ctx.restore();
            } };
          g.cue = () => { /* 招架光圈：依劍實際還要多久碰到主角倒數（與判定同源） */
            let best = null;
            for (const s of U.sw) {
              let tl = null;
              if (s.st === "fly" && !s.hit) { const d = (Player.x - s.x) * s.dir; if (d > -40) tl = Math.max(0, d - 40) / Math.abs(s.vx); }
              else if (s.st === "aim") tl = (A - s.t) + F * 0.9;
              if (tl != null && (!best || tl < best.tl)) best = { tl, row: 0 };
            }
            return best;
          };
          return g;
      };
