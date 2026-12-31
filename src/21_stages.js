      /* ===== v0.7.1 九難：由舊 15 關資料組出新的 9 關（舊資料留在 LegacyStages 當招式素材庫）=====
         artId = 繪製用的舊關卡編號（Boss 造型、特殊演出都以 artId 判斷），之後每位 Boss 有自己的圖再改成資料驅動 */
      const NINE_MAP = [
        /* [新編號, 舊編號, 卷, 名稱, HP] */
        [1, 1, 1, null, 2200], [2, 2, 1, null, 2600], [3, 3, 1, "莫寒川＋玄鐵真君", 3200],
        [4, 5, 2, null, 3600], [5, 6, 2, "九幽魔將", 4600], [6, 8, 2, "魅月仙子＋化血老祖", 5000],
        [7, 11, 3, "金甲天將＋玄武神相", 5400], [8, 14, 3, null, 7000], [9, 14, 3, "心魔・墨塵", 6600]
      ];
      const NUM_ZH = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
      const VOL_TAG = { 1: "卷一【問心出山】", 2: "卷二【九幽劫難】", 3: "卷三【登天斬道】" };
      const Stages = {};
      NINE_MAP.forEach(([nid, lid, vol, nm, hp]) => {
        const L = LegacyStages[lid];
        const st = Object.assign({}, L, { id: nid, artId: lid, volume: vol, maxHp: hp });
        if (nm) st.name = nm;
        if (nid !== 4) st.hpSplit = [0.4, 0.6]; /* v0.8.151 每階段一條血（使用者定案：二階段較長 4:6）；第 4 關部位 Boss 有自己的三段流程 */
        const sub = (L.chapter.split("難・")[1] || L.name);
        st.chapter = `${VOL_TAG[vol]}第${NUM_ZH[nid]}難・${sub}`;
        if (nid === 9) {
          const F = LegacyStages[15];
          st.dialogue = F.dialogue; st.loreSnippet = F.loreSnippet;
          st.unlockText = F.unlockText.replace("十五難", "九難");
          st.chapter = `${VOL_TAG[3]}第九難・心魔・命運閉環`;
        }
        Stages[nid] = st;
      });
      Stages[2].dialogue.camp = LegacyStages[2].dialogue.camp;
      Stages[1].bg = "arena1_25d_sky"; Stages[1].bgDim = 0.08; Stages[1].bgSky = "arena1_sky";
      Stages[1].arenaName = "青雲山門・子時月夜";
      Stages[1].art25d = { sky: "arena1_25d_sky", mid: "arena1_25d_mid", floor: "arena1_25d_floor", fg: "arena1_25d_fg" };
      Stages[1].layers = [
        { img: "arena1_25d_mid", par: 0.68, y: 175, h: 420, alpha: 1, dim: 0 },
        { img: "arena1_25d_floor", ground: true, par: 1, y: 550, h: 240, dim: 0.08 },
        { img: "arena1_25d_fg", fg: true, par: 1.25, y: 100, h: 680, alpha: 0.92, dim: 0.15 }
      ];
      Stages[2].bg = "arena2"; Stages[2].bgDim = 0.25;
      Stages[2].art25d = { sky: "arena2_25d_sky", mid: "arena2_25d_mid", floor: "arena2_25d_floor", fg: "arena2_fg" };
      Stages[2].sprite = "boss2";
      /* 招式可用 frames 指定各階段使用的姿勢（windup/active/recover → 動作表檔名） */
      ["exclusive_zone", "flyswords"].forEach(k => { const m = Stages[2].moves[k]; if (m) m.frames = { windup: "14_cast", active: "14_cast", recover: "14_cast" }; });
      Stages[2].dialogue.post.forEach(l => { if (l.role === "boss") l.expr = "alt"; });
      /* v0.7.2 第 2 關招式審查：一階段權重池（特色招式也要出現）、遠距招、二階段新增 2 招 */
      Stages[2].moves.slash1.damage = 150;
      Stages[2].moves.exclusive_teleport.parryPostureDmg = 16;
      Stages[2].moves.exclusive_zone.zoneTargetP2 = true; /* 二階段罡風陣鎖定玩家位置 */
      Stages[2].moves.teleport_combo = { name: "千幻鏡影・雙襲", isTeleport: true, teleportBehind: true, teleportDelay: 0.22, isCombo: true, comboTotalHits: 2, comboInterval: 0.22, comboDamagePerHit: 95, windup: 0.52, active: 0.50, recover: 0.40, range: 170, lunge: 260, damage: 190, parryPostureDmg: 18 };
      Stages[2].moves.sky_swords = { name: "羅天飛劍・垂落", isRanged: true, bulletCount: 5, bulletSpeed: 700, bulletTrajectory: "vertical", bulletColor: "#38bdf8", frames: { windup: "14_cast", active: "14_cast", recover: "14_cast" }, windup: 0.60, active: 0.20, recover: 0.60, range: 600, lunge: 0, damage: 100, parryPostureDmg: 18 };
      Stages[2].reflectDmg = [70, 10]; /* v0.8.78 三把都彈得到後一輪送 330 血＋42% 架勢太多（使用者：第 2 關比第 1 關簡單）→ 一輪 210＋30% */
      Stages[2].p1Pool = [["slash1", 30], ["flyswords", 20], ["exclusive_zone", 15], ["thrust_peril", 20], ["sweep_peril", 15]];
      /* ===== v0.8.55 第 2 關補強：千幻分身（二階段）＋動態感（變形、殘影、招式特效） ===== */
      {
        const S2 = Stages[2], M = S2.moves;
        M.mirror_split = { name: "千幻・鏡影分身", isSplit: true, armor: true, frames: { windup: "14_cast", active: "14_cast", recover: "14_cast" }, windup: 0.85, active: 0.30, recover: 0.45, range: 0, lunge: 0, damage: 0 };
        S2.splitMove = "mirror_split"; S2.splitFallback = "slash1";
        S2.pool = [["slash1", 30], ["flyswords", 20, "ranged"], ["exclusive_zone", 15], ["thrust_peril", 20], ["sweep_peril", 15]]; /* 一階段（與 p1Pool 相同；有 pool 才會走 pickFromPool／poolP2） */
        S2.poolP2 = [["slash1", 22], ["flyswords", 12, "ranged"], ["exclusive_zone", 9], ["thrust_peril", 13], ["sweep_peril", 11], ["grab_peril", 7], ["exclusive_teleport", 11, "chase"], ["teleport_combo", 11, "chase"], ["sky_swords", 8, "ranged"], ["mirror_split", 9]];
        /* v0.8.165 招牌大招「羅天萬劍」（55_ult.js b2sword）：二階段；血條剩一半必放一次，之後偶爾出現 */
        S2.moves.u_sword = { name: "羅天萬劍", ult: "b2sword", damage: 0, windup: 0.6, active: 4.8, recover: 3.4 };
        S2.poolP2.push(["u_sword", 5]);
        S2.hpTriggers = [{ move: "u_sword", at: 0.5, phase: 2 }];
        S2.sigMove = "u_sword";
        S2.dfmK = 0.5; /* 變形強度（第 5 關 0.35，顧天風動作較飄逸稍大） */
        M.slash1.dfm = { w: { sx: 0.96, sy: 1.03, rot: -0.07, ox: -16 }, a: { sx: 1.06, sy: 0.97, rot: 0.06, ox: 24, ghost: 2, gap: 34 }, r: {} };
        M.slash1.fxAct = { sheet: "boss2fx", row: 0, ox: 120, oy: -125, w: 360, dur: 0.3 };
        M.thrust_peril.dfm = { w: { sx: 0.93, sy: 1.05, rot: -0.09, ox: -26 }, a: { sx: 1.12, sy: 0.93, rot: 0.06, ox: 32, ghost: 4, gap: 55 }, r: {} };
        M.thrust_peril.fxAct = { sheet: "boss2fx", row: 1, ox: 200, oy: -150, w: 520, dur: 0.32 };
        M.sweep_peril.dfm = { w: { sx: 1.04, sy: 0.95, rot: -0.05, oy: 6 }, a: { sx: 1.05, sy: 0.96, rot: 0.04, ox: 14, ghost: 2, gap: 30 }, r: {} };
        M.sweep_peril.fxAct = { sheet: "boss2fx", row: 2, ox: 50, oy: -40, w: 620, dur: 0.4 };
        M.flyswords.dfm = { w: { sx: 0.97, sy: 1.03, rot: -0.06, ox: -10 }, a: { sx: 1.03, sy: 0.98, rot: 0.03, ox: 8 }, kick: { ox: 7, rot: 0.025, sx: 1.015, sy: 0.99 }, r: {} }; /* v0.8.73 依規則改回輕微幅度（大動作改用生圖關鍵格）；kick＝每發一把輕頓 */
        Object.assign(M.flyswords, { windup: 0.6, active: 0.96, bulletGap: 0.38 }); /* v0.8.72 三把間隔 0.2→0.38 秒（一次格擋 0.36 秒，逐把按）；出手姿勢撐滿整串（原 active 0.15） */
        [M.exclusive_teleport, M.teleport_combo].forEach(m => { if (m) { m.tpFx = true; m.dfm = { w: { sx: 0.95, sy: 1.04, rot: -0.05 }, a: { sx: 1.06, sy: 0.96, rot: 0.05, ox: 20, ghost: 3, gap: 40 }, r: {} }; } });
        if (M.teleport_combo) M.teleport_combo.dfm.pulse = true;
        M.mirror_split.dfm = { w: { sx: 0.97, sy: 1.04 }, a: { sx: 1.04, sy: 0.97 }, r: {}, shake: 3 };
        S2.fxSheets = ["boss2fx", "spark", "boss2sw"]; S2.arcArt = "boss2fx"; /* v0.8.57 專屬特效圖（4×4 黑底：0 扇刃、1 指劍突刺、2 八卦旋風、3 鏡碎）；有圖就不畫程式橘色刀弧 */
        S2.flySwordArt = { sheet: "boss2sw", row: 0, frames: [0, 1, 2, 3], fps: 10, w: 140, tipX: 238, tipY: 108, rot: 0.16, summonRow: 1, breakRow: 2, groundRow: 3 }; /* v0.8.66 專屬飛劍圖 boss2sw（4×4 黑底：0 飛行循環（劍身微斜，rot 補正）、1 召喚成形、2 命中碎裂、3 插地碎散） */
        M.flyswords.bulletY = [-200, -165, -130]; M.flyswords.bulletX = 150; /* v0.8.65 三把飛劍拉高到肩～腰（主角圖約高 240；原 -77／-55／-33＝膝到大腿） */
        S2.introName = "assets/boss2/name.webp";
        /* v0.8.67 Boss 專屬音效（ElevenLabs）：招式 sfx {w 前搖, a 出招}；其他事件見 bsfx */
        S2.sfxClass = "light"; /* v0.8.127 沒專屬音效的招（罡風陣、雷劫陣）走輕武器類別音效庫 */
        S2.sfx = { tpOut: ["b2_vanish", 0.85], tpIn: ["b2_appear", 0.9], split: ["b2_split", 0.9], ilBreak: ["b2_shatter", 0.8], ilShard: ["b2_shard_hit", 0.85], swordFly: ["b2_sword_fly", 0.55], swordRain: ["b2_sword_rain", 0.85], introSwirl: ["b2_vortex", 0.8], introLand: ["b2_shatter", 0.85] };
        [["slash1", { a: "b2_fan" }], ["thrust_peril", { a: "b2_thrust" }], ["sweep_peril", { a: "b2_vortex" }], ["flyswords", { w: "b2_sword_cast" }], ["sky_swords", { w: "b2_sword_cast" }]].forEach(([k, s]) => { if (M[k]) M[k].sfx = s; });
        /* v0.8.56 五招三拍關鍵格（生圖 3×5，縮放 1.06、腳底 y=560、x=450）＋分層場景（迷蹤陣台地面帶＋前景石欄松枝） */
        M.slash1.frames = { windup: "20_fan_wind", active: "21_fan_hit", recover: "22_fan_rec" };
        M.thrust_peril.frames = { windup: "23_thr_wind", active: "24_thr_hit", recover: "25_thr_rec" };
        M.sweep_peril.frames = { windup: "26_swp_wind", active: "27_swp_hit", recover: "28_swp_rec" };
        [M.flyswords, M.sky_swords].forEach(m => { if (m) m.frames = { windup: "29_cast_wind", active: "30_cast_hit", recover: "31_cast_rec" }; });
        /* v0.8.74 飛劍關鍵格（生圖 6 格，縮放 0.677）：蓄勢扇舉過頭 → 三把各一式（劍指、扇掃、轉身反手指；active 依進度三等分，對準 0.38 秒間隔）→ 收扇；垂落飛劍雙手舉天 */
        if (M.flyswords) M.flyswords.frames = { windup: "35_fs_wind", active: ["36_fs_1", "37_fs_2", "38_fs_3"], recover: "39_fs_rec" };
        if (M.sky_swords) M.sky_swords.frames = { windup: "40_sky_cast", active: "40_sky_cast", recover: "39_fs_rec" };
        [M.exclusive_teleport, M.teleport_combo].forEach(m => { if (m) m.frames = { windup: "32_tp_wind", active: "33_tp_hit", recover: "34_tp_rec" }; });
        /* v0.8.81 三招法陣＋雙襲第二擊關鍵格（生圖 3×4 兩版各取所長，縮放 0.90／0.872 對齊站姿高 490） */
        M.exclusive_zone.frames = { windup: "41_zone_wind", active: "42_zone_hit", recover: "43_zone_rec" };
        M.grab_peril.frames = { windup: "44_grab_tell", active: "45_grab_hit", recover: "46_grab_rec" };
        M.mirror_split.frames = { windup: "47_mir_wind", active: "48_mir_spin", recover: "49_mir_rec" };
        if (M.teleport_combo) M.teleport_combo.frames = { windup: "32_tp_wind", active: ["33_tp_hit", "50_tc_back", "51_tc_low"], recover: "52_tc_rec" };
        S2.spriteExtras = ["41_zone_wind", "42_zone_hit", "43_zone_rec", "44_grab_tell", "45_grab_hit", "46_grab_rec", "47_mir_wind", "48_mir_spin", "49_mir_rec", "50_tc_back", "51_tc_low", "52_tc_rec", "20_fan_wind", "21_fan_hit", "22_fan_rec", "23_thr_wind", "24_thr_hit", "25_thr_rec", "26_swp_wind", "27_swp_hit", "28_swp_rec", "29_cast_wind", "30_cast_hit", "31_cast_rec", "32_tp_wind", "33_tp_hit", "34_tp_rec", "35_fs_wind", "36_fs_1", "37_fs_2", "38_fs_3", "39_fs_rec", "40_sky_cast"];
        S2.spriteExtras = S2.spriteExtras.concat(["61_u_rise", "62_u_summon", "63_u_rain", "64_u_gather", "65_u_launch", "66_u_struck", "67_u_rest", "68_u_recover"]); S2.fxSheets = S2.fxSheets.concat(["b2cagegif", "boss2ult", "boss2ult2", "boss2bind", "cue", "land"]); /* v0.8.165 羅天萬劍 */
        S2.layers = [
          { img: "arena2_ground", ground: true, par: 1, y: 455, h: 330, dim: 0.08 },
          { img: "arena2_fg", fg: true, par: 1.35, y: 560, h: 250, alpha: 0.95, dim: 0.15 }
        ];
      }
      Stages[2].farMoves = ["flyswords"];
      Stages[2].farMovesP2 = ["exclusive_teleport", "teleport_combo", "exclusive_zone", "sky_swords"];

      /* ===== v0.7.4/0.7.5 第 3 關 莫寒川（雙姿態）：一階段 A＝青雲雙劍（快）、進二階段換 B＝玄鐵重劍（慢）===== */
      Stages[3].sprite = "boss3";
      Stages[3].bg = "arena3"; Stages[3].bgDim = 0.2;
      Stages[3].art25d = { sky: "arena3_25d_sky", mid: "arena3_25d_mid", floor: "arena3_25d_floor", fg: "arena3_fg" };
      Stages[3].dialogue.post.forEach(l => { if (l.role === "boss") l.expr = "alt"; });
      (function () {
        const M = Stages[3].moves;
        M.slash1.name = "疾風雙劍・瞬影連斬";
        M.exclusive_combo = { name: "雙劍十字斬 (每下招架)", isCombo: true, comboTotalHits: 3, comboInterval: 0.20, comboDamagePerHit: 90, windup: 0.42, active: 0.62, recover: 0.38, range: 170, lunge: 360, damage: 150, parryPostureDmg: 16 };
        M.exclusive_feint.name = "假動作連斬 (等實際揮下)"; M.exclusive_feint.feintPauseAt = 0.45; M.exclusive_feint.feintPauseDur = 0.30;
        M.slash2.name = "寒川回旋・旋風刃";
        M.dash_rush = { name: "疾步突進 (瞬步穿過)", isCharge: true, chargeSpeed: 900, pose: "thrust", windup: 0.50, active: 0.45, recover: 0.70, range: 130, lunge: 900, damage: 200, parryPostureDmg: 18 };
        M.grab_peril.name = "【危】叛宗劍陣 (極限側閃)";
        /* 重劍姿態專屬 */
        M.heavy_slam = { name: "玄鐵壓頂 (霸體・蓄力重斬打斷)", armor: true, windup: 0.72, active: 0.18, recover: 0.58, range: 205, lunge: 260, damage: 230, parryPostureDmg: 30 };
        M.heavy_slash = { name: "玄鐵劈砍", windup: 0.48, active: 0.16, recover: 0.42, range: 215, lunge: 280, damage: 190, parryPostureDmg: 26 };
        M.heavy_zone = { name: "戒律鎮壓 (跳起)", isZone: true, zoneType: "fire", zoneWidth: 380, zoneDuration: 1.75, zoneDamagePerSec: 160, zoneTargetP2: true, /* v0.8.223 持續 2.6→1.75 秒（使用者：太煩） */ frames: { windup: "14_cast", active: "14_cast", recover: "14_cast" }, windup: 0.60, active: 0.20, recover: 0.45, range: 330, lunge: 0, damage: 140 };
        M.heavy_thrust = { name: "【危】玄鐵撼嶽撞 (前閃看破)", pose: "thrust", windup: 0.65, active: 0.22, recover: 0.68, range: 270, lunge: 860, damage: 330, isPerilous: true, perilType: "thrust" };
        M.heavy_sweep = { name: "【危】千鈞橫江斬 (起跳踩頭)", pose: "sweep", windup: 0.66, active: 0.24, recover: 0.65, range: 250, lunge: 260, damage: 300, isPerilous: true, perilType: "sweep" };
        /* 二階段（重劍）：連斬接落地震波 */
        M.sword_cleave = { name: "玄鐵重劈 (連斬接震波)", isCombo: true, comboTotalHits: 2, comboInterval: 0.26, comboDamagePerHit: 120, isZone: true, zoneType: "fire", zoneWidth: 340, zoneDuration: 2.4, zoneDamagePerSec: 150, windup: 0.70, active: 0.62, recover: 0.60, range: 210, lunge: 280, damage: 240, parryPostureDmg: 26 };
        /* 換姿：0.6 秒拔劍前搖（無傷害，可趁機攻擊） */
        M.stance_switch = { name: "拔劍換姿", isSwitch: true, frames: { windup: "14_cast", active: "14_cast", recover: "14_cast" }, windup: 0.60, active: 0.05, recover: 0.15, range: 0, lunge: 0, damage: 0 };
        Stages[3].stanceByPhase = { 1: "A", 2: "B" }; /* 一階段雙劍、二階段玄鐵重劍（進二階段時拔重劍） */
        /* 叛宗劍陣：不再用拔劍姿勢，改成舉劍→劍雨落下插地 */
        M.grab_peril.swordRain = 9; M.grab_peril.frames = { windup: "07_windup", active: "09_slash", recover: "10_slash_rec" };
        Stages[3].stances = {
          A: { sprite: "boss3", stride: 250, remap: { "12_thrust_rec": "10_slash_rec" }, /* 雙劍表第 12 格只畫了手、沒有劍，突刺收招改用第 10 格 */
            pool: [["slash1", 26], ["exclusive_combo", 22], ["exclusive_feint", 20], ["slash2", 10], ["dash_rush", 8], ["thrust_peril", 7], ["sweep_peril", 7]],
            far: ["dash_rush"], farP2: [] },
          B: { sprite: "boss3b", stride: 260, /* v0.8.132 重劍走路改用 Gemini 走路影片抽幀 walk_01～12（綠幕、35 幀週期；原 walkSeq 兩格交替為過渡方案） */ alias: { thrust_peril: "heavy_thrust", sweep_peril: "heavy_sweep" }, /* v0.8.60 低掃在重劍姿態也換成千鈞橫江斬（否則會找雙劍圖） */
            pool: [["heavy_slam", 30], ["heavy_slash", 22], ["heavy_zone", 9], ["heavy_thrust", 15], ["heavy_sweep", 15]], /* v0.8.223 戒律鎮壓權重 18→9 */
            poolP2: [["heavy_slam", 22], ["heavy_slash", 16], ["heavy_zone", 9], ["heavy_thrust", 14], ["heavy_sweep", 14], ["sword_cleave", 16]],
            far: [], farP2: [] } /* v0.8.223 拿掉「拉開距離就放戒律鎮壓」（二階段最主要的頻率來源） */
        };
        /* v0.8.59 三拍關鍵格（A 雙劍表 3×5 → assets/boss3/20～34；B 重劍表 3×5 → assets/boss3b/20～31、35～37 拔劍）＋專屬特效
           boss3fx（A，淡紫銀光）：0 雙月牙刀弧、1 旋風環、2 突刺光、3 劍雨飛劍；boss3bfx（B，硃紅金）：0 重劍弧、1 落地震波、2 戒律陣紋（循環）、3 拔劍爆氣 */
        const F = (w, a, r) => ({ windup: w, active: a, recover: r });
        const S3 = Stages[3];
        M.slash1.frames = F("20_hs_wind", "21_hs_hit", "22_hs_rec");
        M.exclusive_combo.frames = F("23_x_wind", ["us1_strike1", "us2_strike2", "us3_strike3"], "22_hs_rec"); /* v0.8.224 三刀各一格（橫斬／上挑／下斬，借寒川影殺關鍵格） */
        M.exclusive_feint.frames = F("24_x_hold", "25_x_hit", "22_hs_rec");
        M.slash2.frames = F("26_spin_wind", "27_spin_hit", "28_spin_rec");
        M.slash1.windup = 0.36; M.slash2.windup = 0.36; M.thrust_peril.windup = 0.6; /* v0.8.80 依戰鬥規範：開場招 ≥0.35、危招 ≥0.6（原 0.28／0.32／0.58） */
        M.dash_rush.frames = F("29_dash_wind", "30_dash_hit", "31_dash_rec");
        M.thrust_peril.frames = F("us5_crouch", "us6_back", "31_dash_rec"); /* v0.8.224 突刺【危】不再和衝刺共用格：蹲身蓄勢→長距離突刺（借寒川影殺 us5／us6） */
        M.sweep_peril.frames = F("32_low_wind", "33_low_hit", "34_low_rec");
        M.grab_peril.frames = F("24_x_hold", "25_x_hit", "22_hs_rec");
        M.heavy_slam.frames = F("20_slam_wind", "21_slam_hit", "22_slam_rec");
        M.heavy_slash.frames = F("hs1_wind", ["hs2_mid", "hs3_hit"]); /* v0.8.225 橫斬不再和壓頂共用格（生圖 4 格） */
        M.sword_cleave.frames = F("20_slam_wind", ["21_slam_hit", "30_sweep_hit"], "31_sweep_rec");
        M.heavy_zone.frames = F("23_plunge_jump", "24_plunge_hit", "25_plunge_rec");
        M.heavy_thrust.frames = F("26_charge_wind", "27_charge_hit", "28_charge_rec");
        M.heavy_sweep.frames = F("29_sweep_wind", "30_sweep_hit", "31_sweep_rec");
        M.stance_switch.frames = F("35_draw_a", "36_draw_b", "37_draw_c"); /* 前搖仍是 A 姿態（35 兩邊資料夾都有），active 起點換成 B */
        M.stance_switch.windup = 0.75; M.stance_switch.burst = { sheet: "boss3bfx", row: 3, ox: 0, oy: 10, w: 560, dur: 0.6, anchor: "b" };
        S3.phaseSwitchMove = "stance_switch"; /* 進二階段真的播一次拔重劍（被打斷時直接換姿） */
        S3.stances.A.extras = ["20_hs_wind", "21_hs_hit", "22_hs_rec", "23_x_wind", "24_x_hold", "25_x_hit", "26_spin_wind", "27_spin_hit", "28_spin_rec", "29_dash_wind", "30_dash_hit", "31_dash_rec", "32_low_wind", "33_low_hit", "34_low_rec", "35_draw_a"];
        S3.stances.B.extras = ["20_slam_wind", "21_slam_hit", "22_slam_rec", "23_plunge_jump", "24_plunge_hit", "25_plunge_rec", "26_charge_wind", "27_charge_hit", "28_charge_rec", "29_sweep_wind", "30_sweep_hit", "31_sweep_rec", "35_draw_a", "36_draw_b", "37_draw_c"];
        /* 招牌大招：雙劍「寒川影殺」（一階段）、重劍「千鈞鎖脈」（二階段），57_gult.js g_s3a／g_s3b（v0.8.246 舊寒川十字／玄鐵龍捲程式與素材已刪） */
        S3.moves.u_cross = { name: "寒川影殺", ult: "g_s3a", damage: 0, windup: 0.6, active: 1.2, recover: 1.5 };
        S3.moves.u_tornado = { name: "千鈞鎖脈", ult: "g_s3b", damage: 0, windup: 0.5, active: 3.0, recover: 3.3 };
        S3.stances.A.extras = S3.stances.A.extras.concat(["61_ua_guard", "66_ua_pant", "67_ua_recoil", "74_ua_r1", "75_ua_r2", "77_ua_x"]);
        S3.stances.A.pool.push(["u_cross", 4]); S3.stances.B.poolP2.push(["u_tornado", 5]);
        S3.hpTriggers = [{ move: "u_cross", at: 0.5, phase: 1, stance: "A" }, { move: "u_tornado", at: 0.5, phase: 2, stance: "B" }];
        S3.sigMoves = [{ move: "u_cross", phase: 1, stance: "A" }, { move: "u_tornado", phase: 2, stance: "B" }];
        S3.fxSheets = ["boss3fx", "boss3bfx"]; S3.arcArt = "boss3fx"; S3.fxSheets.push("boss3ult", "cue", "land"); S3.fxSheets.push("boss3shadow", "boss3charge", "boss3fly", "gathergif"); /* v0.8.240 千鈞一擊專屬：boss3charge（0 聚光、1 劍閃、2 縱劈光柱、3 地裂）、boss3fly（0 飛劍、1 出劍閃、2 飛劍被彈碎、3 衝刺光痕） */ /* v0.8.216 新大招特效 */
        S3.stances.A.extras = S3.stances.A.extras.concat(["us1_strike1", "us2_strike2", "us3_strike3", "us4_strike4", "us5_crouch", "us6_back", "us7_dive", "us8_land", "ua2_wind2"]); /* v0.8.245 ua2 起手格 */
        S3.stances.B.extras = S3.stances.B.extras.concat(["qj1_dash", "qj2_stop", "qj3_raise", "qj4_peak", "qj5_cleave", "qj6_after", "hs1_wind", "hs3_hit", "uc8_command"]); /* v0.8.171 大招 */
        S3.swordRainArt = "boss3fx"; /* 劍雨用 boss3fx 列 3（無圖時退回程式畫） */
        S3.zoneArt = { fire: ["boss3bfx", 2] }; /* 戒律鎮壓地面區域用陣紋循環 */
        S3.layers = [
          { img: "arena3_ground", ground: true, par: 1, y: 455, h: 330, dim: 0.06 }, /* v0.8.61 竹林石台地面帶 */
          { img: "arena3_fg", fg: true, par: 1.35, y: 560, h: 250, alpha: 0.95, dim: 0.18 } /* v0.8.63 前景竹叢剪影 */
        ];
        S3.introName = "assets/boss3/name.webp"; /* v0.8.63 書法名牌「莫寒川」 */
        [1, 2, 3].forEach(n => { Stages[n].p2AtBurst = true; }); /* v0.8.210 二階段曲（與第 3 關換重劍）等導演演出「爆發」那一刻才切（原本靠 p2Movie 欄位判斷） */
        /* v0.8.68 Boss 專屬音效（ElevenLabs b3_*）：招式 sfx {w 前搖, a 出招, h 連擊每下}；zone＝戒律陣紋生成時的低鳴 */
        S3.sfx = { zone: ["b3_seal", 0.75], introSwirl: ["b3_spin", 0.8], introLand: ["b3_cross", 0.85] };
        [["slash1", { a: "b3_twin" }], ["exclusive_combo", { h: "b3_cross" }], ["exclusive_feint", { a: "b3_cross" }], ["slash2", { a: "b3_spin" }], ["dash_rush", { a: "b3_dash" }], ["thrust_peril", { a: "b3_dash" }], ["sweep_peril", { a: "b3_low" }], ["grab_peril", { a: "b3_rain" }],
         ["heavy_slam", { a: "b3_heavy" }], ["heavy_slash", { a: "b3_heavy" }], ["sword_cleave", { h: "b3_heavy" }], ["heavy_zone", { a: "b3_plunge" }], ["heavy_thrust", { a: "b3_charge" }], ["heavy_sweep", { a: "b3_sweep" }], ["stance_switch", { a: "b3_draw" }]].forEach(([k, s]) => { if (M[k]) M[k].sfx = s; });
        const A0 = { sheet: "boss3fx", row: 0, ox: 140, oy: -150, w: 380, dur: 0.3 };
        M.slash1.fxAct = A0;
        M.exclusive_feint.fxAct = A0;
        M.exclusive_combo.fxHit = { sheet: "boss3fx", row: 0, ox: 130, oy: -140, w: 360, dur: 0.24, rot: 0.55 };
        M.slash2.fxAct = { sheet: "boss3fx", row: 1, ox: 0, oy: -120, w: 560, h: 330, dur: 0.4 };
        M.dash_rush.fxAct = { sheet: "boss3fx", row: 2, ox: 160, oy: -150, w: 620, h: 260, dur: 0.34 };
        M.thrust_peril.fxAct = { sheet: "boss3fx", row: 2, ox: 220, oy: -150, w: 640, h: 260, dur: 0.32 };
        M.sweep_peril.fxAct = { sheet: "boss3fx", row: 0, ox: 120, oy: -45, w: 600, h: 260, dur: 0.48 };
        const B0 = { sheet: "boss3bfx", row: 0, ox: 150, oy: -170, w: 440, dur: 0.32, alpha: 0.85 }, B1 = { sheet: "boss3bfx", row: 1, ox: 230, oy: 18, w: 400, dur: 0.5, anchor: "b", alpha: 0.85 };
        M.heavy_slam.fxAct = [B0, B1];
        M.heavy_slash.fxAct = [B0, Object.assign({}, B1, { w: 360, alpha: 0.8 })];
        M.sword_cleave.fxHit = [B0, B1];
        M.heavy_zone.fxAct = [{ sheet: "boss3bfx", row: 1, ox: 60, oy: 18, w: 520, dur: 0.55, anchor: "b" }];
        M.heavy_thrust.fxAct = [{ sheet: "boss3bfx", row: 1, ox: 90, oy: 18, w: 380, dur: 0.45, anchor: "b", alpha: 0.85 }];
        M.heavy_sweep.fxAct = { sheet: "boss3bfx", row: 0, ox: 130, oy: -70, w: 720, h: 330, dur: 0.5 };
      })();
      /* ===== v0.8.23 第 5 關 九幽魔狼：一階段小狼（A）→ 仰天長嘯蛻變 → 二階段大狼（B）。美術到位前用程式畫的野獸頂替 =====
         動作格沿用人形 16 格命名：07 伏身、08 蓄力撲、09 揮爪、10 收招、11 空中撲咬、12 落地、13 甩尾旋掃、14 長嘯、15 hurt、16 stagger */
      (function () {
        const S5 = Stages[5];
        S5.name = "九幽魔狼"; S5.bg = "arena5"; S5.arenaName = "荒原殘陽";
        S5.realmBadge = "妖王初期・九幽魔煞兇獸";
        const M = {};
        const FR = (w, a, r) => ({ windup: w, active: a, recover: r });
        /* --- 小狼（快、低、打了就跑） --- */
        M.s_bite = { fxAct: { sheet: "wolf", row: 1, ox: 120, oy: -85, w: 280, dur: 0.26 }, kick: 0.12, name: "幽影撕咬", windup: 0.40, active: 0.12, recover: 0.22, range: 150, lunge: 520, damage: 120, parryPostureDmg: 16 };
        M.s_bite2 = { fxHit: { sheet: "wolf", row: 1, ox: 110, oy: -85, w: 240, dur: 0.22 }, kickHit: 0.08, name: "連環撕咬", isCombo: true, comboTotalHits: 2, comboInterval: 0.16, comboDamagePerHit: 85, windup: 0.38, active: 0.45, recover: 0.30, range: 155, lunge: 420, damage: 100, parryPostureDmg: 14 };
        M.s_claw3 = { kickHit: 0.08, fxHit: { sheet: "wolf", row: 0, ox: 110, oy: -90, w: 300, dur: 0.25 }, name: "血爪三連", isCombo: true, comboTotalHits: 3, comboInterval: 0.18, comboDamagePerHit: 80, windup: 0.42, active: 0.62, recover: 0.34, range: 160, lunge: 420, damage: 110, parryPostureDmg: 14 };
        M.s_pounce = { fxLand: 0.45, kick: 0.1, name: "疾撲 (閃開，或起跳踩頭)", isLeap: true, leapH: 130, leapMax: 460, windup: 0.42, active: 0.36, recover: 0.42, range: 150, lunge: 0, damage: 150, parryPostureDmg: 16 };
        M.s_rush = { fxAct: { sheet: "wolf", row: 0, ox: 150, oy: -90, w: 440, dur: 0.3 }, kick: 0.22, name: "【危】狂暴衝撲 (前閃看破)", isPerilous: true, perilType: "thrust", windup: 0.60, active: 0.20, recover: 0.55, range: 300, lunge: 980, damage: 300 };
        M.s_tail = { fxAct: { sheet: "wolf2", row: 0, ox: 20, oy: -40, w: 620, h: 280, dur: 0.45, alpha: 0.85 }, kick: 0.15, name: "【危】甩尾旋斬 (起跳踩頭)", isPerilous: true, perilType: "sweep", windup: 0.60, active: 0.22, recover: 0.50, range: 230, lunge: 240, damage: 260 };
        M.s_shadow = { fxVanish: { sheet: "boss5intro", row: 2, ox: 0, oy: -80, w: 420, dur: 0.5 }, fxAppear: { sheet: "boss5intro", row: 3, ox: 0, oy: -80, w: 420, dur: 0.5 }, name: "幽影閃 (繞背)", isTeleport: true, teleportBehind: true, teleportDelay: 0.30, teleportText: "【幽影閃】", teleportColor: "#c084fc", windup: 0.50, active: 0.12, recover: 0.34, range: 150, lunge: 300, damage: 130, parryPostureDmg: 14 };
        M.s_decoy = { name: "幽影殘像 (真身在另一側)", isTeleport: true, teleportBehind: true, teleportDelay: 0.5, teleportText: "【幽影殘像】", teleportColor: "#f87171", kick: 0.12, fxVanish: [{ sheet: "boss5intro", row: 2, ox: 0, oy: -80, w: 420, dur: 0.5 }, { sheet: "boss5flame", row: 3, ox: 0, oy: -85, w: 440, dur: 0.9, alpha: 0.8 }], fxAppear: { sheet: "boss5intro", row: 3, ox: 0, oy: -80, w: 420, dur: 0.5 }, windup: 0.85, active: 0.12, recover: 0.30, range: 150, lunge: 360, damage: 140, parryPostureDmg: 14 };
        M.backstep = { name: "後撤", isMobility: true, frames: { windup: "04_walk2", active: "04_walk2", recover: "01_idle1" }, windup: 0.08, active: 0.24, recover: 0.08, range: 0, lunge: -1000, damage: 0 };
        M.dash_in = { name: "衝步", isMobility: true, frames: { windup: "03_walk1", active: "03_walk1", recover: "01_idle1" }, windup: 0.10, active: 0.20, recover: 0.05, range: 0, lunge: 1250, damage: 0 };
        M.s_rage = { kickHit: 0.1, name: "嗜血狂亂 (霸體)", isRage: true, armor: true, isCombo: true, comboTotalHits: 4, comboInterval: 0.16, comboDamagePerHit: 80, windup: 0.50, active: 0.78, recover: 0.55, range: 165, lunge: 460, damage: 120, parryPostureDmg: 18 };
        /* --- 蛻變（不是攻擊：長嘯 1.4 秒脹大，active 起點換成大狼，震退） --- */
        M.transform = { name: "九幽狼王・覺醒", isSwitch: true, isTransform: true, armor: true, switchText: { B: "〔九幽狼王・覺醒〕" }, frames: { windup: ["59_s_howl"], active: ["56_b_howl"], recover: ["56_b_howl"] }, windup: 1.4, active: 0.4, recover: 0.7, range: 0, lunge: 0, damage: 0 };
        /* --- 大狼（慢、重、大範圍；range 含半個身長） --- */
        M.b_swipe = { kick: 0.35, fxAct: { sheet: "wolf", row: 0, ox: 200, oy: -210, w: 640, dur: 0.34 }, name: "巨爪橫掃", windup: 0.62, active: 0.18, recover: 0.55, range: 330, lunge: 220, damage: 210, parryPostureDmg: 28 };
        M.b_stomp = { kickHit: 0.3, name: "地面連錘", isCombo: true, comboTotalHits: 3, comboInterval: 0.30, comboDamagePerHit: 110, fxHit: { sheet: "wolf2", row: 1, ox: 260, oy: 60, w: 600, dur: 0.5, anchor: "b", alpha: 0.9 }, windup: 0.60, active: 1.0, recover: 0.55, range: 320, lunge: 300, damage: 160, parryPostureDmg: 20 };
        M.b_leap = { kick: 0.3, name: "【危】巨狼躍壓 (閃開，或起跳踩頭)", isLeap: true, fxLand: true, isPerilous: true, perilType: "leap", leapH: 230, leapMax: 640, windup: 0.75, active: 0.60, recover: 0.80, range: 300, lunge: 0, damage: 300, parryPostureDmg: 22 };
        M.b_howl = { kick: 0.25, fxAct: { sheet: "wolf", row: 3, ox: 260, oy: -250, w: 900, dur: 0.7 }, name: "咆哮震波 (霸體・震退)", armor: true, pushback: 900, windup: 0.65, active: 0.15, recover: 0.50, range: 420, lunge: 0, damage: 90, parryPostureDmg: 20 };
        M.b_bone = { name: "白骨刺陣", isZone: true, zoneType: "bone", zoneWidth: 320, zoneDuration: 2.4, zoneDamagePerSec: 150, zoneTargetPlayer: true, frames: { windup: ["14_cast"], active: ["57_b_summon"], recover: ["47_bs_rec"] }, windup: 0.55, active: 0.20, recover: 0.50, range: 300, lunge: 0, damage: 120 };
        M.b_bite = { kick: 0.4, name: "【危】噬魂吞咬 (極限側閃)", isPerilous: true, perilType: "grab", fxAct: { sheet: "wolf", row: 1, ox: 300, oy: -190, w: 560, dur: 0.36 }, windup: 0.70, active: 0.16, recover: 0.75, range: 260, lunge: 0, damage: 350 };
        M.b_tail = { kick: 0.25, fxAct: { sheet: "wolf2", row: 0, ox: 40, oy: -70, w: 1150, h: 520, dur: 0.5, alpha: 0.9 }, name: "【危】魔尾裂風掃 (起跳踩頭)", isPerilous: true, perilType: "sweep", windup: 0.60, active: 0.24, recover: 0.62, range: 360, lunge: 260, damage: 300 };
        M.b_rush = { kick: 0.25, name: "巨狼衝撞 (跳躍越過)", isCharge: true, armor: true, chargeSpeed: 720, windup: 0.70, active: 0.70, recover: 0.90, range: 260, lunge: 720, damage: 260, parryPostureDmg: 24 };
        M.b_rage = { kickHit: 0.15, fxHit: { sheet: "wolf", row: 0, ox: 220, oy: -200, w: 700, dur: 0.3 }, name: "血海狼嚎・亂爪 (霸體)", isRage: true, armor: true, isCombo: true, comboTotalHits: 3, comboInterval: 0.26, comboDamagePerHit: 130, windup: 0.70, active: 0.95, recover: 0.70, range: 340, lunge: 320, damage: 220, parryPostureDmg: 26 };
        M.b_breath = { name: "魔焰獸玉 (瞬步穿到狼後方才躲得掉)", isZone: true, zoneType: "beam", zoneDx: 925, zoneWidth: 1500, zoneDuration: 2.65, zoneDamagePerSec: 260, zoneWarn: 0.05, zoneTall: true, zoneNoDraw: true, zoneFacing: true, kick: 0.5, hintKey: "tg_beam", hintText: "【魔焰獸玉】火柱又高又長，跳不過也退不掉：趁它後縮蓄力時，用瞬步衝到狼身後！",
          beam: { orbDx: 180, orbDy: -250, mx: 240, my: -280, w: 1500, h: 1250, mouthW: [[194, -150], [180, -250], [180, -250], [136, -380]], mouthA: [[236, -286]] }, /* 嘴部座標（相對腳底中心，圖朝右；每格關鍵格量得）；mouthW＝前搖各格、mouthA＝噴射各格；mx／my＝火柱起點 */
          frames: { windup: ["64_br_deep", "65_br_g1", "66_br_g2", "67_br_coil2"], active: ["69_br_fire2"], recover: ["63_br_rec"] }, windup: 2.3, active: 4.2, recover: 1.1, range: 900, lunge: 0, damage: 0 };
        Object.values(M).forEach(m => { if (m.range) m.range = Math.round(m.range * CHAR_K); });
        S5.moves = M;
        const SFX = { s_bite: { w: "w_snarl", a: "w_snap" }, s_bite2: { w: "w_snarl", h: "w_snap" }, s_claw3: { w: "w_snarl", h: "w_claw" }, s_pounce: { w: "w_snarl", a: "w_bark" }, s_rush: { w: "w_snarl", a: "w_bark" }, s_tail: { w: "w_snarl", a: "w_claw" }, s_shadow: { a: "w_claw" }, s_decoy: { w: "w_snarl", a: "w_snap" }, s_rage: { w: "w_howl", a: "w_bark" }, backstep: { a: "w_claw" }, dash_in: { a: "w_claw" },
          b_swipe: { w: "m_growl", a: "m_swipe" }, b_stomp: { w: "m_growl", h: "m_stomp" }, b_howl: { a: "m_roar" }, b_breath: { w: "m_growl", a: "m_roar" }, b_bone: { w: "m_growl" }, b_leap: { w: "m_growl", a: "m_roar" }, b_bite: { w: "m_growl", a: "m_bite" }, b_tail: { w: "m_growl", a: "m_swipe" }, b_rush: { w: "m_growl", a: "m_roar" }, b_rage: { w: "m_howl", h: "m_swipe" }, transform: { w: "w_howl" } };
        Object.keys(SFX).forEach((k) => { if (M[k]) M[k].sfx = SFX[k]; }); /* v0.8.34 狼的招式音效：w＝前搖、a＝出招、h＝連擊每一下 */
        S5.sigMove = "b_breath"; /* v0.8.163 大招測試用：第 5 關招牌大招＝魔焰獸玉 */
        S5.dfmK = 0.35; /* 變形強度：使用者要求輕微（原 1.0 太誇張）*/ S5.fxSheets = ["wolf", "wolf2", "land", "flame", "boss5intro", "boss5morph", "boss5flame", "boss5beam", "boss5charge", "cue"]; S5.cueArt = true; S5.zoneArt = { bone: ["wolf2", 2, "up"], flame: ["boss5flame", 1, "flat"] }; S5.landArt = ["wolf2", 3]; /* v0.8.82 第二張專屬特效圖：0 甩尾魂焰弧、1 錘地震波、2 白骨刺（1～3 循環）、3 落地衝擊 */ S5.hpTriggers = [{ move: "b_breath", at: 0.5, phase: 2, stance: "B" }]; /* 魔焰獸玉：二階段血量剩一半時必放一次（使用者：打贏了都沒看到），之後照一般招式池 */ S5.stanceByPhase = { 1: "A", 2: "B" }; S5.transformMove = "transform"; S5.transformGrow = 2.67; /* v0.8.82 小狼放大 0.64→0.72，脹大倍數 3.0×0.64/0.72 讓蛻變終點大小不變 */ /* 蛻變時小狼脹大的倍數（接近大狼／小狼體型比） */
        /* v0.8.79 第 5 關分層場景：荒原殘陽地面帶＋前景剪影（參數同第 2 關） */
        S5.layers = [
          { img: "arena5_ground", ground: true, par: 1, y: 455, h: 330, dim: 0.08 },
          { img: "arena5_fg", fg: true, par: 1.35, y: 560, h: 250, alpha: 0.95, dim: 0.15 }
        ];
        S5.art25d = { sky: "arena5_25d_sky", mid: "arena5_25d_mid", floor: "arena5_25d_floor", fg: "arena5_fg" };
        S5.stances = {
          A: { sprite: "boss5", extras: ["20_bite_crouch", "23_pounce_fly", "43_sb_rec", "48_sp_coil", "49_sp_rise", "50_sp_dive", "51_sp_land", "53_sr_dart", "54_sr_skid", "59_s_howl"], stride: 170, speed: 430, walkSeq: ["03_walk1", "04_walk2", "05_walk3", "06_walk4"], spriteScale: 0.72, hurtHalf: 45, bodyW: 165, bodyH: 70, rageMove: "s_rage",
            pool: [["s_bite", 16], ["s_bite2", 14], ["s_claw3", 13], ["s_bite+backstep", 6, "mobility"], ["s_pounce+backstep", 6, "mobility"], ["dash_in+s_bite", 7, "chase"], ["s_rush", 8], ["s_tail", 8], ["s_shadow+s_bite", 5, "chase"], ["s_decoy", 5]] /* v0.8.295 移動類（後跳、衝刺、化影、分身）46%→33%（HANDOFF：小狼閃身偏多） */,
            far: ["dash_in+s_bite", "s_pounce"], farP2: [] },
          B: { sprite: "boss5b", stride: 330, speed: 250, /* 大狼：站立與走路只用外觀一致（無骨腿）的格子，避免 AI 生圖各格骨腿有無不同而閃爍 */
            extras: ["43_bw_rec", "47_bs_rec", "56_b_howl", "57_b_summon", "63_br_rec", "64_br_deep", "65_br_g1", "66_br_g2", "67_br_coil2", "68_br_lunge", "69_br_fire2"], walkSeq: ["03_walk1", "04_walk2", "05_walk3", "06_walk4"], spriteScale: 1.05, hurtHalf: 230, bodyW: 520, bodyH: 300, rageMove: "b_rage",
            pool: [["b_swipe", 16], ["b_stomp", 12], ["b_howl", 9, "push"], ["b_bite", 9], ["b_tail", 9], ["b_leap", 12, "mobility"], ["b_rush", 8, "chase"], ["b_breath", 10]],
            far: ["b_rush", "b_leap"], farP2: [] }
        };
      })();
      /* v0.8.99 第 1 關改影片過場（日式賽璐璐風，使用者用 Gemini 生；舊的崖頂剪影躍下演出停用） */
      Stages[1].introName = "assets/boss1/name.webp"; Stages[1].spriteExtras = ["20_jump", "36_tq_wind", "37_tq_hit", "38_tq_rec", "39_cb_wind", "40_cb_h1", "41_cb_h2", "42_cb_rec", "43_dl_hold", "44_dl_hit", "45_tw_wind", "46_tw_rel", "47_tw_catch", "48_sp_wind", "49_sp_hit", "50_sp_rec", "51_ch_wind", "52_ch_run", "53_ch_stop", "54_sh_vanish", "55_sh_strike", "21_fall", "22_land", "23_rise", "24_chop_wind", "25_chop_hit", "26_chop_rec", "27_thr_wind", "28_thr_hit", "29_thr_rec", "30_swp_wind", "31_swp_hit", "32_swp_rec", "33_leap_crouch", "34_leap_air", "35_leap_land"];
