      /* 心魔「適應」記錄：依玩家近期習慣挑招；二／三階段加入「心象幻形」前 8 關大招洗牌池與分批預載 */
      const MIRROR_P2_ULTS = ["u_m1_fire", "u_m2_sword", "u_m3_qianjun", "u_m4_liujian"];
      const MIRROR_P3_ULTS = ["u_m5_mohuo", "u_m6_xueshen", "u_m7_thunder", "u_m8_guixu"];
      const Mirror = {
        atkStreak: 0, atkT: 0, dashTimes: [], farT: 0, nearT: 0, lastAct: null, healCd: 0, t: 0,
        p2Deck: [], p3Deck: [], p2FirstDone: false, p3FirstDone: false, p2Preloaded: false, p3Preloaded: false,
        reset() {
          this.atkStreak = 0; this.atkT = -9; this.dashTimes = []; this.farT = 0; this.nearT = 0; this.lastAct = null; this.healCd = 8; this.t = 0;
          this.p2Deck = []; this.p3Deck = []; this.p2FirstDone = false; this.p3FirstDone = false; this.p2Preloaded = false; this.p3Preloaded = false;
        },
        noteAttack() { if (this.t - this.atkT < 1.3) this.atkStreak++; else this.atkStreak = 1; this.atkT = this.t; this.lastAct = "attack"; },
        noteDash() { this.dashTimes.push(this.t); this.lastAct = "dash"; },
        noteCharge() { this.lastAct = "charge"; },
        noteParry() { this.lastAct = "parry"; },
        recentDashes() { this.dashTimes = this.dashTimes.filter(x => this.t - x < 6); return this.dashTimes.length; },
        tick(dt, dist) {
          this.t += dt;
          if (this.healCd > 0) this.healCd -= dt;
          if (this.t - this.atkT > 1.3) this.atkStreak = 0;
          this.farT = dist > 380 ? this.farT + dt : Math.max(0, this.farT - dt * 2);
          this.nearT = dist < 170 ? this.nearT + dt : Math.max(0, this.nearT - dt * 2);
        }
      };
      function mirrorShuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
        return a;
      }
      function mirrorPreloadMorph(key) {
        const st = Stages[9], mv = st && st.moves && st.moves[key], m = mv && mv.morph;
        if (!m) return;
        if (typeof getBossSprite === "function") getBossSprite(m.sprite, m.extras);
        if (typeof fxSheet === "function") (m.fx || []).forEach(fxSheet);
        if (typeof getBgArt === "function") (m.bg || []).forEach(getBgArt);
        if (typeof partImg === "function") (m.parts || []).forEach(k => partImg(k));
      }
      function mirrorPreloadTier(tier) {
        if (tier === 2 && !Mirror.p2Preloaded) {
          Mirror.p2Preloaded = true;
          MIRROR_P2_ULTS.forEach(mirrorPreloadMorph);
        } else if (tier === 3 && !Mirror.p3Preloaded) {
          Mirror.p3Preloaded = true;
          MIRROR_P3_ULTS.forEach(mirrorPreloadMorph);
        }
      }
      function mirrorPreloadAll() { mirrorPreloadTier(2); mirrorPreloadTier(3); }
      function mirrorMorphReady(key) {
        const st = Stages[9], mv = st && st.moves && st.moves[key], m = mv && mv.morph;
        if (!m || typeof getBossSprite !== "function") return false;
        const SP = getBossSprite(m.sprite);
        return !!(SP && SP.ready >= 16);
      }
      function mirrorDrawMorphUlt(isP3) {
        if (!isP3) {
          if (!Mirror.p2Deck.length) Mirror.p2Deck = mirrorShuffle(MIRROR_P2_ULTS);
          const idx = Mirror.p2Deck.findIndex(mirrorMorphReady);
          if (idx >= 0) return Mirror.p2Deck.splice(idx, 1)[0];
          return "u_sannian";
        }
        if (!Mirror.p3Deck.length) {
          Mirror.p3Deck = Mirror.p3FirstDone
            ? mirrorShuffle(MIRROR_P3_ULTS.concat(MIRROR_P2_ULTS, ["u_sannian"]))
            : mirrorShuffle(MIRROR_P3_ULTS);
        }
        const idx = Mirror.p3Deck.findIndex(k => k === "u_sannian" || mirrorMorphReady(k));
        if (idx >= 0) return Mirror.p3Deck.splice(idx, 1)[0];
        return "u_sannian";
      }
      function bossMoveData() { const st = Stages[Boss.stageId]; return st && st.moves ? st.moves[Boss.moveType] : null; }
      function mirrorEchoMove() {
        return { attack: "slash_combo", dash: "dash_strike", charge: "heavy", parry: "wave_triple" }[Mirror.lastAct] || "slash_combo";
      }
      function mirrorPick(dist) {
        const r = Math.random();
        const p2 = Config.bossPhase === 2, p3 = Boss._form >= 3;
        mirrorPreloadTier(2);
        if (p2 || p3) mirrorPreloadTier(3);
        if (p3) {
          if (!Mirror.p3FirstDone && Boss.hp / Boss.maxHp <= 0.85) { Mirror.p3FirstDone = true; return mirrorDrawMorphUlt(true); }
          if (Boss.ultCd <= 0 && r < 0.75) return mirrorDrawMorphUlt(true);
        } else if (p2) {
          if (!Mirror.p2FirstDone && Boss.hp / Boss.maxHp <= 0.80) { Mirror.p2FirstDone = true; return mirrorDrawMorphUlt(false); }
          if (Boss.ultCd <= 0 && r < 0.65) return mirrorDrawMorphUlt(false);
        } else {
          if (Boss.ultCd <= 0 && dist < 420 && r < 0.55) return "grab_peril";
        }
        if (Mirror.atkStreak >= 5 && dist < 330) { Mirror.atkStreak = 0; return "counter_stance"; }
        if (Mirror.recentDashes() >= 3) { Mirror.dashTimes.length = 0; return "predict"; }
        if (Mirror.farT > 2.0) { Mirror.farT = 0; return Math.random() < 0.55 ? "wave_triple" : "sword_wave"; }
        if (Mirror.nearT > 2.4 && dist < 220) { Mirror.nearT = 0; return "counter_stance"; }
        if (!p3 && Boss.hp / Boss.maxHp < 0.6 && Mirror.healCd <= 0 && Math.random() < 0.25) { Mirror.healCd = 18; return "heal"; }
        if (dist > 300) {
          const d = Math.random();
          return d < 0.30 ? "dash_strike" : d < 0.55 ? "thrust_peril" : d < 0.80 ? "wave_triple" : "sword_wave";
        }
        if (Mirror.lastAct && Math.random() < 0.18) return mirrorEchoMove();
        const q = Math.random();
        if (p3) {
          return q < 0.22 ? "mirror_rush" : q < 0.38 ? "mirror_feint" : q < 0.52 ? "thrust_peril" : q < 0.66 ? "sweep_peril" : q < 0.78 ? "slash_combo" : q < 0.90 ? "grab_peril" : "dash_strike";
        }
        if (p2) {
          return q < 0.20 ? "mirror_rush" : q < 0.36 ? "mirror_feint" : q < 0.50 ? "thrust_peril" : q < 0.64 ? "sweep_peril" : q < 0.78 ? "slash_combo" : q < 0.90 ? "heavy" : "dash_strike";
        }
        return q < 0.28 ? "slash_combo" : q < 0.44 ? "mirror_feint" : q < 0.58 ? "thrust_peril" : q < 0.72 ? "sweep_peril" : q < 0.86 ? "heavy" : "dash_strike";
      }
      function mirrorAI(dt, dist) {
        Mirror.tick(dt, dist);
        const p2 = Config.bossPhase === 2, p3 = Boss._form >= 3;
        if (dist > 230) { Boss.state = "approach"; Boss.vx = Boss.facing * (p3 ? 380 : p2 ? 340 : 280); }
        else { Boss.state = "idle"; Boss.vx *= Math.pow(0.08, dt); }
        if (Boss.aiCooldown > 0) return;
        const pick = mirrorPick(dist);
        if (!pick) { Boss.aiCooldown = 0.25; return; }
        const pickMove = Stages[Boss.stageId] && Stages[Boss.stageId].moves[pick];
        triggerBossMove(pick, (p2 || p3) && pick !== "counter_stance" && !(pickMove && pickMove.ult) ? [mirrorEchoMove()] : []);
        if (pick === "counter_stance") {
          spawnFloatingText(Boss.x, Boss.y - 125, "【反制架式】停手！", "#f87171", 1.2);
          hintOnce("mirror_counter", "心魔架起反制：這時別攻擊，等它收架或拉開距離");
        } else if (pick === "predict") {
          spawnFloatingText(Boss.x, Boss.y - 125, "〔預判你的落點〕", "#c084fc", 1.1);
        }
      }
      /* 玩家攻擊命中反制架式：彈開並反擊 */
      function mirrorTryCounter() {
        const m = bossMoveData();
        if (!(m && m.isCounter && Boss.state === "active")) return false;
        Boss.flashFrames = 3;
        Sound.play("parry", 1.0, 0.9);
        triggerHitstop(6);
        triggerShake(Player.facing, -0.2, 22, 0.25);
        spawnSparks((Player.x + Boss.x) * 0.5, Boss.y - 62, "parry", Player.facing);
        const mx = (Player.x + Boss.x) * 0.5, my = Boss.y - 105;
        if (fxReady("boss9fx")) spawnFx("boss9fx", 1, mx, my, { w: 380, dur: 0.42, alpha: 0.96 });
        if (typeof Stage1GL !== "undefined" && Stage1GL.onS9MirrorCounter) Stage1GL.onS9MirrorCounter(mx, my, Boss.facing);
        spawnFloatingText(Boss.x, Boss.y - 125, "【彈開！】", "#f87171", 1.2);
        Player.vx = -Player.facing * 380;
        Player.stamina = Math.max(0, Player.stamina - 30);
        triggerBossMove("counter_slash");
        return true;
      }

