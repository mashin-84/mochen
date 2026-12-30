      /* v0.8.239 收招長度（櫻井式〈フォロースルー〉）：強招（傷害 ≥200 或【危】）收招至少 recStrong 秒、起手 ≥1.1 秒的重招再 +0.1；
         二階段原本收招 ×0.75，下限也只打 0.85 折——破綻要看得出來、抓得到。調參面板可改 recStrong。 */
      function bossRecDur(m) {
        const p2 = Config.bossPhase === 2, base = (m.recover || 0.5) * (p2 ? 0.75 : 1);
        if (!((m.damage || 0) >= 200 || m.isPerilous)) return base;
        const floor = (Tune.v("recStrong") + ((m.windup || 0) >= 1.1 ? 0.1 : 0)) * (p2 ? 0.85 : 1);
        return Math.max(base, floor);
      }
      /* v0.7.4 雙姿態 Boss（第 3 關）：Stages[n].stances = { A:{sprite,stride,pool,poolP2,far,farP2,alias}, B:{...} }
         每 switchEvery 招（二階段 switchEveryP2）插入「換姿」招式（stance_switch，前搖期間 Boss 有破綻），姿態決定用哪套動作表與招式池 */
      function stanceOf(stage) { return stage.stances ? stage.stances[Boss.stance] : null; }
      /* v0.8.23 姿態可各自指定 spriteScale／size／hurtHalf（受擊範圍加成）／bodyW／bodyH；Boss._scaleMul＝蛻變脹大中的倍率 */
      function bossVis(stage) {
        if (Boss._morph) {
          const m = Boss._morph, scale = m.spriteScale || 0.64, size = m.size || 1;
          return { scale, size, k: scale * size * (Boss._scaleMul || 1), hurt: m.hurtHalf || 0 };
        }
        const st = stanceOf(stage) || {};
        const scale = st.spriteScale || stage.spriteScale || 0.64, size = st.size || stage.size || 1;
        return { scale, size, k: scale * size * (Boss._scaleMul || 1), hurt: st.hurtHalf || stage.hurtHalf || 0 };
      }
      function applyBossBody(stage) { const st = stanceOf(stage); if (st && st.bodyW) { Boss.w = st.bodyW; Boss.h = st.bodyH || Boss.h; } else { Boss.w = 100; Boss.h = 162; } }
      function bossHurt() { const stg = Stages[Boss.stageId]; return stg ? bossVis(stg).hurt : 0; }
      function stanceKey(stage, k) { const st = stanceOf(stage); return (st && st.alias && st.alias[k]) || k; }
      function weightedPick(list, moves) {
        const pp = list.filter(e => moves[e[0].split("+")[0]]);
        let tot = 0; pp.forEach(e => tot += e[1]);
        let roll = Math.random() * tot, pk = pp[0][0];
        for (const e of pp) { roll -= e[1]; if (roll <= 0) { pk = e[0]; break; } }
        return pk;
      }
      /* 進二階段：依 stage.stanceByPhase 換姿態（第 3 關：一階段雙劍、二階段玄鐵重劍） */
      function onBossPhase2() {
        const stage = Stages[Boss.stageId];
        if (stage && !stage.transformMove && !(stage.p2AtBurst && !stage.parts) && STAGE_BGM_P2[Boss.stageId]) Music.play(STAGE_BGM_P2[Boss.stageId]); /* 有二階段影片的關卡，換曲改在影片結束時 */ /* v0.8.69 二階段換曲（第 5 關在蛻變落地時換） */
        if (stage && stage.p2AtBurst && !stage.parts && stage.stanceByPhase && stage.stanceByPhase[2] && Boss.stance !== stage.stanceByPhase[2]) { Boss._p2MoviePending = true; return; } /* v0.8.103 有二階段影片：影片裡演拔劍，姿態等影片開始時才換（applyP2Stance），不播拔劍招式 */
        if (stage && stage.transformMove && Game.dir && Game.dir.kind === "phase" && Game.dir.c.kind === "morph") return; /* v0.8.141 第 5 關：由導演演完蛻變（換姿態、換曲都在爆發那一刻） */
        if (stage && stage.transformMove && stage.moves[stage.transformMove] && stage.stanceByPhase && Boss.stance !== stage.stanceByPhase[2]) {
          triggerBossMove(stage.transformMove); /* 蛻變演出：長嘯脹大，active 起點才換姿態 */
          return;
        }
        if (stage && stage.phaseSwitchMove && stage.stanceByPhase && Boss.stance !== stage.stanceByPhase[2]) { /* v0.8.59 第 3 關：真的播一次拔重劍；被打斷（破勢等）就直接換 */
          triggerBossMove(stage.phaseSwitchMove);
          if (Boss.moveType === stage.phaseSwitchMove && Boss.state === "windup") return;
        }
        if (stage && stage.splitMove) Boss._splitPending = true; /* v0.8.55 第 2 關：二階段一開始先分身 */
        if (stage && stage.stanceByPhase && stage.stanceByPhase[2] && Boss.stance !== stage.stanceByPhase[2]) {
          Boss.stance = stage.stanceByPhase[2]; Boss.stanceCount = 0; Boss.flashFrames = 4;
          spawnFloatingText(Boss.x, Boss.y - 135, Boss.stance === "B" ? "〔拔出玄鐵重劍〕" : "〔青雲雙劍〕", "#a5b4fc", 1.2);
        }
      }
      /* v0.8.103 二階段影片開始時換姿態（第 3 關：雙劍→玄鐵重劍）；招式進行中先收回待機，避免新姿態沒有那格圖 */
      function applyP2Stance(stage) {
        Boss._p2MoviePending = false;
        if (!stage || !stage.stanceByPhase || !stage.stanceByPhase[2] || Boss.stance === stage.stanceByPhase[2]) return;
        if (Boss.state === "windup" || Boss.state === "active" || Boss.state === "recover") { Boss.state = "idle"; Boss.stateTimer = 0; Boss.vx = 0; Boss.moveType = null; Boss.aiCooldown = Math.max(Boss.aiCooldown || 0, 0.8); }
        Boss.stance = stage.stanceByPhase[2]; Boss.stanceCount = 0; Boss.flashFrames = 4;
      }
      /* v0.8.0 讀玩家打法：近 8 秒的招架／瞬步／跳躍／攻擊次數＋貼身比例；Boss 招式池依此調整權重 */
      const Reader = { parry: [], dash: [], jump: [], atk: [], nearAvg: 0,
        note(k) { const a = this[k]; a.push(performance.now() / 1000); if (a.length > 24) a.shift(); },
        count(k, sec) { const n = performance.now() / 1000; return this[k].filter(t => n - t < sec).length; },
        reset() { this.parry = []; this.dash = []; this.jump = []; this.atk = []; this.nearAvg = 0; } };
      /* 招式池：[[招式key（可用 + 串接：先出前者、收招後接後者）, 權重, 標籤], …]；標籤 break＝霸體破防、ranged／chase＝遠程追擊、push＝震退、mobility＝走位 */
      function pickFromPool(list, moves) {
        const noR = Stages[Boss.stageId] && Stages[Boss.stageId].noReader; /* v0.8.183 第 1 關（教學）不讀玩家習慣 */
        const parry = noR ? 0 : Reader.count("parry", 8), dash = noR ? 0 : Reader.count("dash", 8), near = noR ? 0 : Reader.nearAvg;
        const uMax = Stages[Boss.stageId] && Stages[Boss.stageId].ultMax; /* v0.8.249 每場大招次數上限 */
        const nowMs = combatNow();
        const rawPp = list.filter(e => moves[e[0].split("+")[0]] && !(moves[e[0].split("+")[0]].ult && nowMs < (Boss._sigNext || 0)) && !(uMax && uMax[e[0]] != null && ((Boss._ultN || {})[e[0]] || 0) >= uMax[e[0]]));
        const cdPp = rawPp.filter(e => !(Boss._moveCd && Boss._moveCd[e[0].split("+")[0]] > nowMs));
        const pp = (cdPp.length ? cdPp : rawPp).map(e => { /* v0.8.171 招牌大招冷卻（v0.8.172 改 15 秒；血量門檻必放不受影響） */
          let w = e[1]; const tag = e[2];
          if (tag === "break" && parry >= 3) w *= 2.5;
          if ((tag === "ranged" || tag === "chase") && dash >= 3) w *= 2.2;
          if (tag === "push" && near > 0.65) w *= 2.6;
          if (tag === "mobility" && near > 0.65) w *= 1.5;
          if (e[0].indexOf("leap_slam") >= 0 && (Boss._leapPity || 0) >= 5) w *= 3; /* 保底：連續 5 招沒躍斬，下一招權重 ×3 */
          return [e[0], w];
        });
        const pk = weightedPick(pp, moves);
        Boss._leapPity = pk.indexOf("leap_slam") >= 0 ? 0 : (Boss._leapPity || 0) + 1;
        return pk;
      }
      /* v0.8.27 衝擊波震飛：主角被震得往後飛（無敵、無法操作），落地滑行（劍在地上拖出火花），再用劍插進地面穩住自己，最後拔劍起身。
         動作格 17_slide／18_plant／19_rise 為選用美術（assets/mc/），沒有時用 16_hurt／13_parry／01_idle1 頂替 */
      function blastPlayer(dir) {
        if (Player.blast) return;
        Player.blast = { t: 0, phase: "fly", dir, spark: 0 };
        Player.state = "hitstun"; Player.stateTimer = 99; Player.hurtInv = 3.0;
        Player.isChargingAttack = false;
        Player.facing = -dir;
        Player.vx = dir * 1250; Player.vy = -470;
        Player.flashFrames = 3;
        hapticBuzz([80, 40, 120]); Sound.play("hit", 0.9, 0.6); Sound.play("s_hurt", 0.8, 0.8);
        spawnSparks(Player.x, Player.y - 50, "hit", dir);
      }
      function updateBlast(dt) {
        const B = Player.blast; if (!B) return;
        B.t += dt;
        const onG = Player.y >= Config.groundY - 2;
        const gy = Config.groundY;
        if (B.phase === "fly") {
          if (!onG) { Player.vx *= Math.pow(0.72, dt); B.air = true; }
          else {
            if (B.air) { B.air = false; B.slideT = 0; emitDust(Player.x, gy, -B.dir, 6, 1.5); triggerShake(B.dir, 0, 14, 0.2); }
            B.slideT = (B.slideT || 0) + dt;
            Player.vx *= Math.pow(0.2, dt);
            B.spark -= dt;
            if (B.spark <= 0) { B.spark = 0.045; spawnSparks(Player.x - B.dir * 20, gy - 4, "block", -B.dir); emitDust(Player.x, gy, -B.dir, 1, 0.9); }
            if ((B.slideT > 0.2 && Math.abs(Player.vx) < 520) || B.slideT > 0.7) { /* 劍插地 */
              B.phase = "plant"; B.pt = 0; Player.vx *= 0.5;
              spawnSparks(Player.x - Player.facing * 40, gy - 6, "parry", -B.dir);
              emitDust(Player.x, gy, -B.dir, 6, 1.6); addTrauma(0.5); hapticBuzz(30);
              Sound.play("block", 0.8, 0.6); Sound.play("slash", 0.5, 0.5);
              spawnFloatingText(Player.x, Player.y - 120, "〔以劍駐地〕", "#a5b4fc", 1.1);
              if (fxReady("land")) spawnFx("land", 0, Player.x - Player.facing * 40, groundFxY("land", 0, 330, gy), { w: 330, h: 330, dur: 0.45, anchor: "b", alpha: 0.6 });
            }
          }
        } else if (B.phase === "plant") {
          B.pt += dt; Player.vx *= Math.pow(0.0004, dt);
          if (B.pt > 0.85) { B.phase = "rise"; B.rt = 0; }
        } else {
          B.rt += dt; Player.vx *= Math.pow(0.001, dt);
          if (B.rt > 0.3) {
            Player.blast = null; Player.hurtInv = Math.min(Player.hurtInv, 0.6); Player.state = "idle"; Player.stateTimer = 0; Player.facing = Boss.x >= Player.x ? 1 : -1;
          }
        }
      }
      /* v0.8.29 招式誇張變形（動畫的「關鍵格」手法：單格看很變形，連起來很有動態）：
         move.dfm = { w:{…}, a:{…, rotEnd, ghost, gap}, r:{…}, pulse, shake }，欄位 sx／sy（以腳底為軸的縮放）、rot（弧度，正＝往前傾）、
         ox（沿面向的位移）、oy（垂直位移）。windup 由中立漸入 w（蓄力壓扁後縮）→ active 快速彈到 a（拉長前衝、帶殘影 ghost 張、間距 gap）→
         recover 回彈到中立（帶彈性過衝）。只影響繪製，不影響判定。 */
      function bossDeform(move) {
        const d = move && move.dfm; if (!d) return null;
        const st = Boss.state; if (st !== "windup" && st !== "active" && st !== "recover") return null;
        const N = { sx: 1, sy: 1, rot: 0, ox: 0, oy: 0 };
        const stg = Stages[Boss.stageId], K = move.dfmK != null ? move.dfmK : (stg && stg.dfmK != null ? stg.dfmK : 1); /* 變形強度倍率（0＝不變形） */
        const soft = (o) => { const r = Object.assign({}, N, o); r.sx = 1 + (r.sx - 1) * K; r.sy = 1 + (r.sy - 1) * K; r.rot *= K; r.ox *= K; r.oy *= K; if (o && o.rotEnd != null) r.rotEnd = o.rotEnd * K; return r; };
        const W = soft(d.w), A = Object.assign(soft(d.a), { ghost: d.a && d.a.ghost, gap: d.a && d.a.gap });
        const cl = (v) => Math.max(0, Math.min(1, v));
        const mix = (P, Q, t) => ({ sx: P.sx + (Q.sx - P.sx) * t, sy: P.sy + (Q.sy - P.sy) * t, rot: P.rot + (Q.rot - P.rot) * t, ox: P.ox + (Q.ox - P.ox) * t, oy: P.oy + (Q.oy - P.oy) * t });
        let out;
        if (st === "windup") {
          const p = cl(1 - Boss.stateTimer / (Boss.stateDur || 1));
          out = mix(N, W, 1 - Math.pow(1 - p, 2.2));
          if (d.shake) out.ox += Math.sin(performance.now() * 0.09) * d.shake * p;
        } else if (st === "active") {
          const p = cl(1 - Boss.stateTimer / (Boss.stateDur || 1));
          let t = 1 - Math.pow(1 - cl(p / 0.22), 3);
          if (d.pulse) { const hits = move.comboTotalHits || 2; t *= 0.4 + 0.6 * Math.abs(Math.sin(p * Math.PI * hits)); }
          out = mix(W, A, t);
          if (A.rotEnd != null) out.rot = A.rot + (A.rotEnd - A.rot) * p;
          out.ghost = A.ghost || 0; out.gap = A.gap || 40;
          if (d.kick && Boss._kickMs) { /* v0.8.72 連發投射：每發一頓（往前推＋前傾，110ms 衰減） */
            const e = Math.exp(-Math.max(0, performance.now() - Boss._kickMs) / 110);
            out.ox += (d.kick.ox || 0) * K * e; out.rot += (d.kick.rot || 0) * K * e; out.sx += ((d.kick.sx || 1) - 1) * K * e; out.sy += ((d.kick.sy || 1) - 1) * K * e;
          }
        } else {
          const rd = bossRecDur(move);
          const p = cl(1 - Boss.stateTimer / Math.max(0.05, rd));
          const R = soft(d.r);
          const e = 1 - Math.pow(1 - p, 2);
          const A2 = Object.assign({}, A, A.rotEnd != null ? { rot: A.rotEnd } : {});
          out = mix(A2, R, e);
          const k = Math.sin(p * Math.PI) * (1 - p) * 1.6 * (d.bounce == null ? 1 : d.bounce); /* 彈性過衝 */
          out.sx += (R.sx - A.sx) * -k * 0.35; out.sy += (R.sy - A.sy) * -k * 0.35;
        }
        out.ghost = out.ghost || 0;
        return out;
      }
      /* v0.8.25 招式特效（資料驅動）：move.fxAct＝出招起點、move.fxHit＝連擊每一下、move.fxLand＝躍擊落地；
         欄位 {sheet,row,ox(沿面向偏移),oy,w,h,dur,anchor,alpha} */
      function spawnMoveFx(f) {
        if (Array.isArray(f)) { f.forEach(spawnMoveFx); return; } /* v0.8.59 一次可出多個特效（刀弧＋落地震波） */
        if (!f || !fxReady(f.sheet)) return;
        const fc = Boss.facing; /* v0.8.102 f.follow：特效跟著 Boss 移動（衝刺拖尾），位置偏移鎖定出招時的面向 */
        spawnFx(f.sheet, f.row, Boss.x + fc * (f.ox || 0), Boss.y + (f.oy || 0), { w: f.w, h: f.h || f.w, dur: f.dur || 0.35, facing: fc, anchor: f.anchor || "c", alpha: f.alpha == null ? 1 : f.alpha, rot: (f.rot || 0) * fc, c0: f.c0, nf: f.nf, follow: f.follow ? () => ({ x: Boss.x + fc * (f.ox || 0), y: Boss.y + (f.oy || 0) }) : null });
      }
      function triggerMacro(k) { const parts = k.split("+"); triggerBossMove(parts[0], parts.slice(1)); }
      /* v0.8.66 飛劍招前搖：在出手高度召喚成形（flySwordArt.summonRow）；幻影也照它要射的高度召喚，避免洩漏真身 */
      function summonSwordsFx(stage, m) {
        const fsa = stage.flySwordArt;
        if (!fsa || fsa.summonRow == null || !m.isRanged || !m.bulletY || m.bulletTrajectory === "vertical" || !fxReady(fsa.sheet)) return;
        const w = fsa.w || 150, dur = (m.windup || 0.5) + 0.1;
        const at = (x, fc, ys) => ys.forEach(by => spawnFx(fsa.sheet, fsa.summonRow, x + fc * ((m.bulletX || 30) - 60), Boss.y + by, { w, dur, facing: fc }));
        at(Boss.x, Boss.facing, m.bulletY);
        (Game.illusions || []).forEach(il => { if (!il.dead) at(il.x, Player.x >= il.x ? 1 : -1, [0, 1].map(i => m.bulletY[(i * 2) % m.bulletY.length])); });
      }
      /* v0.8.186 Boss 彈開主角第三刀後的反擊招：各關／各姿態可用 counter:[招式鍵…] 指定；沒指定時，
         沒有姿態的關沿用舊規則（slash1 65%／thrust_peril 35%），其餘從目前姿態的招式池挑「前搖最短的近戰單發／連段招」。 */
      function pickCounterMove(stage) {
        const st = stanceOf(stage), M = stage.moves || {};
        const C = (st && st.counter) || stage.counter;
        if (C && C.length) { const k = C[Math.floor(Math.random() * C.length)]; if (M[k]) return k; }
        if (!st || (Boss.stageId === 3 && Boss.stance === "A")) { if (M.slash1) return (Math.random() < 0.65 || !M.thrust_peril) ? "slash1" : "thrust_peril"; }
        const melee = k => { const m = M[k]; return m && !m.ult && !m.isRanged && !m.isZone && !m.isMobility && !m.isSwitch && !m.isTeleport && !m.isLeap && !m.isCharge && !m.isRage && !m.isSplit && !m.isFeint && !m.isCounter && !m.isHeal && !m.isPerilous && !m.partsCall && !m.lowOnly && !m.armor && m.range > 0; };
        const lists = st ? [st.pool, st.poolP2] : [stage.pool, stage.p1Pool, stage.p2Pool];
        const keys = [];
        lists.forEach(L => (L || []).forEach(e => String(e[0]).split("+").forEach(k => { if (melee(k) && keys.indexOf(k) < 0) keys.push(k); })));
        if (!keys.length && !st) Object.keys(M).forEach(k => { if (melee(k)) keys.push(k); });
        keys.sort((a, b) => M[a].windup - M[b].windup);
        return keys[0] || ""; /* 沒有合適的招（例：玄武）就不反擊 */
      }
      function triggerBossMove(moveKey, queue = []) {
        if (moveKey === "b_breath" && !Boss._breathHop && Boss.stageId === 5) { /* v0.8.183 魔焰獸玉：背後離牆不到 350 時先衝向場中一步，否則玩家繞不到狼身後 */
          const back = Boss.facing > 0 ? Boss.x : Config.worldWidth - Boss.x;
          if (back < 350 && Stages[5].moves.dash_in) { Boss._breathHop = true; triggerBossMove("dash_in", ["b_breath"]); return; }
        }
        if (moveKey === "b_breath") Boss._breathHop = false;
        if (moveKey === "u_m5_mohuo" && (Boss.x < 420 || Boss.x > Config.worldWidth - 420)) Boss.x = Math.max(440, Math.min(Config.worldWidth - 440, Boss.x));
        if (Boss.state === "staggered" || Boss.state === "frozen") return;
        if (Boss._ult) return; /* v0.8.160 招牌大招進行中：不接其他招（反斬、怒氣招等） */
        const stage = Stages[Boss.stageId];
        const m = stage.moves[moveKey];
        if (!m) return;
        if (m.ult) { ultStart(m, moveKey); return; } /* v0.8.160 演出型招牌大招（55_ult.js） */

        Boss.facing = Player.x >= Boss.x ? 1 : -1;
        if (m.isSplit && illusionsAlive()) { triggerBossMove(stage.splitFallback || "slash1", queue); return; }
        illusionFaceAll(); Boss._ilStruck = false;
        Boss.moveType = moveKey;
        if (m.cd) { Boss._moveCd = Boss._moveCd || {}; Boss._moveCd[moveKey] = combatNow() + m.cd * 1000; }
        summonSwordsFx(stage, m);
        Boss.landedHit = false;
        if (m.isRage && Boss.stageId === 1 && fxReady("boss2")) spawnFx("boss2", 3, Boss.x, Boss.y + 12, { anchor: "b", w: 380, dur: m.windup + m.active + 0.5, loop: true, fps: 10, follow: () => ({ x: Boss.x, y: Boss.y + 12 }) });
        if (m.isRage) { spawnFloatingText(Boss.x, Boss.y - 150, "〔怒氣爆發〕", "#f87171", 1.3); Sound.play("peril", 0.8, 0.8); Boss.flashFrames = 4; }
        if (stage.stances && !m.isSwitch) Boss.stanceCount++;
        if (m.isSwitch && !m.isTransform) hintOnce("stance", "【換姿】莫寒川拔劍換姿時有破綻，趁機攻擊！");
        Boss.state = "windup";
        if (m.sfx && m.sfx.w) Sound.play(m.sfx.w, 0.85, m.sfx.p || 1); /* v0.8.34 招式前搖聲（低吼／嚎叫） */
        const phaseMod = (Config.bossPhase === 2 && !m.chargeBreak ? 0.82 : 1.0) * Tune.v("bossWindMul"); /* v0.8.302 可蓄力斬反制的霸體招二階段不縮短起手 */ /* v0.8.237 調參面板：起手時間倍率 */
        Boss.stateTimer = m.windup * phaseMod;
        Boss.stateDur = m.windup * phaseMod;
        Boss._cueDone = false; Boss._orbDone = false; Boss._ringDone = false; Boss._beamOn = false;
        if (m.fxWind && fxReady(m.fxWind.sheet)) { const f = m.fxWind, fc = Boss.facing; spawnFx(f.sheet, f.row, Boss.x + fc * (f.ox || 0), Boss.y + (f.oy || 0), { w: f.w, h: f.h || f.w, dur: m.windup * phaseMod, facing: fc, loop: true, fps: f.fps || 6, alpha: f.alpha == null ? 1 : f.alpha }); } /* v0.8.141 前搖全程的預警圖（魔焰吐息的紅線） */
        Boss.isPerilous = !!m.isPerilous;
        Boss.perilType = m.perilType || null;
        if (m.ultimate) {
          Boss.ultCd = Config.bossPhase === 2 ? 16 : 24;
          const ultName = String(m.name).replace(/【危】/, "").replace(/\s*[（(].*[）)]\s*/, "");
          showBanner(ultName, "大　招", Math.round(m.windup * 1000) + 350, "#fca5a5");
          Sound.play("peril", 1.0, 0.7);
          hapticBuzz([30, 40, 60]);
        }
        Boss.hitRegistered = false;
        Boss.comboChain = queue;
        Boss.grabZoneX = Player.x;
        Boss.feintTriggered = false;
        Boss.feintPauseTimer = 0;
        Boss.teleportExecuted = false;
        Boss.comboHitsLeft = m.isCombo ? (m.comboTotalHits || 3) : 0;
        Boss.comboHitTimer = 0;
        Boss.lastCueSoundId = "";
        Boss.nextImpactIn = 999;
        Boss.aerialBreak = 0;
        Boss.aerialTimer = 0;
        Boss.aerialShotTimer = m.aerialShotInterval || 1.1;
        Boss.jumpedOver = false;
        if (m.armor && !m.isCharge && !m.isSwitch && !m.isSplit && Progress.unlockedStages >= 3) hintOnce("armor_charge", "【霸體】藍色光圈＝普攻打不斷：先按住攻擊蓄滿，看到藍圈再放開【蓄力斬】才能打斷"); /* v0.8.186 第 3 關起第一次遇到霸體招時教蓄力斬 */
        if (m.isCharge) hintOnce("charge", "【衝鋒】跳躍越過，或在它貼近時瞬步閃開");

        if (m.isAerial) {
          const hits = m.aerialBreakHits || 3;
          setTelemetry(`敵將騰空！彈開攻擊 ${hits} 次可將其擊落`);
          hintOnce("aerial", `敵將騰空！彈開飛劍 ${hits} 次可將其擊落`);
          Sound.play("peril", 0.9, 1.0);
        } else if (Boss.isPerilous) {
          Sound.play("peril", 0.9, 1.0);
          const hint =
            Boss.perilType === "thrust"
              ? "【危・突刺】迎刃按 [瞬步 L] 踏劍看破！"
              : Boss.perilType === "sweep"
              ? "【危・橫掃】按 [跳躍 Space] 滯空踩頭！"
              : "【危・法陣】按 [瞬步 L] 極限側閃脫離！";
          setTelemetry(hint);
          hintOnce("peril_" + Boss.perilType, hint);
        } else {
          setTelemetry(`${stage.name} 施放：${m.name}｜把握時機按 K 青雲格擋`);
        }
      }

      /* v0.8.147 魔焰獸玉：依目前播放的關鍵格取嘴部座標（cfg.mouthW／mouthA＝每格 [dx,dy]，相對腳底中心、圖朝右） */
      function beamMouth(cfg, ph) {
        const arr = ph === "A" ? cfg.mouthA : cfg.mouthW; if (!arr) return [cfg.orbDx || 0, cfg.orbDy || 0];
        const dur = Boss.stateDur || 1, p = Math.max(0, Math.min(0.999, ph === "A" ? 1 - Boss.stateTimer / dur : 1 - Boss.stateTimer / dur));
        return arr[Math.min(arr.length - 1, Math.floor(p * arr.length))];
      }
      function updateBossAI(dt) {
        { const SH = Stages[Boss.stageId]; /* v0.8.153 血磨到見底（普攻最低只到 1）＝架勢直接拉到 80% 且停止恢復，但不直接破防：還要靠彈刀／完美招架補滿才能處決（使用者選方案一；普攻架勢有 60% 上限，補不滿） */
          if (SH && SH.hpSplit && !SH.parts && Boss.hp > 0 && !Game.bossDeath) {
            if (Boss.hp <= 1) {
              if (!Boss._hpOut) { Boss._hpOut = true; hintOnce("hpout", "Boss 血見底了！架勢不再恢復：彈刀或完美招架補滿架勢，就能處決"); }
              if (Boss.state !== "staggered") Boss.posture = Math.max(Boss.posture, Boss.maxPosture * 0.8);
            } else Boss._hpOut = false;
          }
        }
        if (ultUpdate(dt)) return; /* v0.8.160 招牌大招接管 Boss（55_ult.js） */
        if (xwAI(dt)) return; /* v0.8.182 第 7 關玄武：巨型部位戰接管 */
        { /* v0.8.146 魔焰獸玉蓄力：畫面壓暗聚焦魔焰球（Boss._cd 0~1，render 畫）、火星向球心收集 */
          const chOn = Boss.state === "windup" && Boss._orbDone && Boss._orbCfg && Boss.hp > 0;
          Boss._cd = (Boss._cd || 0) + ((chOn ? 1 : 0) - (Boss._cd || 0)) * Math.min(1, dt * (chOn ? 3 : 9));
          if (Boss._cd < 0.01) Boss._cd = 0;
          if (chOn) { const mw = beamMouth(Boss._orbCfg, "W"); Boss._orbPos = { x: Boss.x + Boss.facing * mw[0], y: Boss.y + mw[1] }; } /* 聚焦壓暗的中心跟著嘴 */
        }
        if (Boss._beamOn) { /* v0.8.144 魔焰獸玉：噴射期間畫面持續微幅晃動、手機低強度震動；快結束時換收尾火柱 */
          if (Boss.state !== "active" || Boss.hp <= 0) Boss._beamOn = false;
          else {
            Game.camera.trauma = Math.max(Game.camera.trauma || 0, 0.3);
            Boss._beamHap = (Boss._beamHap || 0) - dt; if (Boss._beamHap <= 0) { Boss._beamHap = 0.2; hapticBuzz(22); }
            Boss._beamT -= dt;
            if (!Boss._beamEnded && Boss._beamT <= 0.42 && fxReady("boss5beam")) { Boss._beamEnded = true; const b = Boss._beamCfg, fc = Boss.facing; spawnFx("boss5beam", 3, Boss.x + fc * (b.mx + b.w / 2), Boss.y + b.my, { w: b.w, h: b.h, dur: 0.45, facing: fc, alpha: 0.95, follow: () => ({ x: Boss.x + fc * (b.mx + b.w / 2), y: Boss.y + b.my }) }); }
          }
        }
        if (Game.bossDeath) {
          if (typeof GU !== "undefined" && GU.hz.length) GU.hz.length = 0;
          Boss.vx = 0;
          Boss.state = "recover";
          Boss.stateTimer = 9;
          Boss.isPerilous = false;
          return;
        }
        if (partsUpdate(dt)) return; /* v0.8.83 部位 Boss：一階段與轉場由 53_parts.js 接管；二階段只更新兩側巨手 */
        const stage = Stages[Boss.stageId];
        /* v0.8.0 怒氣：累積 Boss 受到的傷害；貼身比例（讀玩家打法用） */
        if (Boss.lastHp > Boss.hp) Boss.rage += Boss.lastHp - Boss.hp;
        Boss.lastHp = Boss.hp;
        Reader.nearAvg += (((Math.abs(Player.x - Boss.x) < 230) ? 1 : 0) - Reader.nearAvg) * Math.min(1, dt / 6);

        // C3: 命中預測與提示記錄
        Boss.nextImpactIn = 999;
        const moveForCue = stage && stage.moves ? stage.moves[Boss.moveType] : null;
        if (moveForCue && (Boss.state === "windup" || Boss.state === "active") && !moveForCue.isRanged && !moveForCue.isZone && !moveForCue.isSwitch && !moveForCue.isMobility && !moveForCue.isSplit) {
            if (moveForCue.isAerial) {
                if (Boss.state === "active") {
                    Boss.nextImpactIn = Boss.aerialShotTimer;
                }
            } else if (moveForCue.isLeap) {
                const phaseMod = Config.bossPhase === 2 && !moveForCue.chargeBreak ? 0.82 : 1.0;
                const activeDur = moveForCue.active * phaseMod;
                if (Boss.state === "windup") Boss.nextImpactIn = Boss.stateTimer + activeDur;
                else if (Boss.state === "active" && !Boss.hitRegistered) Boss.nextImpactIn = Boss.stateTimer;
            } else if (moveForCue.isCharge) {
                const cd = Math.max(0, Math.abs(Player.x - Boss.x) - (moveForCue.range || 150));
                const spd = moveForCue.chargeSpeed || 760;
                if (Boss.state === "windup") Boss.nextImpactIn = Boss.stateTimer + cd / spd;
                else if (Boss.state === "active" && !Boss.hitRegistered && (Player.x - Boss.x) * Boss.facing > -40) Boss.nextImpactIn = cd / spd;
            } else if (moveForCue.isCombo) {
                if (Boss.state === "windup") {
                    Boss.nextImpactIn = Boss.stateTimer;
                } else if (Boss.state === "active" && Boss.comboHitsLeft > 0) {
                    Boss.nextImpactIn = Boss.comboHitTimer;
                }
            } else {
                if (Boss.state === "windup") {
                    const phaseMod = Config.bossPhase === 2 && !moveForCue.chargeBreak ? 0.82 : 1.0;
                    const activeDur = moveForCue.active * phaseMod;
                    const feintAdd = moveForCue.isFeint ? (Boss.feintTriggered ? Boss.feintPauseTimer : (moveForCue.feintPauseDur || 0.25)) : 0;
                    Boss.nextImpactIn = Boss.stateTimer + feintAdd + activeDur * 0.35;
                } else if (Boss.state === "active" && !Boss.hitRegistered) {
                    Boss.nextImpactIn = Boss.stateTimer - Boss.stateDur * 0.65;
                }
            }
        }

        if (Boss.nextImpactIn > 0 && Boss.nextImpactIn <= 0.35) {
            if (Boss.nextImpactIn <= 0.18) {
                const soundId = Boss.state + "_" + Boss.moveType + "_" + Boss.comboHitsLeft;
                if (Boss.lastCueSoundId !== soundId) {
                    Boss.lastCueSoundId = soundId;
                    if (Config.parryCueLevel === 2 && !Boss.isPerilous) {
                        Sound.play("parry", 0.25, 1.8);
                    }
                }
            }
        }

        if (Config.bossPhase === 2) {
          Boss.auraParticles.push({
            x: Boss.x + (Math.random() - 0.5) * Boss.w * 0.9,
            y: Boss.y - Math.random() * Boss.h,
            vx: (Math.random() - 0.5) * 30,
            vy: -40 - Math.random() * 80,
            life: 0.45, maxLife: 0.45, size: 2.5 + Math.random() * 2
          });
        }
        for (let i = Boss.auraParticles.length - 1; i >= 0; i--) {
          const ap = Boss.auraParticles[i];
          ap.x += ap.vx * dt;
          ap.y += ap.vy * dt;
          ap.life -= dt;
          if (ap.life <= 0) Boss.auraParticles.splice(i, 1);
        }

        if (Boss.frozenTimer > 0) {
          Boss.frozenTimer -= dt;
          if (Boss.frozenTimer <= 0) {
            Boss.state = "idle";
            Boss.aiCooldown = 0.3;
          }
          return;
        }

        if (Boss.state === "staggered") {
          Boss.staggerTimer -= dt;
          Boss.vx *= Math.pow(0.05, dt);
          if (Boss.staggerTimer <= 0) {
            Boss.state = "idle";
            Boss.posture = Math.round(Boss.maxPosture * 0.45);
            Boss.aiCooldown = 0.35;
          }
          return;
        }

        if (Boss.state === "grounded") {
          Boss.groundedTimer -= dt;
          Boss.vx *= Math.pow(0.05, dt);
          if (Boss.groundedTimer <= 0) {
            Boss.state = "recover";
            Boss.stateTimer = 1.0;
          }
          return;
        }

        if (Boss.postureDecayDelay > 0) {
          Boss.postureDecayDelay -= dt;
        } else if ((Boss.state === "idle" || Boss.state === "approach") && !Boss._hpOut) { /* v0.8.153 血見底時架勢不恢復 */
          // 隻狼核心機制：Boss 氣血決定架勢恢復速度！
          // 血量 > 75%：架勢恢復極快 (12%/s，拉開距離瞬間回滿)！
          // 血量 50%~75%：架勢恢復中速 (6%/s)
          // 血量 < 50%：架勢幾乎停止恢復 (2%/s)，此時正是拼刀忍殺良機！
          const hpRatio = Boss.hp / Boss.maxHp;
          let decayRate = hpRatio > 0.75 ? 12 : hpRatio > 0.5 ? 6 : 2;
          Boss.posture = Math.max(0, Boss.posture - decayRate * dt);
        }

        if (Boss.state === "hurt") {
          Boss.stateTimer -= dt;
          Boss.vx *= Math.pow(0.08, dt);
          if (Boss.stateTimer <= 0) {
            Boss.state = "idle";
            Boss.aiCooldown = 0.25;
          }
          return;
        }

        // stage declared at top of updateBossAI
        const move = stage.moves[Boss.moveType];

        if (move && move.isAerial) {
          if (Boss.state === "windup") {
            const t = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
            Boss.y = Config.groundY - 260 * Math.sin(t * Math.PI * 0.5);
          } else if (Boss.state === "active") {
            Boss.y = Config.groundY - 260;
          } else if (Boss.state === "recover") {
            const t = 1 - (Boss.stateTimer / (move.recover || 1));
            Boss.y = (Config.groundY - 260) + 260 * Math.sin(t * Math.PI * 0.5);
          }
        } else if (Boss.state !== "staggered" && Boss.state !== "grounded" && Boss.state !== "frozen") {
          Boss.y += (Config.groundY - Boss.y) * Math.min(1, dt * 5); // smooth return if interrupted
        }

        if (Boss.state === "windup") {
          Boss.vx *= Math.pow(0.05, dt);

          // 原語 (2) 變速假動作：前搖中途停頓再出招
          if (move.isFeint && !Boss.feintTriggered) {
            const windupProgress = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
            if (windupProgress >= (move.feintPauseAt || 0.42)) {
              Boss.feintTriggered = true;
              Boss.feintPauseTimer = move.feintPauseDur || 0.25;
              Boss.flashFrames = 2;
              Sound.play("block", 0.55, 1.4);
              spawnFloatingText(Boss.x, Boss.y - 110, "〔蓄勢變速〕", "#fde047", 0.95);
            }
          }
          if (Boss.feintPauseTimer > 0) {
            Boss.feintPauseTimer -= dt;
            Boss.vx = 0;
            return; // 假動作懸停中，暫停前搖倒數
          }

          // 原語 (5) 位移突襲：前搖期間瞬移到玩家身後
          if (move.isTeleport && !Boss.teleportExecuted) {
            const windupProgress = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
            if (windupProgress >= (move.teleportDelay || 0.35)) {
              Boss.teleportExecuted = true;
              if (move.tpFx) { /* v0.8.55 瞬移：原地鏡碎（v0.8.57 改用第 2 關專屬特效 boss2fx 列 3） */
                if (fxReady("boss2fx")) spawnFx("boss2fx", 3, Boss.x, Boss.y - 110, { w: 340, dur: 0.42 });
                else if (fxReady("spark")) spawnFx("spark", 2, Boss.x, Boss.y - 85, { w: 300, dur: 0.38 });
                if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onMirrorShatter(Boss.x, Boss.y - 110, false);
                bsfx("tpOut");
              }
              spawnSparks(Boss.x, Boss.y - 60, "hit", Boss.facing);
              if (move.fxVanish) { spawnMoveFx(move.fxVanish); bsfx("tpOut"); } /* v0.8.122 瞬移消失特效（資料化，每招自己掛圖；位置＝消失前的 Boss） */
              Boss.x = Math.max(100, Math.min(Config.worldWidth - 100, Player.x - Player.facing * 110));
              Boss.facing = Player.facing;
              if (move.fxAppear) spawnMoveFx(move.fxAppear); /* 現身特效 */
              Boss.flashFrames = 3;
              if (move.tpFx) { if (fxReady("boss2fx")) spawnFx("boss2fx", 2, Boss.x, Config.groundY - 20, { w: 360, h: 360, dur: 0.4 }); if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) Stage1GL.onMirrorShatter(Boss.x, Boss.y - 110, false); emitDust(Boss.x, Config.groundY, -Boss.facing, 4, 1.0); }
              if (!bsfx("tpIn")) Sound.play("assist", 0.85, 1.45);
              spawnFloatingText(Boss.x, Boss.y - 120, move.teleportText || "【虛空瞬襲】！", move.teleportColor || "#c084fc", 1.2);
            }
          }

          if (move.isTransform) { /* 蛻變前搖：長嘯、逐漸脹大、地面震動與黑氣 */
            const tp = Math.max(0, Math.min(1, 1 - Boss.stateTimer / (Boss.stateDur || 1)));
            Boss._scaleMul = 1 + ((stage.transformGrow || 2) - 1) * tp * tp;
            addTrauma(dt * (0.25 + 0.6 * tp));
            if (Math.random() < dt * 14) emitDust(Boss.x + (Math.random() - 0.5) * 120 * Boss._scaleMul, Config.groundY, Math.random() < 0.5 ? -1 : 1, 2, 0.9 + tp);
          }
          if (move.beam && !Boss._orbDone && 1 - Boss.stateTimer / (Boss.stateDur || 1) >= 0.28 && fxReady("boss5beam")) { /* 後縮：嘴裡凝出魔焰球（4 格長大，播滿剩餘前搖），球心收集光點 */
            Boss._orbDone = true; Boss._orbCfg = move.beam; const bm = move.beam, rem = Math.max(0.3, Boss.stateTimer);
            const fo = () => { const mw = beamMouth(bm, "W"); return { x: Boss.x + Boss.facing * mw[0], y: Boss.y + mw[1] }; }, p0 = fo();
            spawnFx("boss5beam", 0, p0.x, p0.y, { w: 340, dur: rem, alpha: 0.95, follow: fo });
            if (fxReady("boss5charge")) spawnFx("boss5charge", 0, p0.x, p0.y, { w: 620, dur: rem, loop: true, fps: 9, c0: 0, nf: 3, alpha: 0.9, follow: fo }); /* 向球心收集的光點（生圖） */
            Sound.play("peril", 0.9, 0.45); screenFlash("rgba(90,20,120,0.25)", 0.25, rem); hapticBuzz([20, 20, 30]);
          }
          if (move.beam && Boss._orbDone && !Boss._ringDone && Boss.stateTimer <= 0.3 && fxReady("boss5charge")) { /* 噴射前一瞬：光圈快速繞球一圈 */
            Boss._ringDone = true; const bm = move.beam, fo = () => { const mw = beamMouth(bm, "W"); return { x: Boss.x + Boss.facing * mw[0], y: Boss.y + mw[1] }; }, p0 = fo();
            spawnFx("boss5charge", 1, p0.x, p0.y, { w: 460, dur: 0.3, alpha: 0.95, follow: fo }); Sound.play("assist", 0.7, 1.6); hapticBuzz(30);
          }
          Boss.stateTimer -= dt;
          if ((Boss.perilType === "grab" || Boss.perilType === "leap") && Boss.stateTimer > 0.2) {
            Boss.grabZoneX += (Player.x - Boss.grabZoneX) * Math.min(1, dt * 6);
            if (Boss.perilType === "leap") { const mx = (Boss.__leapMax = (stage.moves[Boss.moveType].leapMax || 480)); Boss.grabZoneX = Boss.x + Math.max(-mx, Math.min(mx, Boss.grabZoneX - Boss.x)); } /* 躍擊最遠飛行距離 */
          }
          if (Boss.stateTimer <= 0) {
            Boss.state = "active";
            const phaseMod = Config.bossPhase === 2 ? 0.82 : 1.0;
            Boss.stateTimer = move.active * phaseMod;
            if (move.isCombo) { /* v0.8.186 連段的出刀間隔不吃階段／卷數加速，active 被壓短後最後一刀會出不來（第 4 關環劍旋斬、第 8 關三絕劍與魔爪四連、第 9 關青雲斬三連）→ active 至少撐到最後一刀之後 0.08 秒 */
              const n = move.comboTotalHits || 3, iv = move.comboInterval || 0.20;
              const lastAt = n <= 1 ? 0 : iv * (n - 2) + (move.comboLastDelay || iv);
              Boss.stateTimer = Math.max(Boss.stateTimer, lastAt + 0.08);
            }
            Boss.stateDur = Boss.stateTimer;
            Boss.vx = Boss.facing * move.lunge * (Config.bossPhase === 2 ? 1.2 : 1.0);
            spawnMoveFx(move.fxAct); illusionMoveFx(move.fxAct); /* 幻影也出同樣的特效，否則特效會洩漏真身 */
            if (move.isSplit) illusionSplit();
            if (move.partsCall) partsCall(move.partsCall); /* v0.8.83 交給部位引擎的招（第 4 關二階段劍雨） */
            if (move.isRanged) illusionShoot(move);
            const sfxA0 = move.sfx && (move.sfx.a || move.sfx.h), sfxA = sfxA0 && Sound.buffers[sfxA0] ? sfxA0 : null; /* v0.8.34 出招聲：有指定且檔案已載入才取代預設揮劍音 */
            if (sfxA) Sound.play(sfxA, 0.9 * (move.sfx.v || 1), move.sfx.p || 1);
            if (move.kick) addTrauma(move.kick);
            if (move.isCharge && Boss.stageId === 1 && fxReady("boss2")) spawnFx("boss2", 2, Boss.x, Boss.y - 120, { w: 440, dur: Math.max(0.4, move.active), loop: true, fps: 11, facing: Boss.facing, follow: () => ({ x: Boss.x - Boss.facing * 90, y: Boss.y - 120 }) });
            if (move.swordRain) {
              for (let k = -2; k <= 2; k++) emitDust(Boss.grabZoneX + k * move.range * 0.3, Config.groundY, k < 0 ? -1 : 1, 2, 0.8);
              triggerShake(Boss.facing, 0, 16, 0.3); Sound.play("peril", 0.7, 1.4);
            }
            if (move.isLeap) {
              Boss.leapStartX = Boss.x;
              Boss.leapLandX = Math.max(120, Math.min(Config.worldWidth - 120, Boss.grabZoneX - Boss.facing * 55));
              Boss.vx = 0; if (!sfxA) Sound.play("slash", 0.6, 0.7); emitDust(Boss.x, Config.groundY, -Boss.facing, 5, 1.1);
            }
            if (move.isMobility && !sfxA) Sound.play("slash", 0.4, 1.7);
            if (move.isSwitch) {
              Boss.stance = Boss.stance === "A" ? "B" : "A";
              Boss.hitRegistered = true; Boss.flashFrames = 3;
              Sound.play("block", 0.55, 1.2);
              if (move.burst) { spawnMoveFx(move.burst); addTrauma(0.45); triggerHitstopMs(60); emitDust(Boss.x, Config.groundY, 1, 5, 1.3); emitDust(Boss.x, Config.groundY, -1, 5, 1.3); }
              const swTxt = (move.switchText && move.switchText[Boss.stance]) || (Boss.stance === "B" ? "〔換姿・玄鐵重劍〕" : "〔換姿・青雲雙劍〕");
              spawnFloatingText(Boss.x, Boss.y - 130, swTxt, move.isTransform ? "#f87171" : "#a5b4fc", 1.2);
              if (move.isTransform) { /* 蛻變完成：換成大狼、震波、震退玩家 */
                Boss._scaleMul = 1; applyBossBody(stage);
                addTrauma(0.9); Boss.flashFrames = 5; triggerHitstopMs(90); hapticBuzz(40);
                emitDust(Boss.x, Config.groundY, 1, 8, 1.8); emitDust(Boss.x, Config.groundY, -1, 8, 1.8);
                if (fxReady("land")) spawnFx("land", 0, Boss.x, groundFxY("land", 0, 900), { w: 900, h: 900, dur: 0.7, anchor: "b", alpha: 0.9 });
                Sound.play("execution", 0.7, 0.55);
                Sound.play("m_roar", 1.0, 1); /* v0.8.34 大狼覺醒的怪物咆哮；二階段配樂（若有） */
                if (STAGE_BGM_P2[Boss.stageId]) Music.play(STAGE_BGM_P2[Boss.stageId]);
                blastPlayer(Player.x >= Boss.x ? 1 : -1); /* 震飛主角，劍插地穩住 */
                if (Boss.stageId === 5) wolfBackFlame();
              }
            }

            // 原語 (1) 彈道：發射多種彈道投射物
            if (move.isRanged) {
              spawnProjectiles(move);
            }
            // 原語 (4) 區域封鎖：召喚地表持續傷害區域
            if (move.isZone) {
              bsfx("zone");
              const zX = move.zoneDx != null ? Boss.x + Boss.facing * move.zoneDx : (move.zoneTargetPlayer || (move.zoneTargetP2 && Config.bossPhase === 2)) ? Player.x : Boss.x + Boss.facing * (move.range * 0.5);
              Game.hazardZones.push({
                x: zX,
                y: Config.groundY,
                w: move.zoneWidth || 300,
                h: 30,
                duration: move.zoneDuration || 2.5,
                maxDur: move.zoneDuration || 2.5,
                type: move.zoneType || "fire",
                damagePerSec: move.zoneDamagePerSec || 150,
                warningTimer: move.zoneWarn != null ? move.zoneWarn : 0.5,
                tall: !!move.zoneTall, noDraw: !!move.zoneNoDraw,
                poolDur: move.poolDur || 0
              });
              Sound.play("peril", 0.85, 1.3);
              if (move.beam && fxReady("boss5beam")) { /* 火柱：從嘴巴射出（整段循環），結尾由 updateBossAI 的 beamTick 換收尾格；噴口爆發＋火柱外覆翻騰煙團 */
                const bm = move.beam, fcB = Boss.facing, fb = () => ({ x: Boss.x + fcB * (bm.mx + bm.w / 2), y: Boss.y + bm.my }), dB = Math.max(0.4, Boss.stateTimer);
                spawnFx("boss5beam", 2, fb().x, fb().y, { w: bm.w, h: bm.h, dur: dB, loop: true, fps: 14, facing: fcB, alpha: 0.96, follow: fb });
                if (fxReady("boss5charge")) {
                  spawnFx("boss5charge", 2, Boss.x + fcB * (bm.mx + 0.28 * 800), Boss.y + bm.my, { w: 800, dur: 0.55, facing: fcB, alpha: 0.95, follow: () => ({ x: Boss.x + fcB * (bm.mx + 0.28 * 800), y: Boss.y + bm.my }) });
                  [420, 900, 1380].forEach((d, q) => spawnFx("boss5charge", 3, Boss.x + fcB * (bm.mx + d), Boss.y + bm.my - 20, { w: 900, h: 900, dur: dB, loop: true, fps: 7 + q, facing: q % 2 ? -fcB : fcB, alpha: 0.5, follow: () => ({ x: Boss.x + fcB * (bm.mx + d), y: Boss.y + bm.my - 20 }) }));
                }
                Boss._beamOn = true; Boss._beamT = Boss.stateTimer; Boss._beamEnded = false; Boss._beamCfg = bm; Boss._beamHap = 0;
                screenFlash("rgba(210,160,255,0.55)", 0.4, 0.3); addTrauma(0.6); triggerHitstopMs(70); Sound.play("execution", 0.8, 0.5); Sound.play("m_roar", 1.0, 0.8);
              }
              spawnFloatingText(zX, Config.groundY - 50, (Boss.stageId === 6 && move.poolDur) ? "【血泉湧】" : "【煞氣絕地形成】！", "#f87171", 1.15);
            }

            if (!move.isRanged && !move.isZone && !move.isCounter && !move.isHeal && !move.isSwitch && !move.isMobility && !move.isLeap && !move.isSplit) {
              if (!sfxA) Sound.play("slash", 0.85, Boss.isPerilous ? 0.72 : 0.95);
              if (Boss.perilType !== "grab") {
                const bType = Stages[Boss.stageId].bodyType || "human";
                const anim = move.anim || "slash";
                const aType = bType === "beast" ? "claw" : bType === "eye" ? "beam" : anim;
                const bArt = Boss.stageId === 1 && fxReady("boss1");
                if (typeof Stage1GL !== "undefined" && (Boss.stageId >= 1 && Boss.stageId <= 9)) {
                  Stage1GL.onBossSlash(Boss.moveType, Boss.perilType);
                  if (Boss.stageId === 7 && (Boss.moveType === "a_smash" || Boss.moveType === "a_feint" || Boss.moveType === "a_sweep") && Stage1GL.spawnFissure) {
                    Stage1GL.spawnFissure(Boss.x + Boss.facing * 170, Config.groundY, 2.7, { col: [0.98, 0.80, 0.30] });
                  } else if (Boss.stageId === 8 && Stage1GL.spawnFissure) {
                    const fCol = (Boss.moveType === "a_sweep" || Boss.moveType === "a_thrust") ? [0.24, 0.84, 1.0]
                      : (Boss.moveType === "b_claw" || Boss.moveType === "b_thrust") ? [0.92, 0.18, 0.56]
                      : (Boss.moveType === "c_smite" || Boss.moveType === "c_feint" || Boss.moveType === "c_sweep") ? [0.86, 0.56, 1.0] : null;
                    if (fCol) Stage1GL.spawnFissure(Boss.x + Boss.facing * 175, Config.groundY, 2.6, { col: fCol });
                  } else if (Boss.stageId === 9 && (Boss.moveType === "heavy" || Boss.moveType === "counter_slash" || Boss.moveType === "grab_peril" || Boss.moveType === "thrust_peril" || Boss.moveType === "sweep_peril") && Stage1GL.spawnFissure) {
                    Stage1GL.spawnFissure(Boss.x + Boss.facing * 170, Config.groundY, 2.7, { col: [0.94, 0.16, 0.28] });
                  }
                }
                if (bArt) {
                  const bf = Boss.facing, rg = move.range;
                  if (Boss.perilType === "thrust") {
                    const bw = rg + 160;
                    spawnFx("boss1", 1, Boss.x + bf * 10, Boss.y - 140, { anchor: "l", w: bw, h: bw * 0.55, dur: Math.max(0.3, move.active * 1.3), facing: bf });
                  } else if (Boss.perilType === "sweep") {
                    const bw = rg * 2.7;
                    spawnFx("boss1", 2, Boss.x + bf * rg * 0.25, Config.groundY - bw * 0.2, { w: bw, dur: 0.42, facing: bf });
                  } else {
                    const bw = rg * 2.3;
                    spawnFx("boss1", 0, Boss.x + bf * rg * 0.35, Boss.y - 150, { w: bw, dur: 0.26, facing: bf });
                  }
                }
                Game.slashArcs.push({
                  art: bArt || !!(Stages[Boss.stageId].arcArt && fxReady(Stages[Boss.stageId].arcArt)), /* v0.8.57 有專屬特效圖的關卡不畫程式刀弧 */
                  x: Boss.x + Boss.facing * 26,
                  y: Boss.y - (Boss.perilType === "sweep" ? 22 : 64),
                  facing: Boss.facing,
                  radius: move.range * 0.8,
                  startAngle: Boss.perilType === "sweep" ? 0.25 : -1.15,
                  endAngle: Boss.perilType === "sweep" ? 1.35 : 0.95,
                  life: 0.19, maxLife: 0.19,
                  color: Boss.isPerilous ? "#ef4444" : Boss.artId >= 11 ? "#fde047" : "#fb923c",
                  isRiposte: false,
                  arcType: aType
                });
              }
            }
          }
          return;
        }

        if (Boss.state === "active") {
          Boss.stateTimer -= dt;
          if (move.isLeap) {
            const lt = Math.min(1, Math.max(0, 1 - Boss.stateTimer / (Boss.stateDur || 1)));
            Boss.x = Boss.leapStartX + (Boss.leapLandX - Boss.leapStartX) * lt;
            Boss.y = Config.groundY - (move.leapH || 230) * Math.sin(lt * Math.PI);
            Boss.vx = 0;
          }
          if (move.isMobility && Math.random() < dt * 28) emitDust(Boss.x - Math.sign(Boss.vx || 1) * 30, Config.groundY, -Math.sign(Boss.vx || 1), 2, 0.8);
          if (move.isCharge) {
            Boss.vx = Boss.facing * (move.chargeSpeed || 760);
            if (Math.random() < dt * 40) emitDust(Boss.x - Boss.facing * 30, Config.groundY, -Boss.facing, 2, 0.8);
            const cdx = Player.x - Boss.x;
            if (!Boss.hitRegistered && Player.state !== "execution" && Math.abs(cdx) <= move.range && cdx * Boss.facing > -40 && Player.y >= Config.groundY - 60) {
              Boss.hitRegistered = true;
              resolveBossStrike(move);
            } else if (!Boss.hitRegistered && Math.abs(cdx) <= move.range && Player.y < Config.groundY - 60 && !Boss.jumpedOver) {
              Boss.jumpedOver = true;
              spawnFloatingText(Player.x, Player.y - 95, "躍過【衝鋒】！", "#34d399", 1.05);
            }
          }
          if (move.isHeal) {
            Boss.hp = Math.min(Boss.maxHp, Boss.hp + Boss.maxHp * 0.08 * dt / (move.active || 1.2));
            if (Math.random() < dt * 14) spawnSparks(Boss.x + (Math.random() - 0.5) * 50, Boss.y - 40 - Math.random() * 60, "hit", 1);
          }

          if (move.isAerial) {
            Boss.aerialTimer += dt;
            Boss.aerialShotTimer -= dt;
            if (Boss.aerialShotTimer <= 0) {
              Boss.aerialShotTimer = move.aerialShotInterval || 1.1;
              const dx = Player.x - Boss.x;
              const dy = (Player.y - 45) - Boss.y;
              const dist = Math.hypot(dx, dy) || 1;
              const speed = 850;
              Game.flyingSwords.push({
                x: Boss.x,
                y: Boss.y,
                vx: (dx / dist) * speed,
                vy: (dy / dist) * speed,
                dir: Boss.facing,
                damage: move.damage || 130,
                reflected: false,
                life: 3.0,
                color: Boss.artId >= 11 ? "#fde047" : "#c084fc",
                trajectory: "linear",
                isAerialShot: true
              });
              Sound.play("flysword", 0.8, 1.1);
            }
            
            if (Boss.aerialTimer >= (move.aerialMaxDuration || 9)) {
              Boss.state = "recover";
              Boss.stateTimer = move.recover || 1.0;
              Boss.isPerilous = false;
            }
            return;
          }

          // 原語 (3) 多段連擊：依間隔連續揮斬判定
          if (move.isCombo && Boss.comboHitsLeft > 0) {
            Boss.stateTimer = Math.max(Boss.stateTimer, Boss.comboHitTimer + 0.08); /* v0.8.186 還有刀沒出完就不收招（保險：不管 active 被什麼倍率壓短） */
            Boss.comboHitTimer -= dt;
            if (Boss.comboHitTimer <= 0) {
              Boss.comboHitTimer = move.comboInterval || 0.20;
              Boss.comboHitsLeft--;
              if (Boss.comboHitsLeft === 1 && move.comboLastDelay) Boss.comboHitTimer = move.comboLastDelay; /* 補刀延遲：逼玩家不要連按招架 */
              Boss.hitRegistered = false;

              if (move.sfx && move.sfx.h && Sound.buffers[move.sfx.h]) Sound.play(move.sfx.h, 0.85, (move.sfx.p || 1) * (0.95 + (move.comboTotalHits - Boss.comboHitsLeft) * 0.05)); else Sound.play("slash", 0.85, 0.9 + (move.comboTotalHits - Boss.comboHitsLeft) * 0.08);
              spawnMoveFx(move.fxHit);
              if (move.kickHit) addTrauma(move.kickHit);
              if (move.hitStep) Boss.vx = Boss.facing * move.hitStep; /* v0.8.187 連擊每一下往前踏一步，讓「一下、一下」看得出來 */
              const bType = Stages[Boss.stageId].bodyType || "human";
              const anim = move.anim || "slash";
              const aType = bType === "beast" ? "claw" : bType === "eye" ? "beam" : anim;
              
              let sAngle = Boss.comboHitsLeft % 2 === 0 ? 0.25 : -1.15;
              let eAngle = Boss.comboHitsLeft % 2 === 0 ? 1.35 : 0.95;
              if (Boss.artId === 14 && Boss.moveType === "exclusive_combo") {
                if (Boss.comboHitsLeft === 2) { sAngle = -0.5; eAngle = -1.5; }
                else if (Boss.comboHitsLeft === 1) { sAngle = -0.2; eAngle = 0.2; }
                else { sAngle = 1.5; eAngle = 0.5; }
              }

              const cArt = Boss.stageId === 1 && fxReady("boss1");
              if (typeof Stage1GL !== "undefined" && (Boss.stageId >= 1 && Boss.stageId <= 9)) {
                Stage1GL.onBossSlash(Boss.moveType, Boss.perilType);
                if (Boss.stageId === 5 && Boss.moveType === "b_stomp" && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x + Boss.facing * 220, Config.groundY, 3.0, { col: [0.95, 0.24, 0.42] });
                } else if (Boss.stageId === 6 && (Boss.moveType === "sweep_peril" || Boss.moveType === "blood_spring") && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x + Boss.facing * 180, Config.groundY, 2.8, { col: [0.92, 0.14, 0.26] });
                } else if (Boss.stageId === 7 && (Boss.moveType === "a_smash" || Boss.moveType === "a_feint" || Boss.moveType === "a_sweep") && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x + Boss.facing * 170, Config.groundY, 2.7, { col: [0.98, 0.80, 0.30] });
                } else if (Boss.stageId === 8 && Boss.moveType === "b_combo" && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x + Boss.facing * 175, Config.groundY, 2.4, { col: [0.92, 0.18, 0.56] });
                } else if (Boss.stageId === 9 && Boss.moveType === "slash_combo" && Boss.comboHitsLeft === 0 && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x + Boss.facing * 165, Config.groundY, 2.4, { col: [0.94, 0.16, 0.28] });
                }
              }
              if (cArt) {
                const cw = move.range * 2.1;
                spawnFx("boss1", Boss.perilType === "thrust" ? 1 : 0, Boss.x + Boss.facing * move.range * 0.35, Boss.y - 150,
                  { w: cw, dur: 0.22, facing: Boss.facing, rot: Boss.comboHitsLeft % 2 === 0 ? 0.45 : -0.35, anchor: Boss.perilType === "thrust" ? "l" : "c" });
              }
              Game.slashArcs.push({
                art: cArt || !!(Stages[Boss.stageId].arcArt && fxReady(Stages[Boss.stageId].arcArt)),
                x: Boss.x + Boss.facing * 26,
                y: Boss.y - 64,
                facing: Boss.facing,
                radius: move.range * 0.8,
                startAngle: sAngle,
                endAngle: eAngle,
                life: 0.18, maxLife: 0.18,
                color: Boss.isPerilous ? "#ef4444" : "#f59e0b",
                isRiposte: false,
                arcType: aType
              });

              const dx = Player.x - Boss.x;
              const inFront = dx * Boss.facing >= -25;
              const dist = Math.abs(dx);
              if (inFront && dist <= move.range && Player.state !== "execution") {
                Boss.hitRegistered = true;
                resolveBossStrike({
                  damage: move.comboDamagePerHit || Math.round(move.damage / move.comboTotalHits),
                  parryPostureDmg: Math.round((move.parryPostureDmg || 20) * 0.6)
                });
              }
              illusionStrike(move, move.comboDamagePerHit || Math.round(move.damage / move.comboTotalHits));
            }
          }

          const swingProgress = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
          if (!Boss._ilStruck && swingProgress >= 0.35 && !move.isRanged && !move.isZone && !move.isCombo && !move.isCounter && !move.isHeal && !move.isLeap && !move.isMobility && !move.isSwitch && !move.isSplit) { Boss._ilStruck = true; illusionStrike(move); }
          if (!Boss.hitRegistered && Player.state !== "execution" && !move.isRanged && !move.isZone && !move.isCombo && !move.isCounter && !move.isHeal && !move.isCharge && !move.isLeap && !move.isMobility && !move.isSplit && swingProgress >= 0.35) {
            if (Boss.perilType === "grab") {
              const d = Math.abs(Player.x - Boss.grabZoneX);
              if (d <= move.range * 0.75 && Player.y >= Config.groundY - 70) {
                Boss.hitRegistered = true;
                resolveBossStrike(move);
              }
            } else {
              const dx = Player.x - Boss.x;
              const inFront = dx * Boss.facing >= -25;
              const dist = Math.abs(dx);
              if (inFront && dist <= move.range) {
                Boss.hitRegistered = true;
                resolveBossStrike(move);
                if (move.pushback && Player.state !== "parry" && Player.invulnTimer <= 0.05) Player.vx = (Player.x >= Boss.x ? 1 : -1) * move.pushback;
              }
            }
          }

          if (Boss.stateTimer <= 0) {
            if (move.isLeap) {
              /* 躍擊落地：砸地塵土＋震動；落點範圍內且在地面才命中（跳起可躲，空中按跳躍可踩頭） */
              Boss.x = Boss.leapLandX; Boss.y = Config.groundY;
              if (move.sfx && move.sfx.land && Sound.buffers[move.sfx.land]) Sound.play(move.sfx.land, 0.9, move.sfx.p || 1); /* v0.8.122 躍斬落地音 */
              for (let k = -1; k <= 1; k++) emitDust(Boss.x + k * 70, Config.groundY, k || 1, 3, 1.0);
              if (Boss.stageId === 1 && fxReady("boss1")) { const lw = move.range * 2.8; spawnFx("boss1", 3, Boss.x, Config.groundY - lw * 0.26, { w: lw, dur: 0.5 }); landingFx(Boss.x, 1.7, 5); }
              if (typeof Stage1GL !== "undefined" && (Boss.stageId >= 1 && Boss.stageId <= 9)) {
                Stage1GL.onBossImpact(Boss.x, Config.groundY - 40, false);
                if (Boss.stageId === 5 && Boss.moveType === "b_leap" && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x, Config.groundY, 3.2, { col: [0.95, 0.24, 0.42] });
                } else if (Boss.stageId === 6 && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x, Config.groundY, 3.0, { col: [0.92, 0.14, 0.26] });
                } else if (Boss.stageId === 7 && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x, Config.groundY, 3.0, { col: [0.98, 0.80, 0.30] });
                } else if (Boss.stageId === 8 && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x, Config.groundY, 3.0, { col: Boss.stance === "C" ? [0.86, 0.56, 1.0] : Boss.stance === "B" ? [0.92, 0.18, 0.56] : [0.24, 0.84, 1.0] });
                } else if (Boss.stageId === 9 && Stage1GL.spawnFissure) {
                  Stage1GL.spawnFissure(Boss.x, Config.groundY, 2.8, { col: [0.94, 0.16, 0.28] });
                }
              }
              const LA = Stages[Boss.stageId] && Stages[Boss.stageId].landArt; /* v0.8.82 關卡專屬落地衝擊圖 [sheet, row] */
              if (move.fxLand && LA && fxReady(LA[0])) {
                const fl = move.fxLand === true ? 1 : move.fxLand;
                spawnFx(LA[0], LA[1], Boss.x, Config.groundY + 55 * fl, { w: 600 * fl, h: 600 * fl, dur: 0.7, anchor: "b", alpha: 0.7 });
                addTrauma(0.6 * fl);
              } else if (move.fxLand && fxReady("land")) {
                const fl = move.fxLand === true ? 1 : move.fxLand;
                spawnFx("land", 0, Boss.x, groundFxY("land", 0, 760 * fl), { w: 760 * fl, h: 760 * fl, dur: 0.6, anchor: "b", alpha: 0.85 });
                spawnFx("land", 1, Boss.x, groundFxY("land", 1, 480 * fl), { w: 480 * fl, h: 480 * fl, dur: 1.0, anchor: "b", alpha: 0.7 });
                addTrauma(0.6 * fl);
              }
              triggerShake(Boss.facing, 0, 20, 0.25); Sound.play("peril", 0.6, 1.3);
              if (!Boss.hitRegistered && Player.state !== "execution" && Math.abs(Player.x - Boss.x) <= move.range && Player.y >= Config.groundY - 70) {
                Boss.hitRegistered = true;
                resolveBossStrike(move);
              }
            }
            Boss.state = "recover";
            Boss.stateTimer = bossRecDur(move);
            Boss.isPerilous = false;
            Boss.vx *= 0.2;
          }
          return;
        }

        if (Boss.state === "recover") {
          Boss.stateTimer -= dt;
          Boss.vx *= Math.pow(0.04, dt);
          if (Boss.stateTimer <= 0) {
            const mPrev = stage.moves[Boss.moveType];
            if (Boss.comboChain && Boss.comboChain.length > 0 && mPrev && mPrev.chainOnHit && !Boss.landedHit) Boss.comboChain = [];
            if (Boss.comboChain && Boss.comboChain.length > 0) {
              const next = Boss.comboChain.shift();
              triggerBossMove(next, Boss.comboChain);
            } else {
              Boss.state = "idle";
              { const gp = stage.aiGap || [0.45, 0.25]; Boss.aiCooldown = Config.bossPhase === 2 ? gp[1] : gp[0]; } /* v0.8.159 出招間隔 0.45／0.25；v0.8.187 各關可用 stage.aiGap=[一階段,二階段] 收緊（第 2～4 關） */
            }
          }
          return;
        }

        // Idle / Approach
        Boss.facing = Player.x >= Boss.x ? 1 : -1;
        Boss.aiCooldown -= dt;
        const dist = Math.abs(Player.x - Boss.x);
        if (stage.mirror) { if (hpTrigTry(stage)) return; mirrorAI(dt, dist); return; }
        if (stage.phaseSwitchMove && !Boss._p2MoviePending && Config.bossPhase === 2 && stage.stanceByPhase && Boss.stance !== stage.stanceByPhase[2] && Boss.aiCooldown <= 0) { triggerBossMove(stage.phaseSwitchMove); return; } /* 拔劍被打斷時，下一個出招機會補播 */
        if (Boss._splitPending && Boss.aiCooldown <= 0 && stage.splitMove) { Boss._splitPending = false; triggerBossMove(stage.splitMove); return; }
        if (stage.stances && !stage.stanceByPhase && Boss.aiCooldown <= 0 && Boss.stanceCount >= ((Config.bossPhase === 2 && stage.switchEveryP2) || stage.switchEvery || 3)) {
          Boss.stanceCount = 0; triggerBossMove("stance_switch"); return;
        }
        const stn = stanceOf(stage);
        if (stage.hpTriggers && Boss.aiCooldown <= 0) { /* v0.8.150 血量門檻必放招式：stage.hpTriggers=[{move,at:血量比例,phase:最低階段}]，每場只放一次，之後恢復一般招式池 */
          Boss._hpt = Boss._hpt || {};
          for (const ht of stage.hpTriggers) {
            if (!Boss._hpt[ht.move] && stage.moves[ht.move] && Config.bossPhase >= (ht.phase || 1) && Boss.hp / Boss.maxHp <= ht.at && (!ht.stance || Boss.stance === ht.stance)) { Boss._hpt[ht.move] = true; triggerBossMove(ht.move); return; }
          }
        }

        const hurtX = stn ? (stn.hurtHalf || 0) : 0;
        if (dist > 220 + hurtX) {
          Boss.state = "approach";
          Boss.vx = Boss.facing * ((stn && stn.speed) || (Config.bossPhase === 2 ? 320 : 260));
          /* v0.7.2 遠距招式：stage.farMoves（兩階段）＋ stage.farMovesP2（僅二階段），約每 0.5 秒一次機會 */
          const farBase = stn ? (stn.far || []) : (stage.farMoves || []);
          const farP2 = stn ? (stn.farP2 || []) : (stage.farMovesP2 || []);
          const farNow = combatNow();
          const farList = farBase.concat(Config.bossPhase === 2 ? farP2 : []).filter(k => {
            const k0 = k.split("+")[0];
            return stage.moves[k0] && !(Boss._moveCd && Boss._moveCd[k0] > farNow);
          });
          if (farList.length && Boss.aiCooldown <= 0 && Math.random() < dt * 2) {
            triggerMacro(farList[Math.floor(Math.random() * farList.length)]);
            return;
          }
          if (dist < 360 && Boss.aiCooldown <= 0 && Math.random() < 0.45) {
            triggerBossMove(stanceKey(stage, "thrust_peril"));
          }
          return;
        }

        Boss.vx *= Math.pow(0.08, dt);
        if (Boss.aiCooldown <= 0) {
          const r = Math.random();
          const moveKeys = Object.keys(stage.moves);
          const ultKey = moveKeys.find(k => stage.moves[k].ultimate);
          if (ultKey && Boss.ultCd <= 0 && Math.random() < 0.6) {
            triggerBossMove(ultKey);
          } else if (((stn && stn.rageMove) || stage.rageMove) && !(stage.rageP2Only && Config.bossPhase !== 2) && stage.moves[(stn && stn.rageMove) || stage.rageMove] && Boss.rage >= stage.maxHp * (stage.rageEvery || 0.18)) {
            Boss.rage = 0; triggerBossMove((stn && stn.rageMove) || stage.rageMove);
          } else if (!stn && stage.pool) {
            triggerMacro(pickFromPool(Config.bossPhase === 2 && stage.poolP2 ? stage.poolP2 : stage.pool, stage.moves));
          } else if (stn && stn.pool) {
            triggerMacro(pickFromPool(Config.bossPhase === 2 && stn.poolP2 ? stn.poolP2 : stn.pool, stage.moves)); /* v0.8.23 姿態池也支援 + 串接與標籤 */
          } else if (Config.bossPhase === 2) {
            const pool = moveKeys.filter(k => !stage.moves[k].ultimate);
            const pick = pool[Math.floor(Math.random() * pool.length)];
            triggerBossMove(pick);
          } else if (stage.p1Pool && stage.p1Pool.length) {
            /* v0.7.2 一階段權重池：[[招式key, 權重], ...] */
            const pp = stage.p1Pool.filter(e => stage.moves[e[0]]);
            let tot = 0; pp.forEach(e => tot += e[1]);
            let roll = Math.random() * tot, pk = pp[0][0];
            for (const e of pp) { roll -= e[1]; if (roll <= 0) { pk = e[0]; break; } }
            triggerBossMove(pk);
          } else {
            if (stage.moves.exclusive_aerial && Math.random() < 0.18) triggerBossMove("exclusive_aerial");
            else if (r < 0.45) triggerBossMove(moveKeys[0]);
            else if (r < 0.75) triggerBossMove("thrust_peril");
            else triggerBossMove("sweep_peril");
          }
        }

      }

      function updateHitParticles(dt) {
        for (let i = Game.hitFx.length - 1; i >= 0; i--) {
          const fx = Game.hitFx[i];
          fx.life -= dt;
          if (fx.type === "spark") {
            fx.x += fx.vx * dt;
            fx.y += fx.vy * dt;
            fx.vy += 520 * dt;
            fx.vx *= Math.pow(0.12, dt);
          } else if (fx.type === "dust") {
            fx.x += fx.vx * dt;
            fx.y += fx.vy * dt;
            fx.vx *= Math.pow(0.06, dt);
            fx.vy *= Math.pow(0.06, dt);
          }
          if (fx.life <= 0) Game.hitFx.splice(i, 1);
        }
        updateFx(dt);
      }
