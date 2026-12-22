      /* =========================================================================
       * 3. 戰鬥系統與相機
       * ========================================================================= */
      const canvas = document.getElementById("battle-canvas");
      const ctx = canvas.getContext("2d");

      const BOSS_DMG_K = 1.25; /* v0.8.159 Boss 招式傷害倍率（招式、飛劍、部位招；地面煞氣與火柱不乘） */
function bossDmg(n) { return Math.round(n * BOSS_DMG_K * Tune.v("bossDmgMul") * (Easy.on ? 0.8 : 1)); }
const Config = {
        worldWidth: 3200,
        baseWidth: 1280,
        baseHeight: 720,
        groundY: 570,
        gravity: 2400,

        parryWindowMs: 130,
        guardStanceMs: 360,
        parryHitstopFrames: 6,
        slashHitstopFrames: 4,
        shakeMultiplier: 1.0,

        bossPhase: 1,
        parryCueLevel: 2,
        hapticLevel: 2
      };
      try {
        const savedCue = localStorage.getItem("qingyun_parry_cue");
        if (savedCue !== null) Config.parryCueLevel = parseInt(savedCue, 10);
        const savedHap = localStorage.getItem("qingyun_haptic");
        if (savedHap !== null) Config.hapticLevel = parseInt(savedHap, 10);
      } catch (e) {}

      const Game = {
        hitstopT: 0,
        flashWhiteOverlay: 0,
        darkVignetteAlpha: 0,
        executionBannerTimer: 0,
        executionLine: null,
        cutsceneActive: false,

        camera: {
          x: 0,
          y: 0,
          zoom: 1.0,
          targetZoom: 1.0,
          shakeX: 0,
          shakeY: 0,
          shakeTime: 0,
          shakeDuration: 0,
          shakeAmp: 0,
          shakeFreq: 46,
          trauma: 0,
          shakeClock: 0
        },

        particles: [],
        shockwaves: [],
        slashArcs: [],
        fxList: [],
        leaves: [],
        mist: [],
        hitFx: [],
        comboCount: 0,
        comboTimer: 0,
        introT: 0,
        mode: "battle",
        bossDeath: null,
        hubStage: 1,
        hubNpcNear: false,
        gateClosed: true,
        pendingPre: false,
        dlgFocus: false,
        ultDim: 0,
        slowT: 0,
        slowScale: 1,
        combatMs: 0,
        simTimers: [],
        runTimers: [],
        runId: 0,
        _wasAir: false,
        _dustAcc: 0,
        _prevPState: "idle",
        _vyBefore: 0,
        afterimages: [],
        floatingTexts: [],
        flyingSwords: [],
        inkBambooLeaves: [],
        hazardZones: [],
        executionLines: [],
        clones: []
      };

      function combatNow() { return Game.combatMs; }
      function afterSim(sec, fn) { Game.simTimers.push({ t: Math.max(0, sec), fn }); }
      function afterRun(sec, fn) { Game.runTimers.push({ t: Math.max(0, sec), fn }); }
      function clearRunTimers() { Game.runId++; Game.simTimers.length = 0; Game.runTimers.length = 0; }
      function tickTimerList(list, dt) {
        if (!list || !list.length) return;
        const rid = Game.runId, ready = [];
        for (let i = list.length - 1; i >= 0; i--) {
          list[i].t -= dt;
          if (list[i].t <= 0) { ready.push(list[i].fn); list.splice(i, 1); }
        }
        for (let i = ready.length - 1; i >= 0; i--) {
          if (Game.runId !== rid) break;
          ready[i]();
        }
      }

      const Player = {
        x: 960,
        y: Config.groundY,
        vx: 0,
        vy: 0,
        w: 62,
        h: 112,
        facing: 1,

        hp: 1000,
        maxHp: 1000,
        stamina: 100,
        maxStamina: 100,
        staminaRecoverDelay: 0,
        gourds: 3,

        state: "idle",
        stateTimer: 0,
        comboStep: 0,
        comboWindow: 0,
        attackHitRegistered: false,

        parryStartMs: -99999,
        riposteTimer: 0,
        invulnTimer: 0,
        hurtInv: 0,
        flashFrames: 0,
        atkCd: 0,
        canDoubleJump: true,
        canAirDash: true,
        airAtkUsed: false,
        lastDeflectMs: -99999,
        _lastParryPress: -99999,
        _drinkHeal: 0,
        _drinkDur: 0,
        chainCount: 0,
        isAirAtk: false,
        isDive: false,
        riposteAtk: false,

        inputBuffer: null,

        selectedAssist: "lingguang",
        assistAvailable: true,
        tishenActive: false,
        scarfNodes: [],
        parryCooldown: 0
      };

      const Boss = {
        artId: 1,
        stageId: 1,
        x: 1680,
        y: Config.groundY,
        vx: 0,
        vy: 0,
        w: 100,
        h: 162,
        facing: -1,

        hp: 2200,
        maxHp: 2200,
        posture: 0,
        maxPosture: 100,
        postureDecayDelay: 0,
        deathblows: 2,

        state: "idle",
        moveType: "slash1",
        isPerilous: false,
        perilType: null,
        stateTimer: 0,
        stateDur: 0,
        hitRegistered: false,
        comboChain: [],
        feintTriggered: false,
        feintPauseTimer: 0,
        teleportExecuted: false,
        comboHitsLeft: 0,
        comboHitTimer: 0,
        aiCooldown: 0.6,
        flashFrames: 0,
        ultCd: 12,
        hitReactT: 0,
        hitReactDur: 0.14,
        hitReactKind: "hit",
        staggerTimer: 0,
        frozenTimer: 0,
        grabZoneX: 0,
        auraParticles: [],
        hasSummonedClone: false,
        aerialBreak: 0,
        aerialTimer: 0,
        aerialShotTimer: 0,
        groundedTimer: 0,
        stance: "A",
        stanceCount: 0,
        rage: 0,
        lastHp: 0,
        landedHit: false,
        leapStartX: 0,
        leapLandX: 0
      };

      function initScenery() {
        Game.inkBambooLeaves = [];
        for (let i = 0; i < 55; i++) {
          Game.inkBambooLeaves.push({
            x: Math.random() * Config.worldWidth,
            y: Math.random() * Config.groundY,
            vx: -35 - Math.random() * 45,
            vy: 20 + Math.random() * 30,
            angle: Math.random() * Math.PI,
            vAngle: -0.8 + Math.random() * 1.6,
            len: 12 + Math.random() * 10
          });
        }
      }

      function initScarf() {
        Player.scarfNodes = [];
        for (let i = 0; i < 7; i++) {
          Player.scarfNodes.push({ x: Player.x - i * 8, y: Player.y - 70 });
        }
      }

      function hapticBuzz(p) {
        if (!Config.hapticLevel) return;
        try {
          if (!navigator.vibrate) return;
          const k = Config.hapticLevel === 1 ? 0.6 : 1;
          navigator.vibrate(Array.isArray(p) ? p.map(x => Math.max(1, Math.round(x * k))) : Math.max(1, Math.round(p * k)));
        } catch (e) { }
      }

      /* v0.8.8 定格改毫秒制：只凍結 Boss 與主角，粒子、鏡頭、輸入緩衝照跑；上限 120ms */
      function triggerHitstopMs(ms) {
        const was = Game.hitstopT || 0;
        Game.hitstopT = Math.max(was, Math.min(120, ms) * Tune.v("hsMul") / 1000); /* v0.8.239 倍率套在上限之後，120ms 的重擊也會被放大 */
        Game.hsMax = was > 0 ? Math.max(Game.hsMax || 0, Game.hitstopT) : Game.hitstopT; /* 微震收斂用的起始長度 */
      }
      /* v0.8.237 頓幀微震（參考櫻井政博〈8 種頓幀規格〉）：只動畫面不動判定；受擊方大（7px）、出手方小（2px），
         地面只橫震、空中加縱震，幅度隨剩餘頓幀時間收斂。受擊方＝剛被打的主角（hurtInv 剛設）否則是 Boss（被砍、被彈刀）。 */
      const HS_AMP = { victim: 7, attacker: 2 };
      /* v0.8.239 命中深色層（櫻井式：只靠加亮的特效在亮背景會糊，要混暗色）：重擊／完美招架時在發光特效底下墊一圈擴散的淡墨環。
         程式繪製的暫代品，正式版改生圖（prompts/common/ink_impact）。 */
      function inkBurst(x, y, r, dur, row) { /* v0.8.240 生圖 ink2（0 命中墨環、1 重擊墨爆、2 衝刺墨煙、3 地面墨裂）到了就用圖，沒載到才用程式墨環 */
        if (fxReady("ink2")) { spawnFx("ink2", row || 0, x, y, { w: r * 2, dur: Math.max(0.3, (dur || 0.32) * 1.3), add: false, alpha: 0.7, back: true }); return; }
        (Game.inks || (Game.inks = [])).push({ x, y, r, t0: performance.now(), dur: (dur || 0.32) * 1000 }); if (Game.inks.length > 8) Game.inks.shift();
      }
      /* v0.8.242 重擊三段命中（SAKURAI C2）：生圖 heavyhit（0 閃光、1 衝擊波、2 碎屑、3 重劍砸地），三段同時生成、時長遞增
         ＝閃光先蓋住、退去後露出擴散的衝擊波，最後碎屑飛散。dir＝力道方向（圖朝右）；s＝大小倍率。沒圖回傳 false 讓呼叫端用舊特效。 */
      function heavyHitFx(x, y, dir, s) {
        const k = s || 1, f = dir < 0 ? -1 : 1;
        if (Tune.v("gifFx") && fxReady("heavyhitgif")) { spawnFx("heavyhitgif", 0, x + f * 30 * k, y, { seq: true, w: 380 * k, dur: 0.5, facing: f }); return true; } /* v0.8.243 GIF 轉的 16 格連續版 */
        if (!fxReady("heavyhit")) return false;
        spawnFx("heavyhit", 0, x, y, { w: 270 * k, dur: 0.18, facing: f });
        spawnFx("heavyhit", 1, x + f * 24 * k, y, { w: 300 * k, dur: 0.3, facing: f, alpha: 0.9 });
        spawnFx("heavyhit", 2, x + f * 40 * k, y, { w: 330 * k, dur: 0.46, facing: f, alpha: 0.95 });
        return true;
      }
      function drawInks() {
        const L = Game.inks; if (!L || !L.length) return; const now = performance.now();
        for (let i = L.length - 1; i >= 0; i--) {
          const k = L[i], p = (now - k.t0) / k.dur; if (p >= 1) { L.splice(i, 1); continue; }
          const e = 1 - (1 - p) * (1 - p), R = k.r * (0.55 + 0.6 * e), a = 0.42 * (1 - p);
          const g = ctx.createRadialGradient(k.x, k.y, R * 0.45, k.x, k.y, R);
          g.addColorStop(0, "rgba(18, 22, 38, 0)"); g.addColorStop(0.7, `rgba(18, 22, 38, ${a})`); g.addColorStop(1, "rgba(18, 22, 38, 0)");
          ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(k.x, k.y, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
      /* v0.8.238 投射物偏心晃動（櫻井式〈重心をズラす〉）：6 格（0.1 秒）一循環的上下左右微偏＋小角度擺動，直線飛行不再死板；seed 讓每個物件不同步 */
      const WOB_P = [[1.6, -1], [2, 0.6], [0.4, 1.8], [-1.6, 1], [-2, -0.6], [-0.4, -1.8]];
      function wobble(seed, amp) { const i = (Math.floor(performance.now() / 16.7) + (seed | 0)) % 6, p = WOB_P[i], k = amp == null ? 1 : amp; return { x: p[0] * k, y: p[1] * k, r: p[1] * 0.012 * k }; }
      function hsShake(who) {
        if (!(Game.hitstopT > 0) || !(Game.hsMax > 0) || (who === "boss" && Boss._ilDraw)) return { x: 0, y: 0 };
        const victim = Player.hurtInv > 0.5 ? "player" : "boss";
        const amp = (who === victim ? Tune.v("hsVictim") : Tune.v("hsAttacker")) * Math.min(1, Game.hitstopT / Game.hsMax);
        const ph = Math.floor(performance.now() / 30) % 2 ? 1 : -1, ent = who === "player" ? Player : Boss;
        const air = ent.y < Config.groundY - 6;
        return { x: ph * amp, y: air ? -ph * amp * 0.6 : 0 };
      }
      function triggerHitstop(frames) { triggerHitstopMs(frames * 1000 / 60); }
      function hitstopByDmg(dmg) { return Math.max(50, Math.min(100, 40 + dmg * 0.5)); }

      /* v0.8.8 Trauma 震屏：offset = 最大偏移 × trauma² × 平滑噪聲；每次受擊加 0.3～0.6，每秒衰減 1 */
      function _nh(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
      function noise1(x) {
        const i = Math.floor(x), f = x - i;
        const u = f * f * f * (f * (f * 6 - 15) + 10);
        const a = (_nh(i) * 2 - 1) * f, b = (_nh(i + 1) * 2 - 1) * (f - 1);
        return (a + (b - a) * u) * 2;
      }
      function addTrauma(v) { const c = Game.camera; c.trauma = Math.min(1, (c.trauma || 0) + v * Tune.v("shakeMul")); }
      function triggerShake(dx, dy, amp, dur) {
        addTrauma(Math.max(0.25, Math.min(0.65, 0.3 + (amp - 11) * 0.013)));
      }

      function emitDust(x, y, dir, n, power) {
        if (typeof Stage1GL !== "undefined") Stage1GL.onDust(x, y, dir, n, power);
        if (fxReady("scene")) { /* v0.8.124 灰塵改用 scene 列 3 的煙團（4 種外形隨機，往上飄散淡出） */
          for (let i = 0; i < n; i++) spawnFx("scene", 3, x + (Math.random() - 0.5) * 14, y + 2, { anchor: "b", w: (38 + Math.random() * 30) * Math.max(0.7, power), col: Math.floor(Math.random() * 4), dur: 0.45 + Math.random() * 0.25, grow: 0.7, add: false, alpha: 0.7, back: true,
            vx: dir * (40 + Math.random() * 110) * power + (Math.random() - 0.5) * 50, vy: -(12 + Math.random() * 50) * power });
          return;
        }
        for (let i = 0; i < n; i++) {
          Game.hitFx.push({
            type: "dust", x: x + (Math.random() - 0.5) * 14, y: y - 2,
            vx: dir * (30 + Math.random() * 90) * power + (Math.random() - 0.5) * 40,
            vy: -(10 + Math.random() * 55) * power,
            life: 0.35 + Math.random() * 0.25, maxLife: 0.6,
            size: 5 + Math.random() * 6 * power
          });
        }
      }

      /* M2 回饋表 FEEL：每種事件的定格（毫秒）、震屏（舊 amp 刻度）、震動（毫秒或節奏陣列）、閃白（60Hz 幀）集中在這裡調。
         數字照搬 v0.8.37（手感不變）；FEEL_K 是全域倍率，一鍵整體加重／減輕。之後的事件逐步搬進來。 */
      const FEEL_K = { stop: 1, shake: 1, buzz: 1 };
      const FEEL = {
        hit:   { stop: 0,   shake: 0,  buzz: 18,           flash: 4 },
        heavy: { stop: 133, shake: 18, buzz: [30, 20, 35], flash: 5 },
        block: { stop: 0,   shake: 0,  buzz: 10,           flash: 2 },
        parry: { stop: -1,  shake: 32, buzz: [25, 30, 45], flash: 2, flashP: 2 } /* stop -1＝用 Config.parryHitstopFrames×0.85 */
      };
      function feel(name, dir) {
        const f = FEEL[name]; if (!f) return;
        const st = f.stop < 0 ? Config.parryHitstopFrames * 1000 / 60 * 0.85 : f.stop;
        if (st > 0) triggerHitstopMs(st * FEEL_K.stop);
        if (f.shake > 0) triggerShake(dir || 0, -0.2, 11 + (f.shake - 11) * FEEL_K.shake, 0.3);
        if (f.buzz) hapticBuzz(Array.isArray(f.buzz) ? f.buzz.map((x) => x * FEEL_K.buzz) : f.buzz * FEEL_K.buzz);
        if (f.flash) Boss.flashFrames = Math.max(Boss.flashFrames, f.flash);
        if (f.flashP) Player.flashFrames = Math.max(Player.flashFrames, f.flashP);
      }

      /* v0.4.11 普攻打擊感：kind = "hit"(受擊) | "heavy"(重擊/第三段) | "block"(敵將格擋) */
      function bossHitFx(kind) {
        const dir = Player.facing;
        const step = Player.comboStep || 1;
        const heavy = kind === "heavy";
        const guard = kind === "block";
        Boss.hitReactKind = kind;
        Boss.hitReactDur = heavy ? 0.2 : guard ? 0.1 : 0.14;
        Boss.hitReactT = Boss.hitReactDur;
        feel(heavy ? "heavy" : guard ? "block" : "hit", dir); /* 定格、震屏、震動、閃白 → 回饋表 FEEL */

        const hx = Boss.x - dir * 22;
        const hy = Boss.y - (Stages[Boss.stageId].sprite ? 150 : 88);
        if (typeof Stage1GL !== "undefined") Stage1GL.onBossHit(hx, hy, kind, dir);
        if (!guard) {
          Game.comboCount++;
          Game.comboTimer = 2.0;
        }
        const cc = Game.comboCount;
        const baseAng = step === 2 ? -0.6 : 0.6;
        const slashLen = (heavy ? 190 : guard ? 90 : 135) * CHAR_K;
        const tierColor = cc >= 8 ? "#fb923c" : cc >= 5 ? "#fde047" : cc >= 3 ? "#67e8f9" : "#e0f2fe";
        const color = guard ? "#cbd5e1" : heavy ? (cc >= 8 ? "#fb923c" : "#fde047") : tierColor;
        const hitArt = fxReady("spark"); /* v0.8.124 有生圖就不畫程式的斬線與火星 */
        if (!hitArt) Game.hitFx.push({ type: "slash", x: hx, y: hy, dir, ang: baseAng, len: slashLen, life: heavy ? 0.16 : 0.11, maxLife: heavy ? 0.16 : 0.11, w: heavy ? 7 : 4.5, color });
        if (heavy && !hitArt) Game.hitFx.push({ type: "slash", x: hx, y: hy, dir, ang: -baseAng, len: slashLen * 0.85, life: 0.16, maxLife: 0.16, w: 5.5, color });

        if (!(heavy && heavyHitFx(hx, hy, dir, 1)) && fxReady("spark")) spawnFx("spark", guard ? 1 : 0, hx, hy, { w: heavy ? 250 : guard ? 160 : 180, dur: heavy ? 0.28 : 0.22, facing: dir, alpha: 0.85 });
        const n = hitArt ? 0 : heavy ? 12 : guard ? 6 : 8;
        for (let i = 0; i < n; i++) {
          const sp = (heavy ? 520 : 400) * (0.5 + Math.random() * 0.7);
          const a = (Math.random() - 0.5) * 1.5;
          Game.hitFx.push({
            type: "spark", x: hx, y: hy,
            vx: Math.cos(a) * sp * dir, vy: Math.sin(a) * sp - 120,
            life: 0.22 + Math.random() * 0.12, maxLife: 0.34,
            color: guard ? "#fdba74" : "#fef3c7", size: 2.4 + Math.random() * 1.8
          });
        }

        if (heavy) {
          Game.camera.zoom = Math.max(Game.camera.zoom, Game.camera.targetZoom + 0.03);
          Boss.vx = dir * 130;
          Sound.play("slash", 0.55, 0.6);
        }
        if (!guard) Sound.play("block", 0.3, 0.55 + 0.08 * step);
        Sound.play("hit", guard ? 0.3 : 0.55, 0.78 + 0.1 * step + (guard ? 0 : Math.min(0.45, Game.comboCount * 0.035)));
      }

      /* v0.8.124 命中火花／衝擊波圈／灰塵改用生圖（spark／air／scene）：有圖就只畫圖，不再畫程式的圓環與粒子；圖沒載到才退回程式畫 */
      function spawnSparks(x, y, type, dirX = 1) {
        if (typeof Stage1GL !== "undefined") Stage1GL.onSparks(x, y, type, dirX);
        if (fxReady("spark") && fxReady("air")) {
          const f = dirX >= 0 ? 1 : -1;
          if (type === "parry") { spawnFx("spark", 1, x, y, { w: 360, dur: 0.38 }); spawnFx("air", 2, x, y, { w: 280, dur: 0.34 }); }
          else if (type === "mikiri") { spawnFx("spark", 2, x, y, { w: 340, dur: 0.4 }); spawnFx("air", 2, x, y, { w: 200, dur: 0.3, alpha: 0.8 }); }
          else if (type === "execution") { spawnFx("spark", 3, x, y, { w: 560, dur: 0.5 }); spawnFx("spark", 1, x, y, { w: 460, dur: 0.5 }); }
          else if (type === "block") spawnFx("spark", 1, x, y, { w: 170, dur: 0.26, facing: f });
          else spawnFx("spark", 0, x, y, { w: 200, dur: 0.24, facing: f });
          return;
        }
        const isBig = type === "parry" || type === "mikiri" || type === "execution";
        Game.shockwaves.push({
          x, y, r: 6,
          maxR: type === "execution" ? 280 : isBig ? 160 : 75,
          alpha: 1.0,
          color: type === "parry" ? "#fde047" : type === "mikiri" ? "#38bdf8" : "#f87171",
          lineWidth: isBig ? 5 : 2.5,
          starburst: isBig
        });

        const num = type === "execution" ? 50 : isBig ? 30 : 16;
        for (let i = 0; i < num; i++) {
          const angle = (dirX >= 0 ? -Math.PI * 0.35 : -Math.PI * 0.65) + (Math.random() - 0.5) * (isBig ? 2.5 : 1.2);
          const spd = (isBig ? 260 : 160) + Math.random() * 520;
          const colors =
            type === "parry"
              ? ["#fef08a", "#fde047", "#38bdf8", "#ffffff"]
              : type === "mikiri"
              ? ["#38bdf8", "#34d399", "#fef08a", "#ffffff"]
              : ["#fb923c", "#fde047", "#f87171", "#ffffff"];

          Game.particles.push({
            x, y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd - 60,
            size: 2.2 + Math.random() * 3.5,
            life: 0.25 + Math.random() * 0.3,
            maxLife: 0.55,
            color: colors[i % colors.length],
            gravity: 1200
          });
        }
      }

      /* M2 浮字規則（空洞騎士式減法）：傷害數字預設關閉（localStorage qingyun_dmgnum="1" 才顯示）；
         處決時畫面中央已有書法大字，「一劍青雲」系列浮字一律不再疊；同一位置 0.25 秒內不重複堆字 */
      /* v0.8.129 戰鬥浮字（【完美閃避】、連段招架×N、替身、各種提示小字…）全部關閉：使用者覺得看不清楚；要恢復在瀏覽器 localStorage 設 qingyun_floattext=1 */
      const FT_RULE = { text: (() => { try { return localStorage.getItem("qingyun_floattext") === "1"; } catch (e) { return false; } })(), dmg: (() => { try { return localStorage.getItem("qingyun_dmgnum") === "1"; } catch (e) { return false; } })() };
      function spawnFloatingText(x, y, text, color = "#fef08a", scale = 1.0) {
        if (!FT_RULE.text) return;
        text = String(text);
        if (/一劍青雲/.test(text)) return;
        if (!FT_RULE.dmg) { text = text.replace(/\s*[-+]\s*\d+(\.\d+)?%?/g, "").replace(/^\s*\d+\s*$/, "").trim(); if (!text) return; }
        const nowT = performance.now();
        if (Game.floatingTexts.some((f) => f.text === text && Math.abs(f.x - x) < 60 && nowT - (f.t0 || 0) < 250)) return;
        Game.floatingTexts.push({ t0: nowT,
          x, y, vy: -65, text, color, scale, life: 0.95, maxLife: 0.95
        });
      }

      const BATTLE_LOG = [];
      function setTelemetry(txt) {
        const el = document.getElementById("telemetry-ribbon");
        if (el) el.textContent = txt;
        BATTLE_LOG.push(txt);
        if (BATTLE_LOG.length > 60) BATTLE_LOG.shift();
      }
      function hintOnce(key, text) {
        let seen = {};
        try { seen = JSON.parse(localStorage.getItem("qingyun_hints") || "{}") || {}; } catch (e) { }
        if (seen[key]) return;
        seen[key] = 1;
        try { localStorage.setItem("qingyun_hints", JSON.stringify(seen)); } catch (e) { }
        showHintToast(text);
      }