/* v0.4.14 人物放大：Boss 招式的判定距離同步放大（aerial 的 range 為 0 不受影響） */
      Object.values(LegacyStages).forEach(st => {
        Object.values(st.moves || {}).forEach(m => { if (m && m.range) m.range = Math.round(m.range * CHAR_K); });
      });

      const SEALS_FROZEN = true;
      const ECHOES_FROZEN = true; /* v0.8.185 通關回響封存（使用者）：主角性能固定，方便平衡；程式保留 */
      /* Mind Seals System (心印系統 - 5 Types, Max 2 Equipped) */
      const MindSeals = {
        wenxin: {
          id: "wenxin", name: "【問心印】", vol: 2,
          desc: "極限彈反：完美招架窗口縮至 90ms，但每次完美彈反削減 Boss 架勢 +100%（速破神技）。",
          effect: { parryWindowMod: 0.7, postureDmgMod: 2.0 }
        },
        tafeng: {
          id: "tafeng", name: "【踏風印】", vol: 2,
          desc: "靈活身法：瞬步與空中瞬身無敵時隙提升 50%，但普通格擋損耗雙倍劍勢。",
          effect: { invulnMod: 1.5, blockCostMod: 2.0 }
        },
        ningshen: {
          id: "ningshen", name: "【凝神印】", vol: 2,
          desc: "仙釀溫養：回生酒飲用硬直縮短 50%，恢復量提升至 600 氣血。",
          effect: { drinkTimeMod: 0.5, healAmount: 600 }
        },
        juemai: {
          id: "juemai", name: "【絕脈印】", vol: 2,
          desc: "逆境死戰：氣血低於 35% 時，墨塵青雲斬威力與破勢削韌提升 80%！",
          effect: { lowHpThreshold: 0.35, lowHpDmgMod: 1.8 }
        },
        bumie: {
          id: "bumie", name: "【不滅印】", vol: 2,
          desc: "太初護魂：太初玄天珠支援技能效果提升，【太初替身】無敵時隙延長至 3.5 秒。",
          effect: { tishenInvuln: 3.5 }
        }
      };

      const TestAll = { on: false };
      try { TestAll.on = localStorage.getItem("qingyun_testall") === "1"; } catch (e) { }
      function getClearedMax() { let v = 0; try { v = parseInt(localStorage.getItem("qingyun_cleared") || "0", 10) || 0; } catch (e) { } return Math.max(0, Math.min(9, v)); }
      function refreshUnlocked() { Progress.unlockedStages = TestAll.on ? 9 : Math.min(9, getClearedMax() + 1); }
      const Progress = {
        currentStage: 1,
        unlockedStages: 1, // 依進度解鎖；設定裡的「測試：全解鎖」可全開
        airDashUnlocked: true,
        equippedSeals: [], /* v0.8.184 心印系統封存（使用者）：不裝任何心印；原預設問心印的架勢 ×2 已併入基準（damageBossPosture） */
        battleStartTime: 0,
        parryCount: 0,
        mikiriCount: 0,
        damageTaken: 0
      };