Stages[5].introName = "assets/boss5/name.webp";
Stages[1].sprite = "boss1"; /* 有 sprite 的關卡使用 assets/<sprite>/ 圖片 */
      /* 第 1 關二階段新招（只出現在二階段隨機池）：戈擲（長柄投射物）、衝鋒（直線突進，可跳躍越過） */
      Stages[1].moves.halberd_throw = { name: "神衛擲戈 (可折射)", isRanged: true, bulletCount: 1, bulletSpeed: 1050, bulletTrajectory: "linear", bulletKind: "halberd", bulletColor: "#f59e0b", windup: 0.55, active: 0.20, recover: 0.55, range: 700, lunge: 0, damage: 170, parryPostureDmg: 22 };
      Stages[1].moves.charge_rush = { name: "神衛衝鋒 (跳躍越過)", isCharge: true, armor: true, chargeSpeed: 760, windup: 0.70, active: 0.60, recover: 0.85, range: 150, lunge: 760, damage: 230, parryPostureDmg: 24 };
      /* ===== v0.8.0 第 1 關改為完整版的王：跳躍、後撤、衝步、繞背、延遲補刀、震退、怒氣，並依玩家打法調整招式 ===== */
      (function () {
        const M = Stages[1].moves;
        M.charge_rush.chainOnHit = true; /* 衝鋒命中才接追擊 */
        /* M2 統領四招三拍關鍵格（v0.8.46 生圖）：起手要一眼認出是哪一招 */
        M.slash1.frames = { windup: "24_chop_wind", active: "25_chop_hit", recover: "26_chop_rec" };
        M.slash2.windup = 0.36; /* v0.8.80 依戰鬥規範：開場招 ≥0.35（原 0.32） */
        M.thrust_peril.frames = { windup: "27_thr_wind", active: "28_thr_hit", recover: "29_thr_rec" };
        M.sweep_peril.frames = { windup: "30_swp_wind", active: "31_swp_hit", recover: "32_swp_rec" };
        M.leap_slam = { name: "【危】神衛躍斬 (閃開，或起跳踩頭)", isLeap: true, isPerilous: true, perilType: "leap", leapH: 250, frames: { windup: "33_leap_crouch", active: "34_leap_air", recover: "35_leap_land" }, windup: 0.72, active: 0.55, recover: 0.78, range: 190, lunge: 0, damage: 280, parryPostureDmg: 22 };
        M.backstep = { name: "神衛後撤", isMobility: true, frames: { windup: "04_walk2", active: "04_walk2", recover: "01_idle1" }, windup: 0.10, active: 0.28, recover: 0.10, range: 0, lunge: -900, damage: 0 };
        M.dash_in = { name: "神衛衝步", isMobility: true, frames: { windup: "03_walk1", active: "03_walk1", recover: "01_idle1" }, windup: 0.12, active: 0.22, recover: 0.06, range: 0, lunge: 1100, damage: 0 };
        M.combo_delay = { name: "神衛斷雲連戟・遲刃 (最後一刀慢半拍)", isCombo: true, pose: "thrust", comboTotalHits: 3, comboInterval: 0.22, comboLastDelay: 0.36, comboDamagePerHit: 110, windup: 0.44, active: 1.15, recover: 0.45, range: 185, lunge: 380, damage: 130, parryPostureDmg: 16 };
        M.shock_push = { name: "神衛震戟 (霸體・震退)", armor: true, pushback: 780, windup: 0.52, active: 0.14, recover: 0.55, range: 215, lunge: 120, damage: 90, parryPostureDmg: 18 };
        M.shadow_strike = { name: "神衛影遁斬 (繞背)", isTeleport: true, teleportBehind: true, teleportDelay: 0.4, teleportText: "【神衛影遁】", teleportColor: "#f87171", windup: 0.62, active: 0.13, recover: 0.38, range: 175, lunge: 260, damage: 170, parryPostureDmg: 20 };
        M.rage_chain = { name: "神衛怒煞連戟 (霸體)", isRage: true, armor: true, isCombo: true, pose: "thrust", comboTotalHits: 3, comboInterval: 0.18, comboDamagePerHit: 105, windup: 0.60, active: 0.75, recover: 0.65, range: 195, lunge: 420, damage: 200, parryPostureDmg: 24 };
        /* v0.8.81 其餘七招三拍關鍵格（生圖 4×5，縮放 1.13 對齊 v0.8.46 關鍵格）；陣列＝active 期間依進度平均切換 */
        const F1 = (w, a, r) => ({ windup: w, active: a, recover: r });
        M.slash2.frames = F1("36_tq_wind", "37_tq_hit", "38_tq_rec");
        if (M.exclusive_combo) M.exclusive_combo.frames = F1("39_cb_wind", ["40_cb_h1", "41_cb_h2"], "42_cb_rec");
        M.combo_delay.frames = F1("39_cb_wind", ["40_cb_h1", "41_cb_h2", "43_dl_hold", "44_dl_hit", "44_dl_hit"], "42_cb_rec"); /* 第三刀前定在高舉停頓格 */
        M.rage_chain.frames = F1("39_cb_wind", ["40_cb_h1", "41_cb_h2", "44_dl_hit"], "42_cb_rec");
        M.halberd_throw.frames = F1("45_tw_wind", "46_tw_rel", "47_tw_catch");
        M.shock_push.frames = F1("48_sp_wind", "49_sp_hit", "50_sp_rec");
        M.charge_rush.frames = F1("51_ch_wind", "52_ch_run", "53_ch_stop");
        M.shadow_strike.frames = F1("54_sh_vanish", "55_sh_strike", "42_cb_rec");
        /* v0.8.122 第 1 關位移／瞬移招掛生圖（暫用同關 land 特效圖：列 0 紅環、列 1 煙塵；之後可換 Gemini 專屬圖，只改這裡的 sheet／row） */
        M.dash_in.fxAct = { sheet: "land", row: 1, ox: -30, oy: 8, w: 300, dur: 0.5, anchor: "b" };
        M.backstep.fxAct = { sheet: "land", row: 1, ox: 0, oy: 8, w: 300, dur: 0.5, anchor: "b" };
        M.shadow_strike.fxVanish = { sheet: "boss1fx2", row: 2, ox: 0, oy: -165, w: 470, dur: 0.55 }; /* v0.8.123 Gemini 專屬圖 boss1fx2：列 0 擲戈飛行、列 1 擲戈命中、列 2 影遁消失、列 3 影遁現身 */
        M.shadow_strike.fxAppear = { sheet: "boss1fx2", row: 3, ox: 0, oy: -180, w: 470, dur: 0.55 };
        Stages[1].bulletArts = { halberd: { sheet: "boss1fx2", row: 0, frames: [0, 1, 2, 3], fps: 12, w: 290, tipX: 234, tipY: 129, hitRow: 1, hitW: 320 } };
        Stages[1].fxSheets = (Stages[1].fxSheets || []).concat(["boss1fx2"]);
        Stages[1].sfxClass = "heavy"; Stages[1].sfxPitch = 0.94; /* v0.8.123 武器類別音效：長戈＝重武器，音高略壓低 */
        Stages[1].pool = [
          ["slash1", 14, "break"], ["slash2", 9], ["exclusive_combo", 11], ["combo_delay", 11], ["thrust_peril", 9], ["sweep_peril", 8],
          ["leap_slam", 16, "mobility"], ["dash_in+slash2", 8, "chase"], ["dash_in+combo_delay", 5, "chase"],
          ["backstep+halberd_throw", 9, "ranged"], ["shock_push", 8, "push"]
        ];
        const P1full = Stages[1].pool; /* v0.8.183 教學關減法：一階段只留基本招＋三種危招（招架、跳、看破、側閃躍斬），遲刃、擲戈、震退、怒氣連戟留到二階段 */
        Stages[1].pool = [["slash1", 16], ["slash2", 12], ["exclusive_combo", 12], ["thrust_peril", 10], ["sweep_peril", 9], ["leap_slam", 12, "mobility"], ["dash_in+slash2", 9, "chase"]];
        Stages[1].noReader = true; Stages[1].rageP2Only = true;
        Stages[1].poolP2 = P1full.concat([
          ["charge_rush+thrust_peril", 10, "chase"], ["leap_slam+slash2", 8, "mobility"], ["shadow_strike+exclusive_combo", 8, "chase"]
        ]);
        /* v0.8.160 招牌大招「血煞焚岳戟」（55_ult.js，設計卡見 HANDOFF 第〇節）：只在二階段；血條剩一半必放一次，之後偶爾出現 */
        Stages[1].moves.u_fire = { name: "血煞焚岳戟", ult: "b1fire", damage: 0, windup: 0.9, active: 4.1, recover: 3.35 };
        Stages[1].poolP2.push(["u_fire", 5]);
        Stages[1].hpTriggers = [{ move: "u_fire", at: 0.5, phase: 2 }];
        Stages[1].sigMove = "u_fire"; /* v0.8.163 大招測試用：各關招牌大招 */
        Stages[1].spriteExtras = (Stages[1].spriteExtras || []).concat(["61_u_raise", "62_u_pause", "63_u_stab", "65_u_cross", "66_u_roar", "67_u_rest", "68_u_pull"]);
        Stages[1].fxSheets = Stages[1].fxSheets.concat(["boss1ult", "boss1ult2", "cue", "b1lowgif", "b1tallgif"]); /* v0.8.247 GIF 版火牆 */
        Stages[1].farMoves = ["halberd_throw", "dash_in+slash2", "leap_slam"];
        Stages[1].farMovesP2 = ["charge_rush+thrust_peril", "shadow_strike"];
        Stages[1].rageMove = "rage_chain"; Stages[1].rageEvery = 0.2; /* 每損失 20% 氣血累積滿怒氣 */
      })();

      /* ===== 第 9 關 心魔・墨塵（原型）：鏡像墨塵、依玩家習慣調整 ===== */
      Stages[9].mirror = true;
      Stages[9].artId = 9;
      Stages[9].moves = {
        slash_combo: { name: "青雲斬・三連", isCombo: true, comboTotalHits: 3, comboInterval: 0.20, comboDamagePerHit: 95, fxHit: { sheet: "boss9fx", row: 0, ox: 115, oy: -135, w: 380, dur: 0.24 }, windup: 0.42, active: 0.62, recover: 0.50, range: 185, lunge: 300, damage: 285, parryPostureDmg: 20 },
        counter_stance: { name: "反制架式", isCounter: true, windup: 0.18, active: 1.5, recover: 0.45, range: 0, lunge: -160, damage: 0 },
        counter_slash: { name: "彈刀反擊", fxAct: { sheet: "boss9fx", row: 0, ox: 120, oy: -135, w: 410, dur: 0.26 }, windup: 0.22, active: 0.14, recover: 0.55, range: 200, lunge: 420, damage: 150, parryPostureDmg: 22 },
        dash_strike: { name: "瞬步突襲", fxAct: { sheet: "boss9fx", row: 0, ox: 125, oy: -135, w: 400, dur: 0.26 }, windup: 0.40, active: 0.16, recover: 0.50, range: 230, lunge: 1000, damage: 170, parryPostureDmg: 20 },
        heavy: { name: "蓄力重斬", armor: true, fxAct: { sheet: "boss9fx", row: 0, ox: 125, oy: -140, w: 460, dur: 0.30 }, windup: 0.75, active: 0.18, recover: 0.70, range: 210, lunge: 300, damage: 260, parryPostureDmg: 26 },
        heal: { name: "回生酒", isHeal: true, windup: 0.20, active: 1.2, recover: 0.40, range: 0, lunge: 0, damage: 0 },
        sword_wave: { name: "劍氣", isRanged: true, bulletCount: 1, bulletSpeed: 900, bulletTrajectory: "linear", bulletColor: "#f87171", windup: 0.38, active: 0.20, recover: 0.50, range: 700, lunge: 0, damage: 120, parryPostureDmg: 18 },
        predict: { name: "預判落點", isTeleport: true, teleportBehind: true, teleportDelay: 0.18, fxAct: { sheet: "boss9fx", row: 0, ox: 110, oy: -135, w: 390, dur: 0.25 }, windup: 0.42, active: 0.15, recover: 0.50, range: 180, lunge: 200, damage: 160, parryPostureDmg: 20 },
        grab_peril: { name: "【危】一劍青雲 (極限側閃)", ultimate: true, isPerilous: true, perilType: "grab", fxAct: { sheet: "boss9fx", row: 3, ox: 0, oy: -120, w: 420, dur: 0.38 }, windup: 0.80, active: 0.18, recover: 0.70, range: 170, lunge: 0, damage: 330 },
        wave_triple: { name: "鏡刃三連 (可折射)", isRanged: true, bulletCount: 3, bulletGap: 0.32, bulletSpeed: 880, bulletTrajectory: "linear", bulletColor: "#f87171", windup: 0.44, active: 0.85, recover: 0.48, range: 720, lunge: 0, damage: 110, parryPostureDmg: 18 },
        thrust_peril: { name: "【危】問心貫刺 (前閃看破)", pose: "thrust", isPerilous: true, perilType: "thrust", fxAct: { sheet: "boss9fx", row: 0, ox: 145, oy: -125, w: 460, dur: 0.28 }, windup: 0.62, active: 0.18, recover: 0.60, range: 310, lunge: 1020, damage: 340 },
        sweep_peril: { name: "【危】鏡湖斷月掃 (起跳踩頭)", pose: "sweep", isPerilous: true, perilType: "sweep", fxAct: { sheet: "boss9fx", row: 0, ox: 110, oy: -55, w: 540, dur: 0.34 }, windup: 0.64, active: 0.22, recover: 0.58, range: 265, lunge: 300, damage: 310 },
        mirror_feint: { name: "遲刃・回心斬 (慢半拍)", isFeint: true, feintPauseAt: 0.44, feintPauseDur: 0.32, fxAct: { sheet: "boss9fx", row: 0, ox: 120, oy: -135, w: 440, dur: 0.28 }, windup: 0.62, active: 0.16, recover: 0.48, range: 220, lunge: 360, damage: 220, parryPostureDmg: 28 },
        mirror_rush: { name: "無影連斬・五式", isCombo: true, comboTotalHits: 5, comboInterval: 0.19, comboLastDelay: 0.32, comboDamagePerHit: 75, fxHit: { sheet: "boss9fx", row: 0, ox: 115, oy: -135, w: 390, dur: 0.22 }, windup: 0.44, active: 1.15, recover: 0.55, range: 200, lunge: 360, damage: 375, parryPostureDmg: 15 }
      };
      Object.values(Stages[9].moves).forEach(m => { if (m.range) m.range = Math.round(m.range * CHAR_K); });
      Stages[9].dialogue = {
        pre: [
          { speaker: "墨塵", text: "……營火的倒影，怎麼自己站起來了。", role: "mochen" },
          { speaker: "心魔・墨塵", text: "你一路斬了那麼多人，還沒問過自己，為什麼揮劍。", role: "boss" },
          { speaker: "墨塵", text: "（握緊劍柄）不必答你。劍下見分曉。", role: "mochen" }
        ],
        post: [
          { speaker: "心魔・墨塵", text: "……原來你早就知道答案。", role: "boss" },
          { speaker: "墨塵", text: "（光點盡數沒入劍身）是。所以我不再怕你。", role: "mochen" }
        ]
      };

      /* ===== v0.8.83 M3 第 4 關 萬劍古靈（灰盒）：部位 Boss（引擎在 53_parts.js；設計卡見 HANDOFF「第 4 關 萬劍古靈 設計卡」） =====
         一階段：古靈本體在背景不可打，只有兩隻巨手＋巨劍；巨劍插地露出劍柄封印，只有蓄力斬斬得斷，斬斷三道進二階段。
         二階段：劍魂核心（一般 Boss AI、彈刀戰），架勢滿處決即結束（execKill）；巨手退到兩側偶爾壓掌。 */
      {
        const S4 = Stages[4];
        S4.name = "萬劍古靈"; S4.maxHp = 2400; S4.maxPosture = 120; S4.deathblows = 2;
        S4.execKill = 2; /* v0.8.90 二階段人形劍魂：處決 2 次才擊敗 */
        S4.sprite = "boss4s"; S4.spriteExtras = ["20_spin_wind", "21_spin_hit", "22_sweep_wind", "23_fly_launch", "24_rain_wind", "25_spin_rec", "51_desc_a", "52_desc_b", "53_desc_c", "54_desc_d"]; /* v0.8.90 二階段人形古靈（動作表 16 格：03/04 飄移、20/21 旋斬） */
        S4.camZoomP = { 1: 0.85, 2: 0.92 }; /* 鏡頭依階段縮放 */
        S4.parts = {
          seals: 3, handPosture: 100,
          moves: { /* 一階段部位招式（時間單位秒；不受卷二加速影響，數字即實際值） */
            sky:    { name: "天劍斬落", windup: 1.0, track: 0.7, active: 0.14, stuck: 2.0, pull: 0.45, w: 150, damage: 260, unblockable: true },
            sweep:  { name: "【危】橫掃千軍", windup: 0.8, active: 0.5, span: 1500, damage: 280, isPerilous: true, perilType: "sweep" },
            palm:   { name: "劍落", windup: 1.0, track: 0.65, active: 0.12, rest: 1.5, lift: 0.45, r: 150, damage: 220, unblockable: true },
            finger: { name: "劍氣三連", windup: 0.6, count: 3, gap: 0.4, speed: 820, rest: 1.4, recover: 0.45, damage: 110 },
            rain:   { name: "萬劍歸宗", windup: 0.6, waves: 3, per: 5, gap: 0.75, warn: 0.8, r: 62, recover: 0.5, damage: 140, unblockable: true },
            grab:   { name: "【危】劍陣橫穿", windup: 0.85, active: 0.38, span: 1300, rest: 1.4, lift: 0.4, damage: 300, isPerilous: true, perilType: "grab" },
            pincer: { name: "【危】雙劍合圍", windup: 0.9, active: 0.8, span: 1280, /* v0.8.138 active 0.42→0.8：劍飛過的速度約 3000→1600px/s，劍從場邊飛到你身上約 0.4 秒（原 0.21 秒，看到才跳來不及）；另有落地寬限 0.13 秒 */ rest: 1.4, lift: 0.4, damage: 260, isPerilous: true, perilType: "sweep" },
            plant:  { name: "古靈失衡", windup: 0.5, active: 0.12, stuck: 3.0, pull: 0.45, w: 150, damage: 0 }
          },
          pool: [["sky", 44], ["sweep", 34], ["rain", 22]], /* v0.8.92 一階：只有主劍 */
          form: { /* v0.8.92 二階：六劍陣（slots＝相對古靈的站位、lift＝懸空高低差；designs＝劍圖前綴，之後補 4 種劍） */
            slots: [-640, -390, -140, 140, 390, 640], lift: [0, 40, 15, 15, 40, 0], designs: ["fs1", "fs3", "fs2", "fs4", "fs1", "fs3"],
            pool: [["palm", 32], ["finger", 30], ["grab", 22], ["pincer", 30]], cd: [0.9, 0.75, 0.55], fastK: 0.85 },
          skyPity: 3, /* 連續 3 招沒出天劍斬落，下一招必出（封印要有機會露出） */
          cd: 0.7, /* 招與招之間的空檔 */
          handHit: { normal: 12, heavy: 18, charged: 30, reflect: 15 }, /* 砍手／折射打手的架勢（滿 100 巨手崩勢 → 古靈失衡、巨劍插地 3 秒） */
          p2: { palmEvery: [9, 13], palmDmg: 180 } /* 二階段兩側巨手偶爾壓掌 */,
          /* v0.8.85 生圖：sw1／sw2／sw3（巨劍 0.6 倍，畫時 ×swK）；boss4fx 列 0 核心、1 核心蓄光、2 封印環、3 小飛劍 */
          art: { dir: "boss4", fx: "boss4fx", bgBody: true, swK: 0.667, swTip: [[94.5, 803], [103, 811]], ringY: [416, 442, 470] }
        };
        S4.moves = {
          slash1: { name: "劍魂・驚鴻", frames: { windup: "07_windup", active: "09_slash", recover: "10_slash_rec" }, windup: 0.45, active: 0.14, recover: 0.42, range: 185, lunge: 380, damage: 150, parryPostureDmg: 22 },
          ring_slash: { name: "環劍旋斬", frames: { windup: "20_spin_wind", active: "21_spin_hit", recover: "25_spin_rec" }, isCombo: true, comboTotalHits: 3, comboInterval: 0.3, comboDamagePerHit: 90, windup: 0.5, active: 0.75, recover: 0.55, range: 190, lunge: 260, damage: 270, parryPostureDmg: 22 },
          thrust_peril: { name: "【危】劍魂突進 (前閃看破)", frames: { windup: "08_windup_thrust", active: "11_thrust", recover: "12_thrust_rec" }, windup: 0.75, active: 0.2, recover: 0.7, range: 280, lunge: 920, damage: 300, isPerilous: true, perilType: "thrust" },
          flyswords: { name: "劍指飛劍", frames: { windup: "14_cast", active: "23_fly_launch", recover: "23_fly_launch" }, isRanged: true, bulletCount: 3, bulletGap: 0.4, bulletSpeed: 760, bulletTrajectory: "linear", bulletColor: "#7dd3fc", bulletY: [-175, -145, -115], bulletX: 60, windup: 0.6, active: 0.9, recover: 0.5, range: 600, lunge: 0, damage: 110, parryPostureDmg: 18 },
          rain2: { name: "萬劍歸宗・疾", frames: { windup: "24_rain_wind", active: "24_rain_wind", recover: "14_cast" }, isMobility: true, partsCall: "rain2", windup: 0.6, active: 0.3, recover: 1.6, range: 0, lunge: 0, damage: 0 }
        };
        S4.moves.sweep_peril = { name: "【危】劍魂掃地 (跳躍)", frames: { windup: "22_sweep_wind", active: "13_sweep", recover: "10_slash_rec" }, windup: 0.7, active: 0.2, recover: 0.65, range: 230, lunge: 300, damage: 260, isPerilous: true, perilType: "sweep" };
        Object.values(S4.moves).forEach(m => { if (m.range) m.range = Math.round(m.range * CHAR_K); });
        S4.parts.moves.rain2 = Object.assign({}, S4.parts.moves.rain, { name: "萬劍歸宗・疾", gap: 0.55, warn: 0.65, per: 4 });
        S4.pool = [["slash1", 26], ["ring_slash", 22], ["thrust_peril", 15], ["sweep_peril", 13], ["flyswords", 14, "ranged"], ["rain2", 10, "ranged"]];
        /* v0.8.94 古靈四招專屬特效（boss4fx3：列 0 驚鴻斬弧、列 1 前 2 格環劍旋斬／後 2 格突進拖尾、列 2 前 2 格掃地劍氣／後 2 格合圍拖尾、列 3 前 2 格插地漣漪／後 2 格擊落碎裂） */
        S4.fxSheets = ["boss4fx3", "boss4warn"]; S4.arcArt = "boss4fx3";
        S4.moves.slash1.fxAct = { sheet: "boss4fx3", row: 0, ox: 150, oy: -140, w: 440, dur: 0.38 };
        S4.moves.ring_slash.fxHit = { sheet: "boss4fx3", row: 1, c0: 0, nf: 2, ox: 0, oy: -120, w: 520, dur: 0.3 };
        S4.moves.thrust_peril.fxAct = [{ sheet: "boss4fx3", row: 1, c0: 2, nf: 2, ox: 280, oy: -140, w: 680, dur: 0.3 },
          { sheet: "boss4fx2", row: 3, c0: 2, nf: 2, ox: -100, oy: -150, w: 420, dur: 0.34, follow: true }]; /* v0.8.102 核心突進：光球彗星跟著劍魂衝（boss4fx2 列 3 第 3、4 格） */
        S4.moves.sweep_peril.fxAct = { sheet: "boss4fx3", row: 2, c0: 0, nf: 2, ox: 120, oy: -50, w: 560, dur: 0.4 };
        S4.poolP2 = S4.pool;
        S4.sfxClass = "light"; /* v0.8.134 三階段人形古靈招式走輕武器類別音效庫（部位引擎的聲音在 53_parts 直接指定 b2_／b3_ 音效） */
        S4.farMoves = ["flyswords"];
        S4.bg = "arena4"; S4.bgDim = 0.42; /* v0.8.90 劍塚調暗 */ S4.arenaName = "劍塚"; S4.introName = "assets/boss4/name.webp"; /* v0.8.87 古靈背景、書法名牌 */
        S4.layers = [
          { img: "arena4_ground", ground: true, par: 1, y: 455, h: 330, dim: 0.32 },
          { img: "arena4_fg", fg: true, par: 1.35, y: 560, h: 250, alpha: 0.9, dim: 0.5 }
        ];
        S4.flySwordArt = { sheet: "boss4fx", row: 3, frames: [2, 3], fps: 10, w: 150, tipX: 222, tipY: 128 }; /* 指劍劍氣與核心飛劍 */
        S4.art25d = { sky: "arena4_25d_sky", spirit: "arena4_25d_spirit", mid: "arena4_25d_mid", floor: "arena4_25d_floor", fg: "arena4_fg" };
      }

      /* ===== v0.8.179 M4 第 6 關 魅月仙子＋化血老祖（灰盒）：雙 Boss 同場（同伴引擎 56_partner.js） =====
         主 Boss＝化血老祖（一般 Boss AI，兩階段血條）；魅月仙子＝同伴（不死，心神打滿失神）。
         這關教玩家「先決定切誰」：魅月詠唱護體／回春要趕過去打斷，但老祖會追著打；血池擋路要跳或瞬步。
         美術全部佔位（程式畫），設計卡見 HANDOFF 第 6 關段落。 */
      {
        const S6 = Stages[6];
        S6.name = "化血老祖＋魅月仙子"; S6.artId = 9; S6.arenaName = "陰月血壇"; S6.realmBadge = "元神後期・萬毒魔宗";
        S6.sprite = "boss6"; S6.spriteExtras = ["u6_channel", "u6_break"];
        S6.walkSeq = ["03_walk1", "04_walk2", "05_walk3", "06_walk4"];
        S6.spriteScale = 0.69; S6.spriteStride = 230; S6.introName = "assets/boss6/name.webp";
        S6.bg = "arena6_25d_sky";
        S6.art25d = { sky: "arena6_25d_sky", mid: "arena6_25d_mid", floor: "arena6_25d_floor", fg: "arena6_fg", avatar: "arena6_25d_avatar" };
        S6.fxSheets = ["boss6fx", "meiyuefx", "dir1", "land", "cue"];
        S6.zoneArt = { fire: ["boss6fx", 2, "up"] };
        S6.bulletArts = {
          blood_bolt: { sheet: "boss6fx", row: 1, frames: [1, 2], fps: 12, w: 245, tipX: 215, tipY: 128, hitRow: 1, hitW: 250 },
          petal: { sheet: "meiyuefx", row: 0, frames: [1, 2, 3], fps: 14, w: 165, tipX: 210, tipY: 128 }
        };
        S6.maxPosture = 150;
        S6.camZoomP = { 1: 0.88, 2: 0.88 }; /* 鏡頭拉遠一點：看得到魅月與血池 */
        S6.moves = {
          claw: { name: "化血魔爪", windup: 0.45, active: 0.14, recover: 0.45, range: 185, lunge: 360, damage: 160, parryPostureDmg: 22 },
          claw3: { name: "血痕三連", isCombo: true, comboTotalHits: 3, comboInterval: 0.26, comboDamagePerHit: 85, windup: 0.5, active: 0.82, recover: 0.55, range: 185, lunge: 300, damage: 255, parryPostureDmg: 20 },
          blood_bolt: { name: "腐骨血錐・三連 (可折射)", isRanged: true, bulletKind: "blood_bolt", bulletCount: 3, bulletGap: 0.42, bulletSpeed: 720, bulletTrajectory: "linear", bulletColor: "#ef4444", windup: 0.55, active: 0.95, recover: 0.5, range: 620, lunge: 0, damage: 100, parryPostureDmg: 16 },
          thrust_peril: { name: "【危】魔煞血河刺 (前閃看破)", pose: "thrust", windup: 0.66, active: 0.2, recover: 0.7, range: 290, lunge: 920, damage: 300, isPerilous: true, perilType: "thrust" },
          sweep_peril: { name: "【危】萬毒化骨掃 (起跳踩頭)", pose: "sweep", windup: 0.66, active: 0.22, recover: 0.66, range: 245, lunge: 280, damage: 280, isPerilous: true, perilType: "sweep" },
          blood_spring: { name: "血泉湧 (離開紅圈)", isZone: true, zoneType: "fire", zoneWidth: 280, zoneDuration: 1.10, zoneDamagePerSec: 120, zoneTargetPlayer: true, zoneWarn: 0.75, poolDur: 3.0, cd: 13, windup: 0.6, active: 0.3, recover: 0.6, range: 600, lunge: 0, damage: 0 },
          grab_peril: { name: "【危】血海擒拿 (極限側閃)", windup: 0.72, active: 0.16, recover: 0.75, range: 175, lunge: 0, damage: 340, isPerilous: true, perilType: "grab" }
        };
        Object.values(S6.moves).forEach(m => { if (m.range) m.range = Math.round(m.range * CHAR_K); });
        S6.pool = [["claw", 26], ["claw3", 22], ["thrust_peril", 14], ["sweep_peril", 12], ["blood_bolt", 12, "ranged"], ["blood_spring", 6, "ranged"]];
        S6.poolP2 = [["claw", 22], ["claw3", 21], ["thrust_peril", 14], ["sweep_peril", 12], ["blood_bolt", 11, "ranged"], ["blood_spring", 7, "ranged"], ["grab_peril", 11]];
        S6.farMoves = ["blood_bolt"]; S6.farMovesP2 = ["blood_bolt"];
        S6.sfxClass = "heavy";
        S6.partner = {
          name: "魅月仙子", sprite: "meiyue", maxPosture: 100, decay: 4, /* 心神每秒回 4 */
          keep: 430, speed: 175, fleeAt: 165, blinkCd: 9, /* 收近至可視距離，且只在詠唱後或被逼到牆角時幻渡 */
          firstCd: 3.6, cd: [3.2, 4.4], cdAfterBreak: 3.0, fastP2: 0.82, stun: 7, stunP2: 5.5,
          order: ["petal", "shield", "petal", "heal"],
          shield: { chant: 2.5, dur: 8, k: 0.3 }, /* 護體：詠唱 2.5 秒、持續 8 秒、傷害只剩三成（可蓄力破盾／折射破盾／打倒魅月破盾） */
          heal: { chant: 2.8, amt: 0.08, below: 0.8, cd: 14 }, /* 回春：詠唱 2.8 秒、回該階段血條 8%（血量 80% 以下才放、冷卻 14 秒） */
          petal: { windup: 0.65, count: 2, countP2: 3, gap: 0.48, recover: 0.55, speed: 640, damage: 90 }, /* 飛花：每發間隔 0.48 秒，可折射破盾 */
          hit: { normal: 28, third: 42, charged: 100, air: 36, reflect: 55 }
        };
        S6.pools = {}; /* 取消開場／二階段常駐血池；改由血泉湧生成持續 3 秒的限時血池 */
        S6.poolDps = 105;
        S6.dialogue = {
          pre: [
            { speaker: "化血老祖", text: "青雲小輩！敢壞老祖血祭大計，連這合歡宗仙子都已煉成老祖的血線傀儡，今日便把你也煉成血神子！", role: "boss" },
            { speaker: "魅月仙子", text: "（雙目空洞，腕間血線微顫）……遵老祖令……", role: "boss" },
            { speaker: "墨塵", text: "連昔日同道也煉作血偶……老祖，你的血債今日到此為止。", role: "mochen" }
          ],
          post: [
            { speaker: "化血老祖", text: "血線……斷了！？不……老祖的血海真身……竟在崩散……！", role: "boss" },
            { speaker: "魅月仙子", text: "（血線盡斷，雙眸漸復清明，輕垂素手微微頷首）……終於……解脫了。多謝青雲小道長……願來世不再受血術所縛……", role: "boss" }
          ]
        };
      }

      /* ===== v0.8.180 灰盒：第 7、8 關資料＋第 4～9 關招牌大招（引擎 57_gult.js；全部佔位美術，設計卡見 HANDOFF v0.8.180） ===== */
      {
        const U = (name, kind, act) => ({ name, ult: kind, damage: 0, windup: 0.6, active: act, recover: 2.0 });
        const scale = (M) => Object.values(M).forEach(m => { if (m.range) m.range = Math.round(m.range * CHAR_K); });
        const addCue = (S) => { S.fxSheets = (S.fxSheets || []).concat(["cue"]); };
        /* 第 4 關 人形劍魂 */
        const S4 = Stages[4];
        S4.moves.u_liujian = U("六劍朝宗", "g_s4", 6.5);
        S4.spriteExtras = S4.spriteExtras.concat(["u1_summon", "u2_point", "u3_back", "u4_gather", "u5_swingw", "u6_swing", "17_kneel", "u7_follow", "u8_reraise", "21b_spin_back", "21c_spin_end", "23r_fly_rec", "13r_sweep_rec", "24a_rain_cmd"]); /* v0.8.250 大招關鍵格（生圖）；v0.8.259 17_kneel 當大招力竭喘息格 */
        S4.fxSheets = (S4.fxSheets || []).concat(["boss4ui", "boss4uis", "boss4ult", "boss4ult2", "b4mergegif", "b4auragif", "b4burstgif", "b4sealgif", "b4shattergif"]); /* v0.8.261 封印碎裂、劍碎 GIF */ /* v0.8.250 大招特效（生圖＋GIF） */
        S4.ultMax = { u_liujian: 2 };
        /* v0.8.260 補關鍵格（prompts/4/5_boss4s_extra_keys.txt）：環劍旋斬 3 刀各一格、飛劍收招、掃地收招、萬劍歸宗出招 */
        S4.moves.ring_slash.frames = { windup: "20_spin_wind", active: ["21_spin_hit", "21b_spin_back", "21c_spin_end"], recover: "25_spin_rec" };
        S4.moves.flyswords.frames = { windup: "14_cast", active: "23_fly_launch", recover: "23r_fly_rec" };
        S4.moves.sweep_peril.frames = { windup: "22_sweep_wind", active: "13_sweep", recover: "13r_sweep_rec" };
        S4.moves.rain2.frames = { windup: "24_rain_wind", active: "24a_rain_cmd", recover: "14_cast" };
        S4.dashTrail = true; /* v0.8.259 三階段人形古靈：出招位移留空洞騎士式剪影殘影（突進、驚鴻、掃地、旋斬） */ /* v0.8.249 天劍全完美＝架勢直接打滿，限三階段最多放 2 次（血 60% 必放一次＋招式池再一次） */
        S4.hpTriggers = [{ move: "u_liujian", at: 0.6, phase: 2 }]; S4.sigMove = "u_liujian";
        S4.pool = S4.pool.concat([["u_liujian", 4]]); S4.poolP2 = S4.pool; addCue(S4);
        /* 第 5 關 小狼（一階段）；大狼＝魔焰獸玉（已有） */
        const S5 = Stages[5];
        S5.moves.u_shiyue = U("幽影噬月", "g_s5a", 4.0);
        S5.moves.u_mohuo = U("魔焰獸玉", "g_s5b", 6.0); /* v0.8.269 原 b_breath（一般招式）改成大招四拍：蓄力（繞背／砍頭打斷）→ 前噴 → 甩頭回噴 → 魔焰彈（完美招架彈回） */
        S5.hpTriggers = [{ move: "u_shiyue", at: 0.5, phase: 1, stance: "A" }, { move: "u_mohuo", at: 0.5, phase: 2, stance: "B" }];
        S5.sigMoves = [{ move: "u_shiyue", phase: 1, stance: "A" }, { move: "u_mohuo", phase: 2, stance: "B" }]; S5.sigMove = "u_mohuo";
        S5.stances.A.pool.push(["u_shiyue", 4]);
        S5.stances.B.pool = S5.stances.B.pool.filter(e => e[0] !== "b_breath").concat([["u_mohuo", 4]]);
        S5.fxSheets = S5.fxSheets.concat(["boss5white", "boss5shadow", "b5washgif", "b5rockgif", "boss5rubble", "boss5soul", "b5beamgif", "b5raygif", "b5gathergif", "b5beamsolid"]); /* v0.8.273 兩招大招生圖特效 */
        S5.stances.A.extras = S5.stances.A.extras.concat(["u5_hover", "u5_dive", "u5_knock", "u5_crash"]); /* v0.8.273 小狼大招關鍵格 */
        S5.stances.B.extras = S5.stances.B.extras.concat(["u5_turn", "u5_spent", "u5_lowgather", "u5_firedown", "u5_fireup", "u5_recoil", "u5_raise1", "u5_raise2", "u5_raise3", "u5_raise4", "u5_raise5", "u5_raise6"]); /* v0.8.273 大狼大招關鍵格 */ /* 舊 b_breath 留著（火柱資料共用），不再出現在招式池 */
        /* 第 6 關 化血老祖＋魅月 */
        const S6 = Stages[6];
        S6.moves.u_xueshen = U("血神大法", "g_s6", 6.2);
        S6.hpTriggers = [{ move: "u_xueshen", at: 0.5, phase: 2 }]; S6.sigMove = "u_xueshen";
        S6.poolP2.push(["u_xueshen", 4]); addCue(S6);

        /* 第 7 關 金甲天將（一階段：金光盾，完美招架 3 次破盾）→ 玄武神相（二階段：巨型，硬殼，只有破綻時頭伸出來吃全額傷害） */
        const S7 = Stages[7];
        S7.name = "金甲天將＋玄武神相"; S7.arenaName = "天門玄武陣"; S7.realmBadge = "化神巔峰・天門鎮守"; S7.maxPosture = 160;
        S7.bg = "arena7_25d_sky";
        S7.art25d = { sky: "arena7_25d_sky", mid: "arena7_25d_mid", floor: "arena7_25d_floor", fg: "arena7_fg" };
        S7.introName = "assets/boss7/name.webp";
        S7.introNameB = "assets/boss7/name_b.webp";
        S7.p2AtBurst = true;
        S7.fxSheets = ["boss7afx", "boss7bfx", "boss7bfx2", "dir7", "land", "cue"];
        S7.arcArt = "boss7afx";
        S7.flySwordArt = { sheet: "boss7bfx", row: 0, frames: [0, 1, 2, 3], fps: 14, w: 230, tipX: 215, tipY: 128, hitRow: 1, hitW: 260 };
        S7.guard = { hits: 3, k: 0.15, down: 8 }; /* 盾在：氣血傷害剩 15%；完美招架 3 次＝破盾 8 秒 */
        /* v0.8.182 二階段＝玄武巨型部位戰（58_colossus.js）。傷害表 [氣血, 架勢, 裂痕進度]；架勢靠折射冰柱（reflectDmg）與完美招架噬咬 */
        S7.colossus = { cx: 1600, legX: [-630, -210, 210, 630], legReach: 400, legW: 210, legUp: 240, belly: 330, shellTop: 520, shellW: 1500, shellLow: 215, lowDrop: 150, tailX: -360,
          hover: 395, headW: 250, headH: 180, headDown: 5.0, cd: 0.9,
          stompW: 260, stompWind: 1.0, stompDmg: 220, plant: 2.4, crackHits: 3,
          legHit: { normal: [22, 4, 1], third: [34, 6, 1.5], air: [22, 4, 1], charged: [90, 14, 3] },
          tailHit: { normal: [55, 5, 0], third: [85, 8, 0], air: [55, 5, 0], charged: [320, 22, 0] }, stun: 7.5,
          tail: { wind: 1.1, dmg: 240 }, ice: { wind: 0.7, count: 3, gap: 0.55, speed: 620, dmg: 110 }, bite: { wind: 0.95, dmg: 230, post: 32 } };
        S7.reflectDmg = [60, 11]; /* v0.8.186 架勢基準 ×2 之後 22 實際是 44（4 發就破防）；改 11 才是原設計的約 7 發 */ // /* 折射冰柱打頭：氣血 60、架勢 22（架勢上限 160 → 約 7 發；完美招架噬咬 +32） */
        S7.camZoomP = { 1: 1, 2: 0.76 };
        S7.moves = {
          a_smash: { name: "天罰金鐧", armor: true, frames: { windup: "07_windup", active: "09_slash", recover: "10_slash_rec" }, fxAct: { sheet: "boss7afx", row: 0, ox: 120, oy: -145, w: 460, dur: 0.28 }, windup: 0.5, active: 0.15, recover: 0.5, range: 190, lunge: 360, damage: 180, parryPostureDmg: 26 },
          a_feint: { name: "降魔金鐧・變速砸 (慢半拍)", isFeint: true, feintPauseAt: 0.42, feintPauseDur: 0.28, frames: { windup: "07_windup", active: "09_slash", recover: "10_slash_rec" }, fxAct: { sheet: "boss7afx", row: 0, ox: 130, oy: -145, w: 500, dur: 0.30 }, windup: 0.62, active: 0.18, recover: 0.5, range: 210, lunge: 320, damage: 200, parryPostureDmg: 28 },
          a_combo: { name: "雙鐧連擊", isCombo: true, comboTotalHits: 2, comboInterval: 0.3, comboDamagePerHit: 105, frames: { windup: "07_windup", active: ["09_slash", "21_combo2"], recover: "10_slash_rec" }, fxHit: { sheet: "boss7afx", row: 0, ox: 115, oy: -140, w: 440, dur: 0.24 }, windup: 0.46, active: 0.6, recover: 0.5, range: 195, lunge: 330, damage: 210, parryPostureDmg: 22 },
          a_bash: { name: "金盾震擊 (霸體・震退)", armor: true, pushback: 760, frames: { windup: "07_windup", active: "22_shield_bash", recover: "10_slash_rec" }, fxAct: { sheet: "boss7afx", row: 3, ox: 90, oy: -120, w: 380, dur: 0.32 }, windup: 0.55, active: 0.14, recover: 0.6, range: 210, lunge: 140, damage: 90, parryPostureDmg: 18 },
          a_thrust: { name: "【危】天崩地裂刺 (前閃看破)", pose: "thrust", frames: { windup: "08_windup_thrust", active: "11_thrust", recover: "12_thrust_rec" }, fxAct: { sheet: "boss7afx", row: 0, ox: 145, oy: -135, w: 520, dur: 0.30 }, windup: 0.66, active: 0.2, recover: 0.7, range: 300, lunge: 940, damage: 320, isPerilous: true, perilType: "thrust" },
          a_sweep: { name: "【危】雷霆萬鈞掃 (起跳踩頭)", pose: "sweep", frames: { windup: "07_windup", active: "13_sweep", recover: "10_slash_rec" }, fxAct: { sheet: "boss7afx", row: 0, ox: 110, oy: -65, w: 560, dur: 0.34 }, windup: 0.66, active: 0.22, recover: 0.66, range: 255, lunge: 280, damage: 300, isPerilous: true, perilType: "sweep" },
          u_thunder: U("天罡雷陣", "g_s7a", 7.0),
          b_bite: { name: "玄蛇噬咬", windup: 0.62, active: 0.18, recover: 0.75, range: 340, lunge: 220, damage: 220, parryPostureDmg: 30 },
          b_stomp: { name: "玄武踏地・二連 (高處可避)", lowOnly: true, isCombo: true, comboTotalHits: 2, comboInterval: 0.42, comboDamagePerHit: 130, windup: 0.6, active: 0.9, recover: 0.8, range: 330, lunge: 260, damage: 260, parryPostureDmg: 24 },
          b_tail: { name: "【危】蛇尾橫掃 (起跳或上平台)", lowOnly: true, pose: "sweep", isPerilous: true, perilType: "sweep", windup: 0.7, active: 0.24, recover: 0.8, range: 380, lunge: 240, damage: 300 },
          b_leap: { name: "【危】玄武躍壓 (閃開)", isLeap: true, fxLand: true, isPerilous: true, perilType: "leap", leapH: 220, leapMax: 620, windup: 0.8, active: 0.6, recover: 1.0, range: 300, lunge: 0, damage: 300, parryPostureDmg: 22 },
          b_spin: { name: "縮殼旋撞 (霸體・瞬步穿過)", isCharge: true, armor: true, chargeSpeed: 700, windup: 0.75, active: 0.75, recover: 1.1, range: 260, lunge: 700, damage: 250, parryPostureDmg: 24 },
          b_water: { name: "玄冥水牢 (離開藍圈)", isZone: true, zoneType: "ice", zoneWidth: 320, zoneDuration: 2.4, zoneDamagePerSec: 150, zoneTargetPlayer: true, zoneWarn: 0.75, windup: 0.6, active: 0.3, recover: 0.7, range: 600, lunge: 0, damage: 0 },
          b_tide: { name: "玄冥漲潮 (上平台！)", isZone: true, zoneType: "ice", zoneWidth: 7000, zoneDuration: 2.4, zoneDamagePerSec: 190, zoneWarn: 1.3, armor: true, hintKey: "m_tide", hintText: "【玄冥漲潮】整片地面都會被淹：快跳上浮石或龜背！", windup: 0.8, active: 0.3, recover: 0.9, range: 600, lunge: 0, damage: 0 },
          b_wait: { name: "玄武", isMobility: true, windup: 0.05, active: 0.05, recover: 0.05, range: 0, lunge: 0, damage: 0 },
          u_fountain: U("玄冥噴泉", "g_s7b", 8.7)
        };
        scale(S7.moves);
        S7.stances = {
          A: { sprite: "boss7a", spriteScale: 0.68, stride: 225, walkSeq: ["03_walk1", "04_walk2", "05_walk3", "06_walk4"],
            extras: ["20_feint_hold", "21_combo2", "22_shield_bash", "23_shield_broken", "24_thunder_call", "25_thunder_strike", "26_shield_charge", "27_charge_stop", "28_rest", "29_rise", "30_taunt"],
            alias: { thrust_peril: "a_thrust", sweep_peril: "a_sweep" },
            pool: [["a_smash", 24], ["a_feint", 16], ["a_combo", 22], ["a_bash", 12, "push"], ["a_thrust", 13], ["a_sweep", 12], ["u_thunder", 4]], far: [], farP2: [] },
          B: { alias: { thrust_peril: "b_wait", sweep_peril: "b_wait" }, bodyW: 190, bodyH: 130, hurtHalf: 40, speed: 1, pool: [["b_wait", 1]], far: [], farP2: [] } /* 玄武由 58_colossus.js 接管；Boss 物件＝頭 */
        };
        S7.stanceByPhase = { 1: "A", 2: "B" };
        S7.hpTriggers = [{ move: "u_thunder", at: 0.5, phase: 1, stance: "A" }, { move: "u_fountain", at: 0.5, phase: 2, stance: "B" }];
        S7.sigMoves = [{ move: "u_thunder", phase: 1, stance: "A" }, { move: "u_fountain", phase: 2, stance: "B" }];
        S7.sfxClass = "heavy"; addCue(S7);
        S7.dialogue = {
          pre: [
            { speaker: "金甲天將", text: "南天門前，凡骨止步！吾鎮守天門數千載，欲登天梯，先過吾手中金鐧與金光盾！", role: "boss" },
            { speaker: "墨塵", text: "我無意冒犯天庭，只為斬開前路問明真相——請天將賜教。", role: "mochen" }
          ],
          post: [
            { speaker: "金甲天將", text: "好俊的劍心……竟連玄武神相都被你逼退。南天門已開，往上的路……就看你自己了。", role: "boss" },
            { speaker: "墨塵", text: "多謝天將放行。天梯盡頭，我定會親眼見證一切。", role: "mochen" }
          ]
        };

        /* 第 8 關 司徒衡 三階段：人（劍修）→ 魔染（爪與魔影）→ 天道附體（劫雷）。血條 30%／35%／35%；
           二階段血見底後的處決被天道彈開 → 三階段（mechPhase3Intercept） */
        const S8 = Stages[8];
        S8.arenaName = "天青魔殿・天門絕巔"; S8.realmBadge = "青雲叛道掌門・三劫歸一";
        S8.bg = "arena8_25d_sky";
        S8.art25d = { sky: "arena8_25d_sky", mid: "arena8_25d_mid", floor: "arena8_25d_floor", fg: "arena8_fg" };
        S8.introName = "assets/boss8/name.webp";
        S8.introNameB = "assets/boss8/name_b.webp";
        S8.introNameC = "assets/boss8/name_c.webp";
        S8.p2AtBurst = true; S8.dashTrail = true;
        S8.fxSheets = ["boss8fx", "land", "cue", "dir1"];
        S8.arcArt = "boss8fx";
        S8.flySwordArt = { sheet: "boss8fx", row: 0, frames: [0, 1, 2, 3], fps: 14, w: 260, tipX: 224, tipY: 128, hitRow: 3, hitW: 280 };
        S8.bulletArts = { thunder: { sheet: "boss8fx", row: 2, frames: [0, 1, 2, 3], fps: 14, w: 280, tipX: 230, tipY: 128, hitRow: 3, hitW: 320 } };
        S8.zoneArt = { fire: ["boss8fx", 3, "up"] };
        S8.hpSplit = [0.3, 0.35]; S8.hp3 = Math.round(S8.maxHp * 0.35); S8.form3Name = "司徒衡・天道劫身"; S8.maxPosture = 170;
        S8.moves = {
          a_slash: { name: "青雲戮仙劍", fxAct: { sheet: "boss8fx", row: 0, ox: 120, oy: -135, w: 380, dur: 0.26 }, windup: 0.42, active: 0.13, recover: 0.42, range: 190, lunge: 420, damage: 180, parryPostureDmg: 24 },
          a_combo: { name: "三絕劍・遲刃 (最後一劍慢半拍)", isCombo: true, comboTotalHits: 3, comboInterval: 0.22, comboLastDelay: 0.36, comboDamagePerHit: 105, fxAct: { sheet: "boss8fx", row: 0, ox: 120, oy: -135, w: 380, dur: 0.26 }, windup: 0.46, active: 0.85, recover: 0.5, range: 195, lunge: 380, damage: 315, parryPostureDmg: 20 },
          a_fly: { name: "青雲劍氣・三連 (可折射)", isRanged: true, bulletCount: 3, bulletGap: 0.4, bulletSpeed: 780, bulletTrajectory: "linear", bulletColor: "#7dd3fc", frames: { windup: "14_cast", active: "14_cast", recover: "10_slash_rec" }, windup: 0.5, active: 0.9, recover: 0.5, range: 620, lunge: 0, damage: 110, parryPostureDmg: 18 },
          a_thrust: { name: "【危】天地同壽刺 (前閃看破)", pose: "thrust", windup: 0.62, active: 0.2, recover: 0.66, range: 320, lunge: 1000, damage: 340, isPerilous: true, perilType: "thrust" },
          a_sweep: { name: "【危】戮仙斷空掃 (起跳踩頭)", pose: "sweep", windup: 0.64, active: 0.22, recover: 0.62, range: 270, lunge: 330, damage: 320, isPerilous: true, perilType: "sweep" },
          u_tianhe: U("青雲劍訣・天河", "g_s8a", 3.5),
          b_claw: { name: "魔染裂爪 (霸體)", armor: true, fxAct: { sheet: "boss8fx", row: 1, ox: 115, oy: -135, w: 400, dur: 0.26 }, windup: 0.5, active: 0.14, recover: 0.5, range: 200, lunge: 400, damage: 200, parryPostureDmg: 26 },
          b_tele: { name: "無相魔影・背襲", isTeleport: true, teleportBehind: true, teleportDelay: 0.3, fxAct: { sheet: "boss8fx", row: 1, ox: 115, oy: -135, w: 400, dur: 0.26 }, windup: 0.6, active: 0.14, recover: 0.5, range: 180, lunge: 200, damage: 190, parryPostureDmg: 22 },
          b_combo: { name: "魔爪四連", isCombo: true, comboTotalHits: 4, comboInterval: 0.22, comboDamagePerHit: 85, fxAct: { sheet: "boss8fx", row: 1, ox: 115, oy: -135, w: 400, dur: 0.26 }, windup: 0.5, active: 0.95, recover: 0.6, range: 195, lunge: 360, damage: 340, parryPostureDmg: 16 },
          b_zone: { name: "九幽魔沼 (離開紅圈)", isZone: true, zoneType: "fire", zoneWidth: 320, zoneDuration: 2.6, zoneDamagePerSec: 160, zoneTargetPlayer: true, zoneWarn: 0.7, frames: { windup: "14_cast", active: "14_cast", recover: "10_slash_rec" }, windup: 0.55, active: 0.3, recover: 0.6, range: 600, lunge: 0, damage: 0 },
          b_grab: { name: "【危】天魔擒拿 (極限側閃)", windup: 0.7, active: 0.16, recover: 0.7, range: 190, lunge: 0, damage: 380, isPerilous: true, perilType: "grab" },
          b_thrust: { name: "【危】魔影突襲 (前閃看破)", pose: "thrust", windup: 0.62, active: 0.2, recover: 0.66, range: 320, lunge: 1020, damage: 350, isPerilous: true, perilType: "thrust" },
          u_moying: U("無相魔影殺", "g_s8b", 6.0),
          c_smite: { name: "天道劫光", fxAct: { sheet: "boss8fx", row: 2, ox: 125, oy: -140, w: 420, dur: 0.28 }, windup: 0.45, active: 0.14, recover: 0.45, range: 210, lunge: 420, damage: 210, parryPostureDmg: 28 },
          c_feint: { name: "輪迴湮滅劫 (慢半拍)", isFeint: true, feintPauseAt: 0.45, feintPauseDur: 0.35, fxAct: { sheet: "boss8fx", row: 2, ox: 125, oy: -140, w: 420, dur: 0.28 }, windup: 0.68, active: 0.2, recover: 0.5, range: 240, lunge: 260, damage: 230, parryPostureDmg: 30 },
          c_thunder: { name: "九霄雷矛 (從天而降)", isRanged: true, bulletCount: 4, bulletGap: 0.3, bulletSpeed: 820, bulletTrajectory: "vertical", bulletKind: "thunder", bulletColor: "#c084fc", frames: { windup: "14_cast", active: "14_cast", recover: "10_slash_rec" }, windup: 0.6, active: 1.1, recover: 0.5, range: 620, lunge: 0, damage: 140 },
          c_fly: { name: "紫霄神雷劍・三連 (可折射)", isRanged: true, bulletCount: 3, bulletGap: 0.38, bulletSpeed: 820, bulletTrajectory: "linear", bulletKind: "thunder", bulletColor: "#c084fc", frames: { windup: "14_cast", active: "14_cast", recover: "10_slash_rec" }, windup: 0.5, active: 0.9, recover: 0.5, range: 620, lunge: 0, damage: 120, parryPostureDmg: 20 },
          c_thrust: { name: "【危】神罰貫天刺 (前閃看破)", pose: "thrust", windup: 0.62, active: 0.2, recover: 0.66, range: 330, lunge: 1050, damage: 370, isPerilous: true, perilType: "thrust" },
          c_sweep: { name: "【危】六道輪迴掃 (起跳踩頭)", pose: "sweep", windup: 0.64, active: 0.22, recover: 0.62, range: 280, lunge: 340, damage: 340, isPerilous: true, perilType: "sweep" },
          c_grab: { name: "【危】天道滅世劫 (極限側閃)", windup: 0.7, active: 0.16, recover: 0.7, range: 200, lunge: 0, damage: 400, isPerilous: true, perilType: "grab" },
          u_guixu: U("天劫・萬象歸墟", "g_s8c", 12.0)
        };
        scale(S8.moves);
        S8.stances = {
          A: { sprite: "boss8a", spriteScale: 0.65, stride: 220, walkSeq: ["03_walk1", "04_walk2", "05_walk3", "06_walk4"],
            alias: { thrust_peril: "a_thrust", sweep_peril: "a_sweep" },
            pool: [["a_slash", 24], ["a_combo", 22], ["a_thrust", 14], ["a_sweep", 12], ["a_fly", 12, "ranged"], ["u_tianhe", 4]], far: ["a_fly"], farP2: [] },
          B: { sprite: "boss8b", spriteScale: 0.67, stride: 225, walkSeq: ["03_walk1", "04_walk2", "05_walk3", "06_walk4"],
            alias: { thrust_peril: "b_thrust", sweep_peril: "b_grab" },
            pool: [["b_claw", 20], ["b_combo", 20], ["b_tele", 16, "chase"], ["b_thrust", 12], ["b_grab", 10], ["b_zone", 12, "ranged"], ["u_moying", 4]], far: ["b_tele", "b_zone"], farP2: [] },
          C: { sprite: "boss8c", spriteScale: 0.70, stride: 230, walkSeq: ["03_walk1", "04_walk2", "05_walk3", "06_walk4"],
            alias: { thrust_peril: "c_thrust", sweep_peril: "c_sweep" },
            pool: [["c_smite", 20], ["c_feint", 16], ["c_thrust", 12], ["c_sweep", 12], ["c_grab", 9], ["c_thunder", 12, "ranged"], ["c_fly", 10, "ranged"], ["u_guixu", 4]], far: ["c_thunder", "c_fly"], farP2: [] }
        };
        S8.stanceByPhase = { 1: "A", 2: "B" };
        S8.hpTriggers = [{ move: "u_tianhe", at: 0.5, phase: 1, stance: "A" }, { move: "u_moying", at: 0.5, phase: 2, stance: "B" }, { move: "u_guixu", at: 0.5, phase: 2, stance: "C" }];
        S8.sigMoves = [{ move: "u_tianhe", phase: 1, stance: "A" }, { move: "u_moying", phase: 2, stance: "B" }, { move: "u_guixu", phase: 2, stance: "C", form: 3 }];
        if (S8.dialogue && S8.dialogue.post && S8.dialogue.post[0]) S8.dialogue.post[0].expr = "alt";
        S8.sfxClass = "light"; addCue(S8);

        /* 第 9 關 心魔（鏡像 AI，三階段 Boss Rush）：一階本體對刀＋三念歸一；二階幻化第 1～4 關大招；三階萬魔歸心幻化第 5～8 關大招 */
        const S9 = Stages[9];
        S9.arenaName = "心象鏡界・墨海無垠"; S9.realmBadge = "第九難・心魔・命運閉環";
        S9.bg = "arena9_25d_sky";
        S9.art25d = { sky: "arena9_25d_sky", mid: "arena9_25d_mid", floor: "arena9_25d_floor", fg: "arena9_fg" };
        S9.introName = "assets/boss9/name.webp";
        S9.introNameB = "assets/boss9/name_b.webp";
        S9.dashTrail = true;
        S9.fxSheets = ["boss9fx", "land", "cue", "dir1"];
        S9.arcArt = "boss9fx";
        S9.flySwordArt = { sheet: "boss9fx", row: 2, frames: [0, 1, 2, 3], fps: 14, w: 280, tipX: 230, tipY: 128, hitRow: 1, hitW: 260 };
        S9.bulletArts = { petal: { sheet: "meiyuefx", row: 2, frames: [0, 1, 2, 3], fps: 14, w: 260, tipX: 224, tipY: 128, hitRow: 1, hitW: 260 } };
        S9.hpSplit = [0.30, 0.35]; S9.hp3 = Math.round(S9.maxHp * 0.35); S9.form3Name = "心魔・萬魔歸心"; S9.maxPosture = 185;
        if (S9.dialogue && S9.dialogue.post && S9.dialogue.post[0]) S9.dialogue.post[0].expr = "alt";
        S9.sfxClass = "light";
        S9.moves.u_sannian = U("三念歸一", "g_s9", 7.5);
        S9.moves.u_m1_fire = Object.assign(U("幻形・血煞焚岳戟", "b1fire", 8.4), {
          morph: { id: 1, tier: 2, label: "鎮山神衛統領", sprite: "boss1", spriteScale: 0.64, size: 1,
            extras: ["61_u_raise", "62_u_pause", "63_u_stab", "65_u_cross", "66_u_roar", "67_u_rest", "68_u_pull"],
            fx: ["boss1ult", "boss1ult2", "b1lowgif", "b1tallgif"] }
        });
        S9.moves.u_m2_sword = Object.assign(U("幻形・羅天萬劍", "b2sword", 9.0), {
          morph: { id: 2, tier: 2, label: "陣法長老・柳玄機", sprite: "boss2", spriteScale: 0.64, size: 1,
            extras: ["61_u_rise", "62_u_summon", "63_u_rain", "64_u_gather", "65_u_launch", "66_u_struck", "67_u_rest", "68_u_recover"],
            fx: ["boss2ult", "boss2ult2", "boss2bind", "b2cagegif"] }
        });
        S9.moves.u_m3_qianjun = Object.assign(U("幻形・千鈞鎖脈", "g_s3b", 6.5), {
          morph: { id: 3, tier: 2, label: "玄鐵真君", sprite: "boss3b", spriteScale: 0.64, size: 1,
            extras: ["qj1_dash", "qj2_stop", "qj3_raise", "qj4_peak", "qj5_cleave", "qj6_after", "hs1_wind", "hs3_hit", "uc8_command"],
            fx: ["boss3bfx", "boss3charge", "boss3fly", "gathergif", "ink2"] }
        });
        S9.moves.u_m4_liujian = Object.assign(U("幻形・六劍朝宗", "g_s4", 6.5), {
          morph: { id: 4, tier: 2, label: "上古劍魂", sprite: "boss4s", spriteScale: 0.64, size: 1,
            extras: ["u1_summon", "u2_point", "u3_back", "u4_gather", "u5_swingw", "u6_swing", "17_kneel", "u7_follow", "u8_reraise"],
            fx: ["boss4intro", "boss4fx3", "boss4ui", "boss4uis", "boss4ult", "boss4ult2", "b4mergegif", "b4auragif", "b4burstgif", "b4shattergif"],
            parts: ["sw1", "fs11", "fs12", "fs21", "fs22", "fs31", "fs32", "fs41", "fs42"] }
        });
        S9.moves.u_m5_mohuo = Object.assign(U("幻形・魔焰獸玉", "g_s5b", 6.5), {
          morph: { id: 5, tier: 3, label: "九幽巨狼", sprite: "boss5b", spriteScale: 1.05, size: 1, hurtHalf: 230,
            extras: ["43_bw_rec", "63_br_rec", "64_br_deep", "65_br_g1", "66_br_g2", "67_br_coil2", "68_br_lunge", "69_br_fire2", "u5_turn", "u5_spent", "u5_lowgather", "u5_firedown", "u5_fireup", "u5_recoil", "u5_raise1", "u5_raise2", "u5_raise3", "u5_raise4", "u5_raise5", "u5_raise6"],
            fx: ["boss5beam", "boss5white", "boss5rubble", "b5beamgif", "b5beamsolid", "b5raygif", "b5gathergif", "b5washgif", "b5rockgif", "wolf", "wolf2"] }
        });
        S9.moves.u_m6_xueshen = Object.assign(U("幻形・血神大法", "g_s6m", 6.2), {
          morph: { id: 6, tier: 3, label: "化血老祖", sprite: "boss6", spriteScale: 0.72, size: 1,
            extras: ["u6_channel", "u6_break"],
            bg: ["arena6_25d_avatar"],
            fx: ["boss6fx", "meiyuefx"] }
        });
        S9.moves.u_m7_thunder = Object.assign(U("幻形・天罡雷陣", "g_s7a", 7.0), {
          morph: { id: 7, tier: 3, label: "金甲天將", sprite: "boss7a", spriteScale: 0.68, size: 1,
            extras: ["24_thunder_call", "25_thunder_strike", "26_shield_charge", "27_charge_stop", "28_rest"],
            fx: ["boss7afx"] }
        });
        S9.moves.u_m8_guixu = Object.assign(U("幻形・萬象歸墟", "g_s8c", 8.5), {
          morph: { id: 8, tier: 3, label: "天道・司徒衡", sprite: "boss8c", spriteScale: 0.70, size: 1,
            extras: [],
            fx: ["boss8fx"] }
        });
        S9.hpTriggers = [{ move: "u_sannian", at: 0.55, phase: 1, maxPhase: 1 }];
        S9.sigMove = "u_sannian";
        S9.sigMoves = [
          { move: "u_sannian", phase: 1 },
          { move: "u_m1_fire", phase: 2 },
          { move: "u_m2_sword", phase: 2 },
          { move: "u_m3_qianjun", phase: 2 },
          { move: "u_m4_liujian", phase: 2 },
          { move: "u_m5_mohuo", phase: 2, form: 3 },
          { move: "u_m6_xueshen", phase: 2, form: 3 },
          { move: "u_m7_thunder", phase: 2, form: 3 },
          { move: "u_m8_guixu", phase: 2, form: 3 }
        ];
        addCue(S9);
      }

      /* v0.8.185 心印、通關回響封存後，第 5～8 關結算的「解鎖」文字改成中性（劇情之後會整體重寫） */
      /* v0.8.186 蓄力斬在進第 3 關時解鎖，但舊 15 關對照表跳過了原本寫解鎖說明的那一關：補在第 2 關結算 */
      Stages[2].unlockText = "【機制解鎖：青雲蓄力斬 & 空中二段瞬身】按住攻擊蓄滿（劍發金光）後放開＝蓄力斬（耗 25 劍勢；可以先蓄好等時機），能打斷藍色光圈的霸體招、劈碎部分大招；滯空時可再瞬步一次，完美招架可反彈飛劍！";
      Stages[3].unlockText = "【戰果】莫寒川與玄鐵真君敗退，墨塵在雙劍與重劍之間磨出更穩的劍心。"; /* v0.8.285 原文是「替身殘影反切」解鎖，機制已拿掉 */
      Stages[5].unlockText = "【戰果】九幽魔狼伏誅，墨塵劍心更加沉穩。";
      Stages[6].unlockText = "【戰果】血池乾涸，魅月遁走，萬毒魔宗就此瓦解。";
      Stages[7].unlockText = "【戰果】破開天門鎮守，金甲與玄武皆退，天梯盡頭已在眼前。";
      Stages[8].unlockText = "【戰果】司徒衡伏誅，天道劫眼卻已睜開……";
      Stages[9].unlockText = "【通關・命運閉環】心魔化作星光沒入青雲劍身，墨塵終得問心無愧。";
      /* ===== v0.8.187 難度曲線（使用者實測：1～4 關偏簡單、第 5 關合適）=====
         ① 出招間隔分關（預設 0.45／0.25）；② 第 2～4 關補「接招」；③ 第 3、4 關普通招收招 ×0.8（危招、大招、霸體、陣法不動）；④ 第 4 關危招起手 → 0.65 */
      (function () {
        Stages[2].aiGap = [0.40, 0.22]; Stages[3].aiGap = [0.35, 0.20]; Stages[4].aiGap = [0.32, 0.18];
        Stages[2].pool.push(["slash1+exclusive_teleport", 10]); Stages[2].p1Pool.push(["slash1+exclusive_teleport", 10]);
        Stages[2].poolP2.push(["exclusive_zone+teleport_combo", 8]);
        const A3 = Stages[3].stances.A, B3 = Stages[3].stances.B;
        A3.pool.push(["dash_rush+exclusive_combo", 9, "chase"], ["slash1+exclusive_feint", 9]);
        B3.pool.push(["heavy_slash+heavy_slam", 9]); B3.poolP2.push(["heavy_slash+heavy_thrust", 8]);
        const S4 = Stages[4];
        S4.pool.push(["ring_slash+thrust_peril", 10], ["flyswords+slash1", 9, "ranged"]); S4.poolP2 = S4.pool;
        S4.moves.thrust_peril.windup = 0.65; S4.moves.sweep_peril.windup = 0.65;
        [3, 4].forEach(n => Object.values(Stages[n].moves).forEach(m => {
          if (!(m.damage > 0) || m.isPerilous || m.ult || m.armor || m.isZone || m.isSwitch || m.isMobility || m.isRanged) return;
          m.recover = Math.round(m.recover * 0.8 * 100) / 100;
        }));
        /* 第 5 關小狼連擊看得清楚：間隔拉開、每下往前踏、頭上爪痕數（drawComboPips） */
        const M5 = Stages[5].moves;
        Object.assign(M5.s_bite2, { comboInterval: 0.28, active: 0.45, hitStep: 240 });
        Object.assign(M5.s_claw3, { comboInterval: 0.30, active: 0.78, hitStep: 240 });
        Object.assign(M5.s_rage, { comboInterval: 0.26, active: 1.0, hitStep: 200 });
      })();
      /* ===== v0.8.188 第 5 關絲滑補間格（Gemini 生圖 S6a～S6d、S7a～S7c；tools/smooth_cut.py 切圖）=====
         每招一列 6 格 sm_<招>_<1..6>：原 3 格當錨點重畫＋3 個補間格。小狼倒地三格 17_kneel／18_fall／19_lie（引擎自動讀）。 */
      (function () {
        const S5 = Stages[5], M = S5.moves, P = (mv, ...n) => n.map(i => `sm_${mv}_${i}`);
        const F = (mv, w, a, r) => ({ windup: P(mv, ...w), active: P(mv, ...a), recover: P(mv, ...r) });
        const small = {
          s_bite: F("s_bite", [1, 2], [3, 4], [5, 6]),
          s_bite2: { windup: P("s_bite2", 1), active: P("s_bite2", 2, 3, 4, 5, 6), recover: P("s_bite", 5, 6) },
          s_claw3: F("s_claw3", [1, 2], [3, 4, 5], [6]),
          s_pounce: F("s_pounce", [1, 2], [3, 4], [5, 6]),
          s_rush: F("s_rush", [1, 2], [3, 4], [5, 6]),
          s_tail: F("s_tail", [1, 2], [3, 4], [5, 6]),
          s_shadow: F("s_shadow", [1, 2], [3, 4], [5, 6]),
          s_rage: { windup: P("s_rage", 1, 2), active: P("s_rage", 3, 4, 5, 6), recover: ["43_sb_rec"] },
          s_decoy: F("s_bite", [1, 2], [3, 4], [5, 6])
        };
        const big = {
          b_swipe: F("b_swipe", [1, 2], [3, 4], [5, 6]),
          b_stomp: F("b_stomp", [1, 2], [3, 4, 5], [6]),
          b_leap: F("b_leap", [1, 2], [3, 4], [5, 6]),
          b_bite: F("b_bite", [1, 2], [3, 4], [5, 6]),
          b_rush: F("b_rush", [1, 2], [3, 4], [5, 6]),
          b_tail: F("b_tail", [1, 2], [3, 4], [5, 6]),
          b_howl: { windup: P("b_howl", 1, 2, 3), active: P("b_howl", 4, 5), recover: P("b_howl", 6).concat(["43_bw_rec"]) },
          b_rage: F("b_rage", [1, 2], [3, 4, 5], [6])
        };
        const used = { A: new Set(), B: new Set() };
        [[small, "A"], [big, "B"]].forEach(([tbl, st]) => Object.keys(tbl).forEach(k => {
          if (!M[k]) return; M[k].frames = tbl[k];
          ["windup", "active", "recover"].forEach(ph => tbl[k][ph].forEach(n => { if (n.indexOf("sm_") === 0) used[st].add(n); }));
        }));
        S5.stances.A.extras = S5.stances.A.extras.concat(Array.from(used.A));
        S5.stances.B.extras = S5.stances.B.extras.concat(Array.from(used.B));
      })();
      /* v0.8.189 第 5 關走路／站立改影片抽幀（小狼 walk 12 格＋idle 32 格往返、大狼 walk 24 格＋idle 32 格往返；SPRITE_ANIM 在 64_draw_boss.js）：stride＝走完一個步態週期的距離，原 4 格走路是 170／330，換 12／24 格整週期後改 300／420（待實測腳滑） */
      Stages[5].stances.A.stride = 300; Stages[5].stances.B.stride = 420;
      /* v0.8.212 蓄力斬反制要來得及（使用者：「看到就被砍了」）：能被蓄力斬打斷的霸體招，起手一律 ≥ 1.1 秒
         ＝看到淡藍霸體圈（起手一開始就出現）→ 反應約 0.3 → 按住蓄滿 0.45 → 還有約 0.35 秒等他出手前放開。
         第 1 關基礎斬「破軍」起手只有 0.42、又是最常出的招，拿掉霸體（照常可招架），不拖慢整關節奏。 */
      (function () {
        delete Stages[1].moves.slash1.armor;
        const seen = new Set();
        Object.keys(Stages).forEach(n => { const M = Stages[n].moves || {}; Object.values(M).forEach(m => {
          if (seen.has(m) || !m.armor || m.ult || m.isCharge || m.isSwitch || m.isSplit || m.isTransform || m.isZone) return;
          seen.add(m); m.windup = Math.max(m.windup || 0, 1.4); m.chargeBreak = true; /* v0.8.302 1.1→1.4、二階段不縮短（使用者：看到藍圈來不及蓄力或格擋） */
        }); });
      })();
