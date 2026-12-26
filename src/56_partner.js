      /* ===== Stage 6 雙 Boss 同場：同伴引擎（魅月仙子）＋血池 =====
         主 Boss＝化血老祖（兩階段血條）；同伴＝魅月仙子（不死，心神打滿失神）。
         核心改動：
         - 收近魅月可視距離（keep 430）、不無故瞬逃（只在失神起身、詠唱完近身、或靠牆被貼臉時幻渡）。
         - 月華護體主動破盾：打倒魅月失神／完美招架折射飛花或血錐／對老祖蓄力重斬，三路皆可碎盾並觸發漫畫定格＋架勢反噬。
         - 順劈手感：三段普攻、蓄力重斬與空斬可同時掃到魅月與老祖，不互相卡刀。 */
      const PT_FRAME_NAMES = ["01_float1", "02_float2", "03_chant_shield", "04_chant_heal", "05_petal", "06_hurt", "07_stun", "08_ult", "09_free", "10_depart"];
      const PartnerSprites = {};
      function getPartnerSprite(key) {
        if (!key) return null;
        if (PartnerSprites[key]) return PartnerSprites[key];
        const sp = { key, imgs: {}, ready: 0 };
        PT_FRAME_NAMES.forEach(name => {
          const im = new Image();
          im.onload = () => { if (!im._ok) { im._ok = true; sp.ready++; } };
          im.src = "assets/" + key + "/" + name + ".webp";
          sp.imgs[name] = im;
        });
        PartnerSprites[key] = sp;
        return sp;
      }
      function ptDef() { const s = Stages[Boss.stageId]; return s && s.partner; }
      function ptLive() { const p = Game.partner; return !!(p && Game.mode === "battle" && p.state !== "gone" && p.state !== "freed" && p.state !== "depart"); }
      function ptHittable() { const p = Game.partner; return ptLive() && p.alpha > 0.55 && p.state !== "blink"; }
      function partnerInit(stage) {
        Game.partner = null; Game.pools = []; Boss._ptShield = 0; Boss._ptHp = null; Boss._ptPos = null;
        const d = stage.partner; if (!d) return;
        if (d.sprite) getPartnerSprite(d.sprite);
        Game.partner = { x: Math.min(Config.worldWidth - 220, Boss.x + 360), facing: -1, state: "idle", t: 0, cd: d.firstCd || 3.5, kind: null, posture: 0, alpha: 0, blinkCd: 0, shots: 0, seq: 0, healCd: 0, hitT: 0, bob: Math.random() * 6, hitsLeft: 3, snapT: 0, _glDraw: null };
        poolsSet(stage, 1);
      }
      function poolsSet(stage, phase) {
        const L = (stage.pools && stage.pools[phase]) || [];
        Game.pools = L.map(p => ({ x: p[0], w: p[1], t: 0, tick: 0 }));
        Game._poolPhase = phase;
      }
      function spawnBloodPool(x, w, dur) {
        const cx = Math.max(160, Math.min(Config.worldWidth - 160, x));
        Game.pools = Game.pools || [];
        Game.pools.push({ x: cx, w: w || 280, t: 0, dur: dur || 3.0, tick: 0.2 });
        while (Game.pools.length > 2) Game.pools.shift();
      }
      function ptFarX() { /* 魅月想站的位置：盡量留在鏡頭可視範圍內（離主角 keep，隔著老祖） */
        const d = ptDef(), W = Config.worldWidth;
        const cam = Game.camera;
        const camCX = cam ? (cam.x + Config.baseWidth * 0.5) : Player.x;
        let s = Boss.x >= Player.x ? 1 : -1;
        let x = Player.x + s * d.keep;
        if (x > W - 200 || x < 200) { s = -s; x = Player.x + s * d.keep; }
        x = Math.max(camCX - 460, Math.min(camCX + 460, x));
        return Math.max(200, Math.min(W - 200, x));
      }
      function ptBlinkFx(x) {
        if (fxReady("meiyuefx")) spawnFx("meiyuefx", 3, x, Config.groundY - 125, { w: 290, dur: 0.45, alpha: 0.92 });
      }
      function partnerShatterShield(label, wx, wy) {
        if (!(Boss._ptShield > 0)) return false;
        const bx = wx != null ? wx : Boss.x, by = wy != null ? wy : (Boss.y - 120);
        Boss._ptShield = 0; Boss._ptHp = null; Boss._ptPos = null;
        if (fxReady("meiyuefx")) spawnFx("meiyuefx", 1, bx, by, { col: 3, nf: 1, c0: 3, w: 380, dur: 0.48, alpha: 0.96 });
        if (fxReady("spark")) spawnFx("spark", 3, bx, by, { w: 360, dur: 0.45 });
        spawnFloatingText(bx, Boss.y - 185, label || "〔月華護體・碎〕", "#a5f3fc", 1.32);
        damageBossPosture(18, null, Boss.maxPosture * 0.85, false, true);
        Sound.play("mikiri", 0.95, 1.15); triggerHitstopMs(85); addTrauma(0.35);
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
          Stage1GL.onMirrorShatter(bx, by, true);
          Stage1GL.onArmorBreak(bx, by + 5, Player.facing);
        }
        return true;
      }
      function ptInterrupt(text) {
        const p = Game.partner;
        if (p.state === "chant" || p.state === "petal") {
          p.state = "flinch"; p.t = 0.8; p.cd = ptDef().cdAfterBreak || 3.0; p.kind = null;
          spawnFloatingText(p.x, Config.groundY - 210, text || "〔打斷詠唱〕", "#fde047", 1.25);
          Sound.play("parry", 0.8, 1.5);
          return true;
        }
        return false;
      }
      function ptAddPosture(n) {
        const p = Game.partner, d = ptDef();
        if (p.state === "stun") return;
        p.posture = Math.min(d.maxPosture, p.posture + n); p.hitT = 0.16;
        if (p.state === "ultchant") p.hitsLeft = Math.max(0, Math.ceil((d.maxPosture - p.posture) / 50));
        if (p.posture >= d.maxPosture) {
          p.state = "stun"; p.t = Config.bossPhase === 2 ? d.stunP2 : d.stun; p.kind = null; p.hitsLeft = 0; p.snapT = 0.55;
          partnerShatterShield("〔月華護體・碎〕");
          spawnFloatingText(p.x, Config.groundY - 235, "〔血線暫斷・心神失守〕", "#f9a8d4", 1.35);
          Sound.play("mikiri", 0.9, 1.2); triggerHitstopMs(80); addTrauma(0.3);
          if (fxReady("spark")) spawnFx("spark", 3, p.x, Config.groundY - 120, { w: 340, dur: 0.5 });
        }
      }
      function ptUltSnapHit(hits, label) {
        const p = Game.partner, d = ptDef();
        if (!p || !d || p.state !== "ultchant") return false;
        const amt = (hits || 1) * 50;
        p.posture = Math.min(d.maxPosture, p.posture + amt); p.hitT = 0.22; p.snapT = 0.45;
        p.hitsLeft = Math.max(0, Math.ceil((d.maxPosture - p.posture) / 50));
        spawnFloatingText(p.x, Config.groundY - 245, label || "〔彈反斷線！〕", "#fde047", 1.32);
        spawnSparks(p.x, Config.groundY - 135, "parry", Player.facing);
        if (fxReady("spark")) spawnFx("spark", 3, p.x, Config.groundY - 135, { w: 300, dur: 0.38 });
        if (p.posture >= d.maxPosture) {
          p.state = "stun"; p.t = Config.bossPhase === 2 ? d.stunP2 : d.stun; p.kind = null; p.hitsLeft = 0; p.snapT = 0.75;
          partnerShatterShield("〔月華護體・碎〕");
          Sound.play("mikiri", 1.0, 1.15); triggerHitstopMs(90); addTrauma(0.38);
        } else {
          Sound.play("parry", 0.95, 1.35); triggerHitstopMs(65); addTrauma(0.22);
        }
        return true;
      }
      /* 主角攻擊判定：重斬／三段／空斬可順劈（回傳 false 讓老祖同時吃刀）；單段輕斬優先打詠唱中魅月 */
      function partnerTryHit(air) {
        if (!ptHittable() || Player._ptHitReg) return false;
        const p = Game.partner;
        const reach = (air ? (Player.isDive ? 115 : 150) : (Player.isChargedAttack ? 190 : Player.comboStep === 3 ? 175 : 150)) * CHAR_K + 36;
        const dx = p.x - Player.x, d = Math.abs(dx);
        const ok = (air && Player.isDive) ? d <= reach : (dx * Player.facing >= -35 && d <= reach);
        if (!ok) return false;
        const canCleave = !!(air || Player.isChargedAttack || Player.comboStep === 3);
        const bDist = Math.abs(Boss.x - Player.x);
        if (!canCleave && p.state !== "chant" && p.state !== "ultchant" && d >= bDist + 45) return false;
        Player._ptHitReg = true;
        const D = ptDef().hit;
        const k = p.state === "ultchant" ? (Player.isChargedAttack ? 100 : 50) : air ? D.air : Player.isChargedAttack ? D.charged : Player.comboStep === 3 ? D.third : D.normal;
        ptInterrupt();
        ptAddPosture(k);
        spawnSparks(p.x, Config.groundY - 105, "hit", Player.facing);
        if (fxReady("spark")) spawnFx("spark", 0, p.x, Config.groundY - 110, { w: 260, dur: 0.3 });
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) {
          Stage1GL.onBossHit(p.x, Config.groundY - 110, Player.isChargedAttack ? "heavy" : "hit", Player.facing);
        }
        Sound.play("hit", 0.9, 1.25); triggerHitstopMs(45); addTrauma(0.14);
        if (canCleave && !Boss._ultAir) return false; /* 順劈繼續判老祖 */
        return true;
      }
      function partnerAimX(best) { /* aimX 用：詠唱中或距離更近就面向魅月 */
        if (!ptHittable()) return best;
        const p = Game.partner;
        if (p.state === "ultchant" && Math.abs(p.x - Player.x) < 420) return p.x;
        return Math.abs(p.x - Player.x) < Math.abs(best - Player.x) ? p.x : best;
      }
      function partnerReflectHit(sw) { /* 折射的飛花／血錐打回魅月：立即打斷並碎盾 */
        if (!ptHittable()) return false;
        const p = Game.partner;
        if (Math.abs(sw.x - p.x) > 54 || sw.y < Config.groundY - 270 || sw.y > Config.groundY + 8) return false;
        if (sw._ultSnapped) {
          spawnSparks(sw.x, sw.y, "hit", -sw.dir); Sound.play("hit", 0.9, 1.25); triggerHitstopMs(45);
          return true;
        }
        ptInterrupt("〔折射打斷〕");
        partnerShatterShield("〔折射破盾〕");
        ptAddPosture(ptDef().hit.reflect);
        spawnSparks(sw.x, sw.y, "hit", -sw.dir); Sound.play("hit", 1.0, 1.2); triggerHitstopMs(55);
        return true;
      }
      function ptPickCast() {
        const p = Game.partner, d = ptDef();
        const hpR = Boss.hp / Boss.maxHp;
        const order = d.order;
        for (let i = 0; i < order.length; i++) {
          const k = order[(p.seq + i) % order.length];
          if (k === "shield" && Boss._ptShield > 0) continue;
          if (k === "heal" && (hpR > d.heal.below || Boss.hp <= Boss.maxHp * 0.03 || p.healCd > 0)) continue;
          p.seq = (p.seq + i + 1) % order.length;
          return k;
        }
        return "petal";
      }
      function ptStartCast(k) {
        const p = Game.partner, d = ptDef();
        p.kind = k; p.facing = Player.x >= p.x ? 1 : -1;
        if (k === "petal") { p.state = "petal"; p.t = 0; p.shots = 0; Sound.play("peril", 0.45, 1.6); }
        else {
          p.state = "chant"; p.t = 0; p.dur = d[k].chant * (Config.bossPhase === 2 ? d.fastP2 : 1);
          spawnFloatingText(p.x, Config.groundY - 220, k === "shield" ? "魅月：……月華護體……" : "魅月：……回春月露……", k === "shield" ? "#a5f3fc" : "#86efac", 1.15);
          Sound.play("assist", 0.6, k === "shield" ? 1.3 : 1.0);
          hintOnce("pt_chant", "魅月仙子正在詠唱！看淡粉光鏈位置衝過去打斷，或完美招架飛花折射破盾");
        }
      }
      function ptFinishCast() {
        const p = Game.partner, d = ptDef();
        if (p.kind === "shield") {
          Boss._ptShield = d.shield.dur; Boss._ptHp = Boss.hp; Boss._ptPos = Boss.posture;
          spawnFloatingText(Boss.x, Boss.y - 180, "〔月華護體〕蓄力／折射／失神可破", "#a5f3fc", 1.25);
          if (fxReady("meiyuefx")) spawnFx("meiyuefx", 1, Boss.x, Boss.y - 115, { col: 1, nf: 1, c0: 1, w: 360, dur: 0.45 });
          else if (fxReady("spark")) spawnFx("spark", 2, Boss.x, Boss.y - 110, { w: 420, dur: 0.5 });
          Sound.play("block", 0.9, 0.8);
          hintOnce("pt_shield", "老祖有【月華護體】：對老祖蓄力重斬、折射飛花／血錐，或打倒魅月都能瞬間碎盾");
        } else if (p.kind === "heal") {
          const amt = Math.round(Boss.maxHp * d.heal.amt);
          Boss.hp = Math.min(Boss.maxHp, Boss.hp + amt); Boss.lastHp = Boss.hp; Boss._ptHp = Boss.hp; p.healCd = d.heal.cd;
          spawnFloatingText(Boss.x, Boss.y - 180, "〔回春月露〕老祖回血", "#86efac", 1.3);
          if (fxReady("meiyuefx")) spawnFx("meiyuefx", 2, Boss.x, Boss.y - 95, { w: 340, dur: 0.7 });
          else if (fxReady("heal_fx")) spawnFx("heal_fx", 1, Boss.x, Boss.y - 100, { w: 360, dur: 0.6 });
          Sound.play("gourd", 0.8, 1.2);
        }
        const distP = Math.abs(Player.x - p.x);
        if (distP < 240 && p.blinkCd <= 0) {
          p.state = "blink"; p.t = 0; p.blinkCd = d.blinkCd; ptBlinkFx(p.x); Sound.play("mikiri", 0.5, 1.7);
        } else {
          p.state = "idle";
        }
        p.kind = null;
        p.cd = (d.cd[0] + Math.random() * (d.cd[1] - d.cd[0])) * (Config.bossPhase === 2 ? d.fastP2 : 1);
      }
      function ptShoot() {
        const p = Game.partner, d = ptDef().petal;
        const dir = Player.x >= p.x ? 1 : -1; p.facing = dir;
        Game.flyingSwords.push({ x: p.x + dir * 42, y: Config.groundY - 148 + (p.shots % 2) * 38, vx: dir * d.speed, vy: 0, dir, damage: d.damage, reflected: false, life: 3.2, color: "#f9a8d4", trajectory: "linear", kind: "petal", fromPartner: true });
        Sound.play("flysword", 0.7, 1.35 + p.shots * 0.08);
      }
      function partnerUpdate(dt) {
        const p = Game.partner; if (!p || Game.mode !== "battle") return;
        const d = ptDef(), stage = Stages[Boss.stageId];
        Game._poolPhase = Config.bossPhase;
        const live = !Game.dir && Game.introT <= 0 && !DLG.active && !Game.cutsceneActive && Boss.hp > 0 && !Game.bossDeath && !Boss._introHide;
        for (let i = Game.pools.length - 1; i >= 0; i--) {
          const z = Game.pools[i];
          z.t += dt;
          if (z.dur != null && z.t >= z.dur) { Game.pools.splice(i, 1); continue; }
          if (!live || (z.dur != null && z.t >= z.dur - 0.35)) continue;
          if (Math.abs(Player.x - z.x) <= z.w * 0.5 && Player.y >= Config.groundY - 20 && Player.invulnTimer <= 0 && Player.state !== "execution") {
            z.tick -= dt;
            if (z.tick <= 0) { z.tick = 0.3; zoneDamage(stage.poolDps * 0.3, "身陷血池！"); hintOnce("pt_pool", "腳下是血池：站在裡面會持續扣血，用跳或瞬步越過"); }
          } else z.tick = Math.min(z.tick, 0.12);
        }
        /* 護盾：把這一幀老祖掉的氣血／漲的架勢退還 (1 - shieldK) */
        if (Boss._ptShield > 0) {
          Boss._ptShield -= dt;
          const k = 1 - d.shield.k;
          if (Boss._ptHp != null && Boss.hp < Boss._ptHp && Boss.hp > 0 && Boss.state !== "staggered" && Player.state !== "execution") Boss.hp = Math.min(Boss._ptHp, Boss.hp + (Boss._ptHp - Boss.hp) * k);
          if (Boss._ptPos != null && Boss.posture > Boss._ptPos && Boss.state !== "staggered" && !Boss._hpOut) Boss.posture = Boss._ptPos + (Boss.posture - Boss._ptPos) * d.shield.k;
          Boss._ptHp = Boss.hp; Boss._ptPos = Boss.posture;
          if (Boss._ptShield <= 0) spawnFloatingText(Boss.x, Boss.y - 175, "〔月華護體・散〕", "#94a3b8", 1.0);
        }
        if (Boss.hp <= 0 || Game.bossDeath) {
          if (p.state !== "freed" && p.state !== "depart" && p.state !== "gone") {
            p.state = "freed"; p.t = 0; p.snapT = 0.75; p.kind = null; p.posture = 0;
            Boss._ptShield = 0; p.facing = Boss.x >= p.x ? 1 : -1;
            spawnSparks(p.x, Config.groundY - 145, "parry", -p.facing);
            Sound.play("mikiri", 0.75, 1.35);
            spawnFloatingText(p.x, Config.groundY - 220, "……血線斷了……", "#f9a8d4", 1.2);
          }
          if (p.state === "freed") {
            p.t += dt; p.snapT = Math.max(0, (p.snapT || 0) - dt);
            p.alpha = Math.min(1, p.alpha + dt * 3);
            p.facing = Boss.x >= p.x ? 1 : -1;
            if (Game.bossDeath && Game.bossDeath.out) {
              const e = (performance.now() - Game.bossDeath.t0) / 1000;
              if (e >= 0.45) {
                p.state = "depart"; p.t = 0;
                spawnFloatingText(p.x, Config.groundY - 225, "魅月：終於……解脫了……", "#f5d0fe", 1.25);
                if (fxReady("meiyuefx")) spawnFx("meiyuefx", 2, p.x, Config.groundY - 10, { anchor: "b", w: 340, dur: 1.5, alpha: 0.92 });
              }
            }
          } else if (p.state === "depart") {
            p.t += dt; p.bob += dt * 0.6; p.snapT = Math.max(0, (p.snapT || 0) - dt);
            if (p.t > 0.75) p.alpha = Math.max(0, 1 - (p.t - 0.75) / 1.6);
            if (p.alpha <= 0.01) p.state = "gone";
          }
          return;
        }
        if (!live) {
          if (Game.dir && Game.dir.c && Game.dir.c.kind === "bloodmoon") { p.bob += dt; return; }
          if (Boss._introHide || Game.introT > 0 || Game.dir) p.alpha = Math.max(0, p.alpha - dt * 4);
          return;
        }
        p.bob += dt; p.hitT = Math.max(0, p.hitT - dt); p.blinkCd = Math.max(0, p.blinkCd - dt); p.healCd = Math.max(0, p.healCd - dt); p.snapT = Math.max(0, (p.snapT || 0) - dt);
        if (p.state !== "blink") p.alpha = Math.min(1, p.alpha + dt * 3);
        if (p.state !== "stun") p.posture = Math.max(0, p.posture - d.decay * dt);
        const distP = Math.abs(Player.x - p.x);
        const cornered = (p.x < 220 || p.x > Config.worldWidth - 220) && distP < 145;
        if (p.state === "idle") {
          p.facing = Player.x >= p.x ? 1 : -1;
          const tx = ptFarX(), dx = tx - p.x;
          if (Math.abs(dx) > 30) p.x += Math.sign(dx) * Math.min(Math.abs(dx), d.speed * dt);
          if (cornered && p.blinkCd <= 0) { p.state = "blink"; p.t = 0; p.blinkCd = d.blinkCd; ptBlinkFx(p.x); Sound.play("mikiri", 0.5, 1.7); return; }
          if (Boss.state === "staggered" || Player.state === "execution") return;
          p.cd -= dt;
          if (p.cd <= 0) ptStartCast(ptPickCast());
        } else if (p.state === "chant") {
          p.t += dt;
          if (p.t >= p.dur) ptFinishCast();
        } else if (p.state === "petal") {
          p.t += dt;
          const P = d.petal, n = Config.bossPhase === 2 ? P.countP2 : P.count;
          while (p.shots < n && p.t >= P.windup + p.shots * P.gap) { ptShoot(); p.shots++; }
          if (p.t >= P.windup + (n - 1) * P.gap + P.recover) { p.kind = "petal_done"; ptFinishCast(); }
        } else if (p.state === "ultchant") {
          p.t += dt;
          if (p.castFlashT > 0) p.castFlashT = Math.max(0, p.castFlashT - dt);
          p.facing = (p.castFlashT > 0 ? Player.x : Boss.x) >= p.x ? 1 : -1;
        } else if (p.state === "flinch") {
          p.t -= dt; if (p.t <= 0) p.state = "idle";
        } else if (p.state === "stun") {
          p.t -= dt;
          if (p.t <= 0) { p.posture = 0; p.state = "blink"; p.t = 0; p.blinkCd = d.blinkCd; p.cd = 2.0; ptBlinkFx(p.x); }
        } else if (p.state === "blink") {
          p.t += dt;
          if (p.t < 0.28) p.alpha = Math.max(0, 1 - p.t / 0.28);
          else { if (!p._moved) { p._moved = true; p.x = ptFarX(); ptBlinkFx(p.x); } p.alpha = Math.min(1, (p.t - 0.28) / 0.28); }
          if (p.t >= 0.56) { p._moved = false; p.state = "idle"; p.cd = Math.max(p.cd, 0.8); }
        }
        p.x = Math.max(160, Math.min(Config.worldWidth - 160, p.x));
      }
      function ptPickFrame(p) {
        if (p.state === "depart" || p.state === "gone") return "10_depart";
        if (p.state === "freed") return "09_free";
        if (p.state === "stun") return "07_stun";
        if (p.hitT > 0 || p.state === "flinch") return "06_hurt";
        if (p.state === "ultchant") return p.castFlashT > 0 ? "05_petal" : "08_ult";
        if (p.state === "petal") return "05_petal";
        if (p.state === "chant") return p.kind === "heal" ? "04_chant_heal" : "03_chant_shield";
        return Math.floor(p.bob * 1.6) % 2 === 0 ? "01_float1" : "02_float2";
      }
      /* ---- 繪製（WebGL1 啟用時由 Stage1GL 繪製血池、魅月、光鏈與護盾；此處同步 _glDraw 並保留 2D 退回） ---- */
      function drawPools() {
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) return;
        if (Game.mode !== "battle" || !Game.pools || !Game.pools.length) return;
        const G = Config.groundY;
        for (const z of Game.pools) {
          const fadeOut = z.dur ? Math.max(0, Math.min(1, (z.dur - z.t) / 0.55)) : 1;
          const a = Math.min(1, z.t / 0.35) * fadeOut;
          ctx.save(); ctx.globalAlpha = a;
          const g = ctx.createRadialGradient(z.x, G + 6, 10, z.x, G + 6, z.w * 0.55);
          g.addColorStop(0, "rgba(127, 29, 29, 0.92)"); g.addColorStop(0.7, "rgba(153, 27, 27, 0.75)"); g.addColorStop(1, "rgba(153, 27, 27, 0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, G + 6, z.w * 0.55, 26, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(248, 113, 113, 0.9)"; ctx.lineWidth = 2.5; ctx.setLineDash([10, 8]);
          ctx.beginPath(); ctx.moveTo(z.x - z.w * 0.5, G + 2); ctx.lineTo(z.x + z.w * 0.5, G + 2); ctx.stroke(); ctx.setLineDash([]);
          ctx.restore();
        }
      }
      function drawPartner() {
        const p = Game.partner; if (!p || Game.mode !== "battle") return;
        const d = ptDef(); if (!d) return;
        const G = Config.groundY, now = performance.now();
        const fy = p.state === "freed"
          ? G - Math.max(0, 18 * (1 - Math.min(1, (p.t || 0) * 2.5)))
          : (p.state === "depart" || p.state === "gone")
            ? G - Math.min(56, (p.t || 0) * 24)
            : G - 18 - Math.sin(p.bob * 2.2) * 8 + (p.state === "stun" ? 18 : 0);
        const sp = d.sprite ? getPartnerSprite(d.sprite) : null;
        const fk = ptPickFrame(p);
        let img = sp && sp.imgs[fk] && sp.imgs[fk].complete && sp.imgs[fk].naturalWidth ? sp.imgs[fk] : null;
        if (!img && sp && (fk === "09_free" || fk === "10_depart")) {
          const fb = sp.imgs[fk === "10_depart" ? "02_float2" : "01_float1"];
          if (fb && fb.complete && fb.naturalWidth) img = fb;
        }
        p._glDraw = p.alpha > 0.01 ? {
          img, x: p.x, y: fy, facing: p.facing, scale: 0.48, alpha: p.alpha,
          hit: p.hitT > 0, stun: p.state === "stun", state: p.state, kind: p.kind, bob: p.bob, snapT: p.snapT || 0
        } : null;
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) return;
        if (p.alpha <= 0.01) return;
        ctx.save(); ctx.globalAlpha = p.alpha;
        ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.beginPath(); ctx.ellipse(p.x, G + 2, 50, 10, 0, 0, Math.PI * 2); ctx.fill();
        if (Boss.hp > 0 && !Game.bossDeath && !Boss._introHide && p.state !== "stun" && p.state !== "blink" && p.state !== "freed" && p.state !== "depart" && p.state !== "gone") {
          ctx.save(); ctx.lineCap = "round";
          const bA = [[Boss.x + Boss.facing * 62, Boss.y - 198], [Boss.x + Boss.facing * 22, Boss.y - 228], [Boss.x - Boss.facing * 22, Boss.y - 182]];
          const mA = [[p.x - 26, fy - 130], [p.x, fy - 188], [p.x + 28, fy - 138]];
          for (let ti = 0; ti < 3; ti++) {
            const mx = (bA[ti][0] + mA[ti][0]) * 0.5, my = (bA[ti][1] + mA[ti][1]) * 0.5 + 48 + ti * 14;
            ctx.strokeStyle = "rgba(185, 28, 28, 0.45)"; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(bA[ti][0], bA[ti][1]); ctx.quadraticCurveTo(mx, my, mA[ti][0], mA[ti][1]); ctx.stroke();
            ctx.strokeStyle = "rgba(252, 128, 128, 0.85)"; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(bA[ti][0], bA[ti][1]); ctx.quadraticCurveTo(mx, my, mA[ti][0], mA[ti][1]); ctx.stroke();
          }
          ctx.restore();
        }
        if (p.state === "chant" || p.state === "ultchant") {
          const col = p.kind === "shield" ? "165, 243, 252" : "134, 239, 172", pr = Math.min(1, p.t / Math.max(0.1, p.dur));
          ctx.strokeStyle = `rgba(${col}, ${0.42 + 0.3 * Math.sin(now / 90)})`; ctx.lineWidth = 3 + pr * 5;
          ctx.beginPath(); ctx.moveTo(p.x, fy - 138); ctx.quadraticCurveTo((p.x + Boss.x) / 2, fy - 350, Boss.x, Boss.y - 165); ctx.stroke();
        }
        if (img) {
          ctx.save();
          if (p.hitT > 0) ctx.filter = "brightness(2.3)";
          ctx.translate(p.x, fy);
          ctx.scale(p.facing > 0 ? 0.48 : -0.48, 0.48);
          ctx.drawImage(img, -450, -535);
          ctx.filter = "none";
          ctx.restore();
        } else {
          ctx.fillStyle = p.hitT > 0 ? "#ffffff" : "#f5d0fe";
          ctx.fillRect(p.x - 24, fy - 175, 48, 175);
        }
        ctx.restore();
      }
      function drawPartnerTop() { /* 2D 退回版護盾與畫面外提示；WebGL1 由 Stage1GL.draw2DOverlays 繪製 */
        if (typeof Stage1GL !== "undefined" && Stage1GL.isActive()) return;
        const p = Game.partner; if (!p || Game.mode !== "battle") return;
        const now = performance.now();
        if (Boss._ptShield > 0 && Boss.hp > 0) {
          const d = ptDef(), a = Math.min(1, Boss._ptShield / 1.2) * (0.55 + 0.2 * Math.sin(now / 120));
          ctx.save(); ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = `rgba(165, 243, 252, ${a})`; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.ellipse(Boss.x, Boss.y - 165, 145, 195, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          ctx.save(); ctx.fillStyle = "rgba(15,23,42,0.75)"; ctx.fillRect(Boss.x - 60, Boss.y - 368, 120, 6);
          ctx.fillStyle = "#67e8f9"; ctx.fillRect(Boss.x - 60, Boss.y - 368, 120 * Math.max(0, Boss._ptShield / d.shield.dur), 6); ctx.restore();
        }
      }
