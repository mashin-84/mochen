      /* ===== v0.8.180 灰盒招牌大招引擎（第 4～9 關）＋關卡機制（金光盾、玄武硬殼、三階段） =====
         招式資料 moves.X.ult = "g_xxx"（ULT_CFG 也要有同名條目，ultStart 才會接手）；ultUpdate 轉給 gultStep。
         大招＝時間軸事件（build 回傳 {ev:[[秒, fn]…], rest:[開始, 長度], dim:[[起,迄]…], tick}），事件用兩種「危險物」組成：
           guStrike：定點打擊（地上預警圈 → delay 秒後結算）。kind：parry 黃＝可招架／red 紅＝不能招架（走開或瞬步）／jump 紅低帶＝跳過
           guWave：  會移動的波（low＝矮，可跳；否則頂天）。kind：parry 可招架／red 只能瞬步穿過
         光圈倒數畫在主角身上（黃＝可招架、紅＝不能招架），時間與判定同源。
         ⚠ 全部是程式畫的佔位，之後每招換專屬生圖特效與關鍵格。 */
      const GU = { hz: [], msg: 0 };
      function guStrike(o) { const h = Object.assign({ type: "strike", t: 0, w: 160, delay: 0.8, kind: "red", dmg: 200, post: 18, lock: 0.3, label: "大招命中！" }, o); GU.hz.push(h); return h; }
      function guWave(o) { GU.hz.push(Object.assign({ type: "wave", t: 0, speed: 850, depth: 150, low: false, kind: "red", dmg: 220, post: 16, h: 60, label: "大招命中！" }, o)); }
      function guHit(srcX, h) {
        if (Player.state === "execution" || Boss.hp <= 0 || Game.bossDeath) return;
        const dir = Player.x >= srcX ? 1 : -1;
        if (h.kind === "parry") {
          const sx = Boss.x, sp = Boss.isPerilous, st = Boss.perilType, svx = Boss.vx;
          Boss.x = srcX === Player.x ? Player.x - Player.facing * 40 : srcX; Boss.isPerilous = false; Boss.perilType = null;
          const pc = Progress.parryCount;
          if (h.needFace && Player.facing !== (srcX >= Player.x ? 1 : -1) && !(Player.invulnTimer > 0)) { /* v0.8.209 背後來的刀：沒轉身面向就擋不到 */
            Boss.x = sx; Boss.isPerilous = sp; Boss.perilType = st; Boss.vx = svx;
            takeDamage(bossDmg(h.dmg), dir, "【背後中劍】要先轉身！"); return;
          }
          const hp0 = Player.hp, wasParry = Player.state === "parry";
          if (h.noDodge && Player.invulnTimer > 0 && Player.state !== "parry") { Boss.x = sx; Boss.isPerilous = sp; Boss.perilType = st; Boss.vx = svx; takeDamage(bossDmg(h.dmg), dir, "【範圍太大】瞬步閃不開！"); return; } /* v0.8.249 六劍朝宗天劍：只能招架 */
          if (h.dodgePlain && Player.invulnTimer > 0) { Boss.x = sx; Boss.isPerilous = sp; Boss.perilType = st; Boss.vx = svx; spawnFloatingText(Player.x, Player.y - 95, "閃過", "#94a3b8", 0.8); return; } /* v0.8.235 瞬步可閃但沒獎勵 */
          if ((h.hpPct || h.lethal) && !wasParry) { /* 千鈞一擊沒擋：比例重創＋基礎致死下限（可無視受擊無敵）＋擊飛 */
            Boss.x = sx; Boss.isPerilous = sp; Boss.perilType = st; Boss.vx = svx;
            const dmg = h.hpPct
              ? Math.max(bossDmg(h.minDmg || h.dmg || 400), Math.round(Player.hp * h.hpPct))
              : Math.max(0, Player.hp - 1);
            if (dmg > 0) takeDamage(dmg, dir, "【千鈞壓頂】", h.ignoreHurtInv ? { ignoreHurtInv: true } : null);
            Player.vx = dir * 1050; triggerHitstopMs(150); addTrauma(0.95); return;
          }
          resolveBossStrike({ damage: h.dmg, parryPostureDmg: h.post });
          Boss.x = sx; Boss.isPerilous = sp; Boss.perilType = st; Boss.vx = svx;
          if (h.onParry && Progress.parryCount > pc) h.onParry(h);
          else if (h.blockDmg && wasParry && Player.hp === hp0 && !(Player.invulnTimer > 0)) { /* v0.8.231 千鈞一擊：普通格擋擋不住，被震飛扣血 */
            takeDamage(bossDmg(h.blockDmg), dir, "【千鈞壓頂】普通格擋擋不住！", h.ignoreHurtInv ? { ignoreHurtInv: true } : null); Player.vx = dir * 820;
          }
          return;
        }
        if (Player.invulnTimer > 0) { perfectDodgeFx("【瞬步閃過】", 8); return; }
        if (ultHardBlock(h.dmg, dir, h.label)) return; /* v0.8.184 次佳解 */
        takeDamage(bossDmg(h.dmg), dir, h.label);
      }
      function gultTick(dt) {
        const H = GU.hz; if (!H.length) return;
        const G = Config.groundY;
        for (let i = H.length - 1; i >= 0; i--) {
          const h = H[i]; h.t += dt;
          if (h.type === "strike") {
            if (!h.done) {
              if (h.track && h.delay - h.t > h.lock) h.x += (Player.x - h.x) * Math.min(1, dt * 9);
              if (h.t >= h.delay) {
                h.done = true; h.ft = 0;
                const inside = Math.abs(Player.x - h.x) <= h.w * 0.5;
                if (inside && !(h.kind === "jump" && Player.y < G - 38)) guHit(h.srcBoss ? Boss.x : h.srcOff ? h.x + h.side * h.srcOff : h.src != null ? h.src : h.x, h);
                else if (inside && h.kind === "jump") spawnFloatingText(Player.x, Player.y - 95, "躍過！", "#34d399", 1.0);
                if (!h.quiet) { triggerShake(0, 0.3, h.w > 300 ? 22 : 10, 0.2); Sound.play(h.kind === "parry" ? "slash" : "hit", 0.6, 0.8); }
                if (h.onFire) h.onFire(h);
              }
            } else { h.ft += dt; if (h.ft > 0.3) H.splice(i, 1); }
          } else {
            h.x += h.dir * h.speed * dt;
            if (h.x < -500 || h.x > Config.worldWidth + 500 || h.t > (h.life || 6)) { H.splice(i, 1); continue; }
            if (h.done) continue;
            const rel = (Player.x - h.x) * h.dir;
            if (rel > 10 || rel < -h.depth) continue;
            if (Player.state === "execution") { h.done = true; continue; }
            if (h.low && Player.y < G - h.h) continue;
            h.done = true;
            const hp0 = Player.hp; guHit(h.x - h.dir * 60, h);
            if (h.kind === "parry" && Player.hp === hp0 && Player.state === "parry") h.cut = true;
          }
        }
      }
      function guCue() { /* 最近一次會打到主角的倒數（秒）與顏色列：0 黃、1 紅 */
        let best = null;
        { const Uc = Boss._ult; if (Uc && Uc.g && Uc.g.cue) { const c = Uc.g.cue(); if (c) best = c; } } /* v0.8.256 大招自訂倒數（第 4 關飛劍） */
        for (const h of GU.hz) {
          if (h.done) continue; let tl;
          if (h.type === "strike") { if (Math.abs(Player.x - h.x) > h.w * 0.5 + (h.track ? 400 : 0)) continue; tl = h.delay - h.t; }
          else { const d = (Player.x - h.x) * h.dir; if (d < 0) continue; tl = d / h.speed; }
          if (!best || tl < best.tl) best = { tl, row: h.kind === "parry" ? 0 : 1 };
        }
        if (typeof Game !== "undefined" && Game.flyingSwords && Game.flyingSwords.length) {
          const px = Player.x, py = Player.y - 80;
          for (const sw of Game.flyingSwords) {
            if (!sw.xw || sw.reflected) continue;
            const spd = Math.hypot(sw.vx, sw.vy);
            if (spd < 1) continue;
            const dx = px - sw.x, dy = py - sw.y;
            const proj = (dx * sw.vx + dy * sw.vy) / spd;
            if (proj < 0) continue;
            const perp = Math.abs(dx * sw.vy - dy * sw.vx) / spd;
            if (perp < 95) {
              const tl = proj / spd;
              if (!best || tl < best.tl) best = { tl, row: 0 };
            }
          }
        }
        return best;
      }
      function gultCleanup(cancel) { /* ultEnd 呼叫 */
        if (Boss._ult && Boss._ult.g && Boss._ult.g.end) Boss._ult.g.end();
        Boss._introHide = false; Boss._gImm = false; Boss._ultAir = false; Boss._ultFrame = null; Boss.y = Config.groundY; Boss._xfDur = 0; Game.ultNoFace = false; Game.gDimOn = false; Game.ultDimRGB = null; Game.ultDimY = null;
        if (cancel) GU.hz.length = 0;
        const p = Game.partner; if (p && p.state === "ultchant") { p.state = "idle"; p.cd = 3; p.kind = null; }
      }
      function gultStep(U, dt) {
        if (!U.g) { U.g = GULT[U.kind](U); U.g.ev.sort((a, b) => a[0] - b[0]); U.g.i = 0; }
        const g = U.g; U.t += dt; const t = U.t; Boss.vx = 0; Boss.nextImpactIn = 999;
        while (g.i < g.ev.length && g.ev[g.i][0] <= t) g.ev[g.i++][1]();
        if (g.tick) g.tick(dt);
        if (!Boss._ult) return true; /* tick 裡已結束 */
        const r = g.rest;
        if (t >= r[0] + r[1]) { ultEnd(false); return true; }
        if (t >= r[0]) {
          if (!g.rested) { g.rested = true; Boss._introHide = false; Boss._ultAir = false; Boss.y = Config.groundY; Game.ultCam = 0; Game.ultFocus = false; if (g.restText) spawnFloatingText(Boss.x, Boss.y - 170, g.restText, "#fde047", 1.2); }
          Boss.state = "recover"; Boss._ultRest = true; Boss.stateTimer = r[0] + r[1] - t; Boss.stateDur = r[1]; Boss._ucd = Math.max(0, (Boss._ucd || 0) - dt * 3);
          return true;
        }
        Boss.state = "ult";
        const dimOn = (g.dim || []).some(d => t >= d[0] && t < d[1]);
        Boss._ucd = Math.max(0, Math.min(0.8, (Boss._ucd || 0) + (dimOn ? dt * 2.5 : -dt * 3))); Boss._ucdPos = { x: Boss.x, y: Boss.y - 110 };
        Game.ultCam = dimOn ? (g.camZ || 0.12) : -0.05; Game.ultFocus = dimOn ? (g.camF || true) : 0.5;
        return true;
      }
      /* ---------- 各關大招時間軸 ---------- */
      const gSide = () => (Player.x >= Boss.x ? 1 : -1);
      const gClampX = (x) => Math.max(140, Math.min(Config.worldWidth - 140, x));
      function gVanish(on) { Boss._introHide = on; Boss._ultAir = on; if (fxReady("spark")) spawnFx("spark", 2, Boss.x, Boss.y - 100, { w: 300, dur: 0.35 }); Sound.play("mikiri", 0.5, on ? 1.7 : 1.3); }
      function gMove(U, dt) { /* v0.8.269 大招補間移動 Boss：U.mv={x0,y0,x1,y1,t,dur,ease:in|out|arc|lin,trail}；trail＝殘影 */
        const M = U.mv; if (!M) return;
        M.t += dt; const p = Math.min(1, M.t / M.dur), e = M.ease === "in" ? p * p : M.ease === "out" ? 1 - (1 - p) * (1 - p) : p;
        Boss.x = M.x0 + (M.x1 - M.x0) * e; Boss.y = M.y0 + (M.y1 - M.y0) * e - (M.ease === "arc" ? Math.sin(Math.PI * p) * 170 : 0);
        if (M.trail && !Boss._introHide) { M.gt = (M.gt || 0) - dt; if (M.gt <= 0 && Boss._curImg && Game.afterimages.length < 24) { M.gt = 0.02; Game.afterimages.push({ x: Boss.x, y: Boss.y, w: Boss.w, h: Boss.h, alpha: 0.55, spr: Boss._curImg, s: bossVis(Stages[Boss.stageId]).k, f: Boss.facing, color: "#7c3aed", by: 40 }); } }
        if (p >= 1) U.mv = null;
      }
      function gFrOr(k, fb) { /* v0.8.273 新生圖關鍵格還沒載入就用替代格 */
        const st = Stages[Boss.stageId], sp = (Boss._morph && Boss._morph.sprite) || (st.stances && st.stances[Boss.stance] && st.stances[Boss.stance].sprite) || st.sprite, SP = getBossSprite(sp), im = SP && SP.imgs[k];
        Boss._ultFrame = im && im.naturalWidth ? k : fb;
      }
      function s5sh() { return fxReady("boss5soul") ? ["boss5soul", true] : fxReady("boss5shadow") ? ["boss5shadow", false] : null; } /* v0.8.283 小狼大招特效：魂焰發光版優先，否則水墨版 */
      function s5fx(row, x, w, o) { const S5 = s5sh(); if (!S5) return; spawnFx(S5[0], row, x, groundFxY(S5[0], row, w), Object.assign({ anchor: "b", w }, o, S5[1] ? { add: true, alpha: Math.min(1, (o.alpha || 1) + 0.15) } : { add: false })); }
      function gShadows() { /* v0.8.269 第 5 關幽影噬月：落點上的黑影（程式畫的佔位，待換生圖）；越接近落下越濃越大 */
        const G = Config.groundY;
        for (const h of GU.hz) {
          if (!h.shadow || h.done || h.type !== "strike") continue;
          const pr = Math.min(1, h.t / h.delay), w = h.w * (0.55 + 0.45 * pr);
          const S5 = s5sh(); if (S5) { /* v0.8.273 生圖水墨黑影（橢圓中心約在格高 0.55）；v0.8.283 魂焰版（疊加、中心 0.6） */
            const img = fxSheet(S5[0]).img, z = h.w * 1.9 * (0.75 + 0.25 * pr), row = pr < 0.4 ? 0 : 1, col = row === 0 ? Math.min(3, Math.floor(pr / 0.4 * 4)) : Math.floor(performance.now() / 110) % 4;
            ctx.save(); ctx.globalAlpha = S5[1] ? 0.75 + 0.25 * pr : 0.6 + 0.4 * pr; if (S5[1]) ctx.globalCompositeOperation = "lighter"; ctx.drawImage(img, col * 256, row * 256, 256, 256, h.x - z / 2, G + 4 - z * (S5[1] ? 0.6 : 0.55), z, z); ctx.restore(); continue; }
          ctx.save(); const gr = ctx.createRadialGradient(h.x, G + 2, 4, h.x, G + 2, w * 0.6);
          gr.addColorStop(0, `rgba(16, 4, 34, ${0.55 + 0.4 * pr})`); gr.addColorStop(0.6, `rgba(30, 8, 60, ${0.35 + 0.35 * pr})`); gr.addColorStop(1, "rgba(20, 6, 40, 0)");
          ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(h.x, G + 2, w * 0.6, 22 + 10 * pr, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
      function gChain(ev, t0, gaps, mk) { let t = t0; gaps.forEach((gp, i) => { t += gp; const at = t, idx = i; ev.push([at, () => mk(idx)]); }); return t; }
      const GULT = {};
      /* ---------- 繪製（佔位） ---------- */
      function drawGultWorld() {
        if (Game.mode !== "battle") return;
        const G = Config.groundY, top = ultViewTop() - 40, now = performance.now();
        for (const h of GU.hz) {
          if (h.noDraw) continue; /* v0.8.249 由該大招 g.draw 自己畫 */
          const col = h.kind === "parry" ? "253, 224, 71" : "248, 113, 113";
          ctx.save();
          if (h.type === "strike") {
            const pr = Math.min(1, h.t / h.delay), hw = h.w * 0.5;
            if (!h.done) {
              if (h.shape === "low") { ctx.fillStyle = `rgba(${col}, ${0.12 + 0.25 * pr})`; ctx.fillRect(h.x - hw, G - 34, h.w, 34); ctx.strokeStyle = `rgba(${col}, 0.9)`; ctx.lineWidth = 2.5; ctx.strokeRect(h.x - hw, G - 34, h.w, 34); }
              else {
                ctx.strokeStyle = `rgba(${col}, 0.9)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(h.x, G + 2, hw, 16, 0, 0, Math.PI * 2); ctx.stroke();
                ctx.fillStyle = `rgba(${col}, ${0.15 + 0.3 * pr})`; ctx.beginPath(); ctx.ellipse(h.x, G + 2, hw * pr, 16 * pr, 0, 0, Math.PI * 2); ctx.fill();
                if (h.shape === "pillar" && !(h.art && fxReady(h.art[0]))) { ctx.fillStyle = `rgba(${col}, ${0.05 + 0.09 * pr})`; ctx.fillRect(h.x - hw * 0.8, top, h.w * 0.8, G - top); }
                if (h.shape === "cross" && h.side && h.ghost) { /* v0.8.217 背刺預警：他化影前蹲的剪影（淡紫）＋生圖現身煙霧，取代程式畫的梯形影子 */
                  const SPg = getBossSprite("boss3"), ig = SPg && SPg.imgs["us5_crouch"], sil = ig && ig.complete && ig.naturalWidth ? silImg(ig, "#6d28d9") : null, gx = h.x + h.side * (h.srcOff || 260), kg = bossVis(Stages[Boss.stageId]).k;
                  if (sil) { ctx.save(); ctx.globalAlpha = 0.2 + 0.55 * pr; ctx.translate(gx, G + GROUND_SINK); ctx.scale(-h.side * kg, kg); ctx.drawImage(sil, -450, -560, ig.naturalWidth, ig.naturalHeight); ctx.restore(); }
                  if (fxReady("boss3shadow")) { const z = 360; ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.85; ctx.drawImage(fxSheet("boss3shadow").img, Math.min(3, Math.floor(pr * 4)) * 256, 256, 256, 256, gx - z / 2, G - z * 0.85, z, z); ctx.restore(); }
                } else if (h.shape === "cross" && h.side) { /* 來襲方向的影子＋箭頭 */
                  const sx = h.x + h.side * 260; ctx.globalAlpha = 0.35 + 0.5 * pr; ctx.fillStyle = "#312e81"; ctx.strokeStyle = `rgba(${col}, 0.9)`;
                  ctx.beginPath(); ctx.moveTo(sx - 26, G); ctx.lineTo(sx + 26, G); ctx.lineTo(sx + 12, G - 150); ctx.lineTo(sx - 12, G - 150); ctx.closePath(); ctx.fill(); ctx.stroke();
                  ctx.beginPath(); ctx.moveTo(sx - h.side * 40, G - 90); ctx.lineTo(sx - h.side * (40 + 150 * pr), G - 90); ctx.stroke();
                }
              }
            } else {
              const a = Math.max(0, 1 - h.ft / 0.3); ctx.globalCompositeOperation = "lighter";
              if (h.shape === "low") { ctx.fillStyle = `rgba(${col}, ${0.85 * a})`; ctx.fillRect(h.x - hw, G - 46, h.w, 46); }
              else if (h.shape === "cross") { ctx.strokeStyle = `rgba(255, 255, 255, ${a})`; ctx.lineWidth = 10 * a + 2; ctx.shadowColor = `rgb(${col})`; ctx.shadowBlur = 20; ctx.beginPath(); ctx.moveTo(h.x + (h.side || 1) * 280, G - 150); ctx.lineTo(h.x - (h.side || 1) * 200, G - 60); ctx.stroke(); }
              else if (!(h.art && fxReady(h.art[0]))) { const g = ctx.createLinearGradient(h.x - hw, 0, h.x + hw, 0); g.addColorStop(0, `rgba(${col}, 0)`); g.addColorStop(0.5, `rgba(255, 255, 255, ${0.9 * a})`); g.addColorStop(1, `rgba(${col}, 0)`); ctx.fillStyle = g; ctx.fillRect(h.x - hw, top, h.w, G - top + 6); }
            }
          } else if (!h.cut && h.art && fxReady(h.art[0])) { /* v0.8.216 生圖劍氣波（圖面向右；往左跑就鏡像） */
            const I = fxSheet(h.art[0]).img, z = h.low ? 420 : 640, col = Math.floor(now / 70) % 4;
            ctx.globalCompositeOperation = "lighter"; ctx.translate(h.x - h.dir * z * (h.low ? 0.3 : 0.15), h.low ? G - z * 0.42 : G - z * 0.45); ctx.scale(h.dir, 1);
            ctx.drawImage(I, col * 256, h.art[1] * 256, 256, 256, -z / 2, -z / 2, z, z);
          } else if (!h.cut && !h.sword && !h.leaf) { /* sword／leaf 波由該大招的 g.draw 畫生圖 */
            const x0 = h.dir > 0 ? h.x - h.depth : h.x, y0 = h.low ? G - 78 : top, fl = 0.75 + 0.25 * Math.sin(now / 60 + h.x * 0.01);
            const g = ctx.createLinearGradient(h.x - h.dir * h.depth, 0, h.x, 0); g.addColorStop(0, `rgba(${col}, 0)`); g.addColorStop(1, `rgba(${col}, ${0.85 * fl})`);
            ctx.fillStyle = g; ctx.fillRect(x0, y0, h.depth, G - y0 + 4);
            ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * fl})`; ctx.fillRect(h.x - (h.dir > 0 ? 8 : 0), y0, 8, G - y0 + 4);
          }
          ctx.restore();
        }
        const U = Boss._ult;
        if (U && U.g && U.g.draw) U.g.draw(); /* v0.8.211 各大招自訂佔位繪製 */
        if (U && U.kind === "g_s6" && U.blastT > 0) { ctx.save(); ctx.fillStyle = `rgba(185, 28, 28, ${Math.min(0.7, U.blastT * 1.6)})`; ctx.fillRect(Game.camera.x - 1500, top - 200, 4400, 1400); ctx.restore(); }
      }
      function drawGultTop() {
        if (Game.mode !== "battle") return;
        const U = Boss._ult;
        if (U && U.kind === "g_s6" && Boss.state === "ult" && !(typeof Stage1GL !== "undefined" && Stage1GL.isActive())) { /* 血神子蓄力條＋護體（2D 退回） */
          const pr = Math.min(1, U.t / 6.5), y = Boss.y - 250;
          ctx.save(); ctx.fillStyle = "rgba(15,23,42,0.85)"; ctx.fillRect(Boss.x - 90, y, 180, 12); ctx.fillStyle = pr > 0.75 ? "#ef4444" : "#f97316"; ctx.fillRect(Boss.x - 90, y, 180 * pr, 12);
          ctx.font = "800 16px 'Noto Serif TC', serif"; ctx.textAlign = "center"; ctx.fillStyle = "#fecaca"; ctx.fillText(U.broken ? "護體已碎：砍他！" : "血神大法蓄力中（護體無敵）", Boss.x, y - 8);
          ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = `rgba(239, 68, 68, ${0.25 + 0.3 * pr})`; ctx.beginPath(); ctx.arc(Boss.x, Boss.y - 300 - 30 * pr, 24 + 46 * pr, 0, Math.PI * 2); ctx.fill();
          if (!U.broken) { ctx.strokeStyle = "rgba(165, 243, 252, 0.85)"; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(Boss.x, Boss.y - 105, 115, 150, 0, 0, Math.PI * 2); ctx.stroke(); }
          ctx.restore();
        }
        if (U && U.g && U.g.drawTop) U.g.drawTop(); /* v0.8.253 大招最上層（第 4 關天劍衝向鏡頭） */
        drawMech();
        const c = guCue(); if (!c || c.tl <= 0 || c.tl > 0.35 || Config.parryCueLevel <= 0) return;
        const pr = 1 - c.tl / 0.35, x = Player.x, y = Player.y - 70;
        if (fxReady("cue")) {
          const img = fxSheet("cue").img, dia = 240 - 180 * pr, col = c.tl <= 0.05 ? 3 : (pr < 0.35 ? 0 : pr < 0.7 ? 1 : 2), fr = [0.9, 0.7, 0.35, 0.9][col], cs = col === 3 ? 260 : dia / fr;
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + 0.5 * pr; ctx.drawImage(img, col * 256, c.row * 256, 256, 256, x - cs / 2, y - cs / 2, cs, cs); ctx.restore();
        } else { ctx.save(); ctx.strokeStyle = c.row ? "#f87171" : "#fde047"; ctx.lineWidth = 4; ctx.globalAlpha = 0.5 + 0.5 * pr; ctx.beginPath(); ctx.arc(x, y, 120 - 90 * pr, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      }
      /* ---------- 關卡機制 ---------- */
      function mechInit(stage) {
        Boss._gd = stage.guard ? { n: stage.guard.hits, down: 0, pc: 0 } : null;
        Boss._form = 1; Boss._morph = null; Boss._mHp = null; Boss._shellT = 0; Boss._bodyStance = null; Boss._shellOpen = false; Game.plats = []; Player._floor = null; xwInit(); Boss._plOn = false; Boss._rideT = 0; Boss._shake = 0;
      }
      function mechRefund(k) { /* 把這一幀 Boss 掉的血退還 k（0～1）；回傳是否有掉血 */
        let hit = false;
        if (Boss._mHp != null && Boss.hp < Boss._mHp && Boss.hp > 0 && Boss.state !== "staggered" && Player.state !== "execution") { hit = true; if (k > 0 && Boss.hp > 1) Boss.hp = Math.min(Boss._mHp, Boss.hp + (Boss._mHp - Boss.hp) * k); }
        return hit;
      }
      function mechTick(dt) {
        if (Game.mode !== "battle") return;
        const stage = Stages[Boss.stageId]; if (!stage) return;
        xwTick(dt); /* v0.8.182 玄武巨型部位戰 */
        if ((stage.gbox || stage.colossus) && Boss._bodyStance !== Boss.stance) { Boss._bodyStance = Boss.stance; applyBossBody(stage); } /* 換姿態時同步身體大小（玄武） */
        Boss._shieldBrkT = Math.max(0, (Boss._shieldBrkT || 0) - dt);
        const live = Boss.hp > 0 && !Game.bossDeath && !Game.dir && Game.introT <= 0;
        /* 第 7 關一階段 金光盾：盾在時氣血傷害只剩 guard.k；完美招架一次裂一道，裂滿＝破盾 guard.down 秒（全額傷害＋架勢 +25） */
        const gd = Boss._gd;
        if (gd && stage.guard && live && Config.bossPhase === 1) {
          const C = stage.guard;
          if (gd.down > 0) { gd.down -= dt; if (gd.down <= 0) { gd.n = C.hits; spawnFloatingText(Boss.x, Boss.y - 180, "〔金光盾・重聚〕", "#fde68a", 1.1); } }
          else {
            if (Progress.parryCount > gd.pc && gd.pc >= 0) {
              gd.n -= Progress.parryCount - gd.pc;
              if (gd.n <= 0) {
                gd.n = 0; gd.down = C.down; Boss._shieldBrkT = 0.45;
                damageBossPosture(25, null);
                spawnFloatingText(Boss.x, Boss.y - 180, "〔金光盾・碎！〕全力進攻", "#fde047", 1.4);
                Sound.play("mikiri", 0.9, 1.0); addTrauma(0.3);
                if (fxReady("boss7afx")) spawnFx("boss7afx", 1, Boss.x + Boss.facing * 24, Boss.y - 135, { w: 380, dur: 0.45, col: 3, nf: 1 });
                else if (fxReady("spark")) spawnFx("spark", 3, Boss.x, Boss.y - 110, { w: 380, dur: 0.5 });
                if (typeof Stage1GL !== "undefined" && Stage1GL.onS7ShieldBreak) Stage1GL.onS7ShieldBreak(Boss.x, Boss.y - 120);
              }
              else spawnFloatingText(Boss.x, Boss.y - 180, `金光盾裂 ${C.hits - gd.n}/${C.hits}`, "#fde68a", 1.1);
            }
            if (gd.n > 0 && mechRefund(1 - C.k)) { gd.blk = 0.18; if ((gd.msg = (gd.msg || 0) - 1) <= 0) { gd.msg = 3; spawnFloatingText(Boss.x, Boss.y - 150, "金光盾擋下（完美招架才能破盾）", "#fde68a", 0.95); } hintOnce("m_guard", "天將有【金光盾】，直接砍幾乎無效：完美招架他 3 次，盾就會碎"); }
          }
          gd.blk = Math.max(0, (gd.blk || 0) - dt);
        }
        if (gd) gd.pc = Progress.parryCount;
        Boss._mHp = Boss.hp;
      }
      /* 三階段（第 8／9 關）：二階段血量低於處決斬殺線時，處決被彈開 → 進三階段（血條換成 hp3 補滿） */
      function mechPhase3Intercept() {
        const stage = Stages[Boss.stageId];
        if (!stage || !stage.hp3 || Boss._form >= 3 || Config.bossPhase !== 2 || Boss.hp > Math.round(Boss.maxHp * 0.3) + 1) return false;
        Boss._form = 3; Boss._morph = null; Boss._scaleMul = 1; Boss.maxHp = stage.hp3; Boss.hp = Boss.maxHp; Boss.lastHp = Boss.hp; Boss._mHp = Boss.hp; Boss._fillT = performance.now(); Boss._hpOut = false;
        Boss.posture = 0; Boss.state = "recover"; Boss.stateTimer = 1.8; Boss.stateDur = 1.8; Boss.isPerilous = false; Boss._sigNext = 0;
        if (stage.stances && stage.stances.C) { Boss.stance = "C"; Boss.stanceCount = 0; applyBossBody(stage); }
        Player.invulnTimer = Math.max(Player.invulnTimer, 1.2); blastPlayer(Player.x >= Boss.x ? 1 : -1);
        Game.flashWhiteOverlay = 1.0; triggerHitstopMs(120); triggerShake(0, 0.8, 44, 0.7); hapticBuzz([60, 40, 120]); Sound.play("execution", 1.0, 0.6);
        Music.play("tianjie");
        if (Boss.stageId === 9) {
          if (fxReady("boss9fx")) spawnFx("boss9fx", 3, Boss.x, groundFxY("boss9fx", 3, 580), { anchor: "b", w: 540, h: 580, dur: 0.95, alpha: 0.96 });
          if (typeof Stage1GL !== "undefined" && Stage1GL.onS9Phase2Burst) Stage1GL.onS9Phase2Burst(Boss.x, Config.groundY);
          if (typeof mirrorPreloadTier === "function") mirrorPreloadTier(3);
          if (stage.introNameB) bossNameCard(stage, { slide: true, img: stage.introNameB, sub: "三階段・萬魔歸心", tin: 0.22, hold: 1.5, tout: 0.3 });
          else showBanner(stage.form3Name || "三階段", "萬　魔　歸　心", 1800, "#f87171");
          spawnFloatingText(Boss.x, Boss.y - 190, "〔鏡界崩裂・萬魔歸心！〕", "#f87171", 1.4);
          const rb = document.getElementById("boss-realm-badge"); if (rb) rb.textContent = "三階段・萬魔歸心";
        } else {
          if (stage.introNameC) bossNameCard(stage, { slide: true, img: stage.introNameC, sub: "三階段・天道附體", tin: 0.22, hold: 1.5, tout: 0.3 });
          else showBanner(stage.form3Name || "三階段", "天　道　附　體", 1800, "#fde68a");
          if (typeof Stage1GL !== "undefined" && Stage1GL.onS8Phase3Burst) Stage1GL.onS8Phase3Burst(Boss.x, Config.groundY);
          spawnFloatingText(Boss.x, Boss.y - 190, "〔處決被天道彈開！〕", "#fde047", 1.4);
          const rb = document.getElementById("boss-realm-badge"); if (rb) rb.textContent = "三階段・天道附體";
        }
        return true;
      }
      function drawMech() {
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Boss.stageId === 7) return;
        const stage = Stages[Boss.stageId]; if (!stage || Boss.hp <= 0 || Boss._introHide) return;
        const gd = Boss._gd;
        if (gd && stage.guard && Config.bossPhase === 1 && gd.n > 0) { /* 金光盾：面前一道弧，裂幾道少幾段 */
          const f = Boss.facing, cx = Boss.x + f * 20, cy = Boss.y - 100;
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineWidth = gd.blk > 0 ? 12 : 7; ctx.strokeStyle = gd.blk > 0 ? "rgba(255,255,255,0.95)" : "rgba(253, 224, 71, 0.8)"; ctx.shadowColor = "#fde047"; ctx.shadowBlur = 16;
          const seg = 1.9 / stage.guard.hits;
          for (let i = 0; i < gd.n; i++) { const a0 = -0.95 + i * seg + 0.05, a1 = a0 + seg - 0.1; ctx.beginPath(); if (f > 0) ctx.arc(cx, cy, 120, a0, a1); else ctx.arc(cx, cy, 120, Math.PI - a1, Math.PI - a0); ctx.stroke(); }
          ctx.restore();
        }
      }
      function hpTrigTry(stage) { /* 鏡像 AI（第 9 關）也要能放血量門檻大招 */
        if (!stage.hpTriggers || Boss.aiCooldown > 0 || (Boss.state !== "idle" && Boss.state !== "approach")) return false;
        Boss._hpt = Boss._hpt || {};
        for (const ht of stage.hpTriggers) {
          if (!Boss._hpt[ht.move] && stage.moves[ht.move] && Config.bossPhase >= (ht.phase || 1) && (!ht.maxPhase || Config.bossPhase <= ht.maxPhase) && (!ht.form || (ht.form >= 3 ? Boss._form >= 3 : Boss._form < 3)) && Boss.hp / Boss.maxHp <= ht.at) { Boss._hpt[ht.move] = true; triggerBossMove(ht.move); return true; }
        }
        return false;
      }
      /* ---------- v0.8.181 平台（主角可站的單向平台；目前只有第 7 關玄武用） ----------
         Game.plats=[{x 中心, w 寬, y 頂面, off 停用}]；platResolve 每幀算腳下地面 Player._floor；PG() 取代主角相關的 Config.groundY。
         單向：從下面跳上去會穿過，往下掉時才會站住；走出邊緣就掉下去。 */
      Game.plats = [];
      function PG() { return Player._floor != null ? Player._floor : Config.groundY; }
      function platResolve(prevY) {
        let f = Config.groundY;
        if (Game.plats.length && Game.mode === "battle") for (const p of Game.plats) { if (!p.off && Math.abs(Player.x - p.x) <= p.w * 0.5 && prevY <= p.y + 2 && p.y < f) f = p.y; }
        Player._floor = f;
        if (Player.y < f - 6 && (Player.state === "idle" || Player.state === "move")) Player.state = "jump"; /* 走出平台邊緣＝落下 */
      }
      function drawPlats() {
        if (Game.mode !== "battle" || !Game.plats.length) return;
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive() && Boss.stageId === 7) return;
        for (const p of Game.plats) {
          if (p.off) continue;
          ctx.save();
          if (p.shell) { const sh = Boss._shake > 0; ctx.strokeStyle = sh ? "#f87171" : "#fde68a"; ctx.lineWidth = sh ? 8 : 5; ctx.setLineDash(sh ? [] : [18, 8]); ctx.beginPath(); ctx.moveTo(p.x - p.w * 0.5, p.y + (sh ? Math.sin(performance.now() / 22) * 5 : 0)); ctx.lineTo(p.x + p.w * 0.5, p.y + (sh ? Math.cos(performance.now() / 22) * 5 : 0)); ctx.stroke(); }
          else { ctx.fillStyle = "#475569"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.x - p.w * 0.5, p.y); ctx.lineTo(p.x + p.w * 0.5, p.y); ctx.lineTo(p.x + p.w * 0.36, p.y + 34); ctx.lineTo(p.x - p.w * 0.36, p.y + 34); ctx.closePath(); ctx.fill(); ctx.stroke(); }
          ctx.restore();
        }
      }
      /* v0.8.184 大招次佳解（使用者）：原本「只能瞬步／只能跳」的大招段，完美招架＝硬接：只受 25% 傷害、不硬直、被震退，沒有任何獎勵。
         正解（瞬步穿過、跳過、劈碎…）仍然是唯一能換到破綻或架勢的解法。回傳 true＝已硬接。 */
      function ultHardBlock(dmg, dir, label) {
        if (Player.state !== "parry" || combatNow() - Player.parryStartMs > getParryWindowMs(false) || Player.state === "execution") return false;
        zoneDamage(bossDmg(dmg) * 0.25, label || "【硬接】");
        Player.vx = (dir || -Player.facing) * 460; Player.stamina = Math.max(0, Player.stamina - 25); Player.staminaRecoverDelay = 0.6;
        Sound.play("block", 1.0, 0.75); Sound.play("parry", 0.6, 0.7); triggerHitstopMs(60); triggerShake(dir || 0, 0.3, 18, 0.25); hapticBuzz(30);
        spawnSparks(Player.x + (dir || 1) * -20, Player.y - 80, "block", dir || 1);
        spawnFloatingText(Player.x, Player.y - 125, "【硬接】只受輕傷", "#cbd5e1", 1.05);
        hintOnce("ult_hard", "完美招架能硬接大招、只受輕傷；但要換到破綻，還是得用正解（瞬步、跳、蓄力斬…）");
        return true;
      }
