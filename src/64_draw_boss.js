          /* v0.7.1 Boss 精靈資料化：Stages[n].sprite = "boss1" 即讀 assets/boss1/（16 格標準 + walk_01..12 + 17~19 倒地）。
             沒有 sprite 的關卡退回程式繪製。可用 Stages[n].spriteScale / spriteStride 覆寫。 */
          const BOSS_FRAME_NAMES = [
            "01_idle1", "02_idle2", "03_walk1", "04_walk2",
            "05_walk3", "06_walk4", "07_windup", "08_windup_thrust",
            "09_slash", "10_slash_rec", "11_thrust", "12_thrust_rec",
            "13_sweep", "14_cast", "15_hurt", "16_stagger"
          ];
          const BossSprites = {};
          let _opCvs = null, _opCtx = null;
          function _opScan(img) {
            const w = Math.max(1, Math.round((img.naturalWidth || 900) * 0.25));
            const h = Math.max(1, Math.round((img.naturalHeight || 600) * 0.25));
            if (!_opCvs) { _opCvs = document.createElement("canvas"); _opCtx = _opCvs.getContext("2d", { willReadFrequently: true }); }
            if (_opCvs.width !== w) _opCvs.width = w;
            if (_opCvs.height !== h) _opCvs.height = h;
            _opCtx.clearRect(0, 0, w, h);
            _opCtx.drawImage(img, 0, 0, w, h);
            return { d: _opCtx.getImageData(0, 0, w, h).data, w, h, sy: (img.naturalHeight || 600) / h };
          }
          /* v0.8.84 圖上最上緣的不透明列（快取在圖上）：危字放在頭頂用 */
          function opaqueTop(img) {
            if (img._opTop != null) return img._opTop;
            let top = 0;
            try {
              const { d, w, h, sy } = _opScan(img);
              outer: for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) { top = Math.round(y * sy); break outer; }
            } catch (e) { top = 0; }
            img._opTop = top;
            return top;
          }
          function opaqueH(img) {
            if (img._opH != null) return img._opH;
            let val = 0;
            try {
              const { d, w, h, sy } = _opScan(img);
              let top = -1, bot = -1;
              for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) { if (d[(y * w + x) * 4 + 3] > 40) { if (top < 0) top = y; bot = y; break; } }
              }
              val = top < 0 ? 0 : Math.round((bot - top + 1) * sy);
            } catch (e) { val = 0; }
            img._opH = val;
            return val;
          }
          /* v0.8.189 各 sprite 的影片抽幀格數：walk＝走路格數（預設 12）、idle＝站立循環格數（無則沿用 01／02 兩格）、normOne＝走路格已直接對齊 01_idle1 尺寸，不再用高度比校正 */
          const SPRITE_ANIM = { boss1: { idle: 34 }, boss2: { idle: 24 }, boss3: { idle: 38, walk: 12, normOne: true }, boss3b: { idle: 34 }, boss5: { walk: 12, normOne: true }, boss5b: { walk: 24, idle: 34, normOne: true }, boss4s: { idle: 34 }, boss6: { walk: 0, normOne: true }, boss7a: { walk: 0, normOne: true }, boss8a: { walk: 0, normOne: true }, boss8b: { walk: 0, normOne: true }, boss8c: { walk: 0, normOne: true } }; /* v0.8.261 第 4 關三階段古靈站立呼吸（影片 4 秒、第 4 格起週期 68 幀、每 2 幀取 1） */ /* v0.8.194 站立循環改「只往前播」：影片中找首尾最接近的一段（第1關 68 幀、小狼 56 幀＋接縫交叉淡化、大狼 67 幀），每 2 幀取 1，12 格/秒 */
          function getWalkNorm(SP) {
            if (SP.walkNorm) return SP.walkNorm;
            let k = 1;
            try {
              const idleH = opaqueH(SP.imgs["01_idle1"]);
              let sum = 0; SP.walk.forEach(im => { sum += opaqueH(im); });
              const mean = sum / SP.walk.length;
              if (idleH > 0 && mean > 0) k = Math.max(0.9, Math.min(1.3, idleH / mean));
            } catch (e) { k = 1; }
            SP.walkNorm = k;
            return k;
          }
          function getBossSprite(key, extras) {
            if (!key) return null;
            if (BossSprites[key]) {
              const sp0 = BossSprites[key];
              (extras || []).forEach(n => { if (!sp0.imgs[n]) { const im = new Image(); im.src = "assets/" + key + "/" + n + ".webp"; sp0.imgs[n] = im; } });
              return sp0;
            }
            const dir = "assets/" + key + "/";
            const sp = { key, imgs: {}, ready: 0, walk: [], walkReady: 0, phase: 0, lastX: null,
              death: { kneel: { ok: false, img: new Image() }, fall: { ok: false, img: new Image() }, lie: { ok: false, img: new Image() } } };
            BOSS_FRAME_NAMES.forEach(name => {
              const img = new Image(); let rn = 0;
              img.onload = () => { if (!img._ok) { img._ok = true; sp.ready++; } };
              /* v0.8.156 重試改由 IMGQ 統一處理 */
              img.src = dir + name + ".webp";
              sp.imgs[name] = img;
            });
            [["kneel", "17_kneel"], ["fall", "18_fall"], ["lie", "19_lie"]].forEach(([k, f]) => {
              const d = sp.death[k];
              d.img.onload = () => { d.ok = true; };
              d.img.src = dir + f + ".webp";
            });
            const AN = SPRITE_ANIM[key] || {}; sp.walkN = AN.walk != null ? AN.walk : 12; sp.idleN = AN.idle || 0; sp.idle = []; sp.idleReady = 0; if (AN.normOne) sp.walkNorm = 1; /* v0.8.189 影片抽幀的站立循環／走路格數可依 sprite 指定 */
            for (let i = 1; i <= sp.idleN; i++) {
              const img = new Image();
              img.onload = () => { sp.idleReady++; };
              img.src = dir + "idle_" + String(i).padStart(2, "0") + ".webp";
              sp.idle.push(img);
            }
            for (let i = 1; i <= sp.walkN; i++) {
              const img = new Image();
              img.onload = () => { sp.walkReady++; };
              img.src = dir + "walk_" + String(i).padStart(2, "0") + ".webp";
              sp.walk.push(img);
            }
            (extras || []).forEach(n => { const im = new Image(); im.src = dir + n + ".webp"; sp.imgs[n] = im; });
            BossSprites[key] = sp;
            return sp;
          }

      /* v0.8.200 敵人刀光版（空洞騎士式，與主角同為預設）：出招期間換格交叉淡化 70ms；進入出手（windup→active）留 3 道淡紅剪影殘影、出手中換格留 2 道 */
      const BOSS_XF = { img: null, prev: null, t: 0, st: null };
      /* v0.8.244 大招的「出手格」：換到這些格時跟一般招式一樣留 3 道剪影殘影 */
      const ULT_SMEAR = new Set(["63_u_stab", "65_u_cross", "65_u_launch", "us1_strike1", "us2_strike2", "us3_strike3", "us4_strike4", "us6_back", "us7_dive", "us8_land", "77_ua_x", "hs3_hit", "qj1_dash", "qj5_cleave", "25_thunder_strike", "26_shield_charge", "21_combo2", "22_shield_bash"]);
                function drawBossEntity() {
        if (Boss._introHide) { Boss._glDraw = null; return; } /* v0.8.112 從天而降登場前，Boss 不先站在右邊 */
        if (Boss._pp && Game.mode === "battle") { if (!(typeof Stage1GL !== "undefined" && Stage1GL.isActive())) drawPartsFront(); if (Boss._pp.phase !== 2 || !Stages[Boss.stageId].sprite) return; } /* v0.8.83 部位 Boss；v0.8.90 二階段有人形 sprite 照一般 Boss 畫 */
        if (typeof xwOn === "function" && xwOn()) { Boss._glDraw = null; return; }
        ctx.save();
        const bx = Boss.x - Boss.w * 0.5;
        const by = Boss.y - Boss.h;

        // Ground shadow（有 sprite 的 Boss 在下面改畫輪廓投影；沒有的畫橢圓）
        const bossEllipse = () => {
          ctx.fillStyle = `rgba(0, 0, 0, ${0.55 * ((Game.dir && Game.dir.c.kind === "drop") ? Math.max(0, Math.min(1, (Boss.y + 200) / (Config.groundY + 200))) : 1)})`;
          ctx.beginPath();
          ctx.ellipse(Boss.x, Config.groundY + 3, Boss.w * 0.65, 9, 0, 0, Math.PI * 2);
          ctx.fill();
        };

        // Phase 2 Flaming Aura Particles
        for (const ap of (Boss._ilDraw ? [] : Boss.auraParticles)) {
          ctx.fillStyle = Boss.artId >= 11 ? "rgba(245, 158, 11, 0.6)" : Boss.artId >= 6 ? "rgba(168, 85, 247, 0.55)" : "rgba(239, 68, 68, 0.55)";
          ctx.beginPath();
          ctx.arc(ap.x, ap.y, ap.size, 0, Math.PI * 2);
          ctx.fill();
        }

        const stage = Stages[Boss.stageId];
        const bodyType = stage.bodyType || "human";
        const moveData = stage.moves[Boss.moveType];
        const anim = moveData ? (moveData.anim || "slash") : "slash";
        const isAction = Boss.state === "windup" || Boss.state === "active";
        const actionP = isAction ? (1 - Boss.stateTimer / (Boss.stateDur || 1)) : 0;
        const stnD = stanceOf(stage);
        const morph = Boss._morph;
        const SP = morph ? getBossSprite(morph.sprite, morph.extras) : getBossSprite(stnD ? stnD.sprite : stage.sprite);
        const useBossSprite = !!(SP && SP.ready === 16);
        if (!useBossSprite && !(stage.mirror && MC_READY === 16)) bossEllipse();
        
        // C5: 前搖動作後傾 (狼王改為下壓蹲伏，其餘保持旋轉後傾)
        ctx.save();
        let leanAngle = 0;
        let crouchY = 0;
        let windupP = 0;
        let globalA = 1.0;
        if (Boss.state === "windup") {
            windupP = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
        } else if (Boss.state === "active") {
            const ap = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
            if (ap < 0.15) windupP = 1 - ap / 0.15;
        }

        if (bodyType === "beast") {
            crouchY = windupP * 25; // 身體下壓
        } else if (anim === "thrust") {
            crouchY = windupP * 12;
            leanAngle = Boss.facing * windupP * 0.2; // 身體前傾壓低
        } else {
            leanAngle = -Boss.facing * windupP * 0.25;
        }

        if (useBossSprite || (stage.mirror && MC_READY === 16)) {
            leanAngle = 0;
            crouchY = 0;
        }

        if (anim === "vanish") {
            if (Boss.state === "windup") globalA = Math.max(0, 1 - windupP * 1.5);
            else if (Boss.state === "active") globalA = 1.0;
            
            if (Boss.artId === 8) {
                ctx.fillStyle = "#f472b6";
                let scatter = 0;
                if (Boss.state === "windup") scatter = windupP * 80;
                else if (Boss.state === "active") scatter = Math.max(0, 80 - (1 - actionP) * 160);
                if (scatter > 0) {
                    for(let i=0; i<12; i++) {
                        ctx.beginPath();
                        ctx.arc(Boss.x + Math.cos(i)*scatter, Boss.y - 60 + Math.sin(i)*scatter, 4, 0, Math.PI*2);
                        ctx.fill();
                    }
                }
            } else if (Boss.artId === 13) {
                if (Boss.state === "windup" && windupP > 0) {
                    ctx.save();
                    ctx.strokeStyle = "#c084fc";
                    ctx.lineWidth = 2;
                    ctx.globalAlpha = windupP;
                    ctx.beginPath();
                    ctx.moveTo(Boss.x - 20, Boss.y - 100);
                    ctx.lineTo(Boss.x + 10, Boss.y - 70);
                    ctx.lineTo(Boss.x - 15, Boss.y - 40);
                    ctx.lineTo(Boss.x + 20, Boss.y - 10);
                    ctx.stroke();
                    ctx.restore();
                }
            }
        }
        ctx.globalAlpha = globalA;

        const hsB = hsShake("boss"); ctx.translate(hsB.x, hsB.y); /* v0.8.237 頓幀微震 */
        ctx.translate(Boss.x, Boss.y + crouchY);
        ctx.rotate(leanAngle);
        ctx.translate(-Boss.x, -(Boss.y + crouchY));

        const isFlashing = Boss.flashFrames > 0;
        let bodyColor = "#991b1b";
        let strokeColor = "#f87171";

        if (isFlashing) {
          bodyColor = "#ffffff";
          strokeColor = "#ffffff";
          ctx.shadowColor = "#ffffff";
          ctx.shadowBlur = 22;
        } else if (Boss.state === "frozen") {
          bodyColor = "#1e3a8a";
          strokeColor = "#60a5fa";
          ctx.shadowColor = "#60a5fa";
          ctx.shadowBlur = 18;
        } else if (Boss.state === "staggered") {
          bodyColor = "#7f1d1d";
          strokeColor = "#fde047";
          ctx.shadowColor = "#ef4444";
          ctx.shadowBlur = 20;
        } else {
          // Volume-based & archetype-based palette
          if (Boss.artId <= 5) {
            bodyColor = Config.bossPhase === 2 ? "#7f1d1d" : "#991b1b";
            strokeColor = Config.bossPhase === 2 ? "#fca5a5" : "#f87171";
          } else if (Boss.artId <= 10) {
            bodyColor = Config.bossPhase === 2 ? "#581c87" : "#4a044e";
            strokeColor = Config.bossPhase === 2 ? "#d8b4fe" : "#c084fc";
          } else {
            bodyColor = Config.bossPhase === 2 ? "#78350f" : "#451a03";
            strokeColor = Config.bossPhase === 2 ? "#fef08a" : "#f59e0b";
          }
          ctx.shadowColor = strokeColor;
          ctx.shadowBlur = Config.bossPhase === 2 ? 18 : 12;
        }

        if (stage.mirror && !(morph && useBossSprite) && MC_READY === 16) {
          const s1GL = typeof Stage1GL !== "undefined" && Stage1GL.isActive();
          const hasMc = (n) => { const im = MC_IMGS[n]; return !!(im && im.complete && im.naturalWidth); };
          const pickMc = (n, fb) => hasMc(n) ? n : fb;
          let f = "01_idle1", img = null;
          const mt = Boss.moveType, st = Boss.state;
          const heavyLike = (mt === "heavy" || mt === "grab_peril");
          if (Boss._cineImg && hasMc(Boss._cineImg)) {
            f = Boss._cineImg;
          } else if (Boss._ult && Boss._ultFrame && hasMc(Boss._ultFrame)) {
            f = Boss._ultFrame;
          } else if (st === "hurt" || st === "staggered" || st === "frozen") {
            f = st === "staggered" ? pickMc("37_hurt_b", "16_hurt") : pickMc("36_hurt_a", "16_hurt");
          } else if (st === "windup" || st === "active" || (st === "recover" && Boss.moveType)) {
            if (mt === "counter_stance") f = st === "windup" ? pickMc("29_parry_a", "13_parry") : pickMc("30_parry_b", "13_parry");
            else if (mt === "heal") f = "15_drink";
            else if (mt === "dash_strike") f = st === "windup" ? pickMc("33_dash_a", "01_idle1") : st === "active" ? pickMc("34_dash_b", "14_dash") : pickMc("27_t_b", "11_thrust");
            else if (mt === "thrust_peril") f = st === "windup" ? pickMc("26_t_a", "12_charge") : st === "active" ? pickMc("27_t_b", "11_thrust") : pickMc("28_t_c", "10_slash2");
            else if (mt === "sweep_peril") f = st === "windup" ? pickMc("20_s1a", "09_slash1") : st === "active" ? pickMc("24_s2b", "10_slash2") : pickMc("25_s2c", "10_slash2");
            else if (mt === "mirror_feint") f = st === "windup" ? pickMc("38_hv_a", "12_charge") : st === "active" ? pickMc("24_s2b", "10_slash2") : pickMc("25_s2c", "10_slash2");
            else if (mt === "wave_triple") f = st === "windup" ? pickMc("20_s1a", "09_slash1") : st === "active" ? pickMc("21_s1b", "09_slash1") : pickMc("22_s1c", "09_slash1");
            else if (heavyLike) f = st === "windup" ? pickMc("38_hv_a", "12_charge") : st === "active" ? pickMc("39_hv_b", "11_thrust") : pickMc("40_hv_c", "10_slash2");
            else if (mt === "predict") f = st === "windup" ? pickMc("34_dash_b", "14_dash") : st === "active" ? pickMc("21_s1b", "09_slash1") : pickMc("22_s1c", "09_slash1");
            else if (mt === "counter_slash") f = st === "windup" ? pickMc("20_s1a", "09_slash1") : st === "active" ? pickMc("21_s1b", "09_slash1") : pickMc("22_s1c", "09_slash1");
            else if (mt === "slash_combo" || mt === "mirror_rush") {
              const alt = (Boss.comboHitsLeft % 2) === 0;
              f = st === "windup" ? (alt ? pickMc("23_s2a", "10_slash2") : pickMc("20_s1a", "09_slash1"))
                : st === "active" ? (alt ? pickMc("24_s2b", "10_slash2") : pickMc("21_s1b", "09_slash1"))
                : (alt ? pickMc("25_s2c", "10_slash2") : pickMc("22_s1c", "09_slash1"));
            } else {
              f = st === "windup" ? pickMc("20_s1a", "09_slash1") : st === "active" ? pickMc("24_s2b", "10_slash2") : pickMc("25_s2c", "10_slash2");
            }
          } else if (st === "approach" || (st === "idle" && Math.abs(Boss.vx) > 40)) {
            let ddx = Boss.mx === undefined ? 0 : Math.abs(Boss.x - Boss.mx); if (ddx > 60) ddx = 0;
            Boss.mph = ((Boss.mph || 0) + ddx / 238) % 1;
            if (MCR_READY === 10) img = MCR_IMGS[Math.floor(Boss.mph * 10) % 10];
            else f = ["03_run1", "04_run2", "05_run3", "06_run4"][Math.floor(performance.now() / 110) % 4];
          } else if (typeof MCI_READY !== "undefined" && MCI_READY === 24 && typeof MCI_IMGS !== "undefined") {
            img = MCI_IMGS[Math.floor(performance.now() / 85) % 24];
          } else {
            f = Math.floor(performance.now() / 600) % 2 === 0 ? "01_idle1" : "02_idle2";
          }
          Boss.mx = Boss.x;
          if (!img) img = MC_IMGS[f] || MC_IMGS["01_idle1"];
          let a = 1, s9Dissolve = 0;
          if (Game.bossDeath && performance.now() >= Game.bossDeath.start) {
            const bd = Game.bossDeath;
            const dKey = pickMc("18_plant", "01_idle1");
            img = MC_IMGS[dKey] || MC_IMGS["01_idle1"];
            f = dKey;
            s9Dissolve = Math.max(0, Math.min(1, (performance.now() - bd.start) / 1700));
            if (bd.out) {
              a = Math.max(0, 1 - (performance.now() - bd.t0) / 1500);
              s9Dissolve = Math.max(s9Dissolve, 1 - a);
            }
          }
          const SM = MC_SCALE * (MC_FRAME_SCALE[f] || 1) * (stage.size || 1);
          const iw = img.naturalWidth || 900, ih = img.naturalHeight || 560;
          if (stage.dashTrail && !Game.bossDeath && (mt === "dash_strike" || mt === "predict" || mt === "counter_slash" || mt === "grab_peril" || mt === "thrust_peril" || mt === "mirror_rush") && st === "active") {
            const nowAi = performance.now();
            if (!Boss._s9AiMs || nowAi - Boss._s9AiMs >= 45) {
              Boss._s9AiMs = nowAi;
              Game.afterimages.push({ x: Boss.x, y: Boss.y, f: Boss.facing, s: SM, spr: img, by: 31, alpha: 0.52, color: "#ef4444" });
              if (Game.afterimages.length > 24) Game.afterimages.shift();
            }
          }
          const hrM = Boss.hitReactT > 0 ? Boss.hitReactT / (Boss.hitReactDur || 0.14) : 0;
          const hrLeanM = hrM > 0 ? -Boss.facing * 0.045 * hrM * hrM : 0;
          Boss._glDraw = {
            img,
            prevImg: null,
            prevAlpha: 0,
            x: Boss.x,
            y: Boss.y + GROUND_SINK,
            facing: Boss.facing,
            rot: 0,
            dfm: null,
            hrLean: hrLeanM,
            sx: SM,
            sy: SM,
            alpha: a * globalA,
            flash: Boss.flashFrames > 0,
            frozen: Boss.state === "frozen",
            deathRot: 0,
            isMirror: true,
            anchorX: -iw / 2,
            anchorY: 31 - ih,
            s9Dissolve,
            s9RiseP: Boss._s9RiseP != null ? Boss._s9RiseP : 1
          };
          if (!s1GL) {
            ctx.save();
            ctx.globalAlpha = a * globalA;
            if (Boss.flashFrames > 0) ctx.filter = "brightness(2.5)";
            else if (s9Dissolve > 0.02) ctx.filter = `brightness(${0.5 + 0.8 * s9Dissolve}) drop-shadow(0 0 14px rgba(250,235,175,${s9Dissolve}))`;
            else ctx.filter = "brightness(0.5) contrast(1.15) drop-shadow(0 0 12px rgba(220,38,38,0.95))";
            ctx.translate(Boss.x, Boss.y + GROUND_SINK);
            if (hrM > 0) ctx.rotate(hrLeanM);
            ctx.scale(Boss.facing > 0 ? SM : -SM, SM);
            ctx.drawImage(img, -iw / 2, 31 - ih);
            ctx.filter = "none";
            ctx.restore();
          }
        } else if (useBossSprite) {
          let dx = SP.lastX === null ? 0 : Math.abs(Boss.x - SP.lastX);
          if (dx > 60) dx = 0;
          SP.lastX = Boss.x;

          let imgKey = "01_idle1";
          let bossImg = null;
          let isWalkFrame = false;
          Boss._walkBob = 0; /* v0.8.131 每幀歸零，走路分支才會設 */
          if (Boss.state === "hurt") {
            imgKey = "15_hurt";
          } else if (Boss.state === "staggered" || Boss.state === "frozen") {
            imgKey = "16_stagger";
          } else if (Boss.state === "windup") {
            if (Boss.moveType === "thrust_peril" || Boss.moveType === "exclusive_combo" || Boss.moveType === "charge_rush") imgKey = "08_windup_thrust";
            else if (Boss.moveType === "grab_peril") imgKey = "14_cast";
            else imgKey = "07_windup";
          } else if (Boss.state === "active") {
            if (Boss.moveType === "thrust_peril" || Boss.moveType === "exclusive_combo" || Boss.moveType === "charge_rush") imgKey = "11_thrust";
            else if (Boss.moveType === "sweep_peril") imgKey = "13_sweep";
            else if (Boss.moveType === "grab_peril") imgKey = "14_cast";
            else imgKey = "09_slash";
          } else if (Boss.state === "recover") {
            if (Boss.moveType === "thrust_peril" || Boss.moveType === "exclusive_combo" || Boss.moveType === "charge_rush") imgKey = "12_thrust_rec";
            else if (Boss.moveType === "grab_peril") imgKey = "14_cast";
            else imgKey = "10_slash_rec";
          } else if (Boss.state === "approach" || (Boss.state === "idle" && Math.abs(Boss.vx) > 40)) {
            SP.phase += dx / ((stnD && stnD.stride) || stage.spriteStride || 238);
            SP.phase %= 1;
            const wSeq = (stnD && stnD.walkSeq) || stage.walkSeq;
            if (wSeq) {
              /* v0.7.6 姿態或關卡可指定用動作表內的格子循環走路（影片抽幀畫風和動作表差太多時用） */
              imgKey = wSeq[Math.floor(SP.phase * wSeq.length) % wSeq.length];
              if (stnD && stnD.walkBob) Boss._walkBob = Math.abs(Math.sin(SP.phase * Math.PI * 2 * wSeq.length * 0.5)) * stnD.walkBob; /* 重步上下起伏（落腳最低） */
            } else if (SP.walkN > 0 && SP.walkReady === SP.walkN) {
              bossImg = SP.walk[Math.floor(SP.phase * SP.walkN) % SP.walkN];
              isWalkFrame = true;
            } else {
              const walkIdx = Math.floor(performance.now() / 140) % 4;
              imgKey = ["03_walk1", "04_walk2", "05_walk3", "06_walk4"][walkIdx];
            }
          } else if (SP.idleN && SP.idleReady === SP.idleN) {
            /* v0.8.194 站立循環（影片抽幀）：只往前播（v0.8.189 的往返播放倒播時腳像在往後走，使用者回報），12 格/秒 */
            bossImg = SP.idle[Math.floor(performance.now() / 1000 * 12) % SP.idleN];
          } else {
            imgKey = Math.floor(performance.now() / 700) % 2 === 0 ? "01_idle1" : "02_idle2";
          }
          if (moveData && moveData.pose && (Boss.state === "windup" || Boss.state === "active" || Boss.state === "recover")) {
            const PZ = { thrust: ["08_windup_thrust", "11_thrust", "12_thrust_rec"], sweep: ["07_windup", "13_sweep", "10_slash_rec"] }[moveData.pose];
            if (PZ) imgKey = PZ[Boss.state === "windup" ? 0 : Boss.state === "active" ? 1 : 2];
          }
          if (moveData && moveData.frames && moveData.frames[Boss.state]) {
            let fr = moveData.frames[Boss.state];
            if (Array.isArray(fr)) { /* v0.8.30 關鍵格序列：同一階段依進度平均切換多張圖 */
              let pr = 0;
              if (Boss.state === "recover") pr = 1 - Boss.stateTimer / Math.max(0.05, bossRecDur(moveData));
              else pr = 1 - Boss.stateTimer / (Boss.stateDur || 1);
              fr = fr[Math.min(fr.length - 1, Math.max(0, Math.floor(pr * fr.length)))];
            }
            imgKey = fr;
          }
          if (moveData && moveData.isLeap && Boss.state === "active" && !(moveData.frames && moveData.frames.active)) imgKey = (1 - Boss.stateTimer / (Boss.stateDur || 1)) < 0.5 ? "07_windup" : "09_slash";
          if (Boss._ult && Boss._ultFrame && SP.imgs[Boss._ultFrame]) { imgKey = Boss._ultFrame; bossImg = null; isWalkFrame = false; } /* v0.8.160 招牌大招關鍵格；v0.8.226 修：有站立／走路影片的 Boss，大招中原本被影片格蓋掉（bossImg 已先設成站立影片） */
          if (Boss.stageId === 7 && Boss.feintPauseTimer > 0 && SP.imgs["20_feint_hold"]) { imgKey = "20_feint_hold"; bossImg = null; isWalkFrame = false; }
          if (Boss.stageId === 7 && Config.bossPhase === 1 && Boss._shieldBrkT > 0 && SP.imgs["23_shield_broken"]) { imgKey = "23_shield_broken"; bossImg = null; isWalkFrame = false; }
          if (stnD && stnD.remap && stnD.remap[imgKey]) imgKey = stnD.remap[imgKey]; /* 動作表某格畫壞時改用別格 */
          const hrP = Boss.hitReactT > 0 ? Boss.hitReactT / (Boss.hitReactDur || 0.14) : 0;
          if (hrP > 0.4 && Boss.hitReactKind !== "block" && (Boss.state === "idle" || Boss.state === "approach" || Boss.state === "recover")) {
            imgKey = "15_hurt";
            bossImg = null;
          }
          let deathRot = 0, deathAlpha = 1, deathMelt = 0, deathNoShadow = false;
          if (Game.bossDeath && performance.now() >= Game.bossDeath.start) {
            const bd = Game.bossDeath;
            bossImg = null;
            imgKey = "16_stagger";
            if (!bd.out) {
              if (SP.death.kneel.ok) bossImg = SP.death.kneel.img;
            } else {
              const e = (performance.now() - bd.t0) / 1000;
              if (Boss.stageId === 6) {
                if (e < 0.65) {
                  if (SP.death.fall.ok) bossImg = SP.death.fall.img; else deathRot = (e / 0.65) * 1.45;
                  deathMelt = Math.max(0, Math.min(0.48, (e - 0.25) / 0.80));
                } else {
                  if (SP.death.lie.ok) bossImg = SP.death.lie.img; else deathRot = 1.45;
                  deathMelt = 0;
                }
                deathAlpha = 1;
                deathNoShadow = e >= 0.45;
              } else if (e < 0.5) {
                if (SP.death.fall.ok) bossImg = SP.death.fall.img; else deathRot = (e / 0.5) * 1.45;
              } else {
                if (SP.death.lie.ok) bossImg = SP.death.lie.img; else deathRot = 1.45;
                if (e >= 1.2) deathAlpha = Math.max(0, 1 - (e - 1.2) / 0.8);
              }
            }
          }
          if (Boss._cineImg) { imgKey = Boss._cineImg; bossImg = null; isWalkFrame = false; if (imgKey === "17_kneel" && !SP.imgs[imgKey] && SP.death.kneel.ok) bossImg = SP.death.kneel.img; }
          if (!bossImg) bossImg = SP.imgs[imgKey];
          if (!bossImg) { /* v0.8.60 保險：本姿態資料夾沒有這張（例如雙姿態 Boss 借到另一姿態的招式），改用通用格，不讓 drawImage 丟錯卡死整個遊戲 */
            imgKey = Boss.state === "windup" ? "07_windup" : Boss.state === "active" ? "09_slash" : Boss.state === "recover" ? "10_slash_rec" : "01_idle1";
            bossImg = SP.imgs[imgKey];
          }
          const s1GL = typeof Stage1GL !== "undefined" && Stage1GL.isActive();
          {
            let sk = bossVis(stage).k;
            if (isWalkFrame && bossImg !== SP.imgs[imgKey]) sk *= getWalkNorm(SP);
            const cineK = (Game.dir && Game.dir.c.kind === "drop") ? Math.max(0, Math.min(1, (Boss.y + 200) / (Config.groundY + 200))) : 1;
            if (s1GL || Boss._ilDraw) { /* WebGL1 或幻影 */ } else if (deathRot || !drawSpriteShadow(bossImg, Boss.x, 560, sk, Boss.facing, Config.groundY - Boss.y, cineK)) bossEllipse();
          }

          if (!Boss._ilDraw) { /* v0.8.200 敵人刀光版：記錄換格 */
            Boss._curImg = bossImg; /* v0.8.234 大招衝刺殘影要用當下這格 */
            if (stage.dashTrail && Boss.state === "active" && bossImg && !Game.bossDeath) { /* v0.8.259 空洞騎士式衝刺殘影：出招中每移動 26px 留一道單色剪影 */
              if (Boss._trX == null || Boss._trS !== "active") Boss._trX = Boss.x;
              if (Math.abs(Boss.x - Boss._trX) >= 26 && Game.afterimages.length < 30) { Boss._trX = Boss.x; Game.afterimages.push({ x: Boss.x, y: Boss.y, w: Boss.w, h: Boss.h, alpha: 0.55, spr: bossImg, s: bossVis(stage).k, f: Boss.facing, color: "#64748b", by: 40 }); }
            }
            Boss._trS = Boss.state;
            const act = !deathRot && !Game.bossDeath && ["windup", "active", "recover", "hurt", "staggered", "ult"].includes(Boss.state); /* v0.8.244 大招也換格淡化（原本漏掉 ult，大招一格一格硬切） */
            if (act && BOSS_XF.img && BOSS_XF.img !== bossImg && bossImg && bossImg.naturalWidth) {
              BOSS_XF.prev = BOSS_XF.img; BOSS_XF.t = performance.now();
              if (Boss.state === "active" || (Boss.state === "ult" && ULT_SMEAR.has(Boss._ultFrame))) {
                const n = BOSS_XF.st === "windup" || Boss.state === "ult" ? 3 : 2, kS = bossVis(stage).k;
                for (let i = 1; i <= n; i++) Game.afterimages.push({ x: Boss.x - Boss.facing * 22 * i, y: Boss.y, w: Boss.w, h: Boss.h, alpha: 0.4 / i, spr: BOSS_XF.prev, s: kS, f: Boss.facing, color: "#fecaca", by: 40 });
              }
            }
            if (!act) BOSS_XF.prev = null;
            BOSS_XF.img = act ? bossImg : null; BOSS_XF.st = Boss.state;
          }
          const dfm = deathRot ? null : bossDeform(moveData);
          let bossK = bossVis(stage).k;
          if (isWalkFrame && bossImg !== SP.imgs[imgKey]) bossK *= getWalkNorm(SP); /* 影片抽幀的走路圖人比動作表小，依不透明高度校正 */
          const hrA = hrP > 0 ? hrP * hrP : 0;
          const hrLean = hrA > 0 ? -Boss.facing * (Boss.hitReactKind === "heavy" ? 0.07 : Boss.hitReactKind === "block" ? 0.025 : 0.045) * hrA : 0;
          const XD = Boss._xfDur || 70;
          const bPrev = (BOSS_XF.prev && !Boss._ilDraw && BOSS_XF.prev !== bossImg && performance.now() - BOSS_XF.t < XD) ? BOSS_XF.prev : null;
          const bPrevA = bPrev ? (Boss._xfDur ? 1 : 0.55) * (1 - (performance.now() - BOSS_XF.t) / XD) : 0;
          if (!Boss._ilDraw && !deathRot) { const hy = Boss.y + GROUND_SINK - (560 - opaqueTop(bossImg)) * bossK; Boss._headY = Boss._headY == null ? hy : Boss._headY + (hy - Boss._headY) * 0.25; } /* v0.8.84 頭頂高度（平滑，換格不跳） */
          Boss._glDraw = {
            img: bossImg,
            prevImg: bPrev,
            prevAlpha: bPrevA,
            x: Boss.x + hsB.x,
            y: Boss.y + GROUND_SINK - (Boss._walkBob || 0) + hsB.y,
            facing: Boss.facing,
            rot: deathRot ? -Boss.facing * deathRot : 0,
            dfm,
            hrLean,
            sx: bossK * (1 + 0.04 * hrA),
            sy: bossK * (1 - 0.04 * hrA),
            alpha: deathAlpha * globalA,
            flash: Boss.flashFrames > 0,
            frozen: Boss.state === "frozen",
            deathRot,
            s6Melt: deathMelt,
            s6NoShadow: deathNoShadow,
            isMorph: !!morph,
            morphAge: morph ? (performance.now() - morph.t0) / 1000 : 0
          };
          if (!s1GL) {
          ctx.save();
          if (deathAlpha < 1) ctx.globalAlpha = deathAlpha;
          if (Boss.flashFrames > 0) ctx.filter = "brightness(2.5)";
          else if (Boss.state === "frozen") ctx.filter = "hue-rotate(160deg) brightness(1.1)";
          else if (Boss.isPerilous && !fxReady("peril_aura")) ctx.filter = "drop-shadow(0 0 10px #ef4444)"; /* v0.8.125 有 peril_aura 生圖就不用濾鏡光暈 */

          ctx.translate(Boss.x, Boss.y + GROUND_SINK - (Boss._walkBob || 0));
          if (deathRot) ctx.rotate(-Boss.facing * deathRot);
          if (dfm) { ctx.translate(Boss.facing * dfm.ox, dfm.oy); ctx.rotate(Boss.facing * dfm.rot); ctx.scale(dfm.sx, dfm.sy); }
          if (hrP > 0) {
            ctx.rotate(hrLean);
            ctx.scale(1 + 0.04 * hrA, 1 - 0.04 * hrA);
          }
          ctx.scale(Boss.facing > 0 ? bossK : -bossK, bossK);
          if (dfm && dfm.ghost > 0) { /* 殘影：沿身後依序淡出（不套用外光濾鏡，省效能） */
            const keepF = ctx.filter, keepA = ctx.globalAlpha; ctx.filter = "none";
            for (let gi = dfm.ghost; gi >= 1; gi--) {
              ctx.globalAlpha = keepA * 0.34 * (1 - gi / (dfm.ghost + 1.2));
              ctx.drawImage(bossImg, -450 - (dfm.gap * gi) / bossK, -560);
            }
            ctx.globalAlpha = keepA; ctx.filter = keepF;
          }
          ctx.drawImage(bossImg, -450, -560);
          if (bPrev) {
            const ga = ctx.globalAlpha; ctx.globalAlpha = ga * bPrevA; ctx.drawImage(bPrev, -450, -560); ctx.globalAlpha = ga; }
          
          ctx.filter = "none";
          ctx.restore();
          }
        } else {
        ctx.fillStyle = bodyColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.5;

        // Distinct Archetype Silhouettes
        
        let pounceOffsetY = 0, pounceOffsetX = 0;
        if (bodyType === "beast" && anim === "pounce" && Boss.state === "active") {
          pounceOffsetY = -Math.sin(actionP * Math.PI) * 50;
          pounceOffsetX = Boss.facing * Math.sin(actionP * Math.PI) * 40;
        }
        
        if (bodyType === "beast") {
          const bW = Boss.w + 40, bH = Boss.h - 40;
          ctx.fillRect(bx - 20 + pounceOffsetX, by + 40 + pounceOffsetY, bW, bH);
          ctx.strokeRect(bx - 20 + pounceOffsetX, by + 40 + pounceOffsetY, bW, bH);
          for (let i of [-15, 15]) {
            const isFrontLeg = (Boss.facing > 0 && i > 0) || (Boss.facing < 0 && i < 0);
            const legHeight = Math.max(5, 20 - (isFrontLeg ? crouchY : crouchY * 0.3));
            ctx.fillRect(Boss.x + i + pounceOffsetX, by + 40 + bH + pounceOffsetY, 8, legHeight);
          }
          ctx.beginPath();
          ctx.moveTo(Boss.x - Boss.facing * (bW / 2) + pounceOffsetX, by + 50 + pounceOffsetY);
          ctx.lineTo(Boss.x - Boss.facing * (bW / 2 + 30) + pounceOffsetX, by + 20 + pounceOffsetY);
          ctx.stroke();
          let headExt = 35;
          let jawOpen = 0;
          if (anim === "bite" && Boss.state === "active") {
             headExt += Math.sin(actionP * Math.PI) * 20;
             jawOpen = Math.sin(actionP * Math.PI) * 15;
          }
          const hX = Boss.facing > 0 ? Boss.x + headExt : Boss.x - headExt - 25;
          ctx.fillRect(hX + pounceOffsetX, by + 45 + pounceOffsetY - jawOpen, 25, 15);
          ctx.fillRect(hX + pounceOffsetX, by + 45 + pounceOffsetY + jawOpen, 25, 12);
        } else if (bodyType === "spirit") {
          const floatY = by + Math.sin(performance.now() * 0.003) * 15;
          let yOffset = 0;
          if (Boss.artId === 12 && anim === "slam" && Boss.state === "active") {
              yOffset = 40 * actionP; // 身體下沉
          }
          const grad = ctx.createLinearGradient(0, floatY + yOffset, 0, floatY + yOffset + Boss.h);
          grad.addColorStop(0, bodyColor);
          grad.addColorStop(1, "transparent");
          ctx.fillStyle = grad;
          ctx.fillRect(bx, floatY + yOffset, Boss.w, Boss.h);
          ctx.strokeRect(bx, floatY + yOffset, Boss.w, Boss.h);
          if (Boss.artId === 7) {
            let wingExt = 35;
            if (anim === "slam") {
                if (Boss.state === "windup") wingExt = 35 + windupP * 45;
                else if (Boss.state === "active") wingExt = 80;
            }
            ctx.beginPath();
            ctx.moveTo(Boss.x - wingExt, floatY + 20);
            ctx.lineTo(Boss.x, floatY + 45);
            ctx.lineTo(Boss.x + wingExt, floatY + 20);
            ctx.stroke();
          }
          if (Boss.artId === 12 && anim === "slam" && Boss.state === "active") {
              ctx.save();
              ctx.fillStyle = "rgba(125, 211, 252, 0.6)";
              ctx.fillRect(Boss.x - 150 * actionP, Config.groundY - 10, 300 * actionP, 10);
              ctx.restore();
          }
          if (anim === "cast" && Boss.state === "active") {
            ctx.strokeStyle = strokeColor;
            ctx.beginPath();
            ctx.arc(Boss.x + Boss.facing * 40, floatY + yOffset + 40, 25, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(Boss.x + Boss.facing * 40, floatY + yOffset + 40, 15, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (bodyType === "eye") {
          const eyeY = Boss.y - Boss.h * 0.5 - 60 + Math.sin(performance.now() * 0.002) * 20;
          ctx.beginPath();
          ctx.ellipse(Boss.x, eyeY, Boss.w, Boss.h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const trackX = Math.max(-15, Math.min(15, Player.x - Boss.x));
          const trackY = Math.max(-10, Math.min(10, Player.y - eyeY));
          let pupilSize = 15;
          if (isAction && Boss.moveType === "exclusive_feint") {
            if (Boss.state === "windup") pupilSize = 15 - 12 * windupP;
            else if (Boss.state === "active") {
                pupilSize = 3 + 12 * actionP;
                ctx.save();
                ctx.strokeStyle = strokeColor;
                ctx.lineWidth = 4 * (1 - actionP);
                ctx.beginPath();
                ctx.arc(Boss.x, eyeY, 150 * actionP, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
          } else if (isAction && actionP < 0.5) {
            pupilSize = 5 + 10 * (1 - actionP * 2);
          }
          
          if (anim === "cast" && Boss.state === "windup") {
            ctx.save();
            ctx.fillStyle = "rgba(192, 132, 252, 0.4)";
            for(let i=-1; i<=1; i++) {
                ctx.fillRect(Boss.x + i*100 - 15, eyeY - 200, 30, 200 * windupP);
            }
            ctx.restore();
          }

          ctx.fillStyle = strokeColor;
          ctx.beginPath();
          ctx.arc(Boss.x + trackX, eyeY + trackY, pupilSize, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(bx, by, Boss.w, Boss.h);
          ctx.strokeRect(bx, by, Boss.w, Boss.h);
        }

        // Eyes / Visor
        if (!isFlashing && bodyType === "human") {
          ctx.fillStyle = Config.bossPhase === 2 ? "#ef4444" : "#fef08a";
          const eyeX = Boss.facing > 0 ? Boss.x + 10 : Boss.x - 22;
          ctx.fillRect(eyeX, by + 20, 12, 5);
        }

        // Distinct Boss Weapons & Attack Pose
        if (bodyType === "human" || bodyType === "spirit") {
          ctx.save();
          let gripX = Boss.x + Boss.facing * 18;
          let gripY = Boss.y - 64;
          
          if (anim === "overhead" && (Boss.state === "windup" || Boss.feintPauseTimer > 0)) {
            gripX = Boss.x;
            gripY = Boss.y - 95;
          } else if (anim === "slam" && Boss.state === "active") {
            gripY = Boss.y - 15;
          }
          
          ctx.translate(gripX, gripY);
          let angle = Boss.facing > 0 ? 0.35 : Math.PI - 0.35;
          
          if (anim === "thrust") {
            if (Boss.state === "windup") angle = Boss.facing > 0 ? 0 : Math.PI;
            else if (Boss.state === "active") angle = Boss.facing > 0 ? 0.1 : Math.PI - 0.1;
          } else if (anim === "overhead") {
            if (Boss.state === "windup" || Boss.feintPauseTimer > 0) angle = Boss.facing > 0 ? -1.5 : Math.PI + 1.5;
            else if (Boss.state === "active") angle = Boss.facing > 0 ? 1.0 : Math.PI - 1.0;
          } else if (anim === "slam") {
            if (Boss.state === "windup") angle = Boss.facing > 0 ? -1.2 : Math.PI + 1.2;
            else if (Boss.state === "active") angle = Boss.facing > 0 ? 1.3 : Math.PI - 1.3;
          } else if (anim === "fan") {
            if (Boss.state === "windup") angle = Boss.facing > 0 ? -1.0 : Math.PI + 1.0;
            else if (Boss.state === "active") angle = Boss.facing > 0 ? 0.2 : Math.PI - 0.2;
          } else if (anim === "spin") {
            if (Boss.state === "windup") angle = Boss.facing > 0 ? -1.0 : Math.PI + 1.0;
            else if (Boss.state === "active") angle = (performance.now() * 0.015) % (Math.PI * 2);
          } else if (Boss.artId === 14 && Boss.moveType === "exclusive_combo" && Boss.state === "active") {
            if (Boss.comboHitsLeft === 2) angle = Boss.facing > 0 ? -1.0 : Math.PI + 1.0;
            else if (Boss.comboHitsLeft === 1) angle = Boss.facing > 0 ? 0 : Math.PI;
            else angle = Boss.facing > 0 ? 1.0 : Math.PI - 1.0;
          } else {
            if (Boss.state === "windup") {
              angle = Boss.facing > 0 ? -1.18 : Math.PI + 1.18;
            } else if (Boss.state === "active") {
              const p = 1 - (Boss.stateTimer / (Boss.stateDur || 1));
              angle = Boss.facing > 0 ? (-1.18 + p * 2.1) : (Math.PI + 1.18 - p * 2.1);
            }
          }
          ctx.rotate(angle);

          ctx.fillStyle = isFlashing ? "#ffffff" : Boss.isPerilous ? "#ef4444" : strokeColor;

          if (anim === "cast" || (anim === "slam" && Boss.artId === 7)) {
            ctx.fillRect(5, -5, 12, 10);
            ctx.fillRect(15, 10, 12, 10);
            if (Boss.artId === 5 && (Boss.state === "windup" || Boss.state === "active")) {
              ctx.save();
              ctx.rotate(-angle);
              for (let i = 0; i < 5; i++) {
                ctx.fillStyle = "#38bdf8";
                let swordX = -Boss.facing * 40;
                if (Boss.state === "active") {
                   const elapsed = (Boss.stateDur || 1) - Boss.stateTimer;
                   const delay = i * 0.08;
                   if (elapsed > delay) {
                       swordX += Boss.facing * (elapsed - delay) * 1500;
                   }
                }
                ctx.fillRect(swordX, -35 + i * 18, 30, 4);
              }
              ctx.restore();
            }
            if (Boss.artId === 9 && Boss.state === "windup") {
              ctx.save();
              ctx.rotate(-angle);
              ctx.fillStyle = "#ef4444";
              ctx.beginPath();
              ctx.arc(Boss.facing * 40, 0, 10 + windupP * 15, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          } else if (anim === "dual" || Boss.artId === 3) {
            if (Boss.feintPauseTimer > 0) {
              ctx.save();
              ctx.rotate(Math.PI / 4);
              ctx.fillRect(-15, -4, 50, 8);
              ctx.rotate(-Math.PI / 2);
              ctx.fillRect(-15, -4, 50, 8);
              ctx.restore();
            } else if (Boss.state === "active" && Boss.comboHitsLeft % 2 === 1) {
              ctx.fillRect(0, -5, 65, 8);
            } else {
              ctx.fillRect(10, 8, 55, 7);
              ctx.fillRect(0, -5, 65, 8);
            }
          } else if (Boss.artId === 4) {
            ctx.fillRect(0, -10, 140, 20);
            if (anim === "slam" && Boss.state === "active") {
              ctx.save();
              ctx.rotate(-angle);
              ctx.strokeStyle = "#f87171";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(10, Config.groundY - gripY);
              ctx.lineTo(40, Config.groundY - gripY + 8);
              ctx.lineTo(-20, Config.groundY - gripY - 6);
              ctx.stroke();
              ctx.restore();
            }
          } else if (Boss.artId === 10) {
            ctx.fillRect(anim === "spin" ? -50 : 0, -6, 115, 12);
            if (anim === "spin" && Boss.state === "active") {
                ctx.save();
                ctx.fillStyle = "rgba(168, 85, 247, 0.4)";
                ctx.rotate(0.5); ctx.fillRect(-50, -6, 115, 12);
                ctx.rotate(0.5); ctx.fillRect(-50, -6, 115, 12);
                ctx.restore();
            }
          } else if (Boss.artId === 11) {
            ctx.save();
            ctx.fillStyle = strokeColor;
            if (anim === "overhead" && (Boss.state === "windup" || Boss.feintPauseTimer > 0)) {
                ctx.rotate(-Math.PI/2);
                ctx.fillRect(10, -15, 80, 14);
                ctx.fillRect(10, 5, 80, 14);
            } else {
                ctx.fillRect(0, -15, 90, 14);
                ctx.fillRect(10, 5, 90, 14);
            }
            ctx.restore();
          } else if (Boss.artId === 14) {
            if (Boss.moveType === "exclusive_combo" && Boss.state === "active") {
                 if (Boss.comboHitsLeft === 2) angle = Boss.facing > 0 ? -1.0 : Math.PI + 1.0;
                 else if (Boss.comboHitsLeft === 1) angle = Boss.facing > 0 ? 0 : Math.PI;
                 else angle = Boss.facing > 0 ? 1.0 : Math.PI - 1.0;
                 ctx.save();
                 ctx.rotate(angle);
                 ctx.fillRect(0, -6, 115, 12);
                 ctx.restore();
            } else {
                 ctx.fillRect(0, -6, 115, 12);
            }
          } else if (anim === "fan" || anim === "ribbon" || Boss.artId === 2 || Boss.artId === 8) {
            if (anim === "ribbon") {
              ctx.beginPath();
              if (Boss.state === "active") {
                  ctx.moveTo(0,0);
                  ctx.quadraticCurveTo(40, -30, 80, 0);
                  ctx.quadraticCurveTo(100, 30, 120, -10);
              } else {
                  ctx.moveTo(0,0);
                  ctx.quadraticCurveTo(30, 10, 60, -5);
              }
              ctx.strokeStyle = strokeColor;
              ctx.lineWidth = 4;
              ctx.stroke();
            } else {
              ctx.beginPath();
              if (Boss.state === "active") ctx.arc(32, 0, 48, -0.9, 0.9);
              else ctx.arc(32, 0, 38, -0.6, 0.6);
              ctx.lineTo(0, 0);
              ctx.closePath();
              ctx.fill();
            }
              } else {
                if (anim === "thrust" && Boss.state === "active") {
                  const ext = Math.sin(actionP * Math.PI) * 45;
                  ctx.fillRect(ext, -6, 115, 12);
                } else {
                  ctx.fillRect(0, -6, 115, 12);
                }
              }
              ctx.restore();
            }
            } // 結束 if (useBossSprite) else
            ctx.restore(); // 結束後傾變換

        { /* v0.8.143 生圖招架光圈（stage.cueArt）：和下面程式光圈同一個時間來源 nextImpactIn（命中前 0.35 秒由大縮到小，到 0 就是命中），所以時機與格擋判定一致；有生圖就不畫程式光圈 */
          const s1GLCue = typeof Stage1GL !== "undefined" && Stage1GL.isActive();
          const stQ = Stages[Boss.stageId], cueOn = !!(stQ && stQ.cueArt && fxReady("cue") && Config.parryCueLevel > 0);
          Boss._cueArtOn = cueOn;
          const mq0 = stQ && stQ.moves && stQ.moves[Boss.moveType], cb = !!(mq0 && mq0.chargeBreak && !Boss.isPerilous); /* v0.8.302 可蓄力斬反制的霸體招：藍圈整段起手都在倒數（縮到底＝出手瞬間） */
          if (!cb || Boss.state === "idle" || Boss.state === "recover") Boss._cbW = 0; else if (Boss.state === "windup" && Boss.nextImpactIn < 900) Boss._cbW = Math.max(Boss._cbW || 0, Boss.nextImpactIn);
          const CW = cb && Boss._cbW > 0.35 ? Boss._cbW : 0.35;
          if (cueOn && !Boss._ilDraw && Boss.state !== "idle" && Boss.nextImpactIn > 0 && Boss.nextImpactIn <= CW) {
            const mq = mq0, pr = 1 - Boss.nextImpactIn / CW, dia = (cb ? 330 : 240) - (cb ? 270 : 180) * pr, row = Boss.isPerilous ? 1 : (mq && mq.armor ? 2 : 0);
            const col = Boss.nextImpactIn <= 0.05 ? 3 : (pr < 0.35 ? 0 : pr < 0.7 ? 1 : 2), fr = [0.9, 0.7, 0.35, 0.9][col], cs = col === 3 ? 260 : dia / fr; /* 各格環的大小不同，依實際環徑換算格子大小，環徑才會連續縮小 */
            Boss._cueDraw = { row, col, x: Boss.x, y: Boss.y - Boss.h * 0.5, cs, alpha: 0.5 + 0.5 * pr };
            if (!s1GLCue) {
              ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + 0.5 * pr;
              ctx.drawImage(fxSheet("cue").img, col * 256, row * 256, 256, 256, Boss.x - cs / 2, Boss.y - Boss.h * 0.5 - cs / 2, cs, cs); ctx.restore();
            }
          }
          if (s1GLCue) { ctx.restore(); return; }
        }
        // C4: 提示畫面 (強/弱)
        if (!Boss._ilDraw && !Boss._cueArtOn && Boss.nextImpactIn > 0 && Boss.nextImpactIn <= 0.35 && Config.parryCueLevel > 0) {
            const isStrong = Config.parryCueLevel === 2;
            const isPeril = Boss.isPerilous;
            const cueColor = isPeril ? "#ef4444" : "#fde047";
            const cueX = Boss.x;
            const cueY = Boss.y - Boss.h * 0.5; /* v0.8.10 以身體中心為圓心 */

            ctx.save();
            ctx.translate(cueX, cueY);
            
            if (isStrong) {
                const progress = 1 - (Boss.nextImpactIn / 0.35);
                const radius = 120 - (120 - 30) * progress;
                ctx.strokeStyle = cueColor;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(0, 0, radius, 0, Math.PI * 2);
                ctx.stroke();
            }

            if (Boss.nextImpactIn <= 0.18 && Boss.nextImpactIn > 0.06) {
                const starScale = Math.sin(((0.18 - Boss.nextImpactIn) / 0.12) * Math.PI);
                ctx.fillStyle = cueColor;
                ctx.shadowColor = cueColor;
                ctx.shadowBlur = 10;
                ctx.scale(starScale, starScale);
                ctx.beginPath();
                ctx.moveTo(0, -46); ctx.lineTo(5, -5);
                ctx.lineTo(46, 0); ctx.lineTo(5, 5);
                ctx.lineTo(0, 46); ctx.lineTo(-5, 5);
                ctx.lineTo(-46, 0); ctx.lineTo(-5, -5);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }

        // Perilous "危" Kanji Warning
        if (!Boss._ilDraw && Boss.isPerilous && (Boss.state === "windup" || Boss.state === "active")) {
          const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.12;
          ctx.save();
          ctx.translate(Boss.x, (useBossSprite && Boss._headY != null ? Boss._headY : by) - 28); /* v0.8.84 有動作表的 Boss：放在圖上頭頂上方 */
          ctx.scale(pulse, pulse);
          ctx.font = "900 44px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#ef4444";
          ctx.shadowColor = "#ef4444";
          ctx.shadowBlur = 18;
          ctx.fillText("危", 0, 0);

          ctx.restore();
        }

        // Posture-broken Deathblow Reticle "決"
        if (!Boss._ilDraw && Boss.state === "staggered") {
          const pulse = 1 + Math.sin(performance.now() * 0.02) * 0.14;
          ctx.save();
          ctx.translate(Boss.x, Boss.y - Boss.h * 0.55);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = "rgba(220, 38, 38, 0.9)";
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.font = "900 20px 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif";
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("決", 0, 1);
          ctx.restore();
        }

        ctx.restore();
      }

      const MC_NAMES = [
        "01_idle1", "02_idle2", "03_run1", "04_run2",
        "05_run3", "06_run4", "07_jump", "08_fall",
        "09_slash1", "10_slash2", "11_thrust", "12_charge",
        "13_parry", "14_dash", "15_drink", "16_hurt"
      ];
      const MC_IMGS = {};
      let MC_READY = 0;
      const MC_SCALE = 0.506;
      const MC_FRAME_SCALE = { "11_thrust": 1.12 };

      MC_NAMES.forEach(name => {
        const img = new Image();
        let rn = 0;
        img.onload = () => { MC_READY = MC_NAMES.filter(n => MC_IMGS[n] && MC_IMGS[n].complete && MC_IMGS[n].naturalWidth > 0).length; }; /* v0.8.114 用實際載入狀態計數（原本 ++ 計數，重複觸發或失敗就永遠 !==16＝方塊人） */
        /* v0.8.156 重試改由 IMGQ 統一處理 */
        img.src = 'assets/mc/' + name + '.webp';
        MC_IMGS[name] = img;
      });

      /* M2 主角攻擊關鍵格：每一刀「預備 a → 出刀 b → 收招 c」三拍（v0.8.45 生圖，900×560、腳底 y=529、x=450） */
      const MC_ATK = { 1: ["20_s1a", "21_s1b", "22_s1c"], 2: ["23_s2a", "24_s2b", "25_s2c"], 3: ["26_t_a", "27_t_b", "28_t_c"], 4: ["38_hv_a", "39_hv_b", "40_hv_c"] /* v0.8.98 蓄力重斬 */ };
      ['41_point_a', '42_point_b', '43_point_c', '17_slide', '18_plant', '19_rise', '20_s1a', '21_s1b', '22_s1c', '23_s2a', '24_s2b', '25_s2c', '26_t_a', '27_t_b', '28_t_c', '29_parry_a', '30_parry_b', '31_parry_c', '32_jump_a', '33_dash_a', '34_dash_b', '35_dash_c', '36_hurt_a', '37_hurt_b', '38_hv_a', '39_hv_b', '40_hv_c'].forEach(name => { const img = new Image(); img.src = 'assets/mc/' + name + '.webp'; MC_IMGS[name] = img; }); /* 選用（沒有圖時靜默，繪製時退回頂替格） */
      const MC_STRIDE = 250;
      let MC_PHASE = 0;
      let MC_LASTX = null;
      const MCR_IMGS = [];
      let MCR_READY = 0;
      for (let i = 1; i <= 10; i++) {
        const num = String(i).padStart(2, '0');
        const img = new Image();
        img.onload = () => { MCR_READY++; };
        img.onerror = () => { console.warn("Failed to load: run_" + num); };
        img.src = 'assets/mc/run_' + num + '.webp';
        MCR_IMGS.push(img);
      }

      /* v0.8.97 待機影片抽幀 24 格（4 秒循環，呼吸＋微晃）；沒載齊時退回舊的兩格待機 */
      const MCI_IMGS = [], MCI_N = 24, MCI_PERIOD = 4.0;
      let MCI_READY = 0;
      for (let i = 1; i <= MCI_N; i++) {
        const img = new Image();
        img.onload = () => { MCI_READY++; };
        img.onerror = () => { console.warn("Failed to load: idle_" + i); };
        img.src = 'assets/mc/idle_' + String(i).padStart(2, '0') + '.webp';
        MCI_IMGS.push(img);
      }

      /* v0.8.22 輪廓投影影子：把當下那一格的剪影壓扁貼在地上（跟著姿勢、武器變化），順月光方向微微斜拉；
         離地越高越淡越窄（跳躍、躍斬、墜落）。快取用 1/3 解析度（柔邊、省記憶體）。回傳 false＝圖還沒載入，呼叫端改畫橢圓。 */
      const _shMap = new WeakMap();
      function shadowImg(img) {
        if (!img || !img.naturalWidth) return null;
        let c = _shMap.get(img);
        if (!c) {
          const w = Math.max(1, Math.round(img.naturalWidth / 3)), h = Math.max(1, Math.round(img.naturalHeight / 3));
          c = document.createElement("canvas"); c.width = w; c.height = h;
          const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
          g.globalCompositeOperation = "source-in"; g.fillStyle = "#050308"; g.fillRect(0, 0, w, h);
          _shMap.set(img, c);
        }
        return c;
      }
      function drawSpriteShadow(img, x, anchorY, S, facing, height, alphaK, groundY) {
        const c = shadowImg(img); if (!c) return false;
        const lift = Math.max(0, height);
        const a = 0.46 * Math.max(0.15, 1 - lift / 420) * (alphaK == null ? 1 : alphaK);
        if (a <= 0.01) return true;
        const sx = Math.max(0.5, 1 - lift / 900);
        ctx.save();
        ctx.globalAlpha = a;
        const L = Game.mode !== "battle" ? hubLight(x) : null; /* 營地：影子隨營火方向與火光晃動 */
        if (L) ctx.globalAlpha = a * L.a / 0.46;
        ctx.transform((facing > 0 ? 1 : -1) * S * sx, 0, S * (L ? -L.skew : 0.38), -S * (L ? L.len : 0.16), x, (groundY == null ? Config.groundY : groundY) + 2); /* d 為負：剪影的「高」往螢幕下方（朝觀眾）投到地面上 */
        const ay = img.naturalHeight === 800 ? 769 : anchorY; /* v0.8.198 主角影片格 1300×800、腳底 769 */
        ctx.drawImage(c, -img.naturalWidth / 2, -ay, img.naturalWidth, img.naturalHeight);
        ctx.restore();
        return true;
      }